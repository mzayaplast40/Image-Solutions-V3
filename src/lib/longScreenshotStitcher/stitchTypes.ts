export type StitchOrientation = 'vertical' | 'horizontal' | 'panorama';

export type DeviceFrameStyle = 'none' | 'phone' | 'browser' | 'card';

export type StitchExportFormat = 'png' | 'jpeg' | 'webp';

export type PageSplitPreset = 'none' | 'a4' | 'story-1080x1920' | 'auto-limit';

export type MaxWidthPreset = 'original' | '1080' | '1280' | '1600';

export interface FrameSizeMeta {
  id: string;
  width: number;
  height: number;
  name: string;
}

export interface GrayscaleStrip {
  id: string;
  srcWidth: number;
  srcHeight: number;
  width: number;
  height: number;
  /** Row-major 8-bit Rec.709 luminance buffer */
  luma: Uint8Array;
}

export interface FixedBandDetection {
  /** Pixels to trim from top edge (normalized to reference frame height) */
  topRatio: number;
  /** Pixels to trim from bottom edge (normalized to reference frame height) */
  bottomRatio: number;
  topConfidence: number;
  bottomConfidence: number;
}

export interface SeamMatchResult {
  fromId: string;
  toId: string;
  /** Overlap along main stitch axis in source pixels */
  overlapPx: number;
  /** Cross-axis shift (used in panorama mode: vertical drift in px) */
  shiftCrossPx: number;
  /** 0..1 match score */
  confidence: number;
  lowConfidence: boolean;
  /** Original auto-detected overlap so user can reset manual adjustment */
  autoOverlapPx: number;
  manualOverride: boolean;
}

export interface PrivacyBlurBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  strength: number;
}

export interface StitchLayoutSegment {
  frameIndex: number;
  frameId: string;
  srcX: number;
  srcY: number;
  srcW: number;
  srcH: number;
  dstX: number;
  dstY: number;
}

export interface StitchLayoutPlan {
  orientation: StitchOrientation;
  totalWidth: number;
  totalHeight: number;
  segments: StitchLayoutSegment[];
}

export interface StitchPartSlice {
  index: number;
  startX: number;
  startY: number;
  width: number;
  height: number;
  label: string;
}

export interface StitchSettings {
  orientation: StitchOrientation;
  chatReceiptMode: boolean;
  trimHeaders: boolean;
  trimFooters: boolean;
  deviceFrame: DeviceFrameStyle;
  backgroundColor: string;
  paddingPx: number;
  maxWidthPreset: MaxWidthPreset;
  pageSplit: PageSplitPreset;
  exportFormat: StitchExportFormat;
  exportQuality: number;
  stripExif: boolean;
  maxCanvasEdge: number;
}

export interface StitchWorkerRequest {
  requestId: number;
  orientation: StitchOrientation;
  chatReceiptMode: boolean;
  strips: Array<{
    id: string;
    srcWidth: number;
    srcHeight: number;
    width: number;
    height: number;
    lumaBuffer: ArrayBuffer;
  }>;
}

export interface StitchWorkerResponse {
  requestId: number;
  fixedBands: FixedBandDetection;
  seams: SeamMatchResult[];
  error?: string;
}
