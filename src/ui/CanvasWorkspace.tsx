import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  MiniMap,
  ReactFlow,
  SelectionMode,
  useReactFlow,
  type Node,
  type NodeChange,
} from '@xyflow/react';
import type { ComponentType, RelativeAnchor } from '../engine';
import { useAppStore } from '../store/useAppStore';
import { SystemComponentNode, type SystemNodeData } from './nodes/SystemComponentNode';
import { StickyNoteNode, type StickyNoteData } from './nodes/StickyNoteNode';
import { ShapeNode, ShapeSvg, type ShapeNodeData } from './nodes/ShapeNode';
import { TextAnnotationNode, type TextAnnotationData } from './nodes/TextAnnotationNode';
import { FreeArrowLayer } from './edges/FreeArrowLayer';
import { isPointInsideNode } from './edges/floatingEdgeMath';
import { EdgeToolbar } from './edges/EdgeToolbar';
import { ParticleOverlay } from './canvas/ParticleOverlay';
import { ComponentPalette } from './ComponentPalette';
import { StatusPill } from './StatusPill';
import { WhiteboardDock } from './WhiteboardDock';

const NODE_TYPES = {
  systemComponent: SystemComponentNode,
  stickyNote: StickyNoteNode,
  shapeNode: ShapeNode,
  textNode: TextAnnotationNode,
};

interface DrawRect {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
}

interface ArrowDraft {
  sourceId?: string;
  sourceAnchor?: RelativeAnchor;
  sourcePoint?: { x: number; y: number };
  startScreenX: number;
  startScreenY: number;
  curScreenX: number;
  curScreenY: number;
  hoverTargetId: string | null;
}

export function CanvasWorkspace({
  containerRef,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const nodes = useAppStore((s) => s.nodes);
  const annotations = useAppStore((s) => s.annotations);
  const activeTool = useAppStore((s) => s.activeTool);
  const activeShapeVariant = useAppStore((s) => s.activeShapeVariant);
  const selectedIds = useAppStore((s) => s.selectedIds);
  const selectedEdgeId = useAppStore((s) => s.selectedEdgeId);
  const focusedNodeId = useAppStore((s) => s.focusedNodeId);
  const pendingArrowStart = useAppStore((s) => s.pendingArrowStart);
  const startQuickArrow = useAppStore((s) => s.startQuickArrow);

  const setSelectedIds = useAppStore((s) => s.setSelectedIds);
  const selectNode = useAppStore((s) => s.selectNode);
  const selectAnnotation = useAppStore((s) => s.selectAnnotation);
  const clearSelection = useAppStore((s) => s.clearSelection);
  const focusNode = useAppStore((s) => s.focusNode);
  const addNode = useAppStore((s) => s.addNode);
  const addAnnotation = useAppStore((s) => s.addAnnotation);
  const updateNodePosition = useAppStore((s) => s.updateNodePosition);
  const updateAnnotationPosition = useAppStore((s) => s.updateAnnotationPosition);
  const commitPositionHistory = useAppStore((s) => s.commitPositionHistory);
  const removeNode = useAppStore((s) => s.removeNode);
  const removeAnnotation = useAppStore((s) => s.removeAnnotation);
  const addEdge = useAppStore((s) => s.addEdge);

  const { screenToFlowPosition, fitView, setCenter, getNodes } = useReactFlow();
  const [drawRect, setDrawRect] = useState<DrawRect | null>(null);
  const [arrowDraft, setArrowDraft] = useState<ArrowDraft | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (e.code === 'Space' && !isInput) setSpacePressed(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const isDrawTool = activeTool === 'shape' || activeTool === 'sticky' || activeTool === 'text';
  const isArrowTool = activeTool === 'arrow';
  const isPanMode = activeTool === 'hand' || spacePressed;

  const annotationIdSet = useMemo(() => new Set(annotations.map((a) => a.id)), [annotations]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const rfNodes = useMemo<Node[]>(() => {
    const sysNodes: Node<SystemNodeData>[] = nodes.map((n) => ({
      id: n.id,
      type: 'systemComponent',
      position: n.position,
      width: 196,
      selected: selectedIdSet.has(n.id),
      data: {
        componentType: n.type,
        label: n.label,
        pattern: n.pattern,
        accent: n.accent,
        notes: n.notes,
        showNoteOnCanvas: n.showNoteOnCanvas,
        config: n.config,
        isDown: n.isDown,
      },
    }));

    const annNodes: Node<StickyNoteData | ShapeNodeData | TextAnnotationData>[] = annotations.map(
      (a) => {
        if (a.annotationType === 'sticky_note') {
          const w = a.width ?? 230;
          const h = a.height ?? 145;
          return {
            id: a.id,
            type: 'stickyNote',
            position: a.position,
            selected: selectedIdSet.has(a.id),
            width: w,
            height: h,
            style: { width: w, height: h },
            data: {
              color: a.color,
              title: a.title,
              content: a.content,
              font: a.font,
              fontSize: a.fontSize,
              textAlign: a.textAlign,
              verticalAlign: a.verticalAlign,
            },
          };
        }
        if (a.annotationType === 'text') {
          const w = a.width ?? 200;
          const h = a.height ?? 44;
          return {
            id: a.id,
            type: 'textNode',
            position: a.position,
            selected: selectedIdSet.has(a.id),
            width: w,
            height: h,
            style: { width: w, height: h },
            data: {
              content: a.content,
              font: a.font,
              fontSize: a.fontSize,
              textAlign: a.textAlign,
            },
          };
        }
        const w = a.width ?? 160;
        const h = a.height ?? 110;
        return {
          id: a.id,
          type: 'shapeNode',
          position: a.position,
          selected: selectedIdSet.has(a.id),
          width: w,
          height: h,
          style: { width: w, height: h },
          data: {
            shapeVariant: a.shapeVariant ?? 'rounded',
            color: a.color,
            content: a.content,
            font: a.font,
            fontSize: a.fontSize,
            textAlign: a.textAlign,
            verticalAlign: a.verticalAlign,
          },
        };
      }
    );

    return [...sysNodes, ...annNodes];
  }, [nodes, annotations, selectedIdSet]);

  useEffect(() => {
    if (!focusedNodeId) return;
    const target = nodes.find((n) => n.id === focusedNodeId);
    if (target) {
      setCenter(target.position.x + 126, target.position.y + 60, { zoom: 1.02, duration: 420 });
    }
    const timer = setTimeout(() => focusNode(null), 500);
    return () => clearTimeout(timer);
  }, [focusedNodeId, nodes, setCenter, focusNode]);

  const projectName = useAppStore((s) => s.projectName);
  useEffect(() => {
    const t = setTimeout(() => {
      fitView({ padding: 0.28, duration: 300, maxZoom: 1.05 });
    }, 60);
    return () => clearTimeout(t);
  }, [projectName, fitView]);

  const hitTestNode = useCallback(
    (clientX: number, clientY: number, excludeId?: string) => {
      const flowPt = screenToFlowPosition({ x: clientX, y: clientY });
      const allNodes = getNodes();

      for (let i = allNodes.length - 1; i >= 0; i--) {
        const n = allNodes[i];
        if (n.id === excludeId) continue;
        const pad = n.type === 'systemComponent' ? 14 : 4;
        if (isPointInsideNode(flowPt, n, pad)) {
          const w =
            n.measured?.width ??
            (typeof n.width === 'number' ? n.width : n.type === 'systemComponent' ? 196 : 160);
          const h =
            n.measured?.height ??
            (typeof n.height === 'number' ? n.height : n.type === 'systemComponent' ? 170 : 110);
          const rx = Math.min(1, Math.max(0, (flowPt.x - n.position.x) / (w || 1)));
          const ry = Math.min(1, Math.max(0, (flowPt.y - n.position.y) / (h || 1)));
          return { nodeId: n.id, anchor: { rx, ry }, flowPt };
        }
      }
      return { nodeId: undefined, anchor: undefined, flowPt };
    },
    [screenToFlowPosition, getNodes]
  );

  // Freeform ClickUp Arrow Drawing: start ANYWHERE (node or empty canvas!), drop ANYWHERE (node or empty canvas!)
  const handleArrowPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !containerRef.current) return;
    const hit = hitTestNode(e.clientX, e.clientY);
    const rect = containerRef.current.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    e.currentTarget.setPointerCapture(e.pointerId);
    setArrowDraft({
      sourceId: hit.nodeId,
      sourceAnchor: hit.anchor,
      sourcePoint: hit.nodeId ? undefined : hit.flowPt,
      startScreenX: sx,
      startScreenY: sy,
      curScreenX: sx,
      curScreenY: sy,
      hoverTargetId: null,
    });
  };

  const handleArrowPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!arrowDraft || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const hit = hitTestNode(e.clientX, e.clientY, arrowDraft.sourceId);
    setArrowDraft((prev) =>
      prev
        ? {
            ...prev,
            curScreenX: e.clientX - rect.left,
            curScreenY: e.clientY - rect.top,
            hoverTargetId: hit.nodeId ?? null,
          }
        : null
    );
  };

  const handleArrowPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!arrowDraft) return;
    const dist = Math.hypot(
      arrowDraft.curScreenX - arrowDraft.startScreenX,
      arrowDraft.curScreenY - arrowDraft.startScreenY
    );
    if (dist >= 12) {
      const hit = hitTestNode(e.clientX, e.clientY, arrowDraft.sourceId);
      addEdge({
        source: arrowDraft.sourceId,
        sourceAnchor: arrowDraft.sourceAnchor,
        sourcePoint: arrowDraft.sourcePoint,
        target: hit.nodeId,
        targetAnchor: hit.anchor,
        targetPoint: hit.nodeId ? undefined : hit.flowPt,
      });
    }
    e.currentTarget.releasePointerCapture(e.pointerId);
    setArrowDraft(null);
  };

  // Freeform arrow started from any of the 4 floating blue quick-connect dots in Select mode!
  useEffect(() => {
    if (!pendingArrowStart || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const startX = pendingArrowStart.clientX - rect.left;
    const startY = pendingArrowStart.clientY - rect.top;

    setArrowDraft({
      sourceId: pendingArrowStart.sourceId,
      sourceAnchor: pendingArrowStart.sourceAnchor,
      startScreenX: startX,
      startScreenY: startY,
      curScreenX: startX,
      curScreenY: startY,
      hoverTargetId: null,
    });

    const onMove = (ev: PointerEvent) => {
      const r = containerRef.current?.getBoundingClientRect();
      if (!r) return;
      const hit = hitTestNode(ev.clientX, ev.clientY, pendingArrowStart.sourceId);
      setArrowDraft((prev) =>
        prev
          ? {
              ...prev,
              curScreenX: ev.clientX - r.left,
              curScreenY: ev.clientY - r.top,
              hoverTargetId: hit.nodeId ?? null,
            }
          : null
      );
    };

    const onUp = (ev: PointerEvent) => {
      const r = containerRef.current?.getBoundingClientRect();
      const endX = r ? ev.clientX - r.left : startX;
      const endY = r ? ev.clientY - r.top : startY;
      if (Math.hypot(endX - startX, endY - startY) >= 12) {
        const hit = hitTestNode(ev.clientX, ev.clientY, pendingArrowStart.sourceId);
        addEdge({
          source: pendingArrowStart.sourceId,
          sourceAnchor: pendingArrowStart.sourceAnchor,
          target: hit.nodeId,
          targetAnchor: hit.anchor,
          targetPoint: hit.nodeId ? undefined : hit.flowPt,
        });
      }
      setArrowDraft(null);
      startQuickArrow(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [pendingArrowStart, containerRef, hitTestNode, addEdge, startQuickArrow]);

  const onNodeClick = useCallback(
    (event: React.MouseEvent, node: Node) => {
      if (activeTool === 'arrow') return;
      if (event.shiftKey) return; // Let React Flow multi-select handle Shift+Click!
      if (annotationIdSet.has(node.id)) selectAnnotation(node.id);
      else selectNode(node.id);
    },
    [activeTool, annotationIdSet, selectAnnotation, selectNode]
  );

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      let hasSelectChange = false;
      const nextSelected = new Set(useAppStore.getState().selectedIds);

      for (const ch of changes) {
        const isAnn = 'id' in ch && annotationIdSet.has(ch.id);
        if (ch.type === 'select') {
          hasSelectChange = true;
          if (ch.selected) nextSelected.add(ch.id);
          else nextSelected.delete(ch.id);
        } else if (ch.type === 'position' && ch.position) {
          if (isAnn) updateAnnotationPosition(ch.id, ch.position);
          else updateNodePosition(ch.id, ch.position);
          if (ch.dragging === false) commitPositionHistory();
        } else if (ch.type === 'remove') {
          if (isAnn) removeAnnotation(ch.id);
          else removeNode(ch.id);
        }
      }

      if (hasSelectChange) {
        const nextArr = Array.from(nextSelected);
        if (nextArr.length > 0 || !useAppStore.getState().selectedEdgeId) {
          setSelectedIds(nextArr);
        }
      }
    },
    [
      annotationIdSet,
      setSelectedIds,
      updateAnnotationPosition,
      updateNodePosition,
      commitPositionHistory,
      removeAnnotation,
      removeNode,
    ]
  );

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      const compType = event.dataTransfer.getData('application/loadline-component') as ComponentType;
      if (!compType) return;
      const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      addNode(compType, { x: position.x - 98, y: position.y - 68 });
    },
    [screenToFlowPosition, addNode]
  );

  const handleDrawPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrawRect({ startX: x, startY: y, curX: x, curY: y });
  };

  const handleDrawPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawRect || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setDrawRect((prev) =>
      prev ? { ...prev, curX: e.clientX - rect.left, curY: e.clientY - rect.top } : null
    );
  };

  const handleDrawPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawRect || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const left = Math.min(drawRect.startX, drawRect.curX);
    const top = Math.min(drawRect.startY, drawRect.curY);
    const widthPx = Math.abs(drawRect.curX - drawRect.startX);
    const heightPx = Math.abs(drawRect.curY - drawRect.startY);

    const isClickOnly = widthPx < 16 && heightPx < 16;

    const topLeftFlow = screenToFlowPosition({ x: rect.left + left, y: rect.top + top });
    const bottomRightFlow = screenToFlowPosition({
      x: rect.left + left + widthPx,
      y: rect.top + top + heightPx,
    });

    const flowW = Math.abs(bottomRightFlow.x - topLeftFlow.x);
    const flowH = Math.abs(bottomRightFlow.y - topLeftFlow.y);

    if (activeTool === 'shape') {
      addAnnotation('shape', {
        shapeVariant: activeShapeVariant,
        position: isClickOnly ? { x: topLeftFlow.x - 80, y: topLeftFlow.y - 60 } : topLeftFlow,
        width: isClickOnly ? 160 : Math.max(85, flowW),
        height: isClickOnly ? (activeShapeVariant === 'rounded' ? 96 : 140) : Math.max(64, flowH),
        autoEdit: false,
      });
    } else if (activeTool === 'sticky') {
      addAnnotation('sticky_note', {
        position: isClickOnly ? { x: topLeftFlow.x - 115, y: topLeftFlow.y - 80 } : topLeftFlow,
        width: isClickOnly ? 230 : Math.max(165, flowW),
        height: isClickOnly ? 145 : Math.max(105, flowH),
        autoEdit: true,
      });
    } else if (activeTool === 'text') {
      addAnnotation('text', {
        position: { x: topLeftFlow.x, y: topLeftFlow.y - 14 },
        width: isClickOnly ? 220 : Math.max(110, flowW),
        height: isClickOnly ? 44 : Math.max(36, flowH),
        autoEdit: true,
      });
    }

    e.currentTarget.releasePointerCapture(e.pointerId);
    setDrawRect(null);
  };

  const previewLeft = drawRect ? Math.min(drawRect.startX, drawRect.curX) : 0;
  const previewTop = drawRect ? Math.min(drawRect.startY, drawRect.curY) : 0;
  const previewW = drawRect ? Math.abs(drawRect.curX - drawRect.startX) : 0;
  const previewH = drawRect ? Math.abs(drawRect.curY - drawRect.startY) : 0;

  return (
    <div
      ref={containerRef}
      className={`relative flex-1 h-full overflow-hidden bg-[#F8FAFC] ${
        isPanMode
          ? 'cursor-grab active:cursor-grabbing'
          : isArrowTool
            ? 'cursor-crosshair'
            : 'cursor-default'
      }`}
    >
      <ReactFlow
        nodes={rfNodes}
        edges={[]}
        nodeTypes={NODE_TYPES}
        connectionMode={ConnectionMode.Loose}
        nodesDraggable={(activeTool === 'hand' || activeTool === 'select') && !spacePressed && !selectedEdgeId}
        nodeDragThreshold={3}
        selectionOnDrag={activeTool === 'select' && !spacePressed}
        selectionMode={SelectionMode.Partial}
        panOnDrag={isPanMode ? true : [1, 2]}
        onNodeClick={onNodeClick}
        onNodesChange={onNodesChange}
        onDragOver={onDragOver}
        onDrop={onDrop}
        onPaneClick={() => {
          clearSelection();
          if (useAppStore.getState().paletteOpen) useAppStore.getState().togglePalette();
        }}
        fitView
        fitViewOptions={{ padding: 0.28, maxZoom: 1.05 }}
        minZoom={0.25}
        maxZoom={1.8}
        deleteKeyCode={['Backspace', 'Delete']}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1.25} color="#cbd5e1" />
        <FreeArrowLayer />
        <MiniMap
          position="bottom-right"
          pannable
          zoomable
          nodeColor={(n) => {
            if (n.type === 'stickyNote') return '#fde047';
            if (n.type === 'shapeNode') return '#93c5fd';
            return '#cbd5e1';
          }}
          maskColor="rgba(248, 250, 252, 0.72)"
        />
        <ParticleOverlay containerRef={containerRef} />
      </ReactFlow>

      {/* Freeform Arrow Drawing Surface (Connect A) */}
      {isArrowTool && (
        <div
          onPointerDown={handleArrowPointerDown}
          onPointerMove={handleArrowPointerMove}
          onPointerUp={handleArrowPointerUp}
          className="absolute inset-0 z-25 cursor-crosshair"
        />
      )}

      {/* Live Straight Arrow Preview (for Connect A + Quick-Connect blue dots) */}
      {arrowDraft && (
        <svg className="absolute inset-0 z-30 w-full h-full pointer-events-none">
          <defs>
            <marker
              id="ll-draft-arrow"
              viewBox="0 0 12 12"
              refX="10"
              refY="6"
              markerWidth="10"
              markerHeight="10"
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path
                d="M 2 2 L 10 6 L 2 10"
                fill="none"
                stroke="#2563eb"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </marker>
          </defs>
          <line
            x1={arrowDraft.startScreenX}
            y1={arrowDraft.startScreenY}
            x2={arrowDraft.curScreenX}
            y2={arrowDraft.curScreenY}
            stroke="#2563eb"
            strokeWidth="2.2"
            strokeLinecap="round"
            markerEnd="url(#ll-draft-arrow)"
          />
          <circle
            cx={arrowDraft.startScreenX}
            cy={arrowDraft.startScreenY}
            r="4.5"
            fill="#ffffff"
            stroke="#2563eb"
            strokeWidth="2"
          />
          {arrowDraft.hoverTargetId && (
            <circle
              cx={arrowDraft.curScreenX}
              cy={arrowDraft.curScreenY}
              r="5"
              fill="#ffffff"
              stroke="#2563eb"
              strokeWidth="2"
            />
          )}
        </svg>
      )}

      {/* Live SVG Shape/Sticky/Text Drawing Surface */}
      {isDrawTool && (
        <div
          onPointerDown={handleDrawPointerDown}
          onPointerMove={handleDrawPointerMove}
          onPointerUp={handleDrawPointerUp}
          className="absolute inset-0 z-20 cursor-crosshair"
        >
          {drawRect && (previewW > 4 || previewH > 4) && (
            <div
              style={{
                left: previewLeft,
                top: previewTop,
                width: previewW,
                height: previewH,
              }}
              className="absolute pointer-events-none"
            >
              {activeTool === 'shape' ? (
                <ShapeSvg
                  variant={activeShapeVariant}
                  fill="rgba(224, 242, 254, 0.75)"
                  stroke="#3b82f6"
                  dashed
                  width={previewW}
                  height={previewH}
                />
              ) : activeTool === 'sticky' ? (
                <div className="w-full h-full rounded-xl bg-[#FEF9C3]/85 border-2 border-dashed border-amber-500" />
              ) : (
                <div className="w-full h-full rounded-lg border-2 border-dashed border-blue-400 bg-blue-50/40" />
              )}
            </div>
          )}
        </div>
      )}

      <ComponentPalette containerRef={containerRef} />
      <EdgeToolbar />
      <StatusPill />
      <WhiteboardDock />
    </div>
  );
}
