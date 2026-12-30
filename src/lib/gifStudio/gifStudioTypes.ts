export type AnimatedOutputFormat = 'gif' | 'webp' | 'apng';
export type GifFitMode = 'contain' | 'cover';
export type SpeedRampMode = 'normal' | 'slow-middle' | 'fast-middle' | 'ease-in-out';

export type PlatformPresetId =
  | 'custom'
  | 'whatsapp-anim'
  | 'whatsapp-static'
  | 'discord-sticker'
  | 'discord-emoji'
  | 'telegram-static'
  | 'imessage'
  | 'discord-upload'
  | 'target-5mb'
  | 'target-8mb'
  | 'target-15mb';

export interface PlatformPresetSpec {
  id: PlatformPresetId;
  format: AnimatedOutputFormat;
  width: number;
  height: number;
  maxBytes: number;
  maxDurationSec: number | null;
  minFrameDelayMs: number;
  maxColors: number;
  transparentSquare: boolean;
  labelEn: string;
  labelAr: string;
}

export const PLATFORM_PRESETS: readonly PlatformPresetSpec[] = [
  {
    id: 'custom',
    format: 'gif',
    width: 480,
    height: 360,
    maxBytes: 0,
    maxDurationSec: 30,
    minFrameDelayMs: 20,
    maxColors: 128,
    transparentSquare: false,
    labelEn: 'Custom Settings',
    labelAr: 'إعدادات مخصصة',
  },
  {
    id: 'whatsapp-anim',
    format: 'webp',
    width: 512,
    height: 512,
    maxBytes: 500 * 1024,
    maxDurationSec: 10,
    minFrameDelayMs: 8,
    maxColors: 256,
    transparentSquare: true,
    labelEn: 'WhatsApp Animated Sticker (512×512 WebP ≤ 500 KB)',
    labelAr: 'ملصق واتساب متحرك (512×512 WebP ≤ 500 KB)',
  },
  {
    id: 'whatsapp-static',
    format: 'webp',
    width: 512,
    height: 512,
    maxBytes: 100 * 1024,
    maxDurationSec: null,
    minFrameDelayMs: 100,
    maxColors: 256,
    transparentSquare: true,
    labelEn: 'WhatsApp Static Sticker (512×512 WebP ≤ 100 KB)',
    labelAr: 'ملصق واتساب ثابت (512×512 WebP ≤ 100 KB)',
  },
  {
    id: 'discord-sticker',
    format: 'apng',
    width: 320,
    height: 320,
    maxBytes: 512 * 1024,
    maxDurationSec: 5,
    minFrameDelayMs: 20,
    maxColors: 256,
    transparentSquare: true,
    labelEn: 'Discord Sticker (320×320 APNG ≤ 512 KB)',
    labelAr: 'ملصق ديسكورد (320×320 APNG ≤ 512 KB)',
  },
  {
    id: 'discord-emoji',
    format: 'gif',
    width: 128,
    height: 128,
    maxBytes: 256 * 1024 - 1,
    maxDurationSec: 8,
    minFrameDelayMs: 20,
    maxColors: 128,
    transparentSquare: true,
    labelEn: 'Discord Emoji (128×128 GIF < 256 KB)',
    labelAr: 'إيموجي ديسكورد (128×128 GIF < 256 KB)',
  },
  {
    id: 'telegram-static',
    format: 'webp',
    width: 512,
    height: 512,
    maxBytes: 512 * 1024,
    maxDurationSec: null,
    minFrameDelayMs: 100,
    maxColors: 256,
    transparentSquare: false,
    labelEn: 'Telegram Static Sticker (512px WebP ≤ 512 KB)',
    labelAr: 'ملصق تيليجرام ثابت (512px WebP ≤ 512 KB)',
  },
  {
    id: 'imessage',
    format: 'apng',
    width: 408,
    height: 408,
    maxBytes: 500 * 1024,
    maxDurationSec: 10,
    minFrameDelayMs: 20,
    maxColors: 256,
    transparentSquare: true,
    labelEn: 'iMessage Sticker (408×408 APNG ≤ 500 KB)',
    labelAr: 'ملصق iMessage (408×408 APNG ≤ 500 KB)',
  },
  {
    id: 'discord-upload',
    format: 'gif',
    width: 640,
    height: 480,
    maxBytes: 20 * 1024 * 1024,
    maxDurationSec: 30,
    minFrameDelayMs: 20,
    maxColors: 256,
    transparentSquare: false,
    labelEn: 'Discord Upload (≤ 20 MB)',
    labelAr: 'رفع ديسكورد (≤ 20 MB)',
  },
  {
    id: 'target-5mb',
    format: 'gif',
    width: 480,
    height: 360,
    maxBytes: 5 * 1024 * 1024,
    maxDurationSec: 30,
    minFrameDelayMs: 20,
    maxColors: 128,
    transparentSquare: false,
    labelEn: 'Target ≤ 5 MB',
    labelAr: 'هدف الحجم ≤ 5 MB',
  },
  {
    id: 'target-8mb',
    format: 'gif',
    width: 540,
    height: 405,
    maxBytes: 8 * 1024 * 1024,
    maxDurationSec: 30,
    minFrameDelayMs: 20,
    maxColors: 192,
    transparentSquare: false,
    labelEn: 'Target ≤ 8 MB',
    labelAr: 'هدف الحجم ≤ 8 MB',
  },
  {
    id: 'target-15mb',
    format: 'gif',
    width: 640,
    height: 480,
    maxBytes: 15 * 1024 * 1024,
    maxDurationSec: 30,
    minFrameDelayMs: 20,
    maxColors: 256,
    transparentSquare: false,
    labelEn: 'Target ≤ 15 MB',
    labelAr: 'هدف الحجم ≤ 15 MB',
  },
] as const;

export type CaptionStyleKind = 'impact' | 'modern-bar' | 'floating';

export interface CaptionLayer {
  id: string;
  text: string;
  style: CaptionStyleKind;
  x: number; // normalized center X 0..1
  y: number; // normalized center Y 0..1
  widthRatio: number; // normalized max box width 0.25..0.96
  fontSize: number; // base px on 480p reference
  color: string;
  strokeColor: string;
  bgColor: string;
  startFrame: number; // 0-based inclusive
  endFrame: number; // 0-based inclusive
  direction: 'auto' | 'rtl' | 'ltr';
}

export interface GifStudioSettings {
  presetId: PlatformPresetId;
  format: AnimatedOutputFormat;
  width: number;
  height: number;
  fitMode: GifFitMode;
  transparentBg: boolean;
  transparentSquarePad: boolean;
  bgColor: string;
  loopCount: number; // 0 = infinite
  boomerang: boolean;
  reverse: boolean;
  speedRamp: SpeedRampMode;
  makeSeamless: boolean;
  maxColors: number; // 16..256
  localPalettes: boolean; // High Quality mode
  dither: boolean;
  ditherStrength: number; // 0..1
  frameDiffTransparency: boolean;
  webpQuality: number; // 0.3..1
  targetMaxBytes: number; // 0 = disabled
  qualityVsSize: number; // 0..100
  showProgressBar: boolean;
  progressBarColor: string;
  watermarkEnabled: boolean;
}

export const DEFAULT_GIF_STUDIO_SETTINGS: GifStudioSettings = {
  presetId: 'custom',
  format: 'gif',
  width: 480,
  height: 360,
  fitMode: 'cover',
  transparentBg: false,
  transparentSquarePad: false,
  bgColor: '#0F172A',
  loopCount: 0,
  boomerang: false,
  reverse: false,
  speedRamp: 'normal',
  makeSeamless: false,
  maxColors: 128,
  localPalettes: false,
  dither: true,
  ditherStrength: 0.85,
  frameDiffTransparency: true,
  webpQuality: 0.84,
  targetMaxBytes: 0,
  qualityVsSize: 65,
  showProgressBar: false,
  progressBarColor: '#8B5CF6',
  watermarkEnabled: false,
};

export interface LoopSuggestion {
  startIdx: number;
  endIdx: number;
  similarityScore: number; // 0..100
}

export interface EncodedFramePayload {
  index: number;
  width: number;
  height: number;
  delayMs: number;
  rgbaBuffer: ArrayBuffer;
}

// ==========================================
// Worker Protocol (Discriminated Unions)
// ==========================================
export interface WorkerEncodeConfig {
  jobId: number;
  format: AnimatedOutputFormat;
  width: number;
  height: number;
  loopCount: number;
  maxColors: number;
  localPalettes: boolean;
  dither: boolean;
  ditherStrength: number;
  transparentBg: boolean;
  frameDiffTransparency: boolean;
  webpQuality: number;
  targetMaxBytes: number;
  qualityVsSize: number;
  minFrameDelayMs: number;
}

export type GifWorkerInMessage =
  | {
      type: 'begin-job';
      config: WorkerEncodeConfig;
      totalFrames: number;
    }
  | {
      type: 'push-frame';
      jobId: number;
      index: number;
      width: number;
      height: number;
      delayMs: number;
      rgbaBuffer: ArrayBuffer;
    }
  | {
      type: 'commit-job';
      jobId: number;
    }
  | {
      type: 'cancel-job';
      jobId: number;
    };

export type GifWorkerOutMessage =
  | {
      type: 'frame-ack';
      jobId: number;
      index: number;
    }
  | {
      type: 'progress';
      jobId: number;
      phase: 'collecting' | 'palette' | 'encoding' | 'optimizing';
      progress: number; // 0..1
      etaSec: number | null;
      attempt?: number;
      maxAttempts?: number;
    }
  | {
      type: 'done';
      jobId: number;
      format: AnimatedOutputFormat;
      mime: string;
      buffer: ArrayBuffer;
      byteLength: number;
      width: number;
      height: number;
      frameCount: number;
      paletteColors: string[];
      bandingWarning: boolean;
      fitsTarget: boolean;
      attemptsUsed: number;
    }
  | {
      type: 'error';
      jobId: number;
      message: string;
      aborted?: boolean;
    };
