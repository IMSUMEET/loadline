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

export type CacheStrategyId = 'cache_aside' | 'read_through' | 'write_through' | 'write_behind';
export type CacheSizeTier = 'small' | 'medium' | 'large' | 'xlarge' | 'metal';

export interface CacheStrategyMeta {
  id: CacheStrategyId;
  short: string;
  label: string;
  wiringHint: string;
  tag: string;
  description: string;
}

/** Write-Behind async batching reduces DB write ops by 4× (75% write coalescing). */
export const WRITE_BEHIND_FLUSH_RATIO = 0.25;

export const CACHE_STRATEGIES: CacheStrategyMeta[] = [
  {
    id: 'cache_aside',
    short: 'Aside',
    label: 'Cache-Aside',
    wiringHint: 'App → Redis & App → DB',
    tag: 'Lazy loading',
    description:
      'App checks Redis first. On a miss, App queries DB and backfills Redis. Writes go to DB. If Redis fails, reads fall back to DB.',
  },
  {
    id: 'read_through',
    short: 'Read-Thru',
    label: 'Read-Through',
    wiringHint: 'App → Redis → DB',
    tag: 'Smart read proxy',
    description:
      'App never reads from DB directly. On a miss, Redis itself fetches from DB, caches it, and returns. Direct App → DB handles writes if wired.',
  },
  {
    id: 'write_through',
    short: 'Write-Thru',
    label: 'Write-Through',
    wiringHint: 'App → Redis → DB (sync)',
    tag: 'Fresh · slower writes',
    description:
      'App writes to Redis, which synchronously writes to DB before returning (~11.5ms write latency). Always fresh data, higher write latency.',
  },
  {
    id: 'write_behind',
    short: 'Write-Back',
    label: 'Write-Behind',
    wiringHint: 'App → Redis → DB (async)',
    tag: 'Batched · fast writes',
    description:
      'App writes to Redis (<1ms); Redis batches & flushes ~25% coalesced writes asynchronously to DB. High write throughput, eventual consistency risk.',
  },
];

export const CACHE_STRATEGY_MAP: Record<CacheStrategyId, CacheStrategyMeta> = Object.fromEntries(
  CACHE_STRATEGIES.map((s) => [s.id, s])
) as Record<CacheStrategyId, CacheStrategyMeta>;

export interface CacheSizeMeta {
  id: CacheSizeTier;
  short: string;
  label: string;
  vCpu: number;
  ramGb: number;
  usableRamGb: number; // ~75% usable RAM (ElastiCache reserves ~25% for sync/buffers)
  specs: string;
  capacityOpsSec: number; // Realistic single-node Redis 7 / Valkey r7g sustained OPS/sec
  waferCount: number; // Visual 2.5D stacked diamond memory slabs (2..4)
}

export const CACHE_SIZE_TIERS: CacheSizeMeta[] = [
  {
    id: 'small',
    short: 'S',
    label: 'Small',
    vCpu: 2,
    ramGb: 16,
    usableRamGb: 12,
    specs: '16 GB · 2 vCPU',
    capacityOpsSec: 120_000,
    waferCount: 2,
  },
  {
    id: 'medium',
    short: 'M',
    label: 'Medium',
    vCpu: 4,
    ramGb: 32,
    usableRamGb: 24,
    specs: '32 GB · 4 vCPU',
    capacityOpsSec: 220_000,
    waferCount: 3,
  },
  {
    id: 'large',
    short: 'L',
    label: 'Large',
    vCpu: 8,
    ramGb: 64,
    usableRamGb: 48,
    specs: '64 GB · 8 vCPU',
    capacityOpsSec: 450_000,
    waferCount: 3,
  },
  {
    id: 'xlarge',
    short: 'XL',
    label: 'X-Large',
    vCpu: 16,
    ramGb: 128,
    usableRamGb: 96,
    specs: '128 GB · 16 vCPU',
    capacityOpsSec: 750_000,
    waferCount: 4,
  },
  {
    id: 'metal',
    short: 'MAX',
    label: 'Metal',
    vCpu: 32,
    ramGb: 256,
    usableRamGb: 192,
    specs: '256 GB · 32 vCPU',
    capacityOpsSec: 1_100_000,
    waferCount: 4,
  },
];

export const CACHE_SIZE_MAP: Record<CacheSizeTier, CacheSizeMeta> = Object.fromEntries(
  CACHE_SIZE_TIERS.map((t) => [t.id, t])
) as Record<CacheSizeTier, CacheSizeMeta>;

const VALID_STRATEGIES = new Set<string>(CACHE_STRATEGIES.map((s) => s.id));
const VALID_SIZES = new Set<string>(CACHE_SIZE_TIERS.map((t) => t.id));

export interface ResolvedCacheSpecs {
  strategy: CacheStrategyId;
  strategyMeta: CacheStrategyMeta;
  sizeTier: CacheSizeTier;
  sizeMeta: CacheSizeMeta;
  hitRatePct: number; // Configured target hit rate (0..99)
  effectiveHitRate: number; // 0..0.99 (degrades if working set exceeds usable RAM!)
  // Developer memory & eviction check (OFF by default)
  memoryTrackingEnabled: boolean;
  hotKeysMillions: number;
  avgValueKb: number;
  workingSetGb: number;
  usableRamGb: number;
  memoryPressure: boolean;
  // Developer custom throughput override (OFF by default)
  isCustom: boolean;
  customMaxRps: number;
  baseCapacityOpsSec: number;
}

export function resolveCacheSpecs(config?: ComponentConfig): ResolvedCacheSpecs {
  const rawStrategy = String(config?.cacheStrategy ?? 'cache_aside');
  const strategy: CacheStrategyId = VALID_STRATEGIES.has(rawStrategy)
    ? (rawStrategy as CacheStrategyId)
    : 'cache_aside';
  const strategyMeta = CACHE_STRATEGY_MAP[strategy];

  const rawSize = String(config?.machineSize ?? 'medium');
  const sizeTier: CacheSizeTier = VALID_SIZES.has(rawSize)
    ? (rawSize as CacheSizeTier)
    : 'medium';
  const sizeMeta = CACHE_SIZE_MAP[sizeTier];

  const hitRatePct = Math.max(0, Math.min(99, Math.round(Number(config?.hitRatePct ?? 80))));

  const memoryTrackingEnabled = Boolean(config?.memoryTrackingEnabled);
  const hotKeysMillions = Math.max(0.1, Number(config?.hotKeysMillions ?? 10));
  const avgValueKb = Math.max(0.1, Number(config?.avgValueKb ?? 1));
  const workingSetGb = hotKeysMillions * avgValueKb;
  const usableRamGb = sizeMeta.usableRamGb;
  const memoryPressure = memoryTrackingEnabled && workingSetGb > usableRamGb;

  const memoryFitRatio = memoryPressure ? Math.max(0.15, usableRamGb / workingSetGb) : 1;
  const effectiveHitRate = (hitRatePct / 100) * memoryFitRatio;

  const isCustom = Boolean(config?.customSpecsEnabled);
  const customMaxRps = isCustom ? Math.max(0, Number(config?.customMaxRps ?? 0)) : 0;
  const baseCapacityOpsSec = customMaxRps > 0 ? customMaxRps : sizeMeta.capacityOpsSec;

  return {
    strategy,
    strategyMeta,
    sizeTier,
    sizeMeta,
    hitRatePct,
    effectiveHitRate,
    memoryTrackingEnabled,
    hotKeysMillions,
    avgValueKb,
    workingSetGb,
    usableRamGb,
    memoryPressure,
    isCustom,
    customMaxRps,
    baseCapacityOpsSec,
  };
}

/**
 * Exact internal Redis operation weight per incoming request:
 * - Cache hit = 1 GET op (1.0×)
 * - Cache miss = 1 GET op + backfill SET op (1.0 + 0.35× on miss)
 * - Write-Through write = 1.35× (synchronous dual-write coordination + cache pollution)
 * - Write-Behind write = 1.05× (fast in-memory append + async batch queue)
 */
export function getCacheOpWeight(
  config?: ComponentConfig,
  readFraction = 1
): number {
  const specs = resolveCacheSpecs(config);
  const r = Math.min(1, Math.max(0, readFraction));
  const w = 1 - r;
  const missFrac = 1 - specs.effectiveHitRate;
  const readOpCost = 1 + missFrac * 0.35;
  const writeOpCost =
    specs.strategy === 'write_through'
      ? 1.35
      : specs.strategy === 'write_behind'
        ? 1.05
        : 1.1;
  return r * readOpCost + w * writeOpCost;
}

/**
 * Single source of truth for max sustained incoming RPS on this Redis node at any readFraction.
 * Guaranteed to produce EXACTLY 100.0% utilization when simulated at that exact mix!
 */
export function estimateCacheCapacityRps(
  config?: ComponentConfig,
  readFraction = 1
): number {
  const specs = resolveCacheSpecs(config);
  if (specs.customMaxRps > 0) return specs.customMaxRps;
  return specs.baseCapacityOpsSec / getCacheOpWeight(config, readFraction);
}

export function estimateCacheTierCapacityRps(
  tier: CacheSizeTier,
  config?: ComponentConfig,
  readFraction = 1
): number {
  return estimateCacheCapacityRps(
    {
      ...config,
      machineSize: tier,
      customSpecsEnabled: false,
      customMaxRps: 0,
    },
    readFraction
  );
}

export const cachePlugin: ComponentPlugin = {
  meta: {
    type: 'cache',
    name: 'Redis Cache',
    shortName: 'Redis',
    category: 'storage',
    icon: 'Zap',
    accentColor: '#e11d48',
    tintBg: '#fff1f2',
    hasInput: true,
    hasOutput: true,
    defaultPattern: 'Cache Cluster',
    patterns: [
      { label: 'Cache Cluster', value: 'Cache Cluster' },
      { label: 'Session Store', value: 'Session Store' },
      { label: 'Rate Limit Store', value: 'Rate Limit Store' },
    ],
    description:
      'In-memory Redis cache supporting Cache-Aside, Read-Through, Write-Through, and Write-Behind topologies, hit-rate math, and RAM eviction tracking.',
  },
  defaultConfig: {
    cacheStrategy: 'cache_aside',
    hitRatePct: 80,
    machineSize: 'medium',
    memoryTrackingEnabled: false,
    hotKeysMillions: 10,
    avgValueKb: 1,
    customSpecsEnabled: false,
    customMaxRps: 0,
  },
  fields: [
    {
      key: 'cacheStrategy',
      label: 'Redis Configuration',
      type: 'cache_config',
    },
  ],
  summarize(config: ComponentConfig): string {
    const specs = resolveCacheSpecs(config);
    return `${specs.strategyMeta.short} · ${Math.round(specs.effectiveHitRate * 100)}% hit`;
  },
  simulate(
    input: TrafficFlow,
    config: ComponentConfig,
    ctx: NodeSimulationContext
  ): NodeSimulationOutput {
    const specs = resolveCacheSpecs(config);
    const totalRps = input.readRps + input.writeRps;
    const readFrac = totalRps > 0.01 ? input.readRps / totalRps : 1;
    const writeFrac = 1 - readFrac;
    const capacityRps = estimateCacheCapacityRps(config, readFrac);
    const utilizationPct = totalRps > 0.01 ? (totalRps / Math.max(1, capacityRps)) * 100 : 0;

    if (ctx.isDown) {
      return {
        outgoingFlow: { readRps: 0, writeRps: 0, dailyWriteGB: 0 },
        cacheHitRps: 0,
        droppedRps: specs.strategy === 'cache_aside' ? 0 : totalRps,
        utilizationPct: 0,
        latencyMs: 0,
        projectedStorageGB: specs.memoryTrackingEnabled ? specs.workingSetGb : 0,
        storageLimitGB: specs.usableRamGb,
        status: 'down',
        failureReason:
          totalRps > 0.01
            ? specs.strategy === 'cache_aside'
              ? 'Redis is offline — 100% of reads are falling back to the Database (Thundering Herd!).'
              : specs.strategy === 'write_behind'
                ? 'Redis is offline — Write-Behind buffer interrupted! Unflushed async writes may be lost.'
                : `Redis is offline — ${specs.strategyMeta.label} proxy path is blocked.`
            : undefined,
        summaryTag: 'Paused',
      };
    }

    const { passRatio, droppedRps, isCrashed } = computeOverloadOutcome(totalRps, utilizationPct);
    const status = deriveStatus(utilizationPct, droppedRps, false, totalRps, isCrashed);

    // Real strategy latency math:
    // - Cache hit: ~0.8ms
    // - Write-Through: synchronous DB commit on writes (~11.5ms write latency!)
    // - Write-Behind: fast in-memory write (~0.9ms) with async background flush!
    const readBaseMs = 0.8 + (1 - specs.effectiveHitRate) * (specs.strategy === 'cache_aside' ? 0.5 : 4.5);
    const writeBaseMs =
      specs.strategy === 'write_through'
        ? 11.5
        : specs.strategy === 'write_behind'
          ? 0.9
          : 1.4;
    const baseLatency = readFrac * readBaseMs + writeFrac * writeBaseMs;
    const latencyMs = computeQueueingLatency(baseLatency, utilizationPct);

    const effectiveReadRps = input.readRps * passRatio;
    const effectiveWriteRps = input.writeRps * passRatio;
    const cacheHitRps = effectiveReadRps * specs.effectiveHitRate;
    const cacheMissReadRps = effectiveReadRps - cacheHitRps;

    // Topology-accurate outgoing flow:
    // - Cache-Aside: App Server queries DB directly on misses -> Redis sends 0 downstream!
    // - Read-Through: Redis forwards ONLY Read Misses (+ 100% Writes if routed through it) to DB!
    // - Write-Through: Redis forwards Read Misses + 100% Synchronous Writes to DB!
    // - Write-Behind: Redis forwards Read Misses + ~25% Async Batched/Coalesced Writes to DB!
    let outgoingFlow: TrafficFlow;
    if (specs.strategy === 'cache_aside') {
      outgoingFlow = { readRps: 0, writeRps: 0, dailyWriteGB: 0, routes: [] };
    } else {
      const missRatio = 1 - specs.effectiveHitRate;
      const writeForwardRatio =
        specs.strategy === 'write_behind' ? WRITE_BEHIND_FLUSH_RATIO : 1;
      const outRoutes = input.routes
        ?.map((r) => ({
          ...r,
          rps: r.isWrite
            ? r.rps * passRatio * writeForwardRatio
            : r.rps * passRatio * missRatio,
        }))
        .filter((r) => r.rps > 0.0001);

      outgoingFlow = {
        readRps: cacheMissReadRps,
        writeRps: effectiveWriteRps * writeForwardRatio,
        dailyWriteGB: (input.dailyWriteGB ?? 0) * passRatio * writeForwardRatio,
        routes: outRoutes,
      };
    }

    let failureReason: string | undefined;
    if (status === 'failed' || droppedRps > 0.01) {
      const rateStr = formatTrafficRate(totalRps, ctx.displayUnit, false);
      const capStr = formatTrafficRate(capacityRps, ctx.displayUnit, false);
      failureReason =
        specs.strategy === 'write_behind'
          ? `Redis saturated (${rateStr} > ${capStr} max) — Write-Behind buffer overflowing (risk of lost writes!). Scale up or shard Redis.`
          : `Redis saturated (${rateStr} > ${capStr} max). Scale instance size up or shard across multiple Redis nodes.`;
    } else if (specs.memoryPressure && totalRps > 0.01) {
      failureReason = `Memory pressure (${specs.workingSetGb.toFixed(1)} GB working set > ${specs.usableRamGb} GB usable RAM). LRU evictions degraded hit rate from ${specs.hitRatePct}% to ${Math.round(specs.effectiveHitRate * 100)}%.`;
    } else if (specs.strategy === 'cache_aside' && ctx.outgoingCount > 0 && totalRps > 0.01) {
      failureReason = `In Cache-Aside, Redis doesn't query the Database directly — wire App → DB directly, or switch Redis to Read-Through / Write-Through / Write-Behind.`;
    }

    return {
      outgoingFlow,
      cacheHitRps,
      droppedRps,
      utilizationPct,
      latencyMs,
      projectedStorageGB: specs.memoryTrackingEnabled ? specs.workingSetGb : 0,
      storageLimitGB: specs.usableRamGb,
      status:
        specs.memoryPressure && status === 'healthy' && totalRps > 0.01 ? 'warning' : status,
      failureReason,
      summaryTag: cachePlugin.summarize(config, ctx.pattern),
    };
  },
};
