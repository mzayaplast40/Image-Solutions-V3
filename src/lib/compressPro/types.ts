export type CodecId = 'mozjpeg' | 'oxipng' | 'webp' | 'avif' | 'jxl';

export type ChromaSubsampling = '4:4:4' | '4:2:2' | '4:2:0';

export type EngineUsed = 'wasm' | 'canvas-fallback';

export interface CodecOptions {
  codec: CodecId;
  quality: number;
  chromaSubsampling: ChromaSubsampling;
  progressive: boolean;
  effort: number;
  lossless: boolean;
  pngPalette: boolean;
  pngColors: number;
  stripMetadata: boolean;
  maxWidth: number;
  maxHeight: number;
}

export interface QualityMetrics {
  ssim: number;
  psnrDb: number;
  metricKind: 'ssim' | 'psnr';
}

export interface EncodeOutcome {
  blob: Blob;
  bytes: number;
  width: number;
  height: number;
  mimeType: string;
  ext: string;
  codec: CodecId;
  engineUsed: EngineUsed;
  warning: string | null;
  durationMs: number;
  metrics: QualityMetrics | null;
}

export interface TargetSearchResult {
  outcome: EncodeOutcome;
  targetBytes: number;
  achievedBytes: number;
  metTarget: boolean;
  qualityUsed: number;
  scaled: boolean;
  iterations: number;
}

export interface SmartBestCandidate {
  codec: CodecId;
  bytes: number;
  ssim: number;
  psnrDb: number;
  passedFloor: boolean;
  engineUsed: EngineUsed;
  outcome: EncodeOutcome;
}

export interface SmartBestResult {
  best: EncodeOutcome;
  bestCodec: CodecId;
  qualityFloor: number;
  candidates: SmartBestCandidate[];
}

export type BatchCompressStatus = 'queued' | 'processing' | 'done' | 'error';

export interface BatchItemOverride {
  codec?: CodecId;
  quality?: number;
  maxWidth?: number;
  targetKb?: number;
}

export interface BatchCompressItem {
  id: string;
  file: File;
  name: string;
  originalBytes: number;
  status: BatchCompressStatus;
  progress: number;
  override: BatchItemOverride;
  outcome: EncodeOutcome | null;
  error: string | null;
  previewUrl: string;
  resultUrl: string | null;
  metTarget: boolean | null;
}

export interface CodecSpec {
  id: CodecId;
  label: string;
  ext: string;
  mimeType: string;
  license: string;
  jsUrl: string;
  wasmUrl: string;
  requiredFiles: readonly string[];
  supportsLossless: boolean;
  supportsSubsampling: boolean;
  supportsProgressive: boolean;
  supportsPalette: boolean;
}

export const CODEC_SPECS: Record<CodecId, CodecSpec> = {
  mozjpeg: {
    id: 'mozjpeg',
    label: 'MozJPEG',
    ext: 'jpg',
    mimeType: 'image/jpeg',
    license: 'BSD-3-Clause / IJG',
    jsUrl: '/codecs/mozjpeg/mozjpeg_enc.js',
    wasmUrl: '/codecs/mozjpeg/mozjpeg_enc.wasm',
    requiredFiles: ['public/codecs/mozjpeg/mozjpeg_enc.js', 'public/codecs/mozjpeg/mozjpeg_enc.wasm'],
    supportsLossless: false,
    supportsSubsampling: true,
    supportsProgressive: true,
    supportsPalette: false,
  },
  oxipng: {
    id: 'oxipng',
    label: 'OxiPNG',
    ext: 'png',
    mimeType: 'image/png',
    license: 'MIT',
    jsUrl: '/codecs/oxipng/squoosh_oxipng.js',
    wasmUrl: '/codecs/oxipng/squoosh_oxipng_bg.wasm',
    requiredFiles: ['public/codecs/oxipng/squoosh_oxipng.js', 'public/codecs/oxipng/squoosh_oxipng_bg.wasm'],
    supportsLossless: true,
    supportsSubsampling: false,
    supportsProgressive: false,
    supportsPalette: true,
  },
  webp: {
    id: 'webp',
    label: 'WebP',
    ext: 'webp',
    mimeType: 'image/webp',
    license: 'BSD-3-Clause',
    jsUrl: '/codecs/webp/webp_enc.js',
    wasmUrl: '/codecs/webp/webp_enc.wasm',
    requiredFiles: ['public/codecs/webp/webp_enc.js', 'public/codecs/webp/webp_enc.wasm'],
    supportsLossless: true,
    supportsSubsampling: false,
    supportsProgressive: false,
    supportsPalette: false,
  },
  avif: {
    id: 'avif',
    label: 'AVIF',
    ext: 'avif',
    mimeType: 'image/avif',
    license: 'BSD-2-Clause',
    jsUrl: '/codecs/avif/avif_enc.js',
    wasmUrl: '/codecs/avif/avif_enc.wasm',
    requiredFiles: ['public/codecs/avif/avif_enc.js', 'public/codecs/avif/avif_enc.wasm'],
    supportsLossless: true,
    supportsSubsampling: true,
    supportsProgressive: false,
    supportsPalette: false,
  },
  jxl: {
    id: 'jxl',
    label: 'JPEG XL',
    ext: 'jxl',
    mimeType: 'image/jxl',
    license: 'BSD-3-Clause',
    jsUrl: '/codecs/jxl/jxl_enc.js',
    wasmUrl: '/codecs/jxl/jxl_enc.wasm',
    requiredFiles: ['public/codecs/jxl/jxl_enc.js', 'public/codecs/jxl/jxl_enc.wasm'],
    supportsLossless: true,
    supportsSubsampling: false,
    supportsProgressive: true,
    supportsPalette: false,
  },
};

export const ALL_CODECS: readonly CodecId[] = ['mozjpeg', 'oxipng', 'webp', 'avif', 'jxl'];

export const MAX_BATCH_COMPRESS_FILES = 100;

export const DEFAULT_CODEC_OPTIONS: CodecOptions = {
  codec: 'webp',
  quality: 82,
  chromaSubsampling: '4:2:0',
  progressive: true,
  effort: 4,
  lossless: false,
  pngPalette: true,
  pngColors: 256,
  stripMetadata: true,
  maxWidth: 0,
  maxHeight: 0,
};

export type CompressWorkerInMessage = {
  type: 'encode';
  requestId: number;
  rgbaBuffer: ArrayBuffer;
  width: number;
  height: number;
  options: CodecOptions;
  computeMetrics: boolean;
};

export type CompressWorkerOutMessage =
  | {
      type: 'result';
      requestId: number;
      buffer: ArrayBuffer;
      mimeType: string;
      ext: string;
      codec: CodecId;
      width: number;
      height: number;
      engineUsed: EngineUsed;
      warning: string | null;
      durationMs: number;
      metrics: QualityMetrics | null;
    }
  | {
      type: 'error';
      requestId: number;
      message: string;
    };
