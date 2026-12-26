import type {
  ComponentConfig,
  HttpMethod,
  RouteFlow,
  SystemEdge,
  SystemNode,
  TimeUnit,
  TrafficEndpoint,
  TrafficFlow,
} from '../types';
import {
  formatTrafficRate,
  volumeToRps,
  type ComponentPlugin,
  type NodeSimulationContext,
  type NodeSimulationOutput,
} from '../registry/ComponentPlugin';

const VALID_METHODS = new Set<HttpMethod>(['GET', 'POST', 'PUT', 'DELETE']);

/** Distinct high-contrast packet colors for custom URLs (Crimson #ef4444 stays reserved for Drop!) */
export const ENDPOINT_COLOR_PALETTE = [
  '#0284c7', // Ocean Blue
  '#10b981', // Emerald
  '#7c3aed', // Violet
  '#f59e0b', // Amber
  '#db2777', // Pink
  '#0891b2', // Cyan
  '#ea580c', // Orange
] as const;

export function resolveEndpointColor(
  ep: Pick<TrafficEndpoint, 'method' | 'color'>,
  index: number
): string {
  if (ep.color && /^#[0-9a-fA-F]{6}$/.test(ep.color)) return ep.color;
  if (index === 0) return isWriteMethod(ep.method) ? '#10b981' : '#0284c7';
  if (index === 1) return isWriteMethod(ep.method) ? '#10b981' : '#7c3aed';
  return ENDPOINT_COLOR_PALETTE[index % ENDPOINT_COLOR_PALETTE.length];
}

export function normalizeEndpointPath(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '/';
  if (trimmed === '*') return '*';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

export function isWriteMethod(method: HttpMethod): boolean {
  return method !== 'GET';
}

/** Parses custom user-defined endpoints from config.endpointsJson (returns [] if not configured). */
export function parseTrafficEndpoints(config?: ComponentConfig): TrafficEndpoint[] {
  const raw = config?.endpointsJson;
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    const out: TrafficEndpoint[] = [];
    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      if (!item || typeof item !== 'object') continue;
      const methodRaw = String(item.method ?? 'GET').toUpperCase() as HttpMethod;
      const method: HttpMethod = VALID_METHODS.has(methodRaw) ? methodRaw : 'GET';
      const path = normalizeEndpointPath(String(item.path ?? '/'));
      const share = Number(item.sharePct ?? 0);
      const rawColor = typeof item.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(item.color)
        ? item.color
        : undefined;
      out.push({
        id: String(item.id ?? `ep-${i}`),
        method,
        path,
        sharePct: Number.isFinite(share) ? Math.max(0, share) : 0,
        color: rawColor ?? resolveEndpointColor({ method }, i),
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function serializeTrafficEndpoints(endpoints: TrafficEndpoint[]): string {
  return JSON.stringify(endpoints);
}

/**
 * Returns the effective normalized endpoint breakdown for a Users node.
 * When custom endpoints are NOT configured, cleanly synthesizes GET /read & POST /write from readPercent!
 */
export function getEffectiveTrafficEndpoints(config?: ComponentConfig): {
  isCustom: boolean;
  endpoints: TrafficEndpoint[];
  effectiveReadPct: number;
} {
  const custom = parseTrafficEndpoints(config);
  if (custom.length > 0) {
    const totalShare = custom.reduce((s, ep) => s + Math.max(0, ep.sharePct), 0);
    const normalized = custom.map((ep) => ({
      ...ep,
      sharePct: totalShare > 0 ? (Math.max(0, ep.sharePct) / totalShare) * 100 : 100 / custom.length,
    }));
    const readShare = normalized
      .filter((ep) => !isWriteMethod(ep.method))
      .reduce((s, ep) => s + ep.sharePct, 0);
    return {
      isCustom: true,
      endpoints: custom,
      effectiveReadPct: Math.round(readShare),
    };
  }

  const readPct = Math.min(100, Math.max(0, Math.round(Number(config?.readPercent ?? 80))));
  const writePct = 100 - readPct;
  const defaults: TrafficEndpoint[] = [];
  if (readPct > 0) {
    defaults.push({ id: 'default-read', method: 'GET', path: '/read', sharePct: readPct, color: '#0284c7' });
  }
  if (writePct > 0) {
    defaults.push({ id: 'default-write', method: 'POST', path: '/write', sharePct: writePct, color: '#10b981' });
  }
  return {
    isCustom: false,
    endpoints: defaults,
    effectiveReadPct: readPct,
  };
}

/**
 * Returns all unique URL routes currently defined across all Users/Traffic components in the system.
 * Automatically updates as URLs are added or removed anywhere on the canvas!
 */
export function getSystemAvailableRoutes(nodes: SystemNode[]): TrafficEndpoint[] {
  const seen = new Map<string, TrafficEndpoint>();
  for (const node of nodes) {
    if (node.type !== 'traffic') continue;
    const { endpoints } = getEffectiveTrafficEndpoints(node.config);
    for (const ep of endpoints) {
      const normPath = normalizeEndpointPath(ep.path);
      const key = normPath.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, { ...ep, path: normPath });
      }
    }
  }
  return Array.from(seen.values());
}

/**
 * Removes any exact URL routes from edges when those URLs no longer exist anywhere in the system.
 * Preserves explicit wildcards ('*', '/*', '/api/*') untouched.
 * When prevNodes is provided, preserves Read-only vs Write-only intent if an arrow's custom URLs
 * are removed (e.g. toggling Custom URLs OFF on URL Shortener keeps /{code} as Read and /api/urls as Write!).
 */
export function pruneStaleEdgeRoutes(
  nodes: SystemNode[],
  edges: SystemEdge[],
  prevNodes?: SystemNode[]
): SystemEdge[] {
  const availablePaths = new Set(
    getSystemAvailableRoutes(nodes).map((ep) => normalizeEndpointPath(ep.path).toLowerCase())
  );
  const prevRouteMap = new Map<string, boolean>();
  if (prevNodes) {
    for (const ep of getSystemAvailableRoutes(prevNodes)) {
      prevRouteMap.set(normalizeEndpointPath(ep.path).toLowerCase(), isWriteMethod(ep.method));
    }
  }

  let changed = false;
  const nextEdges = edges.map((edge) => {
    const raw = (edge.routePath ?? '').trim();
    if (!raw) return edge;

    const parts = raw
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);

    const removedPaths: string[] = [];
    const kept = parts.filter((pat) => {
      if (pat.includes('*')) return true; // Keep explicit wildcards
      const tokens = pat.split(/\s+/);
      const pathOnly =
        tokens.length >= 2 && /^(GET|POST|PUT|DELETE)$/i.test(tokens[0])
          ? tokens.slice(1).join(' ')
          : pat;
      const norm = normalizeEndpointPath(pathOnly).toLowerCase();
      if (availablePaths.has(norm)) return true;
      removedPaths.push(norm);
      return false;
    });

    const nextRoutePath = kept.join(', ');
    if (nextRoutePath === raw) return edge;
    changed = true;

    // If all explicit URLs on this arrow were removed, preserve Read vs Write intent instead of silently becoming 50/50 All!
    if (!nextRoutePath && removedPaths.length > 0 && prevRouteMap.size > 0) {
      const removedKinds = removedPaths
        .map((p) => prevRouteMap.get(p))
        .filter((v): v is boolean => typeof v === 'boolean');
      if (removedKinds.length > 0) {
        const allWrite = removedKinds.every((w) => w);
        const allRead = removedKinds.every((w) => !w);
        if (allWrite) return { ...edge, routePath: '', trafficFilter: 'write' as const };
        if (allRead) return { ...edge, routePath: '', trafficFilter: 'read' as const };
      }
    }

    return { ...edge, routePath: nextRoutePath };
  });

  return changed ? nextEdges : edges;
}

export const trafficPlugin: ComponentPlugin = {
  meta: {
    type: 'traffic',
    name: 'Users / Traffic',
    shortName: 'Users',
    category: 'traffic',
    description:
      'Entry point for user traffic in any unit you choose, with optional granular URL endpoints (e.g. GET /read, POST /write, GET /monitoring).',
    icon: 'Users',
    accentColor: '#0284c7',
    tintBg: '#e0f2fe',
    hasInput: false,
    hasOutput: true,
    defaultPattern: 'Web & Mobile',
    patterns: [
      { label: 'Web & Mobile Clients', value: 'Web & Mobile' },
      { label: 'API Consumers', value: 'API Clients' },
      { label: 'IoT / Event Producers', value: 'Event Producers' },
      { label: 'Internal Services', value: 'Internal Traffic' },
    ],
  },
  defaultConfig: {
    unitName: 'requests',
    volume: 60000,
    timeUnit: 'min',
    readPercent: 80,
    endpointsJson: '',
  },
  fields: [
    // Ordered intentionally: What we are measuring FIRST, then Volume & Time Window, then Split & Granular URLs!
    {
      key: 'unitName',
      label: 'What are you measuring?',
      type: 'text',
      placeholder: 'Rename unit (e.g. requests, clicks, orders)',
    },
    {
      key: 'volume',
      label: 'Traffic Volume',
      type: 'number',
      min: 0,
      max: 500_000_000,
      step: 1,
    },
    {
      key: 'timeUnit',
      label: 'Time Window',
      type: 'select',
      options: [
        { label: 'Per Second (/sec)', value: 'sec' },
        { label: 'Per Minute (/min)', value: 'min' },
        { label: 'Per Hour (/hour)', value: 'hour' },
        { label: 'Per Day (/day)', value: 'day' },
      ],
    },
    {
      key: 'readPercent',
      label: 'Read vs. Write Split',
      type: 'read_write_split',
      min: 0,
      max: 100,
      step: 5,
    },
    {
      key: 'endpointsJson',
      label: 'URL Endpoints',
      type: 'traffic_endpoints',
    },
  ],
  summarize(config: ComponentConfig, pattern?: string): string {
    const { isCustom, endpoints, effectiveReadPct } = getEffectiveTrafficEndpoints(config);
    if (isCustom) {
      return `${pattern || 'Web & Mobile'} · ${endpoints.length} URLs`;
    }
    return `${pattern || 'Web & Mobile'} · ${effectiveReadPct}R/${100 - effectiveReadPct}W`;
  },
  simulate(
    _input: TrafficFlow,
    config: ComponentConfig,
    ctx: NodeSimulationContext
  ): NodeSimulationOutput {
    if (ctx.isDown) {
      return {
        outgoingFlow: { readRps: 0, writeRps: 0, dailyWriteGB: 0, routes: [] },
        cacheHitRps: 0,
        droppedRps: 0,
        utilizationPct: 0,
        latencyMs: 0,
        projectedStorageGB: 0,
        storageLimitGB: 0,
        status: 'down',
        summaryTag: 'Paused',
      };
    }

    const baseVolume = Math.max(0, Number(config.volume ?? 60000));
    const timeUnit = (String(config.timeUnit ?? 'min') as TimeUnit) || 'min';
    const totalRps = volumeToRps(baseVolume * ctx.scenario.trafficMultiplier, timeUnit);

    const { endpoints } = getEffectiveTrafficEndpoints(config);
    const totalShare = endpoints.reduce((s, ep) => s + Math.max(0, ep.sharePct), 0);

    const routes: RouteFlow[] = [];
    let readRps = 0;
    let writeRps = 0;

    if (totalRps > 0 && endpoints.length > 0) {
      endpoints.forEach((ep, idx) => {
        const frac = totalShare > 0 ? Math.max(0, ep.sharePct) / totalShare : 1 / endpoints.length;
        const rps = totalRps * frac;
        if (rps <= 0) return;
        const write = isWriteMethod(ep.method);
        if (write) writeRps += rps;
        else readRps += rps;
        routes.push({
          method: ep.method,
          path: normalizeEndpointPath(ep.path),
          isWrite: write,
          rps,
          color: resolveEndpointColor(ep, idx),
        });
      });
    }

    const avgDailyWrites = (writeRps / 3) * 86400;
    const dailyWriteGB = (avgDailyWrites * 0.5) / (1024 * 1024);

    return {
      outgoingFlow: {
        readRps,
        writeRps,
        dailyWriteGB,
        routes,
      },
      cacheHitRps: 0,
      droppedRps: 0,
      utilizationPct: totalRps > 0 ? Math.min(100, Math.max(15, Math.log10(totalRps * 60 + 1) * 16)) : 0,
      latencyMs: 0,
      projectedStorageGB: 0,
      storageLimitGB: 0,
      status: totalRps > 0 ? 'healthy' : 'idle',
      summaryTag: formatTrafficRate(totalRps, ctx.displayUnit),
    };
  },
};
