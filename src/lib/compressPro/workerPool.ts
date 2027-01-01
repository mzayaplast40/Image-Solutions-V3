import {
  CODEC_SPECS,
  type CodecId,
  type CodecOptions,
  type CompressWorkerInMessage,
  type CompressWorkerOutMessage,
  type EncodeOutcome,
  type SmartBestCandidate,
  type SmartBestResult,
  type TargetSearchResult,
} from './types';

interface PendingJob {
  resolve: (out: EncodeOutcome) => void;
  reject: (err: Error) => void;
}

interface PoolSlot {
  worker: Worker;
  busy: boolean;
}

interface QueuedTask {
  msg: CompressWorkerInMessage;
  resolve: (out: EncodeOutcome) => void;
  reject: (err: Error) => void;
}

/**
 * Probes which local WASM codecs exist under public/codecs/ without external requests.
 */
export async function probeAllLocalCodecs(): Promise<Record<CodecId, boolean>> {
  const entries = await Promise.all(
    (Object.keys(CODEC_SPECS) as CodecId[]).map(async (id) => {
      const spec = CODEC_SPECS[id];
      try {
        const res = await fetch(spec.wasmUrl, { method: 'HEAD', cache: 'no-store' });
        const ct = res.headers.get('content-type') ?? '';
        return [id, res.ok && !ct.includes('text/html')] as const;
      } catch {
        return [id, false] as const;
      }
    })
  );
  return Object.fromEntries(entries) as Record<CodecId, boolean>;
}

/**
 * Parallel Web Worker pool for encoding single images and batches of up to 100 images.
 */
export class CompressWorkerPool {
  private slots: PoolSlot[] = [];
  private pending = new Map<number, PendingJob>();
  private queue: QueuedTask[] = [];
  private nextId = 1;
  private maxWorkers: number;

  constructor(maxWorkers?: number) {
    const hw = typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 2;
    this.maxWorkers = Math.max(1, Math.min(4, maxWorkers ?? Math.max(2, hw - 1)));
  }

  private createSlot(): PoolSlot {
    const worker = new Worker(new URL('./compressWorker.ts', import.meta.url), { type: 'module' });
    const slot: PoolSlot = { worker, busy: false };

    worker.onmessage = (ev: MessageEvent<CompressWorkerOutMessage>) => {
      const msg = ev.data;
      slot.busy = false;
      const job = this.pending.get(msg.requestId);
      if (job) {
        this.pending.delete(msg.requestId);
        if (msg.type === 'result') {
          const blob = new Blob([msg.buffer], { type: msg.mimeType });
          job.resolve({
            blob,
            bytes: blob.size,
            width: msg.width,
            height: msg.height,
            mimeType: msg.mimeType,
            ext: msg.ext,
            codec: msg.codec,
            engineUsed: msg.engineUsed,
            warning: msg.warning,
            durationMs: msg.durationMs,
            metrics: msg.metrics,
          });
        } else {
          job.reject(new Error(msg.message));
        }
      }
      this.pump();
    };

    worker.onerror = (ev) => {
      slot.busy = false;
      const err = new Error(ev.message || 'Compressor worker error.');
      for (const job of this.pending.values()) job.reject(err);
      this.pending.clear();
      this.queue = [];
    };

    this.slots.push(slot);
    return slot;
  }

  private pump(): void {
    while (this.queue.length > 0) {
      let slot = this.slots.find((s) => !s.busy);
      if (!slot && this.slots.length < this.maxWorkers) {
        slot = this.createSlot();
      }
      if (!slot) break;
      const task = this.queue.shift()!;
      slot.busy = true;
      this.pending.set(task.msg.requestId, { resolve: task.resolve, reject: task.reject });
      slot.worker.postMessage(task.msg, [task.msg.rgbaBuffer]);
    }
  }

  public encode(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    options: CodecOptions,
    computeMetrics = true
  ): Promise<EncodeOutcome> {
    const requestId = this.nextId++;
    const copy = rgba.buffer.slice(rgba.byteOffset, rgba.byteOffset + rgba.byteLength) as ArrayBuffer;
    const msg: CompressWorkerInMessage = {
      type: 'encode',
      requestId,
      rgbaBuffer: copy,
      width,
      height,
      options,
      computeMetrics,
    };

    return new Promise<EncodeOutcome>((resolve, reject) => {
      this.queue.push({ msg, resolve, reject });
      this.pump();
    });
  }

  /**
   * Smart Best Format: tests MozJPEG, WebP, AVIF, and OxiPNG and picks the smallest
   * output meeting the SSIM quality floor (or highest quality fallback if none meet floor).
   */
  public async findSmartBestFormat(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    baseOptions: CodecOptions,
    ssimFloor = 0.94
  ): Promise<SmartBestResult> {
    const trials: CodecId[] = ['webp', 'mozjpeg', 'avif', 'oxipng'];
    const outcomes = await Promise.all(
      trials.map((codec) =>
        this.encode(
          rgba,
          width,
          height,
          {
            ...baseOptions,
            codec,
            lossless: codec === 'oxipng' ? true : false,
          },
          true
        )
      )
    );

    const candidates: SmartBestCandidate[] = outcomes.map((out) => {
      const ssim = out.metrics?.ssim ?? 0.9;
      const psnrDb = out.metrics?.psnrDb ?? 0;
      return {
        codec: out.codec,
        bytes: out.bytes,
        ssim,
        psnrDb,
        passedFloor: ssim >= ssimFloor,
        engineUsed: out.engineUsed,
        outcome: out,
      };
    });

    const passing = candidates.filter((c) => c.passedFloor).sort((a, b) => a.bytes - b.bytes);
    const chosen = passing[0] ?? [...candidates].sort((a, b) => b.ssim - a.ssim)[0];

    return {
      best: chosen.outcome,
      bestCodec: chosen.codec,
      qualityFloor: ssimFloor,
      candidates: [...candidates].sort((a, b) => a.bytes - b.bytes),
    };
  }

  /**
   * Binary-search target size ("under 100 KB / 200 KB / 1 MB") over quality and optionally
   * downscaled dimensions, reporting the achieved size honestly.
   */
  public async searchTargetSize(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    baseOptions: CodecOptions,
    targetKb: number,
    allowDownscale: boolean
  ): Promise<TargetSearchResult> {
    const targetBytes = Math.max(5120, Math.round(targetKb * 1024));
    const effectiveCodec: CodecId = baseOptions.codec === 'oxipng' ? 'webp' : baseOptions.codec;

    let bestOutcome: EncodeOutcome | null = null;
    let bestQuality = baseOptions.quality;
    let scaled = false;
    let iterations = 0;

    const scaleSteps = allowDownscale ? [1, 0.85, 0.72, 0.6, 0.48, 0.36] : [1];
    for (const s of scaleSteps) {
      const maxW = s === 1 ? baseOptions.maxWidth : Math.max(120, Math.round((baseOptions.maxWidth > 0 ? Math.min(width, baseOptions.maxWidth) : width) * s));
      const maxH = s === 1 ? baseOptions.maxHeight : Math.max(120, Math.round((baseOptions.maxHeight > 0 ? Math.min(height, baseOptions.maxHeight) : height) * s));

      let lo = 12;
      let hi = 96;
      let localBest: EncodeOutcome | null = null;
      let localQ = lo;

      for (let step = 0; step < 6; step++) {
        iterations++;
        const mid = Math.round((lo + hi) / 2);
        const out = await this.encode(
          rgba,
          width,
          height,
          {
            ...baseOptions,
            codec: effectiveCodec,
            lossless: false,
            quality: mid,
            maxWidth: maxW,
            maxHeight: maxH,
          },
          step === 5
        );
        if (out.bytes <= targetBytes) {
          localBest = out;
          localQ = mid;
          lo = mid + 1;
        } else {
          if (!bestOutcome || out.bytes < bestOutcome.bytes) {
            bestOutcome = out;
            bestQuality = mid;
            scaled = s < 1;
          }
          hi = mid - 1;
        }
        if (lo > hi) break;
      }

      if (localBest) {
        // Compute accurate SSIM/PSNR on final winner
        const verified = await this.encode(
          rgba,
          width,
          height,
          {
            ...baseOptions,
            codec: effectiveCodec,
            lossless: false,
            quality: localQ,
            maxWidth: maxW,
            maxHeight: maxH,
          },
          true
        );
        return {
          outcome: verified,
          targetBytes,
          achievedBytes: verified.bytes,
          metTarget: verified.bytes <= targetBytes,
          qualityUsed: localQ,
          scaled: s < 1,
          iterations,
        };
      }
    }

    // Honest closest-effort fallback if target cannot be met even at min quality & scale
    const fallback =
      bestOutcome ??
      (await this.encode(
        rgba,
        width,
        height,
        { ...baseOptions, codec: effectiveCodec, lossless: false, quality: 12 },
        true
      ));
    return {
      outcome: fallback,
      targetBytes,
      achievedBytes: fallback.bytes,
      metTarget: fallback.bytes <= targetBytes,
      qualityUsed: bestQuality,
      scaled,
      iterations,
    };
  }

  public dispose(): void {
    for (const job of this.pending.values()) job.reject(new Error('Pool disposed.'));
    this.pending.clear();
    for (const task of this.queue) task.reject(new Error('Pool disposed.'));
    this.queue = [];
    for (const s of this.slots) s.worker.terminate();
    this.slots = [];
  }
}
