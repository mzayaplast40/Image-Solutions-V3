/// <reference lib="webworker" />
import type { ExecutionProvider, WorkerInMessage, WorkerOutMessage } from './types';
import { BIREFNET_MODEL_CONFIG } from './types';

interface OrtTensorLike {
  data: Float32Array | Uint8Array | Int32Array | Float64Array | BigInt64Array;
  dims: readonly number[];
  dispose?: () => void;
}

interface OrtSessionLike {
  inputNames: readonly string[];
  outputNames: readonly string[];
  run: (feeds: Record<string, OrtTensorLike>) => Promise<Record<string, OrtTensorLike>>;
  release: () => Promise<void>;
}

interface OrtModuleLike {
  env: {
    wasm: {
      wasmPaths?: string;
      numThreads?: number;
      simd?: boolean;
    };
  };
  Tensor: new (
    type: 'float32',
    data: Float32Array,
    dims: readonly number[]
  ) => OrtTensorLike;
  InferenceSession: {
    create: (
      buffer: ArrayBuffer | Uint8Array,
      options: {
        executionProviders: readonly ('webgpu' | 'wasm')[];
        graphOptimizationLevel?: 'all' | 'basic' | 'extended' | 'disabled';
      }
    ) => Promise<OrtSessionLike>;
  };
}

let ortModule: OrtModuleLike | null = null;
let activeSession: OrtSessionLike | null = null;
let activeProvider: ExecutionProvider = 'wasm';

const IMAGENET_MEAN = [0.485, 0.456, 0.406] as const;
const IMAGENET_STD = [0.229, 0.224, 0.225] as const;

function postMsg(msg: WorkerOutMessage, transfer: Transferable[] = []): void {
  self.postMessage(msg, { transfer });
}

async function detectWebGpuAvailable(): Promise<boolean> {
  try {
    const nav = self.navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown | null> };
    };
    if (!nav.gpu || typeof nav.gpu.requestAdapter !== 'function') {
      return false;
    }
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

async function disposeSession(): Promise<void> {
  if (activeSession) {
    try {
      await activeSession.release();
    } catch {
      // Ignore release errors during teardown
    }
    activeSession = null;
  }
}

/**
 * Resize RGBA image to [1, 3, targetSize, targetSize] CHW float32 tensor with ImageNet normalization.
 */
function preprocessRgbaToChw(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  targetSize: number
): Float32Array {
  const plane = targetSize * targetSize;
  const chw = new Float32Array(3 * plane);
  const scaleX = srcW / targetSize;
  const scaleY = srcH / targetSize;

  for (let y = 0; y < targetSize; y++) {
    const sy = Math.min(srcH - 1, y * scaleY);
    const y0 = Math.floor(sy);
    const y1 = Math.min(srcH - 1, y0 + 1);
    const fy = sy - y0;
    const ify = 1 - fy;

    for (let x = 0; x < targetSize; x++) {
      const sx = Math.min(srcW - 1, x * scaleX);
      const x0 = Math.floor(sx);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const fx = sx - x0;
      const ifx = 1 - fx;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      const w00 = ifx * ify;
      const w10 = fx * ify;
      const w01 = ifx * fy;
      const w11 = fx * fy;

      const r = (rgba[i00] * w00 + rgba[i10] * w10 + rgba[i01] * w01 + rgba[i11] * w11) / 255;
      const g =
        (rgba[i00 + 1] * w00 + rgba[i10 + 1] * w10 + rgba[i01 + 1] * w01 + rgba[i11 + 1] * w11) /
        255;
      const b =
        (rgba[i00 + 2] * w00 + rgba[i10 + 2] * w10 + rgba[i01 + 2] * w01 + rgba[i11 + 2] * w11) /
        255;

      const p = y * targetSize + x;
      chw[p] = (r - IMAGENET_MEAN[0]) / IMAGENET_STD[0];
      chw[plane + p] = (g - IMAGENET_MEAN[1]) / IMAGENET_STD[1];
      chw[plane * 2 + p] = (b - IMAGENET_MEAN[2]) / IMAGENET_STD[2];
    }
  }
  return chw;
}

function sigmoid(x: number): number {
  if (x >= 15) return 1;
  if (x <= -15) return 0;
  return 1 / (1 + Math.exp(-x));
}

/**
 * Convert output logit/prob mask [1, 1, mH, mW] into full-resolution Uint8ClampedArray alpha.
 */
function postprocessMaskToAlpha(
  rawMask: Float32Array,
  maskW: number,
  maskH: number,
  outW: number,
  outH: number
): Uint8ClampedArray {
  let minV = Infinity;
  let maxV = -Infinity;
  const count = maskW * maskH;
  for (let i = 0; i < count; i++) {
    const v = rawMask[i];
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  const needsSigmoid = minV < -0.02 || maxV > 1.02;
  const norm = new Float32Array(count);

  if (needsSigmoid) {
    for (let i = 0; i < count; i++) {
      norm[i] = sigmoid(rawMask[i]);
    }
  } else {
    const span = maxV - minV;
    if (span > 0.001) {
      for (let i = 0; i < count; i++) {
        norm[i] = Math.max(0, Math.min(1, (rawMask[i] - minV) / span));
      }
    } else {
      for (let i = 0; i < count; i++) {
        norm[i] = Math.max(0, Math.min(1, rawMask[i]));
      }
    }
  }

  // Bilinear upscale to full original resolution
  const out = new Uint8ClampedArray(outW * outH);
  const scaleX = maskW / outW;
  const scaleY = maskH / outH;

  for (let y = 0; y < outH; y++) {
    const sy = Math.min(maskH - 1, y * scaleY);
    const y0 = Math.floor(sy);
    const y1 = Math.min(maskH - 1, y0 + 1);
    const fy = sy - y0;
    const ify = 1 - fy;

    for (let x = 0; x < outW; x++) {
      const sx = Math.min(maskW - 1, x * scaleX);
      const x0 = Math.floor(sx);
      const x1 = Math.min(maskW - 1, x0 + 1);
      const fx = sx - x0;
      const ifx = 1 - fx;

      const v =
        norm[y0 * maskW + x0] * ifx * ify +
        norm[y0 * maskW + x1] * fx * ify +
        norm[y1 * maskW + x0] * ifx * fy +
        norm[y1 * maskW + x1] * fx * fy;

      out[y * outW + x] = Math.max(0, Math.min(255, Math.round(v * 255)));
    }
  }
  return out;
}

self.onmessage = async (event: MessageEvent<WorkerInMessage>): Promise<void> => {
  const msg = event.data;

  if (msg.type === 'dispose') {
    await disposeSession();
    postMsg({ type: 'disposed' });
    return;
  }

  if (msg.type === 'init') {
    try {
      postMsg({ type: 'init-progress', stage: 'loading-runtime' });
      await disposeSession();

      if (!ortModule) {
        const imported = (await import('onnxruntime-web')) as unknown as OrtModuleLike;
        ortModule = imported;
      }

      if (msg.wasmPaths) {
        ortModule.env.wasm.wasmPaths = msg.wasmPaths;
      }
      ortModule.env.wasm.simd = true;
      ortModule.env.wasm.numThreads = 1;

      const useGpu = msg.preferWebGpu ? await detectWebGpuAvailable() : false;
      const modelBytes = new Uint8Array(msg.modelBuffer);

      postMsg({ type: 'init-progress', stage: 'creating-session' });

      if (useGpu) {
        try {
          activeSession = await ortModule.InferenceSession.create(modelBytes, {
            executionProviders: ['webgpu', 'wasm'],
            graphOptimizationLevel: 'all',
          });
          activeProvider = 'webgpu';
        } catch {
          activeSession = await ortModule.InferenceSession.create(modelBytes, {
            executionProviders: ['wasm'],
            graphOptimizationLevel: 'all',
          });
          activeProvider = 'wasm';
        }
      } else {
        activeSession = await ortModule.InferenceSession.create(modelBytes, {
          executionProviders: ['wasm'],
          graphOptimizationLevel: 'all',
        });
        activeProvider = 'wasm';
      }

      postMsg({ type: 'ready', provider: activeProvider });
    } catch (err) {
      postMsg({
        type: 'error',
        code: 'init-failed',
        message: err instanceof Error ? err.message : 'Failed to initialize ONNX session.',
      });
    }
    return;
  }

  if (msg.type === 'segment') {
    if (!activeSession || !ortModule) {
      postMsg({
        type: 'error',
        requestId: msg.requestId,
        code: 'not-ready',
        message: 'Segmentation model is not initialized.',
      });
      return;
    }

    const t0 = performance.now();
    let inputTensor: OrtTensorLike | null = null;
    try {
      const size = BIREFNET_MODEL_CONFIG.inputSize;
      const rgba = new Uint8ClampedArray(msg.rgbaBuffer);
      const chw = preprocessRgbaToChw(rgba, msg.width, msg.height, size);
      inputTensor = new ortModule.Tensor('float32', chw, [1, 3, size, size]);

      const inputName = activeSession.inputNames[0];
      const outputName = activeSession.outputNames[activeSession.outputNames.length - 1];
      const outputs = await activeSession.run({ [inputName]: inputTensor });
      const outTensor = outputs[outputName];
      if (!outTensor || !(outTensor.data instanceof Float32Array)) {
        throw new Error('Unexpected ONNX output tensor format.');
      }

      const dims = outTensor.dims;
      const maskH = dims.length >= 2 ? dims[dims.length - 2] : size;
      const maskW = dims.length >= 1 ? dims[dims.length - 1] : size;
      const alpha = postprocessMaskToAlpha(outTensor.data, maskW, maskH, msg.width, msg.height);

      outTensor.dispose?.();
      const alphaBuf = alpha.buffer.slice(0) as ArrayBuffer;
      postMsg(
        {
          type: 'result',
          requestId: msg.requestId,
          alphaBuffer: alphaBuf,
          width: msg.width,
          height: msg.height,
          provider: activeProvider,
          durationMs: Math.round(performance.now() - t0),
        },
        [alphaBuf]
      );
    } catch (err) {
      postMsg({
        type: 'error',
        requestId: msg.requestId,
        code: 'inference-failed',
        message: err instanceof Error ? err.message : 'Segmentation inference failed.',
      });
    } finally {
      inputTensor?.dispose?.();
    }
  }
};
