export type UpscaleEngineTier = 'light' | 'neural';

export type UpscaleMode = 'photo' | 'anime' | 'text' | 'denoise';

export type ScaleOption = '2x' | '3x' | '4x' | 'custom';

export type UpscaleExportFormat = 'png' | 'jpeg' | 'webp' | 'avif';

export type ExecutionProvider = 'webgpu' | 'wasm' | 'cpu';

export interface TileRect {
  x: number;
  y: number;
  w: number;
  h: number;
  isLeft: boolean;
  isRight: boolean;
  isTop: boolean;
  isBottom: boolean;
}

export interface TargetDimensions {
  width: number;
  height: number;
  effectiveScale: number;
  exceeds16Mp: boolean;
  cappedByMemory: boolean;
}

export interface FaceRegionBox {
  x: number;
  y: number;
  w: number;
  h: number;
  detected: boolean;
}

export interface UpscaleProgressInfo {
  currentTile: number;
  totalTiles: number;
  percent: number;
  etaSeconds: number | null;
  stage: 'preprocess' | 'tiling' | 'downscale' | 'postprocess';
}

export type BatchItemStatus = 'queued' | 'processing' | 'done' | 'error';

export interface BatchUpscaleItem {
  id: string;
  file: File;
  name: string;
  status: BatchItemStatus;
  progress: number;
  blob: Blob | null;
  previewUrl: string;
  resultUrl: string | null;
  error: string | null;
  outWidth: number;
  outHeight: number;
  outBytes: number;
}

export type WorkerInMessage =
  | {
      type: 'init';
      modelBuffer: ArrayBuffer;
      modelKey: 'photo' | 'anime';
      preferWebGpu: boolean;
    }
  | {
      type: 'upscale';
      requestId: number;
      rgbaBuffer: ArrayBuffer;
      width: number;
      height: number;
      tileSize: number;
      overlap: number;
      modelScale: 4;
    }
  | {
      type: 'cancel';
      requestId: number;
    }
  | {
      type: 'dispose';
    };

export type WorkerOutMessage =
  | {
      type: 'init-progress';
      stage: string;
    }
  | {
      type: 'ready';
      provider: ExecutionProvider;
      modelKey: 'photo' | 'anime';
    }
  | {
      type: 'progress';
      requestId: number;
      currentTile: number;
      totalTiles: number;
      percent: number;
      etaSeconds: number | null;
    }
  | {
      type: 'result';
      requestId: number;
      rgbaBuffer: ArrayBuffer;
      width: number;
      height: number;
      provider: ExecutionProvider;
      durationMs: number;
    }
  | {
      type: 'cancelled';
      requestId: number;
    }
  | {
      type: 'disposed';
    }
  | {
      type: 'error';
      requestId?: number;
      message: string;
      code: 'init-failed' | 'inference-failed' | 'not-ready' | 'invalid-output';
    };

export interface ModelSpec {
  id: 'photo' | 'anime';
  displayName: string;
  license: string;
  precision: 'fp32';
  precisionNote: string;
  cacheName: string;
  modelUrl: string;
  estimatedSizeLabel: string;
  requiredFiles: readonly string[];
}

/**
 * BSD-3-Clause Real-ESRGAN models hosted strictly from app origin (public/models/...).
 * Uses fp32 because fp16 ONNX exports can produce NaN/banding artifacts in WebGPU/WASM
 * residual blocks unless explicitly verified against fp32 outputs.
 */
export const REALESRGAN_MODEL_SPECS: Record<'photo' | 'anime', ModelSpec> = {
  photo: {
    id: 'photo',
    displayName: 'Real-ESRGAN x4plus',
    license: 'BSD-3-Clause',
    precision: 'fp32',
    precisionNote: 'fp32 verified (fp16 only when output parity is verified)',
    cacheName: 'image-solutions-upscale-models-v1',
    modelUrl: '/models/realesrgan-x4plus/model.onnx',
    estimatedSizeLabel: '~67 MB (fp32)',
    requiredFiles: ['public/models/realesrgan-x4plus/model.onnx'],
  },
  anime: {
    id: 'anime',
    displayName: 'Real-ESRGAN x4plus Anime 6B',
    license: 'BSD-3-Clause',
    precision: 'fp32',
    precisionNote: 'fp32 verified (falls back to x4plus if absent)',
    cacheName: 'image-solutions-upscale-models-v1',
    modelUrl: '/models/realesrgan-x4plus-anime/model.onnx',
    estimatedSizeLabel: '~18 MB (fp32)',
    requiredFiles: ['public/models/realesrgan-x4plus-anime/model.onnx'],
  },
};

export const MEMORY_GUARD_PIXELS = 16_000_000;
export const MAX_BATCH_UPSCALE_FILES = 30;
export const DEFAULT_TILE_OVERLAP = 16;
