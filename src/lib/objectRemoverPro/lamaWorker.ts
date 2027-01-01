import * as ort from 'onnxruntime-web';
import {
  LAMA_MODEL_SPEC,
  type ExecutionProvider,
  type LamaWorkerInMessage,
  type LamaWorkerOutMessage,
} from './types';

let session: ort.InferenceSession | null = null;
let activeProvider: ExecutionProvider = 'wasm';
let cancelledRequestId = -1;

function post(msg: LamaWorkerOutMessage, transfer?: Transferable[]): void {
  if (transfer && transfer.length > 0) {
    (self as unknown as Worker).postMessage(msg, transfer);
  } else {
    (self as unknown as Worker).postMessage(msg);
  }
}

function clampByte(v: number): number {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return v | 0;
}

function resizeRgbaBilinear(
  src: Uint8ClampedArray,
  sw: number,
  sh: number,
  dw: number,
  dh: number
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(dw * dh * 4);
  const scaleX = sw / dw;
  const scaleY = sh / dh;

  for (let y = 0; y < dh; y++) {
    const sy = Math.min(sh - 1, Math.max(0, (y + 0.5) * scaleY - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(sh - 1, y0 + 1);
    const fy = sy - y0;
    for (let x = 0; x < dw; x++) {
      const sx = Math.min(sw - 1, Math.max(0, (x + 0.5) * scaleX - 0.5));
      const x0 = Math.floor(sx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const fx = sx - x0;

      const i00 = (y0 * sw + x0) * 4;
      const i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4;
      const i11 = (y1 * sw + x1) * 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const di = (y * dw + x) * 4;
      out[di] = clampByte(Math.round(src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11));
      out[di + 1] = clampByte(Math.round(src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11));
      out[di + 2] = clampByte(Math.round(src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11));
      out[di + 3] = clampByte(Math.round(src[i00 + 3] * w00 + src[i10 + 3] * w10 + src[i01 + 3] * w01 + src[i11 + 3] * w11));
    }
  }
  return out;
}

function resizeMaskNearest(
  src: Uint8Array,
  sw: number,
  sh: number,
  dw: number,
  dh: number
): Uint8Array {
  const out = new Uint8Array(dw * dh);
  for (let y = 0; y < dh; y++) {
    const sy = Math.min(sh - 1, Math.floor((y * sh) / dh));
    const sRow = sy * sw;
    const dRow = y * dw;
    for (let x = 0; x < dw; x++) {
      const sx = Math.min(sw - 1, Math.floor((x * sw) / dw));
      out[dRow + x] = src[sRow + sx] > 127 ? 255 : 0;
    }
  }
  return out;
}

async function releaseSession(): Promise<void> {
  if (session) {
    try {
      await session.release();
    } catch {
      // Ignore release errors
    }
    session = null;
  }
}

async function handleInit(modelBuffer: ArrayBuffer, preferWebGpu: boolean): Promise<void> {
  await releaseSession();
  const bytes = new Uint8Array(modelBuffer);

  // Configure WASM threading safely (works with or without COOP/COEP)
  ort.env.wasm.numThreads = typeof self.crossOriginIsolated === 'boolean' && self.crossOriginIsolated ? 4 : 1;

  const tryWebGpu = preferWebGpu && typeof navigator !== 'undefined' && 'gpu' in navigator;
  if (tryWebGpu) {
    try {
      session = await ort.InferenceSession.create(bytes, {
        executionProviders: ['webgpu'],
        graphOptimizationLevel: 'all',
      });
      activeProvider = 'webgpu';
      post({ type: 'ready', provider: activeProvider, inputSize: LAMA_MODEL_SPEC.inputSize });
      return;
    } catch {
      // Gracefully fall back to WASM fp32
    }
  }

  try {
    session = await ort.InferenceSession.create(bytes, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });
    activeProvider = 'wasm';
    post({ type: 'ready', provider: activeProvider, inputSize: LAMA_MODEL_SPEC.inputSize });
  } catch (err) {
    post({
      type: 'error',
      code: 'init-failed',
      message: err instanceof Error ? err.message : 'Failed to initialize LaMa ONNX session.',
    });
  }
}

async function handleInpaint(
  requestId: number,
  rgbaBuffer: ArrayBuffer,
  maskBuffer: ArrayBuffer,
  width: number,
  height: number
): Promise<void> {
  if (!session) {
    post({
      type: 'error',
      requestId,
      code: 'not-ready',
      message: 'LaMa session is not initialized.',
    });
    return;
  }

  const startMs = performance.now();
  const size = LAMA_MODEL_SPEC.inputSize;
  const srcRgba = new Uint8ClampedArray(rgbaBuffer);
  const srcMask = new Uint8Array(maskBuffer);

  post({ type: 'progress', requestId, percent: 15 });

  const resizedRgba = width === size && height === size ? srcRgba : resizeRgbaBilinear(srcRgba, width, height, size, size);
  const resizedMask = width === size && height === size ? srcMask : resizeMaskNearest(srcMask, width, height, size, size);

  if (cancelledRequestId === requestId) {
    post({ type: 'cancelled', requestId });
    return;
  }

  const hw = size * size;
  const imgData = new Float32Array(3 * hw);
  const maskData = new Float32Array(hw);

  // LaMa fp32 expects image in [0, 1] CHW with masked pixels zeroed out, mask in {0, 1}
  for (let i = 0; i < hw; i++) {
    const m = resizedMask[i] > 127 ? 1 : 0;
    maskData[i] = m;
    const p = i * 4;
    const keep = 1 - m;
    imgData[i] = (resizedRgba[p] / 255) * keep;
    imgData[hw + i] = (resizedRgba[p + 1] / 255) * keep;
    imgData[hw * 2 + i] = (resizedRgba[p + 2] / 255) * keep;
  }

  const imgTensor = new ort.Tensor('float32', imgData, [1, 3, size, size]);
  const maskTensor = new ort.Tensor('float32', maskData, [1, 1, size, size]);

  let outTensor: ort.Tensor | null = null;
  try {
    post({ type: 'progress', requestId, percent: 40 });

    const imgName = session.inputNames.find((n) => n.toLowerCase().includes('img') || n.toLowerCase().includes('image')) ?? session.inputNames[0];
    const maskName = session.inputNames.find((n) => n.toLowerCase().includes('mask')) ?? session.inputNames[1];

    const feeds: Record<string, ort.Tensor> = {
      [imgName]: imgTensor,
      [maskName]: maskTensor,
    };

    const results = await session.run(feeds);
    const outName = session.outputNames[0];
    outTensor = results[outName] ?? null;

    if (!outTensor || !(outTensor.data instanceof Float32Array)) {
      post({
        type: 'error',
        requestId,
        code: 'invalid-output',
        message: 'LaMa returned an unexpected output tensor format.',
      });
      return;
    }

    if (cancelledRequestId === requestId) {
      post({ type: 'cancelled', requestId });
      return;
    }

    post({ type: 'progress', requestId, percent: 85 });

    const outData = outTensor.data;
    // Detect [0, 1] vs [0, 255] output scale safely
    let maxVal = 0;
    const sampleStep = Math.max(1, Math.floor(outData.length / 2048));
    for (let i = 0; i < outData.length; i += sampleStep) {
      const v = outData[i];
      if (Number.isFinite(v) && v > maxVal) maxVal = v;
    }
    const scale = maxVal > 1.5 ? 1 : 255;

    const patch512 = new Uint8ClampedArray(hw * 4);
    for (let i = 0; i < hw; i++) {
      const p = i * 4;
      patch512[p] = clampByte(Math.round(outData[i] * scale));
      patch512[p + 1] = clampByte(Math.round(outData[hw + i] * scale));
      patch512[p + 2] = clampByte(Math.round(outData[hw * 2 + i] * scale));
      patch512[p + 3] = 255;
    }

    const finalRgba =
      width === size && height === size ? patch512 : resizeRgbaBilinear(patch512, size, size, width, height);

    post(
      {
        type: 'result',
        requestId,
        rgbaBuffer: finalRgba.buffer,
        width,
        height,
        provider: activeProvider,
        durationMs: Math.round(performance.now() - startMs),
      },
      [finalRgba.buffer]
    );
  } catch (err) {
    post({
      type: 'error',
      requestId,
      code: 'inference-failed',
      message: err instanceof Error ? err.message : 'LaMa inference failed.',
    });
  } finally {
    imgTensor.dispose();
    maskTensor.dispose();
    outTensor?.dispose();
  }
}

self.onmessage = (ev: MessageEvent<LamaWorkerInMessage>) => {
  const msg = ev.data;
  if (msg.type === 'init') {
    void handleInit(msg.modelBuffer, msg.preferWebGpu);
  } else if (msg.type === 'inpaint') {
    void handleInpaint(msg.requestId, msg.rgbaBuffer, msg.maskBuffer, msg.width, msg.height);
  } else if (msg.type === 'cancel') {
    cancelledRequestId = msg.requestId;
  } else if (msg.type === 'dispose') {
    void releaseSession().then(() => post({ type: 'disposed' }));
  }
};
