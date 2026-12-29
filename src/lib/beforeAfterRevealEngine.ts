/**
 * Shared pure rendering, math, alignment, and export-template engine for
 * Before & After Reveal Video & Slider Maker.
 *
 * Zero DOM-only requirements in renderFrame so the exact same code runs on
 * the main thread Canvas2D AND inside a Web Worker using OffscreenCanvas.
 */

export type TransitionStyle =
  | 'beat-drop'
  | 'laser-scan'
  | 'spring-bounce'
  | 'split-zoom'
  | 'alternating'
  | 'fade'
  | 'wipe';

export type RevealOrientation = 'horizontal' | 'vertical' | 'diagonal';

export type FitMode = 'cover' | 'contain';

export type AspectPreset = '9:16' | '4:5' | '1:1' | '16:9';

export type ResolutionPreset = '720p' | '1080p';

export type LabelPosition = 'top' | 'bottom' | 'corners';

export type EasingMode = 'linear' | 'ease-in-out' | 'cubic-out' | 'spring';

export type ViralTemplateId =
  | 'glow-up'
  | 'room-makeover'
  | 'car-detail'
  | 'edit-reveal'
  | 'restoration'
  | 'garden-makeover';

export type DrawableImageSource =
  | HTMLImageElement
  | HTMLCanvasElement
  | ImageBitmap
  | OffscreenCanvas;

export interface ImageTransform {
  fit: FitMode;
  zoom: number;
  offsetX: number; // normalized fraction of canvas width (-1..1)
  offsetY: number; // normalized fraction of canvas height (-1..1)
}

export interface LabelStyleConfig {
  enabled: boolean;
  beforeText: string;
  afterText: string;
  hookText: string;
  showHook: boolean;
  fontFamily: string;
  textColor: string;
  badgeBgColor: string;
  position: LabelPosition;
  rtl: boolean;
}

export interface RevealRenderState {
  style: TransitionStyle;
  orientation: RevealOrientation;
  durationSec: number; // total timeline duration (1..10s)
  beatTimeSec: number; // key beat drop / reveal center time
  holdBeforeSec: number;
  holdAfterSec: number;
  easing: EasingMode;
  springStiffness: number; // 80..420
  springDamping: number; // 6..36
  alternateCount: number; // 2..12 for alternating A/B/A/B
  focalX: number; // 0..1 for split-zoom
  focalY: number; // 0..1 for split-zoom
  shakeIntensity: number; // 0..1
  flashFrames: number; // 0..6
  laserColor: string;
  loop: boolean;
  pingPong: boolean;
  fps: 30 | 60;
  aspect: AspectPreset;
  resolution: ResolutionPreset;
  transformA: ImageTransform;
  transformB: ImageTransform;
  labels: LabelStyleConfig;
  showWatermark: boolean;
  watermarkText: string;
  /** Optional manual slider override in 0..1 when scrubbing interactively. */
  manualSplitOverride: number | null;
  /** Preview-only guide overlay (never passed as true during video export). */
  showSafeZones: boolean;
  /** Background fill used for contain letterbox. */
  backgroundColor: string;
}

export interface ViralTemplateConfig {
  id: ViralTemplateId;
  style: TransitionStyle;
  aspect: AspectPreset;
  durationSec: number;
  beatTimeSec: number;
  holdBeforeSec: number;
  holdAfterSec: number;
  orientation: RevealOrientation;
  laserColor: string;
  alternateCount: number;
  labelBeforeAr: string;
  labelAfterAr: string;
  hookAr: string;
  labelBeforeEn: string;
  labelAfterEn: string;
  hookEn: string;
  recommendedSounds: Array<{
    kind: 'whoosh' | 'riser' | 'bass-drop' | 'camera-click' | 'sparkle';
    timeSec: number;
    volume: number;
  }>;
}

export interface AlignmentResult {
  dxPx: number;
  dyPx: number;
  dxNorm: number;
  dyNorm: number;
  confidence: number; // 0..1
  aligned: boolean;
}

export const DEFAULT_ARABIC_FONT = '"IBM Plex Sans Arabic", "Cairo", "Tajawal", system-ui, sans-serif';

export const VIRAL_TEMPLATES: ViralTemplateConfig[] = [
  {
    id: 'glow-up',
    style: 'beat-drop',
    aspect: '9:16',
    durationSec: 4,
    beatTimeSec: 1.8,
    holdBeforeSec: 1.6,
    holdAfterSec: 1.8,
    orientation: 'horizontal',
    laserColor: '#FF47FF',
    alternateCount: 6,
    labelBeforeAr: 'قبل',
    labelAfterAr: 'بعد ✨',
    hookAr: 'انتظر النهاية...',
    labelBeforeEn: 'BEFORE',
    labelAfterEn: 'AFTER ✨',
    hookEn: 'Wait for it...',
    recommendedSounds: [
      { kind: 'riser', timeSec: 0.4, volume: 0.55 },
      { kind: 'bass-drop', timeSec: 1.8, volume: 0.9 },
      { kind: 'sparkle', timeSec: 1.85, volume: 0.5 },
    ],
  },
  {
    id: 'room-makeover',
    style: 'laser-scan',
    aspect: '9:16',
    durationSec: 5,
    beatTimeSec: 2.2,
    holdBeforeSec: 1.0,
    holdAfterSec: 1.5,
    orientation: 'horizontal',
    laserColor: '#22D3EE',
    alternateCount: 4,
    labelBeforeAr: 'قبل التجديد',
    labelAfterAr: 'بعد التجديد',
    hookAr: 'شاهد التحوّل الكامل',
    labelBeforeEn: 'BEFORE',
    labelAfterEn: 'MAKEOVER',
    hookEn: 'Watch the transformation',
    recommendedSounds: [
      { kind: 'whoosh', timeSec: 1.0, volume: 0.7 },
      { kind: 'sparkle', timeSec: 3.4, volume: 0.55 },
    ],
  },
  {
    id: 'car-detail',
    style: 'spring-bounce',
    aspect: '9:16',
    durationSec: 4.5,
    beatTimeSec: 2.0,
    holdBeforeSec: 1.0,
    holdAfterSec: 1.4,
    orientation: 'diagonal',
    laserColor: '#F59E0B',
    alternateCount: 6,
    labelBeforeAr: 'قبل التلميع',
    labelAfterAr: 'بعد التلميع',
    hookAr: 'الفرق لا يُصدّق',
    labelBeforeEn: 'BEFORE',
    labelAfterEn: 'DETAILED',
    hookEn: 'Wait for the shine',
    recommendedSounds: [
      { kind: 'whoosh', timeSec: 1.1, volume: 0.65 },
      { kind: 'bass-drop', timeSec: 2.0, volume: 0.75 },
    ],
  },
  {
    id: 'edit-reveal',
    style: 'alternating',
    aspect: '4:5',
    durationSec: 4,
    beatTimeSec: 1.2,
    holdBeforeSec: 0.6,
    holdAfterSec: 1.2,
    orientation: 'horizontal',
    laserColor: '#A855F7',
    alternateCount: 6,
    labelBeforeAr: 'الخام',
    labelAfterAr: 'بعد التعديل',
    hookAr: 'الأصل أم التعديل؟',
    labelBeforeEn: 'RAW',
    labelAfterEn: 'EDITED',
    hookEn: 'RAW vs Final Edit',
    recommendedSounds: [
      { kind: 'camera-click', timeSec: 0.6, volume: 0.75 },
      { kind: 'camera-click', timeSec: 1.2, volume: 0.75 },
      { kind: 'bass-drop', timeSec: 2.8, volume: 0.85 },
    ],
  },
  {
    id: 'restoration',
    style: 'split-zoom',
    aspect: '1:1',
    durationSec: 5,
    beatTimeSec: 2.4,
    holdBeforeSec: 1.0,
    holdAfterSec: 1.6,
    orientation: 'horizontal',
    laserColor: '#34D399',
    alternateCount: 4,
    labelBeforeAr: 'قبل الترميم',
    labelAfterAr: 'بعد الترميم',
    hookAr: 'ركّز في التفاصيل',
    labelBeforeEn: 'DAMAGED',
    labelAfterEn: 'RESTORED',
    hookEn: 'Look closely...',
    recommendedSounds: [
      { kind: 'riser', timeSec: 0.5, volume: 0.5 },
      { kind: 'sparkle', timeSec: 2.4, volume: 0.7 },
    ],
  },
  {
    id: 'garden-makeover',
    style: 'wipe',
    aspect: '16:9',
    durationSec: 5,
    beatTimeSec: 2.5,
    holdBeforeSec: 1.0,
    holdAfterSec: 1.5,
    orientation: 'horizontal',
    laserColor: '#4ADE80',
    alternateCount: 4,
    labelBeforeAr: 'قبل التنسيق',
    labelAfterAr: 'بعد التنسيق',
    hookAr: 'من مساحة مهملة لحديقة',
    labelBeforeEn: 'BEFORE',
    labelAfterEn: 'AFTER',
    hookEn: 'Complete garden reveal',
    recommendedSounds: [
      { kind: 'whoosh', timeSec: 1.0, volume: 0.65 },
      { kind: 'sparkle', timeSec: 3.5, volume: 0.5 },
    ],
  },
];

export function createDefaultRevealState(): RevealRenderState {
  return {
    style: 'beat-drop',
    orientation: 'horizontal',
    durationSec: 4,
    beatTimeSec: 1.8,
    holdBeforeSec: 1.6,
    holdAfterSec: 1.8,
    easing: 'cubic-out',
    springStiffness: 220,
    springDamping: 16,
    alternateCount: 6,
    focalX: 0.5,
    focalY: 0.45,
    shakeIntensity: 0.45,
    flashFrames: 3,
    laserColor: '#FF47FF',
    loop: true,
    pingPong: false,
    fps: 60,
    aspect: '9:16',
    resolution: '1080p',
    transformA: { fit: 'cover', zoom: 1, offsetX: 0, offsetY: 0 },
    transformB: { fit: 'cover', zoom: 1, offsetX: 0, offsetY: 0 },
    labels: {
      enabled: true,
      beforeText: 'BEFORE',
      afterText: 'AFTER',
      hookText: 'Wait for it...',
      showHook: true,
      fontFamily: DEFAULT_ARABIC_FONT,
      textColor: '#FFFFFF',
      badgeBgColor: 'rgba(15, 23, 42, 0.72)',
      position: 'top',
      rtl: false,
    },
    showWatermark: true,
    watermarkText: 'Image Solutions',
    manualSplitOverride: null,
    showSafeZones: false,
    backgroundColor: '#09090B',
  };
}

/** Compute even pixel dimensions suitable for H.264 / VP9 encoders. */
export function getOutputDimensions(
  aspect: AspectPreset,
  resolution: ResolutionPreset
): { width: number; height: number } {
  const shortEdge = resolution === '1080p' ? 1080 : 720;
  let w = shortEdge;
  let h = shortEdge;
  switch (aspect) {
    case '9:16':
      w = shortEdge;
      h = Math.round((shortEdge * 16) / 9);
      break;
    case '4:5':
      w = shortEdge;
      h = Math.round((shortEdge * 5) / 4);
      break;
    case '1:1':
      w = shortEdge;
      h = shortEdge;
      break;
    case '16:9':
      h = shortEdge;
      w = Math.round((shortEdge * 16) / 9);
      break;
  }
  // Ensure even dimensions for yuv420p H.264
  return {
    width: w % 2 === 0 ? w : w + 1,
    height: h % 2 === 0 ? h : h + 1,
  };
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function easeValue(t: number, mode: EasingMode, stiffness = 220, damping = 16): number {
  const x = clamp01(t);
  switch (mode) {
    case 'linear':
      return x;
    case 'ease-in-out':
      return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    case 'cubic-out':
      return 1 - Math.pow(1 - x, 3);
    case 'spring':
      return dampedSpringProgress(x, stiffness, damping);
  }
}

/** Analytical underdamped/critically-damped harmonic spring step response mapped to ~[0..1]. */
export function dampedSpringProgress(u: number, stiffness: number, damping: number): number {
  const t = clamp01(u);
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  // Normalize physical parameters onto [0..1] duration
  const omega0 = Math.sqrt(Math.max(20, stiffness)) * 0.72;
  const zeta = Math.max(0.15, Math.min(1.6, damping / (2 * Math.sqrt(Math.max(20, stiffness)))));
  let y: number;
  if (zeta < 1) {
    const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
    y =
      1 -
      Math.exp(-zeta * omega0 * t) *
        (Math.cos(omegaD * t) + ((zeta * omega0) / omegaD) * Math.sin(omegaD * t));
  } else {
    y = 1 - Math.exp(-omega0 * t) * (1 + omega0 * t);
  }
  // Smooth end-blend so final frame settles exactly at 1
  const tail = t > 0.9 ? (t - 0.9) / 0.1 : 0;
  return y * (1 - tail) + 1 * tail;
}

export function mapTimelineTime(tSec: number, state: RevealRenderState): number {
  const dur = Math.max(0.5, state.durationSec);
  if (state.pingPong) {
    const cycle = dur * 2;
    const m = ((tSec % cycle) + cycle) % cycle;
    return m <= dur ? m : cycle - m;
  }
  if (state.loop) {
    return ((tSec % dur) + dur) % dur;
  }
  return Math.max(0, Math.min(dur, tSec));
}

function getSourceDimensions(img: DrawableImageSource): { w: number; h: number } {
  if ('naturalWidth' in img) {
    return { w: img.naturalWidth || 1, h: img.naturalHeight || 1 };
  }
  return { w: img.width || 1, h: img.height || 1 };
}

function drawImageFitted(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  img: DrawableImageSource,
  cw: number,
  ch: number,
  transform: ImageTransform,
  extraScale = 1,
  focalX = 0.5,
  focalY = 0.5,
  shakeX = 0,
  shakeY = 0
) {
  const { w: iw, h: ih } = getSourceDimensions(img);
  const scaleBase =
    transform.fit === 'cover'
      ? Math.max(cw / iw, ch / ih)
      : Math.min(cw / iw, ch / ih);
  const finalScale = scaleBase * Math.max(0.25, transform.zoom) * extraScale;
  const drawW = iw * finalScale;
  const drawH = ih * finalScale;

  const anchorX = cw * focalX;
  const anchorY = ch * focalY;
  const baseDx = (cw - iw * scaleBase * Math.max(0.25, transform.zoom)) / 2;
  const baseDy = (ch - ih * scaleBase * Math.max(0.25, transform.zoom)) / 2;
  const dx =
    anchorX +
    (baseDx - anchorX) * extraScale +
    transform.offsetX * cw +
    shakeX;
  const dy =
    anchorY +
    (baseDy - anchorY) * extraScale +
    transform.offsetY * ch +
    shakeY;

  ctx.drawImage(img as CanvasImageSource, dx, dy, drawW, drawH);
}

function applyRevealClipPath(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  w: number,
  h: number,
  pos: number,
  orientation: RevealOrientation
) {
  const p = Math.max(-0.2, Math.min(1.2, pos));
  ctx.beginPath();
  if (orientation === 'horizontal') {
    ctx.rect(0, 0, w * p, h);
  } else if (orientation === 'vertical') {
    ctx.rect(0, 0, w, h * p);
  } else {
    // Diagonal sweep from top-left to bottom-right
    const offset = p * (w + h);
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.min(w, offset), 0);
    if (offset > w) {
      ctx.lineTo(w, Math.min(h, offset - w));
    }
    if (offset > h) {
      ctx.lineTo(Math.min(w, offset - h), h);
    } else {
      ctx.lineTo(0, Math.min(h, offset));
    }
    ctx.lineTo(0, h);
    ctx.closePath();
    // Clean polygon representing region x + y <= offset
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(offset, 0);
    ctx.lineTo(0, offset);
    ctx.closePath();
  }
  ctx.clip();
}

function drawDividerLine(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  w: number,
  h: number,
  pos: number,
  orientation: RevealOrientation,
  color = '#FFFFFF',
  lineWidth = 3,
  glow = false
) {
  ctx.save();
  if (glow) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.shadowColor = color;
    ctx.shadowBlur = Math.max(18, w * 0.032);
  }

  if (orientation === 'horizontal') {
    const x = w * pos;
    if (glow) {
      const grad = ctx.createLinearGradient(x - w * 0.055, 0, x + w * 0.055, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.45, color);
      grad.addColorStop(0.5, '#FFFFFF');
      grad.addColorStop(0.55, color);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - w * 0.055, 0, w * 0.11, h);
    }
    ctx.strokeStyle = glow ? '#FFFFFF' : color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  } else if (orientation === 'vertical') {
    const y = h * pos;
    if (glow) {
      const grad = ctx.createLinearGradient(0, y - h * 0.045, 0, y + h * 0.045);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.45, color);
      grad.addColorStop(0.5, '#FFFFFF');
      grad.addColorStop(0.55, color);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, y - h * 0.045, w, h * 0.09);
    }
    ctx.strokeStyle = glow ? '#FFFFFF' : color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  } else {
    const offset = pos * (w + h);
    if (glow) {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(16, w * 0.025);
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(offset, 0);
      ctx.lineTo(0, offset);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = glow ? '#FFFFFF' : color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(0, offset);
    ctx.stroke();
  }

  ctx.restore();
}

function drawRoundedBadge(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  fontSize: number,
  fontFamily: string,
  textColor: string,
  bgColor: string,
  rtl: boolean,
  align: 'left' | 'right' | 'center'
) {
  if (!text.trim()) return;
  ctx.save();
  ctx.font = `700 ${Math.round(fontSize)}px ${fontFamily}`;
  if ('direction' in ctx) {
    ctx.direction = rtl ? 'rtl' : 'ltr';
  }
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  const metrics = ctx.measureText(text);
  const padX = fontSize * 0.75;
  const padY = fontSize * 0.42;
  const boxW = metrics.width + padX * 2;
  const boxH = fontSize + padY * 2;
  const x = align === 'left' ? cx : align === 'right' ? cx - boxW : cx - boxW / 2;
  const y = cy - boxH / 2;

  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, boxH * 0.35);
  ctx.fill();

  ctx.fillStyle = textColor;
  ctx.fillText(text, x + boxW / 2, y + boxH / 2 + 1);
  ctx.restore();
}

function drawSafeZoneOverlay(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  w: number,
  h: number
) {
  ctx.save();
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);

  const topMargin = h * 0.12;
  const bottomMargin = h * 0.2;
  const sideMargin = w * 0.14;

  // Darken outer UI-covered zones subtly
  ctx.fillRect(0, 0, w, topMargin);
  ctx.fillRect(0, h - bottomMargin, w, bottomMargin);
  ctx.fillRect(w - sideMargin, topMargin, sideMargin, h - topMargin - bottomMargin);

  // Inner safe box
  ctx.strokeRect(sideMargin * 0.3, topMargin, w - sideMargin * 1.3, h - topMargin - bottomMargin);

  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(250, 204, 21, 0.92)';
  ctx.font = `700 ${Math.max(12, Math.round(w * 0.022))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('SAFE ZONE (TikTok / Reels / Shorts)', w / 2, topMargin - 12);
  ctx.restore();
}

export interface FrameComputationSummary {
  /** Current reveal fraction 0..1 (0 = Before only, 1 = After only). */
  revealPos: number;
  /** Whether currently showing Before or After primarily. */
  isAfterPhase: boolean;
  /** Flash alpha 0..1 for beat-drop hard cuts. */
  flashAlpha: number;
  /** Shake amplitude pixels. */
  shakeX: number;
  shakeY: number;
  /** Extra zoom scale for split-screen zoom. */
  zoomScale: number;
}

export function computeRevealFrameState(
  rawTimeSec: number,
  state: RevealRenderState
): FrameComputationSummary {
  const dur = Math.max(0.5, state.durationSec);
  const t = mapTimelineTime(rawTimeSec, state);

  if (state.manualSplitOverride !== null) {
    const clamped = clamp01(state.manualSplitOverride);
    return {
      revealPos: clamped,
      isAfterPhase: clamped >= 0.5,
      flashAlpha: 0,
      shakeX: 0,
      shakeY: 0,
      zoomScale: 1,
    };
  }

  const holdB = Math.max(0, Math.min(dur * 0.65, state.holdBeforeSec));
  const holdA = Math.max(0, Math.min(dur - holdB - 0.15, state.holdAfterSec));
  const transStart = holdB;
  const transEnd = Math.max(transStart + 0.15, dur - holdA);
  const transSpan = Math.max(0.15, transEnd - transStart);
  const u = clamp01((t - transStart) / transSpan);

  if (state.style === 'beat-drop') {
    const beat = Math.max(0.1, Math.min(dur - 0.1, state.beatTimeSec));
    const isAfter = t >= beat;
    const flashDuration = Math.max(0, state.flashFrames) / Math.max(1, state.fps);
    const dtBeat = t - beat;
    const flashAlpha =
      dtBeat >= 0 && dtBeat <= flashDuration && flashDuration > 0
        ? 1 - dtBeat / flashDuration
        : 0;
    let shakeX = 0;
    let shakeY = 0;
    if (dtBeat >= 0 && dtBeat <= 0.24 && state.shakeIntensity > 0) {
      const decay = 1 - dtBeat / 0.24;
      const amp = 14 * state.shakeIntensity * decay * decay;
      shakeX = Math.sin(dtBeat * 92) * amp;
      shakeY = Math.cos(dtBeat * 77) * amp * 0.7;
    }
    return {
      revealPos: isAfter ? 1 : 0,
      isAfterPhase: isAfter,
      flashAlpha,
      shakeX,
      shakeY,
      zoomScale: isAfter && dtBeat <= 0.18 ? 1 + (1 - dtBeat / 0.18) * 0.045 : 1,
    };
  }

  if (state.style === 'alternating') {
    const count = Math.max(2, Math.min(12, Math.round(state.alternateCount)));
    const gridStart = Math.min(dur * 0.2, holdB * 0.5);
    const gridEnd = Math.max(gridStart + 0.4, dur - holdA * 0.6);
    if (t < gridStart) {
      return { revealPos: 0, isAfterPhase: false, flashAlpha: 0, shakeX: 0, shakeY: 0, zoomScale: 1 };
    }
    if (t >= gridEnd) {
      return { revealPos: 1, isAfterPhase: true, flashAlpha: 0, shakeX: 0, shakeY: 0, zoomScale: 1 };
    }
    const step = (gridEnd - gridStart) / count;
    const idx = Math.floor((t - gridStart) / step);
    const isAfter = idx % 2 === 1;
    const localDt = (t - gridStart) - idx * step;
    const miniFlash = localDt < 0.04 ? (1 - localDt / 0.04) * 0.3 : 0;
    return {
      revealPos: isAfter ? 1 : 0,
      isAfterPhase: isAfter,
      flashAlpha: miniFlash,
      shakeX: 0,
      shakeY: 0,
      zoomScale: 1,
    };
  }

  if (state.style === 'spring-bounce') {
    const pos = dampedSpringProgress(u, state.springStiffness, state.springDamping);
    return {
      revealPos: pos,
      isAfterPhase: pos >= 0.5,
      flashAlpha: 0,
      shakeX: 0,
      shakeY: 0,
      zoomScale: 1,
    };
  }

  if (state.style === 'split-zoom') {
    const zoomPhase = clamp01(t / Math.max(0.25, state.beatTimeSec));
    const zoomScale = 1 + easeValue(zoomPhase, 'ease-in-out') * 0.42 * (t < transEnd ? 1 : Math.max(0, 1 - (t - transEnd) / Math.max(0.2, dur - transEnd)));
    const splitPos = easeValue(u, state.easing, state.springStiffness, state.springDamping);
    return {
      revealPos: splitPos,
      isAfterPhase: splitPos >= 0.5,
      flashAlpha: 0,
      shakeX: 0,
      shakeY: 0,
      zoomScale,
    };
  }

  const eased = easeValue(u, state.easing, state.springStiffness, state.springDamping);
  return {
    revealPos: eased,
    isAfterPhase: eased >= 0.5,
    flashAlpha: 0,
    shakeX: 0,
    shakeY: 0,
    zoomScale: 1,
  };
}

/**
 * Pure deterministic render function shared by live preview and video export.
 */
export function renderFrame(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  width: number,
  height: number,
  imgBefore: DrawableImageSource,
  imgAfter: DrawableImageSource,
  rawTimeSec: number,
  state: RevealRenderState
): void {
  const t = mapTimelineTime(rawTimeSec, state);
  const frame = computeRevealFrameState(rawTimeSec, state);

  ctx.save();
  ctx.fillStyle = state.backgroundColor;
  ctx.fillRect(0, 0, width, height);

  if (state.style === 'fade' && state.manualSplitOverride === null) {
    drawImageFitted(
      ctx,
      imgBefore,
      width,
      height,
      state.transformA,
      frame.zoomScale,
      state.focalX,
      state.focalY,
      frame.shakeX,
      frame.shakeY
    );
    ctx.save();
    ctx.globalAlpha = clamp01(frame.revealPos);
    drawImageFitted(
      ctx,
      imgAfter,
      width,
      height,
      state.transformB,
      frame.zoomScale,
      state.focalX,
      state.focalY,
      frame.shakeX,
      frame.shakeY
    );
    ctx.restore();
  } else if (
    (state.style === 'beat-drop' || state.style === 'alternating') &&
    state.manualSplitOverride === null
  ) {
    const active = frame.isAfterPhase ? imgAfter : imgBefore;
    const tr = frame.isAfterPhase ? state.transformB : state.transformA;
    drawImageFitted(
      ctx,
      active,
      width,
      height,
      tr,
      frame.zoomScale,
      state.focalX,
      state.focalY,
      frame.shakeX,
      frame.shakeY
    );
  } else {
    // Wipe / Laser scan / Spring bounce / Split-zoom / Manual slider
    // Draw BEFORE as base, then clip AFTER to revealPos (RTL mirrors horizontal sweep visually)
    drawImageFitted(
      ctx,
      imgBefore,
      width,
      height,
      state.transformA,
      frame.zoomScale,
      state.focalX,
      state.focalY,
      frame.shakeX,
      frame.shakeY
    );

    ctx.save();
    const isHorizontalMirror = state.labels.rtl && state.orientation === 'horizontal';
    if (isHorizontalMirror) {
      ctx.beginPath();
      const startX = width * (1 - frame.revealPos);
      ctx.rect(startX, 0, width - startX, height);
      ctx.clip();
    } else {
      applyRevealClipPath(ctx, width, height, frame.revealPos, state.orientation);
    }
    drawImageFitted(
      ctx,
      imgAfter,
      width,
      height,
      state.transformB,
      frame.zoomScale,
      state.focalX,
      state.focalY,
      frame.shakeX,
      frame.shakeY
    );
    ctx.restore();

    const lineVisible = frame.revealPos > 0.005 && frame.revealPos < 0.995;
    if (lineVisible) {
      const displayPos = isHorizontalMirror ? 1 - frame.revealPos : frame.revealPos;
      if (state.style === 'laser-scan' && state.manualSplitOverride === null) {
        drawDividerLine(ctx, width, height, displayPos, state.orientation, state.laserColor, Math.max(3, width * 0.004), true);
      } else {
        drawDividerLine(ctx, width, height, displayPos, state.orientation, '#FFFFFF', Math.max(2, width * 0.003), false);
      }
    }
  }

  // Beat-drop white flash frames
  if (frame.flashAlpha > 0.005) {
    ctx.save();
    ctx.fillStyle = `rgba(255, 255, 255, ${clamp01(frame.flashAlpha).toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Labels & "Wait for it..." hook caption
  if (state.labels.enabled) {
    const fontSize = Math.max(18, Math.round(Math.min(width, height) * 0.036));
    const marginX = Math.round(width * 0.06);
    const topY = Math.round(height * (state.aspect === '9:16' ? 0.14 : 0.08));
    const bottomY = Math.round(height * (state.aspect === '9:16' ? 0.78 : 0.91));
    const badgeY = state.labels.position === 'bottom' ? bottomY : topY;

    const showHookNow =
      state.labels.showHook &&
      state.manualSplitOverride === null &&
      state.labels.hookText.trim().length > 0 &&
      t < Math.max(0.4, state.beatTimeSec - 0.05) &&
      !frame.isAfterPhase;

    if (showHookNow) {
      drawRoundedBadge(
        ctx,
        state.labels.hookText,
        width / 2,
        height * 0.5,
        fontSize * 1.15,
        state.labels.fontFamily,
        state.labels.textColor,
        'rgba(15, 23, 42, 0.78)',
        state.labels.rtl,
        'center'
      );
    }

    if (state.labels.position === 'corners' || state.style === 'wipe' || state.style === 'laser-scan' || state.style === 'spring-bounce' || state.manualSplitOverride !== null) {
      const leftLabel = state.labels.rtl ? state.labels.afterText : state.labels.beforeText;
      const rightLabel = state.labels.rtl ? state.labels.beforeText : state.labels.afterText;
      drawRoundedBadge(
        ctx,
        leftLabel,
        marginX,
        badgeY,
        fontSize,
        state.labels.fontFamily,
        state.labels.textColor,
        state.labels.badgeBgColor,
        state.labels.rtl,
        'left'
      );
      drawRoundedBadge(
        ctx,
        rightLabel,
        width - marginX,
        badgeY,
        fontSize,
        state.labels.fontFamily,
        state.labels.textColor,
        'rgba(194, 9, 193, 0.85)',
        state.labels.rtl,
        'right'
      );
    } else {
      const activeText = frame.isAfterPhase ? state.labels.afterText : state.labels.beforeText;
      const activeBg = frame.isAfterPhase ? 'rgba(194, 9, 193, 0.88)' : state.labels.badgeBgColor;
      drawRoundedBadge(
        ctx,
        activeText,
        width / 2,
        badgeY,
        fontSize,
        state.labels.fontFamily,
        state.labels.textColor,
        activeBg,
        state.labels.rtl,
        'center'
      );
    }
  }

  // Optional subtle watermark
  if (state.showWatermark && state.watermarkText.trim()) {
    ctx.save();
    const wmSize = Math.max(13, Math.round(Math.min(width, height) * 0.02));
    ctx.font = `600 ${wmSize}px ${state.labels.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 4;
    ctx.fillText(state.watermarkText, width / 2, height - Math.round(height * 0.035));
    ctx.restore();
  }

  // Preview-only TikTok/Reels/Shorts safe-zone guides
  if (state.showSafeZones) {
    drawSafeZoneOverlay(ctx, width, height);
  }

  ctx.restore();
}

// ---------- Phase Correlation Auto-Align (256x256 grayscale, 2D radix-2 FFT) ----------

function fft1d(real: Float32Array, imag: Float32Array, inverse: boolean): void {
  const n = real.length;
  // Bit reversal
  let j = 0;
  for (let i = 1; i < n; i++) {
    let bit = n >> 1;
    for (; (j & bit) !== 0; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = real[i];
      real[i] = real[j];
      real[j] = tr;
      const ti = imag[i];
      imag[i] = imag[j];
      imag[j] = ti;
    }
  }
  const sign = inverse ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const angle = (sign * 2 * Math.PI) / len;
    const wLenR = Math.cos(angle);
    const wLenI = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let wR = 1;
      let wI = 0;
      for (let k = 0; k < half; k++) {
        const uR = real[i + k];
        const uI = imag[i + k];
        const vR = real[i + k + half] * wR - imag[i + k + half] * wI;
        const vI = real[i + k + half] * wI + imag[i + k + half] * wR;
        real[i + k] = uR + vR;
        imag[i + k] = uI + vI;
        real[i + k + half] = uR - vR;
        imag[i + k + half] = uI - vI;
        const nextWR = wR * wLenR - wI * wLenI;
        wI = wR * wLenI + wI * wLenR;
        wR = nextWR;
      }
    }
  }
  if (inverse) {
    const invN = 1 / n;
    for (let i = 0; i < n; i++) {
      real[i] *= invN;
      imag[i] *= invN;
    }
  }
}

function fft2d(real: Float32Array, imag: Float32Array, size: number, inverse: boolean): void {
  const rowR = new Float32Array(size);
  const rowI = new Float32Array(size);
  for (let y = 0; y < size; y++) {
    const rowOff = y * size;
    for (let x = 0; x < size; x++) {
      rowR[x] = real[rowOff + x];
      rowI[x] = imag[rowOff + x];
    }
    fft1d(rowR, rowI, inverse);
    for (let x = 0; x < size; x++) {
      real[rowOff + x] = rowR[x];
      imag[rowOff + x] = rowI[x];
    }
  }
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      rowR[y] = real[y * size + x];
      rowI[y] = imag[y * size + x];
    }
    fft1d(rowR, rowI, inverse);
    for (let y = 0; y < size; y++) {
      real[y * size + x] = rowR[y];
      imag[y * size + x] = rowI[y];
    }
  }
}

function extractGrayscaleSquare(img: HTMLImageElement, size: number): Float32Array | null {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;
  const out = new Float32Array(size * size);
  let mean = 0;
  for (let i = 0; i < out.length; i++) {
    const lum = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    out[i] = lum;
    mean += lum;
  }
  mean /= out.length;
  // Apply Hann window to minimize wrap-around edge artifacts
  for (let y = 0; y < size; y++) {
    const wy = 0.5 * (1 - Math.cos((2 * Math.PI * y) / (size - 1)));
    for (let x = 0; x < size; x++) {
      const wx = 0.5 * (1 - Math.cos((2 * Math.PI * x) / (size - 1)));
      const idx = y * size + x;
      out[idx] = (out[idx] - mean) * wx * wy;
    }
  }
  return out;
}

/**
 * Computes translation offset (dx, dy) to align imgB onto imgA using
 * 2D FFT phase correlation on 256x256 grayscale downsamples.
 */
export function computePhaseCorrelationAlignment(
  imgA: HTMLImageElement,
  imgB: HTMLImageElement
): AlignmentResult {
  const size = 256;
  const grayA = extractGrayscaleSquare(imgA, size);
  const grayB = extractGrayscaleSquare(imgB, size);
  if (!grayA || !grayB) {
    return { dxPx: 0, dyPx: 0, dxNorm: 0, dyNorm: 0, confidence: 0, aligned: false };
  }

  const aR = grayA;
  const aI = new Float32Array(size * size);
  const bR = grayB;
  const bI = new Float32Array(size * size);

  fft2d(aR, aI, size, false);
  fft2d(bR, bI, size, false);

  const cR = new Float32Array(size * size);
  const cI = new Float32Array(size * size);
  for (let i = 0; i < cR.length; i++) {
    // R = F_a * conj(F_b) / |F_a * conj(F_b)|
    const prodR = aR[i] * bR[i] + aI[i] * bI[i];
    const prodI = aI[i] * bR[i] - aR[i] * bI[i];
    const mag = Math.hypot(prodR, prodI) || 1e-8;
    cR[i] = prodR / mag;
    cI[i] = prodI / mag;
  }

  fft2d(cR, cI, size, true);

  let bestIdx = 0;
  let bestVal = -Infinity;
  let sumAbs = 0;
  for (let i = 0; i < cR.length; i++) {
    const v = cR[i];
    sumAbs += Math.abs(v);
    if (v > bestVal) {
      bestVal = v;
      bestIdx = i;
    }
  }

  const peakY = Math.floor(bestIdx / size);
  const peakX = bestIdx % size;
  let shiftX = peakX > size / 2 ? peakX - size : peakX;
  let shiftY = peakY > size / 2 ? peakY - size : peakY;

  // Clamp unreasonable shifts (>20% of image) to avoid false locks on totally different photos
  const maxShift = size * 0.2;
  const meanAbs = sumAbs / cR.length || 1e-6;
  const snr = bestVal / meanAbs;
  const confidence = clamp01((snr - 4) / 18);

  if (Math.abs(shiftX) > maxShift || Math.abs(shiftY) > maxShift || confidence < 0.15) {
    shiftX = 0;
    shiftY = 0;
  }

  const dxNorm = shiftX / size;
  const dyNorm = shiftY / size;
  const natW = imgA.naturalWidth || size;
  const natH = imgA.naturalHeight || size;

  return {
    dxPx: Math.round(dxNorm * natW),
    dyPx: Math.round(dyNorm * natH),
    dxNorm,
    dyNorm,
    confidence,
    aligned: confidence >= 0.15,
  };
}

// ---------- Static Side-by-Side Export & Embeddable HTML Slider ----------

export async function renderSideBySideBlob(
  imgBefore: HTMLImageElement,
  imgAfter: HTMLImageElement,
  beforeLabel: string,
  afterLabel: string,
  rtl: boolean,
  mimeType: 'image/png' | 'image/jpeg' = 'image/png'
): Promise<Blob> {
  const halfW = 900;
  const aspectA = (imgBefore.naturalHeight || 1) / (imgBefore.naturalWidth || 1);
  const h = Math.max(450, Math.min(1400, Math.round(halfW * aspectA)));
  const gap = 8;
  const canvas = document.createElement('canvas');
  canvas.width = halfW * 2 + gap;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const leftImg = rtl ? imgAfter : imgBefore;
  const rightImg = rtl ? imgBefore : imgAfter;
  const leftText = rtl ? afterLabel : beforeLabel;
  const rightText = rtl ? beforeLabel : afterLabel;

  const drawCover = (img: HTMLImageElement, x: number, w: number) => {
    const scale = Math.max(w / (img.naturalWidth || 1), h / (img.naturalHeight || 1));
    const dw = (img.naturalWidth || 1) * scale;
    const dh = (img.naturalHeight || 1) * scale;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, 0, w, h);
    ctx.clip();
    ctx.drawImage(img, x + (w - dw) / 2, (h - dh) / 2, dw, dh);
    ctx.restore();
  };

  drawCover(leftImg, 0, halfW);
  drawCover(rightImg, halfW + gap, halfW);

  drawRoundedBadge(ctx, leftText, 24, 38, 22, DEFAULT_ARABIC_FONT, '#FFFFFF', 'rgba(15,23,42,0.78)', rtl, 'left');
  drawRoundedBadge(ctx, rightText, canvas.width - 24, 38, 22, DEFAULT_ARABIC_FONT, '#FFFFFF', 'rgba(194,9,193,0.88)', rtl, 'right');

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode side-by-side image'))),
      mimeType,
      mimeType === 'image/jpeg' ? 0.92 : undefined
    );
  });
}

function escapeHtmlAttr(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function canvasDataUrlFromImage(img: HTMLImageElement, maxEdge = 1280): string {
  const nw = img.naturalWidth || 1;
  const nh = img.naturalHeight || 1;
  const scale = Math.min(1, maxEdge / Math.max(nw, nh));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(nw * scale));
  c.height = Math.max(1, Math.round(nh * scale));
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.86);
}

/** Generates a fully self-contained, zero-network embeddable HTML before/after slider. */
export function buildEmbeddableHtmlSlider(params: {
  imgBefore: HTMLImageElement;
  imgAfter: HTMLImageElement;
  beforeLabel: string;
  afterLabel: string;
  title: string;
  rtl: boolean;
}): string {
  const dataA = canvasDataUrlFromImage(params.imgBefore);
  const dataB = canvasDataUrlFromImage(params.imgAfter);
  const dir = params.rtl ? 'rtl' : 'ltr';
  return `<!doctype html>
<html dir="${dir}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtmlAttr(params.title)}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#09090b;font-family:system-ui,-apple-system,sans-serif;color:#fff;padding:16px}
  .ba-wrap{position:relative;width:min(100%,900px);aspect-ratio:4/3;overflow:hidden;border-radius:16px;user-select:none;touch-action:none;box-shadow:0 20px 60px rgba(0,0,0,.55);background:#111}
  .ba-wrap img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}
  .ba-after{clip-path:inset(0 50% 0 0)}
  .ba-range{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:ew-resize;z-index:5;margin:0}
  .ba-line{position:absolute;top:0;bottom:0;left:50%;width:3px;background:#fff;box-shadow:0 0 14px rgba(194,9,193,.9);transform:translateX(-50%);pointer-events:none;z-index:3}
  .ba-knob{position:absolute;top:50%;left:50%;width:42px;height:42px;border-radius:999px;background:#c209c1;border:2px solid #fff;transform:translate(-50%,-50%);display:grid;place-items:center;font-weight:700;box-shadow:0 4px 18px rgba(0,0,0,.5);pointer-events:none;z-index:4}
  .ba-tag{position:absolute;top:14px;padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;background:rgba(15,23,42,.82);z-index:4;pointer-events:none}
  .ba-a{left:14px}.ba-b{right:14px;background:rgba(194,9,193,.9)}
</style>
</head>
<body>
<div class="ba-wrap" id="wrap">
  <img src="${dataB}" alt="${escapeHtmlAttr(params.afterLabel)}" />
  <img src="${dataA}" alt="${escapeHtmlAttr(params.beforeLabel)}" class="ba-after" id="topImg" />
  <span class="ba-tag ba-a">${escapeHtmlAttr(params.beforeLabel)}</span>
  <span class="ba-tag ba-b">${escapeHtmlAttr(params.afterLabel)}</span>
  <div class="ba-line" id="line"></div>
  <div class="ba-knob" id="knob">↔</div>
  <input class="ba-range" id="range" type="range" min="0" max="100" value="50" aria-label="${escapeHtmlAttr(params.title)}" />
</div>
<script>
(function(){
  var r=document.getElementById('range'),t=document.getElementById('topImg'),l=document.getElementById('line'),k=document.getElementById('knob');
  function u(){var v=+r.value;t.style.clipPath='inset(0 '+(100-v)+'% 0 0)';l.style.left=v+'%';k.style.left=v+'%';}
  r.addEventListener('input',u);u();
})();
</script>
</body>
</html>`;
}
