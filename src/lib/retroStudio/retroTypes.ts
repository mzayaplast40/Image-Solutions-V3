export type DitherAlgorithm =
  | 'floyd-steinberg'
  | 'atkinson'
  | 'bayer-2'
  | 'bayer-4'
  | 'bayer-8'
  | 'blue-noise';

export type DitherPaletteId =
  | '1bit'
  | 'gameboy'
  | 'cga'
  | 'c64'
  | 'amber-crt'
  | 'vaporwave'
  | 'custom';

export type HalftoneScreenMode =
  | 'newspaper-dots'
  | 'line-screen'
  | 'cmyk-dots'
  | 'diamond-dots';

export type RetroLookId =
  | 'custom'
  | 'newspaper'
  | 'zine'
  | 'gameboy-cam'
  | 'riso-poster'
  | 'vhs-tape'
  | 'y2k-cyber';

export type RetroAspectPreset = 'original' | '1:1' | '4:5' | '9:16';

export type RetroMaskTarget = 'full' | 'subject-only' | 'background-only' | 'brush-mask';

export interface DitherStageConfig {
  enabled: boolean;
  algorithm: DitherAlgorithm;
  paletteId: DitherPaletteId;
  customPalette: string[]; // up to 16 hex strings
  strength: number; // 0..100
  contrast: number; // -50..50
}

export interface HalftoneStageConfig {
  enabled: boolean;
  screenMode: HalftoneScreenMode;
  frequency: number; // 4..28 px cell size
  angleDeg: number; // 0..90 deg
  dotGain: number; // 0.4..1.4
  inkColor: string;
  paperColor: string;
  transparentPaper: boolean;
}

export interface GlitchStageConfig {
  enabled: boolean;
  rgbShiftPx: number; // 0..40
  scanlineDisplacement: number; // 0..40
  blockShift: number; // 0..40
  jpegArtifact: number; // 0..100
  vhsTracking: number; // 0..100
  crtCurvature: number; // 0..100
  bloom: number; // 0..100
  grain: number; // 0..100
}

export interface RisoStageConfig {
  enabled: boolean;
  ink1Hex: string;
  ink2Hex: string;
  paperHex: string;
  misregistrationPx: number; // 0..16
  risoGrain: number; // 0..100
}

export interface RetroPipelineSettings {
  lookId: RetroLookId;
  intensity: number; // 0..100
  seed: number;
  aspectPreset: RetroAspectPreset;
  maskTarget: RetroMaskTarget;
  dither: DitherStageConfig;
  halftone: HalftoneStageConfig;
  glitch: GlitchStageConfig;
  riso: RisoStageConfig;
}

export interface RetroPaletteMeta {
  id: Exclude<DitherPaletteId, 'custom'>;
  nameEn: string;
  nameAr: string;
  colors: string[];
}

export interface RetroLookMeta {
  id: Exclude<RetroLookId, 'custom'>;
  nameEn: string;
  nameAr: string;
  accentHex: string;
  apply: (seed: number) => Omit<RetroPipelineSettings, 'aspectPreset' | 'maskTarget'>;
}

export type RetroWorkerRequest = {
  id: number;
  type: 'PROCESS_FRAME';
  payload: {
    width: number;
    height: number;
    rgbaBuffer: ArrayBuffer;
    maskAlphaBuffer: ArrayBuffer | null;
    settings: RetroPipelineSettings;
    timeSec: number;
  };
};

export type RetroWorkerResponse =
  | {
      id: number;
      type: 'FRAME_RESULT';
      rgbaBuffer: ArrayBuffer;
      elapsedMs: number;
    }
  | {
      id: number;
      type: 'FRAME_ERROR';
      error: string;
    };
