export const DIAGRAM_SCHEMA_VERSION = 1 as const;

export type DiagramType =
  | 'flowchart'
  | 'orgchart'
  | 'mindmap'
  | 'gantt'
  | 'timeline'
  | 'erd'
  | 'mermaid-readonly';

export type FlowDirection = 'TD' | 'LR' | 'RL' | 'BT';

export type NodeShape =
  | 'process'
  | 'decision'
  | 'terminator'
  | 'data'
  | 'document'
  | 'database'
  | 'subprocess'
  | 'manual-input'
  | 'delay'
  | 'connector'
  | 'swimlane-header'
  | 'note'
  | 'cloud'
  | 'actor'
  | 'callout'
  | 'hexagon'
  | 'cylinder'
  | 'parallelogram-alt'
  | 'trapezoid'
  | 'diamond-alt'
  | 'star'
  | 'card'
  | 'pill'
  | 'circle'
  | 'entity'
  | 'milestone'
  | 'task-bar'
  | 'icon-box';

export type EdgeRoutingMode = 'orthogonal' | 'straight' | 'bezier' | 'step';
export type ArrowHeadType = 'arrow' | 'open' | 'diamond' | 'circle' | 'none' | 'crow-one' | 'crow-many' | 'crow-zero-many';

export type OrgLayoutStyle = 'vertical' | 'horizontal' | 'hanging' | 'compact';
export type DagreRanker = 'network-simplex' | 'tight-tree' | 'longest-path';
export type GanttZoom = 'day' | 'week' | 'month' | 'quarter';
export type CalendarSystem = 'gregorian' | 'hijri';
export type WeekendPattern = 'sat-sun' | 'fri-sat' | 'none';

export interface Point2D {
  x: number;
  y: number;
}

export interface NodeStyle {
  fill: string;
  stroke: string;
  strokeWidth: number;
  textColor: string;
  fontSize: number;
  fontFamily: string;
  shadow: boolean;
  dashed: boolean;
  opacity: number;
}

export interface RichTextFormatting {
  bold?: boolean;
  italic?: boolean;
  linkUrl?: string;
}

export interface ErdAttribute {
  id: string;
  name: string;
  dataType: string;
  key?: 'PK' | 'FK' | 'UK' | '';
}

export interface GanttTaskData {
  start: string;
  end: string;
  durationDays: number;
  percentComplete: number;
  section: string;
  isMilestone?: boolean;
  isCritical?: boolean;
  dependencies: string[];
}

export interface DiagramNode {
  id: string;
  label: string;
  shape: NodeShape;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  pinned: boolean;
  locked: boolean;
  zIndex: number;
  layerId: string;
  groupId?: string;
  laneId?: string;
  parentId?: string;
  isMatrix?: boolean;
  collapsed?: boolean;
  emoji?: string;
  notes?: string;
  roleTitle?: string;
  department?: string;
  departmentColor?: string;
  photoUrl?: string;
  email?: string;
  headcountRollup?: number;
  richFormatting?: RichTextFormatting;
  erdAttributes?: ErdAttribute[];
  gantt?: GanttTaskData;
  style: NodeStyle;
}

export interface EdgeStyle {
  stroke: string;
  strokeWidth: number;
  dashed: boolean;
  dotted: boolean;
  arrowStart: ArrowHeadType;
  arrowEnd: ArrowHeadType;
  textColor: string;
  knockoutBg: string;
}

export interface DiagramEdge {
  id: string;
  source: string;
  target: string;
  sourcePort?: 'top' | 'right' | 'bottom' | 'left' | 'auto';
  targetPort?: 'top' | 'right' | 'bottom' | 'left' | 'auto';
  label?: string;
  routing: EdgeRoutingMode;
  waypoints: Point2D[];
  isMatrix?: boolean;
  style: EdgeStyle;
}

export interface DiagramGroup {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  stroke: string;
  collapsed?: boolean;
}

export interface DiagramLane {
  id: string;
  label: string;
  orientation: 'horizontal' | 'vertical';
  order: number;
  x: number;
  y: number;
  width: number;
  height: number;
  headerColor: string;
  bodyColor: string;
}

export interface DiagramLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
}

export interface GanttConfig {
  zoom: GanttZoom;
  calendar: CalendarSystem;
  weekend: WeekendPattern;
  holidays: string[];
  showTodayMarker: boolean;
  highlightCriticalPath: boolean;
}

export interface DiagramDocument {
  schemaVersion: number;
  id: string;
  title: string;
  type: DiagramType;
  direction: FlowDirection;
  rtl: boolean;
  themeId: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  groups: DiagramGroup[];
  lanes: DiagramLane[];
  layers: DiagramLayer[];
  orgLayoutStyle: OrgLayoutStyle;
  ganttConfig: GanttConfig;
  rawCode: string;
  readonlyMermaidSource?: string;
  readonlyMermaidKind?: string;
  updatedAt: number;
}

export interface DiagramThemePreset {
  id: string;
  nameEn: string;
  nameAr: string;
  isDark: boolean;
  canvasBg: string;
  gridColor: string;
  nodeFill: string;
  nodeStroke: string;
  nodeText: string;
  edgeStroke: string;
  edgeText: string;
  accent: string;
  palette: string[];
}

export interface ParseDiagnostic {
  line: number;
  column: number;
  severity: 'error' | 'warning';
  message: string;
}

export interface ParseResult {
  document: DiagramDocument;
  diagnostics: ParseDiagnostic[];
  mode: 'native' | 'mermaid-readonly';
  fidelityWarnings: string[];
}

export type HealthIssueKind =
  | 'disconnected-node'
  | 'crossing-edges'
  | 'overlapping-nodes'
  | 'missing-label'
  | 'dead-end'
  | 'multiple-roots'
  | 'org-cycle'
  | 'duplicate-employee';

export interface HealthIssue {
  id: string;
  kind: HealthIssueKind;
  severity: 'warning' | 'error' | 'info';
  nodeIds: string[];
  edgeIds: string[];
  messageKey: string;
  detail: string;
}

export interface LayoutOptions {
  direction?: FlowDirection;
  rtl?: boolean;
  nodeSep?: number;
  rankSep?: number;
  ranker?: DagreRanker;
  orgLayoutStyle?: OrgLayoutStyle;
  forceUnpin?: boolean;
}

export type WorkerLayoutRequest =
  | {
      type: 'layout';
      requestId: number;
      document: DiagramDocument;
      options: LayoutOptions;
    }
  | {
      type: 'health-check';
      requestId: number;
      document: DiagramDocument;
    };

export type WorkerLayoutResponse =
  | {
      type: 'layout-result';
      requestId: number;
      document: DiagramDocument;
      durationMs: number;
    }
  | {
      type: 'health-result';
      requestId: number;
      issues: HealthIssue[];
    }
  | {
      type: 'error';
      requestId: number;
      message: string;
    };

export const DIAGRAM_THEMES: readonly DiagramThemePreset[] = [
  {
    id: 'midnight-violet',
    nameEn: 'Midnight Violet',
    nameAr: 'بنفسجي منتصف الليل',
    isDark: true,
    canvasBg: '#09090b',
    gridColor: '#27272a',
    nodeFill: '#18181b',
    nodeStroke: '#8b5cf6',
    nodeText: '#fafafa',
    edgeStroke: '#a78bfa',
    edgeText: '#e4e4e7',
    accent: '#8b5cf6',
    palette: ['#8b5cf6', '#6366f1', '#ec4899', '#14b8a6', '#f59e0b'],
  },
  {
    id: 'studio-light',
    nameEn: 'Clean Studio Light',
    nameAr: 'استوديو فاتح ناصع',
    isDark: false,
    canvasBg: '#f8fafc',
    gridColor: '#e2e8f0',
    nodeFill: '#ffffff',
    nodeStroke: '#4f46e5',
    nodeText: '#0f172a',
    edgeStroke: '#475569',
    edgeText: '#1e293b',
    accent: '#4f46e5',
    palette: ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#e11d48'],
  },
  {
    id: 'emerald-gulf',
    nameEn: 'Emerald Gulf',
    nameAr: 'الخليج الزمردي',
    isDark: true,
    canvasBg: '#022c22',
    gridColor: '#065f46',
    nodeFill: '#064e3b',
    nodeStroke: '#eab308',
    nodeText: '#ecfdf5',
    edgeStroke: '#34d399',
    edgeText: '#fef08a',
    accent: '#eab308',
    palette: ['#10b981', '#eab308', '#14b8a6', '#38bdf8', '#f97316'],
  },
  {
    id: 'royal-navy',
    nameEn: 'Royal Sovereign Navy',
    nameAr: 'الأزرق الملكي',
    isDark: true,
    canvasBg: '#0a192f',
    gridColor: '#1e3a5f',
    nodeFill: '#112240',
    nodeStroke: '#60a5fa',
    nodeText: '#f8fafc',
    edgeStroke: '#93c5fd',
    edgeText: '#e2e8f0',
    accent: '#3b82f6',
    palette: ['#3b82f6', '#06b6d4', '#818cf8', '#f43f5e', '#fbbf24'],
  },
  {
    id: 'nordic-paper',
    nameEn: 'Nordic Blueprint',
    nameAr: 'المخطط الإسكندنافي',
    isDark: false,
    canvasBg: '#f1f5f9',
    gridColor: '#cbd5e1',
    nodeFill: '#ffffff',
    nodeStroke: '#0f172a',
    nodeText: '#0f172a',
    edgeStroke: '#334155',
    edgeText: '#0f172a',
    accent: '#0284c7',
    palette: ['#0f172a', '#0284c7', '#059669', '#d97706', '#dc2626'],
  },
  {
    id: 'cyber-cyan',
    nameEn: 'Cyber Neon',
    nameAr: 'سايبر نيون',
    isDark: true,
    canvasBg: '#05070d',
    gridColor: '#164e63',
    nodeFill: '#0b1120',
    nodeStroke: '#22d3ee',
    nodeText: '#ecfeff',
    edgeStroke: '#a855f7',
    edgeText: '#67e8f9',
    accent: '#22d3ee',
    palette: ['#22d3ee', '#a855f7', '#ec4899', '#2dd4bf', '#facc15'],
  },
  {
    id: 'warm-terracotta',
    nameEn: 'Warm Terracotta',
    nameAr: 'تيراكوتا دافئ',
    isDark: false,
    canvasBg: '#faf5f0',
    gridColor: '#e7d8c9',
    nodeFill: '#fffcf9',
    nodeStroke: '#c2410c',
    nodeText: '#292524',
    edgeStroke: '#9a3412',
    edgeText: '#431407',
    accent: '#c2410c',
    palette: ['#c2410c', '#b45309', '#0f766e', '#be123c', '#4338ca'],
  },
  {
    id: 'medical-teal',
    nameEn: 'Clinical Teal',
    nameAr: 'تيل الطبي',
    isDark: false,
    canvasBg: '#f0fdfa',
    gridColor: '#ccfbf1',
    nodeFill: '#ffffff',
    nodeStroke: '#0d9488',
    nodeText: '#134e4a',
    edgeStroke: '#0f766e',
    edgeText: '#115e59',
    accent: '#0d9488',
    palette: ['#0d9488', '#0284c7', '#2563eb', '#16a34a', '#d97706'],
  },
  {
    id: 'obsidian-gold',
    nameEn: 'Obsidian Gold',
    nameAr: 'أوبسيديان ذهبي',
    isDark: true,
    canvasBg: '#111113',
    gridColor: '#27272a',
    nodeFill: '#1c1917',
    nodeStroke: '#d4af37',
    nodeText: '#fef3c7',
    edgeStroke: '#f59e0b',
    edgeText: '#fde68a',
    accent: '#d4af37',
    palette: ['#d4af37', '#f59e0b', '#fb7185', '#38bdf8', '#34d399'],
  },
  {
    id: 'rose-quartz',
    nameEn: 'Rose Editorial',
    nameAr: 'وردي تحريري',
    isDark: false,
    canvasBg: '#fff1f2',
    gridColor: '#fecdd3',
    nodeFill: '#ffffff',
    nodeStroke: '#e11d48',
    nodeText: '#4c0519',
    edgeStroke: '#be123c',
    edgeText: '#881337',
    accent: '#e11d48',
    palette: ['#e11d48', '#db2777', '#7c3aed', '#0284c7', '#059669'],
  },
  {
    id: 'forest-slate',
    nameEn: 'Forest Slate',
    nameAr: 'غابة أردوازية',
    isDark: true,
    canvasBg: '#0f1715',
    gridColor: '#1e352f',
    nodeFill: '#162722',
    nodeStroke: '#4ade80',
    nodeText: '#ecfdf5',
    edgeStroke: '#86efac',
    edgeText: '#dcfce7',
    accent: '#4ade80',
    palette: ['#4ade80', '#2dd4bf', '#38bdf8', '#facc15', '#fb923c'],
  },
  {
    id: 'monochrome-ink',
    nameEn: 'Monochrome Ink',
    nameAr: 'حبر أحادي اللون',
    isDark: false,
    canvasBg: '#ffffff',
    gridColor: '#e5e7eb',
    nodeFill: '#ffffff',
    nodeStroke: '#111827',
    nodeText: '#111827',
    edgeStroke: '#111827',
    edgeText: '#111827',
    accent: '#111827',
    palette: ['#111827', '#374151', '#6b7280', '#4b5563', '#1f2937'],
  },
];

export function getThemePreset(themeId: string): DiagramThemePreset {
  return DIAGRAM_THEMES.find((t) => t.id === themeId) ?? DIAGRAM_THEMES[0];
}

export function createDefaultNodeStyle(theme: DiagramThemePreset, fontFamily?: string): NodeStyle {
  return {
    fill: theme.nodeFill,
    stroke: theme.nodeStroke,
    strokeWidth: 2,
    textColor: theme.nodeText,
    fontSize: 14,
    fontFamily: fontFamily ?? "'Cairo', 'IBM Plex Sans Arabic', 'Noto Nastaliq Urdu', system-ui, sans-serif",
    shadow: true,
    dashed: false,
    opacity: 1,
  };
}

export function createDefaultEdgeStyle(theme: DiagramThemePreset): EdgeStyle {
  return {
    stroke: theme.edgeStroke,
    strokeWidth: 2,
    dashed: false,
    dotted: false,
    arrowStart: 'none',
    arrowEnd: 'arrow',
    textColor: theme.edgeText,
    knockoutBg: theme.canvasBg,
  };
}

export function createEmptyDiagram(
  title = 'New Diagram',
  type: DiagramType = 'flowchart',
  themeId = 'midnight-violet',
  rtl = false
): DiagramDocument {
  return {
    schemaVersion: DIAGRAM_SCHEMA_VERSION,
    id: `diag-${Date.now().toString(36)}`,
    title,
    type,
    direction: rtl ? 'RL' : 'TD',
    rtl,
    themeId,
    nodes: [],
    edges: [],
    groups: [],
    lanes: [],
    layers: [{ id: 'layer-default', name: 'Default', visible: true, locked: false }],
    orgLayoutStyle: 'vertical',
    ganttConfig: {
      zoom: 'day',
      calendar: rtl ? 'hijri' : 'gregorian',
      weekend: rtl ? 'fri-sat' : 'sat-sun',
      holidays: [],
      showTodayMarker: true,
      highlightCriticalPath: true,
    },
    rawCode: '',
    updatedAt: Date.now(),
  };
}

export function migrateDiagramDocument(raw: unknown): DiagramDocument {
  if (!raw || typeof raw !== 'object') {
    return createEmptyDiagram();
  }
  const obj = raw as Partial<DiagramDocument>;
  const theme = getThemePreset(typeof obj.themeId === 'string' ? obj.themeId : 'midnight-violet');
  const base = createEmptyDiagram(
    typeof obj.title === 'string' ? obj.title : 'Imported Diagram',
    obj.type ?? 'flowchart',
    theme.id,
    Boolean(obj.rtl)
  );
  return {
    ...base,
    ...obj,
    schemaVersion: DIAGRAM_SCHEMA_VERSION,
    nodes: Array.isArray(obj.nodes)
      ? obj.nodes.map((n, idx) => ({
          ...n,
          rotation: typeof n.rotation === 'number' ? n.rotation : 0,
          pinned: Boolean(n.pinned),
          locked: Boolean(n.locked),
          zIndex: typeof n.zIndex === 'number' ? n.zIndex : idx + 1,
          layerId: n.layerId || 'layer-default',
          style: { ...createDefaultNodeStyle(theme), ...(n.style ?? {}) },
        }))
      : [],
    edges: Array.isArray(obj.edges)
      ? obj.edges.map((e) => ({
          ...e,
          routing: e.routing ?? 'orthogonal',
          waypoints: Array.isArray(e.waypoints) ? e.waypoints : [],
          style: { ...createDefaultEdgeStyle(theme), ...(e.style ?? {}) },
        }))
      : [],
    groups: Array.isArray(obj.groups) ? obj.groups : [],
    lanes: Array.isArray(obj.lanes) ? obj.lanes : [],
    layers:
      Array.isArray(obj.layers) && obj.layers.length > 0
        ? obj.layers
        : [{ id: 'layer-default', name: 'Default', visible: true, locked: false }],
    ganttConfig: {
      ...base.ganttConfig,
      ...(obj.ganttConfig ?? {}),
    },
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
  };
}
