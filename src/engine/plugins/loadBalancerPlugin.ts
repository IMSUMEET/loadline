import type { ComponentConfig, LoadBalancerAlgorithm, TrafficFlow } from '../types';
import {
  computeOverloadOutcome,
  computeQueueingLatency,
  deriveStatus,
  formatTrafficRate,
  type ComponentPlugin,
  type NodeSimulationContext,
  type NodeSimulationOutput,
} from '../registry/ComponentPlugin';

export interface LbAlgorithmMeta {
  value: LoadBalancerAlgorithm;
  label: string;
  shortLabel: string;
  badge: string;
  description: string;
}

export const LB_ALGORITHM_OPTIONS: LbAlgorithmMeta[] = [
  {
    value: 'round_robin',
    label: 'Round Robin',
    shortLabel: 'Round Robin',
    badge: 'RR',
    description: 'Splits requests strictly equally across targets, regardless of server size.',
  },
  {
    value: 'weighted_round_robin',
    label: 'Weighted Round Robin',
    shortLabel: 'Weighted RR',
    badge: 'WRR',
    description: 'Distributes traffic according to each target’s 1×–4× weight.',
  },
  {
    value: 'least_connections',
    label: 'Least Connections',
    shortLabel: 'Least Connections',
    badge: 'LC',
    description: 'Routes away from busy or slow-draining servers to keep active connections balanced.',
  },
  {
    value: 'least_response_time',
    label: 'Least Response Time',
    shortLabel: 'Least Response Time',
    badge: 'LRT',
    description: 'Prefers the fastest, lowest-latency servers and equalizes response time under load.',
  },
  {
    value: 'ip_hash',
    label: 'IP Hash (Sticky)',
    shortLabel: 'IP Hash',
    badge: 'HASH',
    description: 'Pins clients to the same server by IP — creates realistic sticky hot-spot skew.',
  },
];

const LB_ALGO_MAP: Record<LoadBalancerAlgorithm, LbAlgorithmMeta> = Object.fromEntries(
  LB_ALGORITHM_OPTIONS.map((o) => [o.value, o])
) as Record<LoadBalancerAlgorithm, LbAlgorithmMeta>;

/** Maps legacy or unknown values cleanly to a valid LoadBalancerAlgorithm. */
export function normalizeLbAlgorithm(raw: unknown): LoadBalancerAlgorithm {
  const s = String(raw ?? 'round_robin');
  if (s === 'least_load') return 'least_response_time';
  if (s in LB_ALGO_MAP) return s as LoadBalancerAlgorithm;
  return 'round_robin';
}

export function getLbAlgorithmMeta(raw: unknown): LbAlgorithmMeta {
  return LB_ALGO_MAP[normalizeLbAlgorithm(raw)];
}

export const LB_BANDWIDTH_PRESETS = [1, 10, 100] as const;
export const LB_BASE_LATENCY_MS = 2.2;

export interface ResolvedLbSpecs {
  isCustom: boolean;
  bandwidthGbps: number;
  payloadKb: number;
  customMaxRps: number; // 0 = auto from Bandwidth ÷ Payload
}

/**
 * Single source of truth resolving Load Balancer network bandwidth, payload size,
 * and optional Developer custom specs / max RPS override.
 */
export function resolveLoadBalancerSpecs(config?: ComponentConfig): ResolvedLbSpecs {
  const isCustom = Boolean(config?.customSpecsEnabled);
  const rawBw = Number(config?.bandwidthGbps ?? 10);
  const presetBw = LB_BANDWIDTH_PRESETS.includes(rawBw as 1 | 10 | 100) ? rawBw : 10;
  const rawPayload = Number(config?.payloadKb ?? 14);
  const presetPayload = Number.isFinite(rawPayload)
    ? Math.max(1, Math.min(200, Math.round(rawPayload)))
    : 14;

  if (!isCustom) {
    return {
      isCustom: false,
      bandwidthGbps: presetBw,
      payloadKb: presetPayload,
      customMaxRps: 0,
    };
  }

  const rawCustomBw = Number(config?.customBandwidthGbps ?? presetBw);
  const bandwidthGbps = Number.isFinite(rawCustomBw)
    ? Math.max(0.1, Math.min(1000, rawCustomBw))
    : presetBw;

  const rawCustomPayload = Number(config?.customPayloadKb ?? presetPayload);
  const payloadKb = Number.isFinite(rawCustomPayload)
    ? Math.max(0.1, Math.min(10_000, rawCustomPayload))
    : presetPayload;

  const rawMaxRps = Number(config?.customMaxRps ?? 0);
  const customMaxRps = Number.isFinite(rawMaxRps) ? Math.max(0, rawMaxRps) : 0;

  return {
    isCustom: true,
    bandwidthGbps,
    payloadKb,
    customMaxRps,
  };
}

/**
 * Theoretical bandwidth-limited throughput:
 * (bandwidthGbps * 10^9 bits/s / 8) / (payloadKb * 1,000 bytes/req) = (bandwidthGbps * 125,000) / payloadKb req/s
 * Example: 10 Gbps / 14 KB = 89,285.71 -> 89,286 req/s.
 */
export function computeBandwidthCapacityRps(bandwidthGbps: number, payloadKb: number): number {
  const gbps = Math.max(0.01, bandwidthGbps);
  const kb = Math.max(0.1, payloadKb);
  return (gbps * 125_000) / kb;
}

export function computeUsedBandwidthGbps(rps: number, payloadKb: number): number {
  return (Math.max(0, rps) * Math.max(0.1, payloadKb)) / 125_000;
}

/**
 * Single source of truth for Load Balancer max RPS — used identically by simulation & Inspector UI!
 */
export function estimateLoadBalancerCapacityRps(config?: ComponentConfig): number {
  const specs = resolveLoadBalancerSpecs(config);
  if (specs.isCustom && specs.customMaxRps > 0) {
    return specs.customMaxRps;
  }
  return computeBandwidthCapacityRps(specs.bandwidthGbps, specs.payloadKb);
}

export const LB_CAPACITY_RPS = computeBandwidthCapacityRps(10, 14);

export const loadBalancerPlugin: ComponentPlugin = {
  meta: {
    type: 'load_balancer',
    name: 'Load Balancer',
    shortName: 'Load Balancer',
    category: 'network',
    description:
      'L7 Application Load Balancer distributing HTTP traffic across downstream servers with real network bandwidth physics and routing algorithms.',
    icon: 'Split',
    accentColor: '#0d9488',
    tintBg: '#f0fdfa',
    hasInput: true,
    hasOutput: true,
    defaultPattern: 'L7 Application LB',
    patterns: [{ label: 'L7 Application LB (HTTP / Read-Write Split)', value: 'L7 Application LB' }],
  },
  defaultConfig: {
    algorithm: 'round_robin',
    bandwidthGbps: 10,
    payloadKb: 14,
    healthChecks: false,
    customSpecsEnabled: false,
    customBandwidthGbps: 10,
    customPayloadKb: 14,
    customMaxRps: 0,
  },
  fields: [
    {
      key: 'algorithm',
      label: 'Load Balancing',
      type: 'load_balancer_config',
    },
  ],
  summarize(config: ComponentConfig): string {
    const algo = getLbAlgorithmMeta(config.algorithm);
    const specs = resolveLoadBalancerSpecs(config);
    return `L7 LB · ${specs.bandwidthGbps} Gbps · ${algo.shortLabel}`;
  },
  simulate(
    input: TrafficFlow,
    config: ComponentConfig,
    ctx: NodeSimulationContext
  ): NodeSimulationOutput {
    const incomingRps = input.readRps + input.writeRps;
    const algo = getLbAlgorithmMeta(config.algorithm);
    const specs = resolveLoadBalancerSpecs(config);

    if (ctx.isDown) {
      return {
        outgoingFlow: { readRps: 0, writeRps: 0, dailyWriteGB: 0 },
        cacheHitRps: 0,
        droppedRps: incomingRps,
        utilizationPct: 0,
        latencyMs: 0,
        projectedStorageGB: 0,
        storageLimitGB: 0,
        status: 'down',
        failureReason:
          'Load Balancer is paused/offline — single point of failure! All downstream traffic is cut off until restored or paired with another Load Balancer.',
        summaryTag: 'Offline',
      };
    }

    const capacityRps = estimateLoadBalancerCapacityRps(config);
    const utilizationPct = capacityRps > 0 ? (incomingRps / capacityRps) * 100 : 0;

    // If ALL downstream targets are offline (when targets exist), return 502 cleanly
    const allTargetsDown =
      ctx.outgoingCount > 0 && ctx.healthyOutgoingCount === 0 && incomingRps > 0.01;

    const outcome = allTargetsDown
      ? { passRatio: 0, droppedRps: incomingRps, isCrashed: true }
      : computeOverloadOutcome(incomingRps, utilizationPct);

    const latencyMs = computeQueueingLatency(LB_BASE_LATENCY_MS, utilizationPct);
    const status = deriveStatus(
      utilizationPct,
      outcome.droppedRps,
      false,
      incomingRps,
      outcome.isCrashed
    );

    let failureReason: string | undefined;
    if (allTargetsDown) {
      failureReason = '502 Bad Gateway — all downstream servers behind this Load Balancer are offline.';
    } else if (outcome.isCrashed) {
      const limitNote =
        specs.isCustom && specs.customMaxRps > 0
          ? 'custom RPS limit'
          : `${specs.bandwidthGbps} Gbps @ ${specs.payloadKb} KB/req`;
      failureReason = `Load Balancer crashed at ${Math.round(utilizationPct)}% (${formatTrafficRate(incomingRps, ctx.displayUnit, false)} vs ~${formatTrafficRate(capacityRps, ctx.displayUnit, false)} max — ${limitNote}). Upgrade network bandwidth, reduce payload size, or split traffic across multiple Load Balancers.`;
    } else if (outcome.droppedRps > 0.01) {
      failureReason = `Load Balancer saturated at ${Math.round(utilizationPct)}% — shedding ${formatTrafficRate(outcome.droppedRps, ctx.displayUnit, false)}.`;
    }

    return {
      outgoingFlow: {
        readRps: input.readRps * outcome.passRatio,
        writeRps: input.writeRps * outcome.passRatio,
        dailyWriteGB: input.dailyWriteGB * outcome.passRatio,
        routes: (input.routes ?? []).map((r) => ({ ...r, rps: r.rps * outcome.passRatio })),
      },
      cacheHitRps: 0,
      droppedRps: outcome.droppedRps,
      utilizationPct,
      latencyMs,
      projectedStorageGB: 0,
      storageLimitGB: 0,
      status,
      failureReason,
      summaryTag: incomingRps > 0.01 ? `${Math.round(utilizationPct)}% load` : algo.shortLabel,
    };
  },
};
