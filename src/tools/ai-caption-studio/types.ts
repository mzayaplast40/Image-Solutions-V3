import {
  WHISPER_LANGUAGES,
  WHISPER_MODEL_SPECS,
  WHISPER_REQUIRED_REL_FILES,
  type WhisperLanguageCode,
  type WhisperModelId,
  type WhisperModelSpec,
} from '../../lib/subtitleProTypes.ts';

export {
  WHISPER_LANGUAGES,
  WHISPER_MODEL_SPECS,
  WHISPER_REQUIRED_REL_FILES,
  type WhisperLanguageCode,
  type WhisperModelId,
  type WhisperModelSpec,
};

export type ExtendedWhisperModelId = WhisperModelId | 'whisper-medium';

export interface ExtendedWhisperModelInfo {
  id: ExtendedWhisperModelId;
  folder: string;
  baseUrl: string;
  approxSizeMB: number;
  requiresWebGpuRecommended: boolean;
  arabicScore: 'basic' | 'good' | 'great' | 'best';
  requiredFiles: readonly string[];
}

export const EXTENDED_WHISPER_MODELS: Record<ExtendedWhisperModelId, ExtendedWhisperModelInfo> = {
  'whisper-tiny': {
    ...WHISPER_MODEL_SPECS['whisper-tiny'],
    requiresWebGpuRecommended: false,
    arabicScore: 'basic',
  },
  'whisper-base': {
    ...WHISPER_MODEL_SPECS['whisper-base'],
    requiresWebGpuRecommended: false,
    arabicScore: 'good',
  },
  'whisper-small': {
    ...WHISPER_MODEL_SPECS['whisper-small'],
    requiresWebGpuRecommended: false,
    arabicScore: 'great',
  },
  'whisper-medium': {
    id: 'whisper-medium',
    folder: 'whisper-medium',
    baseUrl: '/models/whisper-medium/',
    approxSizeMB: 1520,
    requiresWebGpuRecommended: true,
    arabicScore: 'best',
    requiredFiles: WHISPER_REQUIRED_REL_FILES.map((f) => `public/models/whisper-medium/${f}`),
  },
};

export interface TranscriptWord {
  id: string;
  text: string;
  start: number;
  end: number;
  confidence: number;
  speaker?: string;
  deleted?: boolean;
  emoji?: string;
  glossaryMatched?: boolean;
}

export interface TranscriptSegment {
  id: string;
  start: number;
  end: number;
  speaker?: string;
  secondaryText?: string;
  words: TranscriptWord[];
}

export interface CutRange {
  id: string;
  start: number;
  end: number;
  reason: 'word-delete' | 'filler' | 'silence';
}

export interface ChapterItem {
  id: string;
  title: string;
  start: number;
  end: number;
  keywords: string[];
}

export interface ViralMoment {
  id: string;
  title: string;
  start: number;
  end: number;
  score: number;
  reasons: string[];
  transcriptExcerpt: string;
}

export interface BrandKitConfig {
  name: string;
  logoDataUrl?: string;
  primaryColor: string;
  accentColor: string;
  fontFamily: CaptionFontFamily;
  defaultPresetId: string;
  introText?: string;
  introDurationSec: number;
  outroText?: string;
  outroDurationSec: number;
}

export type CaptionFontFamily =
  | "'Cairo', 'IBM Plex Sans Arabic', sans-serif"
  | "'Tajawal', 'Cairo', sans-serif"
  | "'Noto Naskh Arabic', 'Cairo', serif"
  | "'Noto Nastaliq Urdu', 'Noto Naskh Arabic', serif"
  | "'IBM Plex Sans Arabic', system-ui, sans-serif"
  | "system-ui, -apple-system, 'Segoe UI', sans-serif";

export type CaptionAnimationKind =
  | 'karaoke-highlight'
  | 'pop-in'
  | 'bounce'
  | 'box-highlight'
  | 'underline-sweep'
  | 'typewriter'
  | 'glow'
  | 'gradient'
  | 'outline-shadow'
  | 'minimal'
  | 'hormozi-punch'
  | 'subtitle-bar';

export type SafeZonePlatform = 'none' | 'tiktok' | 'reels' | 'shorts';
export type VideoAspectRatio = 'original' | '9:16' | '1:1' | '4:5' | '16:9';

export interface CaptionStyleConfig {
  presetId: string;
  animationKind: CaptionAnimationKind;
  fontFamily: CaptionFontFamily;
  fontSizePx: number;
  textColor: string;
  highlightColor: string;
  secondaryHighlightColor: string;
  strokeColor: string;
  strokeWidthPx: number;
  shadowColor: string;
  shadowBlurPx: number;
  bgColor: string;
  bgOpacity: number;
  positionYPercent: number;
  wordsPerLine: number;
  maxLines: number;
  animationSpeed: number;
  uppercaseLatin: boolean;
  autoEmoji: boolean;
  safeZone: SafeZonePlatform;
}

export interface CaptionStylePreset {
  id: string;
  nameEn: string;
  nameAr: string;
  category: 'viral' | 'karaoke' | 'editorial' | 'neon' | 'broadcast' | 'arabic-rtl';
  config: CaptionStyleConfig;
}

export interface CaptionProjectDocument {
  schemaVersion: 1;
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  language: WhisperLanguageCode;
  task: 'transcribe' | 'translate';
  durationSec: number;
  segments: TranscriptSegment[];
  cutRanges: CutRange[];
  glossaryTerms: string[];
  brandKit: BrandKitConfig;
  style: CaptionStyleConfig;
  aspectRatio: VideoAspectRatio;
  detectedBackend: 'webgpu' | 'wasm' | 'sample';
  modelUsed: ExtendedWhisperModelId;
}

export type BatchJobStatus = 'queued' | 'decoding' | 'transcribing' | 'done' | 'cancelled' | 'error';

export interface BatchQueueItem {
  id: string;
  file: File;
  fileName: string;
  sizeBytes: number;
  durationSec: number;
  status: BatchJobStatus;
  progress: number;
  error?: string;
  document?: CaptionProjectDocument;
}

export type TranscriptExportFormat =
  | 'srt'
  | 'vtt'
  | 'ass'
  | 'lrc'
  | 'txt'
  | 'md'
  | 'json'
  | 'csv'
  | 'docx'
  | 'edl';

export type VideoExportFormat = 'mp4' | 'webm';
export type VideoResolutionPreset = 'source' | '1080p' | '720p';

export interface VideoExportOptions {
  format: VideoExportFormat;
  resolution: VideoResolutionPreset;
  fps: 30 | 60;
  aspectRatio: VideoAspectRatio;
  clipRangeSec?: { start: number; end: number };
  smartFaceCrop?: boolean;
  burnCaptions: boolean;
  includeBrandOverlay: boolean;
}

export type VideoExportWorkerMessage =
  | {
      type: 'progress';
      percent: number;
      frameIndex: number;
      totalFrames: number;
      stage: 'preparing' | 'encoding' | 'muxing' | 'done';
    }
  | { type: 'cancelled' }
  | { type: 'error'; message: string };
