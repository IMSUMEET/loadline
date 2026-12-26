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

export type DatabaseEngineId = 'relational' | 'nosql';
export type DatabaseSizeTier = 'small' | 'medium' | 'large' | 'xlarge' | 'metal';

export interface DatabaseEngineMeta {
  id: DatabaseEngineId;
  short: string; // Canvas badge: SQL | NoSQL
  label: string;
  subtitle: string;
  examples: string;
  strengthTag: string;
  readQpsPerVcpu: number; // Realistic sustained indexed point-read QPS / vCPU (warm cache)
  writeQpsPerVcpu: number; // Realistic sustained write QPS / vCPU
  baseReadLatencyMs: number;
  baseWriteLatencyMs: number;
}

export const DATABASE_ENGINES: DatabaseEngineMeta[] = [
  {
    id: 'relational',
    short: 'SQL',
    label: 'Relational',
    subtitle: 'SQL · B-Tree (Postgres / MySQL)',
    examples: 'PostgreSQL, MySQL',
    strengthTag: 'B-Tree · Fast reads',
    // Real single-node B-Tree physics (DDIA / Sysbench):
    // Direct in-place B-Tree index page lookup beats LSM on cached point reads,
    // while WAL + MVCC + B-Tree page locks limit write throughput.
    readQpsPerVcpu: 4200,
    writeQpsPerVcpu: 1000,
    baseReadLatencyMs: 2.5,
    baseWriteLatencyMs: 10,
  },
  {
    id: 'nosql',
    short: 'NoSQL',
    label: 'NoSQL',
    subtitle: 'LSM-Tree (Cassandra / RocksDB)',
    examples: 'Cassandra, Scylla, Dynamo',
    strengthTag: 'LSM-Tree · Fast writes',
    // Real single-node LSM-Tree physics (DDIA / YCSB):
    // Sequential append-only CommitLog + Memtable delivers ~4.8× faster writes than B-Tree,
    // while point reads pay Read Amplification across Memtable + Bloom filters + SSTables.
    readQpsPerVcpu: 2400,
    writeQpsPerVcpu: 4800,
    baseReadLatencyMs: 5.5,
    baseWriteLatencyMs: 2.5,
  },
];

export const DATABASE_ENGINE_MAP: Record<DatabaseEngineId, DatabaseEngineMeta> =
  Object.fromEntries(DATABASE_ENGINES.map((e) => [e.id, e])) as Record<
    DatabaseEngineId,
    DatabaseEngineMeta
  >;

export interface DatabaseSizeMeta {
  id: DatabaseSizeTier;
  short: string;
  label: string;
  vCpu: number;
  ramGb: number;
  specs: string;
  multiplier: number; // Realistic diminishing SMP returns anchored at Small (4 vCPU)
  platterCount: number; // Visual 2.5D stacked cylindrical platters (2..4)
  stackHeight: number; // Visual 2.5D drum body height
}

export const DATABASE_SIZE_TIERS: DatabaseSizeMeta[] = [
  { id: 'small', short: 'S', label: 'Small', vCpu: 4, ramGb: 16, specs: '4 vCPU · 16 GB', multiplier: 1.0, platterCount: 2, stackHeight: 40 },
  { id: 'medium', short: 'M', label: 'Medium', vCpu: 8, ramGb: 32, specs: '8 vCPU · 32 GB', multiplier: 1.9, platterCount: 2, stackHeight: 48 },
  { id: 'large', short: 'L', label: 'Large', vCpu: 16, ramGb: 64, specs: '16 vCPU · 64 GB', multiplier: 3.5, platterCount: 3, stackHeight: 56 },
  { id: 'xlarge', short: 'XL', label: 'X-Large', vCpu: 32, ramGb: 128, specs: '32 vCPU · 128 GB', multiplier: 6.5, platterCount: 3, stackHeight: 64 },
  { id: 'metal', short: 'MAX', label: 'Metal', vCpu: 64, ramGb: 256, specs: '64 vCPU · 256 GB', multiplier: 11.8, platterCount: 4, stackHeight: 72 },
];

export const DATABASE_SIZE_MAP: Record<DatabaseSizeTier, DatabaseSizeMeta> = Object.fromEntries(
  DATABASE_SIZE_TIERS.map((t) => [t.id, t])
) as Record<DatabaseSizeTier, DatabaseSizeMeta>;

const VALID_SIZES = new Set<string>(DATABASE_SIZE_TIERS.map((t) => t.id));

export interface ResolvedDatabaseSpecs {
  engine: DatabaseEngineId;
  engineMeta: DatabaseEngineMeta;
  sizeTier: DatabaseSizeTier;
  sizeMeta: DatabaseSizeMeta;
  // Developer storage tracker (OFF by default)
  storageTrackingEnabled: boolean;
  recordSizeKb: number;
  datasetMillions: number; // Millions of rows/objects (e.g. 500 = 500M rows)
  maxDiskGb: number; // Default 2048 GB (2 TB per DB node)
  totalDatasetGb: number;
  storageExceeded: boolean;
  // Developer custom throughput override (OFF by default)
  isCustom: boolean;
  customReadRps: number;
  customWriteRps: number;
  // Resolved single-node Read & Write limits
  readCapRps: number;
  writeCapRps: number;
}

/**
 * Single source of truth resolving a single physical Database node's type, size,
 * optional storage disk check, and custom QPS overrides.
 */
export function resolveDatabaseSpecs(config?: ComponentConfig): ResolvedDatabaseSpecs {
  const rawEngine = String(config?.dbEngine ?? 'relational');
  // Gracefully map any previously saved non-SQL engine id to 'nosql'
  const engine: DatabaseEngineId =
    rawEngine === 'relational' ? 'relational' : rawEngine === 'nosql' || rawEngine === 'lsm_wide' || rawEngine === 'kv_managed' || rawEngine === 'document' ? 'nosql' : 'relational';
  const engineMeta = DATABASE_ENGINE_MAP[engine];

  const rawSize = String(config?.machineSize ?? 'small');
  const sizeTier: DatabaseSizeTier = VALID_SIZES.has(rawSize)
    ? (rawSize as DatabaseSizeTier)
    : 'small';
  const sizeMeta = DATABASE_SIZE_MAP[sizeTier];

  const storageTrackingEnabled = Boolean(config?.storageTrackingEnabled);
  const recordSizeKb = Math.max(0.1, Number(config?.recordSizeKb ?? 5));
  const datasetMillions = Math.max(0.1, Number(config?.datasetMillions ?? 100));
  const maxDiskGb = Math.max(10, Number(config?.maxDiskGb ?? config?.maxStoragePerShardGb ?? 2048));
  const totalDatasetGb = datasetMillions * recordSizeKb;
  const storageExceeded = storageTrackingEnabled && totalDatasetGb > maxDiskGb;

  const isCustom = Boolean(config?.customSpecsEnabled);
  const customReadRps = isCustom ? Math.max(0, Number(config?.customReadRps ?? 0)) : 0;
  const customWriteRps = isCustom ? Math.max(0, Number(config?.customWriteRps ?? 0)) : 0;

  const readCapRps =
    customReadRps > 0 ? customReadRps : engineMeta.readQpsPerVcpu * 4 * sizeMeta.multiplier;
  const writeCapRps =
    customWriteRps > 0 ? customWriteRps : engineMeta.writeQpsPerVcpu * 4 * sizeMeta.multiplier;

  return {
    engine,
    engineMeta,
    sizeTier,
    sizeMeta,
    storageTrackingEnabled,
    recordSizeKb,
    datasetMillions,
    maxDiskGb,
    totalDatasetGb,
    storageExceeded,
    isCustom,
    customReadRps,
    customWriteRps,
    readCapRps,
    writeCapRps,
  };
}

/**
 * Exact single-node shared-CPU utilization for any (readRps, writeRps):
 * Reads and writes share the node's compute/IOPS: utilization = readRps/readCap + writeRps/writeCap.
 */
export function computeDatabaseUtilization(
  readRps: number,
  writeRps: number,
  config?: ComponentConfig
): {
  utilization: number;
  writeDominant: boolean;
  specs: ResolvedDatabaseSpecs;
} {
  const specs = resolveDatabaseSpecs(config);
  const readUtil = readRps / Math.max(1, specs.readCapRps);
  const writeUtil = writeRps / Math.max(1, specs.writeCapRps);
  return {
    utilization: readUtil + writeUtil,
    writeDominant: writeUtil > readUtil,
    specs,
  };
}

/**
 * Single source of truth for max sustained Database throughput (in req/sec) at any readFraction (0..1).
 * Mathematically guaranteed to yield EXACTLY 100.0% utilization when simulated at that exact mix!
 */
export function estimateDatabaseCapacityRps(
  config?: ComponentConfig,
  readFraction = 1
): number {
  const specs = resolveDatabaseSpecs(config);
  const r = Math.min(1, Math.max(0, readFraction));
  const w = 1 - r;
  const denom = r / Math.max(1, specs.readCapRps) + w / Math.max(1, specs.writeCapRps);
  return denom > 1e-9 ? 1 / denom : specs.readCapRps;
}

export function estimateDatabaseTierCapacityRps(
  tier: DatabaseSizeTier,
  config?: ComponentConfig,
  readFraction = 1
): number {
  return estimateDatabaseCapacityRps(
    {
      ...config,
      machineSize: tier,
      customSpecsEnabled: false,
      customReadRps: 0,
      customWriteRps: 0,
    },
    readFraction
  );
}

export function formatStorageGb(gb: number): string {
  if (gb >= 1000) {
    const tb = gb / 1000;
    return `${tb >= 10 ? tb.toFixed(0) : tb.toFixed(1)} TB`;
  }
  return `${Math.round(gb)} GB`;
}

export const databasePlugin: ComponentPlugin = {
  meta: {
    type: 'database',
    name: 'Database',
    shortName: 'Database',
    category: 'storage',
    icon: 'Database',
    accentColor: '#d97706',
    tintBg: '#fffbeb',
    hasInput: true,
    hasOutput: true,
    defaultPattern: 'Primary DB',
    patterns: [
      { label: 'Primary DB', value: 'Primary DB' },
      { label: 'Read Replica', value: 'Read Replica' },
      { label: 'Shard', value: 'Shard' },
    ],
    description:
      'Single database node supporting Relational (SQL) and NoSQL (Key-Value) engines. Duplicate onto the canvas to model Read Replicas or Shards.',
  },
  defaultConfig: {
    dbEngine: 'relational',
    machineSize: 'small',
    storageTrackingEnabled: false,
    recordSizeKb: 5,
    datasetMillions: 100,
    maxDiskGb: 2048,
    customSpecsEnabled: false,
    customReadRps: 0,
    customWriteRps: 0,
  },
  fields: [
    {
      key: 'dbEngine',
      label: 'Database Configuration',
      type: 'database_config',
    },
  ],
  summarize(config: ComponentConfig): string {
    const specs = resolveDatabaseSpecs(config);
    return `${specs.engineMeta.short} · ${specs.sizeMeta.short}`;
  },
  simulate(
    input: TrafficFlow,
    config: ComponentConfig,
    ctx: NodeSimulationContext
  ): NodeSimulationOutput {
    const totalRps = input.readRps + input.writeRps;
    const { utilization, writeDominant, specs } = computeDatabaseUtilization(
      input.readRps,
      input.writeRps,
      config
    );

    const readFrac = totalRps > 0.01 ? input.readRps / totalRps : 1;
    const effectiveCapacityRps = estimateDatabaseCapacityRps(config, readFrac);
    const utilizationPct = totalRps > 0.01 ? utilization * 100 : 0;

    if (ctx.isDown) {
      return {
        outgoingFlow: { readRps: 0, writeRps: 0, dailyWriteGB: 0 },
        cacheHitRps: 0,
        droppedRps: totalRps,
        utilizationPct: 0,
        latencyMs: 0,
        projectedStorageGB: specs.storageTrackingEnabled ? specs.totalDatasetGb : 0,
        storageLimitGB: specs.storageTrackingEnabled ? specs.maxDiskGb : 0,
        status: 'down',
        failureReason: totalRps > 0.01 ? 'Database is paused (offline).' : undefined,
        summaryTag: 'Paused',
      };
    }

    // Real-world Read Replica safeguard: Read Replicas reject direct client writes!
    if (ctx.pattern === 'Read Replica' && input.writeRps > 0.01) {
      const readOnlyUtilPct = (input.readRps / Math.max(1, specs.readCapRps)) * 100;
      const { passRatio } = computeOverloadOutcome(input.readRps, readOnlyUtilPct);
      const droppedWrites = input.writeRps;
      const droppedReads = input.readRps * (1 - passRatio);
      return {
        outgoingFlow: {
          readRps: input.readRps * passRatio,
          writeRps: 0,
          dailyWriteGB: 0,
          routes: input.routes?.filter((r) => !r.isWrite).map((r) => ({ ...r, rps: r.rps * passRatio })),
        },
        cacheHitRps: 0,
        droppedRps: droppedWrites + droppedReads,
        utilizationPct: Math.max(readOnlyUtilPct, 105),
        latencyMs: computeQueueingLatency(specs.engineMeta.baseReadLatencyMs, readOnlyUtilPct),
        projectedStorageGB: specs.storageTrackingEnabled ? specs.totalDatasetGb : 0,
        storageLimitGB: specs.storageTrackingEnabled ? specs.maxDiskGb : 0,
        status: 'critical',
        failureReason: `Read Replica rejected ${formatTrafficRate(droppedWrites, ctx.displayUnit, false)} of direct writes. Route writes to your Primary DB and send Reads Only here.`,
        summaryTag: 'Read-Only',
      };
    }

    // Single-node disk storage capacity check (when enabled in Developer Options)
    if (specs.storageExceeded) {
      const neededNodes = Math.ceil(specs.totalDatasetGb / specs.maxDiskGb);
      const failureReason = `Single-node disk full (${formatStorageGb(specs.totalDatasetGb)} exceeds ${formatStorageGb(specs.maxDiskGb)}). Partition horizontally across at least ${neededNodes} database shards.`;
      return {
        outgoingFlow: { readRps: 0, writeRps: 0, dailyWriteGB: 0 },
        cacheHitRps: 0,
        droppedRps: totalRps,
        utilizationPct: Math.max(utilizationPct, 115),
        latencyMs: 2500,
        projectedStorageGB: specs.totalDatasetGb,
        storageLimitGB: specs.maxDiskGb,
        status: 'failed',
        failureReason,
        summaryTag: `Full · ${formatStorageGb(specs.totalDatasetGb)}`,
      };
    }

    const baseLatency =
      readFrac * specs.engineMeta.baseReadLatencyMs +
      (1 - readFrac) * specs.engineMeta.baseWriteLatencyMs;

    const { passRatio, droppedRps, isCrashed } = computeOverloadOutcome(
      totalRps,
      utilizationPct
    );
    const status = deriveStatus(utilizationPct, droppedRps, false, totalRps, isCrashed);
    const latencyMs = computeQueueingLatency(baseLatency, utilizationPct);

    let failureReason: string | undefined;
    if (status === 'failed' || droppedRps > 0.01) {
      const rateStr = formatTrafficRate(totalRps, ctx.displayUnit, false);
      const capStr = formatTrafficRate(effectiveCapacityRps, ctx.displayUnit, false);
      if (writeDominant) {
        failureReason =
          specs.engine === 'relational'
            ? `Write bottleneck (${rateStr} > ${capStr} max). Switch to NoSQL (Key-Value/LSM), scale up, or shard writes across multiple DB nodes.`
            : `Write capacity exceeded (${rateStr} > ${capStr} max). Scale instance size up or shard writes across multiple DB nodes.`;
      } else {
        failureReason = `Read bottleneck (${rateStr} > ${capStr} max). Add a Read Replica DB node, put a Cache in front, or scale up.`;
      }
    }

    const outgoingFlow: TrafficFlow = {
      readRps: input.readRps * passRatio,
      writeRps: input.writeRps * passRatio,
      dailyWriteGB: (input.dailyWriteGB ?? 0) * passRatio,
      routes: input.routes?.map((r) => ({ ...r, rps: r.rps * passRatio })),
    };

    return {
      outgoingFlow,
      cacheHitRps: 0,
      droppedRps,
      utilizationPct,
      latencyMs,
      projectedStorageGB: specs.storageTrackingEnabled ? specs.totalDatasetGb : 0,
      storageLimitGB: specs.storageTrackingEnabled ? specs.maxDiskGb : 0,
      status,
      failureReason,
      summaryTag: databasePlugin.summarize(config, ctx.pattern),
    };
  },
};
