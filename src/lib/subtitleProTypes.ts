export type WhisperModelId = 'whisper-tiny' | 'whisper-base' | 'whisper-small';

export interface WhisperModelSpec {
  id: WhisperModelId;
  folder: string;
  baseUrl: string;
  approxSizeMB: number;
  requiredFiles: ReadonlyArray<string>;
}

export const WHISPER_REQUIRED_REL_FILES: ReadonlyArray<string> = [
  'config.json',
  'generation_config.json',
  'preprocessor_config.json',
  'tokenizer.json',
  'tokenizer_config.json',
  'onnx/encoder_model_quantized.onnx',
  'onnx/decoder_model_merged_quantized.onnx',
];

export const WHISPER_MODEL_SPECS: Record<WhisperModelId, WhisperModelSpec> = {
  'whisper-tiny': {
    id: 'whisper-tiny',
    folder: 'whisper-tiny',
    baseUrl: '/models/whisper-tiny/',
    approxSizeMB: 75,
    requiredFiles: WHISPER_REQUIRED_REL_FILES.map((f) => `public/models/whisper-tiny/${f}`),
  },
  'whisper-base': {
    id: 'whisper-base',
    folder: 'whisper-base',
    baseUrl: '/models/whisper-base/',
    approxSizeMB: 145,
    requiredFiles: WHISPER_REQUIRED_REL_FILES.map((f) => `public/models/whisper-base/${f}`),
  },
  'whisper-small': {
    id: 'whisper-small',
    folder: 'whisper-small',
    baseUrl: '/models/whisper-small/',
    approxSizeMB: 480,
    requiredFiles: WHISPER_REQUIRED_REL_FILES.map((f) => `public/models/whisper-small/${f}`),
  },
};

export const WHISPER_LANGUAGES = [
  'auto',
  'arabic',
  'english',
  'urdu',
  'spanish',
  'french',
  'german',
  'turkish',
  'hindi',
  'chinese',
  'japanese',
  'korean',
  'indonesian',
  'russian',
  'portuguese',
  'italian',
  'bengali',
] as const;

export type WhisperLanguageCode = (typeof WHISPER_LANGUAGES)[number];

export interface SubtitleWordToken {
  text: string;
  startMs: number;
  endMs: number;
}

export interface ProSubtitleCue {
  id: string;
  index: number;
  startMs: number;
  endMs: number;
  text: string;
  secondaryText?: string;
  isRtl: boolean;
  words?: SubtitleWordToken[];
}

export type ProSubtitleExportFormat =
  | 'srt'
  | 'vtt'
  | 'ass'
  | 'ass-karaoke'
  | 'lrc'
  | 'lrc-enhanced'
  | 'txt'
  | 'json';

export type BurnInStylePresetId = 'tiktok-pop' | 'reels-clean' | 'classic-cinema' | 'arabic-broadcast';

export interface BurnInStyleConfig {
  presetId: BurnInStylePresetId;
  fontSizePx: number;
  textColor: string;
  highlightColor: string;
  bgColor: string;
  bgOpacity: number;
  position: 'bottom' | 'center' | 'top';
  bold: boolean;
  outline: boolean;
}

export interface CueDiagnostics {
  id: string;
  cps: number;
  cpsStatus: 'ok' | 'high' | 'critical';
  maxLineChars: number;
  hasOverlapWithNext: boolean;
  gapBeforeMs: number;
  durationMs: number;
}

export type WhisperWorkerRequest =
  | {
      type: 'transcribe';
      requestId: number;
      modelId: WhisperModelId;
      language: WhisperLanguageCode;
      preferWebGpu: boolean;
      maxCharsPerLine: number;
      maxCueDurationMs: number;
      audioPcmBuffer: ArrayBuffer;
      sampleRate: number;
    }
  | { type: 'cancel'; requestId: number }
  | { type: 'clear-cache' }
  | { type: 'dispose' };

export type WhisperWorkerResponse =
  | {
      type: 'progress';
      requestId: number;
      stage: 'checking-cache' | 'downloading-model' | 'initializing' | 'transcribing';
      percent: number;
      backend?: 'webgpu' | 'wasm';
      chunkIndex?: number;
      totalChunks?: number;
    }
  | {
      type: 'missing-model';
      requestId: number;
      modelId: WhisperModelId;
      missingFiles: string[];
    }
  | {
      type: 'result';
      requestId: number;
      cues: ProSubtitleCue[];
      detectedLanguage: string;
      backend: 'webgpu' | 'wasm';
      fromCache: boolean;
      elapsedMs: number;
    }
  | {
      type: 'cancelled';
      requestId: number;
    }
  | {
      type: 'cache-cleared';
    }
  | {
      type: 'error';
      requestId: number;
      message: string;
    };
