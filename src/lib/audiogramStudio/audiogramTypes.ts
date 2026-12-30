export type VisualizerStyle =
  | 'bars'
  | 'mirrored-bars'
  | 'circular'
  | 'waveform'
  | 'particles';

export type AudiogramAspect = '9:16' | '1:1' | '4:5' | '16:9';

export type AudiogramStylePresetId =
  | 'custom'
  | 'quran'
  | 'nasheed'
  | 'podcast'
  | 'lofi';

export type AudiogramExportFormat = 'mp4' | 'webm';
export type AudiogramResolution = '720p' | '1080p';
export type AudiogramFps = 30 | 60;

export interface CaptionWordToken {
  text: string;
  startSec: number;
  endSec: number;
}

export interface CaptionCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
  words: CaptionWordToken[];
}

export interface AudiogramSettings {
  presetId: AudiogramStylePresetId;
  visualizer: VisualizerStyle;
  aspect: AudiogramAspect;
  showSafeZones: boolean;
  bgHex: string;
  bgSecondaryHex: string;
  paletteStartHex: string;
  paletteEndHex: string;
  accentHex: string;
  textHex: string;
  smoothing: number; // 0..0.92
  beatPulseStrength: number; // 0..1
  trimStartSec: number;
  trimEndSec: number;
  showProgressBar: boolean;
  episodeTitle: string;
  showName: string;
  captionsRaw: string;
  exportFormat: AudiogramExportFormat;
  exportResolution: AudiogramResolution;
  exportFps: AudiogramFps;
}

export interface AudiogramStylePresetMeta {
  id: Exclude<AudiogramStylePresetId, 'custom'>;
  nameEn: string;
  nameAr: string;
  apply: (current: AudiogramSettings) => AudiogramSettings;
}

export interface DeterministicFftFrame {
  bins: Float32Array; // normalized 0..1 across 64 spectrum bands
  waveform: Float32Array; // -1..1 across 128 points
  bassEnergy: number; // 0..1 low-frequency pulse energy
}

export interface AudiogramExportProgress {
  fraction: number; // 0..1
  currentFrame: number;
  totalFrames: number;
  stage: 'audio' | 'frames' | 'mux';
  mode: 'webcodecs-worker' | 'webcodecs-main' | 'mediarecorder';
}

export interface AudiogramExportResult {
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
  width: number;
  height: number;
  durationSec: number;
  mode: 'webcodecs-worker' | 'webcodecs-main' | 'mediarecorder';
}
