import {
  type DiagramDocument,
  type DiagramNode,
  type NodeShape,
  getThemePreset,
  migrateDiagramDocument,
} from './types.ts';
import {
  detectTextDirection,
  getEmbeddedSvgFontFaceCss,
  isUrduScript,
  resolveLabelFontFamily,
  wrapTextByWordBoundaries,
} from './arabicRtlText.ts';
import {
  buildSvgEdgePath,
  computeEdgePoints,
  findOrthogonalCrossings,
  formatCalendarDate,
} from './layoutEngine.ts';

function escXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getDiagramBounds(doc: DiagramDocument, padding = 48): {
  minX: number;
  minY: number;
  width: number;
  height: number;
} {
  if (doc.nodes.length === 0 && doc.lanes.length === 0) {
    return { minX: 0, minY: 0, width: 960, height: 540 };
  }
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const l of doc.lanes) {
    minX = Math.min(minX, l.x);
    minY = Math.min(minY, l.y);
    maxX = Math.max(maxX, l.x + l.width);
    maxY = Math.max(maxY, l.y + l.height);
  }
  for (const g of doc.groups) {
    minX = Math.min(minX, g.x);
    minY = Math.min(minY, g.y);
    maxX = Math.max(maxX, g.x + g.width);
    maxY = Math.max(maxY, g.y + g.height);
  }
  for (const n of doc.nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + n.height);
  }

  return {
    minX: Math.floor(minX - padding),
    minY: Math.floor(minY - padding),
    width: Math.max(320, Math.ceil(maxX - minX + padding * 2)),
    height: Math.max(240, Math.ceil(maxY - minY + padding * 2)),
  };
}

export function renderNodeGeometrySvg(node: DiagramNode): string {
  const { x, y, width: w, height: h, shape, style } = node;
  const common = `fill="${escXml(style.fill)}" stroke="${escXml(style.stroke)}" stroke-width="${style.strokeWidth}"${
    style.dashed ? ' stroke-dasharray="6 4"' : ''
  }${style.shadow ? ' filter="url(#ds-shadow)"' : ''} fill-opacity="${style.opacity}"`;

  switch (shape as NodeShape) {
    case 'terminator':
    case 'pill':
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.round(h / 2)}" ry="${Math.round(h / 2)}" ${common} />`;
    case 'card':
    case 'entity':
    case 'icon-box':
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" ry="12" ${common} />`;
    case 'task-bar':
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" ry="8" ${common} />`;
    case 'decision':
    case 'diamond-alt': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      return `<polygon points="${cx},${y} ${x + w},${cy} ${cx},${y + h} ${x},${cy}" ${common} />`;
    }
    case 'milestone': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const r = Math.min(w, h) / 2;
      return `<polygon points="${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}" ${common} />`;
    }
    case 'circle':
    case 'connector': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      return `<ellipse cx="${cx}" cy="${cy}" rx="${w / 2}" ry="${h / 2}" ${common} />`;
    }
    case 'hexagon': {
      const dx = Math.min(22, w * 0.16);
      const cy = y + h / 2;
      return `<polygon points="${x + dx},${y} ${x + w - dx},${y} ${x + w},${cy} ${x + w - dx},${y + h} ${x + dx},${y + h} ${x},${cy}" ${common} />`;
    }
    case 'data': {
      const sk = Math.min(22, w * 0.14);
      return `<polygon points="${x + sk},${y} ${x + w},${y} ${x + w - sk},${y + h} ${x},${y + h}" ${common} />`;
    }
    case 'parallelogram-alt': {
      const sk = Math.min(22, w * 0.14);
      return `<polygon points="${x},${y} ${x + w - sk},${y} ${x + w},${y + h} ${x + sk},${y + h}" ${common} />`;
    }
    case 'trapezoid': {
      const sk = Math.min(22, w * 0.15);
      return `<polygon points="${x + sk},${y} ${x + w - sk},${y} ${x + w},${y + h} ${x},${y + h}" ${common} />`;
    }
    case 'manual-input':
      return `<polygon points="${x},${y + 14} ${x + w},${y} ${x + w},${y + h} ${x},${y + h}" ${common} />`;
    case 'delay':
      return `<path d="M ${x} ${y} L ${x + w - h / 2} ${y} A ${h / 2} ${h / 2} 0 0 1 ${x + w - h / 2} ${y + h} L ${x} ${y + h} Z" ${common} />`;
    case 'document':
      return `<path d="M ${x} ${y} H ${x + w} V ${y + h - 10} Q ${x + w * 0.75} ${y + h - 20} ${x + w / 2} ${y + h - 10} T ${x} ${y + h - 10} Z" ${common} />`;
    case 'database':
    case 'cylinder': {
      const ry = 10;
      return `<g>${`<path d="M ${x} ${y + ry} V ${y + h - ry} A ${w / 2} ${ry} 0 0 0 ${x + w} ${y + h - ry} V ${y + ry} Z" ${common} />`}<ellipse cx="${x + w / 2}" cy="${y + ry}" rx="${w / 2}" ry="${ry}" ${common} /></g>`;
    }
    case 'subprocess':
      return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" ${common} /><line x1="${x + 12}" y1="${y}" x2="${x + 12}" y2="${y + h}" stroke="${escXml(style.stroke)}" stroke-width="${style.strokeWidth}" /><line x1="${x + w - 12}" y1="${y}" x2="${x + w - 12}" y2="${y + h}" stroke="${escXml(style.stroke)}" stroke-width="${style.strokeWidth}" /></g>`;
    case 'note':
      return `<polygon points="${x},${y} ${x + w - 16},${y} ${x + w},${y + 16} ${x + w},${y + h} ${x},${y + h}" ${common} />`;
    case 'callout':
      return `<path d="M ${x} ${y} H ${x + w} V ${y + h - 12} H ${x + w * 0.6} L ${x + w * 0.5} ${y + h} L ${x + w * 0.42} ${y + h - 12} H ${x} Z" ${common} />`;
    case 'cloud':
      return `<path d="M ${x + w * 0.25} ${y + h * 0.85} C ${x + w * 0.05} ${y + h * 0.85} ${x + w * 0.05} ${y + h * 0.45} ${x + w * 0.22} ${y + h * 0.42} C ${x + w * 0.26} ${y + h * 0.12} ${x + w * 0.58} ${y + h * 0.08} ${x + w * 0.68} ${y + h * 0.34} C ${x + w * 0.92} ${y + h * 0.32} ${x + w * 0.96} ${y + h * 0.85} ${x + w * 0.72} ${y + h * 0.85} Z" ${common} />`;
    case 'actor': {
      const cx = x + w / 2;
      return `<g ${common}><circle cx="${cx}" cy="${y + 14}" r="10" /><line x1="${cx}" y1="${y + 24}" x2="${cx}" y2="${y + h - 16}" /><line x1="${cx - 16}" y1="${y + 34}" x2="${cx + 16}" y2="${y + 34}" /><line x1="${cx}" y1="${y + h - 16}" x2="${cx - 12}" y2="${y + h}" /><line x1="${cx}" y1="${y + h - 16}" x2="${cx + 12}" y2="${y + h}" /></g>`;
    }
    case 'star': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const r1 = Math.min(w, h) / 2;
      const r2 = r1 * 0.45;
      const pts: string[] = [];
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI / 5) * i - Math.PI / 2;
        const r = i % 2 === 0 ? r1 : r2;
        pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
      }
      return `<polygon points="${pts.join(' ')}" ${common} />`;
    }
    default:
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" ry="8" ${common} />`;
  }
}

function renderNodeTextSvg(node: DiagramNode): string {
  const fullLabel = node.emoji ? `${node.emoji} ${node.label}` : node.label;
  const dir = detectTextDirection(fullLabel);
  const fontFamily = resolveLabelFontFamily(fullLabel, node.style.fontFamily);
  const fontSize = node.style.fontSize;
  const urdu = isUrduScript(fullLabel);
  const lineH = Math.round(fontSize * (urdu ? 1.65 : 1.38));

  // Entity (ERD) structured table
  if (node.shape === 'entity' && node.erdAttributes) {
    const headerY = node.y + 22;
    const rows = node.erdAttributes
      .map((attr, idx) => {
        const rowY = node.y + 46 + idx * 20;
        const keyBadge = attr.key ? `[${attr.key}] ` : '';
        return `<text x="${node.x + 12}" y="${rowY}" fill="${escXml(node.style.textColor)}" font-size="12" font-family="${escXml(fontFamily)}" direction="ltr" unicode-bidi="plaintext">${escXml(keyBadge + attr.name)} : ${escXml(attr.dataType)}</text>`;
      })
      .join('');
    return `<text x="${node.x + node.width / 2}" y="${headerY}" text-anchor="middle" font-weight="700" font-size="13" fill="${escXml(node.style.textColor)}" font-family="${escXml(fontFamily)}" direction="${dir}" unicode-bidi="plaintext">${escXml(node.label)}</text><line x1="${node.x}" y1="${node.y + 30}" x2="${node.x + node.width}" y2="${node.y + 30}" stroke="${escXml(node.style.stroke)}" stroke-width="1.5" />${rows}`;
  }

  // Org chart card with role title + department bar + headcount badge
  if (node.roleTitle || node.department || node.headcountRollup !== undefined) {
    const cx = node.x + node.width / 2;
    const deptStrip = node.departmentColor
      ? `<rect x="${node.x + 1}" y="${node.y + 1}" width="${node.width - 2}" height="6" rx="4" fill="${escXml(node.departmentColor)}" />`
      : '';
    const titleSvg = `<text x="${cx}" y="${node.y + 32}" text-anchor="middle" font-weight="700" font-size="${fontSize}" fill="${escXml(node.style.textColor)}" font-family="${escXml(fontFamily)}" direction="${dir}" unicode-bidi="plaintext">${escXml(fullLabel)}</text>`;
    const roleSvg = node.roleTitle
      ? `<text x="${cx}" y="${node.y + 52}" text-anchor="middle" font-size="11.5" opacity="0.82" fill="${escXml(node.style.textColor)}" font-family="${escXml(fontFamily)}" direction="${detectTextDirection(node.roleTitle)}" unicode-bidi="plaintext">${escXml(node.roleTitle)}</text>`
      : '';
    const hcSvg =
      typeof node.headcountRollup === 'number' && node.headcountRollup > 0
        ? `<g><rect x="${node.x + node.width - 34}" y="${node.y + node.height - 20}" width="28" height="16" rx="8" fill="${escXml(node.style.stroke)}" /><text x="${node.x + node.width - 20}" y="${node.y + node.height - 8}" text-anchor="middle" font-size="10" font-weight="700" fill="#ffffff">+${node.headcountRollup}</text></g>`
        : '';
    return `${deptStrip}${titleSvg}${roleSvg}${hcSvg}`;
  }

  // Gantt bar with progress overlay & dates
  if (node.shape === 'task-bar' && node.gantt) {
    const pctW = Math.round((node.width * Math.min(100, Math.max(0, node.gantt.percentComplete))) / 100);
    const progRect =
      pctW > 0
        ? `<rect x="${node.x}" y="${node.y}" width="${pctW}" height="${node.height}" rx="8" fill="#ffffff" fill-opacity="0.22" />`
        : '';
    const critRing = node.gantt.isCritical
      ? `<rect x="${node.x - 2}" y="${node.y - 2}" width="${node.width + 4}" height="${node.height + 4}" rx="9" fill="none" stroke="#f43f5e" stroke-width="2" />`
      : '';
    return `${progRect}${critRing}<text x="${node.x + node.width / 2}" y="${node.y + node.height / 2 + 4}" text-anchor="middle" font-weight="700" font-size="12" fill="#ffffff" font-family="${escXml(fontFamily)}" direction="${dir}" unicode-bidi="plaintext">${escXml(fullLabel)}</text>`;
  }

  const lines = wrapTextByWordBoundaries(fullLabel, Math.max(80, node.width - 24), fontSize, fontFamily);
  const cx = node.x + node.width / 2;
  const totalTextH = lines.length * lineH;
  const startY = node.y + node.height / 2 - totalTextH / 2 + fontSize;
  const weight = node.richFormatting?.bold ? '700' : '600';
  const italic = node.richFormatting?.italic ? ' font-style="italic"' : '';

  const tspans = lines
    .map(
      (line, idx) =>
        `<tspan x="${cx}" dy="${idx === 0 ? 0 : lineH}">${escXml(line)}</tspan>`
    )
    .join('');

  return `<text x="${cx}" y="${startY}" text-anchor="middle" font-weight="${weight}"${italic} font-size="${fontSize}" fill="${escXml(node.style.textColor)}" font-family="${escXml(fontFamily)}" direction="${dir}" unicode-bidi="plaintext">${tspans}</text>`;
}

export function buildDiagramSvg(
  doc: DiagramDocument,
  options: { transparentBg?: boolean; embeddedFontCss?: string; includeMetadata?: boolean } = {}
): string {
  const theme = getThemePreset(doc.themeId);
  const bounds = getDiagramBounds(doc, 48);
  const nodeById = new Map(doc.nodes.map((n) => [n.id, n]));

  const visibleLayerIds = new Set(doc.layers.filter((l) => l.visible).map((l) => l.id));
  const visibleNodes = doc.nodes
    .filter((n) => visibleLayerIds.has(n.layerId))
    .sort((a, b) => a.zIndex - b.zIndex);

  const edgeComputations = doc.edges
    .map((e) => {
      const s = nodeById.get(e.source);
      const t = nodeById.get(e.target);
      if (!s || !t) return null;
      return {
        edge: e,
        ...computeEdgePoints(e, s, t, visibleNodes),
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const crossingsMap = findOrthogonalCrossings(
    edgeComputations.map((c) => ({ id: c.edge.id, points: c.points }))
  );

  const lanesSvg = [...doc.lanes]
    .sort((a, b) => a.order - b.order)
    .map((l) => {
      const hdr =
        l.orientation === 'horizontal'
          ? `<rect x="${l.x}" y="${l.y}" width="38" height="${l.height}" rx="6" fill="${escXml(l.headerColor)}" /><text x="${l.x + 19}" y="${l.y + l.height / 2}" text-anchor="middle" transform="rotate(-90 ${l.x + 19} ${l.y + l.height / 2})" fill="#ffffff" font-weight="700" font-size="13">${escXml(l.label)}</text>`
          : `<rect x="${l.x}" y="${l.y}" width="${l.width}" height="38" rx="6" fill="${escXml(l.headerColor)}" /><text x="${l.x + l.width / 2}" y="${l.y + 24}" text-anchor="middle" fill="#ffffff" font-weight="700" font-size="13">${escXml(l.label)}</text>`;
      return `<g id="lane-${escXml(l.id)}"><rect x="${l.x}" y="${l.y}" width="${l.width}" height="${l.height}" rx="8" fill="${escXml(l.bodyColor)}" stroke="${escXml(l.headerColor)}" stroke-opacity="0.45" stroke-width="1.5" />${hdr}</g>`;
    })
    .join('\n');

  const ganttDatesBanner =
    doc.type === 'gantt' && doc.nodes.length > 0
      ? doc.nodes
          .slice(0, 12)
          .map((n) => {
            if (!n.gantt) return '';
            const label = formatCalendarDate(n.gantt.start, doc.ganttConfig.calendar, doc.rtl ? 'ar' : 'en');
            return `<text x="${n.x}" y="${n.y - 6}" font-size="10" fill="${escXml(theme.edgeText)}" opacity="0.78" direction="${doc.rtl ? 'rtl' : 'ltr'}" unicode-bidi="plaintext">${escXml(label)}</text>`;
          })
          .join('\n')
      : '';

  const edgesSvg = edgeComputations
    .map(({ edge, points, labelPoint }) => {
      const pathD = buildSvgEdgePath(edge, points, crossingsMap.get(edge.id) ?? []);
      const dash = edge.style.dashed ? ' stroke-dasharray="7 5"' : edge.style.dotted ? ' stroke-dasharray="2 4"' : '';
      const markerEnd =
        edge.style.arrowEnd !== 'none'
          ? ` marker-end="url(#ds-arrow-${escXml(edge.style.stroke.replace('#', ''))})"`
          : '';
      const markerStart =
        edge.style.arrowStart !== 'none'
          ? ` marker-start="url(#ds-arrow-${escXml(edge.style.stroke.replace('#', ''))})"`
          : '';
      const labelSvg = edge.label
        ? `<g><rect x="${labelPoint.x - Math.max(24, edge.label.length * 4.5)}" y="${labelPoint.y - 12}" width="${Math.max(48, edge.label.length * 9)}" height="22" rx="6" fill="${escXml(edge.style.knockoutBg)}" stroke="${escXml(edge.style.stroke)}" stroke-opacity="0.3" /><text x="${labelPoint.x}" y="${labelPoint.y + 4}" text-anchor="middle" font-size="12" font-weight="600" fill="${escXml(edge.style.textColor)}" direction="${detectTextDirection(edge.label)}" unicode-bidi="plaintext">${escXml(edge.label)}</text></g>`
        : '';
      return `<g id="edge-${escXml(edge.id)}"><path d="${pathD}" fill="none" stroke="${escXml(edge.style.stroke)}" stroke-width="${edge.style.strokeWidth}"${dash}${markerStart}${markerEnd} />${labelSvg}</g>`;
    })
    .join('\n');

  const uniqueEdgeColors = Array.from(new Set(doc.edges.map((e) => e.style.stroke)));
  const markerDefs = uniqueEdgeColors
    .map((hex) => {
      const id = `ds-arrow-${escXml(hex.replace('#', ''))}`;
      return `<marker id="${id}" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto-start-reverse"><path d="M 0 1 L 9 5 L 0 9 z" fill="${escXml(hex)}" /></marker>`;
    })
    .join('\n');

  const nodesSvg = visibleNodes
    .map((n) => {
      const rot = n.rotation
        ? ` transform="rotate(${n.rotation} ${n.x + n.width / 2} ${n.y + n.height / 2})"`
        : '';
      return `<g id="node-${escXml(n.id)}"${rot}>${renderNodeGeometrySvg(n)}${renderNodeTextSvg(n)}</g>`;
    })
    .join('\n');

  const metaTag =
    options.includeMetadata !== false
      ? `<metadata data-diagram-studio="${escXml(JSON.stringify(doc))}"></metadata>`
      : '';

  const fontStyle = options.embeddedFontCss ? `<style>${options.embeddedFontCss}</style>` : '';
  const bgRect = options.transparentBg
    ? ''
    : `<rect x="${bounds.minX}" y="${bounds.minY}" width="${bounds.width}" height="${bounds.height}" fill="${escXml(theme.canvasBg)}" />`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}" width="${bounds.width}" height="${bounds.height}">
${metaTag}
<defs>
${fontStyle}
<filter id="ds-shadow" x="-10%" y="-10%" width="125%" height="130%">
  <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#000000" flood-opacity="0.22" />
</filter>
${markerDefs}
</defs>
${bgRect}
${lanesSvg}
${ganttDatesBanner}
${edgesSvg}
${nodesSvg}
</svg>`;
}

export async function exportDiagramPng(
  doc: DiagramDocument,
  options: { scale?: 1 | 2 | 3 | 4; transparentBg?: boolean; padding?: number } = {}
): Promise<Blob> {
  const scale = options.scale ?? 2;
  const embeddedFontCss = await getEmbeddedSvgFontFaceCss();
  const svgStr = buildDiagramSvg(doc, {
    transparentBg: options.transparentBg,
    embeddedFontCss,
    includeMetadata: false,
  });

  const bounds = getDiagramBounds(doc, options.padding ?? 48);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to rasterize diagram SVG'));
      el.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bounds.width * scale);
    canvas.height = Math.round(bounds.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, bounds.width, bounds.height);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('PNG encoding failed'));
      }, 'image/png');
    });
    return pngBlob;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

export type PdfPagePreset = 'A4' | 'A3' | 'Letter' | 'Tabloid';

const PDF_PAGE_DIMENSIONS: Record<PdfPagePreset, [number, number]> = {
  A4: [595.28, 841.89],
  A3: [841.89, 1190.55],
  Letter: [612, 792],
  Tabloid: [792, 1224],
};

export async function exportDiagramPdf(
  doc: DiagramDocument,
  options: {
    pageSize?: PdfPagePreset;
    orientation?: 'portrait' | 'landscape' | 'auto';
    marginPt?: number;
    mode?: 'fit' | 'tile';
  } = {}
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('@cantoo/pdf-lib');
  const pngBlob = await exportDiagramPng(doc, { scale: 2, transparentBg: false });
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

  const pdf = await PDFDocument.create();
  pdf.setTitle(doc.title);
  pdf.setCreator('Diagram Studio');

  const pngImage = await pdf.embedPng(pngBytes);
  const imgW = pngImage.width;
  const imgH = pngImage.height;

  const baseSize = PDF_PAGE_DIMENSIONS[options.pageSize ?? 'A4'];
  const isLandscape =
    options.orientation === 'landscape' ||
    (options.orientation !== 'portrait' && imgW >= imgH);
  const pageW = isLandscape ? baseSize[1] : baseSize[0];
  const pageH = isLandscape ? baseSize[0] : baseSize[1];
  const margin = options.marginPt ?? 32;
  const printableW = pageW - margin * 2;
  const printableH = pageH - margin * 2;
  const font = await pdf.embedFont(StandardFonts.Helvetica);

  if (options.mode === 'tile') {
    const scale = 0.5; // crisp 144 DPI target
    const scaledW = imgW * scale;
    const scaledH = imgH * scale;
    const cols = Math.max(1, Math.ceil(scaledW / printableW));
    const rows = Math.max(1, Math.ceil(scaledH / printableH));
    const totalPages = cols * rows;
    let pageNum = 0;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        pageNum++;
        const page = pdf.addPage([pageW, pageH]);
        const offsetX = margin - c * printableW;
        const offsetY = pageH - margin - scaledH + r * printableH;
        page.drawImage(pngImage, {
          x: offsetX,
          y: offsetY,
          width: scaledW,
          height: scaledH,
        });
        // Crop marks + page number
        const markLen = 10;
        const markColor = rgb(0.5, 0.5, 0.5);
        page.drawLine({ start: { x: margin - markLen, y: margin }, end: { x: margin, y: margin }, thickness: 0.6, color: markColor });
        page.drawLine({ start: { x: pageW - margin, y: margin }, end: { x: pageW - margin + markLen, y: margin }, thickness: 0.6, color: markColor });
        page.drawLine({ start: { x: margin - markLen, y: pageH - margin }, end: { x: margin, y: pageH - margin }, thickness: 0.6, color: markColor });
        page.drawLine({ start: { x: pageW - margin, y: pageH - margin }, end: { x: pageW - margin + markLen, y: pageH - margin }, thickness: 0.6, color: markColor });
        page.drawText(`${pageNum} / ${totalPages}`, {
          x: pageW - margin - 40,
          y: 12,
          size: 8,
          font,
          color: markColor,
        });
      }
    }
  } else {
    const page = pdf.addPage([pageW, pageH]);
    const ratio = Math.min(printableW / imgW, printableH / imgH);
    const drawW = imgW * ratio;
    const drawH = imgH * ratio;
    page.drawImage(pngImage, {
      x: margin + (printableW - drawW) / 2,
      y: margin + (printableH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }

  return pdf.save();
}

export function buildStandaloneHtmlViewer(doc: DiagramDocument, rtlUi = false): string {
  const theme = getThemePreset(doc.themeId);
  const svgStr = buildDiagramSvg(doc, { includeMetadata: false });
  const nodesMeta = doc.nodes.map((n) => ({
    id: n.id,
    label: n.label,
    notes: n.notes ?? '',
    role: n.roleTitle ?? '',
    dept: n.department ?? '',
    x: n.x,
    y: n.y,
  }));

  return `<!DOCTYPE html>
<html lang="${rtlUi ? 'ar' : 'en'}" dir="${rtlUi ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escXml(doc.title)}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: ${theme.canvasBg}; color: ${theme.nodeText}; height: 100vh; display: flex; flex-direction: column; overflow: hidden; }
  body.light { background: #f8fafc; color: #0f172a; }
  header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 16px; border-bottom: 1px solid rgba(128,128,128,0.25); background: rgba(15,23,42,0.75); color: #fff; backdrop-filter: blur(8px); }
  .controls { display: flex; align-items: center; gap: 6px; }
  button, input { border-radius: 8px; border: 1px solid rgba(255,255,255,0.2); background: rgba(255,255,255,0.1); color: #fff; padding: 6px 10px; font-size: 12px; cursor: pointer; }
  input { cursor: text; min-width: 170px; }
  #viewport { flex: 1; position: relative; overflow: hidden; cursor: grab; }
  #stage { transform-origin: 0 0; position: absolute; inset: 0; }
  #tooltip { position: fixed; bottom: 16px; inset-inline-start: 16px; max-width: 320px; background: rgba(9,9,11,0.92); color: #fff; padding: 10px 14px; border-radius: 10px; font-size: 12px; display: none; border: 1px solid rgba(255,255,255,0.15); }
  @media print { header, #tooltip { display: none !important; } #viewport { overflow: visible; } }
</style>
</head>
<body>
<header>
  <strong>${escXml(doc.title)}</strong>
  <div class="controls">
    <input id="searchBox" type="search" placeholder="${rtlUi ? 'بحث داخل المخطط...' : 'Search nodes...'}" />
    <button id="zoomOut">-</button>
    <button id="zoomReset">100%</button>
    <button id="zoomIn">+</button>
    <button id="themeBtn">${rtlUi ? 'تبديل الإضاءة' : 'Theme'}</button>
    <button onclick="window.print()">${rtlUi ? 'طباعة' : 'Print'}</button>
  </div>
</header>
<div id="viewport">
  <div id="stage">${svgStr}</div>
</div>
<div id="tooltip"></div>
<script>
(function(){
  var stage = document.getElementById('stage');
  var vp = document.getElementById('viewport');
  var tip = document.getElementById('tooltip');
  var nodes = ${JSON.stringify(nodesMeta)};
  var scale = 1, tx = 20, ty = 20, dragging = false, sx = 0, sy = 0;
  function apply(){ stage.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')'; }
  apply();
  vp.addEventListener('pointerdown', function(e){ dragging = true; sx = e.clientX - tx; sy = e.clientY - ty; });
  window.addEventListener('pointermove', function(e){ if(!dragging) return; tx = e.clientX - sx; ty = e.clientY - sy; apply(); });
  window.addEventListener('pointerup', function(){ dragging = false; });
  vp.addEventListener('wheel', function(e){ e.preventDefault(); scale = Math.min(4, Math.max(0.2, scale * (e.deltaY < 0 ? 1.1 : 0.9))); apply(); }, { passive: false });
  document.getElementById('zoomIn').onclick = function(){ scale = Math.min(4, scale * 1.2); apply(); };
  document.getElementById('zoomOut').onclick = function(){ scale = Math.max(0.2, scale * 0.8); apply(); };
  document.getElementById('zoomReset').onclick = function(){ scale = 1; tx = 20; ty = 20; apply(); };
  document.getElementById('themeBtn').onclick = function(){ document.body.classList.toggle('light'); };
  document.getElementById('searchBox').addEventListener('input', function(e){
    var q = e.target.value.trim().toLowerCase();
    nodes.forEach(function(n){
      var el = document.getElementById('node-' + n.id);
      if(!el) return;
      var match = !q || n.label.toLowerCase().indexOf(q) >= 0;
      el.style.opacity = match ? '1' : '0.25';
    });
  });
  nodes.forEach(function(n){
    var el = document.getElementById('node-' + n.id);
    if(!el) return;
    el.addEventListener('mouseenter', function(){
      if(!n.notes && !n.role && !n.dept) return;
      tip.style.display = 'block';
      tip.textContent = [n.label, n.role, n.dept, n.notes].filter(Boolean).join(' — ');
    });
    el.addEventListener('mouseleave', function(){ tip.style.display = 'none'; });
  });
})();
</script>
</body>
</html>`;
}

export async function encodeDiagramToShareUrl(doc: DiagramDocument): Promise<{
  url: string;
  byteLength: number;
  exceedsRecommendedLimit: boolean;
}> {
  const json = JSON.stringify(doc);
  let encoded = '';
  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    await writer.write(new TextEncoder().encode(json));
    await writer.close();
    const compressed = new Uint8Array(await new Response(cs.readable).arrayBuffer());
    let bin = '';
    for (let i = 0; i < compressed.length; i++) bin += String.fromCharCode(compressed[i]);
    encoded = `z:${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
  } else {
    encoded = `j:${btoa(unescape(encodeURIComponent(json)))}`;
  }
  const baseUrl = typeof window !== 'undefined' ? window.location.href.split('#')[0] : '';
  const url = `${baseUrl}#d=${encoded}`;
  return {
    url,
    byteLength: encoded.length,
    exceedsRecommendedLimit: encoded.length > 8000,
  };
}

export async function decodeDiagramFromHash(hash: string): Promise<DiagramDocument | null> {
  const m = hash.match(/d=([^&]+)/);
  if (!m) return null;
  const payload = decodeURIComponent(m[1]);
  try {
    if (payload.startsWith('z:') && typeof DecompressionStream !== 'undefined') {
      const b64 = payload.slice(2).replace(/-/g, '+').replace(/_/g, '/');
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      await writer.write(bytes);
      await writer.close();
      const text = await new Response(ds.readable).text();
      return migrateDiagramDocument(JSON.parse(text));
    }
    if (payload.startsWith('j:')) {
      const text = decodeURIComponent(escape(atob(payload.slice(2))));
      return migrateDiagramDocument(JSON.parse(text));
    }
  } catch {
    return null;
  }
  return null;
}
