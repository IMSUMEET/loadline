import type { ComponentConfig, TrafficFlow } from '../types';
import {
  computeOverloadOutcome,
  computeQueueingLatency,
  deriveStatus,
  formatTrafficRate,
  type ComponentPlugin,
  type NodeSimulationContext,
  type NodeSimulationOutput,
} from '../registry/ComponentPlugin';

export type ServerSizeTier = 'small' | 'medium' | 'large' | 'xlarge' | 'metal';

export interface ServerSizeMeta {
  id: ServerSizeTier;
  short: string;
  label: string;
  vCpu: number;
  ramGb: number;
  specs: string;
  multiplier: number; // Relative to Medium (4 vCPU / 8 GB) with realistic diminishing vertical returns
  bayCount: number; // Visual 2.5D rack bays (1U..5U)
  towerHeight: number; // Visual 2.5D tower vertical height
}

export const SERVER_SIZE_TIERS: ServerSizeMeta[] = [
  { id: 'small', short: 'S', label: 'Small', vCpu: 2, ramGb: 4, specs: '2 vCPU · 4 GB', multiplier: 1.0, bayCount: 1, towerHeight: 28 },
  { id: 'medium', short: 'M', label: 'Medium', vCpu: 8, ramGb: 16, specs: '8 vCPU · 16 GB', multiplier: 3.8, bayCount: 2, towerHeight: 42 },
  { id: 'large', short: 'L', label: 'Large', vCpu: 16, ramGb: 32, specs: '16 vCPU · 32 GB', multiplier: 7.2, bayCount: 3, towerHeight: 56 },
  { id: 'xlarge', short: 'XL', label: 'X-Large', vCpu: 32, ramGb: 64, specs: '32 vCPU · 64 GB', multiplier: 13.5, bayCount: 4, towerHeight: 70 },
  { id: 'metal', short: 'MAX', label: 'Metal', vCpu: 96, ramGb: 192, specs: '96 vCPU · 192 GB', multiplier: 36.0, bayCount: 5, towerHeight: 82 },
];

export const SERVER_SIZE_MAP: Record<ServerSizeTier, ServerSizeMeta> = Object.fromEntries(
  SERVER_SIZE_TIERS.map((t) => [t.id, t])
) as Record<ServerSizeTier, ServerSizeMeta>;

const VALID_SIZES = new Set<string>(SERVER_SIZE_TIERS.map((t) => t.id));

export interface ResolvedServerHardware {
  isCustom: boolean;
  sizeTier: ServerSizeTier;
  vCpu: number;
  ramGb: number;
  customMaxRps: number; // 0 = auto-compute from Role + vCPU + RAM
  badgeText: string;
  bayCount: number;
  towerHeight: number;
  multiplier: number;
}

/**
 * Single source of truth resolving a single Server's preset tier OR Developer custom specs.
 */
export function resolveServerHardware(config?: ComponentConfig): ResolvedServerHardware {
  const rawSize = String(config?.machineSize ?? 'small');
  const sizeTier: ServerSizeTier = VALID_SIZES.has(rawSize) ? (rawSize as ServerSizeTier) : 'small';
  const preset = SERVER_SIZE_MAP[sizeTier];
  const isCustom = Boolean(config?.customSpecsEnabled);

  if (!isCustom) {
    return {
      isCustom: false,
      sizeTier,
      vCpu: preset.vCpu,
      ramGb: preset.ramGb,
      customMaxRps: 0,
      badgeText: preset.short,
      bayCount: preset.bayCount,
      towerHeight: preset.towerHeight,
      multiplier: preset.multiplier,
    };
  }

  const vCpu = Math.max(1, Math.min(256, Math.round(Number(config?.customCpu ?? preset.vCpu))));
  const ramGb = Math.max(1, Math.min(2048, Math.round(Number(config?.customRamGb ?? preset.ramGb))));
  const customMaxRps = Math.max(0, Number(config?.customMaxRps ?? 0));

  // Realistic vertical hardware scaling anchored to 2 vCPU Small baseline (with realistic multi-core efficiency + RAM pressure!)
  const cpuFactor = Math.pow(vCpu / 2, 0.92);
  const ramPerCore = ramGb / vCpu;
  const ramFactor =
    ramPerCore < 2
      ? Math.max(0.45, Math.pow(ramPerCore / 2, 0.55))
      : Math.min(1.15, 1 + Math.log2(ramPerCore / 2) * 0.05);
  const multiplier = Number((cpuFactor * ramFactor).toFixed(3));

  // Map custom vCPU visually to a proportional 2.5D rack height (1U..5U)
  const visualTier: ServerSizeMeta =
    vCpu >= 64
      ? SERVER_SIZE_MAP.metal
      : vCpu >= 32
        ? SERVER_SIZE_MAP.xlarge
        : vCpu >= 16
          ? SERVER_SIZE_MAP.large
          : vCpu >= 8
            ? SERVER_SIZE_MAP.medium
            : SERVER_SIZE_MAP.small;

  return {
    isCustom: true,
    sizeTier: visualTier.id,
    vCpu,
    ramGb,
    customMaxRps,
    badgeText: customMaxRps > 0 ? 'DEV' : `${vCpu}C`,
    bayCount: visualTier.bayCount,
    towerHeight: visualTier.towerHeight,
    multiplier,
  };
}

interface ServerRoleSpec {
  baseRps: number; // Sustained RPS on a Small (2 vCPU / 4 GB) modern cloud compute instance (c6i/c7g)
  writeWeight: number; // Write cost multiplier vs reads
  baseLatencyMs: number;
}

const ROLE_SPECS: Record<string, ServerRoleSpec> = {
  // Modern production benchmarks (~2k API RPS/vCPU, ~15k Nginx RPS/vCPU, ~250 heavy compute/vCPU, ~600 jobs/vCPU)
  'App Server': { baseRps: 4000, writeWeight: 1.4, baseLatencyMs: 10 },
  'Web Server': { baseRps: 30000, writeWeight: 1.1, baseLatencyMs: 2.5 },
  'Compute API': { baseRps: 500, writeWeight: 1.25, baseLatencyMs: 42 },
  'Background Worker': { baseRps: 1200, writeWeight: 1.2, baseLatencyMs: 25 },
};

/**
 * Computes the effective per-request cost multiplier for a given read fraction (0..1).
 * Reads cost 1.0×; Writes cost role.writeWeight (e.g. 1.4× on App Server).
 */
export function getWorkloadCostMultiplier(
  pattern = 'App Server',
  readFraction = 1
): number {
  const role = ROLE_SPECS[pattern] ?? ROLE_SPECS['App Server'];
  const r = Math.min(1, Math.max(0, readFraction));
  return r + (1 - r) * role.writeWeight;
}

/**
 * Single source of truth for sustained Server capacity (in req/sec) for both simulation & Inspector UI.
 * When readFraction is provided (e.g. 0 for a 100% Write Server, 1 for a 100% Read Server),
 * returns the EXACT raw incoming req/sec that produces 100.0% utilization!
 */
export function estimateServerCapacityRps(
  config?: ComponentConfig,
  pattern = 'App Server',
  readFraction = 1
): number {
  const role = ROLE_SPECS[pattern] ?? ROLE_SPECS['App Server'];
  const hw = resolveServerHardware(config);
  if (hw.customMaxRps > 0) return hw.customMaxRps;
  const baseCap = role.baseRps * hw.multiplier;
  return baseCap / getWorkloadCostMultiplier(pattern, readFraction);
}

export function estimateTierCapacityRps(
  tier: ServerSizeTier,
  pattern = 'App Server',
  readFraction = 1
): number {
  const role = ROLE_SPECS[pattern] ?? ROLE_SPECS['App Server'];
  const meta = SERVER_SIZE_MAP[tier] ?? SERVER_SIZE_MAP.small;
  return (role.baseRps * meta.multiplier) / getWorkloadCostMultiplier(pattern, readFraction);
}

export function getServerBaseLatencyMs(pattern = 'App Server'): number {
  return (ROLE_SPECS[pattern] ?? ROLE_SPECS['App Server']).baseLatencyMs;
}

export const serverPlugin: ComponentPlugin = {
  meta: {
    type: 'server',
    name: 'Server',
    shortName: 'Server',
    category: 'compute',
    description:
      'Single compute server (App, Web, Heavy Compute, or Worker). Scale vertically via hardware tiers or custom developer specs; pair with a Load Balancer to scale horizontally.',
    icon: 'Server',
    accentColor: '#0f766e',
    tintBg: '#f0fdfa',
    hasInput: true,
    hasOutput: true,
    defaultPattern: 'App Server',
    patterns: [
      { label: 'App Server (API / Business Logic)', value: 'App Server' },
      { label: 'Web Server (Nginx / Static & Proxy)', value: 'Web Server' },
      { label: 'Compute API (CPU-Heavy / ML / Auth)', value: 'Compute API' },
      { label: 'Background Worker (Async Jobs)', value: 'Background Worker' },
    ],
  },
  defaultConfig: {
    machineSize: 'small',
    customSpecsEnabled: false,
    customCpu: 4,
    customRamGb: 8,
    customMaxRps: 0,
  },
  fields: [
    {
      key: 'machineSize',
      label: 'Hardware & Capacity',
      type: 'server_hardware',
    },
  ],
  summarize(config: ComponentConfig, pattern?: string): string {
    const hw = resolveServerHardware(config);
    if (hw.isCustom) {
      return `${pattern || 'App Server'} · ${hw.vCpu} vCPU / ${hw.ramGb} GB`;
    }
    return `${pattern || 'App Server'} · ${SERVER_SIZE_MAP[hw.sizeTier].label}`;
  },
  simulate(
    input: TrafficFlow,
    config: ComponentConfig,
    ctx: NodeSimulationContext
  ): NodeSimulationOutput {
    const incomingRps = input.readRps + input.writeRps;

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
        failureReason: 'Server is paused/offline — all incoming requests are failing.',
        summaryTag: 'Offline',
      };
    }

    const role = ROLE_SPECS[ctx.pattern] ?? ROLE_SPECS['App Server'];
    const hw = resolveServerHardware(config);

    const readFraction = incomingRps > 0 ? input.readRps / incomingRps : 1;
    // Exact effective max capacity for THIS server's incoming Read/Write mix (100% matches Inspector UI!)
    const effectiveMaxRps = estimateServerCapacityRps(config, ctx.pattern, readFraction);
    const utilizationPct = effectiveMaxRps > 0 ? (incomingRps / effectiveMaxRps) * 100 : 0;

    const { passRatio, droppedRps, isCrashed } = computeOverloadOutcome(incomingRps, utilizationPct);
    const latencyMs = computeQueueingLatency(role.baseLatencyMs, utilizationPct);
    const status = deriveStatus(utilizationPct, droppedRps, false, incomingRps, isCrashed);

    const workloadNote =
      hw.customMaxRps === 0 && readFraction < 0.99 && role.writeWeight > 1.01
        ? readFraction <= 0.01
          ? ` (writes cost ${role.writeWeight}× reads)`
          : ` (at ${Math.round(readFraction * 100)}% R / ${Math.round((1 - readFraction) * 100)}% W mix)`
        : '';

    let failureReason: string | undefined;
    if (isCrashed) {
      failureReason = `Overloaded at ${Math.round(utilizationPct)}% (${formatTrafficRate(incomingRps, ctx.displayUnit, false)} vs ~${formatTrafficRate(effectiveMaxRps, ctx.displayUnit, false)} max${workloadNote}). Scale this server vertically or put a Load Balancer in front of multiple servers.`;
    } else if (droppedRps > 0.01) {
      failureReason = `Saturated at ${Math.round(utilizationPct)}% — shedding ${formatTrafficRate(droppedRps, ctx.displayUnit, false)} with 503 errors.`;
    }

    return {
      outgoingFlow: {
        readRps: input.readRps * passRatio,
        writeRps: input.writeRps * passRatio,
        dailyWriteGB: input.dailyWriteGB * passRatio,
        routes: (input.routes ?? []).map((r) => ({ ...r, rps: r.rps * passRatio })),
      },
      cacheHitRps: 0,
      droppedRps,
      utilizationPct,
      latencyMs,
      projectedStorageGB: 0,
      storageLimitGB: 0,
      status,
      failureReason,
      summaryTag:
        incomingRps > 0.01
          ? `${Math.round(utilizationPct)}% load`
          : `${hw.vCpu} vCPU · ${hw.ramGb} GB`,
    };
  },
};
