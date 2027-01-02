import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type NodeShape,
  type Point2D,
  getThemePreset,
} from './types.ts';
import {
  buildSvgEdgePath,
  computeEdgePoints,
  findOrthogonalCrossings,
  formatCalendarDate,
  isWeekendDay,
} from './layoutEngine.ts';
import {
  detectTextDirection,
  isUrduScript,
  resolveLabelFontFamily,
  wrapTextByWordBoundaries,
} from './arabicRtlText.ts';

interface DiagramCanvasProps {
  document: DiagramDocument;
  selectedNodeIds: string[];
  selectedEdgeId: string | null;
  onSelectNodes: (ids: string[]) => void;
  onSelectEdge: (id: string | null) => void;
  onUpdateNodes: (updater: (nodes: DiagramNode[]) => DiagramNode[], recordUndo?: boolean) => void;
  onUpdateEdge: (edgeId: string, patch: Partial<DiagramEdge>, recordUndo?: boolean) => void;
  onConnectNodes: (sourceId: string, targetId: string) => void;
  onCreateNodeAt: (x: number, y: number, connectFromNodeId?: string) => void;
  onToggleCollapse: (nodeId: string) => void;
  onEditNodeLabel: (nodeId: string, label: string) => void;
  onAssignNodeToLane: (nodeId: string, laneId: string | undefined) => void;
  showGrid: boolean;
  snapToGrid: boolean;
  showMinimap: boolean;
  panMode: boolean;
  zoom: number;
  pan: Point2D;
  onChangeViewport: (zoom: number, pan: Point2D) => void;
  rtlUi: boolean;
  viewOnlyBadge: string;
  highlightedNodeIds?: string[];
  onExportReadonlySvg?: (svgText: string) => void;
}

type InteractionState =
  | { kind: 'idle' }
  | { kind: 'pan'; startX: number; startY: number; origPan: Point2D }
  | { kind: 'marquee'; startWorld: Point2D; curWorld: Point2D }
  | {
      kind: 'drag-nodes';
      startWorld: Point2D;
      origPositions: Map<string, Point2D>;
      hasMoved: boolean;
    }
  | {
      kind: 'resize-node';
      nodeId: string;
      handle: string;
      startWorld: Point2D;
      origBox: { x: number; y: number; width: number; height: number };
    }
  | {
      kind: 'rotate-node';
      nodeId: string;
      center: Point2D;
    }
  | {
      kind: 'connect-port';
      sourceId: string;
      startWorld: Point2D;
      curWorld: Point2D;
    }
  | {
      kind: 'drag-waypoint';
      edgeId: string;
      waypointIndex: number;
    };

function renderNodeGeometryElement(node: DiagramNode): React.ReactNode {
  const { x, y, width: w, height: h, shape, style } = node;
  const common = {
    fill: style.fill,
    stroke: style.stroke,
    strokeWidth: style.strokeWidth,
    strokeDasharray: style.dashed ? '6 4' : undefined,
    fillOpacity: style.opacity,
    filter: style.shadow ? 'url(#ds-canvas-shadow)' : undefined,
  };

  switch (shape as NodeShape) {
    case 'terminator':
    case 'pill':
      return <rect x={x} y={y} width={w} height={h} rx={Math.round(h / 2)} ry={Math.round(h / 2)} {...common} />;
    case 'card':
    case 'entity':
    case 'icon-box':
      return <rect x={x} y={y} width={w} height={h} rx={12} ry={12} {...common} />;
    case 'task-bar':
      return <rect x={x} y={y} width={w} height={h} rx={8} ry={8} {...common} />;
    case 'decision':
    case 'diamond-alt': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      return <polygon points={`${cx},${y} ${x + w},${cy} ${cx},${y + h} ${x},${cy}`} {...common} />;
    }
    case 'milestone': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const r = Math.min(w, h) / 2;
      return <polygon points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`} {...common} />;
    }
    case 'circle':
    case 'connector':
      return <ellipse cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} {...common} />;
    case 'database':
    case 'cylinder': {
      const ry = Math.min(14, h * 0.22);
      const bodyPath = `M ${x} ${y + ry} L ${x} ${y + h - ry} A ${w / 2} ${ry} 0 0 0 ${x + w} ${y + h - ry} L ${x + w} ${y + ry} Z`;
      return (
        <g>
          <path d={bodyPath} {...common} />
          <ellipse cx={x + w / 2} cy={y + ry} rx={w / 2} ry={ry} {...common} />
        </g>
      );
    }
    case 'data': {
      const offset = Math.min(20, w * 0.16);
      return (
        <polygon
          points={`${x + offset},${y} ${x + w},${y} ${x + w - offset},${y + h} ${x},${y + h}`}
          {...common}
        />
      );
    }
    case 'parallelogram-alt': {
      const offset = Math.min(20, w * 0.16);
      return (
        <polygon
          points={`${x},${y} ${x + w - offset},${y} ${x + w},${y + h} ${x + offset},${y + h}`}
          {...common}
        />
      );
    }
    case 'trapezoid': {
      const offset = Math.min(18, w * 0.14);
      return (
        <polygon
          points={`${x + offset},${y} ${x + w - offset},${y} ${x + w},${y + h} ${x},${y + h}`}
          {...common}
        />
      );
    }
    case 'hexagon': {
      const dx = Math.min(20, w * 0.16);
      const cy = y + h / 2;
      return (
        <polygon
          points={`${x + dx},${y} ${x + w - dx},${y} ${x + w},${cy} ${x + w - dx},${y + h} ${x + dx},${y + h} ${x},${cy}`}
          {...common}
        />
      );
    }
    case 'subprocess': {
      const inset = 10;
      return (
        <g>
          <rect x={x} y={y} width={w} height={h} rx={4} {...common} />
          <line x1={x + inset} y1={y} x2={x + inset} y2={y + h} stroke={style.stroke} strokeWidth={style.strokeWidth} />
          <line x1={x + w - inset} y1={y} x2={x + w - inset} y2={y + h} stroke={style.stroke} strokeWidth={style.strokeWidth} />
        </g>
      );
    }
    case 'document': {
      const wave = Math.min(12, h * 0.2);
      const d = `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h - wave} Q ${x + w * 0.75} ${y + h - wave * 2} ${x + w / 2} ${y + h - wave} T ${x} ${y + h - wave} Z`;
      return <path d={d} {...common} />;
    }
    case 'manual-input': {
      const tilt = Math.min(14, h * 0.25);
      return (
        <polygon
          points={`${x},${y + tilt} ${x + w},${y} ${x + w},${y + h} ${x},${y + h}`}
          {...common}
        />
      );
    }
    case 'delay': {
      const r = h / 2;
      const d = `M ${x} ${y} L ${x + w - r} ${y} A ${r} ${r} 0 0 1 ${x + w - r} ${y + h} L ${x} ${y + h} Z`;
      return <path d={d} {...common} />;
    }
    case 'note': {
      const fold = 14;
      const d = `M ${x} ${y} L ${x + w - fold} ${y} L ${x + w} ${y + fold} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
      return (
        <g>
          <path d={d} {...common} />
          <path
            d={`M ${x + w - fold} ${y} L ${x + w - fold} ${y + fold} L ${x + w} ${y + fold}`}
            fill="none"
            stroke={style.stroke}
            strokeWidth={style.strokeWidth}
          />
        </g>
      );
    }
    case 'callout': {
      const tip = 14;
      const d = `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h - tip} L ${x + w * 0.35 + tip} ${y + h - tip} L ${x + w * 0.25} ${y + h} L ${x + w * 0.25} ${y + h - tip} L ${x} ${y + h - tip} Z`;
      return <path d={d} {...common} />;
    }
    case 'cloud': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const rx = w * 0.48;
      const ry = h * 0.42;
      const d = `M ${cx - rx * 0.6} ${cy + ry * 0.7}
        C ${cx - rx * 1.05} ${cy + ry * 0.7}, ${cx - rx * 1.05} ${cy - ry * 0.2}, ${cx - rx * 0.6} ${cy - ry * 0.35}
        C ${cx - rx * 0.5} ${cy - ry * 1.05}, ${cx + rx * 0.45} ${cy - ry * 1.05}, ${cx + rx * 0.55} ${cy - ry * 0.35}
        C ${cx + rx * 1.05} ${cy - ry * 0.2}, ${cx + rx * 1.05} ${cy + ry * 0.7}, ${cx + rx * 0.55} ${cy + ry * 0.7} Z`;
      return <path d={d} {...common} />;
    }
    case 'star': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const outer = Math.min(w, h) * 0.48;
      const inner = outer * 0.45;
      const pts: string[] = [];
      for (let i = 0; i < 10; i++) {
        const angle = (Math.PI / 5) * i - Math.PI / 2;
        const rad = i % 2 === 0 ? outer : inner;
        pts.push(`${(cx + Math.cos(angle) * rad).toFixed(1)},${(cy + Math.sin(angle) * rad).toFixed(1)}`);
      }
      return <polygon points={pts.join(' ')} {...common} />;
    }
    case 'actor': {
      const cx = x + w / 2;
      const headR = Math.min(12, h * 0.16);
      const headY = y + headR + 6;
      return (
        <g>
          <rect x={x} y={y} width={w} height={h} rx={10} fill="transparent" stroke={style.stroke} strokeDasharray="4 4" strokeOpacity={0.35} />
          <circle cx={cx} cy={headY} r={headR} {...common} />
          <line x1={cx} y1={headY + headR} x2={cx} y2={y + h * 0.65} stroke={style.stroke} strokeWidth={style.strokeWidth} />
          <line x1={cx - 18} y1={headY + headR + 10} x2={cx + 18} y2={headY + headR + 10} stroke={style.stroke} strokeWidth={style.strokeWidth} />
          <line x1={cx} y1={y + h * 0.65} x2={cx - 14} y2={y + h - 8} stroke={style.stroke} strokeWidth={style.strokeWidth} />
          <line x1={cx} y1={y + h * 0.65} x2={cx + 14} y2={y + h - 8} stroke={style.stroke} strokeWidth={style.strokeWidth} />
        </g>
      );
    }
    default:
      return <rect x={x} y={y} width={w} height={h} rx={6} ry={6} {...common} />;
  }
}

export const DiagramCanvas: React.FC<DiagramCanvasProps> = ({
  document: doc,
  selectedNodeIds,
  selectedEdgeId,
  onSelectNodes,
  onSelectEdge,
  onUpdateNodes,
  onUpdateEdge,
  onConnectNodes,
  onCreateNodeAt,
  onToggleCollapse,
  onEditNodeLabel,
  onAssignNodeToLane,
  showGrid,
  snapToGrid,
  showMinimap,
  panMode,
  zoom,
  pan,
  onChangeViewport,
  rtlUi,
  viewOnlyBadge,
  highlightedNodeIds,
  onExportReadonlySvg,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerSize, setContainerSize] = useState({ width: 960, height: 640 });
  const [interaction, setInteraction] = useState<InteractionState>({ kind: 'idle' });
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [spacePressed, setSpacePressed] = useState(false);
  const [alignGuides, setAlignGuides] = useState<{ x?: number; y?: number }>({});
  const [readonlyBlobUrl, setReadonlyBlobUrl] = useState<string | null>(null);
  const [readonlyError, setReadonlyError] = useState<string | null>(null);
  const [hoveredPortTarget, setHoveredPortTarget] = useState<string | null>(null);

  const theme = useMemo(() => getThemePreset(doc.themeId), [doc.themeId]);
  const selectedSet = useMemo(() => new Set(selectedNodeIds), [selectedNodeIds]);
  const highlightedSet = useMemo(() => new Set(highlightedNodeIds ?? []), [highlightedNodeIds]);

  // Measure container for viewport culling
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setContainerSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(updateSize);
      obs.observe(el);
      return () => obs.disconnect();
    }
    return undefined;
  }, []);

  // Spacebar pan shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Lazy-load mermaid ONLY when document.type === 'mermaid-readonly'
  useEffect(() => {
    if (doc.type !== 'mermaid-readonly' || !doc.readonlyMermaidSource) {
      setReadonlyBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setReadonlyError(null);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;
    (async () => {
      try {
        const mod = await import('mermaid');
        const mermaid = mod.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: theme.isDark ? 'dark' : 'default',
        });
        const renderId = `ds-mmd-${Date.now().toString(36)}`;
        const res = await mermaid.render(renderId, doc.readonlyMermaidSource ?? '');
        if (cancelled) return;
        onExportReadonlySvg?.(res.svg);
        const blob = new Blob([res.svg], { type: 'image/svg+xml;charset=utf-8' });
        createdUrl = URL.createObjectURL(blob);
        setReadonlyError(null);
        setReadonlyBlobUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return createdUrl;
        });
      } catch (err) {
        if (!cancelled) {
          setReadonlyError(err instanceof Error ? err.message : 'Mermaid render error');
        }
      }
    })();

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [doc.type, doc.readonlyMermaidSource, theme.isDark, onExportReadonlySvg]);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number): Point2D => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan.x, pan.y, zoom]
  );

  // Visible layer filter + subtree collapse filter
  const visibleNodes = useMemo(() => {
    const visibleLayerIds = new Set(doc.layers.filter((l) => l.visible).map((l) => l.id));
    const byId = new Map(doc.nodes.map((n) => [n.id, n]));
    const isCollapsedDescendant = (node: DiagramNode): boolean => {
      let curParent = node.parentId;
      const seen = new Set<string>();
      while (curParent && !seen.has(curParent)) {
        seen.add(curParent);
        const parent = byId.get(curParent);
        if (!parent) break;
        if (parent.collapsed) return true;
        curParent = parent.parentId;
      }
      return false;
    };

    const margin = 320;
    const minWorldX = -pan.x / zoom - margin;
    const minWorldY = -pan.y / zoom - margin;
    const maxWorldX = (-pan.x + containerSize.width) / zoom + margin;
    const maxWorldY = (-pan.y + containerSize.height) / zoom + margin;
    const useCulling = doc.nodes.length > 150;

    return doc.nodes.filter((n) => {
      if (visibleLayerIds.size > 0 && !visibleLayerIds.has(n.layerId)) return false;
      if (isCollapsedDescendant(n)) return false;
      if (!useCulling || selectedSet.has(n.id)) return true;
      return (
        n.x + n.width >= minWorldX &&
        n.x <= maxWorldX &&
        n.y + n.height >= minWorldY &&
        n.y <= maxWorldY
      );
    });
  }, [doc.nodes, doc.layers, pan.x, pan.y, zoom, containerSize.width, containerSize.height, selectedSet]);

  const allNodesById = useMemo(() => new Map(doc.nodes.map((n) => [n.id, n])), [doc.nodes]);
  const visibleNodeIdSet = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const childCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of doc.nodes) {
      if (n.parentId) {
        counts.set(n.parentId, (counts.get(n.parentId) ?? 0) + 1);
      }
    }
    return counts;
  }, [doc.nodes]);

  const computedEdges = useMemo(() => {
    const useCulling = doc.nodes.length > 150;
    const activeEdges = doc.edges.filter((e) => {
      if (!useCulling) return allNodesById.has(e.source) && allNodesById.has(e.target);
      return visibleNodeIdSet.has(e.source) || visibleNodeIdSet.has(e.target) || e.id === selectedEdgeId;
    });

    const list = activeEdges
      .map((edge) => {
        const s = allNodesById.get(edge.source);
        const t = allNodesById.get(edge.target);
        if (!s || !t) return null;
        const { points, labelPoint } = computeEdgePoints(edge, s, t, doc.nodes);
        return { edge, points, labelPoint };
      })
      .filter((item): item is { edge: DiagramEdge; points: Point2D[]; labelPoint: Point2D } => Boolean(item));

    const crossings = findOrthogonalCrossings(list.map((i) => ({ id: i.edge.id, points: i.points })));
    return { list, crossings };
  }, [doc.edges, doc.nodes, allNodesById, visibleNodeIdSet, selectedEdgeId]);

  // Gantt calendar columns
  const ganttTimeline = useMemo(() => {
    if (doc.type !== 'gantt' || doc.nodes.length === 0) return null;
    let minMs = Number.POSITIVE_INFINITY;
    let maxMs = Number.NEGATIVE_INFINITY;
    for (const n of doc.nodes) {
      if (!n.gantt) continue;
      const s = Date.parse(n.gantt.start);
      const e = Date.parse(n.gantt.end);
      if (Number.isFinite(s)) minMs = Math.min(minMs, s);
      if (Number.isFinite(e)) maxMs = Math.max(maxMs, e);
    }
    if (!Number.isFinite(minMs)) return null;
    const startX = 240;
    const pxPerDay =
      doc.ganttConfig.zoom === 'quarter'
        ? 8
        : doc.ganttConfig.zoom === 'month'
          ? 14
          : doc.ganttConfig.zoom === 'week'
            ? 24
            : 34;
    const totalDays = Math.max(14, Math.ceil((maxMs - minMs) / 86400000) + 4);
    const stepDays = doc.ganttConfig.zoom === 'quarter' ? 14 : doc.ganttConfig.zoom === 'month' ? 7 : doc.ganttConfig.zoom === 'week' ? 3 : 1;
    const maxY = doc.nodes.reduce((acc, n) => Math.max(acc, n.y + n.height), 260) + 40;
    const cols: Array<{ x: number; w: number; label: string; weekend: boolean }> = [];
    for (let d = 0; d < totalDays; d += stepDays) {
      const isoDate = new Date(minMs + d * 86400000).toISOString().slice(0, 10);
      cols.push({
        x: startX + d * pxPerDay,
        w: stepDays * pxPerDay,
        label: formatCalendarDate(isoDate, doc.ganttConfig.calendar, rtlUi ? 'ar' : 'en'),
        weekend: isWeekendDay(isoDate, doc.ganttConfig.weekend),
      });
    }
    const todayDiffDays = (Date.now() - minMs) / 86400000;
    const todayX = todayDiffDays >= -2 && todayDiffDays <= totalDays ? startX + todayDiffDays * pxPerDay : null;
    return { cols, maxY, todayX, startX, pxPerDay };
  }, [doc.type, doc.nodes, doc.ganttConfig, rtlUi]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.09 : 0.91;
    const nextZoom = Math.min(3.5, Math.max(0.15, zoom * factor));
    const scaleRatio = nextZoom / zoom;
    onChangeViewport(nextZoom, {
      x: mx - (mx - pan.x) * scaleRatio,
      y: my - (my - pan.y) * scaleRatio,
    });
  };

  const handlePointerDownCanvas = (e: React.PointerEvent<SVGSVGElement>) => {
    if (editingNodeId) {
      onEditNodeLabel(editingNodeId, editingDraft);
      setEditingNodeId(null);
    }
    const target = e.target as SVGElement;
    if (target.dataset.canvasBg !== 'true') return;

    if (e.button === 1 || spacePressed || panMode) {
      setInteraction({ kind: 'pan', startX: e.clientX, startY: e.clientY, origPan: pan });
      return;
    }

    onSelectNodes([]);
    onSelectEdge(null);
    const wPos = screenToWorld(e.clientX, e.clientY);
    setInteraction({ kind: 'marquee', startWorld: wPos, curWorld: wPos });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (interaction.kind === 'idle') return;
    const wPos = screenToWorld(e.clientX, e.clientY);

    if (interaction.kind === 'pan') {
      onChangeViewport(zoom, {
        x: interaction.origPan.x + (e.clientX - interaction.startX),
        y: interaction.origPan.y + (e.clientY - interaction.startY),
      });
      return;
    }

    if (interaction.kind === 'marquee') {
      setInteraction({ ...interaction, curWorld: wPos });
      return;
    }

    if (interaction.kind === 'connect-port') {
      setInteraction({ ...interaction, curWorld: wPos });
      return;
    }

    if (interaction.kind === 'drag-nodes') {
      let dx = wPos.x - interaction.startWorld.x;
      let dy = wPos.y - interaction.startWorld.y;
      if (snapToGrid) {
        dx = Math.round(dx / 10) * 10;
        dy = Math.round(dy / 10) * 10;
      }

      // Smart center alignment guides using primary dragged node
      const primaryId = selectedNodeIds[0];
      const primaryOrig = primaryId ? interaction.origPositions.get(primaryId) : undefined;
      const primaryNode = primaryId ? allNodesById.get(primaryId) : undefined;
      let guideX: number | undefined;
      let guideY: number | undefined;
      if (primaryOrig && primaryNode) {
        const candCenterX = primaryOrig.x + dx + primaryNode.width / 2;
        const candCenterY = primaryOrig.y + dy + primaryNode.height / 2;
        for (const other of doc.nodes) {
          if (interaction.origPositions.has(other.id)) continue;
          const ox = other.x + other.width / 2;
          const oy = other.y + other.height / 2;
          if (Math.abs(candCenterX - ox) < 6) {
            dx += ox - candCenterX;
            guideX = ox;
            break;
          }
          if (Math.abs(candCenterY - oy) < 6) {
            dy += oy - candCenterY;
            guideY = oy;
            break;
          }
        }
      }
      setAlignGuides({ x: guideX, y: guideY });

      onUpdateNodes(
        (nodes) =>
          nodes.map((n) => {
            const orig = interaction.origPositions.get(n.id);
            if (!orig || n.locked) return n;
            return {
              ...n,
              x: orig.x + dx,
              y: doc.type === 'gantt' ? orig.y : orig.y + dy,
              pinned: true,
            };
          }),
        false
      );
      if (!interaction.hasMoved && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
        setInteraction({ ...interaction, hasMoved: true });
      }
      return;
    }

    if (interaction.kind === 'resize-node') {
      const { nodeId, handle, startWorld, origBox } = interaction;
      const dx = wPos.x - startWorld.x;
      const dy = wPos.y - startWorld.y;
      onUpdateNodes(
        (nodes) =>
          nodes.map((n) => {
            if (n.id !== nodeId || n.locked) return n;
            let x = origBox.x;
            let y = origBox.y;
            let width = origBox.width;
            let height = origBox.height;
            if (handle.includes('e')) width = Math.max(72, origBox.width + dx);
            if (handle.includes('s')) height = Math.max(38, origBox.height + dy);
            if (handle.includes('w')) {
              width = Math.max(72, origBox.width - dx);
              x = origBox.x + (origBox.width - width);
            }
            if (handle.includes('n')) {
              height = Math.max(38, origBox.height - dy);
              y = origBox.y + (origBox.height - height);
            }
            if (snapToGrid) {
              width = Math.round(width / 10) * 10;
              height = Math.round(height / 10) * 10;
            }
            if (doc.type === 'gantt' && n.gantt) {
              const pxPerDay = ganttTimeline?.pxPerDay ?? 34;
              const days = Math.max(1, Math.round(width / pxPerDay));
              const startMs = Date.parse(n.gantt.start) || Date.now();
              const endStr = new Date(startMs + days * 86400000).toISOString().slice(0, 10);
              return { ...n, width, height, gantt: { ...n.gantt, durationDays: days, end: endStr } };
            }
            return { ...n, x, y, width, height, pinned: true };
          }),
        false
      );
      return;
    }

    if (interaction.kind === 'rotate-node') {
      const angle = (Math.atan2(wPos.y - interaction.center.y, wPos.x - interaction.center.x) * 180) / Math.PI + 90;
      const snapped = e.shiftKey ? Math.round(angle / 15) * 15 : Math.round(angle);
      onUpdateNodes(
        (nodes) => nodes.map((n) => (n.id === interaction.nodeId ? { ...n, rotation: snapped } : n)),
        false
      );
      return;
    }

    if (interaction.kind === 'drag-waypoint') {
      const targetEdge = doc.edges.find((ed) => ed.id === interaction.edgeId);
      if (!targetEdge) return;
      const nextWps = [...targetEdge.waypoints];
      nextWps[interaction.waypointIndex] = {
        x: snapToGrid ? Math.round(wPos.x / 10) * 10 : wPos.x,
        y: snapToGrid ? Math.round(wPos.y / 10) * 10 : wPos.y,
      };
      onUpdateEdge(interaction.edgeId, { waypoints: nextWps }, false);
    }
  };

  const handlePointerUp = () => {
    setAlignGuides({});
    if (interaction.kind === 'marquee') {
      const minX = Math.min(interaction.startWorld.x, interaction.curWorld.x);
      const maxX = Math.max(interaction.startWorld.x, interaction.curWorld.x);
      const minY = Math.min(interaction.startWorld.y, interaction.curWorld.y);
      const maxY = Math.max(interaction.startWorld.y, interaction.curWorld.y);
      if (maxX - minX > 6 || maxY - minY > 6) {
        const hits = doc.nodes
          .filter((n) => n.x + n.width >= minX && n.x <= maxX && n.y + n.height >= minY && n.y <= maxY)
          .map((n) => n.id);
        onSelectNodes(hits);
      }
    } else if (interaction.kind === 'drag-nodes' && interaction.hasMoved) {
      // Assign swimlane if dropped inside a lane
      if (doc.lanes.length > 0) {
        for (const id of selectedNodeIds) {
          const node = allNodesById.get(id);
          if (!node) continue;
          const cx = node.x + node.width / 2;
          const cy = node.y + node.height / 2;
          const hitLane = doc.lanes.find(
            (l) => cx >= l.x && cx <= l.x + l.width && cy >= l.y && cy <= l.y + l.height
          );
          if (hitLane && hitLane.id !== node.laneId) {
            onAssignNodeToLane(node.id, hitLane.id);
          }
        }
      }
      // Record undo checkpoint
      onUpdateNodes((nodes) => nodes, true);
    } else if (interaction.kind === 'resize-node' || interaction.kind === 'rotate-node') {
      onUpdateNodes((nodes) => nodes, true);
    } else if (interaction.kind === 'connect-port') {
      if (hoveredPortTarget && hoveredPortTarget !== interaction.sourceId) {
        onConnectNodes(interaction.sourceId, hoveredPortTarget);
      } else {
        const dist = Math.hypot(
          interaction.curWorld.x - interaction.startWorld.x,
          interaction.curWorld.y - interaction.startWorld.y
        );
        if (dist > 45) {
          onCreateNodeAt(interaction.curWorld.x - 85, interaction.curWorld.y - 30, interaction.sourceId);
        }
      }
    } else if (interaction.kind === 'drag-waypoint') {
      const ed = doc.edges.find((item) => item.id === interaction.edgeId);
      if (ed) onUpdateEdge(ed.id, { waypoints: ed.waypoints }, true);
    }

    setInteraction({ kind: 'idle' });
    setHoveredPortTarget(null);
  };

  if (doc.type === 'mermaid-readonly') {
    return (
      <div
        ref={containerRef}
        onWheel={handleWheel}
        className="relative flex-1 h-full overflow-hidden select-none"
        style={{ backgroundColor: theme.canvasBg }}
      >
        <div className="absolute top-3 inset-inline-start-3 z-20 flex items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 backdrop-blur">
          <span>{viewOnlyBadge}</span>
          {doc.readonlyMermaidKind && (
            <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] uppercase">{doc.readonlyMermaidKind}</span>
          )}
        </div>
        <div
          className="h-full w-full flex items-center justify-center p-6 overflow-auto"
          style={{ transform: `translate(${pan.x * 0.15}px, ${pan.y * 0.15}px) scale(${zoom})`, transformOrigin: 'center center' }}
        >
          {readonlyError ? (
            <div className="max-w-md rounded-xl border border-rose-500/40 bg-rose-950/50 p-4 text-xs text-rose-200">
              {readonlyError}
            </div>
          ) : readonlyBlobUrl ? (
            <img
              src={readonlyBlobUrl}
              alt={doc.title}
              className="max-w-full max-h-full object-contain pointer-events-none"
            />
          ) : (
            <div className="text-sm text-zinc-400">Rendering Mermaid...</div>
          )}
        </div>
      </div>
    );
  }

  const singleSelectedNode = selectedNodeIds.length === 1 ? allNodesById.get(selectedNodeIds[0]) : undefined;

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      className="relative flex-1 h-full overflow-hidden select-none"
      style={{
        backgroundColor: theme.canvasBg,
        cursor: spacePressed || panMode || interaction.kind === 'pan' ? 'grabbing' : 'default',
      }}
    >
      <svg
        width="100%"
        height="100%"
        onPointerDown={handlePointerDownCanvas}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={(e) => {
          const target = e.target as SVGElement;
          if (target.dataset.canvasBg === 'true') {
            const p = screenToWorld(e.clientX, e.clientY);
            onCreateNodeAt(p.x - 85, p.y - 30);
          }
        }}
        className="block w-full h-full touch-none"
      >
        <defs>
          {showGrid && (
            <pattern id="ds-grid-pattern" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="1.5" cy="1.5" r="1.1" fill={theme.gridColor} opacity="0.65" />
            </pattern>
          )}
          <filter id="ds-canvas-shadow" x="-10%" y="-10%" width="125%" height="130%">
            <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#000000" floodOpacity="0.22" />
          </filter>
          <marker id="ds-arrow-end" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M 1 1 L 11 6 L 1 11 z" fill={theme.edgeStroke} />
          </marker>
          <marker id="ds-arrow-critical" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M 1 1 L 11 6 L 1 11 z" fill="#f43f5e" />
          </marker>
          <marker id="ds-crow-many" viewBox="0 0 14 14" refX="12" refY="7" markerWidth="10" markerHeight="10" orient="auto-start-reverse">
            <path d="M 1 7 L 12 1 M 1 7 L 12 7 M 1 7 L 12 13" stroke={theme.edgeStroke} strokeWidth="1.6" fill="none" />
          </marker>
        </defs>

        {/* Background hit target */}
        <rect
          data-canvas-bg="true"
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill={showGrid ? 'url(#ds-grid-pattern)' : 'transparent'}
        />

        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* Gantt calendar header & weekend shading */}
          {ganttTimeline && (
            <g>
              {ganttTimeline.cols.map((col, idx) => (
                <g key={idx}>
                  {col.weekend && (
                    <rect
                      x={col.x}
                      y={60}
                      width={col.w}
                      height={ganttTimeline.maxY - 60}
                      fill={theme.isDark ? 'rgba(255,255,255,0.035)' : 'rgba(15,23,42,0.04)'}
                    />
                  )}
                  <rect
                    x={col.x}
                    y={30}
                    width={col.w}
                    height={30}
                    fill={theme.nodeFill}
                    stroke={theme.gridColor}
                    strokeWidth={1}
                  />
                  <text
                    x={col.x + col.w / 2}
                    y={49}
                    textAnchor="middle"
                    fontSize={10}
                    fontWeight={600}
                    fill={theme.nodeText}
                  >
                    {col.label}
                  </text>
                </g>
              ))}
              {doc.ganttConfig.showTodayMarker && ganttTimeline.todayX !== null && (
                <g>
                  <line
                    x1={ganttTimeline.todayX}
                    y1={30}
                    x2={ganttTimeline.todayX}
                    y2={ganttTimeline.maxY}
                    stroke="#f59e0b"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                  />
                  <rect x={ganttTimeline.todayX - 24} y={10} width={48} height={18} rx={6} fill="#f59e0b" />
                  <text x={ganttTimeline.todayX} y={22} textAnchor="middle" fontSize={10} fontWeight={700} fill="#18181b">
                    {rtlUi ? 'اليوم' : 'Today'}
                  </text>
                </g>
              )}
            </g>
          )}

          {/* Swimlanes */}
          {doc.lanes.map((lane) => (
            <g key={lane.id}>
              <rect
                x={lane.x}
                y={lane.y}
                width={lane.width}
                height={lane.height}
                rx={10}
                fill={lane.bodyColor}
                stroke={theme.gridColor}
                strokeWidth={1.5}
                data-canvas-bg="true"
              />
              <rect
                x={lane.x}
                y={lane.y}
                width={lane.orientation === 'horizontal' ? 140 : lane.width}
                height={lane.orientation === 'horizontal' ? lane.height : 40}
                rx={10}
                fill={lane.headerColor}
              />
              <text
                x={lane.orientation === 'horizontal' ? lane.x + 70 : lane.x + lane.width / 2}
                y={lane.orientation === 'horizontal' ? lane.y + lane.height / 2 + 5 : lane.y + 25}
                textAnchor="middle"
                fontSize={13}
                fontWeight={700}
                fill="#ffffff"
                direction={detectTextDirection(lane.label)}
                unicodeBidi="plaintext"
              >
                {lane.label}
              </text>
            </g>
          ))}

          {/* Groups */}
          {doc.groups.map((grp) => (
            <g key={grp.id}>
              <rect
                x={grp.x}
                y={grp.y}
                width={grp.width}
                height={grp.height}
                rx={14}
                fill={grp.fill}
                stroke={grp.stroke}
                strokeWidth={1.5}
                strokeDasharray="6 4"
              />
              <text
                x={grp.x + 14}
                y={grp.y + 20}
                fontSize={12}
                fontWeight={700}
                fill={grp.stroke}
                direction={detectTextDirection(grp.label)}
                unicodeBidi="plaintext"
              >
                {grp.label}
              </text>
            </g>
          ))}

          {/* Edges */}
          {computedEdges.list.map(({ edge, points, labelPoint }) => {
            const isSelected = selectedEdgeId === edge.id;
            const d = buildSvgEdgePath(edge, points, computedEdges.crossings.get(edge.id));
            const isCritical =
              doc.type === 'gantt' &&
              doc.ganttConfig.highlightCriticalPath &&
              allNodesById.get(edge.source)?.gantt?.isCritical &&
              allNodesById.get(edge.target)?.gantt?.isCritical;

            const strokeColor = isSelected ? '#38bdf8' : isCritical ? '#f43f5e' : edge.style.stroke;

            return (
              <g
                key={edge.id}
                className="cursor-pointer"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectEdge(edge.id);
                  onSelectNodes([]);
                }}
              >
                {/* Hit target */}
                <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
                <path
                  d={d}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isSelected ? edge.style.strokeWidth + 1.5 : edge.style.strokeWidth}
                  strokeDasharray={
                    edge.style.dotted ? '2 4' : edge.style.dashed ? '7 5' : undefined
                  }
                  markerEnd={
                    edge.style.arrowEnd === 'crow-many' || edge.style.arrowEnd === 'crow-zero-many'
                      ? 'url(#ds-crow-many)'
                      : edge.style.arrowEnd === 'none'
                        ? undefined
                        : isCritical
                          ? 'url(#ds-arrow-critical)'
                          : 'url(#ds-arrow-end)'
                  }
                />
                {edge.label && (
                  <g>
                    <rect
                      x={labelPoint.x - Math.max(40, edge.label.length * 4.4)}
                      y={labelPoint.y - 11}
                      width={Math.max(80, edge.label.length * 8.8)}
                      height={22}
                      rx={6}
                      fill={edge.style.knockoutBg}
                      stroke={strokeColor}
                      strokeWidth={0.8}
                      strokeOpacity={0.45}
                    />
                    <text
                      x={labelPoint.x}
                      y={labelPoint.y + 4}
                      textAnchor="middle"
                      fontSize={12}
                      fontWeight={600}
                      fill={edge.style.textColor}
                      direction={detectTextDirection(edge.label)}
                      unicodeBidi="plaintext"
                    >
                      {edge.label}
                    </text>
                  </g>
                )}

                {/* Draggable waypoint handle when edge is selected */}
                {isSelected && (
                  <g>
                    {(edge.waypoints.length > 0 ? edge.waypoints : [labelPoint]).map((wp, idx) => (
                      <circle
                        key={idx}
                        cx={wp.x}
                        cy={wp.y}
                        r={6}
                        fill="#38bdf8"
                        stroke="#ffffff"
                        strokeWidth={2}
                        className="cursor-move"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          if (edge.waypoints.length === 0) {
                            onUpdateEdge(edge.id, { waypoints: [labelPoint] }, false);
                          }
                          setInteraction({ kind: 'drag-waypoint', edgeId: edge.id, waypointIndex: idx });
                        }}
                      />
                    ))}
                  </g>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {visibleNodes.map((node) => {
            const isSelected = selectedSet.has(node.id);
            const isHighlighted = highlightedSet.has(node.id);
            const isHovered = hoveredNodeId === node.id;
            const childCount = childCounts.get(node.id) ?? 0;
            const dir = detectTextDirection(node.label);
            const fontFamily = resolveLabelFontFamily(node.label, node.style.fontFamily);
            const fontSize = node.style.fontSize || 14;
            const lineHeight = fontSize * (isUrduScript(node.label) ? 1.72 : 1.38);
            const lines = wrapTextByWordBoundaries(
              node.emoji ? `${node.emoji} ${node.label}` : node.label,
              Math.max(48, node.width - 24),
              fontSize,
              fontFamily
            );

            const cx = node.x + node.width / 2;
            const cy = node.y + node.height / 2;
            const rotateTransform = node.rotation ? `rotate(${node.rotation} ${cx} ${cy})` : undefined;

            return (
              <g
                key={node.id}
                transform={rotateTransform}
                onPointerEnter={() => {
                  setHoveredNodeId(node.id);
                  if (interaction.kind === 'connect-port' && interaction.sourceId !== node.id) {
                    setHoveredPortTarget(node.id);
                  }
                }}
                onPointerLeave={() => {
                  if (hoveredNodeId === node.id) setHoveredNodeId(null);
                  if (hoveredPortTarget === node.id) setHoveredPortTarget(null);
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectEdge(null);
                  let nextSelection = selectedNodeIds;
                  if (e.shiftKey) {
                    nextSelection = selectedSet.has(node.id)
                      ? selectedNodeIds.filter((id) => id !== node.id)
                      : [...selectedNodeIds, node.id];
                    onSelectNodes(nextSelection);
                  } else if (!selectedSet.has(node.id)) {
                    nextSelection = [node.id];
                    onSelectNodes(nextSelection);
                  }

                  if (node.locked) return;
                  const origPositions = new Map<string, Point2D>();
                  for (const id of nextSelection) {
                    const target = allNodesById.get(id);
                    if (target) origPositions.set(id, { x: target.x, y: target.y });
                  }
                  setInteraction({
                    kind: 'drag-nodes',
                    startWorld: screenToWorld(e.clientX, e.clientY),
                    origPositions,
                    hasMoved: false,
                  });
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (node.locked) return;
                  setEditingNodeId(node.id);
                  setEditingDraft(node.label);
                }}
                className="cursor-pointer"
              >
                {renderNodeGeometryElement(node)}

                {/* Gantt progress overlay & critical path border */}
                {doc.type === 'gantt' && node.gantt && !node.gantt.isMilestone && (
                  <g pointerEvents="none">
                    <rect
                      x={node.x}
                      y={node.y}
                      width={(node.width * Math.min(100, Math.max(0, node.gantt.percentComplete))) / 100}
                      height={node.height}
                      rx={8}
                      fill={node.gantt.isCritical && doc.ganttConfig.highlightCriticalPath ? '#f43f5e' : theme.accent}
                      fillOpacity={0.28}
                    />
                    {node.gantt.isCritical && doc.ganttConfig.highlightCriticalPath && (
                      <rect
                        x={node.x}
                        y={node.y}
                        width={node.width}
                        height={node.height}
                        rx={8}
                        fill="none"
                        stroke="#f43f5e"
                        strokeWidth={2}
                      />
                    )}
                  </g>
                )}

                {/* Org chart department color stripe */}
                {node.departmentColor && (
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.width}
                    height={5}
                    rx={2.5}
                    fill={node.departmentColor}
                    pointerEvents="none"
                  />
                )}

                {/* ERD Header & Attributes */}
                {node.shape === 'entity' && node.erdAttributes && node.erdAttributes.length > 0 ? (
                  <g pointerEvents="none">
                    <rect x={node.x} y={node.y} width={node.width} height={32} rx={10} fill={node.style.stroke} />
                    <text x={cx} y={node.y + 21} textAnchor="middle" fontSize={13} fontWeight={700} fill="#ffffff">
                      {node.label}
                    </text>
                    {node.erdAttributes.slice(0, 6).map((attr, idx) => (
                      <text
                        key={attr.id}
                        x={node.x + 12}
                        y={node.y + 52 + idx * 22}
                        fontSize={11.5}
                        fill={node.style.textColor}
                        fontFamily="monospace"
                      >
                        {attr.key ? `[${attr.key}] ` : '     '}
                        {attr.dataType} {attr.name}
                      </text>
                    ))}
                  </g>
                ) : (
                  <g pointerEvents="none">
                    {/* Standard & Org Chart multiline RTL-safe text */}
                    {lines.map((lineText, idx) => {
                      const blockH = lines.length * lineHeight;
                      const roleOffset = node.roleTitle ? -10 : 0;
                      const ty =
                        cy -
                        blockH / 2 +
                        lineHeight * (idx + 0.72) +
                        roleOffset;
                      const lDir = detectTextDirection(lineText) || dir;
                      return (
                        <text
                          key={idx}
                          x={cx}
                          y={ty}
                          textAnchor="middle"
                          direction={lDir}
                          unicodeBidi="plaintext"
                          fontFamily={fontFamily}
                          fontSize={fontSize}
                          fontWeight={node.richFormatting?.bold ? 700 : 600}
                          fontStyle={node.richFormatting?.italic ? 'italic' : 'normal'}
                          fill={node.style.textColor}
                        >
                          {lineText}
                        </text>
                      );
                    })}
                    {node.roleTitle && (
                      <text
                        x={cx}
                        y={node.y + node.height - 12}
                        textAnchor="middle"
                        direction={detectTextDirection(node.roleTitle)}
                        unicodeBidi="plaintext"
                        fontFamily={fontFamily}
                        fontSize={11}
                        fill={node.style.textColor}
                        opacity={0.78}
                      >
                        {node.roleTitle}
                        {typeof node.headcountRollup === 'number' && node.headcountRollup > 0
                          ? ` (${node.headcountRollup})`
                          : ''}
                      </text>
                    )}
                  </g>
                )}

                {/* Pin indicator */}
                {node.pinned && (
                  <circle
                    cx={node.x + node.width - 10}
                    cy={node.y + 10}
                    r={4}
                    fill="#f59e0b"
                    stroke={theme.canvasBg}
                    strokeWidth={1.5}
                  />
                )}

                {/* Collapse/expand button for org chart & mindmap parents */}
                {childCount > 0 && (doc.type === 'orgchart' || doc.type === 'mindmap') && (
                  <g
                    className="cursor-pointer"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onToggleCollapse(node.id);
                    }}
                  >
                    <circle
                      cx={cx}
                      cy={node.y + node.height + 10}
                      r={9}
                      fill={theme.accent}
                      stroke={theme.canvasBg}
                      strokeWidth={1.5}
                    />
                    <text
                      x={cx}
                      y={node.y + node.height + 14}
                      textAnchor="middle"
                      fontSize={12}
                      fontWeight={700}
                      fill="#ffffff"
                    >
                      {node.collapsed ? `+${childCount}` : '−'}
                    </text>
                  </g>
                )}

                {/* Health issue or search highlight */}
                {isHighlighted && (
                  <rect
                    x={node.x - 5}
                    y={node.y - 5}
                    width={node.width + 10}
                    height={node.height + 10}
                    rx={10}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth={2.5}
                    strokeDasharray="5 3"
                    pointerEvents="none"
                  />
                )}

                {/* Selection bounding box */}
                {isSelected && (
                  <rect
                    x={node.x - 4}
                    y={node.y - 4}
                    width={node.width + 8}
                    height={node.height + 8}
                    rx={8}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth={1.8}
                    strokeDasharray="4 3"
                    pointerEvents="none"
                  />
                )}

                {/* Connection ports on hover/selected */}
                {(isSelected || isHovered || hoveredPortTarget === node.id) && (
                  <g>
                    {(
                      [
                        { key: 'top', px: cx, py: node.y },
                        { key: 'right', px: node.x + node.width, py: cy },
                        { key: 'bottom', px: cx, py: node.y + node.height },
                        { key: 'left', px: node.x, py: cy },
                      ] as const
                    ).map((port) => (
                      <circle
                        key={port.key}
                        cx={port.px}
                        cy={port.py}
                        r={5.5}
                        fill={hoveredPortTarget === node.id ? '#22c55e' : '#38bdf8'}
                        stroke="#ffffff"
                        strokeWidth={1.5}
                        className="cursor-crosshair"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setInteraction({
                            kind: 'connect-port',
                            sourceId: node.id,
                            startWorld: { x: port.px, y: port.py },
                            curWorld: { x: port.px, y: port.py },
                          });
                        }}
                      />
                    ))}
                  </g>
                )}

                {/* 8 Resize handles & top rotation handle for single selection */}
                {singleSelectedNode?.id === node.id && !node.locked && (
                  <g>
                    <line
                      x1={cx}
                      y1={node.y - 4}
                      x2={cx}
                      y2={node.y - 24}
                      stroke="#38bdf8"
                      strokeWidth={1.4}
                    />
                    <circle
                      cx={cx}
                      cy={node.y - 26}
                      r={5}
                      fill="#a855f7"
                      stroke="#ffffff"
                      strokeWidth={1.5}
                      className="cursor-grab"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setInteraction({ kind: 'rotate-node', nodeId: node.id, center: { x: cx, y: cy } });
                      }}
                    />
                    {[
                      { h: 'nw', hx: node.x - 4, hy: node.y - 4, cursor: 'nwse-resize' },
                      { h: 'n', hx: cx, hy: node.y - 4, cursor: 'ns-resize' },
                      { h: 'ne', hx: node.x + node.width + 4, hy: node.y - 4, cursor: 'nesw-resize' },
                      { h: 'e', hx: node.x + node.width + 4, hy: cy, cursor: 'ew-resize' },
                      { h: 'se', hx: node.x + node.width + 4, hy: node.y + node.height + 4, cursor: 'nwse-resize' },
                      { h: 's', hx: cx, hy: node.y + node.height + 4, cursor: 'ns-resize' },
                      { h: 'sw', hx: node.x - 4, hy: node.y + node.height + 4, cursor: 'nesw-resize' },
                      { h: 'w', hx: node.x - 4, hy: cy, cursor: 'ew-resize' },
                    ].map((item) => (
                      <rect
                        key={item.h}
                        x={item.hx - 4}
                        y={item.hy - 4}
                        width={8}
                        height={8}
                        rx={2}
                        fill="#ffffff"
                        stroke="#0284c7"
                        strokeWidth={1.5}
                        style={{ cursor: item.cursor }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setInteraction({
                            kind: 'resize-node',
                            nodeId: node.id,
                            handle: item.h,
                            startWorld: screenToWorld(e.clientX, e.clientY),
                            origBox: { x: node.x, y: node.y, width: node.width, height: node.height },
                          });
                        }}
                      />
                    ))}
                  </g>
                )}
              </g>
            );
          })}

          {/* Alignment Guides */}
          {typeof alignGuides.x === 'number' && (
            <line x1={alignGuides.x} y1={-4000} x2={alignGuides.x} y2={4000} stroke="#ec4899" strokeWidth={1.2} strokeDasharray="4 3" />
          )}
          {typeof alignGuides.y === 'number' && (
            <line x1={-4000} y1={alignGuides.y} x2={4000} y2={alignGuides.y} stroke="#ec4899" strokeWidth={1.2} strokeDasharray="4 3" />
          )}

          {/* Live edge creation preview */}
          {interaction.kind === 'connect-port' && (
            <line
              x1={interaction.startWorld.x}
              y1={interaction.startWorld.y}
              x2={interaction.curWorld.x}
              y2={interaction.curWorld.y}
              stroke="#38bdf8"
              strokeWidth={2}
              strokeDasharray="6 4"
              markerEnd="url(#ds-arrow-end)"
            />
          )}

          {/* Marquee selection rect */}
          {interaction.kind === 'marquee' && (
            <rect
              x={Math.min(interaction.startWorld.x, interaction.curWorld.x)}
              y={Math.min(interaction.startWorld.y, interaction.curWorld.y)}
              width={Math.abs(interaction.curWorld.x - interaction.startWorld.x)}
              height={Math.abs(interaction.curWorld.y - interaction.startWorld.y)}
              fill="rgba(56, 189, 248, 0.12)"
              stroke="#38bdf8"
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />
          )}
        </g>
      </svg>

      {/* Inline Text Editor Overlay */}
      {editingNodeId &&
        (() => {
          const target = allNodesById.get(editingNodeId);
          if (!target) return null;
          const left = target.x * zoom + pan.x;
          const top = target.y * zoom + pan.y;
          const w = Math.max(140, target.width * zoom);
          const h = Math.max(54, target.height * zoom);
          return (
            <textarea
              autoFocus
              value={editingDraft}
              dir="auto"
              onChange={(e) => setEditingDraft(e.target.value)}
              onBlur={() => {
                onEditNodeLabel(editingNodeId, editingDraft);
                setEditingNodeId(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  onEditNodeLabel(editingNodeId, editingDraft);
                  setEditingNodeId(null);
                } else if (e.key === 'Escape') {
                  setEditingNodeId(null);
                }
              }}
              style={{ left, top, width: w, height: h }}
              className="absolute z-30 rounded-lg border-2 border-sky-400 bg-zinc-950/95 p-2 text-center text-sm font-semibold text-white shadow-xl focus:outline-none"
            />
          );
        })()}

      {/* Minimap */}
      {showMinimap && doc.nodes.length > 0 && (
        <div
          className="hidden sm:block absolute bottom-3 inset-inline-end-3 z-20 h-28 w-44 overflow-hidden rounded-xl border border-zinc-700/80 bg-zinc-950/85 shadow-xl backdrop-blur"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = (e.clientX - rect.left) / rect.width;
            const relY = (e.clientY - rect.top) / rect.height;
            let minX = Number.POSITIVE_INFINITY;
            let minY = Number.POSITIVE_INFINITY;
            let maxX = Number.NEGATIVE_INFINITY;
            let maxY = Number.NEGATIVE_INFINITY;
            for (const n of doc.nodes) {
              minX = Math.min(minX, n.x);
              minY = Math.min(minY, n.y);
              maxX = Math.max(maxX, n.x + n.width);
              maxY = Math.max(maxY, n.y + n.height);
            }
            const worldX = minX + relX * Math.max(200, maxX - minX);
            const worldY = minY + relY * Math.max(200, maxY - minY);
            onChangeViewport(zoom, {
              x: containerSize.width / 2 - worldX * zoom,
              y: containerSize.height / 2 - worldY * zoom,
            });
          }}
        >
          <svg viewBox="0 0 180 112" className="w-full h-full cursor-pointer">
            {(() => {
              let minX = Number.POSITIVE_INFINITY;
              let minY = Number.POSITIVE_INFINITY;
              let maxX = Number.NEGATIVE_INFINITY;
              let maxY = Number.NEGATIVE_INFINITY;
              for (const n of doc.nodes) {
                minX = Math.min(minX, n.x);
                minY = Math.min(minY, n.y);
                maxX = Math.max(maxX, n.x + n.width);
                maxY = Math.max(maxY, n.y + n.height);
              }
              const spanW = Math.max(240, maxX - minX + 80);
              const spanH = Math.max(160, maxY - minY + 80);
              const s = Math.min(168 / spanW, 100 / spanH);
              return doc.nodes.slice(0, 300).map((n) => (
                <rect
                  key={n.id}
                  x={6 + (n.x - minX + 40) * s}
                  y={6 + (n.y - minY + 40) * s}
                  width={Math.max(3, n.width * s)}
                  height={Math.max(2, n.height * s)}
                  rx={1}
                  fill={selectedSet.has(n.id) ? '#38bdf8' : n.style.stroke}
                  fillOpacity={0.8}
                />
              ));
            })()}
          </svg>
        </div>
      )}
    </div>
  );
};
