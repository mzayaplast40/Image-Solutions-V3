export type AspectPresetId = 'original' | '16:9' | '9:16' | '1:1' | '4:5' | 'custom';
export type FitMode = 'blur' | 'color' | 'gradient' | 'cover';
export type VideoOutputFormat = 'webm' | 'mp4';
export type RotationDeg = 0 | 90 | 180 | 270;
export type ExportResolution = '720p' | '1080p';
export type ExportFps = 24 | 30 | 60;
export type SpeedOption = 0.5 | 1 | 1.25 | 1.5 | 2;

export interface GradientPreset {
  id: string;
  color1: string;
  color2: string;
  angle: number;
}

export const GRADIENT_PRESETS: readonly GradientPreset[] = [
  { id: 'violet-cyan', color1: '#4c1d95', color2: '#0284c7', angle: 135 },
  { id: 'sunset', color1: '#ea580c', color2: '#be185d', angle: 135 },
  { id: 'midnight', color1: '#0f172a', color2: '#312e81', angle: 180 },
  { id: 'emerald', color1: '#064e3b', color2: '#0d9488', angle: 135 },
  { id: 'berry', color1: '#701a75', color2: '#db2777', angle: 120 },
  { id: 'obsidian', color1: '#18181b', color2: '#3f3f46', angle: 180 },
] as const;

export const SPEED_OPTIONS: readonly SpeedOption[] = [0.5, 1, 1.25, 1.5, 2] as const;
export const FPS_OPTIONS: readonly ExportFps[] = [24, 30, 60] as const;
export const AUDIO_FADE_OPTIONS: readonly number[] = [0, 0.5, 1, 1.5] as const;

export interface AspectPresetMeta {
  id: AspectPresetId;
  ratio: number | null;
  defaultW: number;
  defaultH: number;
  badge: string;
}

export const ASPECT_PRESETS: readonly AspectPresetMeta[] = [
  { id: '16:9', ratio: 16 / 9, defaultW: 1280, defaultH: 720, badge: 'YouTube' },
  { id: '9:16', ratio: 9 / 16, defaultW: 720, defaultH: 1280, badge: 'Reels · TikTok' },
  { id: '1:1', ratio: 1, defaultW: 1080, defaultH: 1080, badge: 'Instagram' },
  { id: '4:5', ratio: 4 / 5, defaultW: 1080, defaultH: 1350, badge: 'IG Feed' },
  { id: 'original', ratio: null, defaultW: 1280, defaultH: 720, badge: 'Source' },
  { id: 'custom', ratio: null, defaultW: 1280, defaultH: 720, badge: 'Custom' },
] as const;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DrawGeometry {
  fg: { sx: number; sy: number; sw: number; sh: number; dx: number; dy: number; dw: number; dh: number };
  bgCover?: { sx: number; sy: number; sw: number; sh: number; dx: number; dy: number; dw: number; dh: number };
}

export interface VideoMimeResult {
  mimeType: string;
  extension: 'webm' | 'mp4';
  actualFormat: VideoOutputFormat;
  isFallback: boolean;
}

export interface StudioFrameOptions {
  mode: FitMode;
  blurPx: number;
  bgColor: string;
  gradColor1: string;
  gradColor2: string;
  gradAngle?: number;
  rotation: RotationDeg;
  flipX: boolean;
  flipY: boolean;
  zoom: number;
  panX: number;
  panY: number;
}

export function toEvenPx(value: number, min = 128, max = 3840): number {
  const clamped = Math.max(min, Math.min(max, Math.round(Number.isFinite(value) ? value : min)));
  return clamped % 2 === 0 ? clamped : clamped - 1;
}

export function getResolutionLongEdge(res: ExportResolution): number {
  return res === '1080p' ? 1920 : 1280;
}

export function normalizeRotation(deg: number): RotationDeg {
  const r = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
  return r === 90 || r === 180 || r === 270 ? r : 0;
}

export function nextRotationCw(deg: RotationDeg): RotationDeg {
  return normalizeRotation(deg + 90);
}

export function nextRotationCcw(deg: RotationDeg): RotationDeg {
  return normalizeRotation(deg - 90);
}

export function getEffectiveSourceDims(
  srcW: number,
  srcH: number,
  rotation: RotationDeg
): { width: number; height: number } {
  const safeW = Math.max(1, Number.isFinite(srcW) ? srcW : 1280);
  const safeH = Math.max(1, Number.isFinite(srcH) ? srcH : 720);
  if (rotation === 90 || rotation === 270) {
    return { width: safeH, height: safeW };
  }
  return { width: safeW, height: safeH };
}

export function clampPanOffset(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-1, Math.min(1, value));
}

export function clampZoom(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(3, value));
}

export function computeAudioFadeGain(
  elapsedSec: number,
  totalSec: number,
  fadeSec: number
): number {
  const safeFade = Math.max(0, Number.isFinite(fadeSec) ? fadeSec : 0);
  if (safeFade <= 0 || totalSec <= 0) return 1;
  const effFade = Math.min(safeFade, totalSec / 2);
  if (effFade <= 0) return 1;
  const safeElapsed = Math.max(0, Math.min(totalSec, Number.isFinite(elapsedSec) ? elapsedSec : 0));
  const fadeIn = safeElapsed < effFade ? safeElapsed / effFade : 1;
  const remaining = totalSec - safeElapsed;
  const fadeOut = remaining < effFade ? remaining / effFade : 1;
  return Math.max(0, Math.min(1, Math.min(fadeIn, fadeOut)));
}

export function computeTargetDimensions(
  srcW: number,
  srcH: number,
  preset: AspectPresetId,
  customW = 1280,
  customH = 720,
  maxLongEdge = 1280
): { width: number; height: number } {
  const safeSW = srcW > 0 && Number.isFinite(srcW) ? srcW : 1280;
  const safeSH = srcH > 0 && Number.isFinite(srcH) ? srcH : 720;

  if (preset === 'original') {
    const longest = Math.max(safeSW, safeSH);
    const scale = longest > maxLongEdge ? maxLongEdge / longest : 1;
    return {
      width: toEvenPx(safeSW * scale, 128, 3840),
      height: toEvenPx(safeSH * scale, 128, 3840),
    };
  }

  if (preset === 'custom') {
    return {
      width: toEvenPx(customW, 128, 3840),
      height: toEvenPx(customH, 128, 3840),
    };
  }

  const meta = ASPECT_PRESETS.find((p) => p.id === preset);
  const ratio = meta?.ratio ?? 16 / 9;
  // Scale to fill maxLongEdge cleanly for both 720p (1280) and 1080p (1920)
  let w: number;
  let h: number;
  if (ratio >= 1) {
    w = maxLongEdge;
    h = maxLongEdge / ratio;
  } else {
    h = maxLongEdge;
    w = maxLongEdge * ratio;
  }
  return {
    width: toEvenPx(w, 128, 3840),
    height: toEvenPx(h, 128, 3840),
  };
}

function computeCoverCrop(srcW: number, srcH: number, dstW: number, dstH: number) {
  const srcAspect = srcW / srcH;
  const dstAspect = dstW / dstH;
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  if (srcAspect > dstAspect) {
    sw = srcH * dstAspect;
    sx = (srcW - sw) / 2;
  } else {
    sh = srcW / dstAspect;
    sy = (srcH - sh) / 2;
  }
  return { sx, sy, sw, sh, dx: 0, dy: 0, dw: dstW, dh: dstH };
}

function computeContainFit(srcW: number, srcH: number, dstW: number, dstH: number) {
  const scale = Math.min(dstW / srcW, dstH / srcH);
  const dw = srcW * scale;
  const dh = srcH * scale;
  const dx = (dstW - dw) / 2;
  const dy = (dstH - dh) / 2;
  return { sx: 0, sy: 0, sw: srcW, sh: srcH, dx, dy, dw, dh };
}

export function computeDrawGeometry(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  mode: FitMode
): DrawGeometry {
  const safeSW = Math.max(1, srcW);
  const safeSH = Math.max(1, srcH);
  const safeDW = Math.max(1, dstW);
  const safeDH = Math.max(1, dstH);

  if (mode === 'cover') {
    return {
      fg: computeCoverCrop(safeSW, safeSH, safeDW, safeDH),
    };
  }

  const fg = computeContainFit(safeSW, safeSH, safeDW, safeDH);
  if (mode === 'blur') {
    return {
      fg,
      bgCover: computeCoverCrop(safeSW, safeSH, safeDW, safeDH),
    };
  }

  return { fg };
}

export function computeTransformedDrawRect(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  mode: FitMode,
  zoom: number,
  panX: number,
  panY: number
): { dx: number; dy: number; dw: number; dh: number; cx: number; cy: number; maxPanX: number; maxPanY: number; scale: number } {
  const safeSW = Math.max(1, srcW);
  const safeSH = Math.max(1, srcH);
  const safeDW = Math.max(1, dstW);
  const safeDH = Math.max(1, dstH);
  const safeZoom = clampZoom(zoom);
  const baseScale =
    mode === 'cover'
      ? Math.max(safeDW / safeSW, safeDH / safeSH)
      : Math.min(safeDW / safeSW, safeDH / safeSH);
  const scale = baseScale * safeZoom;
  const dw = safeSW * scale;
  const dh = safeSH * scale;
  const maxPanX = Math.abs(dw - safeDW) / 2;
  const maxPanY = Math.abs(dh - safeDH) / 2;
  const cx = safeDW / 2 + clampPanOffset(panX) * maxPanX;
  const cy = safeDH / 2 + clampPanOffset(panY) * maxPanY;
  return {
    dx: cx - dw / 2,
    dy: cy - dh / 2,
    dw,
    dh,
    cx,
    cy,
    maxPanX,
    maxPanY,
    scale,
  };
}

export function paintStudioVideoFrame(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLCanvasElement,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  opts: StudioFrameOptions
): void {
  const safeSW = Math.max(1, srcW);
  const safeSH = Math.max(1, srcH);
  const safeDW = Math.max(1, dstW);
  const safeDH = Math.max(1, dstH);

  // 1. Background layer
  if (opts.mode === 'gradient') {
    const angleRad = (((opts.gradAngle ?? 135) - 90) * Math.PI) / 180;
    const halfDiag = Math.hypot(safeDW, safeDH) / 2;
    const x1 = safeDW / 2 - Math.cos(angleRad) * halfDiag;
    const y1 = safeDH / 2 - Math.sin(angleRad) * halfDiag;
    const x2 = safeDW / 2 + Math.cos(angleRad) * halfDiag;
    const y2 = safeDH / 2 + Math.sin(angleRad) * halfDiag;
    const grad = ctx.createLinearGradient(x1, y1, x2, y2);
    grad.addColorStop(0, opts.gradColor1 || '#4c1d95');
    grad.addColorStop(1, opts.gradColor2 || '#0284c7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, safeDW, safeDH);
  } else {
    ctx.fillStyle = opts.mode === 'color' ? opts.bgColor : '#09090b';
    ctx.fillRect(0, 0, safeDW, safeDH);
  }

  const eff = getEffectiveSourceDims(safeSW, safeSH, opts.rotation);
  const rotRad = (opts.rotation * Math.PI) / 180;
  const sxFlip = opts.flipX ? -1 : 1;
  const syFlip = opts.flipY ? -1 : 1;

  if (opts.mode === 'blur') {
    const pad = Math.max(24, opts.blurPx * 2);
    const bgScale = Math.max((safeDW + pad * 2) / eff.width, (safeDH + pad * 2) / eff.height);
    const bgW = safeSW * bgScale;
    const bgH = safeSH * bgScale;
    ctx.save();
    ctx.filter = `blur(${Math.max(4, opts.blurPx)}px) brightness(0.7)`;
    ctx.translate(safeDW / 2, safeDH / 2);
    ctx.rotate(rotRad);
    ctx.scale(sxFlip, syFlip);
    ctx.drawImage(source, -bgW / 2, -bgH / 2, bgW, bgH);
    ctx.restore();
  }

  // 2. Foreground transformed layer
  const rect = computeTransformedDrawRect(
    eff.width,
    eff.height,
    safeDW,
    safeDH,
    opts.mode,
    opts.zoom,
    opts.panX,
    opts.panY
  );
  const drawW = safeSW * rect.scale;
  const drawH = safeSH * rect.scale;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, safeDW, safeDH);
  ctx.clip();
  ctx.translate(rect.cx, rect.cy);
  ctx.rotate(rotRad);
  ctx.scale(sxFlip, syFlip);
  ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

export async function extractVideoFilmstrip(
  videoEl: HTMLVideoElement,
  durationSec: number,
  count = 10
): Promise<string[]> {
  if (!videoEl || !Number.isFinite(durationSec) || durationSec <= 0 || count <= 0) {
    return [];
  }
  const origTime = videoEl.currentTime;
  const wasPaused = videoEl.paused;
  if (!wasPaused) videoEl.pause();

  const thumbW = 96;
  const aspect = videoEl.videoWidth > 0 && videoEl.videoHeight > 0 ? videoEl.videoWidth / videoEl.videoHeight : 16 / 9;
  const thumbH = Math.max(40, Math.round(thumbW / Math.max(0.5, aspect)));
  const c = document.createElement('canvas');
  c.width = thumbW;
  c.height = thumbH;
  const ctx = c.getContext('2d');
  if (!ctx) return [];

  const thumbs: string[] = [];
  const steps = Math.max(1, Math.min(16, Math.round(count)));

  for (let i = 0; i < steps; i++) {
    const t = Math.min(Math.max(0, durationSec - 0.05), ((i + 0.5) / steps) * durationSec);
    try {
      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          videoEl.removeEventListener('seeked', finish);
          resolve();
        };
        videoEl.addEventListener('seeked', finish);
        window.setTimeout(finish, 450);
        try {
          videoEl.currentTime = t;
        } catch {
          finish();
        }
      });
      ctx.drawImage(videoEl, 0, 0, thumbW, thumbH);
      thumbs.push(c.toDataURL('image/jpeg', 0.6));
    } catch {
      // Skip frame errors gracefully
    }
  }

  try {
    videoEl.currentTime = Math.max(0, Math.min(durationSec, origTime));
  } catch {
    // Ignore restore error
  }
  return thumbs;
}

export function generateSyntheticFilmstrip(
  paintFn: (t: number) => HTMLCanvasElement,
  durationSec: number,
  count = 10
): string[] {
  const thumbW = 96;
  const thumbH = 54;
  const c = document.createElement('canvas');
  c.width = thumbW;
  c.height = thumbH;
  const ctx = c.getContext('2d');
  if (!ctx) return [];
  const thumbs: string[] = [];
  for (let i = 0; i < count; i++) {
    const t = ((i + 0.5) / count) * Math.max(0.1, durationSec);
    const src = paintFn(t);
    ctx.drawImage(src, 0, 0, thumbW, thumbH);
    thumbs.push(c.toDataURL('image/jpeg', 0.6));
  }
  return thumbs;
}

export function clampTrimRange(
  startSec: number,
  endSec: number,
  durationSec: number,
  minDurationSec = 0.3
): { start: number; end: number } {
  const dur = Math.max(0, Number.isFinite(durationSec) ? durationSec : 0);
  if (dur <= 0) return { start: 0, end: 0 };
  const minGap = Math.min(minDurationSec, dur);
  let s = Math.max(0, Math.min(dur - minGap, Number.isFinite(startSec) ? startSec : 0));
  let e = Math.max(s + minGap, Math.min(dur, Number.isFinite(endSec) ? endSec : dur));
  if (e - s < minGap) {
    s = Math.max(0, e - minGap);
  }
  return {
    start: Number(s.toFixed(2)),
    end: Number(e.toFixed(2)),
  };
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalTenths = Math.round(safe * 10);
  const tenths = totalTenths % 10;
  const totalSecs = Math.floor(totalTenths / 10);
  const hrs = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}.${tenths}`;
  }
  return `${pad(mins)}:${pad(secs)}.${tenths}`;
}

export function formatFileSize(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe < 1024) return `${Math.round(safe)} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  if (safe < 1024 * 1024 * 1024) return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
  return `${(safe / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function estimateTrimmedBytes(
  originalBytes: number,
  originalDurationSec: number,
  trimmedDurationSec: number
): number {
  if (originalBytes <= 0 || originalDurationSec <= 0 || trimmedDurationSec <= 0) return 0;
  const ratio = Math.min(1.5, trimmedDurationSec / originalDurationSec);
  return Math.round(originalBytes * ratio);
}

export function computeVideoBitrateForExport(
  width: number,
  height: number,
  fps: ExportFps = 30
): number {
  const base = getVideoBitrateBps(width, height);
  const fpsFactor = fps === 60 ? 1.45 : fps === 24 ? 0.88 : 1;
  return Math.round(base * fpsFactor);
}

export function estimateExportBytesPro(
  trimDurationSec: number,
  speed: SpeedOption,
  width: number,
  height: number,
  fps: ExportFps,
  includeAudio = true
): number {
  if (trimDurationSec <= 0 || speed <= 0) return 0;
  const outputDur = trimDurationSec / speed;
  const videoBps = computeVideoBitrateForExport(width, height, fps);
  const audioBps = includeAudio ? 128_000 : 0;
  // ~78% average VBR utilization for realistic estimate
  return Math.round(((videoBps + audioBps) / 8) * outputDur * 0.78);
}

const MP4_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1.4D401F,mp4a.40.2',
  'video/mp4;codecs=h264,aac',
  'video/mp4',
];

const MP4_VIDEO_ONLY_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4;codecs=avc1.4D401F',
  'video/mp4;codecs=h264',
  'video/mp4',
];

const WEBM_CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];

const WEBM_VIDEO_ONLY_CANDIDATES = [
  'video/webm;codecs=vp8',
  'video/webm;codecs=vp9',
  'video/webm',
];

export function pickVideoExportMime(
  preferredFormat: VideoOutputFormat,
  isSupported?: (mime: string) => boolean,
  hasAudio = true
): VideoMimeResult {
  const check =
    isSupported ??
    ((mime: string) =>
      typeof MediaRecorder !== 'undefined' &&
      typeof MediaRecorder.isTypeSupported === 'function' &&
      MediaRecorder.isTypeSupported(mime));

  const primaryList =
    preferredFormat === 'mp4'
      ? hasAudio
        ? MP4_CANDIDATES
        : MP4_VIDEO_ONLY_CANDIDATES
      : hasAudio
        ? WEBM_CANDIDATES
        : WEBM_VIDEO_ONLY_CANDIDATES;
  const fallbackList =
    preferredFormat === 'mp4'
      ? hasAudio
        ? WEBM_CANDIDATES
        : WEBM_VIDEO_ONLY_CANDIDATES
      : hasAudio
        ? MP4_CANDIDATES
        : MP4_VIDEO_ONLY_CANDIDATES;
  const fallbackFormat: VideoOutputFormat = preferredFormat === 'mp4' ? 'webm' : 'mp4';

  for (const mime of primaryList) {
    if (check(mime)) {
      return { mimeType: mime, extension: preferredFormat, actualFormat: preferredFormat, isFallback: false };
    }
  }
  for (const mime of fallbackList) {
    if (check(mime)) {
      return { mimeType: mime, extension: fallbackFormat, actualFormat: fallbackFormat, isFallback: true };
    }
  }
  return { mimeType: '', extension: 'webm', actualFormat: 'webm', isFallback: preferredFormat === 'mp4' };
}

export function buildTrimmedFilename(
  originalName: string,
  preset: AspectPresetId,
  extension: 'webm' | 'mp4'
): string {
  const base = originalName
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'video';
  const ratioTag = preset === 'original' ? 'trimmed' : preset.replace(':', 'x');
  return `${base}-${ratioTag}.${extension}`;
}

export function getVideoBitrateBps(width: number, height: number): number {
  const pixels = width * height;
  if (pixels >= 1920 * 1080 * 0.9) return 5_500_000;
  if (pixels >= 1280 * 720 * 0.8) return 3_500_000;
  return 2_200_000;
}
