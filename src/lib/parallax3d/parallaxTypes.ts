export type MotionPreset =
  | 'orbit'
  | 'push-in'
  | 'pull-out'
  | 'dolly-zoom'
  | 'handheld'
  | 'wigglegram'
  | 'custom';

export type EasingMode = 'linear' | 'ease-in-out' | 'cubic' | 'sine';

export type DepthSourceMode = 'auto' | 'subject-mask' | 'gradient-linear' | 'gradient-radial' | 'gradient-vertical';

export type AspectPreset = '9:16' | '4:5' | '1:1' | '16:9';

export type ExportFormat = 'mp4' | 'webm' | 'gif' | 'webp' | 'depth-png' | 'pack-zip' | 'html-embed';

export type PreviewViewMode = 'parallax' | 'flat' | 'depth-side';

export type BrushMode = 'off' | 'near' | 'far';

export interface CameraKeyframe {
  id: string;
  timeNorm: number; // 0..1
  yaw: number; // -1..1
  pitch: number; // -1..1
  dolly: number; // -1..1
  fov: number; // 28..72 degrees
  focusDepth: number; // 0..1 (1 = near)
}

export interface CameraPose {
  yaw: number;
  pitch: number;
  dolly: number;
  fov: number;
  focusDepth: number;
}

export interface DepthRefineOptions {
  invert: boolean;
  contrast: number; // 0.3..2.5
  gamma: number; // 0.4..2.4
  nearClip: number; // 0.5..1.0
  farClip: number; // 0.0..0.5
  bilateralRadius: number; // 0..4
  edgeSigma: number; // 0.05..0.5
}

export interface MotionOptions {
  preset: MotionPreset;
  durationSec: number; // 2..10
  intensity: number; // 0.1..2.0
  easing: EasingMode;
  loopPerfect: boolean;
  wiggleViews: number; // 2..4
  depthStrength: number; // 0.02..0.28
  edgeClamp: number; // 0..1
  disocclusionFill: number; // 0..1
  keyframes: CameraKeyframe[];
}

export interface DepthFxOptions {
  rackFocusEnabled: boolean;
  focusPointX: number; // 0..1
  focusPointY: number; // 0..1
  focusDepth: number; // 0..1
  aperture: number; // 0..1
  fogDensity: number; // 0..1
  fogColorHex: string;
  depthGrade: number; // -1 (cool far / warm near) .. 1
  lightRays: number; // 0..1
}

export interface ParallaxExportSettings {
  format: ExportFormat;
  aspect: AspectPreset;
  fps: 30 | 60;
  quality: 'standard' | 'high';
}

export interface CapabilityReport {
  webgl2: boolean;
  webgpu: boolean;
  webcodecs: boolean;
  gyroscope: boolean;
  iosPermissionRequired: boolean;
  cacheApi: boolean;
}

export const DEPTH_MODEL_BASE_URL = '/models/depth-anything-v2-small/';

export const DEPTH_MODEL_REQUIRED_FILES = [
  'public/models/depth-anything-v2-small/config.json',
  'public/models/depth-anything-v2-small/preprocessor_config.json',
  'public/models/depth-anything-v2-small/onnx/model_quantized.onnx',
] as const;

export const DEPTH_MODEL_APPROX_MB = 100;

export type DepthWorkerRequest =
  | {
      type: 'run-depth';
      requestId: number;
      width: number;
      height: number;
      rgbaBuffer: ArrayBuffer;
      modelBaseUrl: string;
      preferWebGpu: boolean;
    }
  | {
      type: 'clear-cache';
    };

export type DepthWorkerResponse =
  | {
      type: 'progress';
      requestId: number;
      stage: 'checking' | 'downloading' | 'caching' | 'initializing' | 'inferring';
      percent: number;
      loadedBytes?: number;
      totalBytes?: number;
      backend?: 'webgpu' | 'wasm';
    }
  | {
      type: 'missing-model';
      requestId: number;
      missingFiles: string[];
      baseUrl: string;
    }
  | {
      type: 'result';
      requestId: number;
      width: number;
      height: number;
      depthBuffer: ArrayBuffer; // Float32Array normalized [0..1], 1 = near
      backend: 'webgpu' | 'wasm';
      elapsedMs: number;
      fromCache: boolean;
    }
  | {
      type: 'cache-cleared';
    }
  | {
      type: 'error';
      requestId: number;
      message: string;
    };

export const DEFAULT_DEPTH_REFINE: DepthRefineOptions = {
  invert: false,
  contrast: 1.15,
  gamma: 1.0,
  nearClip: 1.0,
  farClip: 0.0,
  bilateralRadius: 2,
  edgeSigma: 0.16,
};

export const DEFAULT_KEYFRAMES: CameraKeyframe[] = [
  { id: 'kf-0', timeNorm: 0, yaw: -0.45, pitch: 0.08, dolly: -0.15, fov: 46, focusDepth: 0.72 },
  { id: 'kf-1', timeNorm: 0.5, yaw: 0.45, pitch: -0.06, dolly: 0.35, fov: 40, focusDepth: 0.45 },
  { id: 'kf-2', timeNorm: 1, yaw: -0.45, pitch: 0.08, dolly: -0.15, fov: 46, focusDepth: 0.72 },
];

export const DEFAULT_MOTION_OPTIONS: MotionOptions = {
  preset: 'orbit',
  durationSec: 4,
  intensity: 1.0,
  easing: 'sine',
  loopPerfect: true,
  wiggleViews: 3,
  depthStrength: 0.12,
  edgeClamp: 0.65,
  disocclusionFill: 0.9,
  keyframes: DEFAULT_KEYFRAMES,
};

export const DEFAULT_DEPTH_FX: DepthFxOptions = {
  rackFocusEnabled: true,
  focusPointX: 0.5,
  focusPointY: 0.46,
  focusDepth: 0.74,
  aperture: 0.38,
  fogDensity: 0.18,
  fogColorHex: '#c7d2fe',
  depthGrade: 0.22,
  lightRays: 0.24,
};

export const ASPECT_DIMENSIONS: Record<AspectPreset, { w: number; h: number; label: string }> = {
  '9:16': { w: 720, h: 1280, label: '9:16' },
  '4:5': { w: 768, h: 960, label: '4:5' },
  '1:1': { w: 800, h: 800, label: '1:1' },
  '16:9': { w: 1280, h: 720, label: '16:9' },
};
