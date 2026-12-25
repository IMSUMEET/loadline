import type {
  DisplayUnit,
  EdgeFlow,
  HealthStatus,
  NodeMetrics,
  ScenarioSettings,
  SimulationResult,
  SystemEdge,
  SystemNode,
  SystemSummary,
  TimeUnit,
  TrafficFlow,
} from './types';
import { defaultComponentRegistry, type ComponentRegistry } from './registry/ComponentRegistry';
import { registerBuiltinPlugins } from './plugins/registerBuiltinPlugins';
import { defaultAdvisorRegistry, type AdvisorRegistry } from './advisor/AdvisorRule';
import { registerBuiltinAdvisorRules } from './advisor/builtinRules';

const EMPTY_FLOW: TrafficFlow = {
  readRps: 0,
  writeRps: 0,
  dailyWriteGB: 0,
};

function mergeFlows(a: TrafficFlow, b: TrafficFlow): TrafficFlow {
  return {
    readRps: a.readRps + b.readRps,
    writeRps: a.writeRps + b.writeRps,
    dailyWriteGB: a.dailyWriteGB + b.dailyWriteGB,
  };
}

function resolveDisplayUnit(nodes: SystemNode[]): DisplayUnit {
  const firstTraffic = nodes.find((n) => n.type === 'traffic');
  if (!firstTraffic) return { unitName: 'requests', timeUnit: 'min' };
  return {
    unitName: String(firstTraffic.config.unitName ?? 'requests').trim() || 'requests',
    timeUnit: (String(firstTraffic.config.timeUnit ?? 'min') as TimeUnit) || 'min',
  };
}

function topologicalOrderIds(allIds: string[], edges: SystemEdge[]): string[] {
  const idSet = new Set(allIds);
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const id of allIds) {
    inDegree.set(id, 0);
    adjacency.set(id, []);
  }

  for (const e of edges) {
    if (!e.source || !e.target || !idSet.has(e.source) || !idSet.has(e.target) || e.source === e.target) continue;
    adjacency.get(e.source)!.push(e.target);
    inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
  }

  const queue: string[] = [];
  for (const id of allIds) {
    if ((inDegree.get(id) ?? 0) === 0) queue.push(id);
  }

  const ordered: string[] = [];
  const visited = new Set<string>();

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

  for (const id of allIds) {
    if (!visited.has(id)) ordered.push(id);
  }

  return ordered;
}

/**
 * Pure, framework-agnostic simulation runner.
 * Any edge with kind === 'traffic' carries live traffic—including through whiteboard shapes/notes
 * so converting any arrow to a Traffic arrow immediately animates real flow!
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

  const orderedIds = topologicalOrderIds(allIds, trafficEdges);
  const nodeMetrics: Record<string, NodeMetrics> = {};
  const edgeFlows: Record<string, EdgeFlow> = {};

  for (const id of orderedIds) {
    const sysNode = nodeMap.get(id);
    const input = incomingFlowByNode.get(id) ?? { ...EMPTY_FLOW };
    const outEdges = outgoingEdgesByNode.get(id) ?? [];

    let outgoingFlow: TrafficFlow = { ...input };
    let nodeStatus: HealthStatus = input.readRps + input.writeRps > 0.01 ? 'healthy' : 'idle';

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
      };
    }

    if (outEdges.length > 0) {
      const share = 1 / outEdges.length;
      for (const edge of outEdges) {
        const targetSysNode = edge.target ? nodeMap.get(edge.target) : undefined;
        const edgeTraffic: TrafficFlow = {
          readRps: outgoingFlow.readRps * share,
          writeRps: outgoingFlow.writeRps * share,
          dailyWriteGB: outgoingFlow.dailyWriteGB * share,
        };
        const edgeTotalRps = edgeTraffic.readRps + edgeTraffic.writeRps;
        const edgeDropped = targetSysNode?.isDown ? edgeTotalRps : 0;

        let edgeStatus: HealthStatus = 'idle';
        if (targetSysNode?.isDown || nodeStatus === 'failed') edgeStatus = 'failed';
        else if (nodeStatus === 'critical') edgeStatus = 'critical';
        else if (nodeStatus === 'warning') edgeStatus = 'warning';
        else if (edgeTotalRps > 0.01) edgeStatus = 'healthy';

        edgeFlows[edge.id] = {
          edgeId: edge.id,
          source: edge.source ?? '',
          target: edge.target ?? '',
          readRps: edgeTraffic.readRps,
          writeRps: edgeTraffic.writeRps,
          droppedRps: edgeDropped,
          totalRps: edgeTotalRps,
          status: edgeStatus,
        };

        if (edge.target && edgeTotalRps > 0) {
          const prev = incomingFlowByNode.get(edge.target) ?? { ...EMPTY_FLOW };
          incomingFlowByNode.set(edge.target, mergeFlows(prev, edgeTraffic));
        }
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
    const st = nodeMetrics[n.id]?.status;
    return st === 'failed' || st === 'down';
  });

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
  } else if (failedNodes.length > 0 || errorRatePct >= 1) {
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
      firstFailedNodeId: failedNodes[0]?.id,
      firstFailedNodeLabel: failedNodes[0]?.label,
      displayUnit,
    },
  };
}
