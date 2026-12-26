import { useEffect, useRef } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { useAppStore } from './store/useAppStore';
import { TopBar } from './ui/TopBar';
import { DesignNotesDrawer } from './ui/DesignNotesDrawer';
import { CanvasWorkspace } from './ui/CanvasWorkspace';
import { InspectorPanel } from './ui/InspectorPanel';

export function App() {
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);
  const setActiveTool = useAppStore((s) => s.setActiveTool);
  const setEditingAnnotationId = useAppStore((s) => s.setEditingAnnotationId);
  const setEditingEdgeId = useAppStore((s) => s.setEditingEdgeId);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        setActiveTool('hand');
        setEditingAnnotationId(null);
        setEditingEdgeId(null);
        if (useAppStore.getState().paletteOpen) {
          useAppStore.getState().togglePalette();
        }
        return;
      }

      if (isInput) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        const state = useAppStore.getState();
        if (state.selectedEdgeId) {
          e.preventDefault();
          state.removeEdge(state.selectedEdgeId);
          return;
        }
        if (state.selectedIds.length > 0) {
          e.preventDefault();
          state.removeSelectedItems();
          return;
        }
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }

      // Copy / Paste / Duplicate selected components, shapes, sticky notes & text!
      if (e.metaKey || e.ctrlKey) {
        const lk = e.key.toLowerCase();
        if (lk === 'c') {
          const state = useAppStore.getState();
          if (
            state.selectedIds.length > 0 ||
            state.selectedNodeId ||
            state.selectedAnnotationId ||
            state.selectedEdgeId
          ) {
            e.preventDefault();
            state.copySelectedItems();
          }
          return;
        }
        if (lk === 'v') {
          const state = useAppStore.getState();
          if (state.clipboard) {
            e.preventDefault();
            state.pasteClipboard();
          }
          return;
        }
        if (lk === 'd') {
          const state = useAppStore.getState();
          if (
            state.selectedIds.length > 0 ||
            state.selectedNodeId ||
            state.selectedAnnotationId ||
            state.selectedEdgeId
          ) {
            e.preventDefault();
            state.duplicateSelectedItems();
          }
          return;
        }
      }

      // ClickUp-style single-key whiteboard shortcuts (Space is reserved for Hold-to-Pan)
      const k = e.key.toLowerCase();
      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        if (k === 'v') setActiveTool('select');
        else if (k === 'h') setActiveTool('hand');
        else if (k === 'a') setActiveTool('arrow');
        else if (k === 's') setActiveTool('shape');
        else if (k === 'n') setActiveTool('sticky');
        else if (k === 't') setActiveTool('text');
      }
    };

    // Prevent macOS trackpad pinch-to-zoom from zooming the browser page chrome off-screen
    // (React Flow still handles pinch-zoom inside the canvas seamlessly!)
    const onWheelGuard = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        const el = e.target as HTMLElement | null;
        if (!el?.closest?.('.react-flow__renderer')) {
          e.preventDefault();
        }
      }
    };
    const onGestureGuard = (e: Event) => {
      e.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('wheel', onWheelGuard, { passive: false });
    window.addEventListener('gesturestart', onGestureGuard, { passive: false });
    window.addEventListener('gesturechange', onGestureGuard, { passive: false });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('wheel', onWheelGuard);
      window.removeEventListener('gesturestart', onGestureGuard);
      window.removeEventListener('gesturechange', onGestureGuard);
    };
  }, [undo, redo, setActiveTool, setEditingAnnotationId, setEditingEdgeId]);

  return (
    <ReactFlowProvider>
      <div className="fixed inset-0 flex flex-col overflow-hidden bg-[#F8FAFC]">
        <TopBar canvasContainerRef={canvasContainerRef} />

        <div className="flex-1 flex min-h-0 relative overflow-hidden">
          <DesignNotesDrawer />
          <CanvasWorkspace containerRef={canvasContainerRef} />
          <InspectorPanel />
        </div>
      </div>
    </ReactFlowProvider>
  );
}

export default App;
