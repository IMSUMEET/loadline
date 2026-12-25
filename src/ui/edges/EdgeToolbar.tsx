import { useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  ArrowRight,
  CornerDownRight,
  Minus,
  Spline,
  Trash2,
  TrendingUp,
  Type,
} from 'lucide-react';
import type {
  EdgeKind,
  EdgeMarkerType,
  EdgePathType,
  EdgeStrokeStyle,
  NotesFont,
} from '../../engine';
import { useAppStore } from '../../store/useAppStore';
import { ColorPickerDropdown } from '../nodes/TextFormatControls';

const EDGE_COLOR_OPTIONS = [
  { id: '#334155', swatch: '#334155', label: 'Slate' },
  { id: '#2563eb', swatch: '#2563eb', label: 'Blue' },
  { id: '#ea580c', swatch: '#ea580c', label: 'Orange' },
  { id: '#059669', swatch: '#059669', label: 'Emerald' },
  { id: '#7c3aed', swatch: '#7c3aed', label: 'Violet' },
  { id: '#e11d48', swatch: '#e11d48', label: 'Rose' },
  { id: '#d97706', swatch: '#d97706', label: 'Amber' },
  { id: '#0f172a', swatch: '#0f172a', label: 'Ink' },
];

const WIDTHS = [
  { label: 'S', value: 1.6 },
  { label: 'M', value: 2.3 },
  { label: 'L', value: 3.4 },
];

const FONTS: { id: NotesFont; label: string }[] = [
  { id: 'hand', label: 'Hand' },
  { id: 'sans', label: 'Sans' },
  { id: 'mono', label: 'Mono' },
];

/**
 * ClickUp-inspired floating contextual arrow toolbar.
 * Automatically hides when actively writing directly on the arrow!
 */
export function EdgeToolbar() {
  const [colorOpen, setColorOpen] = useState(false);
  const selectedEdgeId = useAppStore((s) => s.selectedEdgeId);
  const editingEdgeId = useAppStore((s) => s.editingEdgeId);
  const edge = useAppStore((s) => s.edges.find((e) => e.id === s.selectedEdgeId) ?? null);
  const updateEdge = useAppStore((s) => s.updateEdge);
  const removeEdge = useAppStore((s) => s.removeEdge);
  const setEditingEdgeId = useAppStore((s) => s.setEditingEdgeId);

  if (!selectedEdgeId || !edge || editingEdgeId === edge.id) return null;

  const kind: EdgeKind = edge.kind ?? 'traffic';
  const pathType: EdgePathType = edge.pathType ?? 'smoothstep';
  const strokeStyle: EdgeStrokeStyle = edge.strokeStyle ?? 'solid';
  const marker: EdgeMarkerType = edge.marker ?? 'arrow';
  const color = edge.color ?? '#334155';
  const strokeWidth = edge.strokeWidth ?? 2;
  const labelFont: NotesFont = edge.labelFont ?? 'hand';

  return (
    <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 bg-white/98 backdrop-blur-md border border-slate-200/95 rounded-2xl px-2.5 py-1.5 shadow-[0_8px_30px_-6px_rgba(15,23,42,0.16)] flex-wrap max-w-[95vw]">
      {/* Arrow vs Live Traffic Flow */}
      <div className="flex items-center bg-slate-100 p-0.5 rounded-lg">
        <button
          type="button"
          onClick={() => updateEdge(edge.id, { kind: 'normal' })}
          className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
            kind === 'normal' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <ArrowRight className="w-3 h-3" />
          Arrow
        </button>
        <button
          type="button"
          onClick={() => updateEdge(edge.id, { kind: 'traffic' })}
          className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
            kind === 'traffic' ? 'bg-sky-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Activity className="w-3 h-3" />
          Traffic
        </button>
      </div>

      <div className="w-px h-5 bg-slate-200" />

      {/* Write text on arrow (matching ClickUp T+ button) */}
      <button
        type="button"
        onClick={() => setEditingEdgeId(edge.id)}
        className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-700 hover:bg-slate-100 transition cursor-pointer"
        title="Write label on arrow (or double-click arrow)"
      >
        <Type className="w-3.5 h-3.5" />
        <span>Text</span>
      </button>

      <div className="flex items-center bg-slate-100 p-0.5 rounded-md">
        {FONTS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => updateEdge(edge.id, { labelFont: f.id })}
            className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
              labelFont === f.id ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-500'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="w-px h-5 bg-slate-200" />

      {/* Bend: Curved / Elbow / Straight */}
      <div className="flex items-center gap-0.5">
        {(
          [
            { id: 'bezier', icon: Spline, title: 'Curved' },
            { id: 'smoothstep', icon: CornerDownRight, title: 'Elbow' },
            { id: 'straight', icon: TrendingUp, title: 'Straight' },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => updateEdge(edge.id, { pathType: item.id, curveOffset: undefined })}
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                pathType === item.id
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
              }`}
              title={item.title}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          );
        })}
      </div>

      <div className="w-px h-5 bg-slate-200" />

      {/* Line Style */}
      <div className="flex items-center gap-0.5">
        {(
          [
            { id: 'solid', label: 'Solid', dash: undefined },
            { id: 'dashed', label: 'Dashed', dash: '4 3' },
            { id: 'dotted', label: 'Dotted', dash: '1.5 3' },
          ] as const
        ).map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => updateEdge(edge.id, { strokeStyle: s.id })}
            className={`px-1.5 py-1.5 rounded-lg transition cursor-pointer ${
              strokeStyle === s.id
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
            }`}
            title={s.label}
          >
            <svg viewBox="0 0 20 6" className="w-4 h-1.5">
              <line
                x1="1"
                y1="3"
                x2="19"
                y2="3"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeDasharray={s.dash}
                strokeLinecap="round"
              />
            </svg>
          </button>
        ))}
      </div>

      <div className="w-px h-5 bg-slate-200" />

      {/* Arrowheads */}
      <div className="flex items-center gap-0.5">
        {(
          [
            { id: 'arrow', icon: ArrowRight, title: 'Arrow' },
            { id: 'both', icon: ArrowLeftRight, title: 'Both Ends' },
            { id: 'none', icon: Minus, title: 'Line Only' },
          ] as const
        ).map((m) => {
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => updateEdge(edge.id, { marker: m.id })}
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                marker === m.id
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
              }`}
              title={m.title}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          );
        })}
      </div>

      <div className="w-px h-5 bg-slate-200" />

      {/* Scalable Arrow Color Dropdown */}
      <ColorPickerDropdown
        value={color}
        currentSwatch={color}
        options={EDGE_COLOR_OPTIONS}
        isOpen={colorOpen}
        onToggle={() => setColorOpen((o) => !o)}
        onSelect={(nextColor) => {
          updateEdge(edge.id, { color: nextColor });
          setColorOpen(false);
        }}
        title="Arrow Color"
      />

      <div className="w-px h-5 bg-slate-200" />

      {/* Stroke Width */}
      <div className="flex items-center gap-0.5">
        {WIDTHS.map((w) => (
          <button
            key={w.label}
            type="button"
            onClick={() => updateEdge(edge.id, { strokeWidth: w.value })}
            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
              Math.abs(strokeWidth - w.value) < 0.4
                ? 'bg-slate-900 text-white'
                : 'text-slate-500 hover:bg-slate-100'
            }`}
          >
            {w.label}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={() => removeEdge(edge.id)}
        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
        title="Delete arrow"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
