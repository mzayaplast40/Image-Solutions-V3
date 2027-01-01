/// <reference lib="webworker" />
import { buildFeatherWeightMap, buildOverlappingTilePlan } from './tilingMath';
import type { ExecutionProvider, WorkerInMessage, WorkerOutMessage } from './types';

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
      buffer: Uint8Array,
      options: {
        executionProviders: readonly ('webgpu' | 'wasm')[];
        graphOptimizationLevel?: 'all' | 'basic' | 'extended' | 'disabled';
      }
    ) => Promise<OrtSessionLike>;
  };
}

let ortModule: OrtModuleLike | null = null;
let session: OrtSessionLike | null = null;
let activeProvider: ExecutionProvider = 'wasm';
let loadedModelKey: 'photo' | 'anime' | null = null;
const cancelledIds = new Set<number>();

function postMsg(msg: WorkerOutMessage, transfer: Transferable[] = []): void {
  self.postMessage(msg, { transfer });
}

async function detectWebGpu(): Promise<boolean> {
  try {
    const nav = self.navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown | null> };
    };
    if (!nav.gpu || typeof nav.gpu.requestAdapter !== 'function') return false;
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

async function releaseSession(): Promise<void> {
  if (session) {
    try {
      await session.release();
    } catch {
      // Ignore release errors during teardown
    }
    session = null;
    loadedModelKey = null;
  }
}

function clampByte(v: number): number {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return v | 0;
}

self.onmessage = async (ev: MessageEvent<WorkerInMessage>): Promise<void> => {
  const msg = ev.data;

  if (msg.type === 'cancel') {
    cancelledIds.add(msg.requestId);
    return;
  }

  if (msg.type === 'dispose') {
    cancelledIds.clear();
    await releaseSession();
    postMsg({ type: 'disposed' });
    return;
  }

  if (msg.type === 'init') {
    try {
      postMsg({ type: 'init-progress', stage: 'loading-runtime' });
      await releaseSession();

      if (!ortModule) {
        ortModule = (await import('onnxruntime-web')) as unknown as OrtModuleLike;
      }
      ortModule.env.wasm.simd = true;
      ortModule.env.wasm.numThreads = 1;

      const bytes = new Uint8Array(msg.modelBuffer);
      const useGpu = msg.preferWebGpu ? await detectWebGpu() : false;

      postMsg({ type: 'init-progress', stage: 'creating-session' });
      if (useGpu) {
        try {
          session = await ortModule.InferenceSession.create(bytes, {
            executionProviders: ['webgpu', 'wasm'],
            graphOptimizationLevel: 'all',
          });
          activeProvider = 'webgpu';
        } catch {
          session = await ortModule.InferenceSession.create(bytes, {
            executionProviders: ['wasm'],
            graphOptimizationLevel: 'all',
          });
          activeProvider = 'wasm';
        }
      } else {
        session = await ortModule.InferenceSession.create(bytes, {
          executionProviders: ['wasm'],
          graphOptimizationLevel: 'all',
        });
        activeProvider = 'wasm';
      }

      loadedModelKey = msg.modelKey;
      postMsg({ type: 'ready', provider: activeProvider, modelKey: loadedModelKey });
    } catch (err) {
      postMsg({
        type: 'error',
        code: 'init-failed',
        message: err instanceof Error ? err.message : 'Failed to initialize Real-ESRGAN session.',
      });
    }
    return;
  }

  if (msg.type === 'upscale') {
    if (!session || !ortModule) {
      postMsg({
        type: 'error',
        requestId: msg.requestId,
        code: 'not-ready',
        message: 'Upscale model is not loaded.',
      });
      return;
    }

    const { requestId, width: srcW, height: srcH, tileSize, overlap, modelScale } = msg;
    const srcRgba = new Uint8ClampedArray(msg.rgbaBuffer);
    const outW = srcW * modelScale;
    const outH = srcH * modelScale;
    const outTotal = outW * outH;

    // Accumulators for feathered tile blending (eliminates visible seams)
    const accR = new Float32Array(outTotal);
    const accG = new Float32Array(outTotal);
    const accB = new Float32Array(outTotal);
    const accA = new Float32Array(outTotal);
    const accW = new Float32Array(outTotal);

    const tiles = buildOverlappingTilePlan(srcW, srcH, tileSize, overlap);
    const inputName = session.inputNames[0];
    const outputName = session.outputNames[session.outputNames.length - 1];
    const startTs = performance.now();

    try {
      for (let ti = 0; ti < tiles.length; ti++) {
        if (cancelledIds.has(requestId)) {
          cancelledIds.delete(requestId);
          postMsg({ type: 'cancelled', requestId });
          return;
        }

        const tile = tiles[ti];
        const plane = tile.w * tile.h;
        const chw = new Float32Array(3 * plane);

        // Extract RGB tile in NCHW [0, 1]
        for (let ty = 0; ty < tile.h; ty++) {
          const sy = tile.y + ty;
          for (let tx = 0; tx < tile.w; tx++) {
            const sx = tile.x + tx;
            const sIdx = (sy * srcW + sx) * 4;
            const p = ty * tile.w + tx;
            chw[p] = srcRgba[sIdx] / 255;
            chw[plane + p] = srcRgba[sIdx + 1] / 255;
            chw[plane * 2 + p] = srcRgba[sIdx + 2] / 255;
          }
        }

        const inputTensor = new ortModule.Tensor('float32', chw, [1, 3, tile.h, tile.w]);
        let outTensor: OrtTensorLike | null = null;
        try {
          const outputs = await session.run({ [inputName]: inputTensor });
          outTensor = outputs[outputName] ?? null;
          if (!outTensor || !(outTensor.data instanceof Float32Array)) {
            postMsg({
              type: 'error',
              requestId,
              code: 'invalid-output',
              message: 'Model returned unexpected tensor format.',
            });
            return;
          }

          const oTileW = tile.w * modelScale;
          const oTileH = tile.h * modelScale;
          const oPlane = oTileW * oTileH;
          const oData = outTensor.data;
          const feather = buildFeatherWeightMap(oTileW, oTileH, overlap * modelScale, tile);

          // Blend tile output + bilinear alpha into full accumulator
          for (let oy = 0; oy < oTileH; oy++) {
            const dstY = tile.y * modelScale + oy;
            const sy = Math.min(tile.h - 1, oy / modelScale);
            const y0 = Math.floor(sy);
            const y1 = Math.min(tile.h - 1, y0 + 1);
            const fy = sy - y0;

            for (let ox = 0; ox < oTileW; ox++) {
              const dstX = tile.x * modelScale + ox;
              const p = oy * oTileW + ox;
              const w = feather[p];
              const dIdx = dstY * outW + dstX;

              const r = Math.max(0, Math.min(1, oData[p])) * 255;
              const g = Math.max(0, Math.min(1, oData[oPlane + p])) * 255;
              const b = Math.max(0, Math.min(1, oData[oPlane * 2 + p])) * 255;

              // Bilinear source alpha for transparent PNG preservation
              const sx = Math.min(tile.w - 1, ox / modelScale);
              const x0 = Math.floor(sx);
              const x1 = Math.min(tile.w - 1, x0 + 1);
              const fx = sx - x0;
              const a00 = srcRgba[((tile.y + y0) * srcW + (tile.x + x0)) * 4 + 3];
              const a10 = srcRgba[((tile.y + y0) * srcW + (tile.x + x1)) * 4 + 3];
              const a01 = srcRgba[((tile.y + y1) * srcW + (tile.x + x0)) * 4 + 3];
              const a11 = srcRgba[((tile.y + y1) * srcW + (tile.x + x1)) * 4 + 3];
              const aVal =
                a00 * (1 - fx) * (1 - fy) +
                a10 * fx * (1 - fy) +
                a01 * (1 - fx) * fy +
                a11 * fx * fy;

              accR[dIdx] += r * w;
              accG[dIdx] += g * w;
              accB[dIdx] += b * w;
              accA[dIdx] += aVal * w;
              accW[dIdx] += w;
            }
          }
        } finally {
          inputTensor.dispose?.();
          outTensor?.dispose?.();
        }

        const done = ti + 1;
        const elapsedSec = (performance.now() - startTs) / 1000;
        const avgPerTile = elapsedSec / done;
        const etaSeconds = Math.max(0, Math.round(avgPerTile * (tiles.length - done)));

        postMsg({
          type: 'progress',
          requestId,
          currentTile: done,
          totalTiles: tiles.length,
          percent: Math.round((done / tiles.length) * 100),
          etaSeconds,
        });
      }

      const outRgba = new Uint8ClampedArray(outTotal * 4);
      for (let i = 0; i < outTotal; i++) {
        const w = accW[i] > 0 ? accW[i] : 1;
        const idx = i * 4;
        outRgba[idx] = clampByte(Math.round(accR[i] / w));
        outRgba[idx + 1] = clampByte(Math.round(accG[i] / w));
        outRgba[idx + 2] = clampByte(Math.round(accB[i] / w));
        outRgba[idx + 3] = clampByte(Math.round(accA[i] / w));
      }

      const buf = outRgba.buffer.slice(0) as ArrayBuffer;
      postMsg(
        {
          type: 'result',
          requestId,
          rgbaBuffer: buf,
          width: outW,
          height: outH,
          provider: activeProvider,
          durationMs: Math.round(performance.now() - startTs),
        },
        [buf]
      );
    } catch (err) {
      postMsg({
        type: 'error',
        requestId,
        code: 'inference-failed',
        message: err instanceof Error ? err.message : 'Tiled neural upscale failed.',
      });
    } finally {
      cancelledIds.delete(requestId);
    }
  }
};
