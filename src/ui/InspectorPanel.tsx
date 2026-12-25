import {
  ArrowUpRight,
  Copy,
  Eye,
  EyeOff,
  Feather,
  OctagonX,
  Power,
  PowerOff,
  Trash2,
  X,
} from 'lucide-react';
import {
  defaultComponentRegistry,
  type ComponentFieldSchema,
  type NotesFont,
} from '../engine';
import { useAppStore } from '../store/useAppStore';
import { ComponentIcon } from './icons';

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

/** Dual-color visual Read vs Write split control (Blue = Read, Orange = Write) */
function ReadWriteSplitControl({
  value,
  onChange,
}: {
  value: number;
  onChange: (nextReadPct: number) => void;
}) {
  const readPct = Math.min(100, Math.max(0, Math.round(value)));
  const writePct = 100 - readPct;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-sky-700 flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
          Read {readPct}%
        </span>
        <span className="font-semibold text-orange-700 flex items-center gap-1.5">
          Write {writePct}%
          <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
        </span>
      </div>

      {/* Tactile 2-color bar with invisible range overlay for silky dragging */}
      <div className="relative h-4 rounded-full overflow-hidden flex shadow-inner bg-slate-200 cursor-ew-resize">
        <div
          className="h-full bg-sky-500 transition-[width] duration-75"
          style={{ width: `${readPct}%` }}
        />
        <div
          className="h-full bg-orange-500 transition-[width] duration-75"
          style={{ width: `${writePct}%` }}
        />
        {/* Divider thumb indicator */}
        <div
          className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-slate-700 shadow-sm"
          style={{ left: `${readPct}%` }}
        />
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={readPct}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
          aria-label="Read vs Write percentage split"
        />
      </div>

      {/* Quick split presets */}
      <div className="flex items-center justify-between gap-1">
        {[
          { label: '95R / 5W', val: 95 },
          { label: '80R / 20W', val: 80 },
          { label: '50 / 50', val: 50 },
          { label: '20R / 80W', val: 20 },
        ].map((p) => (
          <button
            key={p.val}
            type="button"
            onClick={() => onChange(p.val)}
            className={`flex-1 py-0.5 rounded-md text-[10px] font-medium border transition cursor-pointer ${
              readPct === p.val
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-500 border-slate-200 hover:text-slate-800'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function FieldControl({
  field,
  value,
  onChange,
}: {
  field: ComponentFieldSchema;
  value: number | boolean | string;
  onChange: (next: number | boolean | string) => void;
}) {
  if (field.type === 'read_write_split') {
    return <ReadWriteSplitControl value={Number(value ?? 80)} onChange={onChange} />;
  }

  if (field.type === 'boolean') {
    const checked = Boolean(value);
    return (
      <div className="flex items-start justify-between gap-3 py-0.5">
        <div>
          <label className="text-xs font-medium text-slate-700">{field.label}</label>
          {field.helpText && (
            <p className="text-[11px] text-slate-400 leading-snug mt-0.5">{field.helpText}</p>
          )}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          onClick={() => onChange(!checked)}
          className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
            checked ? 'bg-indigo-600' : 'bg-slate-200'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transform transition ${
              checked ? 'translate-x-4' : 'translate-x-0'
            }`}
          />
        </button>
      </div>
    );
  }

  if (field.type === 'select') {
    return (
      <div className="space-y-1">
        <label className="block text-xs font-medium text-slate-700">{field.label}</label>
        <select
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
        >
          {field.options?.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        {field.helpText && <p className="text-[11px] text-slate-400">{field.helpText}</p>}
      </div>
    );
  }

  if (field.type === 'range') {
    const num = Number(value ?? 0);
    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-slate-700">{field.label}</label>
          <span className="text-xs font-mono-num font-semibold text-indigo-600">
            {num}
            {field.unit ? ` ${field.unit}` : ''}
          </span>
        </div>
        <input
          type="range"
          min={field.min ?? 0}
          max={field.max ?? 100}
          step={field.step ?? 1}
          value={num}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full accent-indigo-600 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
        />
      </div>
    );
  }

  if (field.type === 'text') {
    const str = String(value ?? '');
    return (
      <div className="space-y-1.5">
        <label className="block text-xs font-medium text-slate-700">{field.label}</label>
        <input
          type="text"
          value={str}
          placeholder={field.placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
        />
        {field.presets && field.presets.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {field.presets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onChange(preset)}
                className={`px-2 py-0.5 rounded-full text-[10px] font-medium border transition cursor-pointer ${
                  str === preset
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                    : 'bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-800'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  const num = Number(value ?? 0);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <label className="text-xs font-medium text-slate-700">{field.label}</label>
        {field.unit && <span className="text-[10px] font-mono-num text-slate-400">{field.unit}</span>}
      </div>
      <input
        type="number"
        min={field.min}
        max={field.max}
        step={field.step ?? 1}
        value={num}
        onChange={(e) => {
          const parsed = Number(e.target.value);
          if (!Number.isNaN(parsed)) onChange(parsed);
        }}
        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono-num text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
      />
    </div>
  );
}

export function InspectorPanel() {
  const selectedNodeId = useAppStore((s) => s.selectedNodeId);
  const node = useAppStore((s) => s.nodes.find((n) => n.id === s.selectedNodeId) ?? null);
  const metrics = useAppStore((s) =>
    s.selectedNodeId ? s.simulation.nodeMetrics[s.selectedNodeId] : undefined
  );

  const selectNode = useAppStore((s) => s.selectNode);
  const notesFont = useAppStore((s) => s.notesFont);
  const setNotesFont = useAppStore((s) => s.setNotesFont);
  const updateNodeLabel = useAppStore((s) => s.updateNodeLabel);
  const updateNodePattern = useAppStore((s) => s.updateNodePattern);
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

  return (
    <aside className="w-[320px] shrink-0 h-full bg-white border-l border-slate-200/90 flex flex-col z-20 shadow-[-4px_0_20px_-10px_rgba(15,23,42,0.06)]">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: plugin.meta.tintBg }}
          >
            <ComponentIcon
              name={plugin.meta.icon}
              className="w-4 h-4"
              style={{ color: plugin.meta.accentColor }}
            />
          </div>
          <div className="min-w-0">
            <input
              type="text"
              value={node.label}
              onChange={(e) => updateNodeLabel(node.id, e.target.value)}
              className="text-sm font-semibold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-200 focus:border-indigo-500 focus:outline-none w-full truncate"
            />
            <div className="text-[11px] text-slate-400">{plugin.meta.name}</div>
          </div>
        </div>
        <button
          onClick={() => selectNode(null)}
          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          title="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {metrics?.failureReason && (
          <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3 flex items-start gap-2">
            <OctagonX className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="text-xs text-rose-900 leading-snug">
              <div className="font-semibold text-rose-700">Needs Attention</div>
              <p className="mt-0.5">{metrics.failureReason}</p>
            </div>
          </div>
        )}

        {/* 1. Traffic / Scaling Controls (Unit BEFORE Volume, Dual Read/Write Bar!) */}
        <div className="space-y-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {node.type === 'traffic' ? 'Traffic Setup' : 'Capacity & Scaling'}
          </div>
          {plugin.fields.map((field) => (
            <FieldControl
              key={field.key}
              field={field}
              value={node.config[field.key] ?? plugin.defaultConfig[field.key]}
              onChange={(next) => updateNodeConfig(node.id, { [field.key]: next })}
            />
          ))}
        </div>

        {/* 2. Pattern / Role */}
        <div className="space-y-1.5 pt-2 border-t border-slate-100">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Pattern / Role
          </label>
          <select
            value={node.pattern || plugin.meta.defaultPattern}
            onChange={(e) => updateNodePattern(node.id, e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            {plugin.meta.patterns.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        {/* 3. Component Notes (with Expose-on-Canvas & Pop-Out Sticky controls!) */}
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Feather className="w-3 h-3 text-amber-600" />
              <span>Notes</span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => toggleNodeNoteOnCanvas(node.id)}
                className={`p-1 rounded-md border text-[10px] transition cursor-pointer ${
                  showNoteOnCanvas
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}
                title={showNoteOnCanvas ? 'Visible on canvas (click to hide)' : 'Hidden on canvas (click to show)'}
              >
                {showNoteOnCanvas ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              </button>

              <button
                type="button"
                onClick={() => popOutNodeNoteToSticky(node.id)}
                className="flex items-center gap-0.5 px-1.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-amber-50 hover:border-amber-300 text-[10px] font-medium text-slate-600 hover:text-amber-900 transition cursor-pointer"
                title="Detach note into a ClickUp-style Sticky Note on the canvas"
              >
                Sticky
                <ArrowUpRight className="w-3 h-3" />
              </button>

              <div className="flex items-center bg-slate-100/90 p-0.5 rounded-md border border-slate-200/60">
                {NOTE_FONTS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setNotesFont(f.id)}
                    className={`px-1.5 py-0.5 rounded text-[10px] transition cursor-pointer ${
                      notesFont === f.id
                        ? 'bg-white text-slate-900 font-medium shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <textarea
            rows={4}
            value={node.notes ?? ''}
            onChange={(e) => updateNodeNotes(node.id, e.target.value)}
            placeholder="Write a note..."
            className={`w-full rounded-xl border border-amber-200/70 bg-[#FFFEFA] focus:bg-white px-3 py-2.5 text-slate-800 placeholder:text-slate-400/70 resize-y focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 transition ${NOTE_FONT_CLASS[notesFont]}`}
          />
        </div>
      </div>

      {/* Footer Actions */}
      <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2">
        <button
          onClick={() => toggleNodeDown(node.id)}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
            node.isDown
              ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
              : 'bg-white text-slate-600 border-slate-200 hover:border-rose-300 hover:text-rose-600'
          }`}
        >
          {node.isDown ? <Power className="w-3.5 h-3.5" /> : <PowerOff className="w-3.5 h-3.5" />}
          {node.isDown ? 'Bring Online' : 'Pause'}
        </button>

        <div className="flex items-center gap-1">
          <button
            onClick={() => duplicateNode(node.id)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-white border border-transparent hover:border-slate-200 transition cursor-pointer"
            title="Duplicate"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => removeNode(node.id)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition cursor-pointer"
            title="Delete"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
