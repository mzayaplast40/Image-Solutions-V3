import type {
  ExecutionProvider,
  UpscaleProgressInfo,
  WorkerInMessage,
  WorkerOutMessage,
} from './types';

interface PendingUpscale {
  onProgress: (info: UpscaleProgressInfo) => void;
  resolve: (res: {
    rgba: Uint8ClampedArray<ArrayBuffer>;
    width: number;
    height: number;
    provider: ExecutionProvider;
    durationMs: number;
  }) => void;
  reject: (err: Error) => void;
}

/**
 * Typed lifecycle manager for the Real-ESRGAN tiled ONNX Web Worker.
 */
export class UpscaleWorkerClient {
  private worker: Worker | null = null;
  private ready = false;
  private provider: ExecutionProvider = 'wasm';
  private modelKey: 'photo' | 'anime' | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingUpscale>();
  private initResolve: ((provider: ExecutionProvider) => void) | null = null;
  private initReject: ((err: Error) => void) | null = null;

  public get isReady(): boolean {
    return this.ready && this.worker !== null;
  }

  public get currentModelKey(): 'photo' | 'anime' | null {
    return this.modelKey;
  }

  public get executionProvider(): ExecutionProvider {
    return this.provider;
  }

  public async init(
    modelBuffer: ArrayBuffer,
    modelKey: 'photo' | 'anime',
    preferWebGpu = true
  ): Promise<ExecutionProvider> {
    this.dispose();

    const worker = new Worker(new URL('./upscaleWorker.ts', import.meta.url), { type: 'module' });
    this.worker = worker;

    return new Promise<ExecutionProvider>((resolve, reject) => {
      this.initResolve = resolve;
      this.initReject = reject;

      worker.onmessage = (ev: MessageEvent<WorkerOutMessage>) => {
        const msg = ev.data;
        if (msg.type === 'ready') {
          this.ready = true;
          this.provider = msg.provider;
          this.modelKey = msg.modelKey;
          this.initResolve?.(msg.provider);
          this.initResolve = null;
          this.initReject = null;
          return;
        }
        if (msg.type === 'progress') {
          const req = this.pending.get(msg.requestId);
          req?.onProgress({
            currentTile: msg.currentTile,
            totalTiles: msg.totalTiles,
            percent: msg.percent,
            etaSeconds: msg.etaSeconds,
            stage: 'tiling',
          });
          return;
        }
        if (msg.type === 'result') {
          const req = this.pending.get(msg.requestId);
          if (req) {
            this.pending.delete(msg.requestId);
            req.resolve({
              rgba: new Uint8ClampedArray(msg.rgbaBuffer),
              width: msg.width,
              height: msg.height,
              provider: msg.provider,
              durationMs: msg.durationMs,
            });
          }
          return;
        }
        if (msg.type === 'cancelled') {
          const req = this.pending.get(msg.requestId);
          if (req) {
            this.pending.delete(msg.requestId);
            req.reject(new Error('CANCELLED'));
          }
          return;
        }
        if (msg.type === 'error') {
          const err = new Error(msg.message);
          if (msg.requestId !== undefined) {
            const req = this.pending.get(msg.requestId);
            if (req) {
              this.pending.delete(msg.requestId);
              req.reject(err);
            }
          } else {
            this.initReject?.(err);
            this.initResolve = null;
            this.initReject = null;
          }
        }
      };

      worker.onerror = (ev) => {
        const err = new Error(ev.message || 'Upscale worker error.');
        if (this.initReject) {
          this.initReject(err);
          this.initResolve = null;
          this.initReject = null;
        }
        for (const req of this.pending.values()) req.reject(err);
        this.pending.clear();
      };

      const copy = modelBuffer.slice(0);
      const msg: WorkerInMessage = {
        type: 'init',
        modelBuffer: copy,
        modelKey,
        preferWebGpu,
      };
      worker.postMessage(msg, [copy]);
    });
  }

  public upscaleTiled(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    tileSize: number,
    overlap: number,
    onProgress: (info: UpscaleProgressInfo) => void
  ): {
    requestId: number;
    promise: Promise<{
      rgba: Uint8ClampedArray<ArrayBuffer>;
      width: number;
      height: number;
      provider: ExecutionProvider;
      durationMs: number;
    }>;
  } {
    if (!this.worker || !this.ready) {
      return {
        requestId: -1,
        promise: Promise.reject(new Error('Upscale worker is not initialized.')),
      };
    }
    const requestId = this.nextId++;
    const bufCopy = rgba.buffer.slice(rgba.byteOffset, rgba.byteOffset + rgba.byteLength) as ArrayBuffer;

    const promise = new Promise<{
      rgba: Uint8ClampedArray<ArrayBuffer>;
      width: number;
      height: number;
      provider: ExecutionProvider;
      durationMs: number;
    }>((resolve, reject) => {
      this.pending.set(requestId, { onProgress, resolve, reject });
      const msg: WorkerInMessage = {
        type: 'upscale',
        requestId,
        rgbaBuffer: bufCopy,
        width,
        height,
        tileSize,
        overlap,
        modelScale: 4,
      };
      this.worker?.postMessage(msg, [bufCopy]);
    });

    return { requestId, promise };
  }

  public cancel(requestId: number): void {
    if (!this.worker || requestId < 0) return;
    const msg: WorkerInMessage = { type: 'cancel', requestId };
    this.worker.postMessage(msg);
  }

  public dispose(): void {
    this.ready = false;
    this.modelKey = null;
    for (const req of this.pending.values()) {
      req.reject(new Error('Worker disposed.'));
    }
    this.pending.clear();
    this.initResolve = null;
    this.initReject = null;
    if (this.worker) {
      try {
        const msg: WorkerInMessage = { type: 'dispose' };
        this.worker.postMessage(msg);
      } catch {
        // Ignore terminated worker errors
      }
      this.worker.terminate();
      this.worker = null;
    }
  }
}
