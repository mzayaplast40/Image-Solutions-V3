import {
  type ArrowHeadType,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramLane,
  type DiagramNode,
  type DiagramType,
  type ErdAttribute,
  type FlowDirection,
  type NodeShape,
  type ParseDiagnostic,
  type ParseResult,
  createDefaultEdgeStyle,
  createDefaultNodeStyle,
  createEmptyDiagram,
  getThemePreset,
  migrateDiagramDocument,
} from './types.ts';
import { detectTextDirection, measureLabelBox, normalizeArabicDigits } from './arabicRtlText.ts';

const READONLY_MERMAID_PREFIXES: Array<[RegExp, string]> = [
  [/^sequenceDiagram\b/i, 'sequence'],
  [/^classDiagram\b/i, 'class'],
  [/^stateDiagram(?:-v2)?\b/i, 'state'],
  [/^C4(?:Context|Container|Component|Dynamic|Deployment)\b/i, 'C4'],
  [/^architecture-beta\b/i, 'architecture'],
  [/^kanban\b/i, 'kanban'],
  [/^pie\b/i, 'pie'],
  [/^gitGraph\b/i, 'gitGraph'],
  [/^journey\b/i, 'journey'],
  [/^quadrantChart\b/i, 'quadrantChart'],
  [/^requirementDiagram\b/i, 'requirement'],
  [/^sankey-beta\b/i, 'sankey'],
];

const SHAPE_BRACKETS: Array<{ open: string; close: string; shape: NodeShape }> = [
  { open: '([', close: '])', shape: 'pill' },
  { open: '((', close: '))', shape: 'circle' },
  { open: '[(', close: ')]', shape: 'database' },
  { open: '[[', close: ']]', shape: 'subprocess' },
  { open: '{{', close: '}}', shape: 'hexagon' },
  { open: '[/', close: '/]', shape: 'data' },
  { open: '[\\', close: '\\]', shape: 'parallelogram-alt' },
  { open: '[/', close: '\\]', shape: 'trapezoid' },
  { open: '[', close: ']', shape: 'process' },
  { open: '(', close: ')', shape: 'terminator' },
  { open: '{', close: '}', shape: 'decision' },
];

function stripSurroundingQuotes(text: string): string {
  const t = text.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1);
  }
  return t;
}

function parseNodeToken(rawToken: string): { id: string; label?: string; shape?: NodeShape; hasBracketError?: boolean } {
  const token = rawToken.trim();
  if (!token) return { id: '' };

  // Handle asymmetrical callout id>Label]
  const calloutMatch = token.match(/^([A-Za-z0-9_\u0600-\u06FF-]+)>(.+)\]$/);
  if (calloutMatch) {
    return { id: calloutMatch[1], label: stripSurroundingQuotes(calloutMatch[2]), shape: 'callout' };
  }

  for (const spec of SHAPE_BRACKETS) {
    const idx = token.indexOf(spec.open);
    if (idx > 0) {
      const id = token.slice(0, idx).trim();
      if (token.endsWith(spec.close)) {
        const inner = token.slice(idx + spec.open.length, token.length - spec.close.length);
        return {
          id,
          label: stripSurroundingQuotes(inner),
          shape: spec.shape,
        };
      }
      return { id, label: token.slice(idx + spec.open.length), shape: spec.shape, hasBracketError: true };
    }
  }

  const plainIdMatch = token.match(/^([A-Za-z0-9_\u0600-\u06FF-]+)$/);
  if (plainIdMatch) {
    return { id: plainIdMatch[1] };
  }
  return { id: token.replace(/[^\w\u0600-\u06FF-]/g, '_') || 'node' };
}

interface ParsedArrowInfo {
  edgeIdxStart: number;
  edgeIdxEnd: number;
  label?: string;
  dashed: boolean;
  thick: boolean;
  arrowStart: ArrowHeadType;
  arrowEnd: ArrowHeadType;
}

function findFlowchartEdge(line: string): ParsedArrowInfo | null {
  // Support: A -->|label| B, A -. label .-> B, A -- label --> B, A ==> B, A --- B, A <--> B
  const patterns: Array<{ regex: RegExp; dashed: boolean; thick: boolean; arrowStart: ArrowHeadType; arrowEnd: ArrowHeadType }> = [
    { regex: /<-->(?:\|([^|]+)\|)?/, dashed: false, thick: false, arrowStart: 'arrow', arrowEnd: 'arrow' },
    { regex: /-\.\s*([^.\n]+?)\s*\.->/, dashed: true, thick: false, arrowStart: 'none', arrowEnd: 'arrow' },
    { regex: /-\.->(?:\|([^|]+)\|)?/, dashed: true, thick: false, arrowStart: 'none', arrowEnd: 'arrow' },
    { regex: /==>\s*(?:\|([^|]+)\|)?/, dashed: false, thick: true, arrowStart: 'none', arrowEnd: 'arrow' },
    { regex: /--\s+([^\-\n>]+?)\s+-->/, dashed: false, thick: false, arrowStart: 'none', arrowEnd: 'arrow' },
    { regex: /-->\s*(?:\|([^|]+)\|)?/, dashed: false, thick: false, arrowStart: 'none', arrowEnd: 'arrow' },
    { regex: /---\s*(?:\|([^|]+)\|)?/, dashed: false, thick: false, arrowStart: 'none', arrowEnd: 'none' },
  ];

  // Avoid matching brackets' contents as edges by tracking depth outside brackets/quotes
  let depth = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' || ch === "'") {
      inQuotes = !inQuotes;
      continue;
    }
    if (inQuotes) continue;
    if (ch === '[' || ch === '(' || ch === '{') depth++;
    else if (ch === ']' || ch === ')' || ch === '}') depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      const slice = line.slice(i);
      for (const pat of patterns) {
        const m = slice.match(new RegExp(`^(?:${pat.regex.source})`));
        if (m) {
          return {
            edgeIdxStart: i,
            edgeIdxEnd: i + m[0].length,
            label: m[1]?.trim() ? stripSurroundingQuotes(m[1].trim()) : undefined,
            dashed: pat.dashed,
            thick: pat.thick,
            arrowStart: pat.arrowStart,
            arrowEnd: pat.arrowEnd,
          };
        }
      }
    }
  }
  return null;
}

function parseStyleMap(styleSpec: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of styleSpec.split(',')) {
    const colon = part.indexOf(':');
    if (colon > 0) {
      const k = part.slice(0, colon).trim().toLowerCase();
      const v = part.slice(colon + 1).trim();
      if (k && v) out[k] = v;
    }
  }
  return out;
}

function parseMermaidFlowchart(lines: string[], themeId = 'midnight-violet'): ParseResult {
  const theme = getThemePreset(themeId);
  const diagnostics: ParseDiagnostic[] = [];
  const firstLine = lines[0]?.trim() ?? '';
  const dirMatch = firstLine.match(/^(?:flowchart|graph)\s+(TD|TB|LR|RL|BT)/i);
  const rawDir = (dirMatch?.[1]?.toUpperCase() ?? 'TD').replace('TB', 'TD') as FlowDirection;
  const fullText = lines.join('\n');
  const isRtl = detectTextDirection(fullText) === 'rtl' || rawDir === 'RL';

  const doc = createEmptyDiagram('Flowchart', 'flowchart', themeId, isRtl);
  doc.direction = rawDir;
  doc.rawCode = fullText;

  const nodeMap = new Map<string, DiagramNode>();
  const classDefs = new Map<string, Record<string, string>>();
  const lanesStack: DiagramLane[] = [];
  let laneOrder = 0;

  const ensureNode = (rawToken: string, lineNo: number): DiagramNode | null => {
    const parsed = parseNodeToken(rawToken);
    if (!parsed.id) return null;
    if (parsed.hasBracketError) {
      diagnostics.push({
        line: lineNo,
        column: 1,
        severity: 'error',
        message: `Unclosed shape bracket on node "${parsed.id}"`,
      });
    }
    const existing = nodeMap.get(parsed.id);
    const activeLane = lanesStack[lanesStack.length - 1];
    if (existing) {
      if (parsed.label) {
        existing.label = parsed.label;
        const box = measureLabelBox(parsed.label, existing.style.fontSize, existing.style.fontFamily);
        existing.width = Math.max(existing.width, box.width);
        existing.height = Math.max(existing.height, box.height);
      }
      if (parsed.shape) existing.shape = parsed.shape;
      if (activeLane && !existing.laneId) existing.laneId = activeLane.id;
      return existing;
    }

    const label = parsed.label ?? parsed.id;
    const box = measureLabelBox(label, 14);
    const node: DiagramNode = {
      id: parsed.id,
      label,
      shape: parsed.shape ?? 'process',
      x: 100 + nodeMap.size * 40,
      y: 100 + nodeMap.size * 30,
      width: box.width,
      height: box.height,
      rotation: 0,
      pinned: false,
      locked: false,
      zIndex: nodeMap.size + 1,
      layerId: 'layer-default',
      laneId: activeLane?.id,
      style: createDefaultNodeStyle(theme, box.fontFamily),
    };
    nodeMap.set(parsed.id, node);
    return node;
  };

  for (let i = 1; i < lines.length; i++) {
    const rawLine = lines[i];
    const lineNo = i + 1;
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('%%')) continue;

    // Subgraph start
    const sgMatch = trimmed.match(/^subgraph\s+(?:([A-Za-z0-9_\u0600-\u06FF-]+)\s+\[([^\]]+)\]|(.+))$/i);
    if (sgMatch) {
      const id = (sgMatch[1] || `lane-${laneOrder + 1}`).trim();
      const label = stripSurroundingQuotes((sgMatch[2] || sgMatch[3] || id).trim());
      const lane: DiagramLane = {
        id,
        label,
        orientation: doc.direction === 'LR' || doc.direction === 'RL' ? 'horizontal' : 'vertical',
        order: laneOrder++,
        x: 60,
        y: 60 + laneOrder * 180,
        width: 520,
        height: 170,
        headerColor: theme.palette[laneOrder % theme.palette.length],
        bodyColor: theme.isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.03)',
      };
      doc.lanes.push(lane);
      lanesStack.push(lane);
      continue;
    }

    if (/^end$/i.test(trimmed)) {
      lanesStack.pop();
      continue;
    }

    // classDef
    const cdMatch = trimmed.match(/^classDef\s+([A-Za-z0-9_-]+)\s+(.+)$/i);
    if (cdMatch) {
      classDefs.set(cdMatch[1], parseStyleMap(cdMatch[2]));
      continue;
    }

    // style nodeId fill:#...,stroke:#...
    const stMatch = trimmed.match(/^style\s+([A-Za-z0-9_\u0600-\u06FF-]+)\s+(.+)$/i);
    if (stMatch) {
      const node = nodeMap.get(stMatch[1]);
      const styles = parseStyleMap(stMatch[2]);
      if (node) {
        if (styles.fill) node.style.fill = styles.fill;
        if (styles.stroke) node.style.stroke = styles.stroke;
        if (styles.color) node.style.textColor = styles.color;
        if (styles['stroke-dasharray']) node.style.dashed = true;
      }
      continue;
    }

    // class A,B className
    const clsMatch = trimmed.match(/^class\s+([^\s]+)\s+([A-Za-z0-9_-]+)$/i);
    if (clsMatch) {
      const styles = classDefs.get(clsMatch[2]);
      if (styles) {
        for (const nid of clsMatch[1].split(',')) {
          const n = nodeMap.get(nid.trim());
          if (n) {
            if (styles.fill) n.style.fill = styles.fill;
            if (styles.stroke) n.style.stroke = styles.stroke;
            if (styles.color) n.style.textColor = styles.color;
          }
        }
      }
      continue;
    }

    if (/^(?:direction|linkStyle|click)\b/i.test(trimmed)) continue;

    // Edge chain: support A --> B --> C
    const cleanStmt = trimmed.replace(/;$/, '');
    let remaining = cleanStmt;
    let chained = false;
    while (true) {
      const edgeInfo = findFlowchartEdge(remaining);
      if (!edgeInfo) {
        if (!chained) {
          ensureNode(remaining, lineNo);
        }
        break;
      }
      chained = true;
      const leftStr = remaining.slice(0, edgeInfo.edgeIdxStart).trim();
      const afterEdge = remaining.slice(edgeInfo.edgeIdxEnd).trim();
      const nextEdge = findFlowchartEdge(afterEdge);
      const rightStr = nextEdge ? afterEdge.slice(0, nextEdge.edgeIdxStart).trim() : afterEdge;

      const srcNode = ensureNode(leftStr, lineNo);
      const tgtNode = ensureNode(rightStr, lineNo);
      if (!srcNode || !tgtNode) {
        diagnostics.push({
          line: lineNo,
          column: edgeInfo.edgeIdxStart + 1,
          severity: 'error',
          message: 'Expected source and target node identifiers around connector',
        });
        break;
      }

      const edge: DiagramEdge = {
        id: `edge-${doc.edges.length + 1}`,
        source: srcNode.id,
        target: tgtNode.id,
        label: edgeInfo.label,
        routing: 'orthogonal',
        waypoints: [],
        style: {
          ...createDefaultEdgeStyle(theme),
          dashed: edgeInfo.dashed,
          strokeWidth: edgeInfo.thick ? 3.5 : 2,
          arrowStart: edgeInfo.arrowStart,
          arrowEnd: edgeInfo.arrowEnd,
        },
      };
      doc.edges.push(edge);

      if (!nextEdge) break;
      remaining = afterEdge;
    }
  }

  doc.nodes = Array.from(nodeMap.values());
  return { document: doc, diagnostics, mode: 'native', fidelityWarnings: [] };
}

function parseMermaidMindmap(lines: string[], themeId = 'midnight-violet'): ParseResult {
  const theme = getThemePreset(themeId);
  const fullText = lines.join('\n');
  const isRtl = detectTextDirection(fullText) === 'rtl';
  const doc = createEmptyDiagram('Mind Map', 'mindmap', themeId, isRtl);
  doc.rawCode = fullText;

  const stack: Array<{ indent: number; nodeId: string }> = [];
  let idxCounter = 0;

  for (let i = 1; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim() || raw.trim().startsWith('%%')) continue;
    const indent = raw.search(/\S/);
    let text = raw.trim();

    // Extract optional mermaid root((Label)) or shape wrappers
    let shape: NodeShape = stack.length === 0 ? 'pill' : 'card';
    const rootMatch = text.match(/^(?:root)?\(\((.+)\)\)$/);
    if (rootMatch) {
      text = rootMatch[1];
      shape = 'circle';
    } else if (/^\[(.+)\]$/.test(text)) {
      text = text.slice(1, -1);
      shape = 'process';
    } else if (/^\((.+)\)$/.test(text)) {
      text = text.slice(1, -1);
      shape = 'terminator';
    }
    text = stripSurroundingQuotes(text);

    while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
      stack.pop();
    }

    const parent = stack[stack.length - 1];
    const id = `mm-${++idxCounter}`;
    const box = measureLabelBox(text, parent ? 13 : 16);
    const branchColor = theme.palette[idxCounter % theme.palette.length];

    const node: DiagramNode = {
      id,
      label: text,
      shape,
      x: 400,
      y: 300,
      width: box.width,
      height: box.height,
      rotation: 0,
      pinned: false,
      locked: false,
      zIndex: idxCounter,
      layerId: 'layer-default',
      parentId: parent?.nodeId,
      style: {
        ...createDefaultNodeStyle(theme, box.fontFamily),
        stroke: parent ? branchColor : theme.accent,
        fill: parent ? theme.nodeFill : theme.accent,
        textColor: parent ? theme.nodeText : '#ffffff',
        fontSize: parent ? 13 : 16,
      },
    };
    doc.nodes.push(node);

    if (parent) {
      doc.edges.push({
        id: `edge-${doc.edges.length + 1}`,
        source: parent.nodeId,
        target: id,
        routing: 'bezier',
        waypoints: [],
        style: {
          ...createDefaultEdgeStyle(theme),
          stroke: branchColor,
          arrowEnd: 'none',
        },
      });
    }

    stack.push({ indent, nodeId: id });
  }

  return { document: doc, diagnostics: [], mode: 'native', fidelityWarnings: [] };
}

function addDaysIso(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return isoDate;
  base.setUTCDate(base.getUTCDate() + Math.max(1, Math.round(days)));
  return base.toISOString().slice(0, 10);
}

function diffDaysIso(start: string, end: string): number {
  const a = new Date(`${start}T00:00:00Z`).getTime();
  const b = new Date(`${end}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 5;
  return Math.max(1, Math.round((b - a) / 86_400_000));
}

function parseDurationToken(token: string): number | null {
  const clean = normalizeArabicDigits(token).trim().toLowerCase();
  const m = clean.match(/^(\d+)\s*(d|w|h|m)$/);
  if (!m) return null;
  const val = Number(m[1]);
  if (m[2] === 'w') return val * 7;
  if (m[2] === 'm') return val * 30;
  return Math.max(1, val);
}

function parseMermaidGantt(lines: string[], themeId = 'midnight-violet'): ParseResult {
  const theme = getThemePreset(themeId);
  const fullText = lines.join('\n');
  const isRtl = detectTextDirection(fullText) === 'rtl';
  const doc = createEmptyDiagram('Project Gantt Chart', 'gantt', themeId, isRtl);
  doc.rawCode = fullText;

  let currentSection = isRtl ? 'المرحلة الأولى' : 'General';
  let lastEnd = new Date().toISOString().slice(0, 10);
  const idToEnd = new Map<string, string>();
  let idx = 0;

  for (let i = 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('%%') || /^(?:dateFormat|axisFormat|excludes|todayMarker)/i.test(trimmed)) {
      continue;
    }
    const titleM = trimmed.match(/^title\s+(.+)$/i);
    if (titleM) {
      doc.title = titleM[1].trim();
      continue;
    }
    const secM = trimmed.match(/^section\s+(.+)$/i);
    if (secM) {
      currentSection = secM[1].trim();
      continue;
    }

    const colon = trimmed.indexOf(':');
    if (colon <= 0) continue;
    const taskName = trimmed.slice(0, colon).trim();
    const params = trimmed
      .slice(colon + 1)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    let isMilestone = false;
    let isDone = false;
    let isActive = false;
    let taskId = `task_${++idx}`;
    const deps: string[] = [];
    let startIso = lastEnd;
    let endIso = addDaysIso(startIso, 5);
    let durationDays = 5;

    const remainingDates: string[] = [];
    for (const p of params) {
      const lower = p.toLowerCase();
      if (lower === 'milestone') {
        isMilestone = true;
      } else if (lower === 'done') {
        isDone = true;
      } else if (lower === 'active') {
        isActive = true;
      } else if (lower === 'crit') {
        // handled by critical path engine
      } else if (lower.startsWith('after ')) {
        const refIds = p
          .slice(6)
          .trim()
          .split(/\s+/);
        let latest = startIso;
        for (const r of refIds) {
          deps.push(r);
          const refEnd = idToEnd.get(r);
          if (refEnd && refEnd > latest) latest = refEnd;
        }
        startIso = latest;
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(normalizeArabicDigits(p))) {
        remainingDates.push(normalizeArabicDigits(p));
      } else {
        const dur = parseDurationToken(p);
        if (dur !== null) {
          durationDays = dur;
        } else if (/^[A-Za-z0-9_-]+$/.test(p)) {
          taskId = p;
        }
      }
    }

    if (remainingDates.length >= 2) {
      startIso = remainingDates[0];
      endIso = remainingDates[1];
      durationDays = diffDaysIso(startIso, endIso);
    } else if (remainingDates.length === 1) {
      startIso = remainingDates[0];
      endIso = isMilestone ? startIso : addDaysIso(startIso, durationDays);
    } else {
      endIso = isMilestone ? startIso : addDaysIso(startIso, durationDays);
    }

    lastEnd = endIso;
    idToEnd.set(taskId, endIso);

    const node: DiagramNode = {
      id: taskId,
      label: taskName,
      shape: isMilestone ? 'milestone' : 'task-bar',
      x: 160,
      y: 80 + idx * 54,
      width: Math.max(120, durationDays * 28),
      height: 36,
      rotation: 0,
      pinned: false,
      locked: false,
      zIndex: idx,
      layerId: 'layer-default',
      gantt: {
        start: startIso,
        end: endIso,
        durationDays: isMilestone ? 1 : durationDays,
        percentComplete: isDone ? 100 : isActive ? 50 : 0,
        section: currentSection,
        isMilestone,
        dependencies: deps,
      },
      style: {
        ...createDefaultNodeStyle(theme),
        fill: isMilestone ? theme.accent : theme.palette[idx % theme.palette.length],
        textColor: '#ffffff',
      },
    };
    doc.nodes.push(node);

    for (const depId of deps) {
      doc.edges.push({
        id: `edge-${doc.edges.length + 1}`,
        source: depId,
        target: taskId,
        routing: 'step',
        waypoints: [],
        style: createDefaultEdgeStyle(theme),
      });
    }
  }

  return { document: doc, diagnostics: [], mode: 'native', fidelityWarnings: [] };
}

function parseMermaidTimeline(lines: string[], themeId = 'midnight-violet'): ParseResult {
  const theme = getThemePreset(themeId);
  const fullText = lines.join('\n');
  const isRtl = detectTextDirection(fullText) === 'rtl';
  const doc = createEmptyDiagram('Timeline', 'timeline', themeId, isRtl);
  doc.direction = isRtl ? 'RL' : 'LR';
  doc.rawCode = fullText;

  let prevNodeId: string | null = null;
  let count = 0;

  for (let i = 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('%%')) continue;
    const titleM = trimmed.match(/^title\s+(.+)$/i);
    if (titleM) {
      doc.title = titleM[1].trim();
      continue;
    }
    if (/^section\s+/i.test(trimmed)) continue;

    const parts = trimmed.split(':').map((p) => p.trim()).filter(Boolean);
    if (parts.length === 0) continue;
    const period = parts[0];
    const events = parts.slice(1).join(' • ') || period;
    const label = parts.length > 1 ? `${period}\n${events}` : period;
    const id = `tl-${++count}`;
    const box = measureLabelBox(label, 13);

    doc.nodes.push({
      id,
      label,
      shape: 'card',
      x: 100 + count * 200,
      y: 220,
      width: Math.max(160, box.width),
      height: Math.max(76, box.height),
      rotation: 0,
      pinned: false,
      locked: false,
      zIndex: count,
      layerId: 'layer-default',
      style: {
        ...createDefaultNodeStyle(theme, box.fontFamily),
        stroke: theme.palette[count % theme.palette.length],
      },
    });

    if (prevNodeId) {
      doc.edges.push({
        id: `edge-${doc.edges.length + 1}`,
        source: prevNodeId,
        target: id,
        routing: 'straight',
        waypoints: [],
        style: createDefaultEdgeStyle(theme),
      });
    }
    prevNodeId = id;
  }

  return { document: doc, diagnostics: [], mode: 'native', fidelityWarnings: [] };
}

function parseMermaidErd(lines: string[], themeId = 'midnight-violet'): ParseResult {
  const theme = getThemePreset(themeId);
  const fullText = lines.join('\n');
  const isRtl = detectTextDirection(fullText) === 'rtl';
  const doc = createEmptyDiagram('Entity Relationship Diagram', 'erd', themeId, isRtl);
  doc.rawCode = fullText;

  const entityMap = new Map<string, DiagramNode>();
  let currentEntity: DiagramNode | null = null;

  const ensureEntity = (name: string): DiagramNode => {
    const clean = name.trim();
    const existing = entityMap.get(clean);
    if (existing) return existing;
    const node: DiagramNode = {
      id: clean,
      label: clean,
      shape: 'entity',
      x: 100 + entityMap.size * 240,
      y: 140,
      width: 210,
      height: 110,
      rotation: 0,
      pinned: false,
      locked: false,
      zIndex: entityMap.size + 1,
      layerId: 'layer-default',
      erdAttributes: [],
      style: createDefaultNodeStyle(theme),
    };
    entityMap.set(clean, node);
    return node;
  };

  for (let i = 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('%%')) continue;

    if (trimmed === '}' && currentEntity) {
      const attrCount = currentEntity.erdAttributes?.length ?? 0;
      currentEntity.height = Math.max(90, 44 + attrCount * 22 + 12);
      currentEntity = null;
      continue;
    }

    if (currentEntity) {
      const parts = trimmed.split(/\s+/);
      if (parts.length >= 2) {
        const attr: ErdAttribute = {
          id: `attr-${currentEntity.erdAttributes!.length + 1}`,
          dataType: parts[0],
          name: parts[1],
          key: parts[2] === 'PK' || parts[2] === 'FK' || parts[2] === 'UK' ? parts[2] : '',
        };
        currentEntity.erdAttributes!.push(attr);
      }
      continue;
    }

    const blockStart = trimmed.match(/^([A-Za-z0-9_\u0600-\u06FF-]+)\s*\{$/);
    if (blockStart) {
      currentEntity = ensureEntity(blockStart[1]);
      continue;
    }

    const relMatch = trimmed.match(
      /^([A-Za-z0-9_\u0600-\u06FF-]+)\s+([|o}{]{2}[.-]{2}[|o}{]{2})\s+([A-Za-z0-9_\u0600-\u06FF-]+)\s*(?::\s*(.+))?$/
    );
    if (relMatch) {
      const left = ensureEntity(relMatch[1]);
      const right = ensureEntity(relMatch[3]);
      const card = relMatch[2];
      doc.edges.push({
        id: `edge-${doc.edges.length + 1}`,
        source: left.id,
        target: right.id,
        label: relMatch[4] ? stripSurroundingQuotes(relMatch[4]) : card,
        routing: 'orthogonal',
        waypoints: [],
        style: {
          ...createDefaultEdgeStyle(theme),
          dashed: card.includes('..'),
          arrowStart: card.startsWith('}') ? 'crow-many' : 'crow-one',
          arrowEnd: card.endsWith('{') || card.endsWith('}') ? 'crow-many' : 'crow-one',
        },
      });
    }
  }

  doc.nodes = Array.from(entityMap.values());
  return { document: doc, diagnostics: [], mode: 'native', fidelityWarnings: [] };
}

function splitCsvRow(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function parseOrgChartCsv(rawCsv: string, themeId = 'midnight-violet'): ParseResult {
  const theme = getThemePreset(themeId);
  const lines = rawCsv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const isRtl = detectTextDirection(rawCsv) === 'rtl';
  const doc = createEmptyDiagram('Organization Chart', 'orgchart', themeId, isRtl);
  doc.rawCode = rawCsv;

  const diagnostics: ParseDiagnostic[] = [];
  if (lines.length === 0) {
    return { document: doc, diagnostics, mode: 'native', fidelityWarnings: [] };
  }

  const delimiter = lines[0].includes('\t') ? '\t' : ',';
  const headers = splitCsvRow(lines[0], delimiter).map((h) => h.toLowerCase());

  const findCol = (candidates: string[]): number =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const nameIdx = Math.max(0, findCol(['name', 'الاسم', 'employee', 'الموظف']));
  const titleIdx = findCol(['title', 'role', 'المسمى', 'المنصب', 'الوظيفة']);
  const mgrIdx = findCol(['manager', 'reports_to', 'المدير', 'المسؤول']);
  const deptIdx = findCol(['department', 'dept', 'القسم', 'الإدارة']);
  const photoIdx = findCol(['photo', 'avatar', 'الصورة']);
  const emailIdx = findCol(['email', 'البريد']);
  const matrixIdx = findCol(['matrix', 'dotted', 'مصفوفي']);

  const nameSeenCount = new Map<string, number>();
  const deptColorMap = new Map<string, string>();
  const rawRows: Array<{
    id: string;
    name: string;
    title: string;
    manager: string;
    department: string;
    photo: string;
    email: string;
    matrixMgr: string;
    lineNo: number;
  }> = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvRow(lines[i], delimiter);
    const name = cols[nameIdx] ?? '';
    if (!name) continue;
    const prevCount = nameSeenCount.get(name) ?? 0;
    nameSeenCount.set(name, prevCount + 1);
    if (prevCount > 0) {
      diagnostics.push({
        line: i + 1,
        column: 1,
        severity: 'warning',
        message: `Duplicate employee name detected: "${name}"`,
      });
    }

    const dept = deptIdx >= 0 ? cols[deptIdx] ?? '' : '';
    if (dept && !deptColorMap.has(dept)) {
      deptColorMap.set(dept, theme.palette[deptColorMap.size % theme.palette.length]);
    }

    rawRows.push({
      id: prevCount > 0 ? `${name}__${prevCount + 1}` : name,
      name,
      title: titleIdx >= 0 ? cols[titleIdx] ?? '' : '',
      manager: mgrIdx >= 0 ? cols[mgrIdx] ?? '' : '',
      department: dept,
      photo: photoIdx >= 0 ? cols[photoIdx] ?? '' : '',
      email: emailIdx >= 0 ? cols[emailIdx] ?? '' : '',
      matrixMgr: matrixIdx >= 0 ? cols[matrixIdx] ?? '' : '',
      lineNo: i + 1,
    });
  }

  const byName = new Map<string, string>();
  for (const row of rawRows) {
    if (!byName.has(row.name)) byName.set(row.name, row.id);
  }

  for (let i = 0; i < rawRows.length; i++) {
    const row = rawRows[i];
    const parentId = row.manager ? byName.get(row.manager) : undefined;
    const deptColor = row.department ? deptColorMap.get(row.department) : theme.nodeStroke;
    const displayLabel = row.title ? `${row.name}\n${row.title}` : row.name;
    const box = measureLabelBox(displayLabel, 13);

    const node: DiagramNode = {
      id: row.id,
      label: row.name,
      roleTitle: row.title || undefined,
      department: row.department || undefined,
      departmentColor: deptColor,
      photoUrl: row.photo || undefined,
      email: row.email || undefined,
      parentId,
      shape: 'card',
      x: 100 + (i % 5) * 230,
      y: 80 + Math.floor(i / 5) * 130,
      width: Math.max(196, box.width + 24),
      height: row.department ? 86 : 74,
      rotation: 0,
      pinned: false,
      locked: false,
      zIndex: i + 1,
      layerId: 'layer-default',
      style: {
        ...createDefaultNodeStyle(theme, box.fontFamily),
        stroke: deptColor ?? theme.nodeStroke,
      },
    };
    doc.nodes.push(node);

    if (parentId) {
      doc.edges.push({
        id: `edge-${doc.edges.length + 1}`,
        source: parentId,
        target: node.id,
        routing: 'step',
        waypoints: [],
        style: createDefaultEdgeStyle(theme),
      });
    }

    if (row.matrixMgr) {
      const mId = byName.get(row.matrixMgr);
      if (mId) {
        doc.edges.push({
          id: `edge-matrix-${doc.edges.length + 1}`,
          source: mId,
          target: node.id,
          routing: 'bezier',
          waypoints: [],
          isMatrix: true,
          style: {
            ...createDefaultEdgeStyle(theme),
            dashed: true,
          },
        });
      }
    }
  }

  // Detect hierarchy cycles
  const parentLookup = new Map(doc.nodes.map((n) => [n.id, n.parentId]));
  for (const n of doc.nodes) {
    const visited = new Set<string>([n.id]);
    let cur = n.parentId;
    while (cur) {
      if (visited.has(cur)) {
        diagnostics.push({
          line: 1,
          column: 1,
          severity: 'error',
          message: `Cycle detected in reporting hierarchy involving "${n.label}"`,
        });
        break;
      }
      visited.add(cur);
      cur = parentLookup.get(cur);
    }
  }

  return { document: doc, diagnostics, mode: 'native', fidelityWarnings: [] };
}

export function parseMarkdownOutlineToDiagram(rawMd: string, themeId = 'midnight-violet'): ParseResult {
  const lines = rawMd.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const converted = ['mindmap'];
  for (const raw of lines) {
    const headingMatch = raw.match(/^(#+)\s+(.+)$/);
    if (headingMatch) {
      const depth = headingMatch[1].length - 1;
      converted.push(`${'  '.repeat(depth)}${headingMatch[2].trim()}`);
      continue;
    }
    const bulletMatch = raw.match(/^(\s*)[-*+]\s+(.+)$/);
    if (bulletMatch) {
      const indentSpaces = Math.floor(bulletMatch[1].length / 2) + 1;
      converted.push(`${'  '.repeat(indentSpaces)}${bulletMatch[2].trim()}`);
      continue;
    }
    converted.push(`  ${raw.trim()}`);
  }
  const result = parseMermaidMindmap(converted, themeId);
  result.document.rawCode = rawMd;
  return result;
}

async function inflateDrawioContent(encoded: string): Promise<string> {
  const binary = atob(encoded.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream unavailable in this environment');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  await writer.write(bytes);
  await writer.close();
  const inflated = await new Response(ds.readable).text();
  return decodeURIComponent(inflated);
}

export async function parseDrawioXml(xmlText: string, themeId = 'studio-light'): Promise<ParseResult> {
  const theme = getThemePreset(themeId);
  const doc = createEmptyDiagram('Imported draw.io Diagram', 'flowchart', themeId, detectTextDirection(xmlText) === 'rtl');
  const parser = new DOMParser();
  const xml = parser.parseFromString(xmlText, 'text/xml');

  let graphModelEl = xml.querySelector('mxGraphModel');
  if (!graphModelEl) {
    const diagramEl = xml.querySelector('diagram');
    const innerText = diagramEl?.textContent?.trim();
    if (innerText) {
      const decompressed = await inflateDrawioContent(innerText);
      const innerXml = parser.parseFromString(decompressed, 'text/xml');
      graphModelEl = innerXml.querySelector('mxGraphModel');
    }
  }

  if (!graphModelEl) {
    return {
      document: doc,
      diagnostics: [{ line: 1, column: 1, severity: 'error', message: 'Invalid .drawio XML structure' }],
      mode: 'native',
      fidelityWarnings: [],
    };
  }

  const cells = Array.from(graphModelEl.querySelectorAll('mxCell'));
  const nodeIds = new Set<string>();

  for (const cell of cells) {
    const id = cell.getAttribute('id') ?? '';
    if (!id || id === '0' || id === '1') continue;
    const value = (cell.getAttribute('value') ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const styleStr = cell.getAttribute('style') ?? '';
    const isVertex = cell.getAttribute('vertex') === '1';
    const isEdge = cell.getAttribute('edge') === '1';
    const geom = cell.querySelector('mxGeometry');

    if (isVertex) {
      const x = Number(geom?.getAttribute('x') ?? 100);
      const y = Number(geom?.getAttribute('y') ?? 100);
      const width = Math.max(80, Number(geom?.getAttribute('width') ?? 160));
      const height = Math.max(44, Number(geom?.getAttribute('height') ?? 64));

      if (styleStr.includes('swimlane')) {
        doc.lanes.push({
          id,
          label: value || 'Lane',
          orientation: 'horizontal',
          order: doc.lanes.length,
          x,
          y,
          width,
          height,
          headerColor: theme.accent,
          bodyColor: theme.isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.03)',
        });
        continue;
      }

      let shape: NodeShape = 'process';
      if (styleStr.includes('rhombus')) shape = 'decision';
      else if (styleStr.includes('ellipse')) shape = 'circle';
      else if (styleStr.includes('cylinder')) shape = 'database';
      else if (styleStr.includes('cloud')) shape = 'cloud';
      else if (styleStr.includes('rounded=1')) shape = 'terminator';

      const fillMatch = styleStr.match(/fillColor=([^;]+)/);
      const strokeMatch = styleStr.match(/strokeColor=([^;]+)/);

      nodeIds.add(id);
      doc.nodes.push({
        id,
        label: value || id,
        shape,
        x,
        y,
        width,
        height,
        rotation: 0,
        pinned: true,
        locked: false,
        zIndex: doc.nodes.length + 1,
        layerId: 'layer-default',
        laneId: cell.getAttribute('parent') || undefined,
        style: {
          ...createDefaultNodeStyle(theme),
          fill: fillMatch?.[1] && fillMatch[1] !== 'none' ? fillMatch[1] : theme.nodeFill,
          stroke: strokeMatch?.[1] && strokeMatch[1] !== 'none' ? strokeMatch[1] : theme.nodeStroke,
        },
      });
    } else if (isEdge) {
      const source = cell.getAttribute('source') ?? '';
      const target = cell.getAttribute('target') ?? '';
      if (source && target) {
        doc.edges.push({
          id,
          source,
          target,
          label: value || undefined,
          routing: styleStr.includes('curved=1') ? 'bezier' : 'orthogonal',
          waypoints: [],
          style: {
            ...createDefaultEdgeStyle(theme),
            dashed: styleStr.includes('dashed=1'),
          },
        });
      }
    }
  }

  doc.rawCode = serializeDiagramToMermaid(doc).code;
  return { document: doc, diagnostics: [], mode: 'native', fidelityWarnings: [] };
}

export function tryImportDiagramFromSvg(svgText: string): DiagramDocument | null {
  const match = svgText.match(/data-diagram-studio="([^"]+)"/) ?? svgText.match(/<metadata[^>]*>([\s\S]*?)<\/metadata>/);
  if (!match) return null;
  try {
    const raw = match[1]
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
    const parsed: unknown = JSON.parse(raw);
    return migrateDiagramDocument(parsed);
  } catch {
    return null;
  }
}

export function parseInputToDiagram(rawInput: string, themeId = 'midnight-violet'): ParseResult {
  const cleaned = rawInput.trim();
  // Support fenced mermaid code blocks inside markdown
  const fenceMatch = cleaned.match(/```mermaid\s*\n([\s\S]*?)```/i);
  const source = fenceMatch ? fenceMatch[1].trim() : cleaned;
  const lines = source.split(/\r?\n/);
  const first = lines[0]?.trim() ?? '';

  if (/^(?:flowchart|graph)\b/i.test(first)) {
    return parseMermaidFlowchart(lines, themeId);
  }
  if (/^mindmap\b/i.test(first)) {
    return parseMermaidMindmap(lines, themeId);
  }
  if (/^gantt\b/i.test(first)) {
    return parseMermaidGantt(lines, themeId);
  }
  if (/^timeline\b/i.test(first)) {
    return parseMermaidTimeline(lines, themeId);
  }
  if (/^erDiagram\b/i.test(first)) {
    return parseMermaidErd(lines, themeId);
  }

  for (const [regex, kind] of READONLY_MERMAID_PREFIXES) {
    if (regex.test(first)) {
      const doc = createEmptyDiagram(`Mermaid ${kind}`, 'mermaid-readonly', themeId, detectTextDirection(source) === 'rtl');
      doc.rawCode = source;
      doc.readonlyMermaidSource = source;
      doc.readonlyMermaidKind = kind;
      return {
        document: doc,
        diagnostics: [],
        mode: 'mermaid-readonly',
        fidelityWarnings: [],
      };
    }
  }

  // Detect CSV org chart
  const firstCols = splitCsvRow(first, first.includes('\t') ? '\t' : ',').map((c) => c.toLowerCase());
  if (
    firstCols.length >= 2 &&
    firstCols.some((c) => ['name', 'الاسم', 'employee', 'manager', 'المدير'].some((k) => c.includes(k)))
  ) {
    return parseOrgChartCsv(source, themeId);
  }

  // Detect SVG metadata
  if (source.startsWith('<svg')) {
    const svgDoc = tryImportDiagramFromSvg(source);
    if (svgDoc) {
      return { document: svgDoc, diagnostics: [], mode: 'native', fidelityWarnings: [] };
    }
  }

  // Indented Markdown outline
  return parseMarkdownOutlineToDiagram(source, themeId);
}

function wrapMermaidShape(id: string, label: string, shape: NodeShape): string {
  const safe = label.replace(/"/g, "'").replace(/\n/g, ' ');
  switch (shape) {
    case 'decision':
    case 'diamond-alt':
      return `${id}{"${safe}"}`;
    case 'terminator':
      return `${id}("${safe}")`;
    case 'pill':
      return `${id}(["${safe}"])`;
    case 'circle':
      return `${id}(("${safe}"))`;
    case 'database':
    case 'cylinder':
      return `${id}[("${safe}")]`;
    case 'subprocess':
      return `${id}[["${safe}"]]`;
    case 'hexagon':
      return `${id}{{"${safe}"}}`;
    case 'data':
      return `${id}[/"${safe}"/]`;
    case 'parallelogram-alt':
      return `${id}[\\"${safe}"\\]`;
    case 'trapezoid':
      return `${id}[/"${safe}"\\]`;
    case 'callout':
      return `${id}>"${safe}"]`;
    default:
      return `${id}["${safe}"]`;
  }
}

export function serializeDiagramToMermaid(doc: DiagramDocument): { code: string; fidelityWarnings: string[] } {
  const warnings: string[] = [];
  if (doc.type === 'mermaid-readonly' && doc.readonlyMermaidSource) {
    return { code: doc.readonlyMermaidSource, fidelityWarnings: [] };
  }

  if (doc.nodes.some((n) => n.rotation !== 0 || n.pinned)) {
    warnings.push('Custom node positions, rotations, and drop shadows are simplified in Mermaid text.');
  }

  if (doc.type === 'mindmap') {
    const byParent = new Map<string, DiagramNode[]>();
    const roots = doc.nodes.filter((n) => !n.parentId);
    for (const n of doc.nodes) {
      if (!n.parentId) continue;
      const list = byParent.get(n.parentId) ?? [];
      list.push(n);
      byParent.set(n.parentId, list);
    }
    const out = ['mindmap'];
    const walk = (node: DiagramNode, depth: number) => {
      const prefix = '  '.repeat(depth + 1);
      out.push(depth === 0 ? `${prefix}root((${node.label}))` : `${prefix}${node.label}`);
      for (const child of byParent.get(node.id) ?? []) {
        walk(child, depth + 1);
      }
    };
    roots.forEach((r) => walk(r, 0));
    return { code: out.join('\n'), fidelityWarnings: warnings };
  }

  if (doc.type === 'gantt') {
    const out = ['gantt', `    title ${doc.title}`, '    dateFormat  YYYY-MM-DD'];
    const bySec = new Map<string, DiagramNode[]>();
    for (const n of doc.nodes) {
      const sec = n.gantt?.section || 'Tasks';
      const arr = bySec.get(sec) ?? [];
      arr.push(n);
      bySec.set(sec, arr);
    }
    for (const [sec, tasks] of bySec) {
      out.push(`    section ${sec}`);
      for (const t of tasks) {
        const g = t.gantt;
        const tags: string[] = [];
        if (g?.isMilestone) tags.push('milestone');
        else if ((g?.percentComplete ?? 0) >= 100) tags.push('done');
        else if ((g?.percentComplete ?? 0) > 0) tags.push('active');
        const tagPrefix = tags.length > 0 ? `${tags.join(', ')}, ` : '';
        const timing =
          g?.dependencies && g.dependencies.length > 0
            ? `after ${g.dependencies.join(' ')}, ${g.durationDays || 3}d`
            : `${g?.start ?? '2027-01-01'}, ${g?.durationDays || 5}d`;
        out.push(`    ${t.label} :${tagPrefix}${t.id}, ${timing}`);
      }
    }
    return { code: out.join('\n'), fidelityWarnings: warnings };
  }

  if (doc.type === 'timeline') {
    const out = ['timeline', `    title ${doc.title}`];
    for (const n of doc.nodes) {
      const [period, ...rest] = n.label.split('\n');
      out.push(`    ${period} : ${rest.join(' : ') || period}`);
    }
    return { code: out.join('\n'), fidelityWarnings: warnings };
  }

  if (doc.type === 'erd') {
    const out = ['erDiagram'];
    for (const n of doc.nodes) {
      if (n.erdAttributes && n.erdAttributes.length > 0) {
        out.push(`    ${n.id} {`);
        for (const attr of n.erdAttributes) {
          out.push(`        ${attr.dataType} ${attr.name}${attr.key ? ` ${attr.key}` : ''}`);
        }
        out.push('    }');
      }
    }
    for (const e of doc.edges) {
      const rel = e.style.dashed ? '||..o{' : '||--o{';
      out.push(`    ${e.source} ${rel} ${e.target} : "${e.label || 'relates'}"`);
    }
    return { code: out.join('\n'), fidelityWarnings: warnings };
  }

  // Flowchart / OrgChart
  const dir = doc.rtl && doc.direction === 'LR' ? 'RL' : doc.direction;
  const out: string[] = [`flowchart ${dir}`];
  const emittedNodes = new Set<string>();

  if (doc.lanes.length > 0) {
    for (const lane of [...doc.lanes].sort((a, b) => a.order - b.order)) {
      out.push(`    subgraph ${lane.id} ["${lane.label}"]`);
      for (const n of doc.nodes.filter((item) => item.laneId === lane.id)) {
        out.push(`        ${wrapMermaidShape(n.id, n.label, n.shape)}`);
        emittedNodes.add(n.id);
      }
      out.push('    end');
    }
  }

  for (const n of doc.nodes) {
    if (!emittedNodes.has(n.id)) {
      out.push(`    ${wrapMermaidShape(n.id, n.label, n.shape)}`);
    }
  }

  for (const e of doc.edges) {
    const arrow = e.style.dashed ? '-.->' : e.style.arrowEnd === 'none' ? '---' : '-->';
    const labelPart = e.label ? `|"${e.label.replace(/"/g, "'")}"|` : '';
    out.push(`    ${e.source} ${arrow}${labelPart} ${e.target}`);
  }

  return { code: out.join('\n'), fidelityWarnings: warnings };
}

export function serializeDiagramToOutline(doc: DiagramDocument): string {
  const byParent = new Map<string, DiagramNode[]>();
  const roots = doc.nodes.filter((n) => !n.parentId);
  for (const n of doc.nodes) {
    if (!n.parentId) continue;
    const arr = byParent.get(n.parentId) ?? [];
    arr.push(n);
    byParent.set(n.parentId, arr);
  }
  const lines: string[] = [`# ${doc.title}`];
  const walk = (node: DiagramNode, depth: number) => {
    lines.push(`${'  '.repeat(depth)}- ${node.label}`);
    for (const c of byParent.get(node.id) ?? []) {
      walk(c, depth + 1);
    }
  };
  if (roots.length > 0 && byParent.size > 0) {
    roots.forEach((r) => walk(r, 0));
  } else {
    doc.nodes.forEach((n) => lines.push(`- ${n.label}`));
  }
  return lines.join('\n');
}

export function serializeDiagramToCsv(doc: DiagramDocument): string {
  const idToLabel = new Map(doc.nodes.map((n) => [n.id, n.label]));
  if (doc.type === 'gantt') {
    const header = 'id,task,section,start,end,duration_days,percent_complete,dependencies';
    const rows = doc.nodes.map((n) => {
      const g = n.gantt;
      return [
        n.id,
        `"${n.label.replace(/"/g, '""')}"`,
        `"${(g?.section ?? '').replace(/"/g, '""')}"`,
        g?.start ?? '',
        g?.end ?? '',
        String(g?.durationDays ?? 1),
        String(g?.percentComplete ?? 0),
        `"${(g?.dependencies ?? []).join(' ')}"`,
      ].join(',');
    });
    return [header, ...rows].join('\n');
  }

  const header = 'name,title,manager,department,photo,email';
  const rows = doc.nodes.map((n) =>
    [
      `"${n.label.replace(/"/g, '""')}"`,
      `"${(n.roleTitle ?? '').replace(/"/g, '""')}"`,
      `"${(n.parentId ? idToLabel.get(n.parentId) ?? n.parentId : '').replace(/"/g, '""')}"`,
      `"${(n.department ?? '').replace(/"/g, '""')}"`,
      `"${(n.photoUrl ?? '').replace(/"/g, '""')}"`,
      `"${(n.email ?? '').replace(/"/g, '""')}"`,
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

export function serializeDiagramToDrawio(doc: DiagramDocument): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const cells: string[] = [
    '<mxCell id="0" />',
    '<mxCell id="1" parent="0" />',
  ];

  for (const n of doc.nodes) {
    const style = `rounded=${n.shape === 'terminator' ? 1 : 0};whiteSpace=wrap;html=1;fillColor=${n.style.fill};strokeColor=${n.style.stroke};fontColor=${n.style.textColor};`;
    cells.push(
      `<mxCell id="${esc(n.id)}" value="${esc(n.label)}" style="${esc(style)}" vertex="1" parent="1">` +
        `<mxGeometry x="${Math.round(n.x)}" y="${Math.round(n.y)}" width="${Math.round(n.width)}" height="${Math.round(n.height)}" as="geometry" />` +
        `</mxCell>`
    );
  }

  for (const e of doc.edges) {
    const style = `edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;strokeColor=${e.style.stroke};${e.style.dashed ? 'dashed=1;' : ''}`;
    cells.push(
      `<mxCell id="${esc(e.id)}" value="${esc(e.label ?? '')}" style="${esc(style)}" edge="1" parent="1" source="${esc(e.source)}" target="${esc(e.target)}">` +
        `<mxGeometry relative="1" as="geometry" />` +
        `</mxCell>`
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<mxfile host="diagram-studio">\n  <diagram id="${esc(doc.id)}" name="${esc(doc.title)}">\n    <mxGraphModel dx="1200" dy="800" grid="1" gridSize="10">\n      <root>\n        ${cells.join('\n        ')}\n      </root>\n    </mxGraphModel>\n  </diagram>\n</mxfile>`;
}
