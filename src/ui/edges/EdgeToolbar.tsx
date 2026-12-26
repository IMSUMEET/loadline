import { useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronDown,
  CornerDownRight,
  Minus,
  Route,
  Spline,
  Trash2,
  TrendingUp,
  Type,
} from 'lucide-react';
import {
  getSystemAvailableRoutes,
  isWriteMethod,
  normalizeEndpointPath,
  resolveEndpointColor,
  type EdgeKind,
  type EdgeMarkerType,
  type EdgePathType,
  type EdgeStrokeStyle,
  type EdgeTrafficFilter,
  type NotesFont,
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

function parseRouteList(raw?: string): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * ClickUp-inspired floating contextual arrow toolbar.
 * Traffic arrows feature ONE unified Route checklist (zero duplication!) with Select All & 1-click "only":
 * - Standard mode: Reads & Writes checkboxes
 * - Custom URL mode (when Users Developer Options adds URLs): exact live System URLs checklist!
 */
export function EdgeToolbar() {
  const [colorOpen, setColorOpen] = useState(false);
  const [routeOpen, setRouteOpen] = useState(false);

  const selectedEdgeId = useAppStore((s) => s.selectedEdgeId);
  const editingEdgeId = useAppStore((s) => s.editingEdgeId);
  const edge = useAppStore((s) => s.edges.find((e) => e.id === s.selectedEdgeId) ?? null);
  const nodes = useAppStore((s) => s.nodes);
  const updateEdge = useAppStore((s) => s.updateEdge);
  const removeEdge = useAppStore((s) => s.removeEdge);
  const setEditingEdgeId = useAppStore((s) => s.setEditingEdgeId);

  if (!selectedEdgeId || !edge || editingEdgeId === edge.id) return null;

  const kind: EdgeKind = edge.kind ?? 'traffic';
  const trafficFilter: EdgeTrafficFilter = edge.trafficFilter ?? 'all';
  const trafficWeight = Math.max(1, Math.round(Number(edge.trafficWeight ?? 1)));
  const pathType: EdgePathType = edge.pathType ?? 'smoothstep';
  const strokeStyle: EdgeStrokeStyle = edge.strokeStyle ?? 'solid';
  const marker: EdgeMarkerType = edge.marker ?? 'arrow';
  const color = edge.color ?? '#334155';
  const strokeWidth = edge.strokeWidth ?? 2;
  const labelFont: NotesFont = edge.labelFont ?? 'hand';

  const systemRoutes = getSystemAvailableRoutes(nodes);
  const activeRouteParts = parseRouteList(edge.routePath);
  const isExplicitWildcard =
    activeRouteParts.length === 1 && (activeRouteParts[0] === '*' || activeRouteParts[0] === '/*');

  // Resolve exact checked state for every active system URL (defaulting to GET /read & POST /write — both checked!)
  const isRouteChecked = (path: string, isWrite: boolean): boolean => {
    if (isExplicitWildcard) return true;
    if (activeRouteParts.length > 0) {
      return activeRouteParts.some((p) => p.toLowerCase() === path.toLowerCase());
    }
    if (trafficFilter === 'read') return !isWrite;
    if (trafficFilter === 'write') return isWrite;
    return true; // 'all' -> everything checked!
  };

  const allChecked =
    systemRoutes.length > 0 &&
    systemRoutes.every((ep) => isRouteChecked(ep.path, isWriteMethod(ep.method)));

  const selectAllRoutes = () => {
    updateEdge(edge.id, { trafficFilter: 'all', routePath: '' });
  };

  const toggleUrlRoute = (urlPath: string) => {
    const norm = normalizeEndpointPath(urlPath);
    const currentSelectedPaths = systemRoutes
      .filter((ep) => isRouteChecked(ep.path, isWriteMethod(ep.method)))
      .map((ep) => normalizeEndpointPath(ep.path));

    const key = norm.toLowerCase();
    const exists = currentSelectedPaths.some((p) => p.toLowerCase() === key);
    const nextPaths = exists
      ? currentSelectedPaths.filter((p) => p.toLowerCase() !== key)
      : [...currentSelectedPaths, norm];

    if (nextPaths.length === 0) return; // Keep at least 1 route selected
    // Keep explicit URL lists explicit (only clicking "Select All" sets catch-all All)
    // so newly added URLs like /notifications are strictly flagged as 404 unrouted!
    updateEdge(edge.id, { trafficFilter: 'all', routePath: nextPaths.join(', ') });
  };

  // Compact trigger button label & color
  let routeBtnLabel = 'All';
  let routeBtnTone = 'bg-slate-100 text-slate-800 border-slate-200 hover:bg-slate-200/70';
  let routeBtnCustomBg: string | undefined;
  if (!allChecked) {
    if (activeRouteParts.length === 1 && !isExplicitWildcard) {
      routeBtnLabel = activeRouteParts[0];
      const matchIdx = systemRoutes.findIndex(
        (r) => r.path.toLowerCase() === activeRouteParts[0].toLowerCase()
      );
      routeBtnCustomBg =
        matchIdx >= 0 ? resolveEndpointColor(systemRoutes[matchIdx], matchIdx) : '#7c3aed';
      routeBtnTone = 'text-white border-transparent';
    } else if (activeRouteParts.length > 1) {
      routeBtnLabel = `${activeRouteParts[0]} +${activeRouteParts.length - 1}`;
      routeBtnTone = 'bg-violet-600 text-white border-violet-600 hover:bg-violet-700';
    } else if (trafficFilter === 'read') {
      routeBtnLabel = '/read';
      routeBtnCustomBg = '#0284c7';
      routeBtnTone = 'text-white border-transparent';
    } else if (trafficFilter === 'write') {
      routeBtnLabel = '/write';
      routeBtnCustomBg = '#10b981';
      routeBtnTone = 'text-white border-transparent';
    }
  }

  return (
    <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 bg-white/98 backdrop-blur-md border border-slate-200/95 rounded-2xl px-2.5 py-1.5 shadow-[0_8px_30px_-6px_rgba(15,23,42,0.16)] flex-wrap max-w-[95vw]">
      {/* Arrow vs Live Traffic Flow */}
      <div className="flex items-center bg-slate-100 p-0.5 rounded-lg">
        <button
          type="button"
          onClick={() => {
            setRouteOpen(false);
            updateEdge(edge.id, { kind: 'normal' });
          }}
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

      {/* Unified Dynamic Route Checklist Dropdown (ZERO duplication!) */}
      {kind === 'traffic' && (
        <>
          <div className="w-px h-5 bg-slate-200" />
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setRouteOpen((o) => !o);
                setColorOpen(false);
              }}
              style={routeBtnCustomBg ? { backgroundColor: routeBtnCustomBg } : undefined}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${routeBtnTone}`}
              title="Choose which URL routes flow along this Traffic arrow"
            >
              <Route className="w-3 h-3 shrink-0" />
              <span className="max-w-[116px] truncate font-mono-num">{routeBtnLabel}</span>
              <ChevronDown className="w-3 h-3 opacity-80 shrink-0" />
            </button>

            {routeOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setRouteOpen(false)} />
                <div className="absolute left-0 top-full mt-2 w-[246px] rounded-xl bg-white border border-slate-200 shadow-2xl p-2 z-40 space-y-1.5">
                  {/* Header with 1-click Select All */}
                  <div className="px-1.5 py-0.5 flex items-center justify-between">
                    <span className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400">
                      Routes
                    </span>
                    <button
                      type="button"
                      onClick={selectAllRoutes}
                      disabled={allChecked}
                      className={`text-[10px] font-semibold transition ${
                        allChecked
                          ? 'text-slate-300 cursor-default'
                          : 'text-blue-600 hover:text-blue-700 cursor-pointer'
                      }`}
                    >
                      Select All
                    </button>
                  </div>

                  {/* Single Unified URL Checklist (defaults to GET /read & POST /write — both selected!) */}
                  <div className="max-h-[210px] overflow-y-auto space-y-0.5">
                    {systemRoutes.map((ep, idx) => {
                      const write = isWriteMethod(ep.method);
                      const dotColor = resolveEndpointColor(ep, idx);
                      const checked = isRouteChecked(ep.path, write);
                      const isSoleSelected =
                        !allChecked &&
                        checked &&
                        systemRoutes.filter((r) => isRouteChecked(r.path, isWriteMethod(r.method)))
                          .length === 1;

                      return (
                        <div
                          key={ep.path}
                          className={`group flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg transition ${
                            checked ? 'bg-slate-50/95 text-slate-900' : 'text-slate-500 hover:bg-slate-50'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleUrlRoute(ep.path)}
                            className="flex items-center gap-2 flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition ${
                                checked
                                  ? 'bg-blue-600 border-blue-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </span>
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: dotColor }}
                            />
                            <span
                              className={`px-1 py-px rounded text-[8.5px] font-mono-num font-bold text-white shrink-0 ${
                                write ? 'bg-emerald-600' : 'bg-sky-600'
                              }`}
                            >
                              {ep.method}
                            </span>
                            <span className="text-[11px] font-mono-num font-semibold truncate">
                              {ep.path}
                            </span>
                          </button>

                          {!isSoleSelected && (
                            <button
                              type="button"
                              onClick={() => {
                                updateEdge(edge.id, {
                                  trafficFilter: 'all',
                                  routePath: ep.path,
                                });
                                setRouteOpen(false);
                              }}
                              className="opacity-0 group-hover:opacity-100 px-1.5 py-0.5 rounded text-[9.5px] font-semibold text-blue-600 hover:bg-blue-50 transition cursor-pointer shrink-0"
                            >
                              only
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              updateEdge(edge.id, { trafficWeight: trafficWeight >= 4 ? 1 : trafficWeight + 1 })
            }
            className={`px-1.5 py-1 rounded-lg text-[10.5px] font-mono-num font-bold border transition cursor-pointer ${
              trafficWeight > 1
                ? 'bg-blue-50 border-blue-300 text-blue-700'
                : 'bg-white border-slate-200 text-slate-500 hover:text-slate-800'
            }`}
            title="Relative traffic share weight (click to cycle 1× -> 2× -> 3× -> 4×)"
          >
            {trafficWeight}×
          </button>
        </>
      )}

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
        onToggle={() => {
          setColorOpen((o) => !o);
          setRouteOpen(false);
        }}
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
