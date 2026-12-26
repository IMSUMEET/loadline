import { create } from 'zustand';
import {
  defaultComponentRegistry,
  pruneStaleEdgeRoutes,
  registerBuiltinPlugins,
  runSimulation,
  STARTER_TEMPLATES,
  type AnnotationType,
  type CanvasAnnotationNode,
  type CanvasTool,
  type ComponentAccent,
  type ComponentConfig,
  type ComponentType,
  type EdgeKind,
  type NotesFont,
  type PastelColor,
  type ProjectDocument,
  type RelativeAnchor,
  type ScenarioSettings,
  type ShapeVariant,
  type SimulationResult,
  type SystemEdge,
  type SystemNode,
} from '../engine';
import { defaultStorageAdapter } from './storage';

registerBuiltinPlugins(defaultComponentRegistry);

interface HistorySnapshot {
  nodes: SystemNode[];
  annotations: CanvasAnnotationNode[];
  edges: SystemEdge[];
}

interface ClipboardData {
  nodes: SystemNode[];
  annotations: CanvasAnnotationNode[];
  edges: SystemEdge[];
  pasteCount: number;
}

export interface PendingArrowStart {
  sourceId: string;
  sourceAnchor: RelativeAnchor;
  clientX: number;
  clientY: number;
}

interface AppState {
  projectId: string;
  projectName: string;
  designNotes: string;
  nodes: SystemNode[];
  annotations: CanvasAnnotationNode[];
  edges: SystemEdge[];
  scenario: ScenarioSettings;
  simulation: SimulationResult;

  activeTool: CanvasTool;
  activeShapeVariant: ShapeVariant;
  editingAnnotationId: string | null;
  editingEdgeId: string | null;
  pendingArrowStart: PendingArrowStart | null;

  selectedIds: string[];
  selectedNodeId: string | null;
  selectedAnnotationId: string | null;
  selectedEdgeId: string | null;
  focusedNodeId: string | null;
  paletteOpen: boolean;
  notesOpen: boolean;
  notesFont: NotesFont;
  showAllCanvasNotes: boolean;

  past: HistorySnapshot[];
  future: HistorySnapshot[];
  clipboard: ClipboardData | null;

  setProjectName: (name: string) => void;
  setDesignNotes: (notes: string) => void;
  setNotesFont: (font: NotesFont) => void;
  toggleShowAllCanvasNotes: () => void;

  setActiveTool: (tool: CanvasTool) => void;
  setActiveShapeVariant: (variant: ShapeVariant) => void;
  setEditingAnnotationId: (id: string | null) => void;
  setEditingEdgeId: (id: string | null) => void;
  startQuickArrow: (start: PendingArrowStart | null) => void;

  setSelectedIds: (ids: string[]) => void;
  removeSelectedItems: () => void;
  copySelectedItems: () => void;
  pasteClipboard: () => void;
  duplicateSelectedItems: () => void;
  selectNode: (id: string | null) => void;
  selectAnnotation: (id: string | null) => void;
  selectEdge: (id: string | null) => void;
  clearSelection: () => void;
  focusNode: (id: string | null) => void;
  togglePalette: () => void;
  toggleNotes: () => void;

  // System Components
  addNode: (type: ComponentType, position?: { x: number; y: number }) => string;
  updateNodePosition: (id: string, position: { x: number; y: number }) => void;
  updateNodeDimensions: (id: string, width: number, height: number) => void;
  commitPositionHistory: () => void;
  updateNodeLabel: (id: string, label: string) => void;
  updateNodePattern: (id: string, pattern: string) => void;
  updateNodeAccent: (id: string, accent: ComponentAccent) => void;
  updateNodeNotes: (id: string, notes: string) => void;
  toggleNodeNoteOnCanvas: (id: string) => void;
  popOutNodeNoteToSticky: (id: string) => void;
  updateNodeConfig: (id: string, patch: Partial<ComponentConfig>) => void;
  toggleNodeDown: (id: string) => void;
  duplicateNode: (id: string) => void;
  removeNode: (id: string) => void;

  // ClickUp-style Whiteboard Annotations
  addAnnotation: (
    annotationType: AnnotationType,
    options?: {
      shapeVariant?: ShapeVariant;
      color?: PastelColor;
      position?: { x: number; y: number };
      width?: number;
      height?: number;
      title?: string;
      content?: string;
      autoEdit?: boolean;
    }
  ) => string;
  updateAnnotation: (id: string, patch: Partial<CanvasAnnotationNode>) => void;
  updateAnnotationPosition: (id: string, position: { x: number; y: number }) => void;
  updateAnnotationDimensions: (
    id: string,
    width: number,
    height: number,
    shouldPersist?: boolean,
    position?: { x: number; y: number }
  ) => void;
  removeAnnotation: (id: string) => void;

  // Arrows (Normal + Traffic Flow) — each end can be hooked to a node OR free anywhere on the canvas!
  addEdge: (options: {
    source?: string;
    target?: string;
    sourceAnchor?: RelativeAnchor;
    targetAnchor?: RelativeAnchor;
    sourcePoint?: { x: number; y: number };
    targetPoint?: { x: number; y: number };
    kind?: EdgeKind;
  }) => void;
  updateEdge: (id: string, patch: Partial<SystemEdge>, shouldPersist?: boolean) => void;
  removeEdge: (id: string) => void;

  setTrafficMultiplier: (multiplier: number) => void;
  toggleSimulating: () => void;

  loadTemplate: (templateId: string) => void;
  loadBlankCanvas: () => void;
  importDocument: (doc: ProjectDocument) => void;
  exportDocument: () => ProjectDocument;

  undo: () => void;
  redo: () => void;
}

const MAX_HISTORY = 40;

function loadSavedNotesFont(): NotesFont {
  if (typeof window === 'undefined') return 'hand';
  const saved = window.localStorage.getItem('loadline.notesFont');
  if (saved === 'hand' || saved === 'sans' || saved === 'mono') return saved;
  return 'hand';
}

function createInitialState() {
  const saved = typeof window !== 'undefined' ? defaultStorageAdapter.load() : null;
  if (saved) {
    return {
      projectId: saved.id,
      projectName: saved.name,
      designNotes: saved.designNotes ?? '',
      nodes: saved.nodes,
      annotations: saved.annotations ?? [],
      edges: saved.edges,
      scenario: saved.scenario,
      simulation: runSimulation(saved.nodes, saved.edges, saved.scenario),
    };
  }

  const tpl = STARTER_TEMPLATES[0];
  const scenario: ScenarioSettings = {
    trafficMultiplier: tpl.scenario.trafficMultiplier ?? 1,
    isSimulating: tpl.scenario.isSimulating ?? true,
  };
  const nodes = structuredClone(tpl.nodes);
  const annotations = structuredClone(tpl.annotations ?? []);
  const edges = structuredClone(tpl.edges);

  return {
    projectId: `proj-${Date.now()}`,
    projectName: tpl.name,
    designNotes: tpl.designNotes,
    nodes,
    annotations,
    edges,
    scenario,
    simulation: runSimulation(nodes, edges, scenario),
  };
}

function persist(state: {
  projectId: string;
  projectName: string;
  designNotes: string;
  nodes: SystemNode[];
  annotations: CanvasAnnotationNode[];
  edges: SystemEdge[];
  scenario: ScenarioSettings;
}): void {
  if (typeof window === 'undefined') return;
  defaultStorageAdapter.save({
    version: 6,
    id: state.projectId,
    name: state.projectName,
    designNotes: state.designNotes,
    updatedAt: new Date().toISOString(),
    nodes: state.nodes,
    annotations: state.annotations,
    edges: state.edges,
    scenario: state.scenario,
  });
}

function pushHistory(
  past: HistorySnapshot[],
  nodes: SystemNode[],
  annotations: CanvasAnnotationNode[],
  edges: SystemEdge[]
): HistorySnapshot[] {
  const next = [
    ...past,
    {
      nodes: structuredClone(nodes),
      annotations: structuredClone(annotations),
      edges: structuredClone(edges),
    },
  ];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

function nextDuplicateLabel(originalLabel: string, existingLabels: string[]): string {
  const base = originalLabel
    .replace(/\s+\(Copy(?:\s+\d+)?\)$/i, '')
    .replace(/\s+\d+$/, '')
    .trim();
  const taken = new Set(existingLabels.map((l) => l.trim().toLowerCase()));
  let n = 2;
  while (taken.has(`${base} ${n}`.toLowerCase())) {
    n += 1;
  }
  return `${base} ${n}`;
}

const initial = createInitialState();

export const useAppStore = create<AppState>((set, get) => ({
  ...initial,
  activeTool: 'hand',
  activeShapeVariant: 'rounded',
  editingAnnotationId: null,
  editingEdgeId: null,
  pendingArrowStart: null,
  selectedIds: [],
  selectedNodeId: null,
  selectedAnnotationId: null,
  selectedEdgeId: null,
  focusedNodeId: null,
  paletteOpen: false,
  notesOpen: false,
  notesFont: loadSavedNotesFont(),
  showAllCanvasNotes: true,
  past: [],
  future: [],
  clipboard: null,

  setProjectName: (name) => {
    set({ projectName: name });
    persist(get());
  },

  setDesignNotes: (designNotes) => {
    set({ designNotes });
    persist(get());
  },

  setNotesFont: (notesFont) => {
    set({ notesFont });
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('loadline.notesFont', notesFont);
      } catch {
        // Ignore
      }
    }
  },

  toggleShowAllCanvasNotes: () => set((s) => ({ showAllCanvasNotes: !s.showAllCanvasNotes })),

  setActiveTool: (activeTool) =>
    set({
      activeTool,
      editingAnnotationId: null,
    }),

  setActiveShapeVariant: (activeShapeVariant) =>
    set({
      activeShapeVariant,
      activeTool: 'shape',
      editingAnnotationId: null,
    }),

  setEditingAnnotationId: (editingAnnotationId) => set({ editingAnnotationId, editingEdgeId: null }),
  setEditingEdgeId: (editingEdgeId) => set({ editingEdgeId, editingAnnotationId: null }),
  startQuickArrow: (pendingArrowStart) => set({ pendingArrowStart }),

  setSelectedIds: (ids) => {
    const state = get();
    const unique = Array.from(new Set(ids));
    if (unique.length === 1) {
      const id = unique[0];
      const isSys = state.nodes.some((n) => n.id === id);
      const isAnn = !isSys && state.annotations.some((a) => a.id === id);
      set({
        selectedIds: unique,
        selectedNodeId: isSys ? id : null,
        selectedAnnotationId: isAnn ? id : null,
        selectedEdgeId: null,
        editingAnnotationId: state.editingAnnotationId === id ? id : null,
        editingEdgeId: null,
      });
    } else if (unique.length > 1) {
      set({
        selectedIds: unique,
        selectedNodeId: null,
        selectedAnnotationId: null,
        selectedEdgeId: null,
        editingAnnotationId: null,
        editingEdgeId: null,
      });
    } else {
      set({
        selectedIds: [],
        selectedNodeId: null,
        selectedAnnotationId: null,
        editingAnnotationId: null,
      });
    }
  },

  removeSelectedItems: () => {
    const state = get();
    if (state.selectedIds.length === 0) return;
    const delSet = new Set(state.selectedIds);
    const nextNodes = state.nodes.filter((n) => !delSet.has(n.id));
    const nextAnnotations = state.annotations.filter((a) => !delSet.has(a.id));
    const remainingEdges = state.edges.filter(
      (e) => (!e.source || !delSet.has(e.source)) && (!e.target || !delSet.has(e.target))
    );
    const nextEdges = pruneStaleEdgeRoutes(nextNodes, remainingEdges, state.nodes);
    const simulation = runSimulation(nextNodes, nextEdges, state.scenario);
    set({
      past: pushHistory(state.past, state.nodes, state.annotations, state.edges),
      future: [],
      nodes: nextNodes,
      annotations: nextAnnotations,
      edges: nextEdges,
      simulation,
      selectedIds: [],
      selectedNodeId: null,
      selectedAnnotationId: null,
      editingAnnotationId: null,
    });
    persist(get());
  },

  copySelectedItems: () => {
    const state = get();
    const selIds = new Set(state.selectedIds);
    if (selIds.size === 0 && state.selectedNodeId) selIds.add(state.selectedNodeId);
    if (selIds.size === 0 && state.selectedAnnotationId) selIds.add(state.selectedAnnotationId);

    const copiedNodes = state.nodes.filter((n) => selIds.has(n.id));
    const copiedAnnotations = state.annotations.filter((a) => selIds.has(a.id));

    // Also capture any internal arrows connecting copied items (or a single selected arrow!)
    let copiedEdges = state.edges.filter(
      (e) => Boolean(e.source && e.target && selIds.has(e.source) && selIds.has(e.target))
    );
    if (copiedNodes.length === 0 && copiedAnnotations.length === 0 && state.selectedEdgeId) {
      const selEdge = state.edges.find((e) => e.id === state.selectedEdgeId);
      if (selEdge) copiedEdges = [selEdge];
    }

    if (copiedNodes.length === 0 && copiedAnnotations.length === 0 && copiedEdges.length === 0) {
      return;
    }

    set({
      clipboard: {
        nodes: structuredClone(copiedNodes),
        annotations: structuredClone(copiedAnnotations),
        edges: structuredClone(copiedEdges),
        pasteCount: 0,
      },
    });
  },

  pasteClipboard: () => {
    const state = get();
    const clip = state.clipboard;
    if (!clip) return;

    const nextPasteCount = clip.pasteCount + 1;
    const offset = 40 * nextPasteCount;
    const idMap = new Map<string, string>();
    const existingLabels = state.nodes.map((n) => n.label);

    const newNodes: SystemNode[] = clip.nodes.map((orig) => {
      const newId = `n-${orig.type}-${Math.random().toString(36).slice(2, 7)}`;
      idMap.set(orig.id, newId);
      const nextLabel = nextDuplicateLabel(orig.label, existingLabels);
      existingLabels.push(nextLabel);
      return {
        ...structuredClone(orig),
        id: newId,
        label: nextLabel,
        position: { x: orig.position.x + offset, y: orig.position.y + offset },
      };
    });

    const newAnnotations: CanvasAnnotationNode[] = clip.annotations.map((orig) => {
      const newId = `ann-${orig.annotationType}-${Math.random().toString(36).slice(2, 7)}`;
      idMap.set(orig.id, newId);
      return {
        ...structuredClone(orig),
        id: newId,
        position: { x: orig.position.x + offset, y: orig.position.y + offset },
      };
    });

    const newEdges: SystemEdge[] = clip.edges.map((orig) => {
      const newId = `e-${Math.random().toString(36).slice(2, 8)}`;
      const mappedSrc = orig.source ? idMap.get(orig.source) : undefined;
      const mappedTgt = orig.target ? idMap.get(orig.target) : undefined;
      return {
        ...structuredClone(orig),
        id: newId,
        source: mappedSrc ?? orig.source,
        target: mappedTgt ?? orig.target,
        sourcePoint: orig.sourcePoint
          ? { x: orig.sourcePoint.x + offset, y: orig.sourcePoint.y + offset }
          : undefined,
        targetPoint: orig.targetPoint
          ? { x: orig.targetPoint.x + offset, y: orig.targetPoint.y + offset }
          : undefined,
      };
    });

    const nextNodes = [...state.nodes, ...newNodes];
    const nextAnnotations = [...state.annotations, ...newAnnotations];
    const nextEdges = [...state.edges, ...newEdges];
    const simulation = runSimulation(nextNodes, nextEdges, state.scenario);

    const pastedIds = [...newNodes.map((n) => n.id), ...newAnnotations.map((a) => a.id)];
    const singleNode = newNodes.length === 1 && newAnnotations.length === 0 ? newNodes[0].id : null;
    const singleAnn =
      newAnnotations.length === 1 && newNodes.length === 0 ? newAnnotations[0].id : null;
    const singleEdge =
      pastedIds.length === 0 && newEdges.length === 1 ? newEdges[0].id : null;

    set({
      past: pushHistory(state.past, state.nodes, state.annotations, state.edges),
      future: [],
      nodes: nextNodes,
      annotations: nextAnnotations,
      edges: nextEdges,
      simulation,
      clipboard: { ...clip, pasteCount: nextPasteCount },
      selectedIds: pastedIds,
      selectedNodeId: singleNode,
      selectedAnnotationId: singleAnn,
      selectedEdgeId: singleEdge,
      editingAnnotationId: null,
      editingEdgeId: null,
    });
    persist(get());
  },

  duplicateSelectedItems: () => {
    const s = get();
    s.copySelectedItems();
    get().pasteClipboard();
  },

  selectNode: (id) =>
    set({
      selectedIds: id ? [id] : [],
      selectedNodeId: id,
      selectedAnnotationId: null,
      selectedEdgeId: null,
      editingAnnotationId: null,
      editingEdgeId: null,
    }),

  selectAnnotation: (id) =>
    set((s) => ({
      selectedIds: id ? [id] : [],
      selectedAnnotationId: id,
      selectedNodeId: null,
      selectedEdgeId: null,
      editingAnnotationId: s.editingAnnotationId === id ? id : null,
      editingEdgeId: null,
    })),

  selectEdge: (id) =>
    set((s) => ({
      selectedIds: [],
      selectedEdgeId: id,
      selectedNodeId: null,
      selectedAnnotationId: null,
      editingAnnotationId: null,
      editingEdgeId: s.editingEdgeId === id ? id : null,
    })),

  clearSelection: () =>
    set({
      selectedIds: [],
      selectedNodeId: null,
      selectedAnnotationId: null,
      selectedEdgeId: null,
      editingAnnotationId: null,
      editingEdgeId: null,
    }),

  focusNode: (id) =>
    set({
      selectedIds: id ? [id] : [],
      selectedNodeId: id,
      selectedAnnotationId: null,
      selectedEdgeId: null,
      editingAnnotationId: null,
      focusedNodeId: id,
    }),

  togglePalette: () => set((s) => ({ paletteOpen: !s.paletteOpen })),
  toggleNotes: () => set((s) => ({ notesOpen: !s.notesOpen })),

  addNode: (type, position) => {
    const state = get();
    const plugin = defaultComponentRegistry.get(type);
    const id = `n-${type}-${Math.random().toString(36).slice(2, 7)}`;

    const count = state.nodes.length;
    const pos = position ?? {
      x: 240 + (count % 4) * 290,
      y: 140 + Math.floor(count / 4) * 190,
    };

    const newNode: SystemNode = {
      id,
      kind: 'system',
      type,
      label: plugin.meta.shortName,
      pattern: plugin.meta.defaultPattern,
      accent:
        type === 'server'
          ? 'graphite'
          : type === 'load_balancer'
            ? 'teal'
            : type === 'api_gateway'
              ? 'violet'
              : type === 'cache'
                ? 'rose'
                : type === 'database'
                  ? 'amber'
                  : 'sky',
      notes: '',
      showNoteOnCanvas: true,
      position: pos,
      width: 248,
      config: { ...plugin.defaultConfig },
      isDown: false,
    };

    const nextNodes = [...state.nodes, newNode];
    const simulation = runSimulation(nextNodes, state.edges, state.scenario);

    set({
      past: pushHistory(state.past, state.nodes, state.annotations, state.edges),
      future: [],
      nodes: nextNodes,
      simulation,
      selectedIds: [id],
      selectedNodeId: id,
      selectedAnnotationId: null,
      selectedEdgeId: null,
      activeTool: 'hand',
    });
    persist(get());
    return id;
  },

  updateNodePosition: (id, position) => {
    set((s) => ({
      nodes: s.nodes.map((n) => (n.id === id ? { ...n, position } : n)),
    }));
  },

  updateNodeDimensions: (id, width, height) => {
    set((s) => ({
      nodes: s.nodes.map((n) => (n.id === id ? { ...n, width, height } : n)),
    }));
    persist(get());
  },

  commitPositionHistory: () => {
    persist(get());
  },

  updateNodeLabel: (id, label) => {
    const state = get();
    const nextNodes = state.nodes.map((n) => (n.id === id ? { ...n, label } : n));
    const simulation = runSimulation(nextNodes, state.edges, state.scenario);
    set({ nodes: nextNodes, simulation });
    persist(get());
  },

  updateNodePattern: (id, pattern) => {
    const state = get();
    const nextNodes = state.nodes.map((n) => (n.id === id ? { ...n, pattern } : n));
    const simulation = runSimulation(nextNodes, state.edges, state.scenario);
    set({ nodes: nextNodes, simulation });
    persist(get());
  },

  updateNodeAccent: (id, accent) => {
    set((s) => ({
      nodes: s.nodes.map((n) => (n.id === id ? { ...n, accent } : n)),
    }));
    persist(get());
  },

  updateNodeNotes: (id, notes) => {
    set((s) => ({
      nodes: s.nodes.map((n) => (n.id === id ? { ...n, notes } : n)),
    }));
    persist(get());
  },

  toggleNodeNoteOnCanvas: (id) => {
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === id ? { ...n, showNoteOnCanvas: !(n.showNoteOnCanvas ?? true) } : n
      ),
    }));
    persist(get());
  },

  popOutNodeNoteToSticky: (id) => {
    const state = get();
    const node = state.nodes.find((n) => n.id === id);
    if (!node) return;

    const stickyId = `ann-note-${Math.random().toString(36).slice(2, 7)}`;
    const newSticky: CanvasAnnotationNode = {
      id: stickyId,
      kind: 'annotation',
      annotationType: 'sticky_note',
      color: 'yellow',
      title: node.label,
      content: node.notes ?? '',
      font: state.notesFont,
      width: 240,
      height: 160,
      position: { x: node.position.x + (node.width ?? 250) + 45, y: node.position.y - 10 },
    };

    const linkEdge: SystemEdge = {
      id: `e-note-${Math.random().toString(36).slice(2, 7)}`,
      source: node.id,
      target: stickyId,
      kind: 'normal',
      pathType: 'bezier',
      strokeStyle: 'dashed',
      marker: 'none',
      color: '#94a3b8',
      strokeWidth: 1.5,
    };

    const nextNodes = state.nodes.map((n) =>
      n.id === id ? { ...n, showNoteOnCanvas: false } : n
    );

    set({
      past: pushHistory(state.past, state.nodes, state.annotations, state.edges),
      future: [],
      nodes: nextNodes,
      annotations: [...state.annotations, newSticky],
      edges: [...state.edges, linkEdge],
      selectedIds: [stickyId],
      selectedAnnotationId: stickyId,
      selectedNodeId: null,
      selectedEdgeId: null,
    });
    persist(get());
  },

  updateNodeConfig: (id, patch) => {
    const state = get();
    const target = state.nodes.find((n) => n.id === id);
    const nextNodes = state.nodes.map((n) =>
      n.id === id ? { ...n, config: { ...n.config, ...patch } as ComponentConfig } : n
    );
    // If user directly sets Traffic Volume on Users, reset top-bar load multiplier back to 1×
    // so typing 700,000 ALWAYS displays exact 700k instead of a hidden scaled number!
    const nextScenario =
      target?.type === 'traffic' && 'volume' in patch && state.scenario.trafficMultiplier !== 1
        ? { ...state.scenario, trafficMultiplier: 1 }
        : state.scenario;
    // Automatically prune deleted/renamed URLs from arrows across the system while preserving Read/Write intent!
    const nextEdges =
      target?.type === 'traffic' && ('endpointsJson' in patch || 'readPercent' in patch)
        ? pruneStaleEdgeRoutes(nextNodes, state.edges, state.nodes)
        : state.edges;
    const simulation = runSimulation(nextNodes, nextEdges, nextScenario);
    set({ nodes: nextNodes, edges: nextEdges, scenario: nextScenario, simulation });
    persist(get());
  },

  toggleNodeDown: (id) => {
    const state = get();
    const nextNodes = state.nodes.map((n) => (n.id === id ? { ...n, isDown: !n.isDown } : n));
    const simulation = runSimulation(nextNodes, state.edges, state.scenario);
    set({
      past: pushHistory(state.past, state.nodes, state.annotations, state.edges),
      future: [],
      nodes: nextNodes,
      simulation,
    });
    persist(get());
  },

  duplicateNode: (id) => {
    const state = get();
    const orig = state.nodes.find((n) => n.id === id);
    if (!orig) return;
    const newId = `n-${orig.type}-${Math.random().toString(36).slice(2, 7)}`;
    const copy: SystemNode = {
      ...structuredClone(orig),
      id: newId,
      label: nextDuplicateLabel(
        orig.label,
        state.nodes.map((n) => n.label)
      ),
      position: { x: orig.position.x + 50, y: orig.position.y + 70 },
    };
    const nextNodes = [...state.nodes, copy];
    const simulation = runSimulation(nextNodes, state.edges, state.scenario);
    set({
      past: pushHistory(state.past, state.nodes, state.annotations, state.edges),
      future: [],
      nodes: nextNodes,
      simulation,
      selectedIds: [newId],
      selectedNodeId: newId,
      selectedAnnotationId: null,
      selectedEdgeId: null,
    });
    persist(get());
  },

  removeNode: (id) => {
    const state = get();
    const nextNodes = state.nodes.filter((n) => n.id !== id);
    const remainingEdges = state.edges.filter((e) => e.source !== id && e.target !== id);
    const nextEdges = pruneStaleEdgeRoutes(nextNodes, remainingEdges, state.nodes);
    const simulation = runSimulation(nextNodes, nextEdges, state.scenario);
    set({
      past: pushHistory(state.past, state.nodes, state.annotations, state.edges),
      future: [],
      nodes: nextNodes,
      edges: nextEdges,
      simulation,
      selectedIds: state.selectedIds.filter((sid) => sid !== id),
      selectedNodeId: state.selectedNodeId === id ? null : state.selectedNodeId,
    });
    persist(get());
  },

  addAnnotation: (annotationType, options) => {
    const state = get();
    const id = `ann-${annotationType}-${Math.random().toString(36).slice(2, 7)}`;
    const count = state.annotations.length;

    const defaultColors: PastelColor[] = ['yellow', 'mint', 'sky', 'pink', 'peach', 'lavender'];
    const color =
      options?.color ??
      (annotationType === 'text' ? 'white' : defaultColors[count % defaultColors.length]);

    const defaultW =
      annotationType === 'sticky_note' ? 230 : annotationType === 'text' ? 200 : 160;
    const defaultH =
      annotationType === 'sticky_note'
        ? 165
        : annotationType === 'text'
          ? 64
          : options?.shapeVariant === 'rounded'
            ? 96
            : 140;

    const pos = options?.position ?? {
      x: 540 + (count % 3) * 250,
      y: 120 + Math.floor(count / 3) * 190,
    };

    const newAnn: CanvasAnnotationNode = {
      id,
      kind: 'annotation',
      annotationType,
      shapeVariant:
        annotationType === 'shape' ? (options?.shapeVariant ?? state.activeShapeVariant) : undefined,
      color,
      title: options?.title ?? '',
      content: options?.content ?? '',
      font: state.notesFont,
      width: Math.max(80, Math.round(options?.width ?? defaultW)),
      height: Math.max(48, Math.round(options?.height ?? defaultH)),
      position: pos,
    };

    set({
      past: pushHistory(state.past, state.nodes, state.annotations, state.edges),
      future: [],
      annotations: [...state.annotations, newAnn],
      selectedIds: [id],
      selectedAnnotationId: id,
      selectedNodeId: null,
      selectedEdgeId: null,
      editingAnnotationId: options?.autoEdit ? id : null,
      activeTool: 'hand',
    });
    persist(get());
    return id;
  },

  updateAnnotation: (id, patch) => {
    set((s) => ({
      annotations: s.annotations.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
    persist(get());
  },

  updateAnnotationPosition: (id, position) => {
    set((s) => ({
      annotations: s.annotations.map((a) => (a.id === id ? { ...a, position } : a)),
    }));
  },

  updateAnnotationDimensions: (id, width, height, shouldPersist = false, position) => {
    set((s) => ({
      annotations: s.annotations.map((a) =>
        a.id === id
          ? {
              ...a,
              width: Math.round(width),
              height: Math.round(height),
              position: position ?? a.position,
            }
          : a
      ),
    }));
    if (shouldPersist) persist(get());
  },

  removeAnnotation: (id) => {
    const state = get();
    const nextAnnotations = state.annotations.filter((a) => a.id !== id);
    const nextEdges = state.edges.filter((e) => e.source !== id && e.target !== id);
    set({
      past: pushHistory(state.past, state.nodes, state.annotations, state.edges),
      future: [],
      annotations: nextAnnotations,
      edges: nextEdges,
      selectedIds: state.selectedIds.filter((sid) => sid !== id),
      selectedAnnotationId: state.selectedAnnotationId === id ? null : state.selectedAnnotationId,
      editingAnnotationId: state.editingAnnotationId === id ? null : state.editingAnnotationId,
    });
    persist(get());
  },

  addEdge: (options) => {
    const state = get();
    if (options.source && options.target && options.source === options.target) return;

    const sourceIsSystem = Boolean(options.source && state.nodes.some((n) => n.id === options.source));
    const targetIsSystem = Boolean(options.target && state.nodes.some((n) => n.id === options.target));
    const kind: EdgeKind =
      options.kind ?? (sourceIsSystem && targetIsSystem ? 'traffic' : 'normal');

    const newEdge: SystemEdge = {
      id: `e-${Math.random().toString(36).slice(2, 8)}`,
      source: options.source,
      target: options.target,
      sourceAnchor: options.source ? (options.sourceAnchor ?? { rx: 0.5, ry: 0.5 }) : undefined,
      targetAnchor: options.target ? (options.targetAnchor ?? { rx: 0.5, ry: 0.5 }) : undefined,
      sourcePoint: options.source ? undefined : options.sourcePoint,
      targetPoint: options.target ? undefined : options.targetPoint,
      kind,
      pathType: 'straight',
      strokeStyle: 'solid',
      marker: 'arrow',
      color: '#334155',
      strokeWidth: 2,
      label: '',
      labelFont: state.notesFont,
    };

    const nextEdges = [...state.edges, newEdge];
    const simulation = runSimulation(state.nodes, nextEdges, state.scenario);

    set({
      past: pushHistory(state.past, state.nodes, state.annotations, state.edges),
      future: [],
      edges: nextEdges,
      simulation,
      selectedIds: [],
      selectedEdgeId: newEdge.id,
      selectedNodeId: null,
      selectedAnnotationId: null,
      activeTool: 'hand',
    });
    persist(get());
  },

  updateEdge: (id, patch, shouldPersist = true) => {
    const state = get();
    const nextEdges = state.edges.map((e) => (e.id === id ? { ...e, ...patch } : e));
    const simulation = runSimulation(state.nodes, nextEdges, state.scenario);
    set({ edges: nextEdges, simulation });
    if (shouldPersist) persist(get());
  },

  removeEdge: (id) => {
    const state = get();
    const nextEdges = state.edges.filter((e) => e.id !== id);
    const simulation = runSimulation(state.nodes, nextEdges, state.scenario);
    set({
      past: pushHistory(state.past, state.nodes, state.annotations, state.edges),
      future: [],
      edges: nextEdges,
      simulation,
      selectedEdgeId: state.selectedEdgeId === id ? null : state.selectedEdgeId,
    });
    persist(get());
  },

  setTrafficMultiplier: (multiplier) => {
    const state = get();
    const clamped = Math.max(0.1, Math.min(25, Number(multiplier.toFixed(2))));
    const scenario = { ...state.scenario, trafficMultiplier: clamped };
    const simulation = runSimulation(state.nodes, state.edges, scenario);
    set({ scenario, simulation });
    persist(get());
  },

  toggleSimulating: () => {
    const state = get();
    const scenario = { ...state.scenario, isSimulating: !state.scenario.isSimulating };
    set({ scenario });
    persist(get());
  },

  loadTemplate: (templateId) => {
    const state = get();
    const tpl = STARTER_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const nodes = structuredClone(tpl.nodes);
    const annotations = structuredClone(tpl.annotations ?? []);
    const edges = structuredClone(tpl.edges);
    const scenario: ScenarioSettings = {
      trafficMultiplier: tpl.scenario.trafficMultiplier ?? 1,
      isSimulating: tpl.scenario.isSimulating ?? true,
    };
    const simulation = runSimulation(nodes, edges, scenario);
    set({
      past: pushHistory(state.past, state.nodes, state.annotations, state.edges),
      future: [],
      projectName: tpl.name,
      designNotes: tpl.designNotes,
      nodes,
      annotations,
      edges,
      scenario,
      simulation,
      selectedIds: [],
      selectedNodeId: null,
      selectedAnnotationId: null,
      selectedEdgeId: null,
      editingAnnotationId: null,
      focusedNodeId: null,
      activeTool: 'hand',
    });
    persist(get());
  },

  loadBlankCanvas: () => {
    const state = get();
    const scenario: ScenarioSettings = { trafficMultiplier: 1, isSimulating: true };
    const nodes: SystemNode[] = [];
    const annotations: CanvasAnnotationNode[] = [];
    const edges: SystemEdge[] = [];
    set({
      past: pushHistory(state.past, state.nodes, state.annotations, state.edges),
      future: [],
      projectName: 'Untitled Design',
      designNotes: '',
      nodes,
      annotations,
      edges,
      scenario,
      simulation: runSimulation(nodes, edges, scenario),
      selectedIds: [],
      selectedNodeId: null,
      selectedAnnotationId: null,
      selectedEdgeId: null,
      editingAnnotationId: null,
      focusedNodeId: null,
      activeTool: 'hand',
    });
    persist(get());
  },

  importDocument: (doc) => {
    const state = get();
    const annotations = Array.isArray(doc.annotations) ? doc.annotations : [];
    const simulation = runSimulation(doc.nodes, doc.edges, doc.scenario);
    set({
      past: pushHistory(state.past, state.nodes, state.annotations, state.edges),
      future: [],
      projectId: doc.id || `proj-${Date.now()}`,
      projectName: doc.name || 'Imported Design',
      designNotes: doc.designNotes ?? '',
      nodes: doc.nodes,
      annotations,
      edges: doc.edges,
      scenario: doc.scenario,
      simulation,
      selectedIds: [],
      selectedNodeId: null,
      selectedAnnotationId: null,
      selectedEdgeId: null,
      editingAnnotationId: null,
    });
    persist(get());
  },

  exportDocument: () => {
    const s = get();
    return {
      version: 6,
      id: s.projectId,
      name: s.projectName,
      designNotes: s.designNotes,
      updatedAt: new Date().toISOString(),
      nodes: s.nodes,
      annotations: s.annotations,
      edges: s.edges,
      scenario: s.scenario,
    };
  },

  undo: () => {
    const state = get();
    if (state.past.length === 0) return;
    const prev = state.past[state.past.length - 1];
    const nextPast = state.past.slice(0, -1);
    const nextFuture = [
      {
        nodes: structuredClone(state.nodes),
        annotations: structuredClone(state.annotations),
        edges: structuredClone(state.edges),
      },
      ...state.future,
    ];
    const simulation = runSimulation(prev.nodes, prev.edges, state.scenario);
    set({
      past: nextPast,
      future: nextFuture,
      nodes: prev.nodes,
      annotations: prev.annotations,
      edges: prev.edges,
      simulation,
      selectedIds: [],
      selectedNodeId: null,
      selectedAnnotationId: null,
      selectedEdgeId: null,
      editingAnnotationId: null,
    });
    persist(get());
  },

  redo: () => {
    const state = get();
    if (state.future.length === 0) return;
    const next = state.future[0];
    const nextFuture = state.future.slice(1);
    const nextPast = pushHistory(state.past, state.nodes, state.annotations, state.edges);
    const simulation = runSimulation(next.nodes, next.edges, state.scenario);
    set({
      past: nextPast,
      future: nextFuture,
      nodes: next.nodes,
      annotations: next.annotations,
      edges: next.edges,
      simulation,
      selectedIds: [],
      selectedNodeId: null,
      selectedAnnotationId: null,
      selectedEdgeId: null,
      editingAnnotationId: null,
    });
    persist(get());
  },
}));
