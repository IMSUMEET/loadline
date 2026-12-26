import type {
  ComponentCategory,
  ComponentConfig,
  ComponentFieldSchema,
  ComponentType,
  DisplayUnit,
  FieldOption,
  HealthStatus,
  ScenarioSettings,
  TimeUnit,
  TrafficFlow,
} from '../types';

export interface ComponentPluginMeta {
  type: ComponentType;
  name: string;
  shortName: string;
  category: ComponentCategory;
  description: string;
  icon: string;
  accentColor: string;
  tintBg: string;
  hasInput: boolean;
  hasOutput: boolean;
  defaultPattern: string;
  patterns: FieldOption[];
}

export interface NodeSimulationContext {
  scenario: ScenarioSettings;
  pattern: string;
  isDown: boolean;
  outgoingCount: number;
  healthyOutgoingCount: number;
  displayUnit: DisplayUnit;
}

export interface NodeSimulationOutput {
  outgoingFlow: TrafficFlow;
  cacheHitRps: number;
  droppedRps: number;
  shedRps?: number;
  utilizationPct: number;
  latencyMs: number;
  projectedStorageGB: number;
  storageLimitGB: number;
  status: HealthStatus;
  failureReason?: string;
  summaryTag: string;
}

/**
 * Pluggable Strategy Interface for every system component.
 * Real-world hardware capacities & scaling physics stay cleanly encapsulated inside each plugin.
 */
export interface ComponentPlugin {
  readonly meta: ComponentPluginMeta;
  readonly defaultConfig: ComponentConfig;
  readonly fields: ComponentFieldSchema[];
  summarize(config: ComponentConfig, pattern?: string): string;
  simulate(
    input: TrafficFlow,
    config: ComponentConfig,
    ctx: NodeSimulationContext
  ): NodeSimulationOutput;
}

const SECONDS_PER_TIME_UNIT: Record<TimeUnit, number> = {
  sec: 1,
  min: 60,
  hour: 3600,
  day: 86400,
};

export function volumeToRps(volume: number, timeUnit: TimeUnit): number {
  const secs = SECONDS_PER_TIME_UNIT[timeUnit] ?? 60;
  return Math.max(0, volume) / secs;
}

export function rpsToVolume(rps: number, timeUnit: TimeUnit): number {
  const secs = SECONDS_PER_TIME_UNIT[timeUnit] ?? 60;
  return Math.max(0, rps) * secs;
}

/** Formats internal RPS into the user's chosen unit (e.g. "60k clicks/min", "500 notifications/sec") */
export function formatTrafficRate(
  rps: number,
  displayUnit: DisplayUnit,
  includeUnitName = true
): string {
  const val = rpsToVolume(rps, displayUnit.timeUnit);
  let numStr: string;
  if (val >= 1_000_000_000) numStr = `${(val / 1_000_000_000).toFixed(1)}B`;
  else if (val >= 1_000_000) numStr = `${(val / 1_000_000).toFixed(1)}M`;
  else if (val >= 10_000) numStr = `${(val / 1_000).toFixed(0)}k`;
  else if (val >= 1_000) numStr = `${(val / 1_000).toFixed(1)}k`;
  else if (val >= 10) numStr = `${Math.round(val)}`;
  else if (val > 0.05) numStr = val.toFixed(1);
  else numStr = '0';

  const unitLabel = displayUnit.unitName.trim() || 'req';
  const shortTime =
    displayUnit.timeUnit === 'hour' ? 'hr' : displayUnit.timeUnit;

  return includeUnitName
    ? `${numStr} ${unitLabel}/${shortTime}`
    : `${numStr}/${shortTime}`;
}

/** Universal Scalability Law (USL) horizontal scaling curve (internal engine math) */
export function uslScaleFactor(n: number, alpha = 0.04, beta = 0.005): number {
  if (n <= 1) return 1;
  return n / (1 + alpha * (n - 1) + beta * n * (n - 1));
}

export function computeQueueingLatency(baseLatencyMs: number, utilizationPct: number): number {
  if (utilizationPct <= 0) return baseLatencyMs;
  if (utilizationPct > 110) return Math.min(30000, Math.round(baseLatencyMs * 120));
  if (utilizationPct < 60) return Number((baseLatencyMs * (1 + (utilizationPct / 100) * 0.25)).toFixed(1));
  const rho = Math.min(utilizationPct / 100, 0.96);
  const multiplier = 1 / (1 - Math.pow(rho, 2.2));
  return Number(Math.min(baseLatencyMs * multiplier, 15000).toFixed(1));
}

/**
 * Realistic overload failure physics:
 * - <= 100%: passes all traffic cleanly
 * - 100%..110%: saturated — drops overflow
 * - > 110%: CRASHED / THRASHING — throughput collapses
 */
export function computeOverloadOutcome(
  incomingRps: number,
  utilizationPct: number
): { passRatio: number; droppedRps: number; isCrashed: boolean } {
  if (incomingRps <= 0) return { passRatio: 1, droppedRps: 0, isCrashed: false };
  if (utilizationPct <= 100.001) return { passRatio: 1, droppedRps: 0, isCrashed: false };
  if (utilizationPct <= 110) {
    const safeCapRatio = Math.min(1, 95 / utilizationPct);
    return {
      passRatio: safeCapRatio,
      droppedRps: incomingRps * (1 - safeCapRatio),
      isCrashed: false,
    };
  }
  const collapseFraction = Math.max(0, 0.08 * (1 - (utilizationPct - 110) / 25));
  return {
    passRatio: collapseFraction,
    droppedRps: incomingRps * (1 - collapseFraction),
    isCrashed: true,
  };
}

export function deriveStatus(
  utilizationPct: number,
  droppedRps: number,
  isDown: boolean,
  incomingRps: number,
  isCrashed = false
): HealthStatus {
  if (isDown) return 'down';
  if (isCrashed || utilizationPct > 110) return 'failed';
  if (incomingRps <= 0 && utilizationPct <= 0) return 'idle';
  if (droppedRps > 0.01 || utilizationPct >= 95) return 'critical';
  if (utilizationPct >= 75) return 'warning';
  return 'healthy';
}

export function formatStorage(gb: number): string {
  if (gb >= 1024) return `${(gb / 1024).toFixed(1)} TB`;
  if (gb >= 1) return `${Math.round(gb)} GB`;
  if (gb > 0.01) return `${Math.round(gb * 1024)} MB`;
  return '0 GB';
}
