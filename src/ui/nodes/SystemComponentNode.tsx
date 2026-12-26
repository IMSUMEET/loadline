import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';
import { ArrowUpRight, OctagonX, PowerOff, Sparkles } from 'lucide-react';
import {
  defaultComponentRegistry,
  formatTrafficRate,
  getEffectiveTrafficEndpoints,
  getLbAlgorithmMeta,
  resolveApiGatewaySpecs,
  resolveCacheSpecs,
  resolveDatabaseSpecs,
  type ComponentAccent,
  type ComponentConfig,
  type ComponentType,
  type HealthStatus,
  type NotesFont,
} from '../../engine';
import { useAppStore } from '../../store/useAppStore';
import { ComponentIsometricArt } from './isometric/IsometricRegistry';

export interface SystemNodeData extends Record<string, unknown> {
  componentType: ComponentType;
  label: string;
  pattern?: string;
  accent?: ComponentAccent;
  notes?: string;
  showNoteOnCanvas?: boolean;
  config: ComponentConfig;
  isDown?: boolean;
}

const NOTE_FONT_CLASS: Record<NotesFont, string> = {
  hand: 'notes-font-hand !text-[14px] !leading-snug',
  sans: 'text-[11px] leading-relaxed',
  mono: 'font-mono-num text-[10.5px] leading-relaxed',
};

/**
 * Sculpted 2.5D Isometric System Design Component!
 * Visually unmistakable from flat pastel whiteboard shapes and sticky notes —
 * NO generic white rectangular card wrapper.
 */
export const SystemComponentNode = memo(function SystemComponentNode({
  id,
  data,
  selected,
}: NodeProps) {
  const nodeData = data as SystemNodeData;
  const plugin = defaultComponentRegistry.get(nodeData.componentType);

  const metrics = useAppStore((s) => s.simulation.nodeMetrics[id]);
  const displayUnit = useAppStore((s) => s.simulation.summary.displayUnit);
  const notesFont = useAppStore((s) => s.notesFont);
  const showAllCanvasNotes = useAppStore((s) => s.showAllCanvasNotes);
  const isArrowMode = useAppStore((s) => s.activeTool === 'arrow');
  const popOutNodeNoteToSticky = useAppStore((s) => s.popOutNodeNoteToSticky);
  const hasOverkill = useAppStore((s) =>
    s.simulation.verdicts.some((v) => v.affectedNodeId === id && v.severity === 'overkill')
  );

  const status: HealthStatus = nodeData.isDown ? 'down' : metrics?.status ?? 'idle';
  const pattern = nodeData.pattern || plugin.meta.defaultPattern;
  const hasNotes = Boolean(nodeData.notes && nodeData.notes.trim().length > 0);
  const noteVisible = hasNotes && showAllCanvasNotes && (nodeData.showNoteOnCanvas ?? true);

  const trafficSummary =
    nodeData.componentType === 'traffic'
      ? getEffectiveTrafficEndpoints(nodeData.config)
      : null;
  const readPct = trafficSummary
    ? trafficSummary.effectiveReadPct
    : Math.round(Number(nodeData.config.readPercent ?? 80));
  const writePct = 100 - readPct;
  const utilPct = Math.round(metrics?.utilizationPct ?? 0);
  const clampedUtil = Math.min(100, Math.max(0, utilPct));
  const utilBarColor =
    status === 'failed' || status === 'critical'
      ? 'bg-rose-500'
      : status === 'warning'
        ? 'bg-amber-500'
        : 'bg-emerald-500';

  return (
    <div className="relative w-[196px] flex flex-col items-center select-none">
      {/* Main 2.5D Sculpted Infrastructure Object — selection hugs the 2.5D isometric contour directly (NO square box!) */}
      <div
        className={`relative w-full flex flex-col items-center px-2 pt-1.5 pb-2 transition-all duration-150 ${
          nodeData.isDown ? 'opacity-75 grayscale-[30%]' : ''
        } ${isArrowMode ? 'hover:drop-shadow-[0_0_8px_rgba(37,99,235,0.45)]' : ''}`}
      >
        {/* Status badge (only when paused / crashed / dropping / simplify) */}
        {nodeData.isDown ? (
          <div className="absolute -top-2 right-2 flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[9.5px] font-semibold text-white shadow-sm z-10">
            <PowerOff className="w-2.5 h-2.5" />
            PAUSED
          </div>
        ) : status === 'failed' ? (
          <div className="absolute -top-2 right-2 flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[9.5px] font-bold text-white shadow-sm z-10">
            <OctagonX className="w-2.5 h-2.5" />
            CRASHED
          </div>
        ) : (metrics?.droppedRps ?? 0) > 0.01 ? (
          <div
            className={`absolute -top-2 right-2 flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-bold text-white shadow-sm z-10 ${
              (metrics?.unroutedRoutes?.length ?? 0) > 0 ? 'bg-rose-600' : 'bg-amber-600'
            }`}
            title={metrics?.failureReason}
          >
            <OctagonX className="w-2.5 h-2.5" />
            {(metrics?.unroutedRoutes?.length ?? 0) > 0
              ? `404 -${formatTrafficRate(metrics?.droppedRps ?? 0, displayUnit, false)}`
              : `-${formatTrafficRate(metrics?.droppedRps ?? 0, displayUnit, false)}`}
          </div>
        ) : (metrics?.shedRps ?? 0) > 0.01 ? (
          <div
            className="absolute -top-2 right-2 flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[9.5px] font-bold text-white shadow-sm z-10"
            title={`HTTP 429 Rate Limiting: shedding ${formatTrafficRate(metrics?.shedRps ?? 0, displayUnit, false)}`}
          >
            429 -{formatTrafficRate(metrics?.shedRps ?? 0, displayUnit, false)}
          </div>
        ) : hasOverkill ? (
          <div className="absolute -top-2 right-2 flex items-center gap-1 rounded-full bg-violet-600 px-2 py-0.5 text-[9.5px] font-semibold text-white shadow-sm z-10">
            <Sparkles className="w-2.5 h-2.5" />
            SIMPLIFY
          </div>
        ) : null}

        {/* True 2.5D Isometric Sculpture (renders its own shape-hugging selection outline!) */}
        <div className="relative z-10 flex items-center justify-center">
          <ComponentIsometricArt
            type={nodeData.componentType}
            status={status}
            config={nodeData.config}
            pattern={pattern}
            accent={
              nodeData.accent ??
              (nodeData.componentType === 'server'
                ? 'graphite'
                : nodeData.componentType === 'load_balancer'
                  ? 'teal'
                  : nodeData.componentType === 'api_gateway'
                    ? 'violet'
                    : nodeData.componentType === 'cache'
                      ? 'rose'
                      : nodeData.componentType === 'database'
                        ? 'amber'
                        : 'sky')
            }
            isDown={nodeData.isDown}
            isSelected={Boolean(selected)}
          />
        </div>

        {/* Clean floating title & subtitle directly below the 2.5D object */}
        <div className="relative z-10 w-full text-center -mt-0.5 px-1">
          <h3
            className={`text-[13.5px] font-bold leading-tight break-words whitespace-normal transition-colors ${
              selected ? 'text-blue-700' : 'text-slate-900'
            }`}
          >
            {nodeData.label}
          </h3>
          <p className="text-[10.5px] font-medium text-slate-500 mt-0.5 break-words">
            {(metrics?.unroutedRoutes?.length ?? 0) > 0 ? (
              <span className="font-semibold text-rose-600">
                404 Dropping{' '}
                {metrics!.unroutedRoutes!
                  .slice(0, 2)
                  .map((r) => r.path)
                  .join(', ')}
              </span>
            ) : nodeData.componentType === 'load_balancer' ? (
              getLbAlgorithmMeta(nodeData.config.algorithm).shortLabel
            ) : nodeData.componentType === 'api_gateway' ? (
              (metrics?.shedRps ?? 0) > 0.01 ? (
                '429 Rate Limiting'
              ) : (
                `URL Router · ${resolveApiGatewaySpecs(nodeData.config).tierMeta.label}`
              )
            ) : nodeData.componentType === 'cache' ? (
              (() => {
                const c = resolveCacheSpecs(nodeData.config);
                return `${c.strategyMeta.label} · ${Math.round(c.effectiveHitRate * 100)}% Hit`;
              })()
            ) : nodeData.componentType === 'database' ? (
              (() => {
                const db = resolveDatabaseSpecs(nodeData.config);
                return pattern && pattern !== 'Primary DB'
                  ? `${db.engineMeta.label} · ${pattern}`
                  : db.engineMeta.subtitle;
              })()
            ) : nodeData.componentType === 'traffic' && trafficSummary?.isCustom ? (
              `${trafficSummary.endpoints.length} URL Endpoints`
            ) : (
              pattern
            )}
          </p>
        </div>

        {/* Compact live telemetry pill & bar:
            - Users shows its explicit unit (e.g. "7.0M requests/min") + Read/Write split bar
            - Downstream components (Server, LB, API Gateway) ONLY show live telemetry when traffic > 0,
              so idle/unconnected components stay super clean as normal architecture diagram blocks! */}
        {(nodeData.componentType === 'traffic' || (metrics?.incomingRps ?? 0) > 0.01) && (
          <div className="relative z-10 mt-2 w-[156px] flex flex-col items-center gap-1.5">
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/95 border shadow-2xs text-[11px] font-mono-num font-bold ${
                status === 'failed' || status === 'critical' || (metrics?.droppedRps ?? 0) > 0.01
                  ? 'border-rose-400 text-rose-700'
                  : selected
                    ? 'border-blue-500 text-slate-800'
                    : 'border-slate-200/90 text-slate-800'
              }`}
            >
              <span>
                {formatTrafficRate(
                  metrics?.incomingRps ?? 0,
                  displayUnit,
                  nodeData.componentType === 'traffic'
                )}
              </span>
              {nodeData.componentType !== 'traffic' && (
                <span
                  className={`text-[10px] font-semibold ${
                    status === 'failed' || status === 'critical'
                      ? 'text-rose-600'
                      : status === 'warning'
                        ? 'text-amber-600'
                        : 'text-emerald-600'
                  }`}
                >
                  · {utilPct}%
                </span>
              )}
            </div>

            {nodeData.componentType === 'traffic' ? (
              <div
                className="h-1.5 w-full rounded-full overflow-hidden flex bg-slate-200/90 shadow-inner"
                title={`${readPct}% Read (Blue) / ${writePct}% Write (Emerald)`}
              >
                {readPct > 0 && (
                  <div
                    className="h-full bg-sky-600 transition-all duration-200"
                    style={{ width: `${readPct}%` }}
                  />
                )}
                {writePct > 0 && (
                  <div
                    className="h-full bg-emerald-500 transition-all duration-200"
                    style={{ width: `${writePct}%` }}
                  />
                )}
              </div>
            ) : (
              <div
                className="h-1.5 w-full rounded-full overflow-hidden bg-slate-200/90 shadow-inner"
                title={`Utilization: ${utilPct}%`}
              >
                <div
                  className={`h-full transition-all duration-200 ${utilBarColor}`}
                  style={{ width: `${clampedUtil}%` }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Optional exposed inline note card below the component */}
      {noteVisible && (
        <div className="mt-1.5 w-[204px] rounded-[4px] bg-[#FEF9C3]/95 border-2 border-[#B45309] shadow-xs px-2.5 py-1.5 text-slate-800 relative group">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              popOutNodeNoteToSticky(id);
            }}
            className="opacity-0 group-hover:opacity-100 absolute top-1 right-1.5 inline-flex items-center gap-0.5 text-[9.5px] font-medium text-amber-900 hover:text-amber-950 bg-amber-200/90 px-1.5 py-0.5 rounded transition cursor-pointer"
            title="Detach into a movable Sticky Note"
          >
            Pop out
            <ArrowUpRight className="w-2.5 h-2.5" />
          </button>
          <p className={`whitespace-pre-wrap break-words text-[#3F2A04] ${NOTE_FONT_CLASS[notesFont]}`}>
            {nodeData.notes}
          </p>
        </div>
      )}
    </div>
  );
});
