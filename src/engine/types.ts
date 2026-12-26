export type ComponentType = 'traffic' | 'api_gateway' | 'load_balancer' | 'server' | 'cache' | 'database';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

export interface TrafficEndpoint {
  id: string;
  method: HttpMethod;
  path: string; // e.g. '/read', '/write', '/monitoring'
  sharePct: number; // relative traffic share %
  color?: string; // packet & badge color hex
}

export interface RouteFlow {
  method: HttpMethod;
  path: string;
  isWrite: boolean;
  rps: number;
  color?: string;
}

export type ComponentCategory = 'traffic' | 'network' | 'compute' | 'storage';

export type AnnotationType = 'sticky_note' | 'shape' | 'text';

export type ShapeVariant = 'rounded' | 'circle' | 'triangle' | 'diamond' | 'cloud';

export type PastelColor = 'yellow' | 'pink' | 'mint' | 'sky' | 'peach' | 'lavender' | 'white';

export type ComponentAccent =
  | 'graphite'
  | 'sky'
  | 'emerald'
  | 'amber'
  | 'violet'
  | 'rose'
  | 'orange'
  | 'teal';

export type CanvasTool = 'select' | 'hand' | 'arrow' | 'sticky' | 'shape' | 'text';

export type TimeUnit = 'sec' | 'min' | 'hour' | 'day';

export type NotesFont = 'hand' | 'sans' | 'mono';

export type TextSize = 'sm' | 'md' | 'lg' | 'xl';

export type TextAlignH = 'left' | 'center' | 'right';

export type TextAlignV = 'top' | 'middle' | 'bottom';

export type HealthStatus = 'idle' | 'healthy' | 'warning' | 'critical' | 'failed' | 'down';

export type VerdictSeverity = 'critical' | 'warning' | 'overkill' | 'good';

export type LoadBalancerAlgorithm =
  | 'round_robin'
  | 'weighted_round_robin'
  | 'least_connections'
  | 'least_response_time'
  | 'ip_hash';

export type FieldType =
  | 'number'
  | 'range'
  | 'boolean'
  | 'select'
  | 'text'
  | 'read_write_split'
  | 'traffic_endpoints'
  | 'server_hardware'
  | 'load_balancer_config'
  | 'api_gateway_config'
  | 'cache_config'
  | 'database_config';

export interface FieldOption {
  label: string;
  value: string;
}

export interface ComponentFieldSchema {
  key: string;
  label: string;
  type: FieldType;
  unit?: string;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: FieldOption[];
  presets?: string[];
  helpText?: string;
}

export type ComponentConfig = Record<string, number | boolean | string>;

export interface SystemNode {
  id: string;
  kind?: 'system' | 'annotation';
  type: ComponentType;
  label: string;
  position: { x: number; y: number };
  width?: number;
  height?: number;
  pattern?: string;
  accent?: ComponentAccent;
  notes?: string;
  showNoteOnCanvas?: boolean;
  config: ComponentConfig;
  isDown?: boolean;
}

export interface CanvasAnnotationNode {
  id: string;
  kind: 'annotation';
  annotationType: AnnotationType;
  shapeVariant?: ShapeVariant;
  color: PastelColor;
  title?: string;
  content: string;
  font?: NotesFont;
  fontSize?: TextSize;
  textAlign?: TextAlignH;
  verticalAlign?: TextAlignV;
  width?: number;
  height?: number;
  position: { x: number; y: number };
}

export type EdgeKind = 'traffic' | 'normal';
export type EdgeTrafficFilter = 'all' | 'read' | 'write';
export type EdgePathType = 'smoothstep' | 'bezier' | 'straight';
export type EdgeStrokeStyle = 'solid' | 'dashed' | 'dotted';
export type EdgeMarkerType = 'arrow' | 'both' | 'none';

export interface RelativeAnchor {
  rx: number; // 0..1 normalized horizontal position inside node
  ry: number; // 0..1 normalized vertical position inside node
}

export interface SystemEdge {
  id: string;
  source?: string; // Attached nodeId (undefined = free-floating anywhere on canvas)
  target?: string; // Attached nodeId (undefined = free-floating anywhere on canvas)
  sourceHandle?: string;
  targetHandle?: string;
  sourceAnchor?: RelativeAnchor;
  targetAnchor?: RelativeAnchor;
  sourcePoint?: { x: number; y: number }; // Exact canvas coordinates when detached
  targetPoint?: { x: number; y: number }; // Exact canvas coordinates when detached
  curveOffset?: { x: number; y: number }; // User-dragged 3rd middle curve handle offset from midpoint
  kind?: EdgeKind;
  trafficFilter?: EdgeTrafficFilter; // 'all' (default), 'read' (Reads Only), or 'write' (Writes Only)
  routePath?: string; // URL route pattern on API Gateway outgoing arrows (e.g. '/read', '/monitoring', '/api/*', '*')
  trafficWeight?: number; // Relative routing share weight (default 1)
  pathType?: EdgePathType;
  strokeStyle?: EdgeStrokeStyle;
  marker?: EdgeMarkerType;
  color?: string;
  strokeWidth?: number;
  label?: string;
  labelFont?: NotesFont;
}

export interface ScenarioSettings {
  trafficMultiplier: number;
  isSimulating: boolean;
}

export interface DisplayUnit {
  unitName: string;
  timeUnit: TimeUnit;
}

export interface TrafficFlow {
  readRps: number;
  writeRps: number;
  dailyWriteGB: number;
  routes?: RouteFlow[];
}

export interface NodeMetrics {
  nodeId: string;
  incomingRps: number;
  readRps: number;
  writeRps: number;
  cacheHitRps: number;
  droppedRps: number;
  shedRps: number;
  utilizationPct: number;
  latencyMs: number;
  projectedStorageGB: number;
  storageLimitGB: number;
  status: HealthStatus;
  failureReason?: string;
  summaryTag: string;
  routes?: RouteFlow[];
  unroutedRoutes?: RouteFlow[];
}

export interface EdgeFlow {
  edgeId: string;
  source: string;
  target: string;
  readRps: number;
  writeRps: number;
  droppedRps: number;
  totalRps: number;
  status: HealthStatus;
  routes?: RouteFlow[];
}

export interface AdvisorVerdict {
  id: string;
  ruleId: string;
  severity: VerdictSeverity;
  title: string;
  summary: string;
  suggestion: string;
  affectedNodeId?: string;
}

export interface SystemSummary {
  totalRps: number;
  readRps: number;
  writeRps: number;
  droppedRps: number;
  shedRps: number;
  errorRatePct: number;
  status: HealthStatus;
  validationState: 'pass' | 'degraded' | 'fail' | 'idle';
  failedNodeCount: number;
  firstFailedNodeId?: string;
  firstFailedNodeLabel?: string;
  displayUnit: DisplayUnit;
}

export interface SimulationResult {
  nodeMetrics: Record<string, NodeMetrics>;
  edgeFlows: Record<string, EdgeFlow>;
  verdicts: AdvisorVerdict[];
  summary: SystemSummary;
}

export interface ProjectDocument {
  version: 6;
  id: string;
  name: string;
  designNotes: string;
  updatedAt: string;
  nodes: SystemNode[];
  annotations: CanvasAnnotationNode[];
  edges: SystemEdge[];
  scenario: ScenarioSettings;
}

export interface StarterTemplate {
  id: string;
  name: string;
  tagline: string;
  badge: string;
  designNotes: string;
  nodes: SystemNode[];
  annotations: CanvasAnnotationNode[];
  edges: SystemEdge[];
  scenario: Partial<ScenarioSettings>;
}
