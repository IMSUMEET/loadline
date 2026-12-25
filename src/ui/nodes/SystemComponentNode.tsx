import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';
import { ArrowUpRight, OctagonX, PowerOff, Sparkles } from 'lucide-react';
import {
  defaultComponentRegistry,
  formatTrafficRate,
  type ComponentConfig,
  type ComponentType,
  type HealthStatus,
  type NotesFont,
} from '../../engine';
import { useAppStore } from '../../store/useAppStore';
import { ComponentIcon } from '../icons';

export interface SystemNodeData extends Record<string, unknown> {
  componentType: ComponentType;
  label: string;
  pattern?: string;
  notes?: string;
  showNoteOnCanvas?: boolean;
  config: ComponentConfig;
  isDown?: boolean;
}

const NOTE_FONT_CLASS: Record<NotesFont, string> = {
  hand: 'notes-font-hand !text-[15px] !leading-snug',
  sans: 'text-[11.5px] leading-relaxed',
  mono: 'font-mono-num text-[11px] leading-relaxed',
};

const STATUS_BORDER: Record<HealthStatus, string> = {
  idle: 'border-slate-200',
  healthy: 'border-slate-200/95',
  warning: 'border-amber-300',
  critical: 'border-rose-400',
  failed: 'border-rose-500 ring-2 ring-rose-500/20',
  down: 'border-slate-300 border-dashed',
};

function UsersEmblem() {
  return (
    <div className="relative w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500 via-blue-500 to-indigo-600 flex items-center justify-center shadow-sm shadow-sky-500/25 shrink-0">
      <svg viewBox="0 0 32 32" className="w-5 h-5 text-white" fill="none">
        <circle cx="16" cy="11" r="4" fill="currentColor" />
        <path
          d="M9.5 23.5C9.5 19.9 12.4 17.5 16 17.5C19.6 17.5 22.5 19.9 22.5 23.5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="7.5" cy="13.5" r="2.5" fill="currentColor" fillOpacity="0.65" />
        <path
          d="M3.5 22C3.8 19.8 5.4 18.4 7.5 18.4"
          stroke="currentColor"
          strokeOpacity="0.65"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="24.5" cy="13.5" r="2.5" fill="currentColor" fillOpacity="0.65" />
        <path
          d="M28.5 22C28.2 19.8 26.6 18.4 24.5 18.4"
          stroke="currentColor"
          strokeOpacity="0.65"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

/**
 * Clean, fixed-proportion System Design Component card.
 * Never manually stretched/distorted; grows naturally if given a long name with zero scrollbars.
 */
export const SystemComponentNode = memo(function SystemComponentNode({
  id,
  data,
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
  const borderClass = STATUS_BORDER[status];
  const pattern = nodeData.pattern || plugin.meta.defaultPattern;
  const hasNotes = Boolean(nodeData.notes && nodeData.notes.trim().length > 0);
  const noteVisible = hasNotes && showAllCanvasNotes && (nodeData.showNoteOnCanvas ?? true);

  const readPct = Math.round(Number(nodeData.config.readPercent ?? 80));
  const writePct = 100 - readPct;

  return (
    <div className="relative w-[252px] flex flex-col">
      <div
        className={`loadline-node-card relative w-full rounded-2xl bg-white border ${borderClass} shadow-[0_6px_22px_-8px_rgba(15,23,42,0.11)] select-none flex flex-col justify-between overflow-visible ${
          nodeData.isDown ? 'opacity-75' : ''
        } ${isArrowMode ? 'hover:ring-2 hover:ring-indigo-400/70' : ''}`}
      >
        {nodeData.isDown ? (
          <div className="absolute -top-2.5 right-3 flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm">
            <PowerOff className="w-2.5 h-2.5" />
            PAUSED
          </div>
        ) : status === 'failed' ? (
          <div className="absolute -top-2.5 right-3 flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
            <OctagonX className="w-2.5 h-2.5" />
            CRASHED
          </div>
        ) : hasOverkill ? (
          <div className="absolute -top-2.5 right-3 flex items-center gap-1 rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm">
            <Sparkles className="w-2.5 h-2.5" />
            SIMPLIFY
          </div>
        ) : null}

        <div className="p-3.5 flex items-start gap-3">
          {nodeData.componentType === 'traffic' ? (
            <UsersEmblem />
          ) : (
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: plugin.meta.tintBg }}
            >
              <ComponentIcon
                name={plugin.meta.icon}
                className="w-5 h-5"
                style={{ color: plugin.meta.accentColor }}
              />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <h3 className="text-[14px] font-bold text-slate-900 leading-snug break-words whitespace-normal">
              {nodeData.label}
            </h3>
            <p className="text-[11px] font-medium text-slate-400 mt-0.5 break-words">
              {pattern}
            </p>
          </div>
        </div>

        <div className="px-3.5 pb-3 pt-2 border-t border-slate-100 bg-slate-50/70 rounded-b-2xl space-y-2">
          <div className="text-[12.5px] font-mono-num font-bold text-slate-800">
            {formatTrafficRate(metrics?.incomingRps ?? 0, displayUnit)}
          </div>

          {nodeData.componentType === 'traffic' && (
            <div
              className="h-2 w-full rounded-full overflow-hidden flex bg-slate-200/80"
              title={`${readPct}% Read (Blue) / ${writePct}% Write (Orange)`}
            >
              {readPct > 0 && (
                <div
                  className="h-full bg-sky-500 transition-all duration-200"
                  style={{ width: `${readPct}%` }}
                />
              )}
              {writePct > 0 && (
                <div
                  className="h-full bg-orange-500 transition-all duration-200"
                  style={{ width: `${writePct}%` }}
                />
              )}
            </div>
          )}
        </div>
      </div>

      {noteVisible && (
        <div className="mt-1.5 w-full rounded-xl bg-[#FEF9C3]/95 border border-amber-300/80 shadow-xs px-3 py-2 text-slate-800 relative group">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              popOutNodeNoteToSticky(id);
            }}
            className="opacity-0 group-hover:opacity-100 absolute top-1.5 right-2 inline-flex items-center gap-0.5 text-[10px] font-medium text-amber-800 hover:text-amber-950 bg-amber-100/80 px-1.5 py-0.5 rounded transition cursor-pointer"
            title="Detach into a movable Sticky Note"
          >
            Pop out
            <ArrowUpRight className="w-3 h-3" />
          </button>
          <p className={`whitespace-pre-wrap break-words text-slate-800 ${NOTE_FONT_CLASS[notesFont]}`}>
            {nodeData.notes}
          </p>
        </div>
      )}
    </div>
  );
});
