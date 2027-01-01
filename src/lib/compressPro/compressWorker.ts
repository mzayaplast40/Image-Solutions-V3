import {
  computeResizeFit,
  measureQuality,
  quantizeRgbaPalette,
  stripJpegExifSegments,
} from './qualityMetrics';
import {
  CODEC_SPECS,
  type CodecId,
  type CodecOptions,
  type CompressWorkerInMessage,
  type CompressWorkerOutMessage,
  type EngineUsed,
} from './types';

function post(msg: CompressWorkerOutMessage, transfer?: Transferable[]): void {
  if (transfer && transfer.length > 0) {
    (self as unknown as Worker).postMessage(msg, transfer);
  } else {
    (self as unknown as Worker).postMessage(msg);
  }
}

const codecProbeCache = new Map<CodecId, boolean>();

/**
 * Checks whether local WASM codec files exist under public/codecs/<id>/ (zero CDN calls).
 */
async function hasLocalWasmCodec(codec: CodecId): Promise<boolean> {
  const cached = codecProbeCache.get(codec);
  if (cached !== undefined) return cached;
  const spec = CODEC_SPECS[codec];
  try {
    const res = await fetch(spec.wasmUrl, { method: 'HEAD', cache: 'no-store' });
    const ct = res.headers.get('content-type') ?? '';
    const ok = res.ok && !ct.includes('text/html');
    codecProbeCache.set(codec, ok);
    return ok;
  } catch {
    codecProbeCache.set(codec, false);
    return false;
  }
}

interface WasmEncoderModule {
  default?: (
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    options?: Record<string, unknown>
  ) => Promise<ArrayBuffer | Uint8Array> | ArrayBuffer | Uint8Array;
  encode?: (
    data: ImageData | ArrayBuffer,
    options?: Record<string, unknown>
  ) => Promise<ArrayBuffer | Uint8Array> | ArrayBuffer | Uint8Array;
}

const loadedModules = new Map<CodecId, WasmEncoderModule | null>();

async function tryEncodeViaLocalWasm(
  codec: CodecId,
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  opts: CodecOptions
): Promise<Uint8Array | null> {
  const present = await hasLocalWasmCodec(codec);
  if (!present) return null;

  let mod = loadedModules.get(codec);
  if (mod === undefined) {
    try {
      const spec = CODEC_SPECS[codec];
      // Dynamic import of same-origin ES module under public/codecs/
      mod = (await import(/* @vite-ignore */ spec.jsUrl)) as WasmEncoderModule;
      loadedModules.set(codec, mod);
    } catch {
      loadedModules.set(codec, null);
      return null;
    }
  }
  if (!mod) return null;

  try {
    const imageData = new ImageData(new Uint8ClampedArray(rgba), width, height);
    if (codec === 'mozjpeg' && typeof mod.encode === 'function') {
      const res = await mod.encode(imageData, {
        quality: opts.quality,
        progressive: opts.progressive,
        color_space: opts.chromaSubsampling === '4:4:4' ? 3 : 2,
        optimize_coding: true,
        auto_subsample: opts.chromaSubsampling === '4:2:0',
      });
      return new Uint8Array(res);
    }
    if (codec === 'oxipng' && typeof mod.default === 'function') {
      // OxiPNG expects encoded PNG bytes first
      const pngBytes = await encodeViaOffscreenCanvas(rgba, width, height, 'image/png', undefined);
      const out = await mod.default(new Uint8ClampedArray(pngBytes.bytes), width, height, {
        level: Math.max(1, Math.min(6, Math.round(opts.effort * 0.65))),
      });
      return new Uint8Array(out);
    }
    if (typeof mod.encode === 'function') {
      const res = await mod.encode(imageData, {
        quality: opts.lossless ? 100 : opts.quality,
        lossless: opts.lossless ? 1 : 0,
        effort: opts.effort,
        progressive: opts.progressive ? 1 : 0,
      });
      return new Uint8Array(res);
    }
    return null;
  } catch {
    return null;
  }
}

async function encodeViaOffscreenCanvas(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  mime: string,
  quality?: number
): Promise<{ bytes: Uint8Array; actualMime: string }> {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('OffscreenCanvas 2D context unavailable.');
  const buf = new Uint8ClampedArray(rgba.length);
  buf.set(rgba);
  if (mime === 'image/jpeg') {
    const tmp = new OffscreenCanvas(width, height);
    const tctx = tmp.getContext('2d');
    if (tctx) {
      tctx.putImageData(new ImageData(buf, width, height), 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(tmp, 0, 0);
    }
  } else {
    ctx.putImageData(new ImageData(buf, width, height), 0, 0);
  }

  const blob = await canvas.convertToBlob({ type: mime, quality });
  const arr = new Uint8Array(await blob.arrayBuffer());
  return { bytes: arr, actualMime: blob.type || mime };
}

async function decodeToRgba(bytes: Uint8Array, mime: string): Promise<Uint8ClampedArray | null> {
  if (typeof createImageBitmap !== 'function') return null;
  try {
    const copy = bytes.slice().buffer;
    const blob = new Blob([copy], { type: mime });
    const bmp = await createImageBitmap(blob);
    try {
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const ctx = c.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(bmp, 0, 0);
      return ctx.getImageData(0, 0, bmp.width, bmp.height).data;
    } finally {
      bmp.close();
    }
  } catch {
    return null;
  }
}

async function handleEncode(msg: CompressWorkerInMessage): Promise<void> {
  const start = performance.now();
  const srcRgba = new Uint8ClampedArray(msg.rgbaBuffer);
  const fit = computeResizeFit(msg.width, msg.height, msg.options.maxWidth, msg.options.maxHeight);

  let workRgba: Uint8ClampedArray = srcRgba;
  const workW = fit.width;
  const workH = fit.height;

  if (fit.scaled) {
    const srcC = new OffscreenCanvas(msg.width, msg.height);
    const sCtx = srcC.getContext('2d');
    if (sCtx) sCtx.putImageData(new ImageData(new Uint8ClampedArray(srcRgba), msg.width, msg.height), 0, 0);
    const dstC = new OffscreenCanvas(workW, workH);
    const dCtx = dstC.getContext('2d');
    if (dCtx) {
      dCtx.imageSmoothingEnabled = true;
      dCtx.imageSmoothingQuality = 'high';
      dCtx.drawImage(srcC, 0, 0, workW, workH);
      workRgba = dCtx.getImageData(0, 0, workW, workH).data;
    }
  }

  // Optional PNG palette quantization before encode
  if (msg.options.codec === 'oxipng' && msg.options.pngPalette) {
    workRgba = quantizeRgbaPalette(workRgba, workW, workH, msg.options.pngColors);
  }

  const spec = CODEC_SPECS[msg.options.codec];
  let outBytes = await tryEncodeViaLocalWasm(msg.options.codec, workRgba, workW, workH, msg.options);
  let engineUsed: EngineUsed = outBytes ? 'wasm' : 'canvas-fallback';
  let actualMime = spec.mimeType;
  let actualExt = spec.ext;
  let warning: string | null = null;

  if (!outBytes) {
    const q = msg.options.lossless ? 1 : Math.max(0.05, Math.min(1, msg.options.quality / 100));
    if (msg.options.codec === 'jxl') {
      // Browsers don't natively encode JPEG XL — fall back cleanly to WebP with honest warning
      const res = await encodeViaOffscreenCanvas(workRgba, workW, workH, 'image/webp', q);
      outBytes = res.bytes;
      actualMime = res.actualMime;
      actualExt = 'webp';
      warning = `WASM_MISSING:${spec.requiredFiles.join(', ')}`;
    } else if (msg.options.codec === 'avif') {
      const res = await encodeViaOffscreenCanvas(workRgba, workW, workH, 'image/avif', q);
      if (res.actualMime !== 'image/avif') {
        const webpRes = await encodeViaOffscreenCanvas(workRgba, workW, workH, 'image/webp', q);
        outBytes = webpRes.bytes;
        actualMime = webpRes.actualMime;
        actualExt = 'webp';
        warning = `AVIF_FALLBACK_WEBP`;
      } else {
        outBytes = res.bytes;
        actualMime = res.actualMime;
      }
    } else if (msg.options.codec === 'oxipng') {
      const res = await encodeViaOffscreenCanvas(workRgba, workW, workH, 'image/png', undefined);
      outBytes = res.bytes;
      actualMime = res.actualMime;
      actualExt = 'png';
    } else if (msg.options.codec === 'mozjpeg') {
      const res = await encodeViaOffscreenCanvas(workRgba, workW, workH, 'image/jpeg', q);
      outBytes = res.bytes;
      actualMime = res.actualMime;
      actualExt = 'jpg';
    } else {
      const res = await encodeViaOffscreenCanvas(workRgba, workW, workH, 'image/webp', q);
      outBytes = res.bytes;
      actualMime = res.actualMime;
      actualExt = 'webp';
    }
  }

  // Strip EXIF/metadata segments on JPEG when requested
  if (msg.options.stripMetadata && actualMime === 'image/jpeg') {
    outBytes = stripJpegExifSegments(outBytes);
  }

  let metrics = null;
  if (msg.computeMetrics) {
    if (msg.options.codec === 'oxipng' && !msg.options.pngPalette) {
      metrics = { ssim: 1, psnrDb: 99.9, metricKind: 'ssim' as const };
    } else {
      const decoded = await decodeToRgba(outBytes, actualMime);
      if (decoded && decoded.length === workRgba.length) {
        metrics = measureQuality(workRgba, decoded, workW, workH);
      }
    }
  }

  const copyBuf = outBytes.buffer.slice(outBytes.byteOffset, outBytes.byteOffset + outBytes.byteLength) as ArrayBuffer;
  post(
    {
      type: 'result',
      requestId: msg.requestId,
      buffer: copyBuf,
      mimeType: actualMime,
      ext: actualExt,
      codec: msg.options.codec,
      width: workW,
      height: workH,
      engineUsed,
      warning,
      durationMs: Math.round(performance.now() - start),
      metrics,
    },
    [copyBuf]
  );
}

self.onmessage = (ev: MessageEvent<CompressWorkerInMessage>) => {
  const msg = ev.data;
  if (msg.type !== 'encode') return;
  void handleEncode(msg).catch((err: unknown) => {
    post({
      type: 'error',
      requestId: msg.requestId,
      message: err instanceof Error ? err.message : 'Encoding failed.',
    });
  });
};
