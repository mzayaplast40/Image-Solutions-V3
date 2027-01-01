import {
  compressVideoInBrowser,
  computeScaledVideoDimensions,
  type VideoCompressionOptions,
} from './videoCompressorEngine.ts';

export type TargetSizePresetId =
  | 'under-8mb'
  | 'discord-10mb'
  | 'whatsapp-16mb'
  | 'discord-20mb'
  | 'email-25mb'
  | 'limit-50mb'
  | 'custom';

export type TargetVideoCodec = 'h264' | 'vp9' | 'av1';
export type TargetAudioMode = 'keep' | 'mute' | 'mono-voice';
export type TargetResolutionCap = 'original' | 1080 | 720 | 480 | 360;
export type TargetFpsCap = 'original' | 30 | 24;

export interface TargetSizePresetMeta {
  id: Exclude<TargetSizePresetId, 'custom'>;
  targetMB: number;
  platformTag?: 'Discord' | 'WhatsApp' | 'Email';
  defaultShortSide: TargetResolutionCap;
}

export const TARGET_SIZE_PRESETS: ReadonlyArray<TargetSizePresetMeta> = [
  { id: 'under-8mb', targetMB: 8, defaultShortSide: 480 },
  { id: 'discord-10mb', targetMB: 10, platformTag: 'Discord', defaultShortSide: 480 },
  { id: 'whatsapp-16mb', targetMB: 16, platformTag: 'WhatsApp', defaultShortSide: 720 },
  { id: 'discord-20mb', targetMB: 20, platformTag: 'Discord', defaultShortSide: 720 },
  { id: 'email-25mb', targetMB: 25, platformTag: 'Email', defaultShortSide: 720 },
  { id: 'limit-50mb', targetMB: 50, defaultShortSide: 1080 },
];

export interface CodecSupportDetail {
  supported: boolean;
  hardwareAccelerated: boolean;
}

export interface VideoCodecCapabilities {
  hasWebCodecs: boolean;
  hasWorker: boolean;
  h264: CodecSupportDetail;
  vp9: CodecSupportDetail;
  av1: CodecSupportDetail;
  aacAudio: boolean;
  opusAudio: boolean;
}

export interface TargetBitrateBudget {
  targetBytes: number;
  durationSec: number;
  usableBytes: number;
  containerOverheadBytes: number;
  videoBitrateBps: number;
  audioBitrateBps: number;
  totalBitrateBps: number;
  estimatedOutputBytes: number;
  feasible: boolean;
  minFeasibleMB: number;
  qualityTier: 'high' | 'balanced' | 'compact' | 'extreme';
  recommendedShortSide: Exclude<TargetResolutionCap, 'original'>;
  recommendedFps: 30 | 24;
}

export interface TargetSizeCompressionOptions {
  presetId: TargetSizePresetId;
  targetMB: number;
  codec: TargetVideoCodec;
  resolutionCap: TargetResolutionCap;
  fpsCap: TargetFpsCap;
  audioMode: TargetAudioMode;
  preferHardware: boolean;
}

export interface CompressionPassSummary {
  passIndex: number;
  width: number;
  height: number;
  fps: number;
  videoBitrateBps: number;
  audioBitrateBps: number;
  outputBytes: number;
  withinTarget: boolean;
  durationMs: number;
}

export interface TargetCompressionResult {
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
  codec: TargetVideoCodec;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  originalBytes: number;
  compressedBytes: number;
  targetBytes: number;
  withinTarget: boolean;
  savedPercent: number;
  videoBitrateBps: number;
  audioBitrateBps: number;
  audioMode: TargetAudioMode;
  engineUsed: 'webcodecs-worker' | 'webcodecs-main' | 'mediarecorder-fallback';
  hardwareAccelerated: boolean;
  passes: CompressionPassSummary[];
  suggestedFileName: string;
  reportJson: string;
  reportHtml: string;
}

export interface TargetCompressionProgress {
  passIndex: number;
  maxPasses: number;
  passPercent: number;
  overallPercent: number;
  etaSeconds: number | null;
  phase: 'probing' | 'encoding' | 'verifying' | 're-encoding' | 'fallback';
}

export const DEFAULT_TARGET_SIZE_OPTIONS: TargetSizeCompressionOptions = {
  presetId: 'whatsapp-16mb',
  targetMB: 16,
  codec: 'h264',
  resolutionCap: 720,
  fpsCap: 30,
  audioMode: 'keep',
  preferHardware: true,
};

const MIN_VIDEO_BITRATE_BPS = 45_000;

/**
 * Compute exact bitrate budget from target bytes, duration, and audio mode.
 * Accounts for safety margin and container/header overhead so pass 1 lands cleanly under target.
 */
export function computeTargetBitrateBudget(params: {
  targetMB: number;
  durationSec: number;
  audioMode: TargetAudioMode;
  safeMargin?: number;
  containerOverheadRatio?: number;
}): TargetBitrateBudget {
  const safeTargetMB = Math.max(0.5, Number.isFinite(params.targetMB) ? params.targetMB : 16);
  const targetBytes = Math.round(safeTargetMB * 1024 * 1024);
  const durationSec = Math.max(0.5, Number.isFinite(params.durationSec) ? params.durationSec : 1);
  const safeMargin = params.safeMargin ?? 0.94;
  const overheadRatio = params.containerOverheadRatio ?? 0.018;

  const containerOverheadBytes = Math.round(targetBytes * overheadRatio) + 6144;
  const usableBytes = Math.max(16_384, Math.floor(targetBytes * safeMargin) - containerOverheadBytes);
  const totalBudgetBps = Math.floor((usableBytes * 8) / durationSec);

  let audioBitrateBps = 0;
  if (params.audioMode === 'mono-voice') {
    audioBitrateBps = Math.min(48_000, Math.max(24_000, Math.floor(totalBudgetBps * 0.14)));
  } else if (params.audioMode === 'keep') {
    if (totalBudgetBps >= 1_100_000) audioBitrateBps = 128_000;
    else if (totalBudgetBps >= 600_000) audioBitrateBps = 96_000;
    else if (totalBudgetBps >= 280_000) audioBitrateBps = 64_000;
    else audioBitrateBps = Math.min(48_000, Math.max(24_000, Math.floor(totalBudgetBps * 0.18)));
  }

  const rawVideoBitrateBps = totalBudgetBps - audioBitrateBps;
  const feasible = rawVideoBitrateBps >= MIN_VIDEO_BITRATE_BPS;
  const videoBitrateBps = Math.max(MIN_VIDEO_BITRATE_BPS, Math.min(18_000_000, rawVideoBitrateBps));
  const totalBitrateBps = videoBitrateBps + audioBitrateBps;

  const minTotalBps = MIN_VIDEO_BITRATE_BPS + (params.audioMode === 'mute' ? 0 : 24_000);
  const minFeasibleBytes = ((minTotalBps * durationSec) / 8 + 6144) / Math.max(0.5, safeMargin * (1 - overheadRatio));
  const minFeasibleMB = Math.ceil((minFeasibleBytes / (1024 * 1024)) * 10) / 10;

  const estimatedOutputBytes = Math.round(((totalBitrateBps / 8) * durationSec) + containerOverheadBytes);

  let recommendedShortSide: Exclude<TargetResolutionCap, 'original'> = 1080;
  let recommendedFps: 30 | 24 = 30;
  let qualityTier: TargetBitrateBudget['qualityTier'] = 'high';

  const videoKbps = videoBitrateBps / 1000;
  if (videoKbps < 260) {
    recommendedShortSide = 360;
    recommendedFps = 24;
    qualityTier = 'extreme';
  } else if (videoKbps < 620) {
    recommendedShortSide = 480;
    recommendedFps = 24;
    qualityTier = 'compact';
  } else if (videoKbps < 1650) {
    recommendedShortSide = 720;
    recommendedFps = 30;
    qualityTier = 'balanced';
  } else {
    recommendedShortSide = 1080;
    recommendedFps = 30;
    qualityTier = 'high';
  }

  return {
    targetBytes,
    durationSec,
    usableBytes,
    containerOverheadBytes,
    videoBitrateBps,
    audioBitrateBps,
    totalBitrateBps,
    estimatedOutputBytes,
    feasible,
    minFeasibleMB,
    qualityTier,
    recommendedShortSide,
    recommendedFps,
  };
}

export interface NextPassPlan {
  videoBitrateBps: number;
  audioBitrateBps: number;
  shortSideCap: Exclude<TargetResolutionCap, 'original'> | null;
  fpsCap: number;
}

/** Compute tightened encoding parameters after an overshoot pass. */
export function computeNextPassAdjustment(params: {
  targetBytes: number;
  actualBytes: number;
  currentVideoBitrateBps: number;
  currentAudioBitrateBps: number;
  currentShortSideCap: Exclude<TargetResolutionCap, 'original'> | null;
  currentFps: number;
  passIndex: number;
}): NextPassPlan | null {
  if (params.actualBytes <= params.targetBytes) {
    return null;
  }

  const safetyRatio = (params.targetBytes * 0.94) / Math.max(1, params.actualBytes);
  const clampedScale = Math.min(0.9, Math.max(0.32, safetyRatio));

  const nextVideoBitrateBps = Math.max(
    32_000,
    Math.floor(params.currentVideoBitrateBps * clampedScale)
  );
  const nextAudioBitrateBps =
    params.currentAudioBitrateBps > 0 && params.passIndex >= 2
      ? Math.max(24_000, Math.min(params.currentAudioBitrateBps, 48_000))
      : params.currentAudioBitrateBps;

  let nextShortSide = params.currentShortSideCap;
  if (params.passIndex >= 2 || clampedScale < 0.72) {
    if (!nextShortSide || nextShortSide > 720) nextShortSide = 720;
    else if (nextShortSide > 480) nextShortSide = 480;
    else if (nextShortSide > 360) nextShortSide = 360;
  }

  const nextFps =
    params.passIndex >= 2 && params.currentFps > 24
      ? 24
      : Math.max(15, Math.min(30, params.currentFps || 24));

  return {
    videoBitrateBps: nextVideoBitrateBps,
    audioBitrateBps: nextAudioBitrateBps,
    shortSideCap: nextShortSide,
    fpsCap: nextFps,
  };
}

export function resolveContainerForCodec(codec: TargetVideoCodec): {
  extension: 'mp4' | 'webm';
  mimeType: string;
} {
  if (codec === 'vp9') {
    return { extension: 'webm', mimeType: 'video/webm' };
  }
  return { extension: 'mp4', mimeType: 'video/mp4' };
}

export function buildTargetCompressedFileName(
  originalName: string,
  targetMB: number,
  extension: 'mp4' | 'webm'
): string {
  const base =
    originalName
      .replace(/\.[^.]+$/, '')
      .replace(/[^\w\u0600-\u06FF-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'video';
  const mbTag = Number.isInteger(targetMB) ? `${targetMB}MB` : `${targetMB.toFixed(1)}MB`;
  return `${base}-${mbTag}.${extension}`;
}

async function probeVideoEncoderCodec(
  codecStrings: string[],
  hardwareAcceleration: 'prefer-hardware' | 'prefer-software'
): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoEncoder.isConfigSupported !== 'function') {
    return false;
  }
  for (const codec of codecStrings) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width: 1280,
        height: 720,
        bitrate: 1_500_000,
        framerate: 30,
        hardwareAcceleration,
      });
      if (support.supported) return true;
    } catch {
      // ignore unsupported codec string
    }
  }
  return false;
}

async function probeAudioEncoderCodec(codec: string): Promise<boolean> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioEncoder.isConfigSupported !== 'function') {
    return false;
  }
  try {
    const support = await AudioEncoder.isConfigSupported({
      codec,
      sampleRate: 48000,
      numberOfChannels: 2,
      bitrate: 128_000,
    });
    return Boolean(support.supported);
  } catch {
    return false;
  }
}

export async function detectVideoCodecCapabilities(): Promise<VideoCodecCapabilities> {
  const hasWebCodecs = typeof VideoEncoder !== 'undefined' && typeof VideoDecoder !== 'undefined';
  const hasWorker = typeof Worker !== 'undefined';
  if (!hasWebCodecs) {
    return {
      hasWebCodecs: false,
      hasWorker,
      h264: { supported: false, hardwareAccelerated: false },
      vp9: { supported: false, hardwareAccelerated: false },
      av1: { supported: false, hardwareAccelerated: false },
      aacAudio: false,
      opusAudio: false,
    };
  }

  const [
    h264Hw,
    h264Sw,
    vp9Hw,
    vp9Sw,
    av1Hw,
    av1Sw,
    aacAudio,
    opusAudio,
  ] = await Promise.all([
    probeVideoEncoderCodec(['avc1.4d002a', 'avc1.42E01E'], 'prefer-hardware'),
    probeVideoEncoderCodec(['avc1.4d002a', 'avc1.42E01E'], 'prefer-software'),
    probeVideoEncoderCodec(['vp09.00.31.08', 'vp09.00.10.08'], 'prefer-hardware'),
    probeVideoEncoderCodec(['vp09.00.31.08', 'vp09.00.10.08'], 'prefer-software'),
    probeVideoEncoderCodec(['av01.0.04M.08', 'av01.0.05M.08'], 'prefer-hardware'),
    probeVideoEncoderCodec(['av01.0.04M.08', 'av01.0.05M.08'], 'prefer-software'),
    probeAudioEncoderCodec('mp4a.40.2'),
    probeAudioEncoderCodec('opus'),
  ]);

  return {
    hasWebCodecs,
    hasWorker,
    h264: { supported: h264Hw || h264Sw, hardwareAccelerated: h264Hw },
    vp9: { supported: vp9Hw || vp9Sw, hardwareAccelerated: vp9Hw },
    av1: { supported: av1Hw || av1Sw, hardwareAccelerated: av1Hw },
    aacAudio,
    opusAudio,
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatMB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function buildCompressionReportData(params: {
  fileName: string;
  originalBytes: number;
  compressedBytes: number;
  targetBytes: number;
  withinTarget: boolean;
  codec: TargetVideoCodec;
  extension: 'mp4' | 'webm';
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  videoBitrateBps: number;
  audioBitrateBps: number;
  audioMode: TargetAudioMode;
  engineUsed: TargetCompressionResult['engineUsed'];
  hardwareAccelerated: boolean;
  passes: CompressionPassSummary[];
  savedPercent: number;
}): { reportJson: string; reportHtml: string } {
  const payload = {
    generatedAt: new Date().toISOString(),
    fileName: params.fileName,
    status: params.withinTarget ? 'PASS' : 'OVER_TARGET',
    originalBytes: params.originalBytes,
    compressedBytes: params.compressedBytes,
    targetBytes: params.targetBytes,
    savedPercent: params.savedPercent,
    codec: params.codec,
    container: params.extension.toUpperCase(),
    resolution: `${params.width}x${params.height}`,
    fps: params.fps,
    durationSec: Math.round(params.durationSec * 100) / 100,
    videoBitrateKbps: Math.round(params.videoBitrateBps / 1000),
    audioBitrateKbps: Math.round(params.audioBitrateBps / 1000),
    audioMode: params.audioMode,
    engineUsed: params.engineUsed,
    hardwareAccelerated: params.hardwareAccelerated,
    passes: params.passes,
  };

  const reportJson = JSON.stringify(payload, null, 2);

  const passRows = params.passes
    .map(
      (p) =>
        `<tr><td>#${p.passIndex}</td><td>${p.width}×${p.height} @ ${p.fps} fps</td><td>${Math.round(
          p.videoBitrateBps / 1000
        )} kbps</td><td>${formatMB(p.outputBytes)}</td><td>${p.withinTarget ? 'PASS' : 'RETRY'}</td></tr>`
    )
    .join('');

  const reportHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Video Target-Size Compression Report — ${escapeHtml(params.fileName)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background:#0f172a; color:#f8fafc; margin:0; padding:32px; }
  .card { max-width:780px; margin:0 auto; background:#1e293b; border:1px solid #334155; border-radius:16px; padding:24px; }
  h1 { margin:0 0 8px; font-size:20px; }
  .badge { display:inline-block; padding:4px 10px; border-radius:8px; font-weight:700; font-size:12px; }
  .pass { background:#065f46; color:#6ee7b7; }
  .fail { background:#7f1d1d; color:#fca5a5; }
  .grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; margin:20px 0; }
  .stat { background:#0f172a; border:1px solid #334155; border-radius:12px; padding:12px; }
  .stat small { color:#94a3b8; display:block; margin-bottom:4px; }
  .stat strong { font-size:16px; font-variant-numeric:tabular-nums; }
  table { width:100%; border-collapse:collapse; margin-top:16px; font-size:13px; }
  th, td { text-align:left; padding:10px; border-bottom:1px solid #334155; }
  th { color:#94a3b8; }
</style>
</head>
<body>
<div class="card">
  <h1>Video Compression Size &amp; Encoding Report</h1>
  <p style="color:#94a3b8;margin:0 0 12px;">${escapeHtml(params.fileName)}</p>
  <span class="badge ${params.withinTarget ? 'pass' : 'fail'}">${
    params.withinTarget ? 'PASS — Within Target Limit' : 'OVER TARGET'
  }</span>
  <div class="grid">
    <div class="stat"><small>Original Size</small><strong>${formatMB(params.originalBytes)}</strong></div>
    <div class="stat"><small>Compressed Output</small><strong>${formatMB(params.compressedBytes)} (-${params.savedPercent}%)</strong></div>
    <div class="stat"><small>Target Ceiling</small><strong>${formatMB(params.targetBytes)}</strong></div>
    <div class="stat"><small>Video Codec / Container</small><strong>${params.codec.toUpperCase()} / ${params.extension.toUpperCase()}</strong></div>
    <div class="stat"><small>Resolution &amp; FPS</small><strong>${params.width}×${params.height} @ ${params.fps} fps</strong></div>
    <div class="stat"><small>Bitrates (V / A)</small><strong>${Math.round(params.videoBitrateBps / 1000)} / ${Math.round(
    params.audioBitrateBps / 1000
  )} kbps</strong></div>
  </div>
  <p style="font-size:12px;color:#94a3b8;">Engine: ${escapeHtml(params.engineUsed)} · Hardware acceleration: ${
    params.hardwareAccelerated ? 'Enabled' : 'Software'
  }</p>
  <table>
    <thead><tr><th>Pass</th><th>Dimensions / FPS</th><th>Video Bitrate</th><th>Achieved Size</th><th>Check</th></tr></thead>
    <tbody>${passRows}</tbody>
  </table>
</div>
</body>
</html>`;

  return { reportJson, reportHtml };
}

export interface WorkerCompressRequest {
  type: 'compress';
  file: File;
  durationSec: number;
  srcWidth: number;
  srcHeight: number;
  options: TargetSizeCompressionOptions;
  capabilities: VideoCodecCapabilities;
}

export interface WorkerCancelRequest {
  type: 'cancel';
}

export type WorkerOutboundMessage =
  | { type: 'progress'; payload: TargetCompressionProgress }
  | {
      type: 'done';
      payload: {
        buffer: ArrayBuffer;
        mimeType: string;
        extension: 'mp4' | 'webm';
        codec: TargetVideoCodec;
        width: number;
        height: number;
        fps: number;
        durationSec: number;
        videoBitrateBps: number;
        audioBitrateBps: number;
        withinTarget: boolean;
        hardwareAccelerated: boolean;
        passes: CompressionPassSummary[];
      };
    }
  | { type: 'error'; message: string; recoverableForFallback: boolean };

/**
 * Compresses video to an exact target byte limit using WebCodecs + Mediabunny in a Web Worker,
 * with iterative size-verification passes and clean automatic fallback to MediaRecorder if needed.
 */
export async function compressVideoToExactTargetSize(params: {
  file: File;
  durationSec: number;
  srcWidth: number;
  srcHeight: number;
  options: TargetSizeCompressionOptions;
  capabilities: VideoCodecCapabilities;
  onProgress?: (progress: TargetCompressionProgress) => void;
  signal?: AbortSignal;
}): Promise<TargetCompressionResult> {
  const { file, durationSec, srcWidth, srcHeight, options, capabilities, onProgress, signal } = params;

  if (signal?.aborted) {
    throw new DOMException('Compression cancelled.', 'AbortError');
  }

  const budget = computeTargetBitrateBudget({
    targetMB: options.targetMB,
    durationSec,
    audioMode: options.audioMode,
  });

  if (!budget.feasible) {
    throw new Error(
      `Target ${options.targetMB} MB is too small for a ${Math.round(durationSec)}s video (minimum feasible size is ~${budget.minFeasibleMB} MB).`
    );
  }

  const canTryWorker = capabilities.hasWebCodecs && capabilities.hasWorker;
  if (canTryWorker) {
    try {
      const workerResult = await runWorkerTargetCompression({
        file,
        durationSec,
        srcWidth,
        srcHeight,
        options,
        capabilities,
        onProgress,
        signal,
      });

      const blob = new Blob([workerResult.buffer], { type: workerResult.mimeType });
      const savedPercent =
        file.size > 0 ? Math.round(((file.size - blob.size) / file.size) * 1000) / 10 : 0;
      const { reportJson, reportHtml } = buildCompressionReportData({
        fileName: file.name,
        originalBytes: file.size,
        compressedBytes: blob.size,
        targetBytes: budget.targetBytes,
        withinTarget: workerResult.withinTarget,
        codec: workerResult.codec,
        extension: workerResult.extension,
        width: workerResult.width,
        height: workerResult.height,
        fps: workerResult.fps,
        durationSec: workerResult.durationSec,
        videoBitrateBps: workerResult.videoBitrateBps,
        audioBitrateBps: workerResult.audioBitrateBps,
        audioMode: options.audioMode,
        engineUsed: 'webcodecs-worker',
        hardwareAccelerated: workerResult.hardwareAccelerated,
        passes: workerResult.passes,
        savedPercent,
      });

      return {
        blob,
        mimeType: workerResult.mimeType,
        extension: workerResult.extension,
        codec: workerResult.codec,
        width: workerResult.width,
        height: workerResult.height,
        fps: workerResult.fps,
        durationSec: workerResult.durationSec,
        originalBytes: file.size,
        compressedBytes: blob.size,
        targetBytes: budget.targetBytes,
        withinTarget: workerResult.withinTarget,
        savedPercent,
        videoBitrateBps: workerResult.videoBitrateBps,
        audioBitrateBps: workerResult.audioBitrateBps,
        audioMode: options.audioMode,
        engineUsed: 'webcodecs-worker',
        hardwareAccelerated: workerResult.hardwareAccelerated,
        passes: workerResult.passes,
        suggestedFileName: buildTargetCompressedFileName(file.name, options.targetMB, workerResult.extension),
        reportJson,
        reportHtml,
      };
    } catch (err) {
      if (signal?.aborted) {
        throw new DOMException('Compression cancelled.', 'AbortError');
      }
      if (!(err instanceof RecoverableWorkerFallbackError)) {
        throw err;
      }
      // Fall through cleanly to MediaRecorder fallback below
    }
  }

  // Fallback path via existing browser MediaRecorder with up to 2 passes to satisfy targetBytes
  const fallbackPasses: CompressionPassSummary[] = [];
  let currentVideoBps = budget.videoBitrateBps;
  let currentAudioBps = budget.audioBitrateBps;
  let shortSideCap: Exclude<TargetResolutionCap, 'original'> | null =
    options.resolutionCap === 'original' ? null : options.resolutionCap;
  let fpsCap: number = options.fpsCap === 'original' ? 30 : options.fpsCap;

  for (let passIndex = 1; passIndex <= 2; passIndex++) {
    if (signal?.aborted) {
      throw new DOMException('Compression cancelled.', 'AbortError');
    }
    const passStart = performance.now();
    const scaled = computeScaledVideoDimensions(srcWidth || 1280, srcHeight || 720, shortSideCap);
    const recorderOpts: VideoCompressionOptions = {
      preset: 'custom',
      maxShortSide: shortSideCap,
      videoBitrateKbps: Math.max(45, Math.round(currentVideoBps / 1000)),
      audioBitrateKbps:
        options.audioMode === 'mute' ? 0 : Math.max(24, Math.round(currentAudioBps / 1000)),
      fps: fpsCap,
      muteAudio: options.audioMode === 'mute',
      preferMp4: options.codec !== 'vp9',
    };

    const res = await compressVideoInBrowser(
      file,
      recorderOpts,
      (pct, elapsedSec, totalSec) => {
        const remainingSec = Math.max(0, totalSec - elapsedSec);
        onProgress?.({
          passIndex,
          maxPasses: 2,
          passPercent: pct,
          overallPercent: Math.round(((passIndex - 1 + pct / 100) / 2) * 100),
          etaSeconds: Number.isFinite(remainingSec) ? Math.ceil(remainingSec) : null,
          phase: 'fallback',
        });
      },
      signal
    );

    const withinTarget = res.compressedBytes <= budget.targetBytes;
    fallbackPasses.push({
      passIndex,
      width: res.width || scaled.width,
      height: res.height || scaled.height,
      fps: fpsCap,
      videoBitrateBps: currentVideoBps,
      audioBitrateBps: currentAudioBps,
      outputBytes: res.compressedBytes,
      withinTarget,
      durationMs: Math.round(performance.now() - passStart),
    });

    if (withinTarget || passIndex === 2) {
      const { reportJson, reportHtml } = buildCompressionReportData({
        fileName: file.name,
        originalBytes: file.size,
        compressedBytes: res.compressedBytes,
        targetBytes: budget.targetBytes,
        withinTarget,
        codec: res.extension === 'mp4' ? 'h264' : 'vp9',
        extension: res.extension,
        width: res.width,
        height: res.height,
        fps: fpsCap,
        durationSec: res.durationSec || durationSec,
        videoBitrateBps: currentVideoBps,
        audioBitrateBps: currentAudioBps,
        audioMode: options.audioMode,
        engineUsed: 'mediarecorder-fallback',
        hardwareAccelerated: false,
        passes: fallbackPasses,
        savedPercent: res.savedPercent,
      });

      return {
        blob: res.blob,
        mimeType: res.mimeType,
        extension: res.extension,
        codec: res.extension === 'mp4' ? 'h264' : 'vp9',
        width: res.width,
        height: res.height,
        fps: fpsCap,
        durationSec: res.durationSec || durationSec,
        originalBytes: file.size,
        compressedBytes: res.compressedBytes,
        targetBytes: budget.targetBytes,
        withinTarget,
        savedPercent: res.savedPercent,
        videoBitrateBps: currentVideoBps,
        audioBitrateBps: currentAudioBps,
        audioMode: options.audioMode,
        engineUsed: 'mediarecorder-fallback',
        hardwareAccelerated: false,
        passes: fallbackPasses,
        suggestedFileName: buildTargetCompressedFileName(file.name, options.targetMB, res.extension),
        reportJson,
        reportHtml,
      };
    }

    const nextPlan = computeNextPassAdjustment({
      targetBytes: budget.targetBytes,
      actualBytes: res.compressedBytes,
      currentVideoBitrateBps: currentVideoBps,
      currentAudioBitrateBps: currentAudioBps,
      currentShortSideCap: shortSideCap,
      currentFps: fpsCap,
      passIndex,
    });
    if (!nextPlan) break;
    currentVideoBps = nextPlan.videoBitrateBps;
    currentAudioBps = nextPlan.audioBitrateBps;
    shortSideCap = nextPlan.shortSideCap;
    fpsCap = nextPlan.fpsCap;
  }

  throw new Error('Compression did not produce an output file.');
}

class RecoverableWorkerFallbackError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RecoverableWorkerFallbackError';
  }
}

function runWorkerTargetCompression(params: {
  file: File;
  durationSec: number;
  srcWidth: number;
  srcHeight: number;
  options: TargetSizeCompressionOptions;
  capabilities: VideoCodecCapabilities;
  onProgress?: (progress: TargetCompressionProgress) => void;
  signal?: AbortSignal;
}): Promise<Extract<WorkerOutboundMessage, { type: 'done' }>['payload']> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/videoCompressWorker.ts', import.meta.url), {
      type: 'module',
    });
    let settled = false;

    const cleanup = () => {
      params.signal?.removeEventListener('abort', onAbort);
      worker.terminate();
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      try {
        worker.postMessage({ type: 'cancel' } satisfies WorkerCancelRequest);
      } catch {
        // noop
      }
      cleanup();
      reject(new DOMException('Compression cancelled.', 'AbortError'));
    };

    params.signal?.addEventListener('abort', onAbort, { once: true });

    worker.onmessage = (ev: MessageEvent<WorkerOutboundMessage>) => {
      const msg = ev.data;
      if (msg.type === 'progress') {
        params.onProgress?.(msg.payload);
      } else if (msg.type === 'done') {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(msg.payload);
      } else if (msg.type === 'error') {
        if (settled) return;
        settled = true;
        cleanup();
        if (msg.recoverableForFallback) {
          reject(new RecoverableWorkerFallbackError(msg.message));
        } else {
          reject(new Error(msg.message));
        }
      }
    };

    worker.onerror = (ev) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new RecoverableWorkerFallbackError(ev.message || 'Worker failed to start.'));
    };

    const request: WorkerCompressRequest = {
      type: 'compress',
      file: params.file,
      durationSec: params.durationSec,
      srcWidth: params.srcWidth,
      srcHeight: params.srcHeight,
      options: params.options,
      capabilities: params.capabilities,
    };
    worker.postMessage(request);
  });
}
