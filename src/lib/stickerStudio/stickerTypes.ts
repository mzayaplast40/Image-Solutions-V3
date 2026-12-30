export type StickerPlatformId =
  | 'whatsapp-static'
  | 'whatsapp-animated'
  | 'telegram-sticker'
  | 'discord-sticker'
  | 'discord-emoji';

export type StickerStylePreset =
  | 'white-die-cut'
  | 'holo-gradient'
  | 'comic-halftone'
  | 'y2k-glossy'
  | 'custom';

export type StickerCutoutMode = 'none' | 'ai-auto' | 'edge-flood';

export type StickerRefineTool = 'view' | 'magic-wand' | 'brush-keep' | 'brush-erase' | 'lasso';

export type StickerPreviewBackdrop = 'checkerboard' | 'before-after' | 'chat-light' | 'chat-dark';

export type StickerMotionPreset = 'none' | 'pulse' | 'wiggle' | 'bounce' | 'float';

export type StickerExportFormat = 'webp' | 'png' | 'apng';

export type StickerShapeMask = 'original' | 'rounded' | 'circle' | 'heart' | 'star';

export interface PlatformSpec {
  id: StickerPlatformId;
  width: number;
  height: number;
  maxBytes: number;
  recommendedFormat: StickerExportFormat;
  supportsApng: boolean;
  supportsWebp: boolean;
  supportsPng: boolean;
}

export interface StickerEmojiOverlay {
  emoji: string;
  xRatio: number; // 0.1..0.9
  yRatio: number; // 0.1..0.9
  sizePx: number;
}

export interface StickerStudioSettings {
  platformId: StickerPlatformId;
  stylePreset: StickerStylePreset;
  shape: StickerShapeMask;
  fitMode: 'contain' | 'cover';
  paddingPx: number;
  cutoutMode: StickerCutoutMode;
  aiSensitivity: number; // 15..90
  aiSmoothness: number; // 0..8
  aiDehalo: number; // 0..100
  bgTolerance: number; // 10..90 for edge flood
  outlineEnabled: boolean;
  outlineColor: string;
  outlineWidthPx: number;
  shadowEnabled: boolean;
  captionText: string;
  captionPosition: 'bottom' | 'top' | 'center';
  captionDirection: 'auto' | 'rtl' | 'ltr';
  captionColor: string;
  captionStrokeColor: string;
  captionFontSize: number;
  emojiOverlay: StickerEmojiOverlay | null;
  exportFormat: StickerExportFormat;
  autoFitBytes: boolean;
  webpQuality: number; // 0.15..0.96
  motionPreset: StickerMotionPreset;
}

export interface StickerPackEntry {
  id: string;
  name: string;
  previewDataUrl: string;
  bytes: Uint8Array;
  format: StickerExportFormat;
  width: number;
  height: number;
  isTrayIcon: boolean;
}

export interface StickerComplianceResult {
  passed: boolean;
  bytes: number;
  maxBytes: number;
  platformId: StickerPlatformId;
  ratioPercent: number;
}

export type OutlineWorkerRequest = {
  id: number;
  type: 'COMPUTE_OUTLINE';
  payload: {
    width: number;
    height: number;
    rgbaBuffer: ArrayBuffer;
    outlineWidthPx: number;
    outlineColor: string;
    stylePreset: StickerStylePreset;
    shadowEnabled: boolean;
  };
};

export type OutlineWorkerResponse =
  | {
      id: number;
      type: 'OUTLINE_RESULT';
      outlineBuffer: ArrayBuffer;
      glossBuffer: ArrayBuffer;
    }
  | {
      id: number;
      type: 'OUTLINE_ERROR';
      error: string;
    };
