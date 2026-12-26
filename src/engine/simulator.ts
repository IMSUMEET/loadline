import type {
  DisplayUnit,
  EdgeFlow,
  HealthStatus,
  NodeMetrics,
  RouteFlow,
  ScenarioSettings,
  SimulationResult,
  SystemEdge,
  SystemNode,
  SystemSummary,
  TimeUnit,
  TrafficFlow,
} from './types';
import { defaultComponentRegistry, type ComponentRegistry } from './registry/ComponentRegistry';
import { formatTrafficRate } from './registry/ComponentPlugin';
import { registerBuiltinPlugins } from './plugins/registerBuiltinPlugins';
import { estimateServerCapacityRps, getServerBaseLatencyMs } from './plugins/serverPlugin';
import {
  estimateLoadBalancerCapacityRps,
  LB_BASE_LATENCY_MS,
  normalizeLbAlgorithm,
} from './plugins/loadBalancerPlugin';
import {
  estimateApiGatewayCapacityRps,
  resolveApiGatewaySpecs,
  scoreApiGatewayRouteMatch,
} from './plugins/apiGatewayPlugin';
import { estimateCacheCapacityRps, resolveCacheSpecs } from './plugins/cachePlugin';
import { estimateDatabaseCapacityRps, resolveDatabaseSpecs } from './plugins/databasePlugin';
import { defaultAdvisorRegistry, type AdvisorRegistry } from './advisor/AdvisorRule';
import { registerBuiltinAdvisorRules } from './advisor/builtinRules';
import type { LoadBalancerAlgorithm } from './types';

interface TargetProfile {
  edge: SystemEdge;
  capRps: number;
  baseLatencyMs: number;
}

/** Smooth, strictly increasing queueing latency curve for equilibrium LB solvers. */
function smoothTargetLatencyMs(baseLatencyMs: number, rps: number, capRps: number): number {
  const u = Math.max(0, rps / Math.max(1, capRps));
  if (u < 0.6) return baseLatencyMs * (1 + u * 0.25);
  if (u <= 0.96) return baseLatencyMs / (1 - Math.pow(u, 2.2));
  const atKnee = baseLatencyMs / (1 - Math.pow(0.96, 2.2));
  return atKnee * (1 + (u - 0.96) * 18);
}

function getTargetProfile(
  edge: SystemEdge,
  nodeMap: Map<string, SystemNode>,
  readFraction: number
): TargetProfile {
  const target = edge.target ? nodeMap.get(edge.target) : undefined;
  if (target?.type === 'server') {
    return {
      edge,
      capRps: Math.max(10, estimateServerCapacityRps(target.config, target.pattern || 'App Server', readFraction)),
      baseLatencyMs: getServerBaseLatencyMs(target.pattern || 'App Server'),
    };
  }
  if (target?.type === 'load_balancer') {
    return {
      edge,
      capRps: Math.max(10, estimateLoadBalancerCapacityRps(target.config)),
      baseLatencyMs: LB_BASE_LATENCY_MS,
    };
  }
  if (target?.type === 'api_gateway') {
    const specs = resolveApiGatewaySpecs(target.config);
    return {
      edge,
      capRps: Math.max(10, estimateApiGatewayCapacityRps(target.config)),
      baseLatencyMs: specs.tierMeta.baseLatencyMs + (specs.authEnabled ? 3.0 : 0),
    };
  }
  if (target?.type === 'cache') {
    return {
      edge,
      capRps: Math.max(10, estimateCacheCapacityRps(target.config, readFraction)),
      baseLatencyMs: 0.8,
    };
  }
  if (target?.type === 'database') {
    const specs = resolveDatabaseSpecs(target.config);
    const lat =
      readFraction * specs.engineMeta.baseReadLatencyMs +
      (1 - readFraction) * specs.engineMeta.baseWriteLatencyMs;
    return {
      edge,
      capRps: Math.max(10, estimateDatabaseCapacityRps(target.config, readFraction)),
      baseLatencyMs: lat,
    };
  }
  return { edge, capRps: 4000, baseLatencyMs: 10 };
}

/**
 * Computes exact per-edge traffic shares (summing to 1.0) for a Load Balancer's active algorithm.
 */
function solveLoadBalancerShares(
  eligibleEdges: SystemEdge[],
  totalRps: number,
  algorithm: LoadBalancerAlgorithm,
  readFraction: number,
  skipDownTargets: boolean,
  nodeMap: Map<string, SystemNode>
): Map<string, number> {
  const shares = new Map<string, number>();
  const active = skipDownTargets
    ? eligibleEdges.filter((e) => !e.target || !nodeMap.get(e.target)?.isDown)
    : eligibleEdges;

  if (active.length === 0) return shares;
  if (active.length === 1) {
    shares.set(active[0].id, 1);
    return shares;
  }

  // 1. Round Robin: strict equal 1/N split regardless of server size or edge weights
  if (algorithm === 'round_robin') {
    const eq = 1 / active.length;
    for (const e of active) shares.set(e.id, eq);
    return shares;
  }

  // 2. Weighted Round Robin: proportional to each arrow's configured weight (1x..4x)
  if (algorithm === 'weighted_round_robin') {
    const weights = active.map((e) => {
      const w = Number(e.trafficWeight ?? 1);
      return Math.max(0.1, Number.isFinite(w) ? w : 1);
    });
    const sum = weights.reduce((a, b) => a + b, 0);
    active.forEach((e, i) => shares.set(e.id, weights[i] / sum));
    return shares;
  }

  // 3. IP Hash (Sticky Sessions): deterministic Zipf client bucket skew across targets
  if (algorithm === 'ip_hash') {
    const weights = active.map((_, idx) => 1 / Math.pow(idx + 1, 0.55));
    const sum = weights.reduce((a, b) => a + b, 0);
    active.forEach((e, i) => shares.set(e.id, weights[i] / sum));
    return shares;
  }

  const profiles = active.map((e) => getTargetProfile(e, nodeMap, readFraction));

  // 4. Least Connections: Little's Law steady-state equilibrium (λ_i * W_i(λ_i) = K)
  if (algorithm === 'least_connections') {
    if (totalRps <= 0.01) {
      const weights = profiles.map((p) => 1 / Math.max(0.5, p.baseLatencyMs));
      const sum = weights.reduce((a, b) => a + b, 0);
      profiles.forEach((p, i) => shares.set(p.edge.id, weights[i] / sum));
      return shares;
    }

    const lambdaForConns = (p: TargetProfile, targetConns: number): number => {
      if (targetConns <= 0) return 0;
      let lo = 0;
      let hi = totalRps;
      for (let iter = 0; iter < 26; iter++) {
        const mid = (lo + hi) * 0.5;
        const conns = mid * smoothTargetLatencyMs(p.baseLatencyMs, mid, p.capRps);
        if (conns < targetConns) lo = mid;
        else hi = mid;
      }
      return (lo + hi) * 0.5;
    };

    let kLo = 0;
    let kHi = Math.max(
      1,
      ...profiles.map((p) => totalRps * smoothTargetLatencyMs(p.baseLatencyMs, totalRps, p.capRps))
    );
    for (let iter = 0; iter < 30; iter++) {
      const kMid = (kLo + kHi) * 0.5;
      let sumLambda = 0;
      for (const p of profiles) sumLambda += lambdaForConns(p, kMid);
      if (sumLambda < totalRps) kLo = kMid;
      else kHi = kMid;
    }

    const kEq = (kLo + kHi) * 0.5;
    const lambdas = profiles.map((p) => lambdaForConns(p, kEq));
    const sum = lambdas.reduce((a, b) => a + b, 0) || 1;
    profiles.forEach((p, i) => shares.set(p.edge.id, lambdas[i] / sum));
    return shares;
  }

  // 5. Least Response Time: equalizes live response time W_i(λ_i) = T (with 3% probe floor for slower targets)
  if (totalRps <= 0.01) {
    const weights = profiles.map((p) => p.capRps / Math.max(0.5, p.baseLatencyMs));
    const sum = weights.reduce((a, b) => a + b, 0);
    profiles.forEach((p, i) => shares.set(p.edge.id, weights[i] / sum));
    return shares;
  }

  const probeShare = Math.min(0.03, 0.15 / profiles.length);
  const probeRps = totalRps * probeShare;
  const flexRps = Math.max(0, totalRps - probeRps * profiles.length);

  const deltaForLatency = (p: TargetProfile, targetLat: number): number => {
    const latAtProbe = smoothTargetLatencyMs(p.baseLatencyMs, probeRps, p.capRps);
    if (targetLat <= latAtProbe) return 0;
    let lo = 0;
    let hi = flexRps;
    for (let iter = 0; iter < 26; iter++) {
      const mid = (lo + hi) * 0.5;
      const lat = smoothTargetLatencyMs(p.baseLatencyMs, probeRps + mid, p.capRps);
      if (lat < targetLat) lo = mid;
      else hi = mid;
    }
    return (lo + hi) * 0.5;
  };

  let tLo = Math.min(...profiles.map((p) => p.baseLatencyMs));
  let tHi = Math.max(
    tLo + 1,
    ...profiles.map((p) => smoothTargetLatencyMs(p.baseLatencyMs, probeRps + flexRps, p.capRps))
  );
  for (let iter = 0; iter < 30; iter++) {
    const tMid = (tLo + tHi) * 0.5;
    let sumDelta = 0;
    for (const p of profiles) sumDelta += deltaForLatency(p, tMid);
    if (sumDelta < flexRps) tLo = tMid;
    else tHi = tMid;
  }

  const tEq = (tLo + tHi) * 0.5;
  const totals = profiles.map((p) => probeRps + deltaForLatency(p, tEq));
  const sum = totals.reduce((a, b) => a + b, 0) || 1;
  profiles.forEach((p, i) => shares.set(p.edge.id, totals[i] / sum));
  return shares;
}

const EMPTY_FLOW: TrafficFlow = {
  readRps: 0,
  writeRps: 0,
  dailyWriteGB: 0,
  routes: [],
};

function mergeRouteLists(a: RouteFlow[] = [], b: RouteFlow[] = []): RouteFlow[] {
  if (a.length === 0) return b.map((r) => ({ ...r }));
  if (b.length === 0) return a.map((r) => ({ ...r }));
  const map = new Map<string, RouteFlow>();
  for (const r of [...a, ...b]) {
    if (r.rps <= 0) continue;
    const key = `${r.method} ${r.path}`;
    const existing = map.get(key);
    if (existing) {
      existing.rps += r.rps;
    } else {
      map.set(key, { ...r });
    }
  }
  return Array.from(map.values());
}

function mergeFlows(a: TrafficFlow, b: TrafficFlow): TrafficFlow {
  return {
    readRps: a.readRps + b.readRps,
    writeRps: a.writeRps + b.writeRps,
    dailyWriteGB: a.dailyWriteGB + b.dailyWriteGB,
    routes: mergeRouteLists(a.routes, b.routes),
  };
}

function ensureRoutesForFlow(flow: TrafficFlow): RouteFlow[] {
  if (flow.routes && flow.routes.length > 0) {
    return flow.routes.filter((r) => r.rps > 0);
  }
  const synthetic: RouteFlow[] = [];
  if (flow.readRps > 0.001) {
    synthetic.push({ method: 'GET', path: '/read', isWrite: false, rps: flow.readRps });
  }
  if (flow.writeRps > 0.001) {
    synthetic.push({ method: 'POST', path: '/write', isWrite: true, rps: flow.writeRps });
  }
  return synthetic;
}

function resolveDisplayUnit(nodes: SystemNode[]): DisplayUnit {
  const firstTraffic = nodes.find((n) => n.type === 'traffic');
  if (!firstTraffic) return { unitName: 'requests', timeUnit: 'min' };
  return {
    unitName: String(firstTraffic.config.unitName ?? 'requests').trim() || 'requests',
    timeUnit: (String(firstTraffic.config.timeUnit ?? 'min') as TimeUnit) || 'min',
  };
}

function topologicalOrderIds(
  allIds: string[],
  edges: SystemEdge[],
  nodeMap: Map<string, SystemNode>
): string[] {
  const idSet = new Set(allIds);
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const id of allIds) {
    inDegree.set(id, 0);
    adjacency.set(id, []);
  }

  for (const e of edges) {
    if (!e.source || !e.target || !idSet.has(e.source) || !idSet.has(e.target) || e.source === e.target) continue;
    // Traffic sources (Users) have no inputs — never let a reverse arrow delay them behind downstream nodes!
    if (nodeMap.get(e.target)?.type === 'traffic') continue;
    adjacency.get(e.source)!.push(e.target);
    inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
  }

  const ordered: string[] = [];
  const visited = new Set<string>();
  const queue: string[] = [];

  // Always seed traffic sources first, then any other zero-inDegree nodes
  for (const id of allIds) {
    if (nodeMap.get(id)?.type === 'traffic' && (inDegree.get(id) ?? 0) === 0) {
      queue.push(id);
    }
  }
  for (const id of allIds) {
    if (nodeMap.get(id)?.type !== 'traffic' && (inDegree.get(id) ?? 0) === 0) {
      queue.push(id);
    }
  }

  const drainQueue = () => {
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (visited.has(id)) continue;
      visited.add(id);
      ordered.push(id);

      for (const next of adjacency.get(id) ?? []) {
        const deg = (inDegree.get(next) ?? 1) - 1;
        inDegree.set(next, deg);
        if (deg <= 0 && !visited.has(next)) queue.push(next);
      }
    }
  };

  drainQueue();

  // If any downstream cycle left unvisited nodes, break it cleanly from lowest remaining inDegree
  while (visited.size < allIds.length) {
    let bestId: string | null = null;
    let bestDeg = Infinity;
    for (const id of allIds) {
      if (visited.has(id)) continue;
      const deg = inDegree.get(id) ?? 0;
      if (deg < bestDeg) {
        bestDeg = deg;
        bestId = id;
      }
    }
    if (!bestId) break;
    queue.push(bestId);
    drainQueue();
  }

  return ordered;
}

/**
 * Pure, framework-agnostic simulation runner.
 * STRICT PHYSICS: ONLY real registered System Components can generate, process, or forward traffic.
 * Whiteboard sticky notes, text boxes, and shapes can NEVER process or emit traffic!
 */
export function runSimulation(
  nodes: SystemNode[],
  edges: SystemEdge[],
  scenario: ScenarioSettings,
  componentRegistry: ComponentRegistry = registerBuiltinPlugins(defaultComponentRegistry),
  advisorRegistry: AdvisorRegistry = registerBuiltinAdvisorRules(defaultAdvisorRegistry)
): SimulationResult {
  const displayUnit = resolveDisplayUnit(nodes);
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const trafficEdges = edges.filter((e) => (e.kind ?? 'traffic') === 'traffic');

  // Include all node IDs referenced by traffic edges (both system components AND whiteboard shapes/notes!)
  const allIdSet = new Set<string>(nodes.map((n) => n.id));
  for (const e of trafficEdges) {
    if (e.source) allIdSet.add(e.source);
    if (e.target) allIdSet.add(e.target);
  }
  const allIds = Array.from(allIdSet);

  const outgoingEdgesByNode = new Map<string, SystemEdge[]>();
  const incomingFlowByNode = new Map<string, TrafficFlow>();

  for (const id of allIds) {
    outgoingEdgesByNode.set(id, []);
    incomingFlowByNode.set(id, { ...EMPTY_FLOW });
  }

  for (const e of trafficEdges) {
    if (e.source && e.source !== e.target) {
      outgoingEdgesByNode.get(e.source)!.push(e);
    }
  }

  const orderedIds = topologicalOrderIds(allIds, trafficEdges, nodeMap);
  const nodeMetrics: Record<string, NodeMetrics> = {};
  const edgeFlows: Record<string, EdgeFlow> = {};

  for (const id of orderedIds) {
    const sysNode = nodeMap.get(id);
    const input = incomingFlowByNode.get(id) ?? { ...EMPTY_FLOW };
    const outEdges = outgoingEdgesByNode.get(id) ?? [];

    // Non-system whiteboard annotations (sticky notes, shapes, text) CANNOT process or emit traffic!
    let outgoingFlow: TrafficFlow = { ...EMPTY_FLOW };
    let nodeStatus: HealthStatus = 'idle';

    if (sysNode && componentRegistry.has(sysNode.type)) {
      const plugin = componentRegistry.get(sysNode.type);
      const healthyOutEdges = outEdges.filter((e) => !e.target || !nodeMap.get(e.target)?.isDown);

      const output = plugin.simulate(input, sysNode.config, {
        scenario,
        pattern: sysNode.pattern || plugin.meta.defaultPattern,
        isDown: Boolean(sysNode.isDown),
        outgoingCount: outEdges.length,
        healthyOutgoingCount: healthyOutEdges.length,
        displayUnit,
      });

      outgoingFlow = output.outgoingFlow;
      nodeStatus = output.status;

      const incomingRps =
        sysNode.type === 'traffic'
          ? output.outgoingFlow.readRps + output.outgoingFlow.writeRps
          : input.readRps + input.writeRps;
      const readRps = sysNode.type === 'traffic' ? output.outgoingFlow.readRps : input.readRps;
      const writeRps = sysNode.type === 'traffic' ? output.outgoingFlow.writeRps : input.writeRps;

      const nodeRoutes =
        sysNode.type === 'traffic' ? output.outgoingFlow.routes ?? [] : input.routes ?? [];

      nodeMetrics[sysNode.id] = {
        nodeId: sysNode.id,
        incomingRps,
        readRps,
        writeRps,
        cacheHitRps: output.cacheHitRps,
        droppedRps: output.droppedRps,
        shedRps: output.shedRps ?? 0,
        utilizationPct: output.utilizationPct,
        latencyMs: output.latencyMs,
        projectedStorageGB: output.projectedStorageGB,
        storageLimitGB: output.storageLimitGB,
        status: output.status,
        failureReason: output.failureReason,
        summaryTag: output.summaryTag,
        routes: nodeRoutes,
      };
    }

    if (outEdges.length > 0) {
      const isLb = sysNode?.type === 'load_balancer';
      const skipDownTargets = isLb && sysNode.config.healthChecks === true;
      const lbAlgo = isLb ? normalizeLbAlgorithm(sysNode.config.algorithm) : 'round_robin';

      // Unified URL-aware routing across EVERY component (API Gateway, Load Balancer, Users, Server)!
      // Precedence per incoming URL route: Exact URL > Prefix Wildcard (/api/*) > Read/Write filter > Catch-All (*)
      const incomingRoutes = ensureRoutesForFlow(outgoingFlow);
      const totalWriteOut = Math.max(0, outgoingFlow.writeRps);
      const edgeBuckets = new Map<
        string,
        { readRps: number; writeRps: number; dailyWriteGB: number; routes: RouteFlow[] }
      >();
      for (const e of outEdges) {
        edgeBuckets.set(e.id, { readRps: 0, writeRps: 0, dailyWriteGB: 0, routes: [] });
      }

      const safeW = (e: SystemEdge) => {
        const w = Number(e.trafficWeight ?? 1);
        return Math.max(0.1, Number.isFinite(w) ? w : 1);
      };

      // Group incoming routes that resolve to the EXACT same winning set of outgoing edges
      // so Load Balancer equilibrium solvers (Least Connections / Least Response Time) balance on true combined load!
      const poolGroups = new Map<string, { winners: SystemEdge[]; routes: RouteFlow[] }>();
      const unroutedRoutes: RouteFlow[] = [];

      for (const route of incomingRoutes) {
        if (route.rps <= 0.001) continue;
        let bestScore = 0;
        const scored: { edge: SystemEdge; score: number }[] = [];
        for (const e of outEdges) {
          const sc = scoreApiGatewayRouteMatch(route, e);
          if (sc > 0) {
            scored.push({ edge: e, score: sc });
            if (sc > bestScore) bestScore = sc;
          }
        }

        if (bestScore <= 0) {
          unroutedRoutes.push({ ...route });
          continue;
        }

        const winners = scored.filter((s) => s.score === bestScore).map((s) => s.edge);
        const key = winners.map((e) => e.id).join('|');
        const existing = poolGroups.get(key);
        if (existing) {
          existing.routes.push(route);
        } else {
          poolGroups.set(key, { winners, routes: [route] });
        }
      }

      for (const { winners, routes } of poolGroups.values()) {
        // Real Topology-Aware Caching Physics when a Server connects to BOTH a Redis Cache AND a Database/Origin:
        // 1. Cache-Aside:
        //    - Reads: 100% check Redis; ONLY Cache Misses ((1 - hitRate)%) spill to DB (100% if Redis is paused -> Thundering Herd!)
        //    - Writes: 100% go straight to DB
        // 2. Read-Through (Hybrid App -> Redis -> DB AND App -> DB):
        //    - Reads: 100% go through App -> Redis (which forwards only misses to DB — zero double-counting!)
        //    - Writes: 100% go directly App -> DB (Write-Around!)
        // 3. Write-Through / Write-Behind (Inline proxy App -> Redis -> DB even if App -> DB is also drawn):
        //    - Both Reads & Writes route 100% through App -> Redis (Redis handles sync write / async batch flush to DB — zero double-writing!)
        const cacheWinners =
          sysNode?.type === 'server'
            ? winners.filter((e) => {
                const t = e.target ? nodeMap.get(e.target) : undefined;
                return t?.type === 'cache';
              })
            : [];
        const originWinners =
          cacheWinners.length > 0
            ? winners.filter((e) => !cacheWinners.includes(e))
            : [];

        if (cacheWinners.length > 0 && originWinners.length > 0) {
          const totalCacheW = cacheWinners.reduce((s, e) => s + safeW(e), 0) || 1;
          const totalOriginW = originWinners.reduce((s, e) => s + safeW(e), 0) || 1;

          // Classify primary cache strategy on this server's cache edges
          const primaryCacheNode = cacheWinners[0].target
            ? nodeMap.get(cacheWinners[0].target)
            : undefined;
          const primaryStrategy = resolveCacheSpecs(primaryCacheNode?.config).strategy;

          if (primaryStrategy === 'cache_aside') {
            // Weighted effective hit rate across cache nodes (paused cache = 0% hit -> full Thundering Herd to DB!)
            let effectiveHitRate = 0;
            for (const ce of cacheWinners) {
              const cNode = ce.target ? nodeMap.get(ce.target) : undefined;
              if (cNode && !cNode.isDown) {
                effectiveHitRate +=
                  (safeW(ce) / totalCacheW) * resolveCacheSpecs(cNode.config).effectiveHitRate;
              }
            }
            const missRate = Math.max(0, Math.min(1, 1 - effectiveHitRate));

            for (const route of routes) {
              if (!route.isWrite) {
                // 100% of Reads check Redis first (if Redis is down, fallback 100% to DB)
                for (const ce of cacheWinners) {
                  const cNode = ce.target ? nodeMap.get(ce.target) : undefined;
                  if (cNode?.isDown) continue;
                  const partRps = route.rps * (safeW(ce) / totalCacheW);
                  if (partRps <= 0.0001) continue;
                  const bucket = edgeBuckets.get(ce.id)!;
                  bucket.readRps += partRps;
                  bucket.routes = mergeRouteLists(bucket.routes, [{ ...route, rps: partRps }]);
                }
                // ONLY Cache Misses spill to Origin / Database!
                const missTotal = route.rps * missRate;
                if (missTotal > 0.0001) {
                  for (const oe of originWinners) {
                    const partRps = missTotal * (safeW(oe) / totalOriginW);
                    if (partRps <= 0.0001) continue;
                    const bucket = edgeBuckets.get(oe.id)!;
                    bucket.readRps += partRps;
                    bucket.routes = mergeRouteLists(bucket.routes, [{ ...route, rps: partRps }]);
                  }
                }
              } else {
                // Writes in Cache-Aside go straight to Origin / Database
                for (const oe of originWinners) {
                  const partRps = route.rps * (safeW(oe) / totalOriginW);
                  if (partRps <= 0.0001) continue;
                  const bucket = edgeBuckets.get(oe.id)!;
                  bucket.writeRps += partRps;
                  bucket.dailyWriteGB +=
                    totalWriteOut > 0.001 ? outgoingFlow.dailyWriteGB * (partRps / totalWriteOut) : 0;
                  bucket.routes = mergeRouteLists(bucket.routes, [{ ...route, rps: partRps }]);
                }
              }
            }
            continue;
          }

          if (primaryStrategy === 'read_through') {
            // Read-Through + direct DB link: Reads go 100% via Redis proxy (Redis forwards misses to DB);
            // Writes go 100% directly to DB (Write-Around)! Zero naive 50/50 split & zero double-counting!
            for (const route of routes) {
              if (!route.isWrite) {
                for (const ce of cacheWinners) {
                  const partRps = route.rps * (safeW(ce) / totalCacheW);
                  if (partRps <= 0.0001) continue;
                  const bucket = edgeBuckets.get(ce.id)!;
                  bucket.readRps += partRps;
                  bucket.routes = mergeRouteLists(bucket.routes, [{ ...route, rps: partRps }]);
                }
              } else {
                for (const oe of originWinners) {
                  const partRps = route.rps * (safeW(oe) / totalOriginW);
                  if (partRps <= 0.0001) continue;
                  const bucket = edgeBuckets.get(oe.id)!;
                  bucket.writeRps += partRps;
                  bucket.dailyWriteGB +=
                    totalWriteOut > 0.001 ? outgoingFlow.dailyWriteGB * (partRps / totalWriteOut) : 0;
                  bucket.routes = mergeRouteLists(bucket.routes, [{ ...route, rps: partRps }]);
                }
              }
            }
            continue;
          }

          // Write-Through / Write-Behind: ALL Reads & Writes flow 100% through Redis proxy (no double-writing DB!)
          for (const route of routes) {
            for (const ce of cacheWinners) {
              const partRps = route.rps * (safeW(ce) / totalCacheW);
              if (partRps <= 0.0001) continue;
              const bucket = edgeBuckets.get(ce.id)!;
              if (route.isWrite) {
                bucket.writeRps += partRps;
                bucket.dailyWriteGB +=
                  totalWriteOut > 0.001 ? outgoingFlow.dailyWriteGB * (partRps / totalWriteOut) : 0;
              } else {
                bucket.readRps += partRps;
              }
              bucket.routes = mergeRouteLists(bucket.routes, [{ ...route, rps: partRps }]);
            }
          }
          continue;
        }

        const groupTotalRps = routes.reduce((s, r) => s + r.rps, 0);
        const groupReadRps = routes.filter((r) => !r.isWrite).reduce((s, r) => s + r.rps, 0);
        const readFrac = groupTotalRps > 0.01 ? groupReadRps / groupTotalRps : 1;

        let shares: Map<string, number>;
        if (isLb) {
          shares = solveLoadBalancerShares(
            winners,
            groupTotalRps,
            lbAlgo,
            readFrac,
            skipDownTargets,
            nodeMap
          );
        } else {
          shares = new Map<string, number>();
          const totalW = winners.reduce((s, e) => s + safeW(e), 0) || 1;
          for (const e of winners) shares.set(e.id, safeW(e) / totalW);
        }

        // If Automatic Failover skipped EVERY target in this pool, mark routes as unrouted
        const totalShareAssigned = Array.from(shares.values()).reduce((a, b) => a + b, 0);
        if (totalShareAssigned <= 0.0001) {
          for (const r of routes) unroutedRoutes.push({ ...r });
          continue;
        }

        for (const edge of winners) {
          const share = shares.get(edge.id) ?? 0;
          if (share <= 0) continue;
          const bucket = edgeBuckets.get(edge.id)!;
          for (const route of routes) {
            const partRps = route.rps * share;
            if (partRps <= 0.0001) continue;
            if (route.isWrite) {
              bucket.writeRps += partRps;
              bucket.dailyWriteGB +=
                totalWriteOut > 0.001 ? outgoingFlow.dailyWriteGB * (partRps / totalWriteOut) : 0;
            } else {
              bucket.readRps += partRps;
            }
            bucket.routes = mergeRouteLists(bucket.routes, [{ ...route, rps: partRps }]);
          }
        }
      }

      for (const edge of outEdges) {
        const targetSysNode = edge.target ? nodeMap.get(edge.target) : undefined;
        const bucket = edgeBuckets.get(edge.id)!;
        const edgeTotalRps = bucket.readRps + bucket.writeRps;
        const edgeDropped = targetSysNode?.isDown ? edgeTotalRps : 0;

        let edgeStatus: HealthStatus = 'idle';
        if (edgeTotalRps > 0.01) {
          if (targetSysNode?.isDown || nodeStatus === 'failed') edgeStatus = 'failed';
          else if (nodeStatus === 'critical') edgeStatus = 'critical';
          else if (nodeStatus === 'warning') edgeStatus = 'warning';
          else edgeStatus = 'healthy';
        }

        edgeFlows[edge.id] = {
          edgeId: edge.id,
          source: edge.source ?? '',
          target: edge.target ?? '',
          readRps: bucket.readRps,
          writeRps: bucket.writeRps,
          droppedRps: edgeDropped,
          totalRps: edgeTotalRps,
          status: edgeStatus,
          routes: bucket.routes,
        };

        if (edge.target && edgeTotalRps > 0) {
          const prev = incomingFlowByNode.get(edge.target) ?? { ...EMPTY_FLOW };
          incomingFlowByNode.set(edge.target, mergeFlows(prev, bucket));
        }
      }

      // Strict 100% Conservation of Traffic: never silently lose unrouted URLs, Reads, or Writes!
      const unroutedTotal = unroutedRoutes.reduce((s, r) => s + r.rps, 0);
      if (sysNode && unroutedTotal > 0.01 && nodeMetrics[sysNode.id]) {
        const m = nodeMetrics[sysNode.id];
        m.droppedRps += unroutedTotal;
        m.unroutedRoutes = unroutedRoutes;
        if (m.status !== 'failed' && m.status !== 'down') {
          m.status = 'critical';
        }
        if (!m.failureReason) {
          const onlyWrites = unroutedRoutes.every((r) => r.isWrite);
          const onlyReads = unroutedRoutes.every((r) => !r.isWrite);
          const hasCustomNames = unroutedRoutes.some(
            (r) => r.path !== '/read' && r.path !== '/write'
          );
          if (sysNode.type === 'api_gateway' || hasCustomNames) {
            const routeNames = unroutedRoutes
              .slice(0, 3)
              .map((r) => `${r.method} ${r.path}`)
              .join(', ');
            m.failureReason = `404 No Route — dropping ${formatTrafficRate(unroutedTotal, displayUnit, false)} for ${routeNames}. Assign a matching URL route or "All" to a downstream target.`;
          } else if (onlyWrites) {
            m.failureReason = `Dropping ${formatTrafficRate(unroutedTotal, displayUnit, false)} of Writes — all outgoing arrows are set to Reads Only. Add a Write target or switch an arrow to All.`;
          } else if (onlyReads) {
            m.failureReason = `Dropping ${formatTrafficRate(unroutedTotal, displayUnit, false)} of Reads — all outgoing arrows are set to Writes Only. Add a Read target or switch an arrow to All.`;
          } else {
            m.failureReason = `Dropping ${formatTrafficRate(unroutedTotal, displayUnit, false)} — no healthy route available for incoming traffic.`;
          }
        }
      }
    }
  }

  // Reflect downstream crashes/saturation back onto incoming traffic edges so stalled/dropped packets show live!
  for (const edge of trafficEdges) {
    const flow = edgeFlows[edge.id];
    const targetMetrics = edge.target ? nodeMetrics[edge.target] : undefined;
    if (flow && targetMetrics && flow.totalRps > 0.01) {
      const targetDropFraction =
        targetMetrics.incomingRps > 0.01
          ? Math.min(1, targetMetrics.droppedRps / targetMetrics.incomingRps)
          : 0;
      const targetShedFraction =
        targetMetrics.incomingRps > 0.01
          ? Math.min(1, targetMetrics.shedRps / targetMetrics.incomingRps)
          : 0;
      if (targetMetrics.status === 'failed' || targetMetrics.status === 'down') {
        flow.status = 'failed';
        flow.droppedRps = Math.max(flow.droppedRps, flow.totalRps * Math.max(0.85, targetDropFraction));
      } else if (targetMetrics.status === 'critical') {
        flow.status = 'critical';
        flow.droppedRps = Math.max(flow.droppedRps, flow.totalRps * targetDropFraction);
      } else if (targetShedFraction > 0.02) {
        // Show proportional red 429-shed packets on incoming arrow while keeping gateway healthy!
        flow.droppedRps = Math.max(flow.droppedRps, flow.totalRps * targetShedFraction);
      }
    }
  }

  const trafficNodes = nodes.filter((n) => n.type === 'traffic' && !n.isDown);
  const totalRps = trafficNodes.reduce((sum, n) => sum + (nodeMetrics[n.id]?.incomingRps ?? 0), 0);
  const readRps = trafficNodes.reduce((sum, n) => sum + (nodeMetrics[n.id]?.readRps ?? 0), 0);
  const writeRps = trafficNodes.reduce((sum, n) => sum + (nodeMetrics[n.id]?.writeRps ?? 0), 0);

  // Ensure every edge has an honest EdgeFlow record (0 flow when its source has no traffic — never fake!)
  for (const edge of edges) {
    if (!edgeFlows[edge.id]) {
      edgeFlows[edge.id] = {
        edgeId: edge.id,
        source: edge.source ?? '',
        target: edge.target ?? '',
        readRps: 0,
        writeRps: 0,
        droppedRps: 0,
        totalRps: 0,
        status: 'idle',
      };
    }
  }

  const droppedRps = Math.min(
    totalRps,
    Object.values(nodeMetrics).reduce((sum, m) => sum + m.droppedRps, 0)
  );
  const shedRps = Math.min(
    totalRps,
    Object.values(nodeMetrics).reduce((sum, m) => sum + m.shedRps, 0)
  );
  const errorRatePct = totalRps > 0 ? Math.min(100, (droppedRps / totalRps) * 100) : 0;

  const failedNodes = nodes.filter((n) => {
    const m = nodeMetrics[n.id];
    return m?.status === 'failed' || m?.status === 'down';
  });
  const droppingNodes = nodes.filter((n) => (nodeMetrics[n.id]?.droppedRps ?? 0) > 0.01);
  const primaryIssueNode = failedNodes[0] ?? droppingNodes[0];

  const verdicts = advisorRegistry.evaluateAll({
    nodes,
    edges: trafficEdges,
    scenario,
    nodeMetrics,
    edgeFlows,
    totalRps,
    displayUnit,
  });

  let overallStatus: HealthStatus = 'healthy';
  let validationState: SystemSummary['validationState'] = 'pass';

  if (totalRps <= 0) {
    overallStatus = 'idle';
    validationState = 'idle';
  } else if (failedNodes.length > 0 || droppedRps > 0.01 || errorRatePct >= 1) {
    overallStatus = 'failed';
    validationState = 'fail';
  } else if (
    Object.values(nodeMetrics).some((m) => m.status === 'critical' || m.status === 'warning')
  ) {
    overallStatus = 'warning';
    validationState = 'degraded';
  }

  return {
    nodeMetrics,
    edgeFlows,
    verdicts,
    summary: {
      totalRps,
      readRps,
      writeRps,
      droppedRps,
      shedRps,
      errorRatePct,
      status: overallStatus,
      validationState,
      failedNodeCount: failedNodes.length,
      firstFailedNodeId: primaryIssueNode?.id,
      firstFailedNodeLabel: primaryIssueNode?.label,
      displayUnit,
    },
  };
}
