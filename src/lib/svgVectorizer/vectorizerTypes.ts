export type VectorMode = 'monochrome' | 'multicolor';

export type ThresholdMethod = 'otsu' | 'manual';

export type CutPreset = 'none' | 'logo-web' | 'cricut-vinyl' | 'laser-cut';

export type DiffViewMode = 'vector' | 'split' | 'overlay' | 'side-by-side';

export interface Point2D {
  x: number;
  y: number;
}

export interface CubicBezierSegment {
  kind: 'line' | 'cubic';
  p0: Point2D;
  p1: Point2D;
  p2: Point2D;
  p3: Point2D;
}

export interface VectorContour {
  closed: boolean;
  isHole: boolean;
  area: number;
  points: Point2D[];
  segments: CubicBezierSegment[];
  pathD: string;
}

export interface VectorLayer {
  colorHex: string;
  rgb: [number, number, number];
  area: number;
  contours: VectorContour[];
  pathsD: string[];
}

export interface VectorizerOptions {
  mode: VectorMode;
  thresholdMethod: ThresholdMethod;
  threshold: number; // 0..255
  invert: boolean;
  denoise: number; // 0..3
  contrast: number; // 0.5..2.0
  turdSize: number; // min contour area in px² (speckle removal)
  alphaMax: number; // corner threshold angle control 0.2..1.5
  optTolerance: number; // RDP curve simplification tolerance in px
  colorCount: number; // 2..32
  stackOverlap: boolean; // gap-free overlap between layers
  logoCleanSnap: boolean; // orthogonal H/V & collinear snap for crisp logos
  cutPreset: CutPreset;
  strokeCutMode: boolean; // emit stroke-only cut paths for laser/plotters
  precision: number; // decimal digits for SVG coordinates
}

export interface VectorizerResult {
  width: number;
  height: number;
  viewBox: string;
  svgMarkup: string;
  layers: VectorLayer[];
  pathCount: number;
  nodeCount: number;
  byteSize: number;
  usedThreshold: number;
  paletteHex: string[];
}

export interface FidelityMetrics {
  scorePercent: number; // 0..100
  mae: number; // 0..255
  psnrDb: number;
}

export interface VectorizerWorkerRequest {
  requestId: number;
  width: number;
  height: number;
  rgbaBuffer: ArrayBuffer;
  options: VectorizerOptions;
}

export interface VectorizerWorkerResponse {
  requestId: number;
  result?: VectorizerResult;
  error?: string;
}
