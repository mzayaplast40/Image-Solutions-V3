import type { ExecutionProvider, WorkerInMessage, WorkerOutMessage } from './types';

interface PendingRequest {
  resolve: (res: { alpha: Uint8ClampedArray; provider: ExecutionProvider; durationMs: number }) => void;
  reject: (err: Error) => void;
}

/**
 * Typed manager for the BiRefNet_lite ONNX Web Worker with strict lifecycle disposal.
 */
export class BestEdgesWorkerClient {
  private worker: Worker | null = null;
  private ready = false;
  private provider: ExecutionProvider = 'wasm';
  private nextRequestId = 1;
  private pending = new Map<number, PendingRequest>();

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

    const worker = new Worker(
      new URL('./segmentationWorker.ts', import.meta.url),
      { type: 'module' }
    );
    this.worker = worker;

    return new Promise<ExecutionProvider>((resolve, reject) => {
      this.initResolve = resolve;
      this.initReject = reject;

      worker.onmessage = (event: MessageEvent<WorkerOutMessage>) => {
        const msg = event.data;
        if (msg.type === 'ready') {
          this.ready = true;
          this.provider = msg.provider;
          this.initResolve?.(msg.provider);
          this.initResolve = null;
          this.initReject = null;
          return;
        }
        if (msg.type === 'result') {
          const req = this.pending.get(msg.requestId);
          if (req) {
            this.pending.delete(msg.requestId);
            req.resolve({
              alpha: new Uint8ClampedArray(msg.alphaBuffer),
              provider: msg.provider,
              durationMs: msg.durationMs,
            });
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
        const err = new Error(ev.message || 'Worker runtime error.');
        if (this.initReject) {
          this.initReject(err);
          this.initResolve = null;
          this.initReject = null;
        }
        for (const req of this.pending.values()) {
          req.reject(err);
        }
        this.pending.clear();
      };

      const bufferCopy = modelBuffer.slice(0);
      const initMsg: WorkerInMessage = {
        type: 'init',
        modelBuffer: bufferCopy,
        preferWebGpu,
      };
      worker.postMessage(initMsg, [bufferCopy]);
    });
  }

  public segment(
    rgba: Uint8ClampedArray,
    width: number,
    height: number
  ): Promise<{ alpha: Uint8ClampedArray; provider: ExecutionProvider; durationMs: number }> {
    if (!this.worker || !this.ready) {
      return Promise.reject(new Error('Best edges model is not ready.'));
    }
    const requestId = this.nextRequestId++;
    const rgbaCopy = rgba.buffer.slice(rgba.byteOffset, rgba.byteOffset + rgba.byteLength) as ArrayBuffer;

    return new Promise((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject });
      const msg: WorkerInMessage = {
        type: 'segment',
        requestId,
        rgbaBuffer: rgbaCopy,
        width,
        height,
      };
      this.worker?.postMessage(msg, [rgbaCopy]);
    });
  }

  public dispose(): void {
    this.ready = false;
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
        // Ignore postMessage failure on terminated worker
      }
      this.worker.terminate();
      this.worker = null;
    }
  }
}
