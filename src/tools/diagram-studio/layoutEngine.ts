import type {
  DiagramDocument,
  DiagramEdge,
  DiagramNode,
  HealthIssue,
  LayoutOptions,
  OrgLayoutStyle,
  Point2D,
} from './types.ts';

interface DagreGraphLike {
  setGraph: (opts: Record<string, unknown>) => void;
  setDefaultEdgeLabel: (fn: () => Record<string, unknown>) => void;
  setNode: (id: string, opts: { width: number; height: number }) => void;
  setEdge: (src: string, tgt: string) => void;
  node: (id: string) => { x: number; y: number } | undefined;
}

interface DagreModuleLike {
  graphlib: {
    Graph: new () => DagreGraphLike;
  };
  layout: (graph: DagreGraphLike) => void;
}

function getEffectiveDirection(doc: DiagramDocument, options: LayoutOptions) {
  const rtl = options.rtl ?? doc.rtl;
  let dir = options.direction ?? doc.direction;
  if (rtl && dir === 'LR') dir = 'RL';
  return { dir, rtl };
}

export function layoutOrgChartTree(
  doc: DiagramDocument,
  options: LayoutOptions = {}
): DiagramDocument {
  const nextNodes = doc.nodes.map((n) => ({ ...n }));
  const byId = new Map(nextNodes.map((n) => [n.id, n]));
  const childrenMap = new Map<string, DiagramNode[]>();
  const roots: DiagramNode[] = [];

  for (const n of nextNodes) {
    if (n.parentId && byId.has(n.parentId) && n.parentId !== n.id) {
      const arr = childrenMap.get(n.parentId) ?? [];
      arr.push(n);
      childrenMap.set(n.parentId, arr);
    } else {
      roots.push(n);
    }
  }
  if (roots.length === 0 && nextNodes.length > 0) {
    roots.push(nextNodes[0]);
  }

  // Headcount roll-up
  const computeRollup = (node: DiagramNode, seen: Set<string>): number => {
    if (seen.has(node.id)) return 0;
    seen.add(node.id);
    const children = childrenMap.get(node.id) ?? [];
    let total = 0;
    for (const c of children) {
      total += 1 + computeRollup(c, seen);
    }
    node.headcountRollup = total;
    return total;
  };
  for (const r of roots) {
    computeRollup(r, new Set());
  }

  const rtl = options.rtl ?? doc.rtl;
  const style: OrgLayoutStyle = options.orgLayoutStyle ?? doc.orgLayoutStyle ?? 'vertical';
  const hGap = options.nodeSep ?? 40;
  const vGap = options.rankSep ?? 68;

  const visibleChildren = (n: DiagramNode): DiagramNode[] => {
    if (n.collapsed) return [];
    const list = childrenMap.get(n.id) ?? [];
    return rtl ? [...list].reverse() : list;
  };

  if (style === 'horizontal') {
    let curY = 80;
    const placeHoriz = (node: DiagramNode, depth: number, visited: Set<string>): { minY: number; maxY: number } => {
      if (visited.has(node.id)) return { minY: curY, maxY: curY };
      visited.add(node.id);
      const kids = visibleChildren(node);
      const x = rtl ? 1100 - depth * (node.width + hGap + 30) : 80 + depth * (node.width + hGap + 30);
      if (kids.length === 0) {
        const y = curY;
        curY += node.height + 28;
        if (!node.pinned || options.forceUnpin) {
          node.x = x;
          node.y = y;
        }
        return { minY: y, maxY: y + node.height };
      }
      let minY = Number.POSITIVE_INFINITY;
      let maxY = Number.NEGATIVE_INFINITY;
      for (const k of kids) {
        const b = placeHoriz(k, depth + 1, visited);
        minY = Math.min(minY, b.minY);
        maxY = Math.max(maxY, b.maxY);
      }
      const centerY = (minY + maxY) / 2 - node.height / 2;
      if (!node.pinned || options.forceUnpin) {
        node.x = x;
        node.y = centerY;
      }
      return { minY, maxY };
    };
    for (const r of roots) {
      placeHoriz(r, 0, new Set());
      curY += 36;
    }
    return { ...doc, nodes: nextNodes, orgLayoutStyle: style, rtl };
  }

  if (style === 'hanging') {
    let curY = 80;
    let curRootX = 100;
    const placeHanging = (node: DiagramNode, depth: number, baseX: number, visited: Set<string>) => {
      if (visited.has(node.id)) return;
      visited.add(node.id);
      const offsetX = rtl ? baseX - depth * 44 : baseX + depth * 44;
      if (!node.pinned || options.forceUnpin) {
        node.x = offsetX;
        node.y = curY;
      }
      curY += node.height + 24;
      for (const k of visibleChildren(node)) {
        placeHanging(k, depth + 1, baseX, visited);
      }
    };
    for (const r of roots) {
      curY = 80;
      placeHanging(r, 0, rtl ? 900 - curRootX : curRootX, new Set());
      curRootX += 280;
    }
    return { ...doc, nodes: nextNodes, orgLayoutStyle: style, rtl };
  }

  // Vertical / Compact tidy-tree (Reingold-Tilford style)
  const effectiveGap = style === 'compact' ? Math.max(18, hGap * 0.55) : hGap;
  let nextLeafX = 80;

  const placeTidy = (node: DiagramNode, depth: number, visited: Set<string>): { minX: number; maxX: number } => {
    if (visited.has(node.id)) return { minX: nextLeafX, maxX: nextLeafX + node.width };
    visited.add(node.id);
    const kids = visibleChildren(node);
    const y = 80 + depth * (node.height + vGap);

    if (kids.length === 0) {
      const x = nextLeafX;
      nextLeafX += node.width + effectiveGap;
      if (!node.pinned || options.forceUnpin) {
        node.x = x;
        node.y = y;
      }
      return { minX: x, maxX: x + node.width };
    }

    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    for (const k of kids) {
      const span = placeTidy(k, depth + 1, visited);
      minX = Math.min(minX, span.minX);
      maxX = Math.max(maxX, span.maxX);
    }

    const centerX = (minX + maxX) / 2 - node.width / 2;
    if (!node.pinned || options.forceUnpin) {
      node.x = centerX;
      node.y = y;
    }
    return { minX: Math.min(minX, centerX), maxX: Math.max(maxX, centerX + node.width) };
  };

  for (const r of roots) {
    placeTidy(r, 0, new Set());
    nextLeafX += 60;
  }

  return { ...doc, nodes: nextNodes, orgLayoutStyle: style, rtl };
}

export function layoutMindMapRadial(
  doc: DiagramDocument,
  options: LayoutOptions = {}
): DiagramDocument {
  const rtl = options.rtl ?? doc.rtl;
  const nextNodes = doc.nodes.map((n) => ({ ...n }));
  const byId = new Map(nextNodes.map((n) => [n.id, n]));
  const childrenMap = new Map<string, DiagramNode[]>();
  const roots: DiagramNode[] = [];

  for (const n of nextNodes) {
    if (n.parentId && byId.has(n.parentId) && n.parentId !== n.id) {
      const arr = childrenMap.get(n.parentId) ?? [];
      arr.push(n);
      childrenMap.set(n.parentId, arr);
    } else {
      roots.push(n);
    }
  }

  const root = roots[0];
  if (!root) return doc;

  const weightCache = new Map<string, number>();
  const getWeight = (node: DiagramNode, seen: Set<string>): number => {
    if (weightCache.has(node.id)) return weightCache.get(node.id)!;
    if (seen.has(node.id)) return 1;
    seen.add(node.id);
    const kids = node.collapsed ? [] : childrenMap.get(node.id) ?? [];
    if (kids.length === 0) {
      weightCache.set(node.id, 1);
      return 1;
    }
    const w = kids.reduce((acc, k) => acc + getWeight(k, seen), 0);
    weightCache.set(node.id, Math.max(1, w));
    return Math.max(1, w);
  };

  const centerX = 560;
  const centerY = 340;
  if (!root.pinned || options.forceUnpin) {
    root.x = centerX - root.width / 2;
    root.y = centerY - root.height / 2;
  }

  const topBranches = root.collapsed ? [] : childrenMap.get(root.id) ?? [];
  const rightSide: DiagramNode[] = [];
  const leftSide: DiagramNode[] = [];
  let rightWeight = 0;
  let leftWeight = 0;

  // Auto-balance branches across both sides by subtree weight
  for (const b of topBranches) {
    const w = getWeight(b, new Set([root.id]));
    if (rtl ? leftWeight <= rightWeight : rightWeight <= leftWeight) {
      if (rtl) {
        leftSide.push(b);
        leftWeight += w;
      } else {
        rightSide.push(b);
        rightWeight += w;
      }
    } else if (rtl) {
      rightSide.push(b);
      rightWeight += w;
    } else {
      leftSide.push(b);
      leftWeight += w;
    }
  }

  const placeSide = (branches: DiagramNode[], dirSign: 1 | -1) => {
    const totalWeight = branches.reduce((acc, b) => acc + (weightCache.get(b.id) ?? 1), 0);
    const unitY = 66;
    let curY = centerY - (totalWeight * unitY) / 2;

    const placeSubtree = (node: DiagramNode, depth: number, yStart: number, seen: Set<string>): number => {
      if (seen.has(node.id)) return yStart + unitY;
      seen.add(node.id);
      const w = weightCache.get(node.id) ?? 1;
      const spanH = w * unitY;
      const yMid = yStart + spanH / 2 - node.height / 2;
      const xOffset = depth * 220;
      const x = dirSign > 0 ? centerX + root.width / 2 + xOffset - 80 : centerX - root.width / 2 - xOffset - node.width + 80;

      if (!node.pinned || options.forceUnpin) {
        node.x = x;
        node.y = yMid;
      }

      const kids = node.collapsed ? [] : childrenMap.get(node.id) ?? [];
      let childCursor = yStart;
      for (const k of kids) {
        childCursor = placeSubtree(k, depth + 1, childCursor, seen);
      }
      return yStart + spanH;
    };

    for (const b of branches) {
      curY = placeSubtree(b, 1, curY, new Set([root.id]));
    }
  };

  placeSide(rightSide, 1);
  placeSide(leftSide, -1);

  return { ...doc, nodes: nextNodes, rtl };
}

export function computeGanttCriticalPathAndPositions(doc: DiagramDocument): DiagramDocument {
  if (doc.type !== 'gantt') return doc;
  const nextNodes = doc.nodes.map((n) => ({
    ...n,
    gantt: n.gantt ? { ...n.gantt, isCritical: false } : undefined,
  }));

  const taskNodes = nextNodes.filter((n) => n.gantt);
  if (taskNodes.length === 0) return doc;

  // Earliest start timestamp among all tasks
  const parseMs = (iso: string): number => {
    const t = new Date(`${iso}T00:00:00Z`).getTime();
    return Number.isNaN(t) ? Date.now() : t;
  };
  let minStartMs = Number.POSITIVE_INFINITY;
  for (const n of taskNodes) {
    minStartMs = Math.min(minStartMs, parseMs(n.gantt!.start));
  }

  const zoom = doc.ganttConfig?.zoom ?? 'day';
  const pxPerDay = zoom === 'day' ? 32 : zoom === 'week' ? 14 : zoom === 'month' ? 6 : 3;
  const baseX = 240;

  // Longest-path CPM over dependency DAG
  const byId = new Map(taskNodes.map((n) => [n.id, n]));
  const longestEnd = new Map<string, number>();
  const predecessor = new Map<string, string | null>();

  const evalTask = (id: string, stack: Set<string>): number => {
    if (longestEnd.has(id)) return longestEnd.get(id)!;
    const node = byId.get(id);
    if (!node || !node.gantt || stack.has(id)) return 0;
    stack.add(id);

    let bestPrev = 0;
    let bestPred: string | null = null;
    for (const depId of node.gantt.dependencies) {
      const val = evalTask(depId, stack);
      if (val > bestPrev) {
        bestPrev = val;
        bestPred = depId;
      }
    }
    stack.delete(id);

    const dur = Math.max(1, node.gantt.durationDays || 1);
    const total = bestPrev + dur;
    longestEnd.set(id, total);
    predecessor.set(id, bestPred);
    return total;
  };

  let maxTotal = -1;
  let criticalEndId: string | null = null;
  for (const n of taskNodes) {
    const total = evalTask(n.id, new Set());
    if (total > maxTotal) {
      maxTotal = total;
      criticalEndId = n.id;
    }
  }

  const criticalIds = new Set<string>();
  let cur: string | null = criticalEndId;
  while (cur && !criticalIds.has(cur)) {
    criticalIds.add(cur);
    cur = predecessor.get(cur) ?? null;
  }

  taskNodes.forEach((n, idx) => {
    const g = n.gantt!;
    g.isCritical = criticalIds.has(n.id);
    const offsetDays = Math.max(0, Math.round((parseMs(g.start) - minStartMs) / 86_400_000));
    const dur = Math.max(1, g.durationDays || 1);
    n.x = doc.rtl
      ? 1100 - baseX - (offsetDays + dur) * pxPerDay
      : baseX + offsetDays * pxPerDay;
    n.y = 84 + idx * 54;
    n.width = g.isMilestone ? 34 : Math.max(36, dur * pxPerDay);
    n.height = 34;
  });

  return { ...doc, nodes: nextNodes };
}

export function formatCalendarDate(
  isoDate: string,
  calendar: 'gregorian' | 'hijri',
  locale = 'ar'
): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  try {
    if (calendar === 'hijri') {
      return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK-u-ca-islamic' : 'ar-SA-u-ca-islamic', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(dt);
    }
    return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : locale, {
      month: 'short',
      day: 'numeric',
    }).format(dt);
  } catch {
    return isoDate;
  }
}

export function isWeekendDay(isoDate: string, pattern: 'sat-sun' | 'fri-sat' | 'none'): boolean {
  if (pattern === 'none') return false;
  const dt = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return false;
  const day = dt.getUTCDay(); // 0=Sun, 5=Fri, 6=Sat
  if (pattern === 'fri-sat') return day === 5 || day === 6;
  return day === 0 || day === 6;
}

export async function runAutoLayout(
  doc: DiagramDocument,
  options: LayoutOptions = {}
): Promise<DiagramDocument> {
  if (doc.type === 'mermaid-readonly') return doc;
  if (doc.type === 'orgchart') {
    return layoutOrgChartTree(doc, options);
  }
  if (doc.type === 'mindmap') {
    return layoutMindMapRadial(doc, options);
  }
  if (doc.type === 'gantt') {
    return computeGanttCriticalPathAndPositions(doc);
  }

  const { dir, rtl } = getEffectiveDirection(doc, options);
  const nextNodes = doc.nodes.map((n) => ({ ...n }));
  const nextLanes = doc.lanes.map((l) => ({ ...l }));

  try {
    const dagreRaw = (await import('dagre')) as unknown as { default?: DagreModuleLike } & DagreModuleLike;
    const dagre = dagreRaw.default ?? dagreRaw;
    const g = new dagre.graphlib.Graph();
    g.setGraph({
      rankdir: dir,
      nodesep: options.nodeSep ?? 48,
      ranksep: options.rankSep ?? 72,
      ranker: options.ranker ?? 'network-simplex',
      marginx: 60,
      marginy: 60,
    });
    g.setDefaultEdgeLabel(() => ({}));

    for (const n of nextNodes) {
      g.setNode(n.id, { width: n.width, height: n.height });
    }
    for (const e of doc.edges) {
      if (nextNodes.some((n) => n.id === e.source) && nextNodes.some((n) => n.id === e.target)) {
        g.setEdge(e.source, e.target);
      }
    }
    dagre.layout(g);

    for (const n of nextNodes) {
      if (n.pinned && !options.forceUnpin) continue;
      const pos = g.node(n.id);
      if (pos) {
        n.x = Math.round(pos.x - n.width / 2);
        n.y = Math.round(pos.y - n.height / 2);
      }
    }
  } catch {
    // Fallback deterministic grid placement if dagre fails to load
    nextNodes.forEach((n, idx) => {
      if (n.pinned && !options.forceUnpin) return;
      n.x = 80 + (idx % 4) * 230;
      n.y = 80 + Math.floor(idx / 4) * 140;
    });
  }

  // Respect swimlanes cleanly if lanes exist
  if (nextLanes.length > 0) {
    const sortedLanes = [...nextLanes].sort((a, b) => a.order - b.order);
    let cursor = 60;
    const isHoriz = dir === 'LR' || dir === 'RL';
    for (const lane of sortedLanes) {
      const members = nextNodes.filter((n) => n.laneId === lane.id);
      const laneH = Math.max(160, members.reduce((acc, m) => Math.max(acc, m.height + 64), 160));
      const laneW = Math.max(540, members.length * 220 + 120);

      if (isHoriz) {
        lane.orientation = 'horizontal';
        lane.x = 50;
        lane.y = cursor;
        lane.width = laneW;
        lane.height = laneH;
        members.forEach((m, i) => {
          if (m.pinned && !options.forceUnpin) return;
          m.x = rtl ? lane.x + lane.width - 70 - m.width - i * 210 : lane.x + 70 + i * 210;
          m.y = lane.y + (lane.height - m.height) / 2;
        });
        cursor += lane.height + 20;
      } else {
        lane.orientation = 'vertical';
        lane.x = cursor;
        lane.y = 50;
        lane.width = Math.max(240, members.reduce((acc, m) => Math.max(acc, m.width + 64), 240));
        lane.height = Math.max(420, members.length * 140 + 110);
        members.forEach((m, i) => {
          if (m.pinned && !options.forceUnpin) return;
          m.x = lane.x + (lane.width - m.width) / 2;
          m.y = lane.y + 64 + i * 130;
        });
        cursor += lane.width + 20;
      }
    }
  }

  return {
    ...doc,
    direction: dir,
    rtl,
    nodes: nextNodes,
    lanes: nextLanes,
    updatedAt: Date.now(),
  };
}

export function getPortAnchor(
  node: DiagramNode,
  port: 'top' | 'right' | 'bottom' | 'left' | 'auto',
  otherCenter: Point2D
): Point2D {
  const cx = node.x + node.width / 2;
  const cy = node.y + node.height / 2;

  let resolved = port;
  if (resolved === 'auto') {
    const dx = otherCenter.x - cx;
    const dy = otherCenter.y - cy;
    if (Math.abs(dx) > Math.abs(dy)) {
      resolved = dx >= 0 ? 'right' : 'left';
    } else {
      resolved = dy >= 0 ? 'bottom' : 'top';
    }
  }

  switch (resolved) {
    case 'top':
      return { x: cx, y: node.y };
    case 'bottom':
      return { x: cx, y: node.y + node.height };
    case 'left':
      return { x: node.x, y: cy };
    case 'right':
      return { x: node.x + node.width, y: cy };
  }
}

export function computeEdgePoints(
  edge: DiagramEdge,
  sourceNode: DiagramNode,
  targetNode: DiagramNode,
  obstacles: DiagramNode[] = []
): { points: Point2D[]; labelPoint: Point2D } {
  const tgtCenter = { x: targetNode.x + targetNode.width / 2, y: targetNode.y + targetNode.height / 2 };
  const srcCenter = { x: sourceNode.x + sourceNode.width / 2, y: sourceNode.y + sourceNode.height / 2 };
  const start = getPortAnchor(sourceNode, edge.sourcePort ?? 'auto', tgtCenter);
  const end = getPortAnchor(targetNode, edge.targetPort ?? 'auto', srcCenter);

  if (edge.waypoints && edge.waypoints.length > 0) {
    const pts = [start, ...edge.waypoints, end];
    const mid = pts[Math.floor(pts.length / 2)];
    return { points: pts, labelPoint: mid };
  }

  if (edge.routing === 'straight') {
    return {
      points: [start, end],
      labelPoint: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
    };
  }

  if (edge.routing === 'bezier') {
    return {
      points: [start, end],
      labelPoint: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
    };
  }

  // Orthogonal / step router with simple obstacle avoidance and bend minimization
  const horizontalFirst = Math.abs(end.x - start.x) >= Math.abs(end.y - start.y);
  const midX = Math.round((start.x + end.x) / 2);
  const midY = Math.round((start.y + end.y) / 2);

  let points: Point2D[] = horizontalFirst
    ? [start, { x: midX, y: start.y }, { x: midX, y: end.y }, end]
    : [start, { x: start.x, y: midY }, { x: end.x, y: midY }, end];

  // Check if orthogonal segment intersects any non-endpoint obstacle node & nudge corridor
  for (const obs of obstacles) {
    if (obs.id === sourceNode.id || obs.id === targetNode.id) continue;
    const pad = 16;
    const left = obs.x - pad;
    const right = obs.x + obs.width + pad;
    const top = obs.y - pad;
    const bottom = obs.y + obs.height + pad;
    if (horizontalFirst) {
      if (midX >= left && midX <= right && Math.min(start.y, end.y) <= bottom && Math.max(start.y, end.y) >= top) {
        const altX = Math.abs(midX - left) < Math.abs(right - midX) ? left - 12 : right + 12;
        points = [start, { x: altX, y: start.y }, { x: altX, y: end.y }, end];
      }
    } else if (midY >= top && midY <= bottom && Math.min(start.x, end.x) <= right && Math.max(start.x, end.x) >= left) {
      const altY = Math.abs(midY - top) < Math.abs(bottom - midY) ? top - 12 : bottom + 12;
      points = [start, { x: start.x, y: altY }, { x: end.x, y: altY }, end];
    }
  }

  const labelPt =
    points.length >= 4
      ? { x: (points[1].x + points[2].x) / 2, y: (points[1].y + points[2].y) / 2 }
      : { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };

  return { points, labelPoint: labelPt };
}

export function buildSvgEdgePath(
  edge: DiagramEdge,
  points: Point2D[],
  jumpCrossings: Point2D[] = []
): string {
  if (points.length < 2) return '';
  if (edge.routing === 'bezier' && points.length === 2) {
    const [a, b] = points;
    const dx = Math.abs(b.x - a.x) * 0.48;
    const dy = Math.abs(b.y - a.y) * 0.48;
    const horizontal = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
    if (horizontal) {
      const c1x = a.x < b.x ? a.x + dx : a.x - dx;
      const c2x = a.x < b.x ? b.x - dx : b.x + dx;
      return `M ${a.x} ${a.y} C ${c1x} ${a.y}, ${c2x} ${b.y}, ${b.x} ${b.y}`;
    }
    const c1y = a.y < b.y ? a.y + dy : a.y - dy;
    const c2y = a.y < b.y ? b.y - dy : b.y + dy;
    return `M ${a.x} ${a.y} C ${a.x} ${c1y}, ${b.x} ${c2y}, ${b.x} ${b.y}`;
  }

  // Build polyline with small arc jump-overs on horizontal segments when crossings occur
  const cmds: string[] = [`M ${points[0].x} ${points[0].y}`];
  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    if (Math.abs(p1.y - p2.y) < 1 && jumpCrossings.length > 0) {
      const minX = Math.min(p1.x, p2.x);
      const maxX = Math.max(p1.x, p2.x);
      const hits = jumpCrossings
        .filter((c) => Math.abs(c.y - p1.y) < 1 && c.x > minX + 10 && c.x < maxX - 10)
        .sort((a, b) => (p1.x < p2.x ? a.x - b.x : b.x - a.x));
      if (hits.length > 0) {
        const dir = p1.x < p2.x ? 1 : -1;
        for (const hit of hits) {
          const r = 6;
          cmds.push(`L ${hit.x - dir * r} ${p1.y}`);
          cmds.push(`A ${r} ${r} 0 0 ${dir > 0 ? 1 : 0} ${hit.x + dir * r} ${p1.y}`);
        }
      }
    }
    cmds.push(`L ${p2.x} ${p2.y}`);
  }
  return cmds.join(' ');
}

export function findOrthogonalCrossings(
  edgePaths: Array<{ id: string; points: Point2D[] }>
): Map<string, Point2D[]> {
  const crossingsByEdge = new Map<string, Point2D[]>();
  const hSegs: Array<{ edgeId: string; x1: number; x2: number; y: number }> = [];
  const vSegs: Array<{ edgeId: string; x: number; y1: number; y2: number }> = [];

  for (const ep of edgePaths) {
    for (let i = 0; i < ep.points.length - 1; i++) {
      const a = ep.points[i];
      const b = ep.points[i + 1];
      if (Math.abs(a.y - b.y) < 1) {
        hSegs.push({ edgeId: ep.id, x1: Math.min(a.x, b.x), x2: Math.max(a.x, b.x), y: a.y });
      } else if (Math.abs(a.x - b.x) < 1) {
        vSegs.push({ edgeId: ep.id, x: a.x, y1: Math.min(a.y, b.y), y2: Math.max(a.y, b.y) });
      }
    }
  }

  for (const h of hSegs) {
    for (const v of vSegs) {
      if (h.edgeId === v.edgeId) continue;
      if (v.x > h.x1 + 8 && v.x < h.x2 - 8 && h.y > v.y1 + 8 && h.y < v.y2 - 8) {
        const list = crossingsByEdge.get(h.edgeId) ?? [];
        list.push({ x: v.x, y: h.y });
        crossingsByEdge.set(h.edgeId, list);
      }
    }
  }
  return crossingsByEdge;
}

export function analyzeDiagramHealth(doc: DiagramDocument): HealthIssue[] {
  const issues: HealthIssue[] = [];
  const nodeById = new Map(doc.nodes.map((n) => [n.id, n]));
  const inDegree = new Map<string, number>();
  const outDegree = new Map<string, number>();

  for (const n of doc.nodes) {
    inDegree.set(n.id, 0);
    outDegree.set(n.id, 0);
    if (!n.label.trim()) {
      issues.push({
        id: `missing-label-${n.id}`,
        kind: 'missing-label',
        severity: 'warning',
        nodeIds: [n.id],
        edgeIds: [],
        messageKey: 'missingLabel',
        detail: n.id,
      });
    }
  }

  for (const e of doc.edges) {
    if (nodeById.has(e.source) && nodeById.has(e.target)) {
      outDegree.set(e.source, (outDegree.get(e.source) ?? 0) + 1);
      inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
    }
  }

  // Disconnected nodes
  if (doc.nodes.length > 1) {
    for (const n of doc.nodes) {
      const deg = (inDegree.get(n.id) ?? 0) + (outDegree.get(n.id) ?? 0);
      if (deg === 0 && !n.parentId) {
        issues.push({
          id: `disc-${n.id}`,
          kind: 'disconnected-node',
          severity: 'warning',
          nodeIds: [n.id],
          edgeIds: [],
          messageKey: 'disconnectedNode',
          detail: n.label || n.id,
        });
      }
    }
  }

  // Overlapping nodes
  for (let i = 0; i < doc.nodes.length; i++) {
    const a = doc.nodes[i];
    for (let j = i + 1; j < doc.nodes.length; j++) {
      const b = doc.nodes[j];
      const overlapX = a.x < b.x + b.width && a.x + a.width > b.x;
      const overlapY = a.y < b.y + b.height && a.y + a.height > b.y;
      if (overlapX && overlapY) {
        issues.push({
          id: `overlap-${a.id}-${b.id}`,
          kind: 'overlapping-nodes',
          severity: 'warning',
          nodeIds: [a.id, b.id],
          edgeIds: [],
          messageKey: 'overlappingNodes',
          detail: `${a.label} ↔ ${b.label}`,
        });
      }
    }
  }

  // Crossing edges check
  const edgePaths = doc.edges
    .map((e) => {
      const s = nodeById.get(e.source);
      const t = nodeById.get(e.target);
      if (!s || !t) return null;
      return { id: e.id, points: computeEdgePoints(e, s, t).points };
    })
    .filter((item): item is { id: string; points: Point2D[] } => Boolean(item));
  const crossings = findOrthogonalCrossings(edgePaths);
  if (crossings.size > 0) {
    issues.push({
      id: 'crossing-edges',
      kind: 'crossing-edges',
      severity: 'info',
      nodeIds: [],
      edgeIds: Array.from(crossings.keys()),
      messageKey: 'crossingEdges',
      detail: String(crossings.size),
    });
  }

  // Dead ends in flowcharts
  if (doc.type === 'flowchart' && doc.edges.length > 0) {
    const nonTerminals = doc.nodes.filter(
      (n) => (inDegree.get(n.id) ?? 0) > 0 && (outDegree.get(n.id) ?? 0) === 0 && n.shape !== 'terminator' && n.shape !== 'pill'
    );
    if (nonTerminals.length > 1) {
      for (const n of nonTerminals) {
        issues.push({
          id: `dead-end-${n.id}`,
          kind: 'dead-end',
          severity: 'info',
          nodeIds: [n.id],
          edgeIds: [],
          messageKey: 'deadEnd',
          detail: n.label,
        });
      }
    }
  }

  // Org chart specific checks: multiple roots, duplicates, cycles
  if (doc.type === 'orgchart') {
    const roots = doc.nodes.filter((n) => !n.parentId || !nodeById.has(n.parentId));
    if (roots.length > 1) {
      issues.push({
        id: 'org-multiple-roots',
        kind: 'multiple-roots',
        severity: 'warning',
        nodeIds: roots.map((r) => r.id),
        edgeIds: [],
        messageKey: 'multipleRoots',
        detail: String(roots.length),
      });
    }

    const labelCounts = new Map<string, string[]>();
    for (const n of doc.nodes) {
      const key = n.label.trim().toLowerCase();
      const ids = labelCounts.get(key) ?? [];
      ids.push(n.id);
      labelCounts.set(key, ids);
    }
    for (const [key, ids] of labelCounts) {
      if (ids.length > 1) {
        issues.push({
          id: `dup-${key}`,
          kind: 'duplicate-employee',
          severity: 'warning',
          nodeIds: ids,
          edgeIds: [],
          messageKey: 'duplicateEmployee',
          detail: key,
        });
      }
    }

    for (const n of doc.nodes) {
      const visited = new Set<string>([n.id]);
      let cur = n.parentId;
      while (cur && nodeById.has(cur)) {
        if (visited.has(cur)) {
          issues.push({
            id: `cycle-${n.id}`,
            kind: 'org-cycle',
            severity: 'error',
            nodeIds: [n.id, cur],
            edgeIds: [],
            messageKey: 'orgCycle',
            detail: n.label,
          });
          break;
        }
        visited.add(cur);
        cur = nodeById.get(cur)?.parentId;
      }
    }
  }

  return issues;
}
