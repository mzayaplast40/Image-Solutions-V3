export type ProceduralLookId =
  | 'none'
  | 'teal-orange'
  | 'kodak-warm'
  | 'fuji-green'
  | 'bw-film'
  | 'cinematic-night'
  | 'matte'
  | 'golden-hour';

export type CurveChannel = 'rgb' | 'r' | 'g' | 'b';

export type HslBandKey = 'reds' | 'oranges' | 'yellows' | 'greens' | 'cyans' | 'blues';

export interface CurvePoint {
  x: number; // 0..1
  y: number; // 0..1
}

export type ToneCurvesState = Record<CurveChannel, CurvePoint[]>;

export interface HslBandAdjustment {
  hue: number; // -45..45 degrees
  sat: number; // -100..100
  lum: number; // -100..100
}

export type HslMixerState = Record<HslBandKey, HslBandAdjustment>;

export interface SplitToningState {
  shadowHue: number; // 0..360
  shadowSat: number; // 0..100
  highlightHue: number; // 0..360
  highlightSat: number; // 0..100
  balance: number; // -100..100
}

export interface FilmGradeSettings {
  lookId: ProceduralLookId;
  lutIntensity: number; // 0..100
  exposure: number; // -2.5..2.5 stops
  contrast: number; // -100..100
  temperature: number; // -100..100 (warm/cool)
  tint: number; // -100..100 (green/magenta)
  saturation: number; // -100..100
  vibrance: number; // -100..100
  vignette: number; // 0..100
  filmGrain: number; // 0..100
  grainSize: number; // 1..3
  halation: number; // 0..100
  curves: ToneCurvesState;
  hsl: HslMixerState;
  splitToning: SplitToningState;
}

export interface ParsedCubeLut {
  title: string;
  dimension: 1 | 3;
  size: number;
  domainMin: [number, number, number];
  domainMax: [number, number, number];
  data: Float32Array; // 3 * size (1D) or 3 * size^3 (3D), row-major B slowest, G middle, R fastest
}

export interface LabMoments {
  meanL: number;
  meanA: number;
  meanB: number;
  stdL: number;
  stdA: number;
  stdB: number;
}

export interface ReinhardLabTransfer {
  source: LabMoments;
  target: LabMoments;
  strength: number; // 0..1
}

export interface ScopeHistograms {
  r: Uint32Array;
  g: Uint32Array;
  b: Uint32Array;
  luma: Uint32Array;
  waveformCols: number;
  waveformRows: number;
  waveformR: Uint16Array;
  waveformG: Uint16Array;
  waveformB: Uint16Array;
  maxBinCount: number;
}

export type LutExportFormat = 'png' | 'jpeg' | 'webp';
