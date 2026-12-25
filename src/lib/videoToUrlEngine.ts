export const VIDEO_DATA_URI_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export type VideoEmbedWidthMode = 'responsive' | '1280' | '720' | '640' | 'original';

export interface VideoEmbedOptions {
  src: string;
  mimeType: string;
  posterDataUri?: string;
  includePoster: boolean;
  widthMode: VideoEmbedWidthMode;
  naturalWidth?: number;
  naturalHeight?: number;
  controls: boolean;
  autoplay: boolean;
  loop: boolean;
  muted: boolean;
  playsinline: boolean;
  preload: 'metadata' | 'auto' | 'none';
  fallbackText?: string;
}

export interface CapturedPosterResult {
  blob: Blob;
  dataUri: string;
  mimeType: string;
  fileExtension: 'webp' | 'jpg';
  width: number;
  height: number;
  bytes: number;
}

export function formatVideoDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function normalizeVideoMimeType(fileType: string, fileName: string): string {
  const cleanType = (fileType || '').trim().toLowerCase();
  if (cleanType.startsWith('video/')) {
    if (cleanType === 'video/quicktime') return 'video/mp4';
    return cleanType;
  }
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.ogv') || lower.endsWith('.ogg')) return 'video/ogg';
  if (lower.endsWith('.m4v') || lower.endsWith('.mov') || lower.endsWith('.mp4')) return 'video/mp4';
  return 'video/mp4';
}

export function buildHtml5VideoEmbed(opts: VideoEmbedOptions): string {
  const attrs: string[] = [];

  if (opts.widthMode === 'responsive') {
    attrs.push('style="width:100%;max-width:100%;height:auto;border-radius:12px"');
  } else if (opts.widthMode === 'original' && opts.naturalWidth && opts.naturalHeight) {
    attrs.push(`width="${opts.naturalWidth}"`);
    attrs.push(`height="${opts.naturalHeight}"`);
  } else if (opts.widthMode !== 'original') {
    const px = Number(opts.widthMode) || 720;
    attrs.push(`width="${px}"`);
    if (opts.naturalWidth && opts.naturalHeight) {
      const h = Math.max(1, Math.round((opts.naturalHeight * px) / opts.naturalWidth));
      attrs.push(`height="${h}"`);
    }
  }

  if (opts.controls) attrs.push('controls');
  if (opts.autoplay) attrs.push('autoplay');
  if (opts.loop) attrs.push('loop');
  if (opts.muted || opts.autoplay) attrs.push('muted');
  if (opts.playsinline) attrs.push('playsinline');
  attrs.push(`preload="${opts.preload}"`);

  if (opts.includePoster && opts.posterDataUri) {
    attrs.push(`poster="${opts.posterDataUri}"`);
  }

  const safeSrc = opts.src || 'blob:...';
  const safeMime = opts.mimeType || 'video/mp4';
  const fallback =
    opts.fallbackText || 'Your browser does not support HTML5 video playback.';

  return `<video ${attrs.join(' ')}>\n  <source src="${safeSrc}" type="${safeMime}" />\n  ${fallback}\n</video>`;
}

export function buildSelfContainedVideoHtmlPage(
  embedHtml: string,
  title: string
): string {
  const safeTitle = title.replace(/[<>&"]/g, '');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle || 'HTML5 Video Embed'}</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0b1120; font-family: system-ui, sans-serif; padding: 24px; box-sizing: border-box; }
    .player-wrap { width: 100%; max-width: 920px; }
  </style>
</head>
<body>
  <div class="player-wrap">
    ${embedHtml.split('\n').join('\n    ')}
  </div>
</body>
</html>`;
}

export function readBlobAsDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read video as Data URI'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

export async function captureVideoPosterFrame(
  videoEl: HTMLVideoElement,
  format: 'webp' | 'jpeg',
  qualityPercent: number
): Promise<CapturedPosterResult> {
  const w = videoEl.videoWidth || 640;
  const h = videoEl.videoHeight || 360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }
  if (format === 'jpeg') {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(videoEl, 0, 0, w, h);

  const mimeType = format === 'webp' ? 'image/webp' : 'image/jpeg';
  const q = Math.min(1, Math.max(0.2, qualityPercent / 100));

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Poster frame capture failed'))),
      mimeType,
      q
    );
  });

  const dataUri = await readBlobAsDataUri(blob);
  return {
    blob,
    dataUri,
    mimeType: blob.type || mimeType,
    fileExtension: format === 'webp' ? 'webp' : 'jpg',
    width: w,
    height: h,
    bytes: blob.size,
  };
}

export async function createDemoSampleVideoFile(): Promise<File> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder is unavailable in this browser');
  }

  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof canvas.captureStream !== 'function') {
    throw new Error('Canvas stream capture is unavailable in this browser');
  }

  const preferredMimes = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  const selectedMime = preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';

  const stream = canvas.captureStream(24);
  const recorder = selectedMime
    ? new MediaRecorder(stream, { mimeType: selectedMime, videoBitsPerSecond: 900_000 })
    : new MediaRecorder(stream);

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  let frame = 0;
  const totalFrames = 60; // ~2.5 seconds at 24fps

  const drawFrame = () => {
    const progress = frame / totalFrames;
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, '#1e1b4b');
    grad.addColorStop(0.5, '#4c1d95');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Animated floating accent orb
    const orbX = 120 + Math.sin(progress * Math.PI * 2) * 140 + progress * 220;
    const orbY = 180 + Math.cos(progress * Math.PI * 2) * 45;
    const orb = ctx.createRadialGradient(orbX, orbY, 10, orbX, orbY, 110);
    orb.addColorStop(0, 'rgba(236, 72, 153, 0.85)');
    orb.addColorStop(1, 'rgba(139, 92, 246, 0)');
    ctx.fillStyle = orb;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Progress pill & label
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(64, 108, 512, 144);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(64, 108, 512, 144);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HTML5 Video Embed Studio', 320, 168);

    ctx.fillStyle = '#c4b5fd';
    ctx.font = '600 16px monospace';
    ctx.fillText(`640x360 · ${(progress * 2.5).toFixed(1)}s / 2.5s`, 320, 204);

    // Progress bar at bottom
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(64, 276, 512, 8);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(64, 276, 512 * progress, 8);
  };

  return new Promise<File>((resolve, reject) => {
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      const mime = recorder.mimeType || selectedMime || 'video/webm';
      const cleanExt = mime.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: mime });
      resolve(new File([blob], `sample-demo-clip.${cleanExt}`, { type: mime }));
    };
    recorder.onerror = () => {
      stream.getTracks().forEach((track) => track.stop());
      reject(new Error('Failed to synthesize sample video clip'));
    };

    recorder.start(100);
    const interval = window.setInterval(() => {
      drawFrame();
      frame += 1;
      if (frame >= totalFrames) {
        window.clearInterval(interval);
        recorder.stop();
      }
    }, 42);
  });
}
