import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronUp,
  OctagonX,
  Sparkles,
  X,
} from 'lucide-react';
import { formatTrafficRate, type VerdictSeverity } from '../engine';
import { useAppStore } from '../store/useAppStore';

const SEVERITY_ICON: Record<VerdictSeverity, typeof AlertTriangle> = {
  critical: OctagonX,
  warning: AlertTriangle,
  overkill: Sparkles,
  good: CheckCircle2,
};

const SEVERITY_STYLE: Record<VerdictSeverity, string> = {
  critical: 'border-rose-200 bg-rose-50/70 text-rose-900',
  warning: 'border-amber-200 bg-amber-50/70 text-amber-900',
  overkill: 'border-violet-200 bg-violet-50/70 text-violet-900',
  good: 'border-emerald-200 bg-emerald-50/70 text-emerald-900',
};

/**
 * Replaces the cluttered telemetry bar with a single calm, floating status pill.
 * Shows only what genuinely helps—click it if you want gentle architectural feedback.
 */
export function StatusPill() {
  const summary = useAppStore((s) => s.simulation.summary);
  const nodeMetrics = useAppStore((s) => s.simulation.nodeMetrics);
  const verdicts = useAppStore((s) => s.simulation.verdicts);
  const focusNode = useAppStore((s) => s.focusNode);
  const [open, setOpen] = useState(false);

  if (summary.validationState === 'idle') return null;

  const rateText = formatTrafficRate(summary.totalRps, summary.displayUnit);
  const isFail = summary.validationState === 'fail';
  const isDegraded = summary.validationState === 'degraded';

  // Pull exact unrouted route paths (e.g. "/notifications") if the primary issue is unrouted drops!
  const primaryMetrics = summary.firstFailedNodeId
    ? nodeMetrics[summary.firstFailedNodeId]
    : undefined;
  const unroutedPaths =
    primaryMetrics?.unroutedRoutes && primaryMetrics.unroutedRoutes.length > 0
      ? primaryMetrics.unroutedRoutes
          .slice(0, 2)
          .map((r) => r.path)
          .join(', ')
      : null;

  const pillClasses = isFail
    ? 'bg-rose-600 text-white border-rose-700 hover:bg-rose-700 shadow-lg shadow-rose-600/20'
    : isDegraded
      ? 'bg-amber-50/95 text-amber-900 border-amber-300 hover:bg-amber-100/90 shadow-md'
      : 'bg-white/95 text-slate-800 border-slate-200/95 hover:border-slate-300 shadow-md';

  const label = isFail
    ? summary.failedNodeCount > 0
      ? `${summary.firstFailedNodeLabel ?? 'Component'} overloaded at ${rateText}`
      : unroutedPaths
        ? `${summary.firstFailedNodeLabel ?? 'Component'} dropping ${unroutedPaths} (${formatTrafficRate(summary.droppedRps, summary.displayUnit, false)})`
        : `${summary.firstFailedNodeLabel ?? 'Component'} dropping ${formatTrafficRate(summary.droppedRps, summary.displayUnit, false)} (${Math.round(summary.errorRatePct)}% unrouted)`
    : isDegraded
      ? unroutedPaths
        ? `${summary.firstFailedNodeLabel ?? 'Component'} dropping ${unroutedPaths}`
        : `Getting tight at ${rateText}`
      : `Handles ${rateText}`;

  return (
    <div className="absolute bottom-4 left-4 z-20 flex flex-col items-start">
      {/* Gentle expandable popover when clicked */}
      {open && (
        <div className="mb-2.5 w-[380px] max-w-[92vw] rounded-2xl bg-white/98 backdrop-blur-md border border-slate-200 shadow-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">Design Feedback</span>
            <button
              onClick={() => setOpen(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {verdicts.length === 0 ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-900">
              Looks clean and balanced at <strong>{rateText}</strong>. Try dragging the load slider up or testing an outage on any component.
            </div>
          ) : (
            <div className="space-y-2 max-h-[260px] overflow-y-auto pr-0.5">
              {verdicts.map((v) => {
                const Icon = SEVERITY_ICON[v.severity];
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      if (v.affectedNodeId) {
                        focusNode(v.affectedNodeId);
                        setOpen(false);
                      }
                    }}
                    className={`w-full text-left rounded-xl border p-2.5 transition ${SEVERITY_STYLE[v.severity]} ${
                      v.affectedNodeId ? 'cursor-pointer hover:brightness-[0.98]' : 'cursor-default'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">{v.title}</div>
                        <p className="text-[11px] opacity-85 mt-0.5 leading-snug">{v.summary}</p>
                        <p className="text-[11px] font-medium mt-1 opacity-95">→ {v.suggestion}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Single quiet floating pill */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs font-medium backdrop-blur-md transition cursor-pointer ${pillClasses}`}
      >
        {isFail ? (
          <OctagonX className="w-3.5 h-3.5 shrink-0" />
        ) : isDegraded ? (
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        ) : (
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
        )}

        <span>{label}</span>

        {verdicts.length > 0 && (
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
              isFail
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {verdicts.length}{' '}
            {isFail
              ? verdicts.length === 1
                ? 'issue'
                : 'issues'
              : verdicts.length === 1
                ? 'tip'
                : 'tips'}
          </span>
        )}

        <ChevronUp
          className={`w-3.5 h-3.5 opacity-60 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
    </div>
  );
}
