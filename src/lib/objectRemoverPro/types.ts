export type InpaintEngineTier = 'quick' | 'lama';

export type ProToolMode = 'brush' | 'rect' | 'lasso' | 'erase' | 'smart-select' | 'clone';

export type ExecutionProvider = 'webgpu' | 'wasm' | 'cpu';

export type ObjectExportFormat = 'png' | 'jpeg' | 'webp';

export interface MaskBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ClickPromptPoint {
  x: number;
  y: number;
  /** 1 = include object (foreground), 0 = exclude (background) */
  label: 1 | 0;
}

export interface QueuedMaskObject {
  id: string;
  label: string;
  mask: Uint8Array;
  pixelCount: number;
  bbox: MaskBounds;
  color: string;
  thumbUrl: string;
}

export interface HistoryEntry {
  id: string;
  label: string;
  imageData: ImageData;
  thumbUrl: string;
  kind: 'initial' | 'remove' | 'queue' | 'clone';
  timestamp: number;
}

export interface SuggestedPersonBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number;
  selected: boolean;
}

export interface LamaModelSpec {
  id: 'lama';
  displayName: string;
  license: string;
  precision: 'fp32';
  precisionNote: string;
  cacheName: string;
  modelUrl: string;
  estimatedSizeLabel: string;
  inputSize: number;
  requiredFiles: readonly string[];
}

/**
 * LaMa (Large Mask Inpainting, Apache-2.0) hosted strictly from the app's own origin.
 * Uses fp32 because fp16 Fast Fourier Convolution (FFC) blocks frequently break
 * inpainting outputs with NaN/color banding unless verified against fp32.
 */
export const LAMA_MODEL_SPEC: LamaModelSpec = {
  id: 'lama',
  displayName: 'LaMa Inpainting (FFC)',
  license: 'Apache-2.0',
  precision: 'fp32',
  precisionNote: 'fp32 enforced (fp16 can corrupt FFC inpainting layers)',
  cacheName: 'image-solutions-lama-models-v1',
  modelUrl: '/models/lama-fp32/model.onnx',
  estimatedSizeLabel: '~208 MB (fp32)',
  inputSize: 512,
  requiredFiles: ['public/models/lama-fp32/model.onnx'],
};

export type LamaWorkerInMessage =
  | {
      type: 'init';
      modelBuffer: ArrayBuffer;
      preferWebGpu: boolean;
    }
  | {
      type: 'inpaint';
      requestId: number;
      rgbaBuffer: ArrayBuffer;
      maskBuffer: ArrayBuffer;
      width: number;
      height: number;
    }
  | {
      type: 'cancel';
      requestId: number;
    }
  | {
      type: 'dispose';
    };

export type LamaWorkerOutMessage =
  | {
      type: 'ready';
      provider: ExecutionProvider;
      inputSize: number;
    }
  | {
      type: 'progress';
      requestId: number;
      percent: number;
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

export type SegmentWorkerInMessage = {
  type: 'segment';
  requestId: number;
  rgbaBuffer: ArrayBuffer;
  width: number;
  height: number;
  points: ClickPromptPoint[];
  tolerance: number;
};

export type SegmentWorkerOutMessage =
  | {
      type: 'result';
      requestId: number;
      maskBuffer: ArrayBuffer;
      width: number;
      height: number;
      pixelCount: number;
    }
  | {
      type: 'error';
      requestId: number;
      message: string;
    };

export const QUEUE_COLORS: readonly string[] = [
  '#ec4899',
  '#3b82f6',
  '#f59e0b',
  '#10b981',
  '#a855f7',
  '#ef4444',
  '#06b6d4',
];
