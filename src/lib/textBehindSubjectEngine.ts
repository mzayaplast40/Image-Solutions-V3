import {
  applyMatteAndDecontaminate,
  DEFAULT_BG_REMOVER_SETTINGS,
  segmentForegroundMask,
  type BgRemoverSettings,
  type SegmentationResult,
} from './aiBgRemoverEngine.ts';

export type TextFillMode = 'solid' | 'gradient';
export type TextLayerPlacement = 'behind' | 'front';
export type TextDirectionMode = 'auto' | 'rtl' | 'ltr';
export type TextExportFormat = 'image/png' | 'image/jpeg' | 'image/webp';

export interface FontPreset {
  id: string;
  label: string;
  family: string;
  script: 'arabic' | 'latin';
  bundledLocal?: boolean;
  defaultWeight: number;
}

export const TEXT_BEHIND_FONT_PRESETS: FontPreset[] = [
  {
    id: 'ibm-plex-arabic',
    label: 'IBM Plex Sans Arabic',
    family: '"IBM Plex Sans Arabic", sans-serif',
    script: 'arabic',
    bundledLocal: true,
    defaultWeight: 700,
  },
  {
    id: 'cairo',
    label: 'Cairo',
    family: '"Cairo", "IBM Plex Sans Arabic", sans-serif',
    script: 'arabic',
    defaultWeight: 800,
  },
  {
    id: 'changa',
    label: 'Changa',
    family: '"Changa", "IBM Plex Sans Arabic", sans-serif',
    script: 'arabic',
    defaultWeight: 700,
  },
  {
    id: 'almarai',
    label: 'Almarai',
    family: '"Almarai", "IBM Plex Sans Arabic", sans-serif',
    script: 'arabic',
    defaultWeight: 800,
  },
  {
    id: 'tajawal',
    label: 'Tajawal',
    family: '"Tajawal", "IBM Plex Sans Arabic", sans-serif',
    script: 'arabic',
    defaultWeight: 700,
  },
  {
    id: 'amiri',
    label: 'Amiri (Naskh)',
    family: '"Amiri", "IBM Plex Sans Arabic", serif',
    script: 'arabic',
    defaultWeight: 700,
  },
  {
    id: 'aref-ruqaa',
    label: 'Aref Ruqaa',
    family: '"Aref Ruqaa", "IBM Plex Sans Arabic", serif',
    script: 'arabic',
    defaultWeight: 700,
  },
  {
    id: 'noto-arabic',
    label: 'Noto Sans Arabic',
    family: '"Noto Sans Arabic", "IBM Plex Sans Arabic", sans-serif',
    script: 'arabic',
    defaultWeight: 700,
  },
  {
    id: 'plus-jakarta',
    label: 'Plus Jakarta Sans',
    family: '"Plus Jakarta Sans", sans-serif',
    script: 'latin',
    defaultWeight: 800,
  },
  {
    id: 'oswald',
    label: 'Oswald (Condensed)',
    family: '"Oswald", sans-serif',
    script: 'latin',
    defaultWeight: 700,
  },
  {
    id: 'playfair',
    label: 'Playfair Display',
    family: '"Playfair Display", serif',
    script: 'latin',
    defaultWeight: 800,
  },
  {
    id: 'inter',
    label: 'Inter',
    family: '"Inter", sans-serif',
    script: 'latin',
    defaultWeight: 800,
  },
  {
    id: 'caveat',
    label: 'Caveat (Hand)',
    family: '"Caveat", cursive',
    script: 'latin',
    defaultWeight: 700,
  },
  {
    id: 'dancing-script',
    label: 'Dancing Script',
    family: '"Dancing Script", cursive',
    script: 'latin',
    defaultWeight: 700,
  },
  {
    id: 'great-vibes',
    label: 'Great Vibes',
    family: '"Great Vibes", cursive',
    script: 'latin',
    defaultWeight: 400,
  },
  {
    id: 'jetbrains-mono',
    label: 'JetBrains Mono',
    family: '"JetBrains Mono", monospace',
    script: 'latin',
    defaultWeight: 700,
  },
];

export const TEXT_BEHIND_BLEND_MODES: Array<{
  value: GlobalCompositeOperation;
  label: string;
}> = [
  { value: 'source-over', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'soft-light', label: 'Soft Light' },
  { value: 'hard-light', label: 'Hard Light' },
  { value: 'difference', label: 'Difference' },
  { value: 'exclusion', label: 'Exclusion' },
];

export interface TextLayer {
  id: string;
  text: string;
  /** Normalized horizontal center position (0..1 of canvas width). */
  x: number;
  /** Normalized vertical center position (0..1 of canvas height). */
  y: number;
  /** Rotation in degrees (-180..180). */
  rotation: number;
  /** Uniform scale factor (0.25..4). */
  scale: number;
  /** Reference font size in px at a 1000px-wide canvas. */
  fontSize: number;
  fontFamily: string;
  fontWeight: number;
  fillMode: TextFillMode;
  color: string;
  gradientStart: string;
  gradientEnd: string;
  gradientAngle: number;
  opacity: number; // 0..1
  /** Letter spacing in px at a 1000px-wide canvas. */
  letterSpacing: number;
  blendMode: GlobalCompositeOperation;
  placement: TextLayerPlacement;
  direction: TextDirectionMode;
  align: 'center' | 'left' | 'right';
  outlineEnabled: boolean;
  outlineColor: string;
  outlineWidth: number;
  shadowEnabled: boolean;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  glowEnabled: boolean;
  glowColor: string;
  glowBlur: number;
  visible: boolean;
}

export interface TextLayerBounds {
  cx: number;
  cy: number;
  width: number;
  height: number;
  rotationRad: number;
}

/** Detect native script direction for Arabic, Urdu, Persian, Hebrew, etc. */
export function detectTextDirection(text: string): 'rtl' | 'ltr' {
  const rtlRegex = /[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]/;
  const ltrRegex = /[A-Za-z\u00C0-\u024F\u0400-\u04FF]/;
  for (const ch of text) {
    if (rtlRegex.test(ch)) return 'rtl';
    if (ltrRegex.test(ch)) return 'ltr';
  }
  return 'ltr';
}

export function resolveTextDirection(layer: Pick<TextLayer, 'direction' | 'text'>): 'rtl' | 'ltr' {
  if (layer.direction === 'rtl' || layer.direction === 'ltr') return layer.direction;
  return detectTextDirection(layer.text);
}

export function createDefaultTextLayer(
  index: number,
  options: { isRtl: boolean; text?: string }
): TextLayer {
  const isFirst = index === 0;
  const defaultText =
    options.text ??
    (options.isRtl ? (isFirst ? 'أناقة بلا حدود' : 'إصدار خاص') : isFirst ? 'BEYOND' : 'STUDIO');
  const defaultFont = options.isRtl
    ? TEXT_BEHIND_FONT_PRESETS[0].family
    : TEXT_BEHIND_FONT_PRESETS[8].family;

  return {
    id: `layer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text: defaultText,
    x: 0.5,
    y: isFirst ? 0.34 : 0.62,
    rotation: 0,
    scale: 1,
    fontSize: isFirst ? 156 : 96,
    fontFamily: defaultFont,
    fontWeight: 800,
    fillMode: isFirst ? 'gradient' : 'solid',
    color: '#FFFFFF',
    gradientStart: '#FFFFFF',
    gradientEnd: '#C4B5FD',
    gradientAngle: 135,
    opacity: 0.96,
    letterSpacing: 0,
    blendMode: 'source-over',
    placement: isFirst ? 'behind' : 'front',
    direction: 'auto',
    align: 'center',
    outlineEnabled: false,
    outlineColor: '#0F172A',
    outlineWidth: 4,
    shadowEnabled: true,
    shadowColor: 'rgba(15, 23, 42, 0.5)',
    shadowBlur: 24,
    shadowOffsetX: 0,
    shadowOffsetY: 10,
    glowEnabled: false,
    glowColor: '#A855F7',
    glowBlur: 28,
    visible: true,
  };
}

/** Reuses the existing AI background remover segmentation module directly. */
export function computeSubjectMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  settings: BgRemoverSettings = DEFAULT_BG_REMOVER_SETTINGS
): SegmentationResult {
  return segmentForegroundMask(rgba, width, height, settings);
}

/**
 * Separable box blur on a 0..255 alpha buffer for instant mask feathering
 * without re-running full segmentation.
 */
export function featherAlphaMask(
  alpha: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number
): Uint8ClampedArray<ArrayBuffer> {
  const r = Math.max(0, Math.min(18, Math.round(radius)));
  if (r === 0) {
    const out = new Uint8ClampedArray(new ArrayBuffer(alpha.length));
    out.set(alpha);
    return out;
  }

  const temp = new Float32Array(width * height);
  const out = new Uint8ClampedArray(new ArrayBuffer(width * height));
  const win = r * 2 + 1;

  for (let y = 0; y < height; y++) {
    let sum = 0;
    const row = y * width;
    for (let x = -r; x <= r; x++) {
      const cx = Math.max(0, Math.min(width - 1, x));
      sum += alpha[row + cx];
    }
    for (let x = 0; x < width; x++) {
      temp[row + x] = sum / win;
      const outX = Math.max(0, Math.min(width - 1, x - r));
      const inX = Math.max(0, Math.min(width - 1, x + r + 1));
      sum += alpha[row + inX] - alpha[row + outX];
    }
  }

  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) {
      const cy = Math.max(0, Math.min(height - 1, y));
      sum += temp[cy * width + x];
    }
    for (let y = 0; y < height; y++) {
      out[y * width + x] = Math.round(sum / win);
      const outY = Math.max(0, Math.min(height - 1, y - r));
      const inY = Math.max(0, Math.min(height - 1, y + r + 1));
      sum += temp[inY * width + x] - temp[outY * width + x];
    }
  }

  return out;
}

/** Paint a circular manual refine brush stroke onto the cached user override mask. */
export function applyMaskBrushStroke(
  userMask: Int8Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  value: -1 | 0 | 1
): void {
  const r = Math.max(1, Math.round(radius));
  const rSq = r * r;
  const minX = Math.max(0, Math.floor(cx - r));
  const maxX = Math.min(width - 1, Math.ceil(cx + r));
  const minY = Math.max(0, Math.floor(cy - r));
  const maxY = Math.min(height - 1, Math.ceil(cy + r));

  for (let y = minY; y <= maxY; y++) {
    const dy = y - cy;
    const row = y * width;
    for (let x = minX; x <= maxX; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy <= rSq) {
        userMask[row + x] = value;
      }
    }
  }
}

/** Build the refined RGBA subject cutout ImageData by reusing `applyMatteAndDecontaminate`. */
export function buildRefinedCutoutRgba(
  srcRgba: Uint8ClampedArray,
  baseAlpha: Uint8ClampedArray,
  userMask: Int8Array | null,
  width: number,
  height: number,
  featherPx: number,
  dehaloPercent: number
): Uint8ClampedArray<ArrayBuffer> {
  const feathered = featherPx > 0 ? featherAlphaMask(baseAlpha, width, height, featherPx) : baseAlpha;
  return applyMatteAndDecontaminate(srcRgba, feathered, userMask, width, height, dehaloPercent);
}

/** Draw a single text layer onto a 2D Canvas context with full bidi, gradients, outline, shadow & glow. */
export function drawSingleTextLayer(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  width: number,
  height: number
): TextLayerBounds {
  const refScale = Math.max(0.2, width / 1000);
  const effectiveFontSize = Math.max(10, layer.fontSize * refScale * layer.scale);
  const lines = (layer.text || ' ').split(/\r?\n/);
  const lineHeight = effectiveFontSize * 1.18;
  const totalHeight = lineHeight * lines.length;
  const cx = layer.x * width;
  const cy = layer.y * height;
  const rotationRad = (layer.rotation * Math.PI) / 180;
  const dir = resolveTextDirection(layer);

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
  ctx.globalCompositeOperation = layer.blendMode;
  ctx.translate(cx, cy);
  ctx.rotate(rotationRad);
  ctx.font = `${layer.fontWeight} ${effectiveFontSize}px ${layer.fontFamily}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = layer.align;

  // Native bidi shaping for Arabic, Urdu, Hebrew, etc.
  if ('direction' in ctx) {
    (ctx as CanvasRenderingContext2D & { direction: string }).direction = dir;
  }

  // Apply letterSpacing if supported (keeps connected Arabic/Urdu clean when 0)
  const scaledSpacing = layer.letterSpacing * refScale * layer.scale;
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${scaledSpacing}px`;
  }

  let maxLineWidth = 0;
  for (const line of lines) {
    const measured = ctx.measureText(line).width;
    if (measured > maxLineWidth) maxLineWidth = measured;
  }

  const startY = -totalHeight / 2 + lineHeight / 2;

  // Build fill style (solid or linear gradient across layer bounding box)
  let fillStyle: string | CanvasGradient = layer.color;
  if (layer.fillMode === 'gradient') {
    const angleRad = (layer.gradientAngle * Math.PI) / 180;
    const span = Math.max(effectiveFontSize, maxLineWidth * 0.65);
    const gx = Math.cos(angleRad) * span;
    const gy = Math.sin(angleRad) * span;
    const grad = ctx.createLinearGradient(-gx, -gy, gx, gy);
    grad.addColorStop(0, layer.gradientStart);
    grad.addColorStop(1, layer.gradientEnd);
    fillStyle = grad;
  }

  const drawTextLines = (mode: 'fill' | 'stroke') => {
    lines.forEach((line, idx) => {
      const y = startY + idx * lineHeight;
      if (mode === 'stroke') {
        ctx.strokeText(line, 0, y);
      } else {
        ctx.fillText(line, 0, y);
      }
    });
  };

  // Optional Glow pass (underneath outline & fill)
  if (layer.glowEnabled && layer.glowBlur > 0) {
    ctx.save();
    ctx.shadowColor = layer.glowColor;
    ctx.shadowBlur = layer.glowBlur * refScale;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = layer.glowColor;
    drawTextLines('fill');
    ctx.restore();
  }

  // Optional Drop Shadow on main pass
  if (layer.shadowEnabled) {
    ctx.shadowColor = layer.shadowColor;
    ctx.shadowBlur = layer.shadowBlur * refScale;
    ctx.shadowOffsetX = layer.shadowOffsetX * refScale;
    ctx.shadowOffsetY = layer.shadowOffsetY * refScale;
  } else {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }

  // Optional Outline (drawn with round joins to avoid sharp spikes on Arabic curves)
  if (layer.outlineEnabled && layer.outlineWidth > 0) {
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.strokeStyle = layer.outlineColor;
    ctx.lineWidth = layer.outlineWidth * refScale * 2;
    drawTextLines('stroke');
  }

  // Main fill pass (disable shadow when outline already cast shadow so it doesn't double up)
  if (layer.outlineEnabled && layer.outlineWidth > 0 && layer.shadowEnabled) {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
  }
  ctx.fillStyle = fillStyle;
  drawTextLines('fill');

  ctx.restore();

  return {
    cx,
    cy,
    width: Math.max(40 * refScale, maxLineWidth + 24 * refScale),
    height: Math.max(36 * refScale, totalHeight + 18 * refScale),
    rotationRad,
  };
}

/** Hit-test normalized canvas point (px) against text layers (front-most first). */
export function hitTestTextLayer(
  px: number,
  py: number,
  boundsMap: Map<string, TextLayerBounds>,
  layers: TextLayer[]
): string | null {
  const ordered = [
    ...layers.filter((l) => l.visible && l.placement === 'front').reverse(),
    ...layers.filter((l) => l.visible && l.placement === 'behind').reverse(),
  ];

  for (const layer of ordered) {
    const b = boundsMap.get(layer.id);
    if (!b) continue;
    const dx = px - b.cx;
    const dy = py - b.cy;
    const cos = Math.cos(-b.rotationRad);
    const sin = Math.sin(-b.rotationRad);
    const localX = dx * cos - dy * sin;
    const localY = dx * sin + dy * cos;
    if (Math.abs(localX) <= b.width / 2 && Math.abs(localY) <= b.height / 2) {
      return layer.id;
    }
  }
  return null;
}

/**
 * Full 4-stage composition renderer:
 * 1. Base original image
 * 2. Text layers with placement === 'behind'
 * 3. Subject cutout canvas (alpha-feathered + brush-refined + decontaminated)
 * 4. Text layers with placement === 'front'
 */
export function renderTextBehindComposition(
  ctx: CanvasRenderingContext2D,
  baseSource: CanvasImageSource,
  cutoutSource: CanvasImageSource | null,
  layers: TextLayer[],
  width: number,
  height: number,
  options: {
    selectedLayerId?: string | null;
    showSelectionGuide?: boolean;
    viewMode?: 'composite' | 'original' | 'mask';
  } = {}
): Map<string, TextLayerBounds> {
  const boundsMap = new Map<string, TextLayerBounds>();
  const viewMode = options.viewMode ?? 'composite';

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  if (viewMode === 'mask' && cutoutSource) {
    // Checkerboard backdrop for clear alpha mask inspection
    const tile = Math.max(12, Math.round(Math.min(width, height) / 36));
    for (let y = 0; y < height; y += tile) {
      for (let x = 0; x < width; x += tile) {
        ctx.fillStyle = ((x / tile + y / tile) & 1) === 0 ? '#1e293b' : '#334155';
        ctx.fillRect(x, y, tile, tile);
      }
    }
    ctx.drawImage(cutoutSource, 0, 0, width, height);
    ctx.restore();
    return boundsMap;
  }

  // Layer 1: Base Original Image
  ctx.drawImage(baseSource, 0, 0, width, height);

  if (viewMode === 'original') {
    ctx.restore();
    return boundsMap;
  }

  // Layer 2: Text Behind Subject
  for (const layer of layers) {
    if (!layer.visible || layer.placement !== 'behind') continue;
    boundsMap.set(layer.id, drawSingleTextLayer(ctx, layer, width, height));
  }

  // Layer 3: Subject Cutout drawn on top of behind-text layers
  if (cutoutSource) {
    ctx.drawImage(cutoutSource, 0, 0, width, height);
  }

  // Layer 4: Text In Front of Subject
  for (const layer of layers) {
    if (!layer.visible || layer.placement !== 'front') continue;
    boundsMap.set(layer.id, drawSingleTextLayer(ctx, layer, width, height));
  }

  // Optional selection bounding box (preview only, never exported)
  if (options.showSelectionGuide && options.selectedLayerId) {
    const b = boundsMap.get(options.selectedLayerId);
    if (b) {
      ctx.save();
      ctx.translate(b.cx, b.cy);
      ctx.rotate(b.rotationRad);
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.92)';
      ctx.lineWidth = Math.max(1.5, width / 450);
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(-b.width / 2, -b.height / 2, b.width, b.height);
      ctx.setLineDash([]);
      // Center dot handle
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(3, width / 260), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
  return boundsMap;
}

/**
 * Create a full-resolution cutout canvas by upscaling the refined working mask
 * cleanly over the original full-resolution base image.
 */
export function renderFullResolutionExportBlob(
  baseSource: CanvasImageSource,
  workingCutoutCanvas: HTMLCanvasElement,
  layers: TextLayer[],
  format: TextExportFormat,
  quality: number,
  fullWidth: number,
  fullHeight: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = fullWidth;
    exportCanvas.height = fullHeight;
    const eCtx = exportCanvas.getContext('2d');
    if (!eCtx) {
      reject(new Error('Canvas context unavailable'));
      return;
    }

    // Build crisp full-res cutout using destination-in masking with smooth upscaled matte
    const fullCutout = document.createElement('canvas');
    fullCutout.width = fullWidth;
    fullCutout.height = fullHeight;
    const fcCtx = fullCutout.getContext('2d');
    if (fcCtx) {
      fcCtx.imageSmoothingEnabled = true;
      fcCtx.imageSmoothingQuality = 'high';
      fcCtx.drawImage(baseSource, 0, 0, fullWidth, fullHeight);
      fcCtx.globalCompositeOperation = 'destination-in';
      fcCtx.drawImage(workingCutoutCanvas, 0, 0, fullWidth, fullHeight);
      fcCtx.globalCompositeOperation = 'source-over';
    }

    if (format === 'image/jpeg') {
      eCtx.fillStyle = '#FFFFFF';
      eCtx.fillRect(0, 0, fullWidth, fullHeight);
    }

    renderTextBehindComposition(eCtx, baseSource, fullCutout, layers, fullWidth, fullHeight, {
      showSelectionGuide: false,
      viewMode: 'composite',
    });

    const clampedQuality = Math.max(0.1, Math.min(1, quality));
    exportCanvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Export encoding failed'));
          return;
        }
        resolve(blob);
      },
      format,
      format === 'image/png' ? undefined : clampedQuality
    );
  });
}
