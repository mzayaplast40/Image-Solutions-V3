export type AsciiArtMode =
  | 'detailed-ascii'
  | 'compact-ascii'
  | 'block-shades'
  | 'cp437-ansi'
  | 'braille'
  | 'binary'
  | 'emoji-mosaic'
  | 'custom';

export type BrailleDitherMode =
  | 'none'
  | 'floyd-steinberg'
  | 'atkinson'
  | 'bayer-4x4'
  | 'blue-noise';

export type AsciiColorMode = 'mono' | 'fg-color' | 'bg-color' | 'ansi-24bit';

export type AsciiTerminalLook =
  | 'terminal-green'
  | 'amber-phosphor'
  | 'gameboy'
  | 'neon-cyber'
  | 'sunset-gradient'
  | 'clean-dark'
  | 'clean-light';

export type ChatFitPresetId =
  | 'custom'
  | 'discord'
  | 'x-post'
  | 'bio'
  | 'readme'
  | 'hd-terminal'
  | 'github'
  | 'twitch'
  | 'profile-braille';

export interface AsciiConversionSettings {
  mode: AsciiArtMode;
  cols: number;
  cellAspect: number;
  brightness: number;
  contrast: number;
  gamma: number;
  useLinearLuminance: boolean;
  autoLevels: boolean;
  invert: boolean;
  ditherMode: BrailleDitherMode;
  useOtsuThreshold: boolean;
  manualThreshold: number;
  edgeEmphasis: number;
  nonCollapsingBlank: boolean;
  colorMode: AsciiColorMode;
  look: AsciiTerminalLook;
  crtScanlines: boolean;
  crtGlow: boolean;
  customCharset: string;
  wrapCodeBlock: boolean;
  chatPreset: ChatFitPresetId;
}

export interface EmojiPaletteSwatch {
  emoji: string;
  l: number;
  a: number;
  b: number;
}

export interface AsciiCellRun {
  text: string;
  fg: string;
  bg: string;
}

export interface AsciiArtOutput {
  cols: number;
  rows: number;
  plainText: string;
  ansiText: string;
  lines: string[];
  /** Packed RGB triples per cell: length = cols * rows * 3 */
  cellRgb: Uint8Array;
  charCount: number;
  lineCount: number;
  usedThreshold: number;
}

export type AsciiWorkerRequest =
  | {
      type: 'render';
      jobId: number;
      width: number;
      height: number;
      rgbaBuffer: ArrayBuffer;
      settings: AsciiConversionSettings;
      emojiPalette: EmojiPaletteSwatch[];
      sortedCustomChars: string[];
    }
  | {
      type: 'cancel';
      jobId: number;
    };

export type AsciiWorkerResponse =
  | {
      type: 'result';
      jobId: number;
      output: AsciiArtOutput;
      elapsedMs: number;
    }
  | {
      type: 'error';
      jobId: number;
      message: string;
    };

export const DEFAULT_ASCII_SETTINGS: AsciiConversionSettings = {
  mode: 'braille',
  cols: 44,
  cellAspect: 0.5,
  brightness: 0,
  contrast: 10,
  gamma: 1.0,
  useLinearLuminance: true,
  autoLevels: false,
  invert: false,
  ditherMode: 'floyd-steinberg',
  useOtsuThreshold: true,
  manualThreshold: 128,
  edgeEmphasis: 0,
  nonCollapsingBlank: true,
  colorMode: 'mono',
  look: 'terminal-green',
  crtScanlines: true,
  crtGlow: true,
  customCharset: ' .:-=+*#%@',
  wrapCodeBlock: false,
  chatPreset: 'custom',
};
