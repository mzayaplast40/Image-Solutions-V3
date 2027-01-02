import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '@fontsource/cairo/600.css';
import '@fontsource/noto-nastaliq-urdu/400.css';
import {
  CheckCircle2,
  Code2,
  Command,
  Copy,
  Download,
  Eye,
  FileCode2,
  FolderOpen,
  GitBranch,
  Grid,
  HelpCircle,
  Keyboard,
  Layers,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Network,
  Paintbrush,
  Palette,
  Play,
  Plus,
  Redo2,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  Stethoscope,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import type { Language } from '../../types/tools.ts';
import { DIAGRAM_STUDIO_UI } from '../../i18n/diagramStudioStrings.ts';
import {
  DIAGRAM_THEMES,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type EdgeRoutingMode,
  type FlowDirection,
  type GanttZoom,
  type HealthIssue,
  type NodeShape,
  type NodeStyle,
  type OrgLayoutStyle,
  type ParseDiagnostic,
  type Point2D,
  type WorkerLayoutRequest,
  type WorkerLayoutResponse,
  createDefaultEdgeStyle,
  createDefaultNodeStyle,
  createEmptyDiagram,
  getThemePreset,
  migrateDiagramDocument,
} from './types.ts';
import {
  parseDrawioXml,
  parseInputToDiagram,
  serializeDiagramToCsv,
  serializeDiagramToDrawio,
  serializeDiagramToMermaid,
  serializeDiagramToOutline,
} from './parserAndSerializer.ts';
import {
  analyzeDiagramHealth,
  computeGanttCriticalPathAndPositions,
  runAutoLayout,
} from './layoutEngine.ts';
import {
  type DiagramSnapshot,
  type SavedDiagramProject,
  deleteProjectFromDb,
  listProjectsFromDb,
  listSnapshotsFromDb,
  saveProjectToDb,
  saveSnapshotToDb,
} from './diagramDb.ts';
import {
  type PdfPagePreset,
  buildDiagramSvg,
  buildStandaloneHtmlViewer,
  decodeDiagramFromHash,
  encodeDiagramToShareUrl,
  exportDiagramPdf,
  exportDiagramPng,
  getDiagramBounds,
} from './exporters.ts';
import {
  DIAGRAM_TEMPLATES,
  type DiagramTemplateSpec,
  FEATURED_EXAMPLE_IDS,
  type TemplateCategory,
} from './templatesCatalog.ts';
import { CodeEditorPane } from './CodeEditorPane.tsx';
import { DiagramCanvas } from './DiagramCanvas.tsx';

interface DiagramStudioWorkbenchProps {
  lang: Language;
}

type EditorMode = 'split' | 'visual' | 'code';
type InspectorTab = 'style' | 'layers' | 'health';

const SHAPE_PALETTE: Array<{ shape: NodeShape; labelEn: string; labelAr: string }> = [
  { shape: 'process', labelEn: 'Process Box', labelAr: 'عملية' },
  { shape: 'decision', labelEn: 'Decision', labelAr: 'قرار' },
  { shape: 'terminator', labelEn: 'Start / End', labelAr: 'بداية / نهاية' },
  { shape: 'pill', labelEn: 'Pill', labelAr: 'كبسولة' },
  { shape: 'data', labelEn: 'Data I/O', labelAr: 'إدخال / إخراج' },
  { shape: 'database', labelEn: 'Database', labelAr: 'قاعدة بيانات' },
  { shape: 'subprocess', labelEn: 'Subprocess', labelAr: 'عملية فرعية' },
  { shape: 'document', labelEn: 'Document', labelAr: 'مستند' },
  { shape: 'manual-input', labelEn: 'Manual Input', labelAr: 'إدخال يدوي' },
  { shape: 'delay', labelEn: 'Delay', labelAr: 'انتظار' },
  { shape: 'connector', labelEn: 'Connector', labelAr: 'رابط' },
  { shape: 'circle', labelEn: 'Circle', labelAr: 'دائرة' },
  { shape: 'hexagon', labelEn: 'Prepare / Hex', labelAr: 'تحضير' },
  { shape: 'cloud', labelEn: 'Cloud', labelAr: 'سحابة' },
  { shape: 'actor', labelEn: 'Actor / User', labelAr: 'مستخدم' },
  { shape: 'note', labelEn: 'Sticky Note', labelAr: 'ملاحظة' },
  { shape: 'callout', labelEn: 'Callout', labelAr: 'تعليق' },
  { shape: 'card', labelEn: 'Org Card', labelAr: 'بطاقة هيكل' },
  { shape: 'parallelogram-alt', labelEn: 'Parallel Alt', labelAr: 'متوازي معكوس' },
  { shape: 'trapezoid', labelEn: 'Manual Op', labelAr: 'شبه منحرف' },
  { shape: 'cylinder', labelEn: 'Storage', labelAr: 'تخزين' },
  { shape: 'diamond-alt', labelEn: 'Gateway', labelAr: 'بوابة' },
  { shape: 'star', labelEn: 'Highlight Star', labelAr: 'نجمة' },
  { shape: 'entity', labelEn: 'ERD Entity', labelAr: 'كيان ERD' },
  { shape: 'milestone', labelEn: 'Milestone', labelAr: 'معلم رئيسي' },
  { shape: 'task-bar', labelEn: 'Gantt Task', labelAr: 'شريط مهمة' },
];

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const DiagramStudioWorkbench: React.FC<DiagramStudioWorkbenchProps> = ({ lang }) => {
  const ui = DIAGRAM_STUDIO_UI[lang] ?? DIAGRAM_STUDIO_UI.en;
  const rtlUi = lang === 'ar' || lang === 'ur';

  const initialTemplate = useMemo(() => {
    const preferredId = rtlUi ? 'ar-approval-flow' : 'org-startup';
    return DIAGRAM_TEMPLATES.find((t) => t.id === preferredId) ?? DIAGRAM_TEMPLATES[0];
  }, [rtlUi]);

  const [doc, setDoc] = useState<DiagramDocument>(() => {
    const parsed = parseInputToDiagram(initialTemplate.code, initialTemplate.themeId);
    const baseDoc: DiagramDocument = {
      ...parsed.document,
      title: rtlUi ? initialTemplate.titleAr : initialTemplate.titleEn,
      rtl: initialTemplate.rtl,
    };
    return baseDoc;
  });

  const [codeText, setCodeText] = useState(initialTemplate.code);
  const [diagnostics, setDiagnostics] = useState<ParseDiagnostic[]>([]);
  const [fidelityWarnings, setFidelityWarnings] = useState<string[]>([]);

  const [mode, setMode] = useState<EditorMode>('split');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('style');
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [copiedStyle, setCopiedStyle] = useState<NodeStyle | null>(null);
  const [clipboardNodes, setClipboardNodes] = useState<DiagramNode[]>([]);

  const [showGrid, setShowGrid] = useState(true);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [showMinimap, setShowMinimap] = useState(true);
  const [panMode, setPanMode] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point2D>({ x: 40, y: 40 });
  const [showShapesDrawer, setShowShapesDrawer] = useState(true);
  const [showInspectorMobile, setShowInspectorMobile] = useState(false);

  // Undo / Redo Stacks
  const [undoStack, setUndoStack] = useState<DiagramDocument[]>([]);
  const [redoStack, setRedoStack] = useState<DiagramDocument[]>([]);

  // Modals & Drawers
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templateCategory, setTemplateCategory] = useState<TemplateCategory | 'all'>('all');
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [presentationMode, setPresentationMode] = useState(false);

  // Export options
  const [pngScale, setPngScale] = useState<1 | 2 | 3 | 4>(2);
  const [transparentExport, setTransparentExport] = useState(false);
  const [pdfPageSize, setPdfPageSize] = useState<PdfPagePreset>('A4');
  const [pdfOrientation, setPdfOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [pdfMode, setPdfMode] = useState<'fit' | 'tile'>('fit');
  const [shareUrlResult, setShareUrlResult] = useState<{ url: string; warning: boolean } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [readonlyMermaidSvg, setReadonlyMermaidSvg] = useState<string>('');

  // Saved Projects & Health
  const [savedProjects, setSavedProjects] = useState<SavedDiagramProject[]>([]);
  const [snapshots, setSnapshots] = useState<DiagramSnapshot[]>([]);
  const [healthIssues, setHealthIssues] = useState<HealthIssue[]>([]);
  const [highlightedNodeIds, setHighlightedNodeIds] = useState<string[]>([]);

  const workerRef = useRef<Worker | null>(null);
  const workerReqIdRef = useRef(1);
  const pendingWorkerResolveRef = useRef<Map<number, (d: DiagramDocument) => void>>(new Map());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  // Initialize Worker cleanly + cleanup on unmount
  useEffect(() => {
    try {
      const worker = new Worker(new URL('./layoutWorker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (ev: MessageEvent<WorkerLayoutResponse>) => {
        const msg = ev.data;
        if (msg.type === 'layout-result') {
          const resolver = pendingWorkerResolveRef.current.get(msg.requestId);
          pendingWorkerResolveRef.current.delete(msg.requestId);
          if (resolver) resolver(msg.document);
        } else if (msg.type === 'health-result') {
          setHealthIssues(msg.issues);
        }
      };
      workerRef.current = worker;
      return () => {
        worker.terminate();
        workerRef.current = null;
        pendingWorkerResolveRef.current.clear();
      };
    } catch {
      return undefined;
    }
  }, []);

  const executeLayoutAsync = useCallback(
    async (inputDoc: DiagramDocument, forceUnpin = false): Promise<DiagramDocument> => {
      if (inputDoc.type === 'gantt') {
        return computeGanttCriticalPathAndPositions(inputDoc);
      }
      if (inputDoc.type === 'mermaid-readonly') {
        return inputDoc;
      }

      const worker = workerRef.current;
      if (worker) {
        try {
          const requestId = workerReqIdRef.current++;
          const result = await new Promise<DiagramDocument>((resolve, reject) => {
            const timeout = setTimeout(() => {
              pendingWorkerResolveRef.current.delete(requestId);
              reject(new Error('Worker timeout'));
            }, 3500);
            pendingWorkerResolveRef.current.set(requestId, (layouted) => {
              clearTimeout(timeout);
              resolve(layouted);
            });
            const req: WorkerLayoutRequest = {
              type: 'layout',
              requestId,
              document: inputDoc,
              options: {
                direction: inputDoc.direction,
                rtl: inputDoc.rtl,
                orgLayoutStyle: inputDoc.orgLayoutStyle,
                forceUnpin,
              },
            };
            worker.postMessage(req);
          });
          return result;
        } catch {
          // Fallback synchronously on main thread
        }
      }
      return runAutoLayout(inputDoc, {
        direction: inputDoc.direction,
        rtl: inputDoc.rtl,
        orgLayoutStyle: inputDoc.orgLayoutStyle,
        forceUnpin,
      });
    },
    []
  );

  // Run initial layout on mount & check URL hash share state
  useEffect(() => {
    let active = true;
    (async () => {
      if (typeof window !== 'undefined' && window.location.hash.includes('d=')) {
        const shared = await decodeDiagramFromHash(window.location.hash);
        if (active && shared) {
          setDoc(shared);
          setCodeText(shared.rawCode || serializeDiagramToMermaid(shared).code);
          return;
        }
      }
      const layouted = await executeLayoutAsync(doc, true);
      if (active) setDoc(layouted);
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced IndexedDB autosave
  useEffect(() => {
    const timer = setTimeout(() => {
      saveProjectToDb(doc).catch(() => {});
    }, 850);
    return () => clearTimeout(timer);
  }, [doc]);

  // Fit diagram to viewport
  const fitToScreen = useCallback((targetDoc?: DiagramDocument) => {
    const current = targetDoc ?? doc;
    const bounds = getDiagramBounds(current, 48);
    const viewW = typeof window !== 'undefined' ? Math.max(420, window.innerWidth * (mode === 'split' ? 0.5 : 0.72)) : 800;
    const viewH = typeof window !== 'undefined' ? Math.max(360, window.innerHeight - 240) : 560;
    const scale = Math.min(1.4, Math.max(0.2, Math.min(viewW / bounds.width, viewH / bounds.height)));
    setZoom(scale);
    setPan({
      x: (viewW - bounds.width * scale) / 2 - bounds.minX * scale,
      y: (viewH - bounds.height * scale) / 2 - bounds.minY * scale,
    });
  }, [doc, mode]);

  const commitDocument = useCallback((nextDoc: DiagramDocument, recordUndo = true, syncCode = false) => {
    setDoc((prev) => {
      if (recordUndo) {
        setUndoStack((stack) => [...stack.slice(-79), prev]);
        setRedoStack([]);
      }
      const updated = { ...nextDoc, updatedAt: Date.now() };
      if (syncCode && updated.type !== 'mermaid-readonly') {
        if (updated.type === 'orgchart' && updated.rawCode.includes(',')) {
          const csv = serializeDiagramToCsv(updated);
          setCodeText(csv);
          updated.rawCode = csv;
        } else {
          const ser = serializeDiagramToMermaid(updated);
          setCodeText(ser.code);
          setFidelityWarnings(ser.fidelityWarnings);
          updated.rawCode = ser.code;
        }
      }
      return updated;
    });
  }, []);

  // Live code edit -> parse -> preserve pinned positions -> layout
  const handleCodeChange = useCallback(
    (nextCode: string) => {
      setCodeText(nextCode);
    },
    []
  );

  const prevParsedCodeRef = useRef(initialTemplate.code);
  useEffect(() => {
    if (codeText === prevParsedCodeRef.current) return;
    const timer = setTimeout(async () => {
      prevParsedCodeRef.current = codeText;
      const parsed = parseInputToDiagram(codeText, doc.themeId);
      setDiagnostics(parsed.diagnostics);
      setFidelityWarnings(parsed.fidelityWarnings);

      // Preserve pinned node coordinates & custom styles by ID
      const existingById = new Map(doc.nodes.map((n) => [n.id, n]));
      const mergedNodes = parsed.document.nodes.map((n) => {
        const old = existingById.get(n.id);
        if (old?.pinned) {
          return {
            ...n,
            x: old.x,
            y: old.y,
            width: old.width,
            height: old.height,
            rotation: old.rotation,
            pinned: true,
          };
        }
        return n;
      });

      const nextDoc: DiagramDocument = {
        ...parsed.document,
        id: doc.id,
        title: doc.title,
        rtl: parsed.document.direction === 'RL' ? true : doc.rtl,
        nodes: mergedNodes,
        ganttConfig: doc.ganttConfig,
        orgLayoutStyle: doc.orgLayoutStyle,
      };
      const layouted = await executeLayoutAsync(nextDoc, false);
      setDoc(layouted);
    }, 280);
    return () => clearTimeout(timer);
  }, [codeText, doc.id, doc.title, doc.themeId, doc.rtl, doc.nodes, doc.ganttConfig, doc.orgLayoutStyle, executeLayoutAsync]);

  const handleApplyTemplate = useCallback(
    async (tpl: DiagramTemplateSpec) => {
      prevParsedCodeRef.current = tpl.code;
      setCodeText(tpl.code);
      const parsed = parseInputToDiagram(tpl.code, tpl.themeId);
      setDiagnostics(parsed.diagnostics);
      setFidelityWarnings(parsed.fidelityWarnings);
      const built: DiagramDocument = {
        ...parsed.document,
        title: rtlUi ? tpl.titleAr : tpl.titleEn,
        rtl: tpl.rtl,
        themeId: tpl.themeId,
      };
      const layouted = await executeLayoutAsync(built, true);
      commitDocument(layouted, true, false);
      setSelectedNodeIds([]);
      setSelectedEdgeId(null);
      setTemplatesOpen(false);
      fitToScreen(layouted);
    },
    [rtlUi, executeLayoutAsync, commitDocument, fitToScreen]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setRedoStack((r) => [...r, doc]);
      setDoc(previous);
      if (previous.rawCode) {
        prevParsedCodeRef.current = previous.rawCode;
        setCodeText(previous.rawCode);
      }
      return stack.slice(0, -1);
    });
  }, [doc]);

  const handleRedo = useCallback(() => {
    setRedoStack((stack) => {
      if (stack.length === 0) return stack;
      const next = stack[stack.length - 1];
      setUndoStack((u) => [...u, doc]);
      setDoc(next);
      if (next.rawCode) {
        prevParsedCodeRef.current = next.rawCode;
        setCodeText(next.rawCode);
      }
      return stack.slice(0, -1);
    });
  }, [doc]);

  const handleUpdateNodes = useCallback(
    (updater: (nodes: DiagramNode[]) => DiagramNode[], recordUndo = true) => {
      const nextNodes = updater(doc.nodes);
      const nextDoc = { ...doc, nodes: nextNodes };
      if (recordUndo) {
        commitDocument(nextDoc, true, true);
      } else {
        setDoc(nextDoc);
      }
    },
    [doc, commitDocument]
  );

  const handleUpdateEdge = useCallback(
    (edgeId: string, patch: Partial<DiagramEdge>, recordUndo = true) => {
      const nextEdges = doc.edges.map((e) => (e.id === edgeId ? { ...e, ...patch } : e));
      const nextDoc = { ...doc, edges: nextEdges };
      if (recordUndo) {
        commitDocument(nextDoc, true, true);
      } else {
        setDoc(nextDoc);
      }
    },
    [doc, commitDocument]
  );

  const handleConnectNodes = useCallback(
    (sourceId: string, targetId: string) => {
      if (doc.edges.some((e) => e.source === sourceId && e.target === targetId)) return;
      const theme = getThemePreset(doc.themeId);
      const newEdge: DiagramEdge = {
        id: `edge-${Date.now().toString(36)}`,
        source: sourceId,
        target: targetId,
        routing: 'orthogonal',
        waypoints: [],
        style: createDefaultEdgeStyle(theme),
      };
      commitDocument({ ...doc, edges: [...doc.edges, newEdge] }, true, true);
    },
    [doc, commitDocument]
  );

  const handleCreateNodeAt = useCallback(
    (x: number, y: number, connectFromNodeId?: string, shape: NodeShape = 'process') => {
      const theme = getThemePreset(doc.themeId);
      const id = `N${doc.nodes.length + 1}_${Math.random().toString(36).slice(2, 5)}`;
      const newNode: DiagramNode = {
        id,
        label: rtlUi ? 'عنصر جديد' : 'New Node',
        shape,
        x,
        y,
        width: shape === 'decision' ? 148 : 172,
        height: shape === 'decision' ? 84 : 62,
        rotation: 0,
        pinned: true,
        locked: false,
        zIndex: doc.nodes.length + 1,
        layerId: doc.layers[0]?.id ?? 'layer-default',
        parentId: connectFromNodeId && (doc.type === 'orgchart' || doc.type === 'mindmap') ? connectFromNodeId : undefined,
        style: createDefaultNodeStyle(theme),
      };
      const nextEdges = [...doc.edges];
      if (connectFromNodeId) {
        nextEdges.push({
          id: `edge-${Date.now().toString(36)}`,
          source: connectFromNodeId,
          target: id,
          routing: 'orthogonal',
          waypoints: [],
          style: createDefaultEdgeStyle(theme),
        });
      }
      commitDocument({ ...doc, nodes: [...doc.nodes, newNode], edges: nextEdges }, true, true);
      setSelectedNodeIds([id]);
    },
    [doc, rtlUi, commitDocument]
  );

  const handleDeleteSelected = useCallback(() => {
    if (selectedNodeIds.length > 0) {
      const delSet = new Set(selectedNodeIds);
      const nextNodes = doc.nodes.filter((n) => !delSet.has(n.id) && !n.locked);
      const remainingIds = new Set(nextNodes.map((n) => n.id));
      const nextEdges = doc.edges.filter((e) => remainingIds.has(e.source) && remainingIds.has(e.target));
      commitDocument({ ...doc, nodes: nextNodes, edges: nextEdges }, true, true);
      setSelectedNodeIds([]);
    } else if (selectedEdgeId) {
      const nextEdges = doc.edges.filter((e) => e.id !== selectedEdgeId);
      commitDocument({ ...doc, edges: nextEdges }, true, true);
      setSelectedEdgeId(null);
    }
  }, [selectedNodeIds, selectedEdgeId, doc, commitDocument]);

  const handleThemeChange = useCallback(
    (themeId: string) => {
      const theme = getThemePreset(themeId);
      const nextNodes = doc.nodes.map((n, idx) => ({
        ...n,
        style: {
          ...n.style,
          fill: theme.nodeFill,
          stroke: idx === 0 ? theme.accent : theme.nodeStroke,
          textColor: theme.nodeText,
        },
      }));
      const nextEdges = doc.edges.map((e) => ({
        ...e,
        style: {
          ...e.style,
          stroke: theme.edgeStroke,
          textColor: theme.edgeText,
          knockoutBg: theme.canvasBg,
        },
      }));
      commitDocument({ ...doc, themeId, nodes: nextNodes, edges: nextEdges }, true, false);
    },
    [doc, commitDocument]
  );

  const handleToggleRtlDiagram = useCallback(async () => {
    const nextRtl = !doc.rtl;
    const nextDir: FlowDirection = nextRtl ? (doc.direction === 'LR' ? 'RL' : doc.direction) : doc.direction === 'RL' ? 'LR' : doc.direction;
    const nextDoc: DiagramDocument = {
      ...doc,
      rtl: nextRtl,
      direction: nextDir,
      ganttConfig: {
        ...doc.ganttConfig,
        calendar: nextRtl ? 'hijri' : 'gregorian',
        weekend: nextRtl ? 'fri-sat' : 'sat-sun',
      },
    };
    const layouted = await executeLayoutAsync(nextDoc, true);
    commitDocument(layouted, true, true);
  }, [doc, executeLayoutAsync, commitDocument]);

  const handleAddSwimlane = useCallback(() => {
    const theme = getThemePreset(doc.themeId);
    const order = doc.lanes.length;
    const laneHeight = 200;
    const lane = {
      id: `lane_${order + 1}`,
      label: rtlUi ? `ممر ${order + 1}` : `Lane ${order + 1}`,
      orientation: 'horizontal' as const,
      order,
      x: 40,
      y: 40 + order * (laneHeight + 16),
      width: 920,
      height: laneHeight,
      headerColor: theme.palette[order % theme.palette.length],
      bodyColor: theme.isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.03)',
    };
    commitDocument({ ...doc, lanes: [...doc.lanes, lane] }, true, true);
  }, [doc, rtlUi, commitDocument]);

  const handleGroupSelected = useCallback(() => {
    if (selectedNodeIds.length < 2) return;
    const members = doc.nodes.filter((n) => selectedNodeIds.includes(n.id));
    if (members.length < 2) return;
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const m of members) {
      minX = Math.min(minX, m.x);
      minY = Math.min(minY, m.y);
      maxX = Math.max(maxX, m.x + m.width);
      maxY = Math.max(maxY, m.y + m.height);
    }
    const groupId = `grp_${Date.now().toString(36)}`;
    const theme = getThemePreset(doc.themeId);
    const grp = {
      id: groupId,
      label: rtlUi ? 'مجموعة' : 'Group',
      x: minX - 24,
      y: minY - 36,
      width: maxX - minX + 48,
      height: maxY - minY + 60,
      fill: theme.isDark ? 'rgba(139,92,246,0.08)' : 'rgba(79,70,229,0.06)',
      stroke: theme.accent,
    };
    const nextNodes = doc.nodes.map((n) => (selectedNodeIds.includes(n.id) ? { ...n, groupId } : n));
    commitDocument({ ...doc, groups: [...doc.groups, grp], nodes: nextNodes }, true, false);
  }, [selectedNodeIds, doc, rtlUi, commitDocument]);

  const handleUngroupSelected = useCallback(() => {
    const groupIds = new Set(
      doc.nodes.filter((n) => selectedNodeIds.includes(n.id) && n.groupId).map((n) => n.groupId as string)
    );
    if (groupIds.size === 0) return;
    const nextGroups = doc.groups.filter((g) => !groupIds.has(g.id));
    const nextNodes = doc.nodes.map((n) => (n.groupId && groupIds.has(n.groupId) ? { ...n, groupId: undefined } : n));
    commitDocument({ ...doc, groups: nextGroups, nodes: nextNodes }, true, false);
  }, [doc, selectedNodeIds, commitDocument]);

  const handleRunHealthCheck = useCallback(() => {
    const issues = analyzeDiagramHealth(doc);
    setHealthIssues(issues);
    setInspectorTab('health');
    if (issues.length === 0) {
      setHighlightedNodeIds([]);
      notify(ui.healthClean);
    } else {
      setHighlightedNodeIds(issues.flatMap((i) => i.nodeIds));
    }
  }, [doc, ui.healthClean, notify]);

  const handleSaveSnapshot = useCallback(async () => {
    await saveSnapshotToDb(doc, new Date().toLocaleTimeString());
    const list = await listSnapshotsFromDb(doc.id);
    setSnapshots(list);
    notify(ui.snapshotCreated);
  }, [doc, ui.snapshotCreated, notify]);

  // Load projects & snapshots when drawer opens
  useEffect(() => {
    if (!projectsOpen) return;
    listProjectsFromDb().then(setSavedProjects).catch(() => {});
    listSnapshotsFromDb(doc.id).then(setSnapshots).catch(() => {});
  }, [projectsOpen, doc.id]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable;

      if (e.key === 'Escape') {
        setCommandOpen(false);
        setShortcutsOpen(false);
        setExportModalOpen(false);
        setTemplatesOpen(false);
        setPresentationMode(false);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveSnapshot();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setExportModalOpen(true);
        return;
      }

      if (e.key === 'F5') {
        e.preventDefault();
        setPresentationMode((prev) => !prev);
        return;
      }

      if (inInput) return;

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y')) {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        if (selectedNodeIds.length > 0) {
          setClipboardNodes(doc.nodes.filter((n) => selectedNodeIds.includes(n.id)));
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x') {
        if (selectedNodeIds.length > 0) {
          setClipboardNodes(doc.nodes.filter((n) => selectedNodeIds.includes(n.id)));
          handleDeleteSelected();
        }
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'v' || e.key.toLowerCase() === 'd')) {
        e.preventDefault();
        const sourceList =
          e.key.toLowerCase() === 'd'
            ? doc.nodes.filter((n) => selectedNodeIds.includes(n.id))
            : clipboardNodes;
        if (sourceList.length > 0) {
          const clones = sourceList.map((n, idx) => ({
            ...n,
            id: `${n.id}_c${Date.now().toString(36).slice(-3)}${idx}`,
            x: n.x + 28,
            y: n.y + 28,
          }));
          commitDocument({ ...doc, nodes: [...doc.nodes, ...clones] }, true, true);
          setSelectedNodeIds(clones.map((c) => c.id));
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteSelected();
      } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && selectedNodeIds.length > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 2;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const selSet = new Set(selectedNodeIds);
        commitDocument(
          {
            ...doc,
            nodes: doc.nodes.map((n) =>
              selSet.has(n.id) && !n.locked ? { ...n, x: n.x + dx, y: n.y + dy, pinned: true } : n
            ),
          },
          true,
          false
        );
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (e.shiftKey) handleUngroupSelected();
        else handleGroupSelected();
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        executeLayoutAsync(doc, true).then((layouted) => commitDocument(layouted, true, false));
      } else if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault();
        fitToScreen();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        setZoom((z) => Math.min(3.5, z * 1.15));
      } else if ((e.ctrlKey || e.metaKey) && e.key === '-') {
        e.preventDefault();
        setZoom((z) => Math.max(0.15, z * 0.85));
      } else if (e.key === 'Tab' && selectedNodeIds.length === 1 && (doc.type === 'mindmap' || doc.type === 'orgchart')) {
        e.preventDefault();
        const parent = doc.nodes.find((n) => n.id === selectedNodeIds[0]);
        if (parent) {
          handleCreateNodeAt(parent.x + (doc.rtl ? -210 : 210), parent.y + 40, parent.id);
        }
      } else if (e.key === 'Enter' && selectedNodeIds.length === 1 && (doc.type === 'mindmap' || doc.type === 'orgchart')) {
        e.preventDefault();
        const current = doc.nodes.find((n) => n.id === selectedNodeIds[0]);
        if (current) {
          handleCreateNodeAt(current.x, current.y + 92, current.parentId);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    doc,
    selectedNodeIds,
    clipboardNodes,
    handleUndo,
    handleRedo,
    handleDeleteSelected,
    handleGroupSelected,
    handleUngroupSelected,
    handleSaveSnapshot,
    executeLayoutAsync,
    commitDocument,
    fitToScreen,
    handleCreateNodeAt,
  ]);

  // File Import (.mmd / .md / .drawio / .csv / .json / .svg)
  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const ext = file.name.toLowerCase().split('.').pop() ?? '';

    if (ext === 'json') {
      try {
        const imported = migrateDiagramDocument(JSON.parse(text));
        commitDocument(imported, true, true);
        fitToScreen(imported);
        return;
      } catch {
        // Fallback to text parse
      }
    }

    if (ext === 'drawio' || ext === 'xml') {
      const parsed = await parseDrawioXml(text, doc.themeId);
      setDiagnostics(parsed.diagnostics);
      const layouted = await executeLayoutAsync(parsed.document, false);
      commitDocument(layouted, true, true);
      fitToScreen(layouted);
      return;
    }

    prevParsedCodeRef.current = text;
    setCodeText(text);
    const parsed = parseInputToDiagram(text, doc.themeId);
    setDiagnostics(parsed.diagnostics);
    const layouted = await executeLayoutAsync(parsed.document, parsed.document.nodes.every((n: DiagramNode) => !n.pinned));
    commitDocument(layouted, true, false);
    fitToScreen(layouted);
  };

  // Exporters
  const handleExportSvg = () => {
    const svgText =
      doc.type === 'mermaid-readonly' && readonlyMermaidSvg
        ? readonlyMermaidSvg
        : buildDiagramSvg(doc, { transparentBg: transparentExport, includeMetadata: true });
    downloadBlob(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }), `${doc.id}.svg`);
  };

  const handleExportPng = async () => {
    try {
      const blob = await exportDiagramPng(doc, { scale: pngScale, transparentBg: transparentExport });
      downloadBlob(blob, `${doc.id}-${pngScale}x.png`);
    } catch {
      notify(rtlUi ? 'تعذر تصدير PNG' : 'PNG export failed');
    }
  };

  const handleExportPdf = async () => {
    try {
      const bytes = await exportDiagramPdf(doc, {
        pageSize: pdfPageSize,
        orientation: pdfOrientation,
        mode: pdfMode,
      });
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      downloadBlob(new Blob([copy], { type: 'application/pdf' }), `${doc.id}.pdf`);
    } catch {
      notify(rtlUi ? 'تعذر تصدير PDF' : 'PDF export failed');
    }
  };

  const handleShareUrl = async () => {
    const res = await encodeDiagramToShareUrl(doc);
    setShareUrlResult({ url: res.url, warning: res.exceedsRecommendedLimit });
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(res.url).catch(() => {});
    }
    notify(rtlUi ? 'تم نسخ رابط المشاركة' : 'Share URL copied');
  };

  const selectedNodes = useMemo(
    () => doc.nodes.filter((n) => selectedNodeIds.includes(n.id)),
    [doc.nodes, selectedNodeIds]
  );
  const singleNode = selectedNodes.length === 1 ? selectedNodes[0] : undefined;
  const selectedEdge = useMemo(
    () => (selectedEdgeId ? doc.edges.find((e) => e.id === selectedEdgeId) : undefined),
    [doc.edges, selectedEdgeId]
  );

  const filteredTemplates = useMemo(
    () =>
      templateCategory === 'all'
        ? DIAGRAM_TEMPLATES
        : DIAGRAM_TEMPLATES.filter((t) => t.category === templateCategory),
    [templateCategory]
  );

  const commandActions = useMemo(
    () => [
      { id: 'layout', label: ui.autoLayoutBtn, run: () => executeLayoutAsync(doc, true).then((d) => commitDocument(d, true, false)) },
      { id: 'rtl', label: ui.rtlToggle, run: handleToggleRtlDiagram },
      { id: 'add-node', label: ui.addNodeBtn, run: () => handleCreateNodeAt(260, 220) },
      { id: 'add-lane', label: ui.addLaneBtn, run: handleAddSwimlane },
      { id: 'health', label: ui.healthCheckBtn, run: handleRunHealthCheck },
      { id: 'export', label: ui.exportBtn, run: () => setExportModalOpen(true) },
      { id: 'templates', label: ui.templatesBtn, run: () => setTemplatesOpen(true) },
      { id: 'fit', label: ui.fitScreenBtn, run: () => fitToScreen() },
      { id: 'present', label: ui.presentBtn, run: () => setPresentationMode(true) },
      { id: 'snap', label: ui.saveSnapshotBtn, run: handleSaveSnapshot },
    ].filter((a) => !commandQuery.trim() || a.label.toLowerCase().includes(commandQuery.trim().toLowerCase())),
    [
      ui,
      doc,
      commandQuery,
      executeLayoutAsync,
      commitDocument,
      handleToggleRtlDiagram,
      handleCreateNodeAt,
      handleAddSwimlane,
      handleRunHealthCheck,
      fitToScreen,
      handleSaveSnapshot,
    ]
  );

  return (
    <div
      dir={rtlUi ? 'rtl' : 'ltr'}
      className="flex flex-col rounded-2xl border border-zinc-800 bg-zinc-950 text-zinc-100 shadow-2xl overflow-hidden"
      style={{ minHeight: '78vh' }}
    >
      {/* Top Studio Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-900/90 px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-violet-500/15 border border-violet-500/30 px-2.5 py-1 text-xs font-semibold text-violet-300">
            <Sparkles className="w-3.5 h-3.5" />
            {ui.badge}
          </span>

          {/* Mode Toggle */}
          <div className="inline-flex rounded-lg border border-zinc-700/80 bg-zinc-950 p-0.5">
            {(
              [
                { id: 'split', label: ui.modeSplit, Icon: SplitSquareHorizontal },
                { id: 'visual', label: ui.modeVisual, Icon: Eye },
                { id: 'code', label: ui.modeCode, Icon: Code2 },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  mode === id
                    ? 'bg-violet-600 text-white shadow'
                    : 'text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleToggleRtlDiagram}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              doc.rtl
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" />
            {ui.rtlToggle}
          </button>

          <button
            type="button"
            onClick={() => executeLayoutAsync(doc, true).then((layouted) => commitDocument(layouted, true, false))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-violet-500/60 hover:bg-zinc-800"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-violet-400" />
            {ui.autoLayoutBtn}
          </button>
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title={ui.undoLabel}
            className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-300 hover:bg-zinc-800 disabled:opacity-35"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title={ui.redoLabel}
            className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-300 hover:bg-zinc-800 disabled:opacity-35"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setTemplatesOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Network className="w-3.5 h-3.5 text-sky-400" />
            {ui.templatesBtn}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{ui.importBtn}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".mmd,.txt,.md,.csv,.drawio,.xml,.json,.svg"
            onChange={handleFileImport}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => setProjectsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{ui.projectsBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            title={ui.commandPaletteBtn}
            className="rounded-lg border border-zinc-700 bg-zinc-900 p-1.5 text-zinc-300 hover:bg-zinc-800"
          >
            <Command className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            title={ui.shortcutsBtn}
            className="rounded-lg border border-zinc-700 bg-zinc-900 p-1.5 text-zinc-300 hover:bg-zinc-800"
          >
            <Keyboard className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setPresentationMode(true)}
            title={ui.presentBtn}
            className="rounded-lg border border-zinc-700 bg-zinc-900 p-1.5 text-zinc-300 hover:bg-zinc-800"
          >
            <Play className="w-4 h-4 text-emerald-400" />
          </button>

          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 shadow-lg shadow-violet-600/20"
          >
            <Download className="w-3.5 h-3.5" />
            {ui.exportBtn}
          </button>
        </div>
      </div>

      {/* Sub-toolbar: Diagram-specific Controls + Themes + Quick 3 Examples */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-zinc-900/50 px-3 py-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowShapesDrawer((s) => !s)}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-700/80 bg-zinc-800/70 px-2 py-1 text-zinc-200 hover:bg-zinc-800"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {ui.shapesHeading}
          </button>

          <button
            type="button"
            onClick={() => handleCreateNodeAt(240 + Math.random() * 80, 180 + Math.random() * 80)}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-700/80 bg-zinc-800/70 px-2 py-1 text-zinc-200 hover:bg-zinc-800"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-400" />
            {ui.addNodeBtn}
          </button>

          <button
            type="button"
            onClick={handleAddSwimlane}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-700/80 bg-zinc-800/70 px-2 py-1 text-zinc-200 hover:bg-zinc-800"
          >
            <Layers className="w-3.5 h-3.5 text-sky-400" />
            {ui.addLaneBtn}
          </button>

          {/* Flowchart Direction */}
          {doc.type === 'flowchart' && (
            <select
              value={doc.direction}
              onChange={async (e) => {
                const direction = e.target.value as FlowDirection;
                const layouted = await executeLayoutAsync({ ...doc, direction }, true);
                commitDocument(layouted, true, true);
              }}
              aria-label="Direction"
              className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-200"
            >
              <option value="TD">TD ↓</option>
              <option value="LR">LR →</option>
              <option value="RL">RL ←</option>
              <option value="BT">BT ↑</option>
            </select>
          )}

          {/* Org Chart Style Switcher */}
          {doc.type === 'orgchart' && (
            <div className="inline-flex items-center rounded-md border border-zinc-700 bg-zinc-900 p-0.5">
              {(
                [
                  { id: 'vertical', label: ui.orgStyleVertical },
                  { id: 'horizontal', label: ui.orgStyleHorizontal },
                  { id: 'hanging', label: ui.orgStyleHanging },
                  { id: 'compact', label: ui.orgStyleCompact },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={async () => {
                    const layouted = await executeLayoutAsync({ ...doc, orgLayoutStyle: opt.id as OrgLayoutStyle }, true);
                    commitDocument(layouted, true, false);
                  }}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                    doc.orgLayoutStyle === opt.id ? 'bg-violet-600 text-white' : 'text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {/* Gantt Controls */}
          {doc.type === 'gantt' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={doc.ganttConfig.zoom}
                onChange={(e) =>
                  commitDocument(
                    {
                      ...doc,
                      ganttConfig: { ...doc.ganttConfig, zoom: e.target.value as GanttZoom },
                    },
                    false,
                    false
                  )
                }
                className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs"
              >
                <option value="day">{ui.ganttZoomDay}</option>
                <option value="week">{ui.ganttZoomWeek}</option>
                <option value="month">{ui.ganttZoomMonth}</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  commitDocument(
                    {
                      ...doc,
                      ganttConfig: {
                        ...doc.ganttConfig,
                        calendar: doc.ganttConfig.calendar === 'hijri' ? 'gregorian' : 'hijri',
                      },
                    },
                    false,
                    false
                  )
                }
                className={`rounded-md border px-2 py-1 text-[11px] ${
                  doc.ganttConfig.calendar === 'hijri'
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                    : 'border-zinc-700 bg-zinc-900 text-zinc-300'
                }`}
              >
                {ui.ganttHijriToggle}
              </button>
              <button
                type="button"
                onClick={() =>
                  commitDocument(
                    {
                      ...doc,
                      ganttConfig: {
                        ...doc.ganttConfig,
                        weekend: doc.ganttConfig.weekend === 'fri-sat' ? 'sat-sun' : 'fri-sat',
                      },
                    },
                    false,
                    false
                  )
                }
                className={`rounded-md border px-2 py-1 text-[11px] ${
                  doc.ganttConfig.weekend === 'fri-sat'
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                    : 'border-zinc-700 bg-zinc-900 text-zinc-300'
                }`}
              >
                {ui.ganttWeekendFriSat}
              </button>
            </div>
          )}

          {/* Theme Dropdown */}
          <div className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5">
            <Palette className="w-3.5 h-3.5 text-amber-400" />
            <select
              value={doc.themeId}
              onChange={(e) => handleThemeChange(e.target.value)}
              aria-label="Theme"
              className="bg-transparent py-0.5 text-xs text-zinc-200 focus:outline-none"
            >
              {DIAGRAM_THEMES.map((t) => (
                <option key={t.id} value={t.id} className="bg-zinc-900 text-zinc-100">
                  {rtlUi ? t.nameAr : t.nameEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick 3 Example Chips + Viewport Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="hidden xl:inline text-[11px] text-zinc-400">{ui.examplesHeading}:</span>
          {FEATURED_EXAMPLE_IDS.map((exId) => {
            const tpl = DIAGRAM_TEMPLATES.find((t) => t.id === exId);
            if (!tpl) return null;
            return (
              <button
                key={exId}
                type="button"
                onClick={() => handleApplyTemplate(tpl)}
                className="rounded-md border border-zinc-700/80 bg-zinc-900/90 px-2 py-0.5 text-[11px] text-zinc-300 hover:border-violet-500/60 hover:text-white"
              >
                {rtlUi ? tpl.titleAr : tpl.titleEn}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setShowGrid((g) => !g)}
            title="Grid"
            className={`rounded-md border p-1 ${showGrid ? 'border-violet-500/50 bg-violet-500/15 text-violet-300' : 'border-zinc-700 text-zinc-400'}`}
          >
            <Grid className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => fitToScreen()}
            title={ui.fitScreenBtn}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-200 hover:bg-zinc-800"
          >
            {Math.round(zoom * 100)}%
          </button>

          <button
            type="button"
            onClick={handleRunHealthCheck}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-200 hover:border-emerald-500/60"
          >
            <Stethoscope className="w-3.5 h-3.5 text-emerald-400" />
            {ui.healthCheckBtn}
          </button>

          <button
            type="button"
            onClick={() => setShowInspectorMobile((v) => !v)}
            className="lg:hidden rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-200"
          >
            {ui.inspectorTitle}
          </button>
        </div>
      </div>

      {/* Fidelity Warning Banner */}
      {fidelityWarnings.length > 0 && mode !== 'visual' && (
        <div className="flex items-center justify-between border-b border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] text-amber-200">
          <span>
            <strong>{ui.fidelityWarningTitle}:</strong> {fidelityWarnings[0]}
          </span>
          <button type="button" onClick={() => setFidelityWarnings([])} className="hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="relative flex flex-1 min-h-[560px] overflow-hidden">
        {/* Shapes Sidebar (Desktop) */}
        {showShapesDrawer && mode !== 'code' && (
          <aside className="hidden md:flex w-48 shrink-0 flex-col border-e border-zinc-800 bg-zinc-900/60 overflow-y-auto p-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
              {ui.shapesHeading}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {SHAPE_PALETTE.map((item) => (
                <button
                  key={item.shape}
                  type="button"
                  onClick={() =>
                    handleCreateNodeAt(
                      200 + Math.random() * 140,
                      160 + Math.random() * 140,
                      undefined,
                      item.shape
                    )
                  }
                  className="rounded-lg border border-zinc-800 bg-zinc-900/90 px-2 py-1.5 text-start text-[11px] text-zinc-200 hover:border-violet-500/60 hover:bg-violet-500/15 transition-colors truncate"
                >
                  {rtlUi ? item.labelAr : item.labelEn}
                </button>
              ))}
            </div>
          </aside>
        )}

        {/* Code Editor Pane */}
        {(mode === 'split' || mode === 'code') && (
          <div className={`${mode === 'split' ? 'w-full md:w-[38%] lg:w-[34%]' : 'w-full'} h-full min-h-[540px] flex flex-col`}>
            <CodeEditorPane
              code={codeText}
              onChange={handleCodeChange}
              diagnostics={diagnostics}
              diagramType={doc.type}
              rtlUi={rtlUi}
              readOnlyHint={
                doc.type === 'mermaid-readonly'
                  ? `${ui.viewOnlyBadge} — ${doc.readonlyMermaidKind ?? 'Mermaid'}`
                  : undefined
              }
            />
          </div>
        )}

        {/* Interactive Visual Canvas */}
        {(mode === 'split' || mode === 'visual') && (
          <div className="relative flex-1 min-h-[540px] flex flex-col">
            <DiagramCanvas
              document={doc}
              selectedNodeIds={selectedNodeIds}
              selectedEdgeId={selectedEdgeId}
              onSelectNodes={setSelectedNodeIds}
              onSelectEdge={setSelectedEdgeId}
              onUpdateNodes={handleUpdateNodes}
              onUpdateEdge={handleUpdateEdge}
              onConnectNodes={handleConnectNodes}
              onCreateNodeAt={(x, y, fromId) => handleCreateNodeAt(x, y, fromId)}
              onToggleCollapse={async (nodeId) => {
                const toggled = {
                  ...doc,
                  nodes: doc.nodes.map((n) => (n.id === nodeId ? { ...n, collapsed: !n.collapsed } : n)),
                };
                const layouted = await executeLayoutAsync(toggled, false);
                commitDocument(layouted, false, false);
              }}
              onEditNodeLabel={(nodeId, newLabel) => {
                handleUpdateNodes(
                  (nodes) => nodes.map((n) => (n.id === nodeId ? { ...n, label: newLabel } : n)),
                  true
                );
              }}
              onAssignNodeToLane={(nodeId, laneId) => {
                handleUpdateNodes(
                  (nodes) => nodes.map((n) => (n.id === nodeId ? { ...n, laneId } : n)),
                  true
                );
              }}
              showGrid={showGrid}
              snapToGrid={snapToGrid}
              showMinimap={showMinimap}
              panMode={panMode}
              zoom={zoom}
              pan={pan}
              onChangeViewport={(z, p) => {
                setZoom(z);
                setPan(p);
              }}
              rtlUi={rtlUi}
              viewOnlyBadge={ui.viewOnlyBadge}
              highlightedNodeIds={highlightedNodeIds}
              onExportReadonlySvg={setReadonlyMermaidSvg}
            />
          </div>
        )}

        {/* Inspector Drawer (Desktop always available, mobile bottom sheet on toggle) */}
        {mode !== 'code' && (
          <aside
            className={`${
              showInspectorMobile ? 'fixed inset-x-0 bottom-0 z-40 max-h-[60vh]' : 'hidden lg:flex'
            } lg:static lg:w-64 shrink-0 flex-col border-s border-zinc-800 bg-zinc-900/95 overflow-y-auto p-3`}
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2 mb-3">
              <div className="flex gap-1">
                {(
                  [
                    { id: 'style', label: ui.inspectorTitle.split(' ')[0] },
                    { id: 'layers', label: ui.layersHeading.split(' ')[0] },
                    { id: 'health', label: `${healthIssues.length}` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setInspectorTab(tab.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                      inspectorTab === tab.id ? 'bg-violet-600 text-white' : 'bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    {tab.id === 'health' ? `✓ ${tab.label}` : tab.label}
                  </button>
                ))}
              </div>
              {showInspectorMobile && (
                <button type="button" onClick={() => setShowInspectorMobile(false)}>
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {inspectorTab === 'style' && (
              <div className="space-y-3 text-xs">
                {singleNode ? (
                  <>
                    <div>
                      <label className="block text-zinc-400 mb-1">{ui.labelField}</label>
                      <textarea
                        rows={2}
                        dir="auto"
                        value={singleNode.label}
                        onChange={(e) =>
                          handleUpdateNodes(
                            (nodes) =>
                              nodes.map((n) => (n.id === singleNode.id ? { ...n, label: e.target.value } : n)),
                            true
                          )
                        }
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 p-2 text-xs text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-zinc-400 mb-1">{ui.shapeField}</label>
                      <select
                        value={singleNode.shape}
                        onChange={(e) =>
                          handleUpdateNodes(
                            (nodes) =>
                              nodes.map((n) =>
                                n.id === singleNode.id ? { ...n, shape: e.target.value as NodeShape } : n
                              ),
                            true
                          )
                        }
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-white"
                      >
                        {SHAPE_PALETTE.map((sp) => (
                          <option key={sp.shape} value={sp.shape}>
                            {rtlUi ? sp.labelAr : sp.labelEn}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-zinc-400 mb-1">{ui.fillField}</label>
                        <input
                          type="color"
                          value={singleNode.style.fill}
                          onChange={(e) =>
                            handleUpdateNodes(
                              (nodes) =>
                                nodes.map((n) =>
                                  n.id === singleNode.id
                                    ? { ...n, style: { ...n.style, fill: e.target.value } }
                                    : n
                                ),
                              true
                            )
                          }
                          className="h-8 w-full rounded border border-zinc-700 bg-zinc-950 cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="block text-zinc-400 mb-1">{ui.strokeField}</label>
                        <input
                          type="color"
                          value={singleNode.style.stroke}
                          onChange={(e) =>
                            handleUpdateNodes(
                              (nodes) =>
                                nodes.map((n) =>
                                  n.id === singleNode.id
                                    ? { ...n, style: { ...n.style, stroke: e.target.value } }
                                    : n
                                ),
                              true
                            )
                          }
                          className="h-8 w-full rounded border border-zinc-700 bg-zinc-950 cursor-pointer"
                        />
                      </div>
                    </div>

                    {doc.type === 'orgchart' && (
                      <>
                        <div>
                          <label className="block text-zinc-400 mb-1">{ui.roleTitleField}</label>
                          <input
                            type="text"
                            dir="auto"
                            value={singleNode.roleTitle ?? ''}
                            onChange={(e) =>
                              handleUpdateNodes(
                                (nodes) =>
                                  nodes.map((n) =>
                                    n.id === singleNode.id ? { ...n, roleTitle: e.target.value } : n
                                  ),
                                true
                              )
                            }
                            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-zinc-400 mb-1">{ui.departmentField}</label>
                          <input
                            type="text"
                            dir="auto"
                            value={singleNode.department ?? ''}
                            onChange={(e) =>
                              handleUpdateNodes(
                                (nodes) =>
                                  nodes.map((n) =>
                                    n.id === singleNode.id ? { ...n, department: e.target.value } : n
                                  ),
                                true
                              )
                            }
                            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs"
                          />
                        </div>
                      </>
                    )}

                    <div>
                      <label className="block text-zinc-400 mb-1">{ui.notesField}</label>
                      <textarea
                        rows={2}
                        dir="auto"
                        value={singleNode.notes ?? ''}
                        onChange={(e) =>
                          handleUpdateNodes(
                            (nodes) =>
                              nodes.map((n) => (n.id === singleNode.id ? { ...n, notes: e.target.value } : n)),
                            false
                          )
                        }
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 p-1.5 text-xs"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={singleNode.pinned}
                          onChange={(e) =>
                            handleUpdateNodes(
                              (nodes) =>
                                nodes.map((n) =>
                                  n.id === singleNode.id ? { ...n, pinned: e.target.checked } : n
                                ),
                              false
                            )
                          }
                        />
                        <span>{ui.pinnedField}</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={singleNode.locked}
                          onChange={(e) =>
                            handleUpdateNodes(
                              (nodes) =>
                                nodes.map((n) =>
                                  n.id === singleNode.id ? { ...n, locked: e.target.checked } : n
                                ),
                              false
                            )
                          }
                        />
                        <span>{ui.lockedField}</span>
                      </label>
                    </div>

                    {/* Format Painter */}
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (!copiedStyle) {
                            setCopiedStyle({ ...singleNode.style });
                            notify(ui.formatPainterBtn);
                          } else {
                            handleUpdateNodes(
                              (nodes) =>
                                nodes.map((n) =>
                                  selectedNodeIds.includes(n.id) ? { ...n, style: { ...copiedStyle } } : n
                                ),
                              true
                            );
                            setCopiedStyle(null);
                          }
                        }}
                        className={`flex-1 inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-xs ${
                          copiedStyle
                            ? 'border-amber-500/60 bg-amber-500/20 text-amber-200'
                            : 'border-zinc-700 bg-zinc-800 text-zinc-200'
                        }`}
                      >
                        <Paintbrush className="w-3.5 h-3.5" />
                        {copiedStyle ? 'Apply' : ui.formatPainterBtn}
                      </button>

                      <button
                        type="button"
                        onClick={handleDeleteSelected}
                        className="inline-flex items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1.5 text-rose-300 hover:bg-rose-500/25"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                ) : selectedEdge ? (
                  <>
                    <div>
                      <label className="block text-zinc-400 mb-1">{ui.labelField}</label>
                      <input
                        type="text"
                        dir="auto"
                        value={selectedEdge.label ?? ''}
                        onChange={(e) => handleUpdateEdge(selectedEdge.id, { label: e.target.value }, true)}
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-zinc-400 mb-1">Routing</label>
                      <select
                        value={selectedEdge.routing}
                        onChange={(e) =>
                          handleUpdateEdge(selectedEdge.id, { routing: e.target.value as EdgeRoutingMode }, true)
                        }
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs"
                      >
                        <option value="orthogonal">Orthogonal</option>
                        <option value="step">Step</option>
                        <option value="bezier">Bezier</option>
                        <option value="straight">Straight</option>
                      </select>
                    </div>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedEdge.style.dashed}
                        onChange={(e) =>
                          handleUpdateEdge(
                            selectedEdge.id,
                            { style: { ...selectedEdge.style, dashed: e.target.checked } },
                            true
                          )
                        }
                      />
                      <span>Dashed</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleDeleteSelected}
                      className="w-full inline-flex items-center justify-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-rose-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {ui.deleteNodeBtn}
                    </button>
                  </>
                ) : selectedNodes.length > 1 ? (
                  <div className="space-y-2">
                    <div className="text-zinc-300 font-semibold">{selectedNodes.length} selected</div>
                    <button
                      type="button"
                      onClick={handleGroupSelected}
                      className="w-full rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      {ui.groupBtn}
                    </button>
                    <button
                      type="button"
                      onClick={handleUngroupSelected}
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs text-zinc-200"
                    >
                      {ui.ungroupBtn}
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteSelected}
                      className="w-full rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs text-rose-300"
                    >
                      {ui.deleteNodeBtn}
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 text-zinc-400 leading-relaxed">
                    {ui.noNodeSelected}
                  </div>
                )}
              </div>
            )}

            {inspectorTab === 'layers' && (
              <div className="space-y-2 text-xs">
                {doc.layers.map((layer) => (
                  <div key={layer.id} className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2">
                    <span>{layer.name}</span>
                    <input
                      type="checkbox"
                      checked={layer.visible}
                      onChange={(e) =>
                        commitDocument(
                          {
                            ...doc,
                            layers: doc.layers.map((l) =>
                              l.id === layer.id ? { ...l, visible: e.target.checked } : l
                            ),
                          },
                          false,
                          false
                        )
                      }
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setShowMinimap((m) => !m)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs"
                >
                  {showMinimap ? 'Hide Minimap' : 'Show Minimap'}
                </button>
                <button
                  type="button"
                  onClick={() => setSnapToGrid((s) => !s)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs"
                >
                  {snapToGrid ? 'Snap Grid: ON' : 'Snap Grid: OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => setPanMode((p) => !p)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs"
                >
                  {panMode ? 'Pan Tool: ON' : 'Select Tool: ON'}
                </button>
              </div>
            )}

            {inspectorTab === 'health' && (
              <div className="space-y-2 text-xs">
                {healthIssues.length === 0 ? (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{ui.healthClean}</span>
                  </div>
                ) : (
                  healthIssues.map((issue) => (
                    <button
                      key={issue.id}
                      type="button"
                      onClick={() => {
                        setHighlightedNodeIds(issue.nodeIds);
                        if (issue.nodeIds.length > 0) setSelectedNodeIds(issue.nodeIds);
                      }}
                      className="w-full text-start rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-amber-100 hover:bg-amber-500/20"
                    >
                      <div className="font-semibold">{issue.kind}</div>
                      <div className="text-[11px] opacity-80">{issue.detail}</div>
                    </button>
                  ))
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Toast Feedback */}
      {toastMsg && (
        <div className="fixed bottom-5 inset-inline-start-5 z-50 rounded-xl border border-emerald-500/40 bg-zinc-900/95 px-4 py-2 text-xs font-semibold text-emerald-300 shadow-2xl">
          {toastMsg}
        </div>
      )}

      {/* Templates Gallery Modal (32+) */}
      {templatesOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-4xl flex-col rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3">
              <h3 className="text-base font-bold text-white">{ui.templatesBtn}</h3>
              <button type="button" onClick={() => setTemplatesOpen(false)} className="text-zinc-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 border-b border-zinc-800 px-5 py-2.5">
              {(['all', 'arabic-first', 'flowchart', 'orgchart', 'mindmap', 'gantt', 'erd', 'architecture'] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setTemplateCategory(cat)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      templateCategory === cat ? 'bg-violet-600 text-white' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                    }`}
                  >
                    {cat}
                  </button>
                )
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 overflow-y-auto p-5">
              {filteredTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleApplyTemplate(tpl)}
                  className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-950/90 p-3.5 text-start hover:border-violet-500/70 hover:bg-zinc-800/70 transition-all"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="rounded bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-violet-300">
                        {tpl.diagramType}
                      </span>
                      {tpl.rtl && (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          RTL
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-white mb-1">{rtlUi ? tpl.titleAr : tpl.titleEn}</div>
                    <pre dir="ltr" className="text-[10px] text-zinc-400 font-mono line-clamp-3 overflow-hidden">
                      {tpl.code}
                    </pre>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Multi-Format Export & Share Modal */}
      {exportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3">
              <h3 className="text-base font-bold text-white">{ui.exportBtn}</h3>
              <button type="button" onClick={() => setExportModalOpen(false)}>
                <X className="w-5 h-5 text-zinc-400 hover:text-white" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              {/* Visual Settings */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                <label className="flex flex-col gap-1">
                  <span className="text-zinc-400">PNG Scale</span>
                  <select
                    value={pngScale}
                    onChange={(e) => setPngScale(Number(e.target.value) as 1 | 2 | 3 | 4)}
                    className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1"
                  >
                    <option value={1}>1x</option>
                    <option value={2}>2x HD</option>
                    <option value={3}>3x Print</option>
                    <option value={4}>4x Ultra</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-zinc-400">PDF Size</span>
                  <select
                    value={pdfPageSize}
                    onChange={(e) => setPdfPageSize(e.target.value as PdfPagePreset)}
                    className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1"
                  >
                    <option value="A4">A4</option>
                    <option value="A3">A3</option>
                    <option value="Letter">Letter</option>
                    <option value="Tabloid">Tabloid</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-zinc-400">PDF Layout</span>
                  <select
                    value={pdfMode}
                    onChange={(e) => setPdfMode(e.target.value as 'fit' | 'tile')}
                    className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1"
                  >
                    <option value="fit">Fit 1 Page</option>
                    <option value="tile">Tile Multi-Page</option>
                  </select>
                </label>
                <label className="flex items-center gap-2 pt-4">
                  <input
                    type="checkbox"
                    checked={transparentExport}
                    onChange={(e) => setTransparentExport(e.target.checked)}
                  />
                  <span>Transparent</span>
                </label>
              </div>

              {/* Primary Export Buttons */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button type="button" onClick={handleExportSvg} className="rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2.5 font-semibold hover:border-violet-500">
                  SVG (Editable)
                </button>
                <button type="button" onClick={handleExportPng} className="rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2.5 font-semibold hover:border-violet-500">
                  PNG ({pngScale}x)
                </button>
                <button type="button" onClick={handleExportPdf} className="rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2.5 font-semibold hover:border-violet-500">
                  PDF ({pdfPageSize})
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      new Blob([serializeDiagramToMermaid(doc).code], { type: 'text/plain;charset=utf-8' }),
                      `${doc.id}.mmd`
                    )
                  }
                  className="rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2.5 font-semibold hover:border-violet-500"
                >
                  Mermaid (.mmd)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      new Blob([serializeDiagramToDrawio(doc)], { type: 'application/xml;charset=utf-8' }),
                      `${doc.id}.drawio`
                    )
                  }
                  className="rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2.5 font-semibold hover:border-violet-500"
                >
                  draw.io (.drawio)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      new Blob([buildStandaloneHtmlViewer(doc, rtlUi)], { type: 'text/html;charset=utf-8' }),
                      `${doc.id}-viewer.html`
                    )
                  }
                  className="rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2.5 font-semibold hover:border-violet-500"
                >
                  Interactive HTML5
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      new Blob([serializeDiagramToCsv(doc)], { type: 'text/csv;charset=utf-8' }),
                      `${doc.id}.csv`
                    )
                  }
                  className="rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2.5 font-semibold hover:border-violet-500"
                >
                  CSV Table
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      new Blob([serializeDiagramToOutline(doc)], { type: 'text/markdown;charset=utf-8' }),
                      `${doc.id}.md`
                    )
                  }
                  className="rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2.5 font-semibold hover:border-violet-500"
                >
                  Markdown Outline
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json;charset=utf-8' }),
                      `${doc.id}.json`
                    )
                  }
                  className="rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2.5 font-semibold hover:border-violet-500"
                >
                  Project (.json)
                </button>
              </div>

              {/* Clipboard & Share URL */}
              <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={handleShareUrl}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 font-semibold text-white hover:bg-violet-500"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  {ui.shareUrlBtn}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const svg = buildDiagramSvg(doc, { transparentBg: transparentExport });
                    await navigator.clipboard?.writeText(svg).catch(() => {});
                    notify(ui.copySvgBtn);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 font-medium"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {ui.copySvgBtn}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard?.writeText(serializeDiagramToMermaid(doc).code).catch(() => {});
                    notify(ui.copyMermaidBtn);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 font-medium"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  {ui.copyMermaidBtn}
                </button>
              </div>

              {shareUrlResult && (
                <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-[11px]">
                  <div className="truncate text-zinc-300">{shareUrlResult.url}</div>
                  {shareUrlResult.warning && (
                    <div className="text-amber-300 mt-1">URL exceeds 8KB — consider exporting .json for very large diagrams.</div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Projects & Snapshots Modal */}
      {projectsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-2xl border border-zinc-700 bg-zinc-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">{ui.projectsBtn}</h3>
              <button type="button" onClick={() => setProjectsOpen(false)}>
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSaveSnapshot}
                className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                {ui.saveSnapshotBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  const blank = createEmptyDiagram(rtlUi ? 'مخطط جديد' : 'Blank Diagram', 'flowchart', doc.themeId, rtlUi);
                  commitDocument(blank, true, true);
                  setProjectsOpen(false);
                }}
                className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs"
              >
                New Blank Diagram
              </button>
            </div>

            {snapshots.length > 0 && (
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                <div className="text-xs font-semibold text-zinc-400">Snapshots</div>
                {snapshots.map((snap) => (
                  <div key={snap.snapshotId} className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs">
                    <span>{snap.label}</span>
                    <button
                      type="button"
                      onClick={() => {
                        commitDocument(snap.document, true, true);
                        setProjectsOpen(false);
                      }}
                      className="text-violet-400 hover:underline"
                    >
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1.5 max-h-52 overflow-y-auto">
              <div className="text-xs font-semibold text-zinc-400">Saved Local Projects</div>
              {savedProjects.map((proj) => (
                <div key={proj.id} className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs">
                  <div>
                    <div className="font-semibold text-white">{proj.title}</div>
                    <div className="text-[10px] text-zinc-400">{proj.nodeCount} nodes</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        commitDocument(proj.document, true, true);
                        setProjectsOpen(false);
                        fitToScreen(proj.document);
                      }}
                      className="text-violet-400 hover:underline"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteProjectFromDb(proj.id);
                        setSavedProjects((list) => list.filter((item) => item.id !== proj.id));
                      }}
                      className="text-rose-400 hover:text-rose-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Command Palette (Ctrl+K) */}
      {commandOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-20 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl overflow-hidden">
            <div className="flex items-center gap-2 border-b border-zinc-800 px-3 py-2.5">
              <Search className="w-4 h-4 text-zinc-400" />
              <input
                autoFocus
                value={commandQuery}
                onChange={(e) => setCommandQuery(e.target.value)}
                placeholder={ui.searchCommandsPlaceholder}
                className="flex-1 bg-transparent text-sm text-white focus:outline-none"
              />
              <button type="button" onClick={() => setCommandOpen(false)}>
                <X className="w-4 h-4 text-zinc-400" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-2 space-y-1">
              {commandActions.map((cmd) => (
                <button
                  key={cmd.id}
                  type="button"
                  onClick={() => {
                    cmd.run();
                    setCommandOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-start text-xs text-zinc-200 hover:bg-violet-600/25"
                >
                  <span>{cmd.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Cheat Sheet (?) */}
      {shortcutsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-700 bg-zinc-900 p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-violet-400" />
                {ui.shortcutsBtn}
              </h3>
              <button type="button" onClick={() => setShortcutsOpen(false)}>
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                ['Ctrl+Z / Shift+Z', 'Undo / Redo'],
                ['Ctrl+C / V / X / D', 'Copy / Paste / Cut / Duplicate'],
                ['Delete', 'Remove Selected'],
                ['Arrows / Shift+Arrows', 'Nudge 2px / 10px'],
                ['Ctrl+G / Shift+G', 'Group / Ungroup'],
                ['Tab / Enter (Mindmap/Org)', 'Add Child / Sibling'],
                ['Ctrl+Shift+L', 'Auto-Layout'],
                ['Ctrl+0 / + / -', 'Fit / Zoom In / Out'],
                ['Ctrl+S / Ctrl+E', 'Save Snapshot / Export'],
                ['Ctrl+K / F5 / ?', 'Command Palette / Present / Help'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2">
                  <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-violet-300">{k}</kbd>
                  <span className="text-zinc-300 text-end">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Presentation Mode Overlay (F5) */}
      {presentationMode && (
        <div className="fixed inset-0 z-50 flex flex-col bg-zinc-950">
          <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2 bg-zinc-900">
            <span className="text-sm font-bold text-white">{doc.title}</span>
            <button
              type="button"
              onClick={() => setPresentationMode(false)}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1 text-xs text-white"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              {ui.closeLabel} (Esc)
            </button>
          </div>
          <div className="flex-1 min-h-0">
            <DiagramCanvas
              document={doc}
              selectedNodeIds={[]}
              selectedEdgeId={null}
              onSelectNodes={() => {}}
              onSelectEdge={() => {}}
              onUpdateNodes={() => {}}
              onUpdateEdge={() => {}}
              onConnectNodes={() => {}}
              onCreateNodeAt={() => {}}
              onToggleCollapse={async (nodeId) => {
                const toggled = {
                  ...doc,
                  nodes: doc.nodes.map((n) => (n.id === nodeId ? { ...n, collapsed: !n.collapsed } : n)),
                };
                setDoc(await executeLayoutAsync(toggled, false));
              }}
              onEditNodeLabel={() => {}}
              onAssignNodeToLane={() => {}}
              showGrid={false}
              snapToGrid={false}
              showMinimap={false}
              panMode={true}
              zoom={zoom}
              pan={pan}
              onChangeViewport={(z, p) => {
                setZoom(z);
                setPan(p);
              }}
              rtlUi={rtlUi}
              viewOnlyBadge={ui.viewOnlyBadge}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default DiagramStudioWorkbench;
