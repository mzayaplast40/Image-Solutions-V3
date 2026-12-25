export type CaptureSurface = 'monitor' | 'window' | 'browser';
export type PipPosition = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
export type PipSize = 'sm' | 'md' | 'lg';
export type PipShape = 'circle' | 'rounded' | 'rect';
export type OutputFormat = 'webm' | 'mp4';
export type VideoQuality = '720p' | '1080p' | 'source';
export type FrameRateOption = 24 | 30 | 60;
export type CountdownOption = 0 | 3 | 5;
export type RecorderStatus =
  | 'idle'
  | 'preparing'
  | 'countdown'
  | 'recording'
  | 'paused'
  | 'stopped';

export interface PipRect {
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
}

export interface MimePickResult {
  mimeType: string;
  extension: 'webm' | 'mp4';
  actualFormat: OutputFormat;
  isFallback: boolean;
}

export interface RecordingClip {
  id: string;
  url: string;
  blob: Blob;
  filename: string;
  mimeType: string;
  extension: 'webm' | 'mp4';
  actualFormat: OutputFormat;
  durationSec: number;
  sizeBytes: number;
  width: number;
  height: number;
  createdAt: number;
}

export const PIP_SIZE_RATIO: Record<PipSize, number> = {
  sm: 0.16,
  md: 0.22,
  lg: 0.29,
};

export const QUALITY_TARGET_HEIGHT: Record<Exclude<VideoQuality, 'source'>, number> = {
  '720p': 720,
  '1080p': 1080,
};

export function toEvenDimension(value: number, min = 2): number {
  const safe = Math.max(min, Math.round(Number.isFinite(value) ? value : min));
  return safe % 2 === 0 ? safe : safe - 1;
}

export function computeCanvasDimensions(
  srcW: number,
  srcH: number,
  quality: VideoQuality
): { width: number; height: number } {
  const rawW = srcW > 0 && Number.isFinite(srcW) ? srcW : 1280;
  const rawH = srcH > 0 && Number.isFinite(srcH) ? srcH : 720;

  if (quality === 'source') {
    return {
      width: toEvenDimension(rawW, 320),
      height: toEvenDimension(rawH, 180),
    };
  }

  const targetH = QUALITY_TARGET_HEIGHT[quality];
  if (rawH <= targetH) {
    return {
      width: toEvenDimension(rawW, 320),
      height: toEvenDimension(rawH, 180),
    };
  }

  const scale = targetH / rawH;
  return {
    width: toEvenDimension(rawW * scale, 320),
    height: toEvenDimension(targetH, 180),
  };
}

export function computePipRect(
  canvasW: number,
  canvasH: number,
  camW: number,
  camH: number,
  position: PipPosition,
  size: PipSize,
  shape: PipShape,
  marginRatio = 0.03
): PipRect {
  const safeCW = Math.max(100, canvasW);
  const safeCH = Math.max(100, canvasH);
  const margin = Math.round(Math.min(safeCW, safeCH) * Math.max(0.01, Math.min(0.08, marginRatio)));
  const ratio = PIP_SIZE_RATIO[size] ?? PIP_SIZE_RATIO.md;

  if (shape === 'circle') {
    const diameter = Math.max(64, Math.round(Math.min(safeCW, safeCH) * (ratio * 1.15)));
    const x = position.endsWith('right') ? safeCW - diameter - margin : margin;
    const y = position.startsWith('bottom') ? safeCH - diameter - margin : margin;
    return { x, y, w: diameter, h: diameter, radius: diameter / 2 };
  }

  const aspect = camW > 0 && camH > 0 ? camW / camH : 16 / 9;
  const w = Math.max(80, Math.round(safeCW * ratio));
  const h = Math.max(60, Math.round(w / Math.max(0.6, Math.min(2.4, aspect))));
  const clampedH = Math.min(h, Math.round(safeCH * 0.45));
  const x = position.endsWith('right') ? safeCW - w - margin : margin;
  const y = position.startsWith('bottom') ? safeCH - clampedH - margin : margin;
  const radius = shape === 'rounded' ? Math.round(Math.min(w, clampedH) * 0.1) : 0;

  return { x, y, w, h: clampedH, radius };
}

const MP4_MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1.4D401F,mp4a.40.2',
  'video/mp4;codecs=h264,aac',
  'video/mp4',
];

const WEBM_MIME_CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];

export function pickSupportedMimeType(
  preferredFormat: OutputFormat,
  isSupported?: (mime: string) => boolean
): MimePickResult {
  const check =
    isSupported ??
    ((mime: string) =>
      typeof MediaRecorder !== 'undefined' &&
      typeof MediaRecorder.isTypeSupported === 'function' &&
      MediaRecorder.isTypeSupported(mime));

  if (preferredFormat === 'mp4') {
    for (const mime of MP4_MIME_CANDIDATES) {
      if (check(mime)) {
        return { mimeType: mime, extension: 'mp4', actualFormat: 'mp4', isFallback: false };
      }
    }
    for (const mime of WEBM_MIME_CANDIDATES) {
      if (check(mime)) {
        return { mimeType: mime, extension: 'webm', actualFormat: 'webm', isFallback: true };
      }
    }
    return { mimeType: '', extension: 'webm', actualFormat: 'webm', isFallback: true };
  }

  for (const mime of WEBM_MIME_CANDIDATES) {
    if (check(mime)) {
      return { mimeType: mime, extension: 'webm', actualFormat: 'webm', isFallback: false };
    }
  }
  for (const mime of MP4_MIME_CANDIDATES) {
    if (check(mime)) {
      return { mimeType: mime, extension: 'mp4', actualFormat: 'mp4', isFallback: true };
    }
  }
  return { mimeType: '', extension: 'webm', actualFormat: 'webm', isFallback: false };
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function formatFileSize(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe < 1024) return `${Math.round(safe)} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  if (safe < 1024 * 1024 * 1024) return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
  return `${(safe / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function buildRecordingFilename(
  extension: 'webm' | 'mp4',
  date: Date = new Date(),
  prefix = 'image-solutions-recording'
): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join('-');
  const time = [pad(date.getHours()), pad(date.getMinutes()), pad(date.getSeconds())].join('-');
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'recording';
  return `${safePrefix}-${stamp}_${time}.${extension}`;
}

export function buildDisplayMediaConstraints(
  surface: CaptureSurface,
  includeSystemAudio: boolean,
  quality: VideoQuality,
  fps: FrameRateOption
): DisplayMediaStreamOptions & {
  preferCurrentTab?: boolean;
  selfBrowserSurface?: 'include' | 'exclude';
  systemAudio?: 'include' | 'exclude';
} {
  const videoConstraints: MediaTrackConstraints & { displaySurface?: CaptureSurface } = {
    displaySurface: surface,
    frameRate: { ideal: fps, max: 60 },
  };
  if (quality === '720p') {
    videoConstraints.height = { ideal: 720, max: 720 };
  } else if (quality === '1080p') {
    videoConstraints.height = { ideal: 1080, max: 1080 };
  }

  return {
    video: videoConstraints,
    audio: includeSystemAudio
      ? {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        }
      : false,
    preferCurrentTab: false,
    selfBrowserSurface: 'exclude',
    systemAudio: includeSystemAudio ? 'include' : 'exclude',
  };
}

export function getRecommendedBitrateBps(quality: VideoQuality, fps: FrameRateOption): number {
  const base = quality === '720p' ? 3_000_000 : quality === '1080p' ? 5_500_000 : 6_500_000;
  if (fps === 60) return Math.round(base * 1.35);
  if (fps === 24) return Math.round(base * 0.85);
  return base;
}

export function resolveAudioMixMode(
  hasSystemAudio: boolean,
  hasMicAudio: boolean
): 'none' | 'direct-system' | 'direct-mic' | 'mix-both' {
  if (hasSystemAudio && hasMicAudio) return 'mix-both';
  if (hasSystemAudio) return 'direct-system';
  if (hasMicAudio) return 'direct-mic';
  return 'none';
}

export function isScreenCaptureSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices !== 'undefined' &&
    typeof navigator.mediaDevices.getDisplayMedia === 'function' &&
    typeof MediaRecorder !== 'undefined'
  );
}

export type ExportHubFormat = 'webm' | 'mp4' | 'mp3' | 'wav';
export type ExportHubQuality = 'high' | 'balanced' | 'compact';

export const PIP_POSITION_CYCLE: readonly PipPosition[] = [
  'bottom-right',
  'bottom-left',
  'top-left',
  'top-right',
] as const;

export function getNextPipPosition(current: PipPosition): PipPosition {
  const idx = PIP_POSITION_CYCLE.indexOf(current);
  return PIP_POSITION_CYCLE[(idx + 1) % PIP_POSITION_CYCLE.length];
}

export function formatClockHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export function formatMegabytes(bytes: number): string {
  const mb = Math.max(0, Number.isFinite(bytes) ? bytes : 0) / (1024 * 1024);
  return `${mb.toFixed(mb >= 100 ? 1 : 2)} MB`;
}

export function sanitizeCustomFilename(rawName: string, extension: string): string {
  const cleanExt = extension.replace(/^\.+/, '').toLowerCase() || 'webm';
  const stripped = rawName
    .trim()
    .replace(/\.(webm|mp4|mp3|wav|png)$/i, '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  const base = stripped || 'image-solutions-recording';
  return `${base}.${cleanExt}`;
}

export function buildScreenshotFilename(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
  const time = [pad(date.getHours()), pad(date.getMinutes()), pad(date.getSeconds())].join('-');
  return `screenshot-${stamp}_${time}.png`;
}

export function captureCanvasScreenshotBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to capture canvas screenshot'));
    }, 'image/png');
  });
}

export function captureVideoScreenshotBlob(video: HTMLVideoElement): Promise<Blob> {
  if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
    return Promise.reject(new Error('Video frame not ready'));
  }
  const w = video.videoWidth;
  const h = video.videoHeight;
  const temp = document.createElement('canvas');
  temp.width = w;
  temp.height = h;
  const ctx = temp.getContext('2d');
  if (!ctx) return Promise.reject(new Error('Canvas context unavailable'));
  ctx.drawImage(video, 0, 0, w, h);
  return captureCanvasScreenshotBlob(temp);
}

export function getExportQualityMultiplier(quality: ExportHubQuality): number {
  if (quality === 'high') return 1.0;
  if (quality === 'compact') return 0.45;
  return 0.72;
}

export function getExportMp3Bitrate(quality: ExportHubQuality): 96 | 128 | 256 {
  if (quality === 'high') return 256;
  if (quality === 'compact') return 96;
  return 128;
}

export function getExportWavSampleRate(quality: ExportHubQuality): 22050 | 44100 | 48000 {
  if (quality === 'high') return 48000;
  if (quality === 'compact') return 22050;
  return 44100;
}

export async function transcodeBlobWithQuality(
  clip: RecordingClip,
  targetFormat: 'webm' | 'mp4',
  quality: ExportHubQuality,
  onProgress?: (pct: number) => void
): Promise<{ blob: Blob; extension: 'webm' | 'mp4'; mimeType: string; isFallback: boolean }> {
  // Fast path: keep original recording untouched when format matches and quality is high
  if (targetFormat === clip.extension && quality === 'high') {
    onProgress?.(100);
    return {
      blob: clip.blob,
      extension: clip.extension,
      mimeType: clip.mimeType,
      isFallback: false,
    };
  }

  const mimeInfo = pickSupportedMimeType(targetFormat);
  if (targetFormat === 'mp4' && mimeInfo.isFallback) {
    // Browser cannot natively encode MP4 via MediaRecorder; return original honestly
    onProgress?.(100);
    return {
      blob: clip.blob,
      extension: clip.extension,
      mimeType: clip.mimeType,
      isFallback: true,
    };
  }

  // Real local re-encode via hidden video + canvas + silent AudioContext routing
  return new Promise((resolve) => {
    const tempUrl = URL.createObjectURL(clip.blob);
    const video = document.createElement('video');
    video.src = tempUrl;
    video.muted = false;
    video.playsInline = true;
    video.preload = 'auto';

    let finished = false;
    let rafId = 0;
    let audioCtx: AudioContext | null = null;
    let safetyTimer = 0;

    const cleanup = () => {
      if (safetyTimer) {
        window.clearTimeout(safetyTimer);
        safetyTimer = 0;
      }
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (audioCtx) {
        audioCtx.close().catch(() => undefined);
        audioCtx = null;
      }
      URL.revokeObjectURL(tempUrl);
      video.src = '';
    };

    const fallbackOriginal = (isFallback: boolean) => {
      if (finished) return;
      finished = true;
      cleanup();
      onProgress?.(100);
      resolve({
        blob: clip.blob,
        extension: clip.extension,
        mimeType: clip.mimeType,
        isFallback,
      });
    };

    // Safety timeout prevents UI hanging if metadata or ended event never fires
    const maxWaitMs = Math.max(25_000, Math.round(clip.durationSec * 2500) + 15_000);
    safetyTimer = window.setTimeout(() => fallbackOriginal(targetFormat === 'mp4'), maxWaitMs);

    video.onerror = () => fallbackOriginal(targetFormat === 'mp4');

    video.onloadedmetadata = async () => {
      try {
        const scale = quality === 'compact' ? 0.75 : 1;
        const w = toEvenDimension((video.videoWidth || clip.width) * scale, 320);
        const h = toEvenDimension((video.videoHeight || clip.height) * scale, 180);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return fallbackOriginal(targetFormat === 'mp4');

        const baseBps = quality === 'high' ? 5_500_000 : quality === 'compact' ? 1_800_000 : 3_200_000;
        const stream = canvas.captureStream(30);

        // Route audio silently into the recording stream without playing through speakers
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            audioCtx = new AudioCtx();
            const source = audioCtx.createMediaElementSource(video);
            const dest = audioCtx.createMediaStreamDestination();
            source.connect(dest);
            dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
          } else {
            const vWithCapture = video as HTMLVideoElement & {
              captureStream?: () => MediaStream;
              mozCaptureStream?: () => MediaStream;
            };
            const mediaStream = vWithCapture.captureStream?.() || vWithCapture.mozCaptureStream?.();
            mediaStream?.getAudioTracks().forEach((t) => stream.addTrack(t));
          }
        } catch {
          // Proceed video-only if audio graph routing is unavailable
        }

        const opts: MediaRecorderOptions = { videoBitsPerSecond: baseBps };
        if (mimeInfo.mimeType) opts.mimeType = mimeInfo.mimeType;

        let recorder: MediaRecorder;
        try {
          recorder = new MediaRecorder(stream, opts);
        } catch {
          return fallbackOriginal(targetFormat === 'mp4');
        }

        const chunks: Blob[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };

        const dur =
          Number.isFinite(video.duration) && video.duration > 0
            ? video.duration
            : Math.max(1, clip.durationSec);

        const drawLoop = () => {
          if (finished) return;
          ctx.drawImage(video, 0, 0, w, h);
          const pct = Math.min(97, Math.round((video.currentTime / dur) * 100));
          onProgress?.(pct);
          if (!video.paused && !video.ended) {
            rafId = requestAnimationFrame(drawLoop);
          }
        };

        recorder.onstop = () => {
          if (finished) return;
          finished = true;
          const outMime = chunks[0]?.type || mimeInfo.mimeType || 'video/webm';
          const outExt: 'mp4' | 'webm' = outMime.includes('mp4') ? 'mp4' : 'webm';
          const outBlob = new Blob(chunks, { type: outMime });
          cleanup();
          onProgress?.(100);
          resolve({
            blob: outBlob,
            extension: outExt,
            mimeType: outMime,
            isFallback: targetFormat === 'mp4' && outExt !== 'mp4',
          });
        };

        video.onended = () => {
          if (recorder.state !== 'inactive') recorder.stop();
        };

        if (audioCtx && audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => undefined);
        }
        recorder.start(200);
        await video.play();
        rafId = requestAnimationFrame(drawLoop);
      } catch {
        fallbackOriginal(targetFormat === 'mp4');
      }
    };
  });
}
