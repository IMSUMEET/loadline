import { formatTrafficRate } from '../registry/ComponentPlugin';
import type { AdvisorVerdict } from '../types';
import {
  defaultAdvisorRegistry,
  type AdvisorContext,
  type AdvisorRegistry,
  type AdvisorRule,
} from './AdvisorRule';

/**
 * Flags any component (Users, API Gateway, Load Balancer, Server) dropping unrouted URLs,
 * Reads, or Writes (HTTP 404 / No matching route).
 */
const unroutedTrafficRule: AdvisorRule = {
  id: 'unrouted-traffic',
  evaluate(ctx: AdvisorContext): AdvisorVerdict[] {
    const out: AdvisorVerdict[] = [];
    for (const node of ctx.nodes) {
      const m = ctx.nodeMetrics[node.id];
      if (!m || !m.unroutedRoutes || m.unroutedRoutes.length === 0) continue;
      const totalUnrouted = m.unroutedRoutes.reduce((s, r) => s + r.rps, 0);
      if (totalUnrouted <= 0.01) continue;

      const routeList = m.unroutedRoutes
        .slice(0, 3)
        .map((r) => `${r.method} ${r.path} (${formatTrafficRate(r.rps, ctx.displayUnit, false)})`)
        .join(', ');
      const shortNames = m.unroutedRoutes
        .slice(0, 2)
        .map((r) => r.path)
        .join(', ');

      out.push({
        id: `unrouted-${node.id}`,
        ruleId: 'unrouted-traffic',
        severity: 'critical',
        title: `${node.label}: Dropping ${shortNames} (${formatTrafficRate(totalUnrouted, ctx.displayUnit, false)})`,
        summary: `No downstream route matched ${routeList}.`,
        suggestion: `Select ${node.label} (or its outgoing arrows) and assign ${shortNames} or "All" to a target service.`,
        affectedNodeId: node.id,
      });
    }
    return out;
  },
};

/**
 * Flags overloaded, crashed, storage-full, or read-replica write-rejected components.
 */
const componentOverloadRule: AdvisorRule = {
  id: 'component-overload',
  evaluate(ctx: AdvisorContext): AdvisorVerdict[] {
    const out: AdvisorVerdict[] = [];
    for (const node of ctx.nodes) {
      const m = ctx.nodeMetrics[node.id];
      if (!m) continue;
      // Avoid duplicating pure unrouted-only critical states already reported above
      const hasUnroutedOnly =
        m.status === 'critical' &&
        (m.unroutedRoutes?.length ?? 0) > 0 &&
        m.utilizationPct < 95;
      if (hasUnroutedOnly) continue;

      if (m.status === 'down') {
        if (m.incomingRps > 0.01 || m.failureReason) {
          out.push({
            id: `down-${node.id}`,
            ruleId: 'component-overload',
            severity: 'critical',
            title: `${node.label} is Paused (Offline)`,
            summary: m.failureReason ?? `${node.label} is offline and unable to process requests.`,
            suggestion: `Bring ${node.label} back online or enable Automatic Failover / fallback capacity.`,
            affectedNodeId: node.id,
          });
        }
        continue;
      }

      if (m.status === 'failed' || m.status === 'critical') {
        out.push({
          id: `overload-${node.id}`,
          ruleId: 'component-overload',
          severity: 'critical',
          title: `${node.label} ${m.status === 'failed' ? 'Crashed' : 'Saturated'} (${Math.round(m.utilizationPct)}% load)`,
          summary:
            m.failureReason ??
            `Receiving ${formatTrafficRate(m.incomingRps, ctx.displayUnit, false)} with ${formatTrafficRate(m.droppedRps, ctx.displayUnit, false)} dropped.`,
          suggestion: `Click ${node.label} to scale up, add horizontal capacity, or offload load with a cache.`,
          affectedNodeId: node.id,
        });
      } else if (m.status === 'warning') {
        out.push({
          id: `warn-${node.id}`,
          ruleId: 'component-overload',
          severity: 'warning',
          title: `${node.label} Running Hot (${Math.round(m.utilizationPct)}% load)`,
          summary:
            m.failureReason ??
            `${node.label} is approaching saturation at ${formatTrafficRate(m.incomingRps, ctx.displayUnit, false)}.`,
          suggestion: `Consider scaling ${node.label} up before traffic spikes push it over 100%.`,
          affectedNodeId: node.id,
        });
      }
    }
    return out;
  },
};

/**
 * Flags active HTTP 429 rate limiting on API Gateways so users clearly see shed traffic.
 */
const rateLimitingRule: AdvisorRule = {
  id: 'rate-limiting-active',
  evaluate(ctx: AdvisorContext): AdvisorVerdict[] {
    const out: AdvisorVerdict[] = [];
    for (const node of ctx.nodes) {
      const m = ctx.nodeMetrics[node.id];
      if (!m || m.shedRps <= 0.01) continue;
      out.push({
        id: `ratelimit-${node.id}`,
        ruleId: 'rate-limiting-active',
        severity: 'warning',
        title: `${node.label}: HTTP 429 Shedding ${formatTrafficRate(m.shedRps, ctx.displayUnit, false)}`,
        summary: `Rate limiting is capping downstream load and returning HTTP 429 to excess requests.`,
        suggestion: `Adjust Max Allowed (/sec) in ${node.label}'s Developer Options if you want to allow more traffic through.`,
        affectedNodeId: node.id,
      });
    }
    return out;
  },
};

export function registerBuiltinAdvisorRules(
  registry: AdvisorRegistry = defaultAdvisorRegistry
): AdvisorRegistry {
  registry.register(unroutedTrafficRule);
  registry.register(componentOverloadRule);
  registry.register(rateLimitingRule);
  return registry;
}
