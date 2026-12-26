import type { ComponentConfig, RouteFlow, SystemEdge, TrafficFlow } from '../types';
import {
  computeOverloadOutcome,
  computeQueueingLatency,
  deriveStatus,
  formatTrafficRate,
  type ComponentPlugin,
  type NodeSimulationContext,
  type NodeSimulationOutput,
} from '../registry/ComponentPlugin';

export type ApiGatewayTier = 'standard' | 'high' | 'edge';

export interface ApiGatewayTierMeta {
  id: ApiGatewayTier;
  short: string;
  label: string;
  capacityRps: number;
  baseLatencyMs: number;
  specs: string;
}

export const API_GATEWAY_TIERS: ApiGatewayTierMeta[] = [
  {
    id: 'standard',
    short: 'STD',
    label: 'Standard',
    capacityRps: 50_000, // ~3.0M/min (Single managed API Gateway / Kong cluster)
    baseLatencyMs: 3.5,
    specs: '50k req/s · 3.0M/min',
  },
  {
    id: 'high',
    short: 'PRO',
    label: 'High-Throughput',
    capacityRps: 200_000, // ~12.0M/min (Multi-AZ Envoy / Kong Enterprise)
    baseLatencyMs: 2.5,
    specs: '200k req/s · 12M/min',
  },
  {
    id: 'edge',
    short: 'EDGE',
    label: 'Cloud Edge',
    capacityRps: 500_000, // ~30.0M/min (Global Anycast Edge Gateway)
    baseLatencyMs: 1.5,
    specs: '500k req/s · 30M/min',
  },
];

export const API_GATEWAY_TIER_MAP: Record<ApiGatewayTier, ApiGatewayTierMeta> = Object.fromEntries(
  API_GATEWAY_TIERS.map((t) => [t.id, t])
) as Record<ApiGatewayTier, ApiGatewayTierMeta>;

const VALID_TIERS = new Set<string>(API_GATEWAY_TIERS.map((t) => t.id));

export interface ResolvedApiGatewaySpecs {
  tier: ApiGatewayTier;
  tierMeta: ApiGatewayTierMeta;
  authEnabled: boolean;
  rateLimitEnabled: boolean;
  rateLimitRps: number;
  isCustom: boolean;
  customMaxRps: number;
}

export function resolveApiGatewaySpecs(config?: ComponentConfig): ResolvedApiGatewaySpecs {
  const rawTier = String(config?.gatewayTier ?? 'standard');
  const tier: ApiGatewayTier = VALID_TIERS.has(rawTier) ? (rawTier as ApiGatewayTier) : 'standard';
  const tierMeta = API_GATEWAY_TIER_MAP[tier];
  const authEnabled = config?.authEnabled === true;
  const rateLimitEnabled = config?.rateLimitEnabled === true;
  const rawRl = Number(config?.rateLimitRps ?? 0);
  const rateLimitRps = Number.isFinite(rawRl) ? Math.max(0, rawRl) : 0;
  const isCustom = config?.customSpecsEnabled === true;
  const rawMax = Number(config?.customMaxRps ?? 0);
  const customMaxRps = Number.isFinite(rawMax) ? Math.max(0, rawMax) : 0;

  return {
    tier,
    tierMeta,
    authEnabled,
    rateLimitEnabled,
    rateLimitRps,
    isCustom,
    customMaxRps,
  };
}

/**
 * Single source of truth for API Gateway sustained capacity (req/sec) — used identically by simulation & Inspector UI!
 */
export function estimateApiGatewayCapacityRps(config?: ComponentConfig): number {
  const specs = resolveApiGatewaySpecs(config);
  if (specs.isCustom && specs.customMaxRps > 0) {
    return specs.customMaxRps;
  }
  // JWT / Auth verification adds ~15% CPU overhead per request
  const authFactor = specs.authEnabled ? 0.85 : 1.0;
  return specs.tierMeta.capacityRps * authFactor;
}

/**
 * HTTP URL route matcher with real API Gateway specificity precedence:
 *   100+ : Exact path match (e.g. "/monitoring" or "GET /read")
 *   50+  : Longest prefix wildcard match (e.g. "/api/*" matches "/api/v1/urls")
 *   20   : Method / Read-Write edge filter (when edge has no explicit routePath)
 *   10   : Catch-all wildcard ("*" or "/*" or unfiltered edge)
 *   0    : No match
 */
export function scoreApiGatewayRouteMatch(route: RouteFlow, edge: SystemEdge): number {
  const rawPattern = (edge.routePath ?? '').trim();
  const routePathLower = route.path.trim().toLowerCase() || '/';
  const routeMethodUpper = route.method.toUpperCase();

  // Explicit URL route rule on this outgoing arrow (supports comma-separated patterns like "/read, /health")
  if (rawPattern.length > 0) {
    const patterns = rawPattern
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);

    let best = 0;
    for (const pat of patterns) {
      if (pat === '*' || pat === '/*') {
        best = Math.max(best, 10);
        continue;
      }

      // Optional method prefix like "GET /read" or "POST /urls"
      const parts = pat.split(/\s+/);
      let reqMethod: string | null = null;
      let pathPat = pat;
      if (parts.length >= 2 && /^(GET|POST|PUT|DELETE)$/i.test(parts[0])) {
        reqMethod = parts[0].toUpperCase();
        pathPat = parts.slice(1).join(' ');
      }
      if (reqMethod && reqMethod !== routeMethodUpper) continue;

      const normPat = (pathPat.startsWith('/') ? pathPat : `/${pathPat}`).toLowerCase();

      if (normPat === routePathLower) {
        best = Math.max(best, 100 + normPat.length + (reqMethod ? 5 : 0));
      } else if (normPat.endsWith('/*')) {
        const prefix = normPat.slice(0, -1); // keeps trailing '/'
        const barePrefix = normPat.slice(0, -2); // without trailing '/'
        if (routePathLower === barePrefix || routePathLower.startsWith(prefix)) {
          best = Math.max(best, 50 + prefix.length + (reqMethod ? 5 : 0));
        }
      } else if (normPat.endsWith('*')) {
        const prefix = normPat.slice(0, -1);
        if (routePathLower.startsWith(prefix)) {
          best = Math.max(best, 50 + prefix.length + (reqMethod ? 5 : 0));
        }
      }
    }
    return best;
  }

  // Fallback to arrow's All / Reads / Writes filter when no explicit URL route is set
  const filter = edge.trafficFilter ?? 'all';
  if (filter === 'read') return route.isWrite ? 0 : 20;
  if (filter === 'write') return route.isWrite ? 20 : 0;
  return 10;
}

export const apiGatewayPlugin: ComponentPlugin = {
  meta: {
    type: 'api_gateway',
    name: 'API Gateway',
    shortName: 'API Gateway',
    category: 'network',
    description:
      'URL-based HTTP router that directs requests (e.g. /read, /write, /monitoring) to matching microservices with optional rate limiting & auth.',
    icon: 'Shield',
    accentColor: '#7c3aed',
    tintBg: '#f5f3ff',
    hasInput: true,
    hasOutput: true,
    defaultPattern: 'URL Router',
    patterns: [{ label: 'HTTP API Gateway (URL Path Routing)', value: 'URL Router' }],
  },
  defaultConfig: {
    gatewayTier: 'standard',
    authEnabled: false,
    rateLimitEnabled: false,
    rateLimitRps: 0,
    customSpecsEnabled: false,
    customMaxRps: 0,
  },
  fields: [
    {
      key: 'gatewayTier',
      label: 'API Gateway',
      type: 'api_gateway_config',
    },
  ],
  summarize(config: ComponentConfig): string {
    const specs = resolveApiGatewaySpecs(config);
    return `API Gateway · ${specs.tierMeta.label}`;
  },
  simulate(
    input: TrafficFlow,
    config: ComponentConfig,
    ctx: NodeSimulationContext
  ): NodeSimulationOutput {
    const incomingRps = input.readRps + input.writeRps;
    const specs = resolveApiGatewaySpecs(config);

    if (ctx.isDown) {
      return {
        outgoingFlow: { readRps: 0, writeRps: 0, dailyWriteGB: 0, routes: [] },
        cacheHitRps: 0,
        droppedRps: incomingRps,
        utilizationPct: 0,
        latencyMs: 0,
        projectedStorageGB: 0,
        storageLimitGB: 0,
        status: 'down',
        failureReason: 'API Gateway is paused/offline — all client API traffic is blocked.',
        summaryTag: 'Offline',
      };
    }

    // Optional Developer Rate Limiter: sheds excess requests cleanly with HTTP 429 BEFORE overloading downstream!
    let shedRps = 0;
    let allowedRatio = 1;
    if (specs.rateLimitEnabled && specs.rateLimitRps > 0 && incomingRps > specs.rateLimitRps) {
      shedRps = incomingRps - specs.rateLimitRps;
      allowedRatio = specs.rateLimitRps / incomingRps;
    }

    const admittedRps = incomingRps * allowedRatio;
    const capacityRps = estimateApiGatewayCapacityRps(config);
    const utilizationPct = capacityRps > 0 ? (admittedRps / capacityRps) * 100 : 0;

    const outcome = computeOverloadOutcome(admittedRps, utilizationPct);
    const passRatio = allowedRatio * outcome.passRatio;
    const totalDroppedRps = outcome.droppedRps;

    const baseLat = specs.tierMeta.baseLatencyMs + (specs.authEnabled ? 3.0 : 0);
    const latencyMs = computeQueueingLatency(baseLat, utilizationPct);
    const status = deriveStatus(
      utilizationPct,
      totalDroppedRps,
      false,
      incomingRps,
      outcome.isCrashed
    );

    let failureReason: string | undefined;
    if (outcome.isCrashed) {
      failureReason = `API Gateway overloaded at ${Math.round(utilizationPct)}% (${formatTrafficRate(admittedRps, ctx.displayUnit, false)} vs ~${formatTrafficRate(capacityRps, ctx.displayUnit, false)} max). Upgrade gateway tier or enable Rate Limiting in Developer Options.`;
    } else if (outcome.droppedRps > 0.01) {
      failureReason = `API Gateway saturated at ${Math.round(utilizationPct)}% — dropping ${formatTrafficRate(outcome.droppedRps, ctx.displayUnit, false)}.`;
    }

    const scaledRoutes = (input.routes ?? []).map((r) => ({
      ...r,
      rps: r.rps * passRatio,
    }));

    return {
      outgoingFlow: {
        readRps: input.readRps * passRatio,
        writeRps: input.writeRps * passRatio,
        dailyWriteGB: input.dailyWriteGB * passRatio,
        routes: scaledRoutes,
      },
      cacheHitRps: 0,
      droppedRps: totalDroppedRps,
      shedRps,
      utilizationPct,
      latencyMs,
      projectedStorageGB: 0,
      storageLimitGB: 0,
      status,
      failureReason,
      summaryTag:
        shedRps > 0.01
          ? `429 shedding ${formatTrafficRate(shedRps, ctx.displayUnit, false)}`
          : incomingRps > 0.01
            ? `${Math.round(utilizationPct)}% load`
            : specs.tierMeta.label,
    };
  },
};
