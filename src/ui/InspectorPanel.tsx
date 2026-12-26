import { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Minus,
  OctagonX,
  Pencil,
  Plus,
  Power,
  PowerOff,
  Trash2,
  X,
} from 'lucide-react';
import {
  API_GATEWAY_TIERS,
  CACHE_SIZE_TIERS,
  CACHE_STRATEGIES,
  computeUsedBandwidthGbps,
  DATABASE_ENGINES,
  DATABASE_SIZE_TIERS,
  defaultComponentRegistry,
  ENDPOINT_COLOR_PALETTE,
  estimateApiGatewayCapacityRps,
  estimateCacheCapacityRps,
  estimateCacheTierCapacityRps,
  estimateDatabaseCapacityRps,
  estimateDatabaseTierCapacityRps,
  estimateLoadBalancerCapacityRps,
  estimateServerCapacityRps,
  estimateTierCapacityRps,
  formatStorageGb,
  formatTrafficRate,
  getEffectiveTrafficEndpoints,
  getLbAlgorithmMeta,
  getSystemAvailableRoutes,
  isWriteMethod,
  LB_ALGORITHM_OPTIONS,
  LB_BANDWIDTH_PRESETS,
  normalizeEndpointPath,
  normalizeLbAlgorithm,
  resolveApiGatewaySpecs,
  resolveCacheSpecs,
  resolveDatabaseSpecs,
  resolveEndpointColor,
  resolveLoadBalancerSpecs,
  resolveServerHardware,
  serializeTrafficEndpoints,
  SERVER_SIZE_MAP,
  SERVER_SIZE_TIERS,
  type ApiGatewayTier,
  type CacheSizeTier,
  type CacheStrategyId,
  type ComponentConfig,
  type DatabaseEngineId,
  type DatabaseSizeTier,
  type DisplayUnit,
  type HttpMethod,
  type NotesFont,
  type ServerSizeTier,
  type TrafficEndpoint,
} from '../engine';
import { useAppStore } from '../store/useAppStore';
import { ComponentIcon } from './icons';
import { COMPONENT_ACCENT_LIST } from './nodes/isometric/IsometricRegistry';

type InspectorTab = 'configure' | 'style' | 'notes';

const NOTE_FONTS: { id: NotesFont; label: string }[] = [
  { id: 'hand', label: 'Hand' },
  { id: 'sans', label: 'Sans' },
  { id: 'mono', label: 'Mono' },
];

const NOTE_FONT_CLASS: Record<NotesFont, string> = {
  hand: 'notes-font-hand',
  sans: 'notes-font-sans',
  mono: 'notes-font-mono',
};

/** Consistent quiet soft-fill input class (Figma UI3 / Linear style) */
const SOFT_INPUT =
  'w-full rounded-lg bg-[#F4F5F8] hover:bg-[#ECEEF2]/85 focus:bg-white border border-transparent focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 px-2.5 py-1.5 text-[12.5px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none transition';

/** Crisp pill switch (consistent across every component) */
function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-[18px] w-[32px] shrink-0 rounded-full transition-colors cursor-pointer ${
        checked ? 'bg-blue-600' : 'bg-slate-200 hover:bg-slate-300/90'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transform transition mt-[2px] ${
          checked ? 'translate-x-[16px]' : 'translate-x-[2px]'
        }`}
      />
    </button>
  );
}

/**
 * Spacious Linear/Vercel-style selectable Instance Size list — ZERO cramped 5-column buttons!
 * Aligns Tier badge, Hardware specs (vCPU/RAM), and Max throughput into 3 crisp scannable columns.
 */
function InstanceSizeList({
  options,
  selectedId,
  accentClass = 'text-blue-600',
  onSelect,
}: {
  options: { id: string; short: string; label: string; specs: string; rate: string }[];
  selectedId: string | null;
  accentClass?: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="rounded-lg border border-[#E6E8EC] divide-y divide-[#ECEEF2] overflow-hidden bg-white">
      {options.map((opt) => {
        const active = selectedId === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onSelect(opt.id)}
            className={`w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left transition cursor-pointer ${
              active ? 'bg-slate-900 text-white' : 'bg-white hover:bg-[#F8F9FB] text-slate-700'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span
                className={`w-8 text-[10.5px] font-mono-num font-bold shrink-0 ${
                  active ? 'text-white' : 'text-slate-900'
                }`}
              >
                {opt.short}
              </span>
              <span
                className={`text-[11px] font-mono-num truncate ${
                  active ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                {opt.specs}
              </span>
            </span>
            <span
              className={`text-[11px] font-mono-num font-semibold shrink-0 ${
                active ? 'text-white' : accentClass
              }`}
            >
              {opt.rate}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Clean flat collapsible Advanced / Developer Options section.
 * Separated by a crisp 1px hairline — zero heavy box-inside-box nesting!
 * Always collapsed & OFF by default.
 */
function AdvancedSection({
  title = 'Developer Options',
  badge,
  open,
  onToggle,
  children,
}: {
  title?: string;
  badge?: string | null;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border-t border-[#ECEEF2]">
      <button
        type="button"
        onClick={onToggle}
        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#F8F9FB] transition cursor-pointer"
      >
        <span className="flex items-center gap-2 text-[12px] font-semibold text-slate-700">
          <ChevronRight
            className={`w-3.5 h-3.5 text-slate-400 transition-transform ${open ? 'rotate-90' : ''}`}
          />
          <span>{title}</span>
          {badge && (
            <span className="px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-mono-num font-semibold leading-none">
              {badge}
            </span>
          )}
        </span>
        <span className="text-[10.5px] text-slate-400 font-medium">
          {open ? 'Hide' : 'Advanced'}
        </span>
      </button>

      {open && <div className="px-4 pb-4 pt-1 space-y-3.5">{children}</div>}
    </div>
  );
}

/** Computes a human-friendly increment step based on current magnitude */
function smartStep(val: number): number {
  const abs = Math.abs(val);
  if (abs >= 5_000_000) return 500_000;
  if (abs >= 1_000_000) return 100_000;
  if (abs >= 100_000) return 25_000;
  if (abs >= 10_000) return 5_000;
  if (abs >= 1_000) return 500;
  if (abs >= 100) return 50;
  return 10;
}

/** Largest-remainder integer normalization so URL endpoint shares ALWAYS sum to exact 100%. */
function rebalanceEndpointsTo100(list: TrafficEndpoint[]): TrafficEndpoint[] {
  if (list.length === 0) return list;
  if (list.length === 1) return [{ ...list[0], sharePct: 100 }];

  const rawSum = list.reduce((s, e) => s + Math.max(0, Number(e.sharePct) || 0), 0);
  const exacts = list.map((e) =>
    rawSum > 0 ? (Math.max(0, Number(e.sharePct) || 0) / rawSum) * 100 : 100 / list.length
  );
  const floors = exacts.map((v) => Math.floor(v));
  const remainder = 100 - floors.reduce((s, v) => s + v, 0);

  const order = exacts
    .map((v, idx) => ({ idx, frac: v - floors[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainder; i++) {
    floors[order[i % order.length].idx] += 1;
  }

  return list.map((e, idx) => ({ ...e, sharePct: floors[idx] }));
}

/**
 * Clean Users Configuration Panel:
 * - Measuring + Per side-by-side (natural "requests / min" grid)
 * - Tactile volume stepper
 * - Dual-color Read / Write split
 * - Collapsible Developer Options for custom URL endpoints (strictly totaling 100%!)
 */
function UsersConfigView({
  nodeId,
  config,
  displayUnit,
  onPatch,
}: {
  nodeId: string;
  config: ComponentConfig;
  displayUnit: DisplayUnit;
  onPatch: (patch: Partial<ComponentConfig>) => void;
}) {
  const metrics = useAppStore((s) => s.simulation.nodeMetrics[nodeId]);
  const totalRps = metrics?.incomingRps ?? 0;
  const { isCustom, endpoints, effectiveReadPct } = getEffectiveTrafficEndpoints(config);
  const [devOpen, setDevOpen] = useState(false);

  const unitName = String(config.unitName ?? 'requests');
  const timeUnit = String(config.timeUnit ?? 'min');
  const volume = Number(config.volume ?? 1000);
  const readPct = Math.min(100, Math.max(0, Math.round(Number(config.readPercent ?? 80))));
  const writePct = 100 - readPct;
  const delta = smartStep(volume);

  const commitEndpoints = (next: TrafficEndpoint[]) => {
    const total = next.reduce((s, e) => s + Math.max(0, e.sharePct), 0);
    const readShare = next
      .filter((e) => !isWriteMethod(e.method))
      .reduce((s, e) => s + Math.max(0, e.sharePct), 0);
    const nextReadPct = total > 0 ? Math.round((readShare / total) * 100) : 80;
    onPatch({
      endpointsJson: next.length > 0 ? serializeTrafficEndpoints(next) : '',
      readPercent: nextReadPct,
    });
  };

  const toggleCustomUrls = () => {
    if (isCustom) {
      onPatch({ endpointsJson: '' });
      return;
    }
    const baseRead = readPct;
    const baseWrite = 100 - baseRead;
    const seeded: TrafficEndpoint[] = [];
    if (baseRead > 0) {
      seeded.push({
        id: `ep-read-${Date.now()}`,
        method: 'GET',
        path: '/read',
        sharePct: baseRead,
        color: '#0284c7',
      });
    }
    if (baseWrite > 0) {
      seeded.push({
        id: `ep-write-${Date.now() + 1}`,
        method: 'POST',
        path: '/write',
        sharePct: baseWrite,
        color: '#10b981',
      });
    }
    if (seeded.length === 0) {
      seeded.push({
        id: `ep-read-${Date.now()}`,
        method: 'GET',
        path: '/read',
        sharePct: 100,
        color: '#0284c7',
      });
    }
    commitEndpoints(seeded);
    setDevOpen(true);
  };

  const handleAddEndpoint = () => {
    const nextIdx = endpoints.length;
    const currentSum = endpoints.reduce((s, e) => s + Math.max(0, e.sharePct), 0);

    if (currentSum < 100) {
      const remaining = Math.round((100 - currentSum) * 10) / 10;
      commitEndpoints([
        ...endpoints,
        {
          id: `ep-${Date.now()}`,
          method: 'GET',
          path: `/route-${nextIdx + 1}`,
          sharePct: remaining,
          color: ENDPOINT_COLOR_PALETTE[nextIdx % ENDPOINT_COLOR_PALETTE.length],
        },
      ]);
      return;
    }

    const normalized =
      Math.abs(currentSum - 100) < 0.05 ? endpoints : rebalanceEndpointsTo100(endpoints);
    let maxIdx = 0;
    for (let i = 1; i < normalized.length; i++) {
      if (normalized[i].sharePct > normalized[maxIdx].sharePct) maxIdx = i;
    }
    const maxVal = normalized[maxIdx]?.sharePct ?? 0;
    const take = Math.min(10, Math.max(1, Math.floor(maxVal / 2)));
    const nextList: TrafficEndpoint[] = normalized.map((ep, idx) =>
      idx === maxIdx ? { ...ep, sharePct: Math.max(0, ep.sharePct - take) } : ep
    );
    nextList.push({
      id: `ep-${Date.now()}`,
      method: 'GET',
      path: `/route-${nextIdx + 1}`,
      sharePct: take,
      color: ENDPOINT_COLOR_PALETTE[nextIdx % ENDPOINT_COLOR_PALETTE.length],
    });
    commitEndpoints(rebalanceEndpointsTo100(nextList));
  };

  const handleRemoveEndpoint = (epId: string) => {
    const removed = endpoints.find((x) => x.id === epId);
    const remaining = endpoints.filter((x) => x.id !== epId);
    if (remaining.length === 0) return;
    if (remaining.length === 1) {
      commitEndpoints([{ ...remaining[0], sharePct: 100 }]);
      return;
    }
    const giveBack = Math.max(0, removed?.sharePct ?? 0);
    let maxIdx = 0;
    for (let i = 1; i < remaining.length; i++) {
      if (remaining[i].sharePct > remaining[maxIdx].sharePct) maxIdx = i;
    }
    const adjusted = remaining.map((ep, idx) =>
      idx === maxIdx ? { ...ep, sharePct: ep.sharePct + giveBack } : ep
    );
    const nextSum = adjusted.reduce((s, e) => s + Math.max(0, e.sharePct), 0);
    commitEndpoints(Math.abs(nextSum - 100) < 0.05 ? adjusted : rebalanceEndpointsTo100(adjusted));
  };

  const handleShareChange = (epId: string, rawVal: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(rawVal * 10) / 10));
    if (endpoints.length === 1) {
      commitEndpoints([{ ...endpoints[0], sharePct: 100 }]);
      return;
    }
    if (endpoints.length === 2) {
      const otherVal = Math.round((100 - clamped) * 10) / 10;
      commitEndpoints(
        endpoints.map((x) => (x.id === epId ? { ...x, sharePct: clamped } : { ...x, sharePct: otherVal }))
      );
      return;
    }
    commitEndpoints(endpoints.map((x) => (x.id === epId ? { ...x, sharePct: clamped } : x)));
  };

  const cycleEndpointColor = (ep: TrafficEndpoint, idx: number) => {
    const cur = resolveEndpointColor(ep, idx);
    const curIdx = ENDPOINT_COLOR_PALETTE.findIndex((c) => c.toLowerCase() === cur.toLowerCase());
    const nextColor = ENDPOINT_COLOR_PALETTE[(curIdx + 1) % ENDPOINT_COLOR_PALETTE.length];
    commitEndpoints(endpoints.map((x) => (x.id === ep.id ? { ...x, color: nextColor } : x)));
  };

  const rawTotal =
    Math.round(endpoints.reduce((s, e) => s + Math.max(0, e.sharePct), 0) * 10) / 10;
  const isExact100 = Math.abs(rawTotal - 100) < 0.05;
  const effectiveDenominator = rawTotal > 0 ? rawTotal : 1;
  const deltaFrom100 = Math.round((100 - rawTotal) * 10) / 10;

  return (
    <div>
      {/* Traffic Unit + Time Window (Clean 2-column Linear grid!) */}
      <div className="px-4 py-3.5 space-y-3.5">
        <div className="grid grid-cols-[1fr_104px] gap-2">
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-slate-500">Measuring</label>
            <input
              type="text"
              value={unitName}
              placeholder="requests"
              onChange={(e) => onPatch({ unitName: e.target.value })}
              className={SOFT_INPUT}
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-slate-500">Per</label>
            <select
              value={timeUnit}
              onChange={(e) => onPatch({ timeUnit: e.target.value })}
              className={`${SOFT_INPUT} cursor-pointer`}
            >
              <option value="sec">sec</option>
              <option value="min">min</option>
              <option value="hour">hour</option>
            </select>
          </div>
        </div>

        {/* Traffic Volume Stepper */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-medium text-slate-500">Traffic volume</label>
            <span className="text-[10.5px] font-mono-num text-slate-400">
              {unitName || 'requests'}/{timeUnit}
            </span>
          </div>
          <div className="flex items-stretch rounded-lg bg-[#F4F5F8] border border-transparent hover:border-slate-300/70 focus-within:bg-white focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/15 overflow-hidden transition">
            <button
              type="button"
              onClick={() => onPatch({ volume: Math.max(0, volume - delta) })}
              disabled={volume <= 0}
              className="px-2.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 disabled:opacity-30 transition cursor-pointer flex items-center justify-center"
              title={`Decrease by ${delta.toLocaleString()}`}
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="number"
              min={0}
              max={500_000_000}
              step="any"
              value={volume}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (!Number.isNaN(parsed)) onPatch({ volume: Math.max(0, parsed) });
              }}
              className="loadline-no-spin flex-1 min-w-0 bg-transparent px-2 py-1.5 text-center text-[13px] font-mono-num font-semibold text-slate-900 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => onPatch({ volume: Math.min(500_000_000, volume + delta) })}
              className="px-2.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition cursor-pointer flex items-center justify-center"
              title={`Increase by ${delta.toLocaleString()}`}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Read vs Write Split */}
      <div className="px-4 py-3.5 border-t border-[#ECEEF2] space-y-2.5">
        <div className="flex items-center justify-between text-[11.5px]">
          <span className="font-medium text-sky-700 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-sky-500" />
            Read {isCustom ? effectiveReadPct : readPct}%
          </span>
          {isCustom && (
            <span className="text-[10.5px] text-slate-400">From URLs</span>
          )}
          <span className="font-medium text-emerald-700 flex items-center gap-1.5">
            Write {isCustom ? 100 - effectiveReadPct : writePct}%
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
          </span>
        </div>

        {isCustom ? (
          <div className="h-2 rounded-full overflow-hidden flex bg-slate-100">
            <div className="h-full bg-sky-500 transition-all" style={{ width: `${effectiveReadPct}%` }} />
            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${100 - effectiveReadPct}%` }} />
          </div>
        ) : (
          <>
            <div className="relative h-2.5 rounded-full overflow-hidden flex bg-slate-100 cursor-ew-resize">
              <div className="h-full bg-sky-500 transition-[width] duration-75" style={{ width: `${readPct}%` }} />
              <div className="h-full bg-emerald-500 transition-[width] duration-75" style={{ width: `${writePct}%` }} />
              <div
                className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-slate-700 shadow-xs"
                style={{ left: `${readPct}%` }}
              />
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={readPct}
                onChange={(e) => onPatch({ readPercent: Number(e.target.value) })}
                className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                aria-label="Read vs Write split"
              />
            </div>

            <div className="grid grid-cols-4 gap-1 p-[3px] rounded-lg bg-[#F3F4F6]">
              {[
                { label: '99/1', val: 99 },
                { label: '80/20', val: 80 },
                { label: '50/50', val: 50 },
                { label: '20/80', val: 20 },
              ].map((p) => (
                <button
                  key={p.val}
                  type="button"
                  onClick={() => onPatch({ readPercent: p.val })}
                  className={`py-1 rounded-md text-[10.5px] font-mono-num font-medium transition cursor-pointer ${
                    readPct === p.val
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Collapsible Developer Options: Granular URL Endpoints */}
      <AdvancedSection
        title="Developer Options"
        badge={isCustom ? `${endpoints.length} URLs` : null}
        open={devOpen}
        onToggle={() => setDevOpen((o) => !o)}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[12px] font-medium text-slate-800">URL Endpoints</div>
            <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
              Customize /read &amp; /write or add routes like /monitoring. Click a dot to change its packet color.
            </p>
          </div>
          <ToggleSwitch checked={isCustom} onChange={toggleCustomUrls} label="Enable URL Endpoints" />
        </div>

        {isCustom && (
          <div className="space-y-2.5 pt-1">
            <div className="divide-y divide-[#ECEEF2] border-y border-[#ECEEF2] -mx-4 px-4">
              {endpoints.map((ep, idx) => {
                const frac = Math.max(0, ep.sharePct) / effectiveDenominator;
                const effPct = Math.round(frac * 100);
                const rps = totalRps * frac;
                const write = isWriteMethod(ep.method);
                const dotColor = resolveEndpointColor(ep, idx);
                return (
                  <div key={ep.id} className="py-2.5 space-y-1.5">
                    {/* Row 1: Dot + Method + Full-width URL path + Delete */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => cycleEndpointColor(ep, idx)}
                        className="w-3.5 h-3.5 rounded-full ring-2 ring-white shadow-xs shrink-0 hover:scale-115 transition cursor-pointer"
                        style={{ backgroundColor: dotColor }}
                        title="Click to change packet color"
                      />
                      <select
                        value={ep.method}
                        onChange={(e) =>
                          commitEndpoints(
                            endpoints.map((x) =>
                              x.id === ep.id ? { ...x, method: e.target.value as HttpMethod } : x
                            )
                          )
                        }
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono-num font-bold cursor-pointer focus:outline-none shrink-0 ${
                          write
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                            : 'bg-sky-50 text-sky-700 border border-sky-200/80'
                        }`}
                      >
                        <option value="GET">GET</option>
                        <option value="POST">POST</option>
                        <option value="PUT">PUT</option>
                        <option value="DELETE">DEL</option>
                      </select>
                      <input
                        type="text"
                        value={ep.path}
                        onChange={(e) =>
                          commitEndpoints(
                            endpoints.map((x) =>
                              x.id === ep.id ? { ...x, path: e.target.value } : x
                            )
                          )
                        }
                        onBlur={(e) =>
                          commitEndpoints(
                            endpoints.map((x) =>
                              x.id === ep.id
                                ? { ...x, path: normalizeEndpointPath(e.target.value) }
                                : x
                            )
                          )
                        }
                        placeholder="/monitoring"
                        className="flex-1 min-w-0 rounded-md bg-[#F4F5F8] hover:bg-[#ECEEF2] focus:bg-white border border-transparent focus:border-blue-500 px-2 py-1 text-[11.5px] font-mono-num font-medium text-slate-900 focus:outline-none transition"
                      />
                      {endpoints.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveEndpoint(ep.id)}
                          className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                          title="Remove endpoint"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Row 2: Read/Write rate + Right-aligned % share */}
                    <div className="flex items-center justify-between gap-2 pl-5">
                      <span className="text-[10.5px] text-slate-400">
                        {write ? 'Write' : 'Read'} ·{' '}
                        <span className="font-mono-num text-slate-500">
                          {formatTrafficRate(rps, displayUnit, false)}
                        </span>
                        {!isExact100 && (
                          <span className="font-mono-num text-amber-600 ml-1">(eff. {effPct}%)</span>
                        )}
                      </span>
                      <div
                        className={`flex items-center rounded-md px-1.5 py-0.5 w-[58px] shrink-0 border transition ${
                          isExact100
                            ? 'bg-[#F4F5F8] border-transparent focus-within:bg-white focus-within:border-blue-500'
                            : 'bg-amber-50/70 border-amber-300 focus-within:border-amber-500'
                        }`}
                      >
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={ep.sharePct}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            if (!Number.isNaN(v)) handleShareChange(ep.id, v);
                          }}
                          className="loadline-no-spin w-full bg-transparent text-right text-[11px] font-mono-num font-semibold text-slate-900 focus:outline-none"
                        />
                        <span className="text-[10px] text-slate-400 ml-0.5">%</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Clean Total 100% strip */}
            <div
              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px] ${
                isExact100
                  ? 'bg-emerald-50/60 text-emerald-700'
                  : 'bg-amber-50 text-amber-800 border border-amber-200/80'
              }`}
            >
              <span className="flex items-center gap-1.5 font-medium">
                {isExact100 && <Check className="w-3 h-3 text-emerald-600 shrink-0" />}
                <span>
                  Total <span className="font-mono-num font-semibold">{rawTotal}%</span>
                </span>
                {!isExact100 && (
                  <span className="text-[10.5px] text-amber-600">
                    ({deltaFrom100 > 0 ? `${deltaFrom100}% left` : `${Math.abs(deltaFrom100)}% over`})
                  </span>
                )}
              </span>
              {!isExact100 && (
                <button
                  type="button"
                  onClick={() => commitEndpoints(rebalanceEndpointsTo100(endpoints))}
                  className="px-2 py-0.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-semibold transition cursor-pointer shrink-0"
                >
                  Fix to 100%
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleAddEndpoint}
              className="w-full py-1.5 rounded-lg border border-dashed border-slate-200 hover:border-slate-300 hover:bg-[#F8F9FB] text-[11.5px] font-medium text-slate-600 transition cursor-pointer flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add URL endpoint
            </button>
          </div>
        )}
      </AdvancedSection>

      {/* Quiet Drop indicator footnote */}
      <div className="px-4 py-3 border-t border-[#ECEEF2] flex items-center gap-1.5 text-[10.5px] text-slate-400">
        <span className="w-3.5 h-3.5 rounded-full bg-red-500 text-white text-[9px] font-bold inline-flex items-center justify-center leading-none shrink-0">
          ×
        </span>
        <span>Red cross packets indicate dropped traffic</span>
      </div>
    </div>
  );
}

/**
 * Clean Server Configuration Panel:
 * - Calm Figma/Linear segmented Machine Size selector (S / M / L / XL / MAX)
 * - Subtle 1-line capacity footnote
 * - Collapsible Developer / Custom Specs section
 */
function ServerConfigView({
  config,
  pattern,
  displayUnit,
  readFraction,
  hasTraffic,
  onPatch,
}: {
  config: ComponentConfig;
  pattern: string;
  displayUnit: DisplayUnit;
  readFraction: number;
  hasTraffic: boolean;
  onPatch: (patch: Partial<ComponentConfig>) => void;
}) {
  const hw = resolveServerHardware(config);
  const [devOpen, setDevOpen] = useState(false);

  const effectiveReadFrac = hasTraffic ? readFraction : 1;
  const estRps = estimateServerCapacityRps(config, pattern, effectiveReadFrac);
  const readCapRps = estimateServerCapacityRps(config, pattern, 1);
  const writeCapRps = estimateServerCapacityRps(config, pattern, 0);
  const showReadWriteSplitNote = !hw.isCustom && Math.abs(readCapRps - writeCapRps) > 1;

  const mixLabel = !hasTraffic
    ? 'handles up to'
    : effectiveReadFrac >= 0.99
      ? 'handles (reads)'
      : effectiveReadFrac <= 0.01
        ? 'handles (writes)'
        : `handles (${Math.round(effectiveReadFrac * 100)}R/${Math.round((1 - effectiveReadFrac) * 100)}W)`;

  const selectPreset = (tier: ServerSizeTier) => {
    const meta = SERVER_SIZE_MAP[tier];
    onPatch({
      machineSize: tier,
      customSpecsEnabled: false,
      customCpu: meta.vCpu,
      customRamGb: meta.ramGb,
      customMaxRps: 0,
    });
  };

  const toggleCustom = () => {
    const next = !hw.isCustom;
    onPatch({
      customSpecsEnabled: next,
      customCpu: hw.vCpu,
      customRamGb: hw.ramGb,
      customMaxRps: next ? Number(config.customMaxRps ?? 0) : 0,
    });
    if (next) setDevOpen(true);
  };

  return (
    <div>
      <div className="px-4 py-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11.5px] font-medium text-slate-600">Machine size</span>
          <span className="text-[11px] font-mono-num text-slate-500">
            {hw.vCpu} vCPU · {hw.ramGb} GB
          </span>
        </div>

        {/* Spacious 3-column selectable Machine Size list (zero cramping!) */}
        <InstanceSizeList
          selectedId={hw.isCustom ? null : hw.sizeTier}
          accentClass="text-blue-600"
          onSelect={(id) => selectPreset(id as ServerSizeTier)}
          options={SERVER_SIZE_TIERS.map((tier) => {
            const tierRps = estimateTierCapacityRps(tier.id, pattern, effectiveReadFrac);
            return {
              id: tier.id,
              short: tier.short,
              label: tier.label,
              specs: tier.specs,
              rate: formatTrafficRate(tierRps, displayUnit, false),
            };
          })}
        />

        {/* Quiet, subtle capacity footnote */}
        <p className="text-[11px] leading-relaxed text-slate-400 pt-0.5">
          <span className="italic">Note:</span> {mixLabel} ~
          <span className="font-mono-num text-slate-600">
            {formatTrafficRate(estRps, displayUnit, false)}
          </span>
          {displayUnit.timeUnit !== 'sec' && (
            <span className="font-mono-num"> ({Math.round(estRps).toLocaleString()}/s)</span>
          )}
          {showReadWriteSplitNote && (
            <span className="block text-[10.5px] mt-0.5">
              Max read <span className="font-mono-num text-slate-500">{formatTrafficRate(readCapRps, displayUnit, false)}</span>
              {' · '}write <span className="font-mono-num text-slate-500">{formatTrafficRate(writeCapRps, displayUnit, false)}</span>
            </span>
          )}
        </p>
      </div>

      {/* Collapsible Developer / Custom Specs */}
      <AdvancedSection
        title="Developer Options"
        badge={hw.isCustom ? 'Custom' : null}
        open={devOpen}
        onToggle={() => setDevOpen((o) => !o)}
      >
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-medium text-slate-700">Custom hardware</span>
          <ToggleSwitch checked={hw.isCustom} onChange={toggleCustom} label="Use custom hardware" />
        </div>

        <div className={`grid grid-cols-2 gap-2 ${hw.isCustom ? '' : 'opacity-40 pointer-events-none'}`}>
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-slate-500">vCPUs</label>
            <div className="flex items-stretch rounded-lg bg-[#F4F5F8] overflow-hidden">
              <button
                type="button"
                onClick={() => onPatch({ customCpu: Math.max(1, hw.vCpu - (hw.vCpu > 8 ? 4 : 1)) })}
                className="px-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <input
                type="number"
                min={1}
                max={256}
                step="any"
                value={hw.vCpu}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (!Number.isNaN(v)) onPatch({ customCpu: Math.max(1, Math.min(256, Math.round(v))) });
                }}
                className="loadline-no-spin w-full bg-transparent text-center text-[12px] font-mono-num font-semibold text-slate-900 py-1.5 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => onPatch({ customCpu: Math.min(256, hw.vCpu + (hw.vCpu >= 8 ? 4 : 1)) })}
                className="px-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-slate-500">RAM (GB)</label>
            <div className="flex items-stretch rounded-lg bg-[#F4F5F8] overflow-hidden">
              <button
                type="button"
                onClick={() => onPatch({ customRamGb: Math.max(1, hw.ramGb - (hw.ramGb > 16 ? 8 : 2)) })}
                className="px-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <input
                type="number"
                min={1}
                max={2048}
                step="any"
                value={hw.ramGb}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (!Number.isNaN(v)) onPatch({ customRamGb: Math.max(1, Math.min(2048, Math.round(v))) });
                }}
                className="loadline-no-spin w-full bg-transparent text-center text-[12px] font-mono-num font-semibold text-slate-900 py-1.5 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => onPatch({ customRamGb: Math.min(2048, hw.ramGb + (hw.ramGb >= 16 ? 8 : 2)) })}
                className="px-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        <div className={`space-y-1 ${hw.isCustom ? '' : 'opacity-40 pointer-events-none'}`}>
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-medium text-slate-500">Max capacity override (/sec)</label>
            <span className="text-[10.5px] font-mono-num text-slate-400">
              {hw.customMaxRps > 0 ? `≈ ${Math.round(hw.customMaxRps * 60).toLocaleString()}/min` : 'Auto'}
            </span>
          </div>
          <input
            type="number"
            min={0}
            max={10_000_000}
            step="any"
            value={hw.customMaxRps}
            placeholder="0 = Auto from CPU & RAM"
            onChange={(e) => {
              const v = Number(e.target.value);
              if (!Number.isNaN(v)) onPatch({ customMaxRps: Math.max(0, v) });
            }}
            className={`${SOFT_INPUT} font-mono-num`}
          />
          <p className="text-[10.5px] text-slate-400">
            Leave at 0 to compute from vCPU &amp; RAM, or enter your benchmarked req/sec.
          </p>
        </div>
      </AdvancedSection>
    </div>
  );
}

/**
 * Clean Load Balancer Configuration Panel:
 * - Network Bandwidth segmented selector + Data per Request slider + quiet capacity footnote
 * - Routing Algorithm picker
 * - Clean flat Live Distribution rows (never squished!)
 * - Collapsible Developer Options (Failover + Custom Specs)
 */
function LoadBalancerConfigView({
  nodeId,
  config,
  displayUnit,
  onPatch,
}: {
  nodeId: string;
  config: ComponentConfig;
  displayUnit: DisplayUnit;
  onPatch: (patch: Partial<ComponentConfig>) => void;
}) {
  const edges = useAppStore((s) => s.edges);
  const nodes = useAppStore((s) => s.nodes);
  const edgeFlows = useAppStore((s) => s.simulation.edgeFlows);
  const lbMetrics = useAppStore((s) => s.simulation.nodeMetrics[nodeId]);
  const updateEdge = useAppStore((s) => s.updateEdge);

  const algo = normalizeLbAlgorithm(config.algorithm);
  const algoMeta = getLbAlgorithmMeta(algo);
  const specs = resolveLoadBalancerSpecs(config);
  const failoverOn = config.healthChecks === true;
  const hasDevActive = failoverOn || specs.isCustom;
  const [devOpen, setDevOpen] = useState(false);

  const capacityRps = estimateLoadBalancerCapacityRps(config);
  const outTrafficEdges = edges.filter(
    (e) => e.source === nodeId && (e.kind ?? 'traffic') === 'traffic' && e.target
  );
  const totalOutRps = outTrafficEdges.reduce(
    (sum, e) => sum + (edgeFlows[e.id]?.totalRps ?? 0),
    0
  );
  const lbIncomingRps = lbMetrics?.incomingRps ?? totalOutRps;
  const usedGbps = computeUsedBandwidthGbps(lbIncomingRps, specs.payloadKb);
  const totalBasisRps = Math.max(lbIncomingRps, totalOutRps);
  const unroutedRps = Math.max(0, lbIncomingRps - totalOutRps);
  const unroutedPct = totalBasisRps > 0.01 ? Math.round((unroutedRps / totalBasisRps) * 100) : 0;

  const selectBandwidthPreset = (gbps: number) => {
    onPatch({
      bandwidthGbps: gbps,
      customSpecsEnabled: false,
      customBandwidthGbps: gbps,
      customMaxRps: 0,
    });
  };

  const toggleCustomSpecs = () => {
    const next = !specs.isCustom;
    onPatch({
      customSpecsEnabled: next,
      customBandwidthGbps: specs.bandwidthGbps,
      customPayloadKb: specs.payloadKb,
      customMaxRps: next ? Number(config.customMaxRps ?? 0) : 0,
    });
    if (next) setDevOpen(true);
  };

  return (
    <div>
      {/* Network Bandwidth + Payload */}
      <div className="px-4 py-3.5 space-y-3.5">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-medium text-slate-600">Network bandwidth</span>
            <span className="text-[11px] font-mono-num text-slate-500">{specs.bandwidthGbps} Gbps</span>
          </div>
          <div className="grid grid-cols-3 gap-0.5 p-[3px] rounded-lg bg-[#F3F4F6]">
            {LB_BANDWIDTH_PRESETS.map((gbps) => {
              const active = !specs.isCustom && specs.bandwidthGbps === gbps;
              return (
                <button
                  key={gbps}
                  type="button"
                  onClick={() => selectBandwidthPreset(gbps)}
                  className={`py-1.5 rounded-md text-[11.5px] font-mono-num font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-white text-slate-950 shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-black/[0.04]'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {gbps} Gbps
                </button>
              );
            })}
          </div>
        </div>

        {/* Data per Request */}
        <div className={`space-y-1.5 ${specs.isCustom && specs.customMaxRps > 0 ? 'opacity-40' : ''}`}>
          <div className="flex items-center justify-between">
            <label className="text-[11.5px] font-medium text-slate-600">Data per request</label>
            <span className="text-[11px] font-mono-num font-medium text-slate-700">{specs.payloadKb} KB</span>
          </div>
          <input
            type="range"
            min={1}
            max={100}
            step={1}
            value={Math.min(100, Math.max(1, Math.round(specs.payloadKb)))}
            onChange={(e) => {
              const kb = Number(e.target.value);
              onPatch(specs.isCustom ? { customPayloadKb: kb } : { payloadKb: kb });
            }}
            className="w-full accent-slate-800 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
          />
          <div className="flex justify-between text-[10px] font-mono-num text-slate-400">
            <span>1 KB</span>
            <span>14 KB</span>
            <span>50 KB</span>
            <span>100 KB</span>
          </div>
        </div>

        {/* Subtle capacity footnote */}
        <p className="text-[11px] leading-relaxed text-slate-400">
          <span className="italic">Note:</span>{' '}
          {specs.isCustom && specs.customMaxRps > 0 ? 'custom cap' : 'handles up to'} ~
          <span className="font-mono-num text-slate-600">
            {Math.round(capacityRps).toLocaleString()} req/s
          </span>
          <span className="font-mono-num"> ({formatTrafficRate(capacityRps, displayUnit, false)})</span>
          {lbIncomingRps > 0.01 && !(specs.isCustom && specs.customMaxRps > 0) && (
            <span className="block text-[10.5px] mt-0.5">
              Using{' '}
              <span
                className={`font-mono-num ${
                  usedGbps > specs.bandwidthGbps ? 'text-rose-600 font-medium' : 'text-slate-500'
                }`}
              >
                {usedGbps < 0.1 ? usedGbps.toFixed(2) : usedGbps.toFixed(1)} / {specs.bandwidthGbps} Gbps
              </span>
            </span>
          )}
        </p>
      </div>

      {/* Routing Algorithm */}
      <div className="px-4 py-3.5 border-t border-[#ECEEF2] space-y-2">
        <label className="block text-[11.5px] font-medium text-slate-600">Routing algorithm</label>
        <select
          value={algo}
          onChange={(e) => onPatch({ algorithm: e.target.value })}
          className={`${SOFT_INPUT} cursor-pointer`}
        >
          {LB_ALGORITHM_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <p className="text-[11px] text-slate-400 leading-snug">{algoMeta.description}</p>
      </div>

      {/* Live Distribution (Clean flat rows, NEVER squished!) */}
      {outTrafficEdges.length > 0 && (
        <div className="px-4 py-3.5 border-t border-[#ECEEF2] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold text-slate-800">Distribution</span>
            <span className="text-[10.5px] font-mono-num text-slate-400">
              {outTrafficEdges.length} {outTrafficEdges.length === 1 ? 'target' : 'targets'}
            </span>
          </div>

          <div className="space-y-3">
            {outTrafficEdges.map((edge) => {
              const targetNode = nodes.find((n) => n.id === edge.target);
              const flow = edgeFlows[edge.id];
              const rps = flow?.totalRps ?? 0;
              const pct = totalBasisRps > 0.01 ? Math.round((rps / totalBasisRps) * 100) : 0;
              const isTargetDown = Boolean(targetNode?.isDown);
              const weight = Math.round(Number(edge.trafficWeight ?? 1));
              const routeBadge = edge.routePath?.trim()
                ? edge.routePath.trim()
                : edge.trafficFilter === 'read'
                  ? 'R'
                  : edge.trafficFilter === 'write'
                    ? 'W'
                    : null;

              return (
                <div key={edge.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="font-medium text-slate-800 truncate min-w-0 flex-1 flex items-center gap-1.5">
                      <span className="truncate">{targetNode?.label ?? 'Target'}</span>
                      {routeBadge && (
                        <span
                          className={`px-1.5 py-px rounded text-[9.5px] font-mono-num font-semibold shrink-0 ${
                            routeBadge === 'R'
                              ? 'bg-sky-50 text-sky-700'
                              : routeBadge === 'W'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-violet-50 text-violet-700'
                          }`}
                        >
                          {routeBadge}
                        </span>
                      )}
                    </span>
                    <span className="font-mono-num text-[11px] shrink-0">
                      {isTargetDown && failoverOn ? (
                        <span className="text-slate-400">Bypassed</span>
                      ) : isTargetDown ? (
                        <span className="text-rose-600 font-medium">{pct}% · Dropping</span>
                      ) : (
                        <span className="text-slate-700 font-medium">
                          {pct}%{' '}
                          <span className="text-slate-400 font-normal">
                            ({formatTrafficRate(rps, displayUnit, false)})
                          </span>
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="h-[3px] w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${
                        isTargetDown
                          ? 'bg-rose-500'
                          : edge.trafficFilter === 'read'
                            ? 'bg-sky-500'
                            : edge.trafficFilter === 'write'
                              ? 'bg-emerald-500'
                              : 'bg-teal-500'
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>

                  {algo === 'weighted_round_robin' && (
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[10.5px] text-slate-400">Weight</span>
                      <div className="inline-flex items-center gap-0.5 p-[2px] rounded-md bg-[#F3F4F6]">
                        {[1, 2, 3, 4].map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => updateEdge(edge.id, { trafficWeight: w })}
                            className={`px-2 py-0.5 rounded text-[10px] font-mono-num font-semibold transition cursor-pointer ${
                              weight === w
                                ? 'bg-white text-slate-900 shadow-2xs'
                                : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            {w}×
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {(unroutedRps > 0.01 || (lbMetrics?.unroutedRoutes?.length ?? 0) > 0) && (
              <div className="rounded-lg bg-rose-50/80 border border-rose-200/70 px-2.5 py-2 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-rose-700 truncate">
                    Unrouted / Dropped
                  </span>
                  <span className="font-mono-num text-[10.5px] font-semibold text-rose-600 shrink-0">
                    {unroutedPct}% ({formatTrafficRate(unroutedRps, displayUnit, false)})
                  </span>
                </div>
                {lbMetrics?.unroutedRoutes?.map((r) => (
                  <div
                    key={`${r.method}-${r.path}`}
                    className="flex items-center justify-between text-[10.5px] font-mono-num text-rose-800"
                  >
                    <span className="truncate">
                      {r.method} {r.path}
                    </span>
                    <span className="font-medium shrink-0">
                      {formatTrafficRate(r.rps, displayUnit, false)}
                    </span>
                  </div>
                ))}
                <div className="h-[3px] w-full rounded-full bg-rose-200/70 overflow-hidden">
                  <div
                    className="h-full bg-rose-500 transition-all duration-200"
                    style={{ width: `${Math.min(100, unroutedPct)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Collapsible Developer Options */}
      <AdvancedSection
        title="Developer Options"
        badge={hasDevActive ? 'ON' : null}
        open={devOpen}
        onToggle={() => setDevOpen((o) => !o)}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[12px] font-medium text-slate-700">Automatic Failover</div>
            <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
              Reroutes traffic away from paused servers. Off by default so outages visibly drop load.
            </p>
          </div>
          <ToggleSwitch
            checked={failoverOn}
            onChange={() => onPatch({ healthChecks: !failoverOn })}
            label="Automatic Failover"
          />
        </div>

        <div className="pt-3 border-t border-[#ECEEF2] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-slate-700">Custom specs</span>
            <ToggleSwitch checked={specs.isCustom} onChange={toggleCustomSpecs} label="Custom specs" />
          </div>

          <div className={`grid grid-cols-2 gap-2 ${specs.isCustom ? '' : 'opacity-40 pointer-events-none'}`}>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-slate-500">Bandwidth (Gbps)</label>
              <input
                type="number"
                min={0.1}
                max={1000}
                step="any"
                value={specs.bandwidthGbps}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (!Number.isNaN(v)) onPatch({ customBandwidthGbps: Math.max(0.1, Math.min(1000, v)) });
                }}
                className={`${SOFT_INPUT} font-mono-num`}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-slate-500">Payload (KB)</label>
              <input
                type="number"
                min={0.1}
                max={10000}
                step="any"
                value={specs.payloadKb}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (!Number.isNaN(v)) onPatch({ customPayloadKb: Math.max(0.1, Math.min(10000, v)) });
                }}
                className={`${SOFT_INPUT} font-mono-num`}
              />
            </div>
          </div>

          <div className={`space-y-1 ${specs.isCustom ? '' : 'opacity-40 pointer-events-none'}`}>
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-medium text-slate-500">Max capacity override (/sec)</label>
              <span className="text-[10.5px] font-mono-num text-slate-400">
                {specs.customMaxRps > 0 ? `≈ ${Math.round(specs.customMaxRps * 60).toLocaleString()}/min` : 'Auto'}
              </span>
            </div>
            <input
              type="number"
              min={0}
              max={10_000_000}
              step="any"
              value={specs.customMaxRps}
              placeholder="0 = Auto"
              onChange={(e) => {
                const v = Number(e.target.value);
                if (!Number.isNaN(v)) onPatch({ customMaxRps: Math.max(0, v) });
              }}
              className={`${SOFT_INPUT} font-mono-num`}
            />
          </div>
        </div>
      </AdvancedSection>
    </div>
  );
}

/**
 * Clean API Gateway Configuration Panel:
 * - Calm segmented Tier selector + quiet throughput footnote
 * - ZERO-DUPLICATION URL Routing list:
 *   Row 1: Full-width target name (never squished!) + live % & rate
 *   Row 2: Single clean set of route toggle chips with each URL's real packet color dot + optional custom pattern button
 *   Row 3: Ultra-thin 3px share bar
 * - Collapsible Developer Options (Rate Limiting 429, Auth/JWT, Custom RPS)
 */
function ApiGatewayConfigView({
  nodeId,
  config,
  displayUnit,
  onPatch,
}: {
  nodeId: string;
  config: ComponentConfig;
  displayUnit: DisplayUnit;
  onPatch: (patch: Partial<ComponentConfig>) => void;
}) {
  const edges = useAppStore((s) => s.edges);
  const nodes = useAppStore((s) => s.nodes);
  const edgeFlows = useAppStore((s) => s.simulation.edgeFlows);
  const gwMetrics = useAppStore((s) => s.simulation.nodeMetrics[nodeId]);
  const updateEdge = useAppStore((s) => s.updateEdge);

  const specs = resolveApiGatewaySpecs(config);
  const hasDevActive = specs.rateLimitEnabled || specs.authEnabled || specs.isCustom;
  const [devOpen, setDevOpen] = useState(false);
  const [customPatternEdgeId, setCustomPatternEdgeId] = useState<string | null>(null);

  const capacityRps = estimateApiGatewayCapacityRps(config);
  const incomingRoutes = gwMetrics?.routes ?? [];
  const unroutedRoutes = gwMetrics?.unroutedRoutes ?? [];
  const shedRps = gwMetrics?.shedRps ?? 0;
  const outTrafficEdges = edges.filter(
    (e) => e.source === nodeId && (e.kind ?? 'traffic') === 'traffic' && e.target
  );
  const totalOutRps = outTrafficEdges.reduce(
    (sum, e) => sum + (edgeFlows[e.id]?.totalRps ?? 0),
    0
  );
  const gwIncomingRps = gwMetrics?.incomingRps ?? totalOutRps;
  const totalBasisRps = Math.max(gwIncomingRps, totalOutRps);
  const shedPct = totalBasisRps > 0.01 ? Math.round((shedRps / totalBasisRps) * 100) : 0;

  // Live system routes with their exact packet colors
  const systemRoutes = getSystemAvailableRoutes(nodes);
  const routeEntries: { path: string; isWrite: boolean; color: string }[] = [];
  const seenPaths = new Set<string>();
  systemRoutes.forEach((ep, idx) => {
    const key = ep.path.toLowerCase();
    if (seenPaths.has(key)) return;
    seenPaths.add(key);
    routeEntries.push({
      path: ep.path,
      isWrite: isWriteMethod(ep.method),
      color: resolveEndpointColor(ep, idx),
    });
  });
  incomingRoutes.forEach((r) => {
    const key = r.path.toLowerCase();
    if (seenPaths.has(key)) return;
    seenPaths.add(key);
    routeEntries.push({
      path: r.path,
      isWrite: isWriteMethod(r.method),
      color: r.color ?? (isWriteMethod(r.method) ? '#10b981' : '#0284c7'),
    });
  });

  const selectTier = (tier: ApiGatewayTier) => {
    onPatch({
      gatewayTier: tier,
      customSpecsEnabled: false,
      customMaxRps: 0,
    });
  };

  return (
    <div>
      {/* Gateway Tier Selector */}
      <div className="px-4 py-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11.5px] font-medium text-slate-600">Gateway tier</span>
          <span className="text-[11px] font-mono-num text-slate-500">{specs.tierMeta.label}</span>
        </div>

        <div className="grid grid-cols-3 gap-0.5 p-[3px] rounded-lg bg-[#F3F4F6]">
          {API_GATEWAY_TIERS.map((tier) => {
            const active = !specs.isCustom && specs.tier === tier.id;
            const rateShort = formatTrafficRate(tier.capacityRps, displayUnit, false)
              .replace('/min', '/m')
              .replace('/sec', '/s');
            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => selectTier(tier.id)}
                className={`py-1.5 px-1 rounded-md transition cursor-pointer flex flex-col items-center gap-0.5 ${
                  active
                    ? 'bg-white text-slate-950 shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-black/[0.04]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title={`${tier.label} (${tier.specs})`}
              >
                <span className="text-[11px] font-mono-num font-semibold leading-none">{tier.short}</span>
                <span
                  className={`text-[9px] font-mono-num leading-none ${
                    active ? 'text-violet-600 font-medium' : 'text-slate-400'
                  }`}
                >
                  {rateShort}
                </span>
              </button>
            );
          })}
        </div>

        {/* Quiet capacity footnote */}
        <p className="text-[11px] leading-relaxed text-slate-400">
          <span className="italic">Note:</span> handles up to ~
          <span className="font-mono-num text-slate-600">
            {formatTrafficRate(capacityRps, displayUnit, false)}
          </span>
          {displayUnit.timeUnit !== 'sec' && (
            <span className="font-mono-num"> ({Math.round(capacityRps).toLocaleString()}/s)</span>
          )}
        </p>
      </div>

      {/* URL Routing Rules (Clean, flat, zero duplication, NEVER squished!) */}
      <div className="px-4 py-3.5 border-t border-[#ECEEF2] space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11.5px] font-semibold text-slate-800">URL Routing</span>
          <span className="text-[10.5px] font-mono-num text-slate-400">
            {outTrafficEdges.length} {outTrafficEdges.length === 1 ? 'target' : 'targets'}
          </span>
        </div>

        {outTrafficEdges.length === 0 ? (
          <p className="text-[11.5px] text-slate-400 leading-relaxed">
            Connect Traffic arrows from this API Gateway to downstream services to assign URL routes.
          </p>
        ) : (
          <div className="divide-y divide-[#ECEEF2] -mx-4 px-4">
            {outTrafficEdges.map((edge) => {
              const targetNode = nodes.find((n) => n.id === edge.target);
              const flow = edgeFlows[edge.id];
              const rps = flow?.totalRps ?? 0;
              const pct = totalBasisRps > 0.01 ? Math.round((rps / totalBasisRps) * 100) : 0;
              const currentPath = (edge.routePath ?? '').trim();
              const curParts = currentPath
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
              const isCatchAll =
                currentPath === '*' ||
                currentPath === '/*' ||
                (!currentPath && (edge.trafficFilter ?? 'all') === 'all');

              // Determine active status for every route chip cleanly
              const isChipActive = (path: string, isWrite: boolean) => {
                if (isCatchAll) return false;
                if (curParts.length > 0) {
                  return curParts.some((p) => p.toLowerCase() === path.toLowerCase());
                }
                if (edge.trafficFilter === 'read') return !isWrite;
                if (edge.trafficFilter === 'write') return isWrite;
                return false;
              };

              // Detect custom wildcard patterns (like /api/*) not in system route chips
              const customWildcards = curParts.filter(
                (p) => p !== '*' && p !== '/*' && !seenPaths.has(p.toLowerCase())
              );
              const showCustomInput =
                customPatternEdgeId === edge.id || customWildcards.length > 0;

              const isWriteOnly = flow && flow.writeRps > 0.01 && flow.readRps <= 0.01;
              const isReadOnly = flow && flow.readRps > 0.01 && flow.writeRps <= 0.01;

              const toggleRouteChip = (path: string) => {
                // Start from currently explicitly selected routes
                const existing = isCatchAll
                  ? []
                  : curParts.length > 0
                    ? curParts
                    : routeEntries
                        .filter((r) => isChipActive(r.path, r.isWrite))
                        .map((r) => r.path);

                const exists = existing.some((p) => p.toLowerCase() === path.toLowerCase());
                const next = exists
                  ? existing.filter((p) => p.toLowerCase() !== path.toLowerCase())
                  : [...existing.filter((p) => p !== '*' && p !== '/*'), path];

                // Keep explicit URL lists explicit (never silently turn them into catch-all All,
                // so newly added URLs like /notifications are strictly flagged as 404 unrouted!).
                if (next.length === 0) {
                  updateEdge(edge.id, { routePath: '', trafficFilter: 'all' });
                } else {
                  updateEdge(edge.id, { routePath: next.join(', '), trafficFilter: 'all' });
                }
              };

              return (
                <div key={edge.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                  {/* Row 1: Full-width Target Name + Live Metric (NEVER squished!) */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-medium text-slate-800 truncate min-w-0 flex-1">
                      {targetNode?.label ?? 'Service'}
                    </span>
                    <span className="font-mono-num text-[11px] text-slate-700 font-medium shrink-0">
                      {pct}%{' '}
                      <span className="text-slate-400 font-normal">
                        ({formatTrafficRate(rps, displayUnit, false)})
                      </span>
                    </span>
                  </div>

                  {/* Row 2: Single-source-of-truth interactive route chips (zero duplication!) */}
                  <div className="flex items-center gap-1 flex-wrap">
                    <button
                      type="button"
                      onClick={() => updateEdge(edge.id, { routePath: '', trafficFilter: 'all' })}
                      className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium border transition cursor-pointer ${
                        isCatchAll
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-[#F4F5F8] text-slate-500 border-transparent hover:text-slate-800 hover:bg-[#ECEEF2]'
                      }`}
                    >
                      All
                    </button>

                    {routeEntries.map((r) => {
                      const active = isChipActive(r.path, r.isWrite);
                      return (
                        <button
                          key={r.path}
                          type="button"
                          onClick={() => toggleRouteChip(r.path)}
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10.5px] font-mono-num font-medium border transition cursor-pointer ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-[#F4F5F8] text-slate-600 border-transparent hover:bg-[#ECEEF2] hover:text-slate-900'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: r.color }}
                          />
                          <span>{r.path}</span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() =>
                        setCustomPatternEdgeId((cur) => (cur === edge.id ? null : edge.id))
                      }
                      className={`p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-[#F4F5F8] transition cursor-pointer ${
                        showCustomInput ? 'text-blue-600 bg-blue-50' : ''
                      }`}
                      title="Type custom wildcard pattern (e.g. /api/*)"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Expandable custom wildcard pattern input (ONLY shown when editing or custom pattern set) */}
                  {showCustomInput && (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={edge.routePath ?? ''}
                        onChange={(e) =>
                          updateEdge(edge.id, {
                            routePath: e.target.value,
                            trafficFilter: 'all',
                          })
                        }
                        placeholder="Custom pattern, e.g. /api/*"
                        className="flex-1 min-w-0 rounded-md bg-[#F4F5F8] focus:bg-white border border-transparent focus:border-blue-500 px-2 py-1 text-[11px] font-mono-num text-slate-800 placeholder:font-sans placeholder:text-slate-400 focus:outline-none transition"
                      />
                      {currentPath && (
                        <button
                          type="button"
                          onClick={() => {
                            updateEdge(edge.id, { routePath: '', trafficFilter: 'all' });
                            setCustomPatternEdgeId(null);
                          }}
                          className="p-1 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                          title="Reset to All"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}

                  {/* Row 3: Slim 3px live traffic bar */}
                  <div className="h-[3px] w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${
                        isWriteOnly
                          ? 'bg-emerald-500'
                          : isReadOnly
                            ? 'bg-sky-500'
                            : 'bg-violet-500'
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Active 429 Rate Limited strip */}
        {shedRps > 0.01 && (
          <div className="rounded-lg bg-amber-50/80 border border-amber-200/70 px-2.5 py-2 space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-amber-800">429 Rate Limited</span>
              <span className="font-mono-num font-medium text-amber-700">
                {shedPct}% ({formatTrafficRate(shedRps, displayUnit, false)})
              </span>
            </div>
            <div className="h-[3px] w-full rounded-full bg-amber-200/60 overflow-hidden">
              <div className="h-full bg-amber-500" style={{ width: `${Math.min(100, shedPct)}%` }} />
            </div>
          </div>
        )}

        {/* Active 404 Unrouted strip */}
        {unroutedRoutes.length > 0 && (
          <div className="rounded-lg bg-rose-50/80 border border-rose-200/70 px-2.5 py-2 space-y-1">
            <div className="text-[11px] font-medium text-rose-700">404 Unrouted (Dropping)</div>
            {unroutedRoutes.map((r) => (
              <div
                key={`${r.method}-${r.path}`}
                className="flex items-center justify-between text-[10.5px] font-mono-num text-rose-800"
              >
                <span className="truncate">
                  {r.method} {r.path}
                </span>
                <span className="font-medium shrink-0">
                  {formatTrafficRate(r.rps, displayUnit, false)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Collapsible Developer Options */}
      <AdvancedSection
        title="Developer Options"
        badge={hasDevActive ? 'ON' : null}
        open={devOpen}
        onToggle={() => setDevOpen((o) => !o)}
      >
        {/* Rate Limiting (429) */}
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[12px] font-medium text-slate-700">Rate Limiting (429)</div>
              <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                Caps excess traffic with HTTP 429 to protect downstream services.
              </p>
            </div>
            <ToggleSwitch
              checked={specs.rateLimitEnabled}
              onChange={() => {
                const nextOn = !specs.rateLimitEnabled;
                const smartDefault =
                  gwIncomingRps > 1
                    ? Math.max(1, Math.round(gwIncomingRps * 0.7))
                    : Math.round(capacityRps * 0.5);
                onPatch({
                  rateLimitEnabled: nextOn,
                  rateLimitRps:
                    nextOn &&
                    (specs.rateLimitRps <= 0 ||
                      (gwIncomingRps > 1 && specs.rateLimitRps >= gwIncomingRps))
                      ? smartDefault
                      : specs.rateLimitRps,
                });
              }}
              label="Rate Limiting"
            />
          </div>

          {specs.rateLimitEnabled && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium text-slate-500">Max allowed (/sec)</label>
                <span className="text-[10.5px] font-mono-num text-slate-500">
                  ≈ {formatTrafficRate(specs.rateLimitRps, displayUnit, false)}
                </span>
              </div>
              <input
                type="number"
                min={1}
                max={10_000_000}
                step="any"
                value={specs.rateLimitRps}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (!Number.isNaN(v)) onPatch({ rateLimitRps: Math.max(0, v) });
                }}
                className={`${SOFT_INPUT} font-mono-num`}
              />
              {gwIncomingRps > 1 && (
                <div className="grid grid-cols-3 gap-0.5 p-[3px] rounded-lg bg-[#F3F4F6]">
                  {[
                    { label: '50% cap', mult: 0.5 },
                    { label: '70% cap', mult: 0.7 },
                    { label: '90% cap', mult: 0.9 },
                  ].map((p) => {
                    const targetVal = Math.max(1, Math.round(gwIncomingRps * p.mult));
                    const active = Math.abs(specs.rateLimitRps - targetVal) <= 2;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => onPatch({ rateLimitRps: targetVal })}
                        className={`py-1 rounded-md text-[10.5px] font-medium transition cursor-pointer ${
                          active
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Auth / JWT */}
        <div className="pt-3 border-t border-[#ECEEF2] flex items-start justify-between gap-3">
          <div>
            <div className="text-[12px] font-medium text-slate-700">Auth / JWT Validation</div>
            <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
              Verifies tokens at edge (+3ms latency, -15% throughput).
            </p>
          </div>
          <ToggleSwitch
            checked={specs.authEnabled}
            onChange={() => onPatch({ authEnabled: !specs.authEnabled })}
            label="Auth / JWT Validation"
          />
        </div>

        {/* Custom Max Capacity */}
        <div className="pt-3 border-t border-[#ECEEF2] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-slate-700">Custom throughput</span>
            <ToggleSwitch
              checked={specs.isCustom}
              onChange={() =>
                onPatch({
                  customSpecsEnabled: !specs.isCustom,
                  customMaxRps: !specs.isCustom ? Number(config.customMaxRps ?? 0) : 0,
                })
              }
              label="Custom throughput"
            />
          </div>
          <div className={`space-y-1 ${specs.isCustom ? '' : 'opacity-40 pointer-events-none'}`}>
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-medium text-slate-500">Max capacity (/sec)</label>
              <span className="text-[10.5px] font-mono-num text-slate-400">
                {specs.customMaxRps > 0 ? `≈ ${Math.round(specs.customMaxRps * 60).toLocaleString()}/min` : 'Auto'}
              </span>
            </div>
            <input
              type="number"
              min={0}
              max={10_000_000}
              step="any"
              value={specs.customMaxRps}
              placeholder="0 = Auto from tier"
              onChange={(e) => {
                const v = Number(e.target.value);
                if (!Number.isNaN(v)) onPatch({ customMaxRps: Math.max(0, v) });
              }}
              className={`${SOFT_INPUT} font-mono-num`}
            />
          </div>
        </div>
      </AdvancedSection>
    </div>
  );
}

/**
 * Clean Redis Cache Configuration Panel:
 * - Caching Strategy selector (Cache-Aside / Read-Through / Write-Through) with topology hint
 * - Cache Hit Rate slider + quick presets (50% / 80% / 90% / 95%)
 * - Instance Size segmented track (S / M / L / XL / MAX) + quiet capacity & RAM footnote
 * - Collapsible Developer Options (CLOSED & OFF by default): Memory Eviction Check + Custom Max Ops/s
 */
function CacheConfigView({
  config,
  displayUnit,
  readFraction,
  hasTraffic,
  onPatch,
}: {
  config: ComponentConfig;
  displayUnit: DisplayUnit;
  readFraction: number;
  hasTraffic: boolean;
  onPatch: (patch: Partial<ComponentConfig>) => void;
}) {
  const specs = resolveCacheSpecs(config);
  const hasDevActive = specs.memoryTrackingEnabled || specs.isCustom;
  const [devOpen, setDevOpen] = useState(false);

  const effectiveReadFrac = hasTraffic ? readFraction : 1;
  const estRps = estimateCacheCapacityRps(config, effectiveReadFrac);
  const effHitPct = Math.round(specs.effectiveHitRate * 100);
  const missPct = 100 - effHitPct;

  const selectStrategy = (strategy: CacheStrategyId) => {
    onPatch({ cacheStrategy: strategy });
  };

  const selectSize = (tier: CacheSizeTier) => {
    onPatch({
      machineSize: tier,
      customSpecsEnabled: false,
      customMaxRps: 0,
    });
  };

  return (
    <div>
      {/* 1. Caching Strategy (All 4 Patterns in a spacious 2x2 grid!) */}
      <div className="px-4 py-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11.5px] font-medium text-slate-600">Caching strategy</span>
          <span className="text-[10px] font-mono-num text-slate-400">
            {specs.strategyMeta.wiringHint}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {CACHE_STRATEGIES.map((st) => {
            const active = specs.strategy === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => selectStrategy(st.id)}
                className={`px-2.5 py-2 rounded-lg text-left transition cursor-pointer border ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-[#F4F5F8] text-slate-700 border-transparent hover:bg-[#ECEEF2]'
                }`}
              >
                <div className="text-[11.5px] font-semibold truncate">{st.label}</div>
                <div
                  className={`text-[10px] truncate mt-0.5 ${
                    active ? 'text-rose-300' : 'text-slate-400'
                  }`}
                >
                  {st.tag}
                </div>
              </button>
            );
          })}
        </div>

        <p className="text-[11px] text-slate-400 leading-snug">
          {specs.strategyMeta.description}
        </p>
      </div>

      {/* 2. Cache Hit Rate */}
      <div className="px-4 py-3.5 border-t border-[#ECEEF2] space-y-2.5">
        <div className="flex items-center justify-between text-[11.5px]">
          <span className="font-medium text-slate-600">Cache hit rate</span>
          <span className="font-mono-num text-[11px]">
            <span className="font-semibold text-rose-600">{effHitPct}% hit</span>
            <span className="text-slate-300 mx-1">·</span>
            <span className="text-slate-400">{missPct}% miss</span>
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={99}
          step={1}
          value={specs.hitRatePct}
          onChange={(e) => onPatch({ hitRatePct: Number(e.target.value) })}
          className="w-full accent-rose-600 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
          aria-label="Cache hit rate percentage"
        />

        <div className="grid grid-cols-4 gap-0.5 p-[3px] rounded-lg bg-[#F3F4F6]">
          {[50, 80, 90, 95].map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => onPatch({ hitRatePct: pct })}
              className={`py-1 rounded-md text-[10.5px] font-mono-num font-medium transition cursor-pointer ${
                specs.hitRatePct === pct
                  ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {pct}%
            </button>
          ))}
        </div>
      </div>

      {/* 3. Instance Size Selector + Quiet Capacity Footnote */}
      <div className="px-4 py-3.5 border-t border-[#ECEEF2] space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11.5px] font-medium text-slate-600">Instance size</span>
          <span className="text-[11px] font-mono-num text-slate-500">{specs.sizeMeta.specs}</span>
        </div>

        <InstanceSizeList
          selectedId={specs.isCustom ? null : specs.sizeTier}
          accentClass="text-rose-600"
          onSelect={(id) => selectSize(id as CacheSizeTier)}
          options={CACHE_SIZE_TIERS.map((tier) => {
            const tierRps = estimateCacheTierCapacityRps(tier.id, config, effectiveReadFrac);
            return {
              id: tier.id,
              short: tier.short,
              label: tier.label,
              specs: tier.specs,
              rate: formatTrafficRate(tierRps, displayUnit, false),
            };
          })}
        />

        <p className="text-[11px] leading-relaxed text-slate-400 pt-0.5">
          <span className="italic">Note:</span> handles up to ~
          <span className="font-mono-num text-slate-600">
            {formatTrafficRate(estRps, displayUnit, false)}
          </span>
          {displayUnit.timeUnit !== 'sec' && (
            <span className="font-mono-num"> ({Math.round(estRps).toLocaleString()} ops/s)</span>
          )}
          <span className="block text-[10.5px] mt-0.5">
            Usable RAM ~<span className="font-mono-num text-slate-500">{specs.usableRamGb} GB</span>{' '}
            (75% of {specs.sizeMeta.ramGb} GB)
          </span>
        </p>
      </div>

      {/* 4. Collapsible Developer Options (CLOSED & OFF by default!) */}
      <AdvancedSection
        title="Developer Options"
        badge={hasDevActive ? 'ON' : null}
        open={devOpen}
        onToggle={() => setDevOpen((o) => !o)}
      >
        {/* Working Set Memory & LRU Eviction Check */}
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[12px] font-medium text-slate-700">Memory &amp; eviction check</div>
              <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                Degrades hit rate under LRU evictions when hot keys exceed usable RAM.
              </p>
            </div>
            <ToggleSwitch
              checked={specs.memoryTrackingEnabled}
              onChange={() =>
                onPatch({ memoryTrackingEnabled: !specs.memoryTrackingEnabled })
              }
              label="Memory & eviction check"
            />
          </div>

          {specs.memoryTrackingEnabled && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-slate-500">
                    Hot keys (Millions)
                  </label>
                  <input
                    type="number"
                    min={0.1}
                    max={10000}
                    step="any"
                    value={specs.hotKeysMillions}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (!Number.isNaN(v)) onPatch({ hotKeysMillions: Math.max(0.1, v) });
                    }}
                    className={`${SOFT_INPUT} font-mono-num`}
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-slate-500">
                    Avg value (KB)
                  </label>
                  <input
                    type="number"
                    min={0.1}
                    max={1024}
                    step="any"
                    value={specs.avgValueKb}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (!Number.isNaN(v)) onPatch({ avgValueKb: Math.max(0.1, v) });
                    }}
                    className={`${SOFT_INPUT} font-mono-num`}
                  />
                </div>
              </div>

              <p
                className={`text-[11px] font-mono-num ${
                  specs.memoryPressure ? 'text-amber-700 font-medium' : 'text-slate-500'
                }`}
              >
                Working set: {formatStorageGb(specs.workingSetGb)} / {specs.usableRamGb} GB RAM
                {specs.memoryPressure && ` (eff. ${effHitPct}% hit)`}
              </p>
            </div>
          )}
        </div>

        {/* Custom Max Ops/s Override */}
        <div className="pt-3 border-t border-[#ECEEF2] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-slate-700">Custom ops/sec limit</span>
            <ToggleSwitch
              checked={specs.isCustom}
              onChange={() =>
                onPatch({
                  customSpecsEnabled: !specs.isCustom,
                  customMaxRps: !specs.isCustom ? Number(config.customMaxRps ?? 0) : 0,
                })
              }
              label="Custom ops/sec limit"
            />
          </div>
          <div className={`space-y-1 ${specs.isCustom ? '' : 'opacity-40 pointer-events-none'}`}>
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-medium text-slate-500">Max ops (/sec)</label>
              <span className="text-[10.5px] font-mono-num text-slate-400">
                {specs.customMaxRps > 0 ? `≈ ${Math.round(specs.customMaxRps * 60).toLocaleString()}/min` : 'Auto'}
              </span>
            </div>
            <input
              type="number"
              min={0}
              max={10_000_000}
              step="any"
              value={specs.customMaxRps}
              placeholder="0 = Auto from size"
              onChange={(e) => {
                const v = Number(e.target.value);
                if (!Number.isNaN(v)) onPatch({ customMaxRps: Math.max(0, v) });
              }}
              className={`${SOFT_INPUT} font-mono-num`}
            />
          </div>
        </div>
      </AdvancedSection>
    </div>
  );
}

/**
 * Clean Single-Node Database Configuration Panel:
 * - 2 crystal-clear Database Types: Relational (SQL / B-Tree) vs NoSQL (Key-Value / LSM)
 * - Instance Size segmented track (S / M / L / XL / MAX) + quiet exact capacity footnote
 * - Collapsible Developer Options (CLOSED & OFF by default): Disk Storage Check + Custom QPS Limits
 * - Duplicate Database nodes onto the canvas to build Read Replicas or Shards!
 */
function DatabaseConfigView({
  config,
  displayUnit,
  readFraction,
  hasTraffic,
  onPatch,
}: {
  config: ComponentConfig;
  displayUnit: DisplayUnit;
  readFraction: number;
  hasTraffic: boolean;
  onPatch: (patch: Partial<ComponentConfig>) => void;
}) {
  const specs = resolveDatabaseSpecs(config);
  const hasDevActive = specs.storageTrackingEnabled || specs.isCustom;
  const [devOpen, setDevOpen] = useState(false);

  const effectiveReadFrac = hasTraffic ? readFraction : 1;
  const estRps = estimateDatabaseCapacityRps(config, effectiveReadFrac);
  const readCapRps = estimateDatabaseCapacityRps(config, 1);
  const writeCapRps = estimateDatabaseCapacityRps(config, 0);

  const mixLabel = !hasTraffic
    ? 'handles up to'
    : effectiveReadFrac >= 0.99
      ? 'handles (reads)'
      : effectiveReadFrac <= 0.01
        ? 'handles (writes)'
        : `handles (${Math.round(effectiveReadFrac * 100)}R/${Math.round((1 - effectiveReadFrac) * 100)}W)`;

  const selectEngine = (engine: DatabaseEngineId) => {
    onPatch({ dbEngine: engine });
  };

  const selectSize = (tier: DatabaseSizeTier) => {
    onPatch({
      machineSize: tier,
      customSpecsEnabled: false,
      customReadRps: 0,
      customWriteRps: 0,
    });
  };

  return (
    <div>
      {/* 1. Database Type (Relational SQL vs NoSQL Key-Value) */}
      <div className="px-4 py-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11.5px] font-medium text-slate-600">Database type</span>
          <span className="text-[10.5px] text-slate-400">{specs.engineMeta.examples}</span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {DATABASE_ENGINES.map((eng) => {
            const active = specs.engine === eng.id;
            return (
              <button
                key={eng.id}
                type="button"
                onClick={() => selectEngine(eng.id)}
                className={`px-2.5 py-2 rounded-lg text-left transition cursor-pointer border ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-[#F4F5F8] text-slate-700 border-transparent hover:bg-[#ECEEF2]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[12px] font-semibold truncate">{eng.label}</span>
                  <span
                    className={`text-[9.5px] font-mono-num font-bold shrink-0 ${
                      active ? 'text-amber-300' : 'text-slate-400'
                    }`}
                  >
                    {eng.short}
                  </span>
                </div>
                <div
                  className={`text-[10px] truncate mt-0.5 ${
                    active ? 'text-slate-300' : 'text-slate-400'
                  }`}
                >
                  {eng.strengthTag}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Vertical Instance Size Selector + Quiet Capacity Footnote */}
      <div className="px-4 py-3.5 border-t border-[#ECEEF2] space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11.5px] font-medium text-slate-600">Instance size</span>
          <span className="text-[11px] font-mono-num text-slate-500">{specs.sizeMeta.specs}</span>
        </div>

        <InstanceSizeList
          selectedId={specs.isCustom ? null : specs.sizeTier}
          accentClass="text-amber-700"
          onSelect={(id) => selectSize(id as DatabaseSizeTier)}
          options={DATABASE_SIZE_TIERS.map((tier) => {
            const tierRps = estimateDatabaseTierCapacityRps(tier.id, config, effectiveReadFrac);
            return {
              id: tier.id,
              short: tier.short,
              label: tier.label,
              specs: tier.specs,
              rate: formatTrafficRate(tierRps, displayUnit, false),
            };
          })}
        />

        {/* Quiet capacity footnote */}
        <p className="text-[11px] leading-relaxed text-slate-400 pt-0.5">
          <span className="italic">Note:</span> {mixLabel} ~
          <span className="font-mono-num text-slate-600">
            {formatTrafficRate(estRps, displayUnit, false)}
          </span>
          {displayUnit.timeUnit !== 'sec' && (
            <span className="font-mono-num"> ({Math.round(estRps).toLocaleString()}/s)</span>
          )}
          <span className="block text-[10.5px] mt-0.5">
            Max read{' '}
            <span className="font-mono-num text-slate-500">
              {formatTrafficRate(readCapRps, displayUnit, false)}
            </span>
            {' · '}write{' '}
            <span className="font-mono-num text-slate-500">
              {formatTrafficRate(writeCapRps, displayUnit, false)}
            </span>
          </span>
        </p>
      </div>

      {/* 3. Collapsible Developer Options (CLOSED & OFF by default!) */}
      <AdvancedSection
        title="Developer Options"
        badge={hasDevActive ? 'ON' : null}
        open={devOpen}
        onToggle={() => setDevOpen((o) => !o)}
      >
        {/* Single-Node Disk Capacity Check */}
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[12px] font-medium text-slate-700">Disk capacity check</div>
              <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                Warn when dataset size exceeds this node&apos;s disk and needs sharding.
              </p>
            </div>
            <ToggleSwitch
              checked={specs.storageTrackingEnabled}
              onChange={() =>
                onPatch({ storageTrackingEnabled: !specs.storageTrackingEnabled })
              }
              label="Disk capacity check"
            />
          </div>

          {specs.storageTrackingEnabled && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-slate-500">
                    Records (Millions)
                  </label>
                  <input
                    type="number"
                    min={0.1}
                    max={100000}
                    step="any"
                    value={specs.datasetMillions}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (!Number.isNaN(v)) onPatch({ datasetMillions: Math.max(0.1, v) });
                    }}
                    className={`${SOFT_INPUT} font-mono-num`}
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-slate-500">
                    Avg record (KB)
                  </label>
                  <input
                    type="number"
                    min={0.1}
                    max={10000}
                    step="any"
                    value={specs.recordSizeKb}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (!Number.isNaN(v)) onPatch({ recordSizeKb: Math.max(0.1, v) });
                    }}
                    className={`${SOFT_INPUT} font-mono-num`}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-500">
                  Max disk size (GB)
                </label>
                <input
                  type="number"
                  min={10}
                  max={65536}
                  step="any"
                  value={specs.maxDiskGb}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (!Number.isNaN(v)) onPatch({ maxDiskGb: Math.max(10, v) });
                  }}
                  className={`${SOFT_INPUT} font-mono-num`}
                />
              </div>

              <p
                className={`text-[11px] font-mono-num ${
                  specs.storageExceeded ? 'text-rose-600 font-medium' : 'text-slate-500'
                }`}
              >
                Dataset: {formatStorageGb(specs.totalDatasetGb)} /{' '}
                {formatStorageGb(specs.maxDiskGb)}
              </p>
            </div>
          )}
        </div>

        {/* Custom Throughput Override */}
        <div className="pt-3 border-t border-[#ECEEF2] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-slate-700">Custom QPS limits</span>
            <ToggleSwitch
              checked={specs.isCustom}
              onChange={() =>
                onPatch({
                  customSpecsEnabled: !specs.isCustom,
                  customReadRps: !specs.isCustom ? Number(config.customReadRps ?? 0) : 0,
                  customWriteRps: !specs.isCustom ? Number(config.customWriteRps ?? 0) : 0,
                })
              }
              label="Custom QPS limits"
            />
          </div>

          <div className={`grid grid-cols-2 gap-2 ${specs.isCustom ? '' : 'opacity-40 pointer-events-none'}`}>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-slate-500">Read max (/sec)</label>
              <input
                type="number"
                min={0}
                max={10_000_000}
                step="any"
                value={specs.customReadRps}
                placeholder="0 = Auto"
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (!Number.isNaN(v)) onPatch({ customReadRps: Math.max(0, v) });
                }}
                className={`${SOFT_INPUT} font-mono-num`}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-slate-500">Write max (/sec)</label>
              <input
                type="number"
                min={0}
                max={10_000_000}
                step="any"
                value={specs.customWriteRps}
                placeholder="0 = Auto"
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (!Number.isNaN(v)) onPatch({ customWriteRps: Math.max(0, v) });
                }}
                className={`${SOFT_INPUT} font-mono-num`}
              />
            </div>
          </div>
        </div>
      </AdvancedSection>
    </div>
  );
}

/**
 * Figma UI3 / Linear Inspired Inspector Panel:
 * - Pure crisp white surface with 1px hairlines (zero box-inside-box nesting!)
 * - Clean 3-tab separation: Configure · Style · Notes
 * - Seamless inline-editable title + live status subtitle
 * - Minimal footer actions
 */
export function InspectorPanel() {
  const [activeTab, setActiveTab] = useState<InspectorTab>('configure');

  const selectedNodeId = useAppStore((s) => s.selectedNodeId);
  const allNodes = useAppStore((s) => s.nodes);
  const allEdges = useAppStore((s) => s.edges);
  const node = allNodes.find((n) => n.id === selectedNodeId) ?? null;
  const metrics = useAppStore((s) =>
    s.selectedNodeId ? s.simulation.nodeMetrics[s.selectedNodeId] : undefined
  );
  const displayUnit = useAppStore((s) => s.simulation.summary.displayUnit);

  const selectNode = useAppStore((s) => s.selectNode);
  const updateEdge = useAppStore((s) => s.updateEdge);
  const notesFont = useAppStore((s) => s.notesFont);
  const setNotesFont = useAppStore((s) => s.setNotesFont);
  const updateNodeLabel = useAppStore((s) => s.updateNodeLabel);
  const updateNodePattern = useAppStore((s) => s.updateNodePattern);
  const updateNodeAccent = useAppStore((s) => s.updateNodeAccent);
  const updateNodeNotes = useAppStore((s) => s.updateNodeNotes);
  const toggleNodeNoteOnCanvas = useAppStore((s) => s.toggleNodeNoteOnCanvas);
  const popOutNodeNoteToSticky = useAppStore((s) => s.popOutNodeNoteToSticky);
  const updateNodeConfig = useAppStore((s) => s.updateNodeConfig);
  const toggleNodeDown = useAppStore((s) => s.toggleNodeDown);
  const duplicateNode = useAppStore((s) => s.duplicateNode);
  const removeNode = useAppStore((s) => s.removeNode);

  if (!selectedNodeId || !node) return null;

  const plugin = defaultComponentRegistry.get(node.type);
  const showNoteOnCanvas = node.showNoteOnCanvas ?? true;
  const hasNotes = Boolean(node.notes && node.notes.trim().length > 0);

  const incomingNormalSystemEdges =
    node.type !== 'traffic' && (metrics?.incomingRps ?? 0) <= 0.01
      ? allEdges.filter(
          (e) =>
            e.target === node.id &&
            e.kind === 'normal' &&
            Boolean(e.source && allNodes.some((n) => n.id === e.source))
        )
      : [];

  const activeAccentId =
    node.accent ??
    (node.type === 'server'
      ? 'graphite'
      : node.type === 'load_balancer'
        ? 'teal'
        : node.type === 'api_gateway'
          ? 'violet'
          : node.type === 'cache'
            ? 'rose'
            : node.type === 'database'
              ? 'amber'
              : 'sky');

  const incRps = metrics?.incomingRps ?? 0;
  const readFrac = incRps > 0.01 ? (metrics?.readRps ?? 0) / incRps : 1;
  const utilPct = Math.round(metrics?.utilizationPct ?? 0);
  const statusDot = node.isDown
    ? 'bg-slate-400'
    : metrics?.status === 'failed' || metrics?.status === 'critical'
      ? 'bg-rose-500'
      : metrics?.status === 'warning'
        ? 'bg-amber-500'
        : 'bg-emerald-500';

  return (
    <aside className="w-[320px] shrink-0 h-full bg-white border-l border-[#E6E8EC] flex flex-col z-20">
      {/* 1. Minimal Figma-style Header */}
      <div className="px-4 pt-3.5 pb-2.5 flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
            style={{ backgroundColor: plugin.meta.tintBg }}
          >
            <ComponentIcon
              name={plugin.meta.icon}
              className="w-4 h-4"
              style={{ color: plugin.meta.accentColor }}
            />
          </div>
          <div className="min-w-0 flex-1">
            <input
              type="text"
              value={node.label}
              onChange={(e) => updateNodeLabel(node.id, e.target.value)}
              aria-label="Component name"
              className="w-full text-[13.5px] font-semibold text-slate-900 bg-transparent hover:bg-[#F4F5F8] focus:bg-white border border-transparent focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 rounded-md px-1.5 py-0.5 -ml-1.5 focus:outline-none truncate transition"
            />
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
              {(node.type === 'traffic' || node.isDown || incRps > 0.01) && (
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDot}`} />
              )}
              <span>{plugin.meta.name}</span>
              {node.type !== 'traffic' && (node.isDown || incRps > 0.01) && (
                <>
                  <span>·</span>
                  <span className="font-mono-num text-slate-500">
                    {node.isDown ? 'Paused' : `${utilPct}% load`}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
        <button
          onClick={() => selectNode(null)}
          className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-[#F4F5F8] transition cursor-pointer"
          title="Close inspector"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 2. Clean Underline Tab Bar (Style · Configure · Notes) */}
      <div className="px-4 border-b border-[#ECEEF2] flex items-center gap-5">
        {(
          [
            { id: 'style', label: 'Style' },
            { id: 'configure', label: 'Configure' },
            { id: 'notes', label: 'Notes' },
          ] as { id: InspectorTab; label: string }[]
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative py-2 text-[12px] font-medium transition cursor-pointer flex items-center gap-1.5 ${
                active ? 'text-slate-950 font-semibold' : 'text-slate-400 hover:text-slate-700'
              }`}
            >
              <span>{tab.label}</span>
              {tab.id === 'notes' && hasNotes && (
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              )}
              {active && (
                <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-slate-900" />
              )}
            </button>
          );
        })}
      </div>

      {/* 3. Scrollable Tab Body */}
      <div className="flex-1 overflow-y-auto">
        {/* Always-visible contextual alerts (never hidden behind Style / Notes tabs!) */}
        {incomingNormalSystemEdges.length > 0 && (
          <div className="mx-4 mt-3.5 rounded-lg bg-amber-50 border border-amber-200/80 p-3 space-y-2">
            <div className="text-[11.5px] text-amber-900 leading-snug">
              <span className="font-semibold">No traffic flowing.</span> Incoming arrow is set to a plain Arrow.
            </div>
            <button
              type="button"
              onClick={() => {
                for (const edge of incomingNormalSystemEdges) {
                  updateEdge(edge.id, { kind: 'traffic' });
                }
              }}
              className="w-full py-1.5 px-2.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-medium transition cursor-pointer"
            >
              Switch to Live Traffic
            </button>
          </div>
        )}

        {metrics?.failureReason && (
          <div className="mx-4 mt-3.5 rounded-lg bg-rose-50/90 border border-rose-200/80 p-3 flex items-start gap-2">
            <OctagonX className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
            <div className="text-[11.5px] text-rose-900 leading-snug">
              {metrics.failureReason}
            </div>
          </div>
        )}

        {/* TAB 1: CONFIGURE */}
        {activeTab === 'configure' && (
          <>
            {node.type === 'traffic' && (
              <UsersConfigView
                nodeId={node.id}
                config={node.config}
                displayUnit={displayUnit}
                onPatch={(patch) => updateNodeConfig(node.id, patch)}
              />
            )}
            {node.type === 'server' && (
              <ServerConfigView
                config={node.config}
                pattern={node.pattern || plugin.meta.defaultPattern}
                displayUnit={displayUnit}
                readFraction={readFrac}
                hasTraffic={incRps > 0.01}
                onPatch={(patch) => updateNodeConfig(node.id, patch)}
              />
            )}
            {node.type === 'load_balancer' && (
              <LoadBalancerConfigView
                nodeId={node.id}
                config={node.config}
                displayUnit={displayUnit}
                onPatch={(patch) => updateNodeConfig(node.id, patch)}
              />
            )}
            {node.type === 'api_gateway' && (
              <ApiGatewayConfigView
                nodeId={node.id}
                config={node.config}
                displayUnit={displayUnit}
                onPatch={(patch) => updateNodeConfig(node.id, patch)}
              />
            )}
            {node.type === 'cache' && (
              <CacheConfigView
                config={node.config}
                displayUnit={displayUnit}
                readFraction={readFrac}
                hasTraffic={incRps > 0.01}
                onPatch={(patch) => updateNodeConfig(node.id, patch)}
              />
            )}
            {node.type === 'database' && (
              <DatabaseConfigView
                config={node.config}
                displayUnit={displayUnit}
                readFraction={readFrac}
                hasTraffic={incRps > 0.01}
                onPatch={(patch) => updateNodeConfig(node.id, patch)}
              />
            )}
          </>
        )}

        {/* TAB 2: STYLE (Dedicated visual appearance — zero engineering clutter!) */}
        {activeTab === 'style' && (
          <div>
            {/* Labeled Color Theme Swatch Grid */}
            <div className="px-4 py-4 space-y-3">
              <div className="text-[11.5px] font-semibold text-slate-800">Color theme</div>
              <div className="grid grid-cols-3 gap-1.5">
                {COMPONENT_ACCENT_LIST.map((theme) => {
                  const active = activeAccentId === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => updateNodeAccent(node.id, theme.id)}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left transition cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-[#F8F9FB] text-slate-700 border-transparent hover:bg-[#F1F3F6]'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0 ring-1 ring-black/10 flex items-center justify-center"
                        style={{ backgroundColor: theme.swatch }}
                      >
                        {active && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                      </span>
                      <span className="text-[11px] font-medium truncate">{theme.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pattern / Role (Selectable list rows instead of a raw select box) */}
            {plugin.meta.patterns.length > 1 && (
              <div className="px-4 py-4 border-t border-[#ECEEF2] space-y-2.5">
                <div className="text-[11.5px] font-semibold text-slate-800">Component role</div>
                <div className="space-y-1">
                  {plugin.meta.patterns.map((p) => {
                    const active = (node.pattern || plugin.meta.defaultPattern) === p.value;
                    return (
                      <button
                        key={p.value}
                        type="button"
                        onClick={() => updateNodePattern(node.id, p.value)}
                        className={`w-full px-3 py-2 rounded-lg text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                          active
                            ? 'bg-slate-900 text-white'
                            : 'bg-[#F8F9FB] text-slate-700 hover:bg-[#F1F3F6]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[12px] font-medium truncate">{p.label}</div>
                        </div>
                        {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: NOTES (Dedicated spacious mini-notebook!) */}
        {activeTab === 'notes' && (
          <div className="p-4 flex flex-col h-full space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center bg-[#F3F4F6] p-[2px] rounded-lg">
                {NOTE_FONTS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setNotesFont(f.id)}
                    className={`px-2 py-1 rounded-md text-[10.5px] transition cursor-pointer ${
                      notesFont === f.id
                        ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => toggleNodeNoteOnCanvas(node.id)}
                  className={`p-1.5 rounded-md transition cursor-pointer ${
                    showNoteOnCanvas
                      ? 'bg-amber-50 text-amber-700'
                      : 'text-slate-400 hover:bg-[#F4F5F8] hover:text-slate-700'
                  }`}
                  title={showNoteOnCanvas ? 'Visible on canvas (click to hide)' : 'Hidden on canvas (click to show)'}
                >
                  {showNoteOnCanvas ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => popOutNodeNoteToSticky(node.id)}
                  className="flex items-center gap-1 px-2 py-1 rounded-md bg-[#F4F5F8] hover:bg-[#ECEEF2] text-[11px] font-medium text-slate-700 transition cursor-pointer"
                  title="Detach note into a Sticky Note on canvas"
                >
                  Sticky
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            </div>

            <textarea
              rows={10}
              value={node.notes ?? ''}
              onChange={(e) => updateNodeNotes(node.id, e.target.value)}
              placeholder="Write a note..."
              className={`flex-1 w-full rounded-xl bg-[#FFFDF5] border border-amber-200/70 focus:border-amber-400 px-3 py-2.5 text-slate-800 placeholder:text-amber-800/35 resize-none focus:outline-none transition ${NOTE_FONT_CLASS[notesFont]}`}
            />
          </div>
        )}
      </div>

      {/* 4. Clean Minimal Footer */}
      <div className="px-4 py-2.5 border-t border-[#ECEEF2] flex items-center justify-between gap-2">
        <button
          onClick={() => toggleNodeDown(node.id)}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium transition cursor-pointer ${
            node.isDown
              ? 'bg-slate-900 text-white hover:bg-slate-800'
              : 'bg-[#F4F5F8] text-slate-700 hover:bg-rose-50 hover:text-rose-700'
          }`}
        >
          {node.isDown ? <Power className="w-3.5 h-3.5" /> : <PowerOff className="w-3.5 h-3.5" />}
          {node.isDown ? 'Bring Online' : 'Pause'}
        </button>

        <div className="flex items-center gap-0.5">
          <button
            onClick={() => duplicateNode(node.id)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-[#F4F5F8] transition cursor-pointer"
            title="Duplicate (⌘D)"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => removeNode(node.id)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
            title="Delete"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
