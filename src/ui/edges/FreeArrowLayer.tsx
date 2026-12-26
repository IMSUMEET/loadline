import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import {
  getSmoothStepPath,
  getStraightPath,
  useNodes,
  useReactFlow,
  useViewport,
  type Node,
} from '@xyflow/react';
import {
  formatTrafficRate,
  type EdgeKind,
  type EdgeMarkerType,
  type EdgePathType,
  type EdgeStrokeStyle,
  type NotesFont,
  type SystemEdge,
} from '../../engine';
import { useAppStore } from '../../store/useAppStore';
import { isPointInsideNode, resolveArrowEndpoints } from './floatingEdgeMath';

const FONT_CLASS: Record<NotesFont, string> = {
  hand: 'notes-font-hand !text-[11.5px] !leading-none',
  sans: 'text-[9.5px] font-medium leading-none',
  mono: 'font-mono-num text-[9px] font-medium leading-none',
};

/**
 * Natural silky-smooth S-curve aligned to the primary travel axis between start and end.
 * Never kinks sharply downward/upward into diagonal shape edges!
 */
function buildNaturalCurvePath(
  sx: number,
  sy: number,
  tx: number,
  ty: number
): [string, number, number] {
  const dx = tx - sx;
  const dy = ty - sy;
  const horizontal = Math.abs(dx) >= Math.abs(dy);

  const c1x = horizontal ? sx + dx * 0.45 : sx;
  const c1y = horizontal ? sy : sy + dy * 0.45;
  const c2x = horizontal ? tx - dx * 0.45 : tx;
  const c2y = horizontal ? ty : ty - dy * 0.45;

  const d = `M ${sx} ${sy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tx} ${ty}`;
  // Exact cubic Bezier midpoint at t = 0.5
  const mx = 0.125 * sx + 0.375 * c1x + 0.375 * c2x + 0.125 * tx;
  const my = 0.125 * sy + 0.375 * c1y + 0.375 * c2y + 0.125 * ty;
  return [d, mx, my];
}

/**
 * ClickUp / Excalidraw-grade Freeform Arrow Layer:
 * - Supports Node→Node, Node→Free Space, Free Space→Node, and Free→Free arrows!
 * - Real-time 60fps draggable hook dots positioned with exact left/top (ZERO hover teleport bug!).
 * - Dragging a hook dot away from a component detaches it freely anywhere on the canvas;
 *   dragging over any component/shape hooks onto it cleanly in real time!
 */
export function FreeArrowLayer() {
  const viewport = useViewport();
  const rfNodes = useNodes();
  const { screenToFlowPosition, getNodes } = useReactFlow();

  const edges = useAppStore((s) => s.edges);
  const selectedEdgeId = useAppStore((s) => s.selectedEdgeId);
  const editingEdgeId = useAppStore((s) => s.editingEdgeId);
  const edgeFlows = useAppStore((s) => s.simulation.edgeFlows);
  const displayUnit = useAppStore((s) => s.simulation.summary.displayUnit);

  const selectEdge = useAppStore((s) => s.selectEdge);
  const setEditingEdgeId = useAppStore((s) => s.setEditingEdgeId);
  const updateEdge = useAppStore((s) => s.updateEdge);

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editingEdgeId) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editingEdgeId]);

  const nodeMap = new Map<string, Node>(rfNodes.map((n) => [n.id, n]));

  const hitTestNodeAtClient = (clientX: number, clientY: number, excludeId?: string) => {
    const pt = screenToFlowPosition({ x: clientX, y: clientY });
    const allNodes = getNodes();
    for (let i = allNodes.length - 1; i >= 0; i--) {
      const n = allNodes[i];
      if (n.id === excludeId) continue;
      const pad = n.type === 'systemComponent' ? 14 : 4;
      if (isPointInsideNode(pt, n, pad)) {
        const w =
          n.measured?.width ??
          (typeof n.width === 'number' ? n.width : n.type === 'systemComponent' ? 196 : 160);
        const h =
          n.measured?.height ??
          (typeof n.height === 'number' ? n.height : n.type === 'systemComponent' ? 170 : 110);
        const rx = Math.min(1, Math.max(0, (pt.x - n.position.x) / (w || 1)));
        const ry = Math.min(1, Math.max(0, (pt.y - n.position.y) / (h || 1)));
        return { nodeId: n.id, anchor: { rx, ry }, flowPt: pt };
      }
    }
    return { nodeId: undefined, anchor: undefined, flowPt: pt };
  };

  /** Real-time 60fps hook dragging: detach freely to anywhere on canvas OR snap onto any node! */
  const startHookDrag =
    (edge: SystemEdge, end: 'source' | 'target') => (e: React.PointerEvent) => {
      e.stopPropagation();
      e.preventDefault();

      const otherEndId = end === 'source' ? edge.target : edge.source;
      const prevEndId = end === 'source' ? edge.source : edge.target;

      const applyAt = (clientX: number, clientY: number, shouldPersist: boolean) => {
        const hit = hitTestNodeAtClient(clientX, clientY, otherEndId);
        const sysNodes = useAppStore.getState().nodes;
        const nextSource = end === 'source' ? hit.nodeId : edge.source;
        const nextTarget = end === 'target' ? hit.nodeId : edge.target;
        const bothSystem = Boolean(
          nextSource &&
            nextTarget &&
            sysNodes.some((n) => n.id === nextSource) &&
            sysNodes.some((n) => n.id === nextTarget)
        );
        // Auto-upgrade to live Traffic when snapping an arrow so both ends connect to System Components!
        const autoTrafficPatch: Partial<SystemEdge> =
          bothSystem && hit.nodeId !== prevEndId ? { kind: 'traffic' } : {};

        if (end === 'source') {
          if (hit.nodeId && hit.anchor) {
            updateEdge(
              edge.id,
              {
                source: hit.nodeId,
                sourceAnchor: hit.anchor,
                sourcePoint: undefined,
                ...autoTrafficPatch,
              },
              shouldPersist
            );
          } else {
            updateEdge(
              edge.id,
              { source: undefined, sourceAnchor: undefined, sourcePoint: hit.flowPt },
              shouldPersist
            );
          }
        } else {
          if (hit.nodeId && hit.anchor) {
            updateEdge(
              edge.id,
              {
                target: hit.nodeId,
                targetAnchor: hit.anchor,
                targetPoint: undefined,
                ...autoTrafficPatch,
              },
              shouldPersist
            );
          } else {
            updateEdge(
              edge.id,
              { target: undefined, targetAnchor: undefined, targetPoint: hit.flowPt },
              shouldPersist
            );
          }
        }
      };

      const onMove = (ev: PointerEvent) => applyAt(ev.clientX, ev.clientY, false);
      const onUp = (ev: PointerEvent) => {
        applyAt(ev.clientX, ev.clientY, true);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };

  /** Real-time 60fps 3rd middle curve dot dragging: bend arrow smoothly right under your cursor! */
  const startMidDrag =
    (edge: SystemEdge, rawMid: { x: number; y: number }) => (e: React.PointerEvent) => {
      e.stopPropagation();
      e.preventDefault();

      const applyAt = (clientX: number, clientY: number, shouldPersist: boolean) => {
        const pt = screenToFlowPosition({ x: clientX, y: clientY });
        const ox = pt.x - rawMid.x;
        const oy = pt.y - rawMid.y;
        const snapFlat = Math.hypot(ox, oy) < 4;

        const nextPathType: EdgePathType =
          edge.pathType === 'smoothstep'
            ? 'smoothstep'
            : snapFlat && edge.pathType === 'straight'
              ? 'straight'
              : 'bezier';

        updateEdge(
          edge.id,
          {
            pathType: nextPathType,
            curveOffset: snapFlat ? undefined : { x: ox, y: oy },
          },
          shouldPersist
        );
      };

      const onMove = (ev: PointerEvent) => applyAt(ev.clientX, ev.clientY, false);
      const onUp = (ev: PointerEvent) => {
        applyAt(ev.clientX, ev.clientY, true);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };

  if (edges.length === 0) return null;

  // Pre-compute rendered arrow geometry in flow space
  const rendered = edges
    .map((edge) => {
      const sourceNode = edge.source ? nodeMap.get(edge.source) : undefined;
      const targetNode = edge.target ? nodeMap.get(edge.target) : undefined;

      const resolved = resolveArrowEndpoints({
        sourceNode,
        sourceAnchor: edge.sourceAnchor,
        sourcePoint: edge.sourcePoint,
        targetNode,
        targetAnchor: edge.targetAnchor,
        targetPoint: edge.targetPoint,
        curveOffset: edge.curveOffset,
      });
      if (!resolved) return null;

      const kind: EdgeKind = edge.kind ?? 'traffic';
      const pathType: EdgePathType = edge.pathType ?? 'straight';
      const strokeStyle: EdgeStrokeStyle = edge.strokeStyle ?? 'solid';
      const marker: EdgeMarkerType = edge.marker ?? 'arrow';
      const baseColor = edge.color ?? '#334155';
      const baseWidth = edge.strokeWidth ?? 2;
      const labelFont: NotesFont = edge.labelFont ?? 'hand';

      const ox = edge.curveOffset?.x ?? 0;
      const oy = edge.curveOffset?.y ?? 0;
      const hasCustomCurve = Math.hypot(ox, oy) > 1.5;

      let edgePath: string;
      let labelX: number;
      let labelY: number;
      let midHandleX: number;
      let midHandleY: number;

      if (pathType === 'smoothstep') {
        const [d, lx, ly] = getSmoothStepPath({
          sourceX: resolved.sx,
          sourceY: resolved.sy,
          sourcePosition: resolved.sourcePos,
          targetX: resolved.tx,
          targetY: resolved.ty,
          targetPosition: resolved.targetPos,
          borderRadius: 16,
          centerX: hasCustomCurve ? resolved.rawMid.x + ox : undefined,
          centerY: hasCustomCurve ? resolved.rawMid.y + oy : undefined,
        });
        edgePath = d;
        labelX = lx;
        labelY = ly;
        midHandleX = hasCustomCurve ? resolved.rawMid.x + ox : lx;
        midHandleY = hasCustomCurve ? resolved.rawMid.y + oy : ly;
      } else if (hasCustomCurve) {
        // Exact Quadratic Bezier passing directly through M = rawMid + curveOffset at t = 0.5!
        const mx = resolved.rawMid.x + ox;
        const my = resolved.rawMid.y + oy;
        const edgeMidX = (resolved.sx + resolved.tx) / 2;
        const edgeMidY = (resolved.sy + resolved.ty) / 2;
        const cx = 2 * mx - edgeMidX;
        const cy = 2 * my - edgeMidY;
        edgePath = `M ${resolved.sx} ${resolved.sy} Q ${cx} ${cy} ${resolved.tx} ${resolved.ty}`;
        labelX = mx;
        labelY = my;
        midHandleX = mx;
        midHandleY = my;
      } else if (pathType === 'straight') {
        const [d, lx, ly] = getStraightPath({
          sourceX: resolved.sx,
          sourceY: resolved.sy,
          targetX: resolved.tx,
          targetY: resolved.ty,
        });
        edgePath = d;
        labelX = lx;
        labelY = ly;
        midHandleX = lx;
        midHandleY = ly;
      } else {
        const [d, lx, ly] = buildNaturalCurvePath(
          resolved.sx,
          resolved.sy,
          resolved.tx,
          resolved.ty
        );
        edgePath = d;
        labelX = lx;
        labelY = ly;
        midHandleX = lx;
        midHandleY = ly;
      }

      const flow = edgeFlows[edge.id];
      const status = kind === 'traffic' ? (flow?.status ?? 'idle') : 'idle';
      const totalRps = kind === 'traffic' ? (flow?.totalRps ?? 0) : 0;
      const isNoFlow = kind === 'traffic' && totalRps <= 0.01;
      const selected = edge.id === selectedEdgeId;

      const strokeColor =
        status === 'failed'
          ? '#e11d48'
          : status === 'critical'
            ? '#f43f5e'
            : baseColor;

      const dashArray =
        status === 'failed'
          ? '6 4'
          : isNoFlow
            ? '5 4'
            : strokeStyle === 'dashed'
              ? '7 5'
              : strokeStyle === 'dotted'
                ? '2 4'
                : undefined;

      return {
        edge,
        resolved,
        edgePath,
        labelX,
        labelY,
        midHandleX,
        midHandleY,
        kind,
        marker,
        baseWidth,
        labelFont,
        status,
        totalRps,
        isNoFlow,
        selected,
        strokeColor,
        dashArray,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <>
      {/* 1. Viewport-synced SVG Arrow Layer (pointer-events only on hit paths!) */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
        style={{ zIndex: 5 }}
      >
        <g transform={`translate(${viewport.x}, ${viewport.y}) scale(${viewport.zoom})`}>
          <defs>
            {rendered.map(({ edge, marker, strokeColor }) => {
              const safeId = edge.id.replace(/[^a-zA-Z0-9_-]/g, '');
              return (
                <g key={safeId}>
                  {(marker === 'arrow' || marker === 'both') && (
                    <marker
                      id={`fa-end-${safeId}`}
                      viewBox="0 0 12 12"
                      refX="10"
                      refY="6"
                      markerWidth="9"
                      markerHeight="9"
                      orient="auto"
                      markerUnits="userSpaceOnUse"
                    >
                      <path
                        d="M 2 2 L 10 6 L 2 10"
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </marker>
                  )}
                  {marker === 'both' && (
                    <marker
                      id={`fa-start-${safeId}`}
                      viewBox="0 0 12 12"
                      refX="2"
                      refY="6"
                      markerWidth="9"
                      markerHeight="9"
                      orient="auto"
                      markerUnits="userSpaceOnUse"
                    >
                      <path
                        d="M 10 2 L 2 6 L 10 10"
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </marker>
                  )}
                </g>
              );
            })}
          </defs>

          {rendered.map(
            ({ edge, resolved, edgePath, kind, marker, baseWidth, isNoFlow, selected, strokeColor, dashArray }) => {
              const safeId = edge.id.replace(/[^a-zA-Z0-9_-]/g, '');
              return (
                <g key={edge.id}>
                  {/* Subtle dashed interior hook guides when selected & attached */}
                  {selected && resolved.sourceHooked && (
                    <line
                      x1={resolved.sourceAnchorPt.x}
                      y1={resolved.sourceAnchorPt.y}
                      x2={resolved.sx}
                      y2={resolved.sy}
                      stroke="#94a3b8"
                      strokeWidth="1.4"
                      strokeDasharray="4 4"
                    />
                  )}
                  {selected && resolved.targetHooked && (
                    <line
                      x1={resolved.tx}
                      y1={resolved.ty}
                      x2={resolved.targetAnchorPt.x}
                      y2={resolved.targetAnchorPt.y}
                      stroke="#94a3b8"
                      strokeWidth="1.4"
                      strokeDasharray="4 4"
                    />
                  )}

                  {/* Soft translucent selection halo behind the arrow so its real color stays 100% visible! */}
                  {selected && (
                    <path
                      d={edgePath}
                      fill="none"
                      stroke="#3b82f6"
                      strokeOpacity={0.22}
                      strokeWidth={baseWidth + 7}
                      strokeLinecap="round"
                    />
                  )}

                  {/* Visible crisp arrow stopping cleanly at true shape edge (or exact free point) */}
                  <path
                    d={edgePath}
                    fill="none"
                    stroke={strokeColor}
                    strokeOpacity={isNoFlow ? 0.55 : 1}
                    strokeWidth={baseWidth}
                    strokeDasharray={dashArray}
                    strokeLinecap="round"
                    markerEnd={marker === 'arrow' || marker === 'both' ? `url(#fa-end-${safeId})` : undefined}
                    markerStart={marker === 'both' ? `url(#fa-start-${safeId})` : undefined}
                  />

                  {/* Generous 20px invisible hit target for 1-click select & double-click label */}
                  <path
                    d={edgePath}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={20}
                    style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      selectEdge(edge.id);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      selectEdge(edge.id);
                      setEditingEdgeId(edge.id);
                    }}
                  />

                  {/* Particle overlay hook path ONLY on Traffic arrows */}
                  {kind === 'traffic' && (
                    <path
                      d={edgePath}
                      fill="none"
                      stroke="none"
                      data-loadline-edge={edge.id}
                    />
                  )}
                </g>
              );
            }
          )}
        </g>
      </svg>

      {/* 2. Top HTML Interactive Layer (Hook Dots + Arrow Labels) — renders ABOVE all nodes! */}
      <div
        className="absolute inset-0 pointer-events-none overflow-hidden"
        style={{ zIndex: 18 }}
      >
        {rendered.map(({ edge, resolved, labelX, labelY, midHandleX, midHandleY, kind, labelFont, status, totalRps, isNoFlow, selected }) => {
          const isEditing = editingEdgeId === edge.id;
          const userLabel = edge.label ?? '';

          // Convert flow coords -> exact screen coords (NO CSS transform conflict on hover!)
          const srcScreenX = resolved.sourceAnchorPt.x * viewport.zoom + viewport.x;
          const srcScreenY = resolved.sourceAnchorPt.y * viewport.zoom + viewport.y;
          const tgtScreenX = resolved.targetAnchorPt.x * viewport.zoom + viewport.x;
          const tgtScreenY = resolved.targetAnchorPt.y * viewport.zoom + viewport.y;
          const midScreenX = midHandleX * viewport.zoom + viewport.x;
          const midScreenY = midHandleY * viewport.zoom + viewport.y;
          const lblScreenX = labelX * viewport.zoom + viewport.x;
          const lblScreenY = labelY * viewport.zoom + viewport.y;
          const hasLabelPill = Boolean(userLabel.trim() || kind === 'traffic');

          return (
            <div key={edge.id}>
              {/* Rock-solid, non-jumping 60fps draggable Start, End, and 3rd Middle Curve Dot */}
              {selected && (
                <>
                  <div
                    onPointerDown={startHookDrag(edge, 'source')}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                    }}
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      position: 'absolute',
                      left: srcScreenX - 12,
                      top: srcScreenY - 12,
                      width: 24,
                      height: 24,
                      pointerEvents: 'auto',
                    }}
                    className="nodrag nopan flex items-center justify-center cursor-grab active:cursor-grabbing group"
                  >
                    <div className="w-3.5 h-3.5 rounded-full bg-white border-2 border-blue-600 shadow-sm group-hover:bg-blue-50 group-hover:ring-4 group-hover:ring-blue-500/20" />
                  </div>

                  {/* 3rd Middle Dot — drag to bend curve freely, double-click to straighten! */}
                  {!isEditing && (
                    <div
                      onPointerDown={startMidDrag(edge, resolved.rawMid)}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                      }}
                      onClick={(e) => e.stopPropagation()}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        updateEdge(edge.id, { curveOffset: undefined });
                      }}
                      style={{
                        position: 'absolute',
                        left: midScreenX - 12,
                        top: midScreenY - 12,
                        width: 24,
                        height: 24,
                        pointerEvents: 'auto',
                      }}
                      className="nodrag nopan flex items-center justify-center cursor-move group"
                      title="Drag to bend arrow (double-click to reset)"
                    >
                      <div className="w-3 h-3 rounded-full bg-blue-600 border-2 border-white shadow-sm ring-1 ring-blue-600/35 group-hover:ring-4 group-hover:ring-blue-500/25" />
                    </div>
                  )}

                  <div
                    onPointerDown={startHookDrag(edge, 'target')}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                    }}
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      position: 'absolute',
                      left: tgtScreenX - 12,
                      top: tgtScreenY - 12,
                      width: 24,
                      height: 24,
                      pointerEvents: 'auto',
                    }}
                    className="nodrag nopan flex items-center justify-center cursor-grab active:cursor-grabbing group"
                  >
                    <div className="w-3.5 h-3.5 rounded-full bg-white border-2 border-blue-600 shadow-sm group-hover:bg-blue-50 group-hover:ring-4 group-hover:ring-blue-500/20" />
                  </div>
                </>
              )}

              {/* Label (scales smoothly with canvas zoom so it NEVER looks huge when zoomed out!) */}
              {(isEditing || hasLabelPill) && (
                <div
                  style={{
                    position: 'absolute',
                    left: lblScreenX,
                    top: selected && !isEditing ? lblScreenY - 18 : lblScreenY,
                    transform: isEditing
                      ? 'translate(-50%, -50%)'
                      : `translate(-50%, -50%) scale(${viewport.zoom})`,
                    transformOrigin: 'center center',
                    pointerEvents: 'auto',
                  }}
                >
                  {isEditing ? (
                    <input
                      ref={inputRef}
                      type="text"
                      value={userLabel}
                      onChange={(e) => updateEdge(edge.id, { label: e.target.value })}
                      onBlur={() => setEditingEdgeId(null)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Escape') setEditingEdgeId(null);
                      }}
                      placeholder="Write on arrow..."
                      className={`min-w-[96px] max-w-[200px] text-center px-2 py-0.5 rounded-md bg-white border-2 border-blue-500 text-slate-900 shadow-md focus:outline-none ${FONT_CLASS[labelFont]}`}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        selectEdge(edge.id);
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        selectEdge(edge.id);
                        setEditingEdgeId(edge.id);
                      }}
                      className={`px-1.5 py-0.5 rounded-full border shadow-2xs transition cursor-pointer flex items-center gap-1 whitespace-nowrap ${
                        selected
                          ? 'bg-white border-blue-500 text-slate-900 ring-2 ring-blue-500/20'
                          : status === 'failed'
                            ? 'bg-rose-600 border-rose-700 text-white'
                            : isNoFlow
                              ? 'bg-rose-50/95 border-rose-300/90 text-rose-700 hover:border-rose-400'
                              : 'bg-[#F8FAFC]/95 border-slate-200/80 text-slate-700 hover:border-blue-300'
                      }`}
                      title={
                        isNoFlow
                          ? 'No live traffic flow — connect from a live System Component (or switch to a normal Arrow)'
                          : undefined
                      }
                    >
                      {kind === 'traffic' && edge.routePath?.trim() ? (
                        <span
                          className="px-1 py-px rounded text-white text-[8px] font-mono-num font-bold leading-none"
                          style={{
                            backgroundColor:
                              edgeFlows[edge.id]?.routes?.length === 1 &&
                              edgeFlows[edge.id].routes![0].color
                                ? edgeFlows[edge.id].routes![0].color
                                : edgeFlows[edge.id] &&
                                    edgeFlows[edge.id].writeRps > 0.01 &&
                                    edgeFlows[edge.id].readRps <= 0.01
                                  ? '#059669'
                                  : edgeFlows[edge.id] &&
                                      edgeFlows[edge.id].readRps > 0.01 &&
                                      edgeFlows[edge.id].writeRps <= 0.01
                                    ? '#0284c7'
                                    : '#7c3aed',
                          }}
                        >
                          {edge.routePath.trim()}
                        </span>
                      ) : (
                        <>
                          {kind === 'traffic' && edge.trafficFilter === 'read' && (
                            <span className="px-1 py-px rounded bg-sky-600 text-white text-[8px] font-bold leading-none">
                              R
                            </span>
                          )}
                          {kind === 'traffic' && edge.trafficFilter === 'write' && (
                            <span className="px-1 py-px rounded bg-emerald-600 text-white text-[8px] font-bold leading-none">
                              W
                            </span>
                          )}
                        </>
                      )}
                      {kind === 'traffic' && (edge.trafficWeight ?? 1) > 1 && (
                        <span className="px-1 py-px rounded bg-slate-200 text-slate-700 text-[8px] font-mono-num font-bold leading-none">
                          {edge.trafficWeight}×
                        </span>
                      )}
                      {userLabel.trim() && <span className={FONT_CLASS[labelFont]}>{userLabel}</span>}
                      {kind === 'traffic' && totalRps > 0.01 && (
                        <span
                          className={`text-[8.5px] font-mono-num leading-none ${
                            status === 'failed' ? 'text-white/90' : 'text-slate-400'
                          }`}
                        >
                          {formatTrafficRate(totalRps, displayUnit, false)}
                        </span>
                      )}
                      {isNoFlow && (
                        <span className="inline-flex items-center gap-0.5 text-[8.5px] font-semibold text-rose-600 leading-none">
                          <span className="inline-flex items-center justify-center w-3 h-3 rounded-full bg-rose-500 text-white">
                            <X className="w-2 h-2 stroke-[3]" />
                          </span>
                          No flow
                        </span>
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
