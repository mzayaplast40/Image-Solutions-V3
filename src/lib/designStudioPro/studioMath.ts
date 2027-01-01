import { DEFAULT_CANVAS_BACKGROUND, type CanvasBackgroundConfig } from '../designStudio.ts';
import type { CanvasElement } from '../transformMath.ts';
import {
  DEFAULT_LAYER_MASK,
  type AlignMode,
  type BrandKit,
  type MagicResizePreset,
  type StudioBlendMode,
  type StudioDocument,
  type StudioImageLayer,
  type StudioLayer,
  type StudioShapeKind,
  type StudioSnapGuide,
  type StudioTextLayer,
} from './types.ts';

export function hasArabicScript(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

export function resolveTextDirection(layer: StudioTextLayer): 'rtl' | 'ltr' {
  if (layer.direction === 'rtl' || layer.direction === 'ltr') return layer.direction;
  return hasArabicScript(layer.text) ? 'rtl' : 'ltr';
}

function mapLegacyShapeKind(kind: string): StudioShapeKind {
  switch (kind) {
    case 'circle':
    case 'triangle':
    case 'star':
    case 'hexagon':
    case 'arrow':
    case 'badge':
    case 'line':
      return kind;
    default:
      return 'rect';
  }
}

/**
 * Safely migrates legacy ImageWorkbench CanvasElement[] into a StudioDocument (v2)
 * without losing any user layers, positions, styles, or order.
 */
export function migrateLegacyElementsToStudio(
  elements: CanvasElement[],
  width: number,
  height: number,
  background: CanvasBackgroundConfig,
  title = 'Design Project'
): StudioDocument {
  const safeW = Math.max(100, Math.round(width || 1080));
  const safeH = Math.max(100, Math.round(height || 1080));
  const layers: StudioLayer[] = [];

  const sorted = [...elements].sort((a, b) => a.zIndex - b.zIndex);
  sorted.forEach((el, idx) => {
    const base = {
      id: el.id || `layer-${idx + 1}`,
      name: el.nameEn || el.nameAr || `Layer ${idx + 1}`,
      visible: el.visible !== false,
      locked: Boolean(el.locked),
      opacity: typeof el.opacity === 'number' ? Math.max(0, Math.min(1, el.opacity)) : 1,
      blendMode: 'source-over' as StudioBlendMode,
      x: Number.isFinite(el.x) ? el.x : 0,
      y: Number.isFinite(el.y) ? el.y : 0,
      width: Math.max(16, Number.isFinite(el.width) ? el.width : 200),
      height: Math.max(16, Number.isFinite(el.height) ? el.height : 120),
      rotation: Number.isFinite(el.rotation) ? el.rotation : 0,
      flipH: Boolean(el.flipH),
      flipV: Boolean(el.flipV),
      zIndex: idx,
      parentId: el.groupId ?? null,
      mask: { ...DEFAULT_LAYER_MASK },
    };

    if (el.type === 'text') {
      layers.push({
        ...base,
        type: 'text',
        text: el.text,
        fontSize: el.fontSize || 42,
        fontFamily: el.fontFamily || '"IBM Plex Sans Arabic", sans-serif',
        fontWeight: el.bold ? 700 : 500,
        color: el.color || '#FFFFFF',
        bgColor: el.bgColor ?? null,
        strokeColor: null,
        strokeWidth: 0,
        shadow: Boolean(el.shadow),
        direction: 'auto',
        textAlign: 'center',
        lineHeight: 1.3,
        letterSpacing: 0,
      });
    } else if (el.type === 'shape') {
      layers.push({
        ...base,
        type: 'shape',
        shapeKind: mapLegacyShapeKind(el.shapeKind),
        fillColor: el.fillColor || '#C209C1',
        strokeColor: el.strokeColor || '#FFFFFF',
        strokeWidth: el.strokeWidth ?? 0,
        cornerRadius: el.cornerRadius ?? 12,
      });
    } else if (el.type === 'sticker') {
      layers.push({
        ...base,
        type: 'sticker',
        emoji: el.label ? '' : '✨',
        label: el.label,
        badgeColor: el.primaryColor || '#C209C1',
        textColor: el.accentColor || '#FFFFFF',
      });
    } else if (el.type === 'overlay-image') {
      layers.push({
        ...base,
        type: 'image',
        src: el.src,
        naturalWidth: el.naturalWidth || base.width,
        naturalHeight: el.naturalHeight || base.height,
      });
    } else if (el.type === 'watermark') {
      layers.push({
        ...base,
        type: 'text',
        text: el.text,
        fontSize: 32,
        fontFamily: '"IBM Plex Sans Arabic", sans-serif',
        fontWeight: 600,
        color: el.color || '#FFFFFF',
        bgColor: null,
        strokeColor: null,
        strokeWidth: 0,
        shadow: true,
        direction: 'auto',
        textAlign: 'center',
        lineHeight: 1.2,
        letterSpacing: 0,
      });
    }
  });

  return {
    schemaVersion: 2,
    id: `studio-${Date.now()}`,
    title,
    width: safeW,
    height: safeH,
    background: { ...DEFAULT_CANVAS_BACKGROUND, ...background },
    layers,
    updatedAt: Date.now(),
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/**
 * Validates and safely migrates an imported JSON project into a StudioDocument v2.
 */
export function validateAndMigrateDocument(raw: unknown): StudioDocument | null {
  if (!isRecord(raw)) return null;
  const width = Math.max(64, Math.min(8192, Number(raw.width) || 1080));
  const height = Math.max(64, Math.min(8192, Number(raw.height) || 1080));
  const rawBg = isRecord(raw.background) ? raw.background : {};
  const modeRaw = rawBg.mode;
  const mode: CanvasBackgroundConfig['mode'] =
    modeRaw === 'solid' || modeRaw === 'linear-gradient' || modeRaw === 'radial-gradient'
      ? modeRaw
      : 'transparent';

  const background: CanvasBackgroundConfig = {
    mode,
    color: typeof rawBg.color === 'string' ? rawBg.color : '#111116',
    gradientStart: typeof rawBg.gradientStart === 'string' ? rawBg.gradientStart : '#49045F',
    gradientEnd: typeof rawBg.gradientEnd === 'string' ? rawBg.gradientEnd : '#C209C1',
    gradientAngle: Number.isFinite(Number(rawBg.gradientAngle)) ? Number(rawBg.gradientAngle) : 135,
  };

  if (!Array.isArray(raw.layers)) return null;

  const layers: StudioLayer[] = [];
  raw.layers.forEach((entry, idx) => {
    if (!isRecord(entry)) return;
    const type = entry.type;
    if (type !== 'image' && type !== 'text' && type !== 'shape' && type !== 'sticker' && type !== 'group') {
      return;
    }
    const rawMask = isRecord(entry.mask) ? entry.mask : {};
    const maskShape = rawMask.shape;
    const safeMask = {
      shape:
        maskShape === 'rect' ||
        maskShape === 'rounded' ||
        maskShape === 'ellipse' ||
        maskShape === 'circle' ||
        maskShape === 'diamond'
          ? maskShape
          : 'none',
      cornerRadius: Number.isFinite(Number(rawMask.cornerRadius)) ? Number(rawMask.cornerRadius) : 24,
      insetPct: Number.isFinite(Number(rawMask.insetPct)) ? Math.max(0, Math.min(40, Number(rawMask.insetPct))) : 0,
      invert: Boolean(rawMask.invert),
    } as const;

    const base = {
      id: typeof entry.id === 'string' ? entry.id : `layer-${idx + 1}`,
      name: typeof entry.name === 'string' ? entry.name : `Layer ${idx + 1}`,
      visible: entry.visible !== false,
      locked: Boolean(entry.locked),
      opacity: Number.isFinite(Number(entry.opacity)) ? Math.max(0, Math.min(1, Number(entry.opacity))) : 1,
      blendMode: (typeof entry.blendMode === 'string' ? entry.blendMode : 'source-over') as StudioBlendMode,
      x: Number.isFinite(Number(entry.x)) ? Number(entry.x) : 0,
      y: Number.isFinite(Number(entry.y)) ? Number(entry.y) : 0,
      width: Math.max(8, Number.isFinite(Number(entry.width)) ? Number(entry.width) : 200),
      height: Math.max(8, Number.isFinite(Number(entry.height)) ? Number(entry.height) : 120),
      rotation: Number.isFinite(Number(entry.rotation)) ? Number(entry.rotation) : 0,
      flipH: Boolean(entry.flipH),
      flipV: Boolean(entry.flipV),
      zIndex: Number.isFinite(Number(entry.zIndex)) ? Number(entry.zIndex) : idx,
      parentId: typeof entry.parentId === 'string' ? entry.parentId : null,
      mask: { ...safeMask },
    };

    if (type === 'text') {
      const dir = entry.direction;
      const align = entry.textAlign;
      layers.push({
        ...base,
        type: 'text',
        text: typeof entry.text === 'string' ? entry.text : 'Text',
        fontSize: Math.max(8, Number(entry.fontSize) || 48),
        fontFamily: typeof entry.fontFamily === 'string' ? entry.fontFamily : '"IBM Plex Sans Arabic", sans-serif',
        fontWeight: Number(entry.fontWeight) || 700,
        color: typeof entry.color === 'string' ? entry.color : '#FFFFFF',
        bgColor: typeof entry.bgColor === 'string' ? entry.bgColor : null,
        strokeColor: typeof entry.strokeColor === 'string' ? entry.strokeColor : null,
        strokeWidth: Math.max(0, Number(entry.strokeWidth) || 0),
        shadow: Boolean(entry.shadow),
        direction: dir === 'rtl' || dir === 'ltr' ? dir : 'auto',
        textAlign: align === 'left' || align === 'right' || align === 'start' ? align : 'center',
        lineHeight: Math.max(0.8, Math.min(3, Number(entry.lineHeight) || 1.3)),
        letterSpacing: Number(entry.letterSpacing) || 0,
        typographyPresetId: typeof entry.typographyPresetId === 'string' ? entry.typographyPresetId : undefined,
      });
    } else if (type === 'shape') {
      layers.push({
        ...base,
        type: 'shape',
        shapeKind: mapLegacyShapeKind(typeof entry.shapeKind === 'string' ? entry.shapeKind : 'rect'),
        fillColor: typeof entry.fillColor === 'string' ? entry.fillColor : '#C209C1',
        strokeColor: typeof entry.strokeColor === 'string' ? entry.strokeColor : '#FFFFFF',
        strokeWidth: Math.max(0, Number(entry.strokeWidth) || 0),
        cornerRadius: Math.max(0, Number(entry.cornerRadius) || 0),
      });
    } else if (type === 'image' && typeof entry.src === 'string') {
      layers.push({
        ...base,
        type: 'image',
        src: entry.src,
        naturalWidth: Math.max(1, Number(entry.naturalWidth) || base.width),
        naturalHeight: Math.max(1, Number(entry.naturalHeight) || base.height),
        isBrandLogo: Boolean(entry.isBrandLogo),
      });
    } else if (type === 'sticker') {
      layers.push({
        ...base,
        type: 'sticker',
        emoji: typeof entry.emoji === 'string' ? entry.emoji : '✨',
        label: typeof entry.label === 'string' ? entry.label : undefined,
        badgeColor: typeof entry.badgeColor === 'string' ? entry.badgeColor : undefined,
        textColor: typeof entry.textColor === 'string' ? entry.textColor : undefined,
      });
    } else if (type === 'group') {
      layers.push({
        ...base,
        type: 'group',
        expanded: entry.expanded !== false,
      });
    }
  });

  return {
    schemaVersion: 2,
    id: typeof raw.id === 'string' ? raw.id : `studio-${Date.now()}`,
    title: typeof raw.title === 'string' ? raw.title : 'Imported Design',
    width,
    height,
    background,
    layers: normalizeZIndices(layers),
    updatedAt: Date.now(),
  };
}

export function normalizeZIndices(layers: StudioLayer[]): StudioLayer[] {
  return layers
    .slice()
    .sort((a, b) => a.zIndex - b.zIndex)
    .map((layer, idx) => ({ ...layer, zIndex: idx }));
}

/**
 * Reorders layers using drag-and-drop semantics inside the Layer Panel (top of panel = highest zIndex).
 */
export function reorderLayerByDrag(
  layers: StudioLayer[],
  draggedId: string,
  targetId: string,
  position: 'above' | 'below'
): StudioLayer[] {
  if (draggedId === targetId) return layers;
  const asc = normalizeZIndices(layers);
  const draggedIdx = asc.findIndex((l) => l.id === draggedId);
  if (draggedIdx < 0) return layers;

  const [dragged] = asc.splice(draggedIdx, 1);
  const targetIdx = asc.findIndex((l) => l.id === targetId);
  if (targetIdx < 0) return layers;

  const insertAt = position === 'above' ? targetIdx + 1 : targetIdx;
  asc.splice(insertAt, 0, dragged);
  return asc.map((l, idx) => ({ ...l, zIndex: idx }));
}

/**
 * Smart magnetic snapping to canvas center, canvas edges, and sibling layer edges/centers.
 */
export function computeSmartSnap(
  moving: { x: number; y: number; width: number; height: number },
  siblings: StudioLayer[],
  canvasW: number,
  canvasH: number,
  threshold = 8
): { x: number; y: number; guides: StudioSnapGuide[] } {
  let snappedX = moving.x;
  let snappedY = moving.y;
  const guides: StudioSnapGuide[] = [];

  const xTargets: Array<{ val: number; kind: 'center' | 'edge' }> = [
    { val: 0, kind: 'edge' },
    { val: canvasW / 2, kind: 'center' },
    { val: canvasW, kind: 'edge' },
  ];
  const yTargets: Array<{ val: number; kind: 'center' | 'edge' }> = [
    { val: 0, kind: 'edge' },
    { val: canvasH / 2, kind: 'center' },
    { val: canvasH, kind: 'edge' },
  ];

  for (const s of siblings) {
    if (!s.visible) continue;
    xTargets.push(
      { val: s.x, kind: 'edge' },
      { val: s.x + s.width / 2, kind: 'center' },
      { val: s.x + s.width, kind: 'edge' }
    );
    yTargets.push(
      { val: s.y, kind: 'edge' },
      { val: s.y + s.height / 2, kind: 'center' },
      { val: s.y + s.height, kind: 'edge' }
    );
  }

  let bestDx = threshold + 1;
  let bestXGuide: StudioSnapGuide | null = null;
  const movingXAnchors = [
    { offset: 0, pos: moving.x },
    { offset: moving.width / 2, pos: moving.x + moving.width / 2 },
    { offset: moving.width, pos: moving.x + moving.width },
  ];
  for (const anchor of movingXAnchors) {
    for (const target of xTargets) {
      const dist = Math.abs(anchor.pos - target.val);
      if (dist < bestDx) {
        bestDx = dist;
        snappedX = target.val - anchor.offset;
        bestXGuide = { axis: 'x', position: target.val, kind: target.kind };
      }
    }
  }
  if (bestXGuide && bestDx <= threshold) guides.push(bestXGuide);

  let bestDy = threshold + 1;
  let bestYGuide: StudioSnapGuide | null = null;
  const movingYAnchors = [
    { offset: 0, pos: moving.y },
    { offset: moving.height / 2, pos: moving.y + moving.height / 2 },
    { offset: moving.height, pos: moving.y + moving.height },
  ];
  for (const anchor of movingYAnchors) {
    for (const target of yTargets) {
      const dist = Math.abs(anchor.pos - target.val);
      if (dist < bestDy) {
        bestDy = dist;
        snappedY = target.val - anchor.offset;
        bestYGuide = { axis: 'y', position: target.val, kind: target.kind };
      }
    }
  }
  if (bestYGuide && bestDy <= threshold) guides.push(bestYGuide);

  return { x: Math.round(snappedX), y: Math.round(snappedY), guides };
}

export function alignSelectedLayers(
  layers: StudioLayer[],
  selectedIds: string[],
  mode: AlignMode,
  canvasW: number,
  canvasH: number
): StudioLayer[] {
  const idSet = new Set(selectedIds);
  const targets = layers.filter((l) => idSet.has(l.id) && !l.locked);
  if (targets.length === 0) return layers;

  const minX = targets.length > 1 ? Math.min(...targets.map((l) => l.x)) : 0;
  const maxX = targets.length > 1 ? Math.max(...targets.map((l) => l.x + l.width)) : canvasW;
  const minY = targets.length > 1 ? Math.min(...targets.map((l) => l.y)) : 0;
  const maxY = targets.length > 1 ? Math.max(...targets.map((l) => l.y + l.height)) : canvasH;

  return layers.map((l) => {
    if (!idSet.has(l.id) || l.locked) return l;
    switch (mode) {
      case 'left':
        return { ...l, x: Math.round(minX) };
      case 'center-h':
        return { ...l, x: Math.round((minX + maxX) / 2 - l.width / 2) };
      case 'right':
        return { ...l, x: Math.round(maxX - l.width) };
      case 'top':
        return { ...l, y: Math.round(minY) };
      case 'center-v':
        return { ...l, y: Math.round((minY + maxY) / 2 - l.height / 2) };
      case 'bottom':
        return { ...l, y: Math.round(maxY - l.height) };
    }
  });
}

export function distributeSelectedLayers(
  layers: StudioLayer[],
  selectedIds: string[],
  axis: 'horizontal' | 'vertical'
): StudioLayer[] {
  const idSet = new Set(selectedIds);
  const selected = layers.filter((l) => idSet.has(l.id) && !l.locked);
  if (selected.length < 3) return layers;

  const sorted = [...selected].sort((a, b) => (axis === 'horizontal' ? a.x - b.x : a.y - b.y));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  const updates = new Map<string, number>();
  if (axis === 'horizontal') {
    const start = first.x;
    const end = last.x + last.width;
    const totalW = sorted.reduce((acc, l) => acc + l.width, 0);
    const gap = (end - start - totalW) / (sorted.length - 1);
    let cursor = start;
    for (const l of sorted) {
      updates.set(l.id, Math.round(cursor));
      cursor += l.width + gap;
    }
    return layers.map((l) => (updates.has(l.id) ? { ...l, x: updates.get(l.id)! } : l));
  } else {
    const start = first.y;
    const end = last.y + last.height;
    const totalH = sorted.reduce((acc, l) => acc + l.height, 0);
    const gap = (end - start - totalH) / (sorted.length - 1);
    let cursor = start;
    for (const l of sorted) {
      updates.set(l.id, Math.round(cursor));
      cursor += l.height + gap;
    }
    return layers.map((l) => (updates.has(l.id) ? { ...l, y: updates.get(l.id)! } : l));
  }
}

/**
 * Magic Resize: auto re-layout a document onto any target social/print dimension
 * using proportional anchoring, safe-zone clamping, font re-fitting, and optional RTL mirroring.
 */
export function magicResizeDocument(
  doc: StudioDocument,
  preset: MagicResizePreset,
  mirrorRtl = false
): StudioDocument {
  const srcW = Math.max(1, doc.width);
  const srcH = Math.max(1, doc.height);
  const dstW = preset.width;
  const dstH = preset.height;

  const safeMarginX = (dstW * preset.safeMarginPct) / 100;
  const safeMarginY = (dstH * preset.safeMarginPct) / 100;
  const safeW = Math.max(100, dstW - safeMarginX * 2);
  const safeH = Math.max(100, dstH - safeMarginY * 2);

  const uniformScale = Math.min(safeW / srcW, safeH / srcH);
  const offsetX = safeMarginX + (safeW - srcW * uniformScale) / 2;
  const offsetY = safeMarginY + (safeH - srcH * uniformScale) / 2;

  const nextLayers: StudioLayer[] = doc.layers.map((layer) => {
    const cx = (layer.x + layer.width / 2) / srcW;
    const cy = (layer.y + layer.height / 2) / srcH;

    const newW = Math.max(16, Math.round(layer.width * uniformScale));
    const newH = Math.max(16, Math.round(layer.height * uniformScale));

    // Anchor relative to safe zone; blend proportional position with centered framing
    const anchoredCx = safeMarginX + (mirrorRtl ? 1 - cx : cx) * safeW;
    const anchoredCy = offsetY + cy * (srcH * uniformScale);

    const clampedX = Math.round(Math.max(safeMarginX * 0.4, Math.min(dstW - newW - safeMarginX * 0.4, anchoredCx - newW / 2)));
    const clampedY = Math.round(Math.max(safeMarginY * 0.4, Math.min(dstH - newH - safeMarginY * 0.4, anchoredCy - newH / 2)));

    if (layer.type === 'text') {
      const nextFontSize = Math.max(14, Math.min(260, Math.round(layer.fontSize * uniformScale)));
      const nextAlign =
        mirrorRtl && layer.textAlign === 'left'
          ? 'right'
          : mirrorRtl && layer.textAlign === 'right'
            ? 'left'
            : layer.textAlign;
      return {
        ...layer,
        x: Math.round(anchoredCx - newW / 2),
        y: Math.round(Math.max(safeMarginY * 0.5, Math.min(dstH - newH - safeMarginY * 0.5, anchoredCy - newH / 2))),
        width: Math.min(safeW, newW),
        height: newH,
        fontSize: nextFontSize,
        textAlign: nextAlign,
        direction: mirrorRtl ? 'rtl' : layer.direction,
      };
    }

    // Keep full-bleed background shapes covering the resized canvas
    const isFullBleed = layer.width >= srcW * 0.9 && layer.height >= srcH * 0.9;
    if (isFullBleed && (layer.type === 'shape' || layer.type === 'image')) {
      return { ...layer, x: 0, y: 0, width: dstW, height: dstH };
    }

    return {
      ...layer,
      x: Math.max(0, Math.min(dstW - 16, Number.isFinite(clampedX) ? clampedX : Math.round(offsetX))),
      y: Math.max(0, Math.min(dstH - 16, Number.isFinite(clampedY) ? clampedY : Math.round(offsetY))),
      width: newW,
      height: newH,
      rotation: mirrorRtl ? -layer.rotation : layer.rotation,
    };
  });

  return {
    ...doc,
    id: `${doc.id}-${preset.id}`,
    title: `${doc.title} — ${preset.id}`,
    width: dstW,
    height: dstH,
    layers: nextLayers,
    updatedAt: Date.now(),
  };
}

/**
 * Extracts dominant hex colors from an RGBA image buffer (e.g. a Brand Kit logo).
 */
export function extractPaletteFromRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  maxColors = 5
): string[] {
  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();
  const stride = Math.max(1, Math.floor((width * height) / 4000));

  for (let i = 0; i < width * height; i += stride) {
    const p = i * 4;
    const a = rgba[p + 3];
    if (a < 128) continue;
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    const qr = Math.round(r / 32) * 32;
    const qg = Math.round(g / 32) * 32;
    const qb = Math.round(b / 32) * 32;
    const key = `${qr}-${qg}-${qb}`;
    const prev = buckets.get(key);
    if (prev) {
      prev.count++;
      prev.r += r;
      prev.g += g;
      prev.b += b;
    } else {
      buckets.set(key, { count: 1, r, g, b });
    }
  }

  const ranked = [...buckets.values()].sort((a, b) => b.count - a.count);
  const hexColors: string[] = [];
  for (const item of ranked) {
    const r = Math.min(255, Math.round(item.r / item.count));
    const g = Math.min(255, Math.round(item.g / item.count));
    const b = Math.min(255, Math.round(item.b / item.count));
    const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`.toUpperCase();
    if (!hexColors.includes(hex)) hexColors.push(hex);
    if (hexColors.length >= maxColors) break;
  }
  return hexColors.length > 0 ? hexColors : ['#49045F', '#C209C1', '#FFFFFF', '#111116'];
}

/**
 * One-click "Apply Brand" restyle: applies Brand Kit palette, fonts, and optional logo layer.
 */
export function applyBrandToDocument(doc: StudioDocument, brand: BrandKit): StudioDocument {
  const primary = brand.palette[0] ?? '#49045F';
  const accent = brand.palette[1] ?? primary;
  const textLight = brand.palette[2] ?? '#FFFFFF';

  let hasLogo = false;
  const nextLayers: StudioLayer[] = doc.layers.map((layer) => {
    if (layer.type === 'text') {
      return {
        ...layer,
        fontFamily: layer.fontSize >= 48 ? brand.primaryFont : brand.secondaryFont,
        color: layer.bgColor ? textLight : layer.color,
      };
    }
    if (layer.type === 'shape') {
      return {
        ...layer,
        fillColor: layer.shapeKind === 'badge' || layer.shapeKind === 'star' ? accent : primary,
      };
    }
    if (layer.type === 'image' && layer.isBrandLogo && brand.logoDataUrl) {
      hasLogo = true;
      return { ...layer, src: brand.logoDataUrl };
    }
    return layer;
  });

  if (brand.logoDataUrl && !hasLogo) {
    const logoSize = Math.max(84, Math.round(Math.min(doc.width, doc.height) * 0.14));
    const logoLayer: StudioImageLayer = {
      id: `brand-logo-${Date.now()}`,
      type: 'image',
      name: `${brand.name} Logo`,
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
      x: 36,
      y: 36,
      width: logoSize,
      height: logoSize,
      rotation: 0,
      flipH: false,
      flipV: false,
      zIndex: nextLayers.length,
      parentId: null,
      mask: { ...DEFAULT_LAYER_MASK },
      src: brand.logoDataUrl,
      naturalWidth: logoSize,
      naturalHeight: logoSize,
      isBrandLogo: true,
    };
    nextLayers.push(logoLayer);
  }

  return {
    ...doc,
    background:
      doc.background.mode === 'transparent'
        ? doc.background
        : {
            ...doc.background,
            mode: 'linear-gradient',
            color: primary,
            gradientStart: primary,
            gradientEnd: accent,
          },
    layers: normalizeZIndices(nextLayers),
    updatedAt: Date.now(),
  };
}
