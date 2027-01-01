import type {
  ClickPromptPoint,
  ExecutionProvider,
  LamaWorkerInMessage,
  LamaWorkerOutMessage,
  SegmentWorkerInMessage,
  SegmentWorkerOutMessage,
} from './types';

interface PendingLama {
  onProgress: (pct: number) => void;
  resolve: (res: {
    rgba: Uint8ClampedArray<ArrayBuffer>;
    width: number;
    height: number;
    provider: ExecutionProvider;
    durationMs: number;
  }) => void;
  reject: (err: Error) => void;
}

export class LamaWorkerClient {
  private worker: Worker | null = null;
  private ready = false;
  private provider: ExecutionProvider = 'wasm';
  private nextId = 1;
  private pending = new Map<number, PendingLama>();
  private initResolve: ((provider: ExecutionProvider) => void) | null = null;
  private initReject: ((err: Error) => void) | null = null;

  public get isReady(): boolean {
    return this.ready && this.worker !== null;
  }

  public get executionProvider(): ExecutionProvider {
    return this.provider;
  }

  public async init(modelBuffer: ArrayBuffer, preferWebGpu = true): Promise<ExecutionProvider> {
    this.dispose();
    const worker = new Worker(new URL('./lamaWorker.ts', import.meta.url), { type: 'module' });
    this.worker = worker;

    return new Promise<ExecutionProvider>((resolve, reject) => {
      this.initResolve = resolve;
      this.initReject = reject;

      worker.onmessage = (ev: MessageEvent<LamaWorkerOutMessage>) => {
        const msg = ev.data;
        if (msg.type === 'ready') {
          this.ready = true;
          this.provider = msg.provider;
          this.initResolve?.(msg.provider);
          this.initResolve = null;
          this.initReject = null;
          return;
        }
        if (msg.type === 'progress') {
          this.pending.get(msg.requestId)?.onProgress(msg.percent);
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
        const err = new Error(ev.message || 'LaMa worker error.');
        if (this.initReject) {
          this.initReject(err);
          this.initResolve = null;
          this.initReject = null;
        }
        for (const req of this.pending.values()) req.reject(err);
        this.pending.clear();
      };

      const copy = modelBuffer.slice(0);
      const msg: LamaWorkerInMessage = { type: 'init', modelBuffer: copy, preferWebGpu };
      worker.postMessage(msg, [copy]);
    });
  }

  public inpaintPatch(
    rgba: Uint8ClampedArray,
    mask: Uint8Array,
    width: number,
    height: number,
    onProgress: (pct: number) => void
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
        promise: Promise.reject(new Error('LaMa worker is not initialized.')),
      };
    }

    const requestId = this.nextId++;
    const rgbaCopy = rgba.buffer.slice(rgba.byteOffset, rgba.byteOffset + rgba.byteLength) as ArrayBuffer;
    const maskCopy = mask.buffer.slice(mask.byteOffset, mask.byteOffset + mask.byteLength) as ArrayBuffer;

    const promise = new Promise<{
      rgba: Uint8ClampedArray<ArrayBuffer>;
      width: number;
      height: number;
      provider: ExecutionProvider;
      durationMs: number;
    }>((resolve, reject) => {
      this.pending.set(requestId, { onProgress, resolve, reject });
      const msg: LamaWorkerInMessage = {
        type: 'inpaint',
        requestId,
        rgbaBuffer: rgbaCopy,
        maskBuffer: maskCopy,
        width,
        height,
      };
      this.worker?.postMessage(msg, [rgbaCopy, maskCopy]);
    });

    return { requestId, promise };
  }

  public cancel(requestId: number): void {
    if (!this.worker || requestId < 0) return;
    const msg: LamaWorkerInMessage = { type: 'cancel', requestId };
    this.worker.postMessage(msg);
  }

  public dispose(): void {
    this.ready = false;
    for (const req of this.pending.values()) req.reject(new Error('Worker disposed.'));
    this.pending.clear();
    this.initResolve = null;
    this.initReject = null;
    if (this.worker) {
      try {
        const msg: LamaWorkerInMessage = { type: 'dispose' };
        this.worker.postMessage(msg);
      } catch {
        // Ignore
      }
      this.worker.terminate();
      this.worker = null;
    }
  }
}

interface PendingSegment {
  resolve: (res: { mask: Uint8Array<ArrayBuffer>; pixelCount: number }) => void;
  reject: (err: Error) => void;
}

export class SegmentWorkerClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingSegment>();

  private ensureWorker(): Worker {
    if (!this.worker) {
      const worker = new Worker(new URL('./segmentWorker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (ev: MessageEvent<SegmentWorkerOutMessage>) => {
        const msg = ev.data;
        const req = this.pending.get(msg.requestId);
        if (!req) return;
        this.pending.delete(msg.requestId);
        if (msg.type === 'result') {
          req.resolve({ mask: new Uint8Array(msg.maskBuffer), pixelCount: msg.pixelCount });
        } else {
          req.reject(new Error(msg.message));
        }
      };
      worker.onerror = (ev) => {
        const err = new Error(ev.message || 'Segmentation worker error.');
        for (const req of this.pending.values()) req.reject(err);
        this.pending.clear();
      };
      this.worker = worker;
    }
    return this.worker;
  }

  public segment(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    points: ClickPromptPoint[],
    tolerance = 36
  ): Promise<{ mask: Uint8Array<ArrayBuffer>; pixelCount: number }> {
    const worker = this.ensureWorker();
    const requestId = this.nextId++;
    const copy = rgba.buffer.slice(rgba.byteOffset, rgba.byteOffset + rgba.byteLength) as ArrayBuffer;

    return new Promise((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject });
      const msg: SegmentWorkerInMessage = {
        type: 'segment',
        requestId,
        rgbaBuffer: copy,
        width,
        height,
        points,
        tolerance,
      };
      worker.postMessage(msg, [copy]);
    });
  }

  public dispose(): void {
    for (const req of this.pending.values()) req.reject(new Error('Segmentation worker disposed.'));
    this.pending.clear();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}
