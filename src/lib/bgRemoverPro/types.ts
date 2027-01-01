export type ModelTier = 'fast' | 'best-edges';

export type ExecutionProvider = 'webgpu' | 'wasm' | 'cpu';

export type StudioBgMode = 'transparent' | 'solid' | 'gradient' | 'blur-bg' | 'image';

export type ExportFormat = 'png' | 'webp' | 'jpg' | 'mask';

export type ExportScale = 1 | 2 | 3 | 4;

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HairRefineOptions {
  /** Run trimap + luminance guided filter at full resolution for hair/fur edges. */
  alphaMatting: boolean;
  /** Radius in pixels for guided filter refinement (1..8). */
  mattingRadius: number;
  /** Shift alpha edge inward (<0) or outward (>0) in pixels (-12..12). */
  shiftEdge: number;
  /** Post-refinement feather radius in pixels (0..10). */
  feather: number;
  /** Remove old background color spill/halo on semi-transparent edges (0..100). */
  dehalo: number;
}

export interface StudioOutputOptions {
  /** Blur intensity for original photo backdrop mode (4..40 px). */
  blurBgStrength: number;
  /** Draw an automatic soft elliptical contact shadow beneath the subject base. */
  contactShadow: boolean;
  /** Contact shadow opacity (0..100). */
  contactShadowOpacity: number;
  /** Contact shadow blur radius in pixels (4..60). */
  contactShadowBlur: number;
  /** Blend ambient light tint from new background onto subject edges & mids. */
  harmonizeEnabled: boolean;
  /** Light-color harmonization strength (0..100). */
  harmonizeStrength: number;
}

export const DEFAULT_HAIR_REFINE_OPTIONS: HairRefineOptions = {
  alphaMatting: true,
  mattingRadius: 3,
  shiftEdge: 0,
  feather: 1.2,
  dehalo: 35,
};

export const DEFAULT_STUDIO_OUTPUT_OPTIONS: StudioOutputOptions = {
  blurBgStrength: 18,
  contactShadow: false,
  contactShadowOpacity: 38,
  contactShadowBlur: 22,
  harmonizeEnabled: false,
  harmonizeStrength: 28,
};

export type BatchItemStatus = 'queued' | 'processing' | 'done' | 'error';

export interface BatchItem {
  id: string;
  file: File;
  name: string;
  status: BatchItemStatus;
  progress: number;
  blob: Blob | null;
  previewUrl: string;
  resultUrl: string | null;
  error: string | null;
  fgRatio: number;
  width: number;
  height: number;
}

export type WorkerInMessage =
  | {
      type: 'init';
      modelBuffer: ArrayBuffer;
      preferWebGpu: boolean;
      wasmPaths?: string;
    }
  | {
      type: 'segment';
      requestId: number;
      rgbaBuffer: ArrayBuffer;
      width: number;
      height: number;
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
    }
  | {
      type: 'result';
      requestId: number;
      alphaBuffer: ArrayBuffer;
      width: number;
      height: number;
      provider: ExecutionProvider;
      durationMs: number;
    }
  | {
      type: 'disposed';
    }
  | {
      type: 'error';
      requestId?: number;
      message: string;
      code: 'missing-runtime' | 'init-failed' | 'inference-failed' | 'not-ready';
    };

export const BIREFNET_MODEL_CONFIG = {
  id: 'birefnet-lite',
  displayName: 'BiRefNet_lite',
  license: 'MIT',
  cacheName: 'image-solutions-bg-models-v1',
  modelUrl: '/models/birefnet-lite/model.onnx',
  inputSize: 1024,
  estimatedSizeLabel: '~85 MB (q8) / ~180 MB (fp16)',
  requiredFiles: ['public/models/birefnet-lite/model.onnx'],
} as const;
