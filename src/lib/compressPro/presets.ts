import {
  ALL_CODECS,
  DEFAULT_CODEC_OPTIONS,
  type BatchCompressItem,
  type ChromaSubsampling,
  type CodecId,
  type CodecOptions,
} from './types';

export interface CompressPresetRecipe {
  id: string;
  labelKey: 'presetWebHero' | 'presetWhatsApp' | 'presetEmail';
  options: Partial<CodecOptions>;
  targetKb: number | null;
}

export const BUILTIN_COMPRESS_PRESETS: readonly CompressPresetRecipe[] = [
  {
    id: 'web-hero',
    labelKey: 'presetWebHero',
    options: {
      codec: 'webp',
      quality: 82,
      chromaSubsampling: '4:2:0',
      progressive: true,
      effort: 5,
      lossless: false,
      stripMetadata: true,
      maxWidth: 1920,
      maxHeight: 0,
    },
    targetKb: null,
  },
  {
    id: 'whatsapp',
    labelKey: 'presetWhatsApp',
    options: {
      codec: 'mozjpeg',
      quality: 78,
      chromaSubsampling: '4:2:0',
      progressive: true,
      effort: 4,
      lossless: false,
      stripMetadata: true,
      maxWidth: 1600,
      maxHeight: 1600,
    },
    targetKb: 250,
  },
  {
    id: 'email',
    labelKey: 'presetEmail',
    options: {
      codec: 'mozjpeg',
      quality: 72,
      chromaSubsampling: '4:2:0',
      progressive: true,
      effort: 4,
      lossless: false,
      stripMetadata: true,
      maxWidth: 1280,
      maxHeight: 0,
    },
    targetKb: 200,
  },
];

const VALID_CHROMA = new Set<ChromaSubsampling>(['4:4:4', '4:2:2', '4:2:0']);

function encodeChromaToken(chroma: ChromaSubsampling): string {
  return chroma.replace(/:/g, '');
}

function decodeChromaToken(token: string): ChromaSubsampling {
  if (token === '444' || token === '4:4:4') return '4:4:4';
  if (token === '422' || token === '4:2:2') return '4:2:2';
  if (token === '420' || token === '4:2:0') return '4:2:0';
  return '4:2:0';
}

/**
 * Serializes compressor settings into a compact shareable preset string (e.g. `imgc1:webp:82:420:...`).
 */
export function encodePresetString(opts: CodecOptions, targetKb: number | null): string {
  const flags = [
    opts.progressive ? 'p' : '-',
    opts.lossless ? 'l' : '-',
    opts.pngPalette ? 'q' : '-',
    opts.stripMetadata ? 's' : '-',
  ].join('');
  return [
    'imgc1',
    opts.codec,
    Math.round(opts.quality),
    encodeChromaToken(opts.chromaSubsampling),
    flags,
    Math.round(opts.effort),
    Math.round(opts.pngColors),
    Math.max(0, Math.round(opts.maxWidth)),
    Math.max(0, Math.round(opts.maxHeight)),
    targetKb && targetKb > 0 ? Math.round(targetKb) : 0,
  ].join(':');
}

/**
 * Parses and validates a shareable preset string back into typed CodecOptions.
 */
export function decodePresetString(
  raw: string
): { options: CodecOptions; targetKb: number | null } | null {
  const trimmed = raw.trim();
  const parts = trimmed.split(':');
  if (parts.length < 10 || parts[0] !== 'imgc1') return null;

  const codec = parts[1] as CodecId;
  if (!ALL_CODECS.includes(codec)) return null;

  const quality = Math.max(5, Math.min(100, Number(parts[2])));
  if (!Number.isFinite(quality)) return null;

  const candidate = decodeChromaToken(parts[3]);
  const chromaSubsampling = VALID_CHROMA.has(candidate) ? candidate : '4:2:0';

  const flags = parts[4];
  const effort = Math.max(0, Math.min(9, Number(parts[5]) || DEFAULT_CODEC_OPTIONS.effort));
  const pngColors = Math.max(8, Math.min(256, Number(parts[6]) || 256));
  const maxWidth = Math.max(0, Math.min(8192, Number(parts[7]) || 0));
  const maxHeight = Math.max(0, Math.min(8192, Number(parts[8]) || 0));
  const targetKbRaw = Number(parts[9]) || 0;

  return {
    options: {
      codec,
      quality,
      chromaSubsampling,
      progressive: flags.includes('p'),
      lossless: flags.includes('l'),
      pngPalette: flags.includes('q'),
      stripMetadata: flags.includes('s'),
      effort,
      pngColors,
      maxWidth,
      maxHeight,
    },
    targetKb: targetKbRaw >= 5 ? targetKbRaw : null,
  };
}

function escapeCsvCell(val: string | number): string {
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildSavingsCsv(items: BatchCompressItem[]): string {
  const header = [
    'Filename',
    'Original Bytes',
    'Compressed Bytes',
    'Savings %',
    'Codec',
    'Engine',
    'Width',
    'Height',
    'SSIM',
    'PSNR (dB)',
    'Status',
  ];
  const rows = items.map((item) => {
    const out = item.outcome;
    const compBytes = out?.bytes ?? '';
    const savingsPct =
      out && item.originalBytes > 0
        ? Math.round(((item.originalBytes - out.bytes) / item.originalBytes) * 1000) / 10
        : '';
    return [
      item.name,
      item.originalBytes,
      compBytes,
      savingsPct,
      out?.codec ?? '',
      out?.engineUsed ?? '',
      out?.width ?? '',
      out?.height ?? '',
      out?.metrics?.ssim ?? '',
      out?.metrics?.psnrDb ?? '',
      item.status,
    ]
      .map(escapeCsvCell)
      .join(',');
  });
  return [header.join(','), ...rows].join('\n');
}

export function formatBytesLtr(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function calcSavingsPct(origBytes: number, compBytes: number): number {
  if (origBytes <= 0) return 0;
  return Math.round(((origBytes - compBytes) / origBytes) * 1000) / 10;
}
