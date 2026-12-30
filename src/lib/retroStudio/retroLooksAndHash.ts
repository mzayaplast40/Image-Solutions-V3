import type {
  DitherPaletteId,
  RetroLookId,
  RetroLookMeta,
  RetroPaletteMeta,
  RetroPipelineSettings,
} from './retroTypes.ts';

/**
 * Deterministic 32-bit PRNG (Mulberry32) so seeded glitch, VHS, and noise looks are reproducible.
 */
export function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 1337;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const RETRO_PALETTES: readonly RetroPaletteMeta[] = [
  {
    id: '1bit',
    nameEn: '1-Bit Ink & Paper',
    nameAr: 'حبر وورق 1-Bit',
    colors: ['#0F172A', '#F8FAFC'],
  },
  {
    id: 'gameboy',
    nameEn: 'Game Boy DMG (4)',
    nameAr: 'جيم بوي الكلاسيكي',
    colors: ['#0F380F', '#306230', '#8BAC0F', '#9BBC0F'],
  },
  {
    id: 'cga',
    nameEn: 'IBM CGA Cyan/Magenta',
    nameAr: 'ألوان CGA الثمانينات',
    colors: ['#000000', '#55FFFF', '#FF55FF', '#FFFFFF'],
  },
  {
    id: 'c64',
    nameEn: 'Commodore 64 (16)',
    nameAr: 'كومودور 64 الكامل',
    colors: [
      '#000000', '#FFFFFF', '#880000', '#AAFFEE',
      '#CC44CC', '#00CC55', '#0000AA', '#EEEE77',
      '#DD8855', '#664400', '#FF7777', '#333333',
      '#777777', '#AAFF66', '#0088FF', '#BBBBBB',
    ],
  },
  {
    id: 'amber-crt',
    nameEn: 'Amber CRT Phosphor',
    nameAr: 'شاشة فوسفور كهرمانية',
    colors: ['#1A0F00', '#663800', '#CC7700', '#FFB84D'],
  },
  {
    id: 'vaporwave',
    nameEn: 'Y2K Cyber Neon',
    nameAr: 'نيون Y2K السايبري',
    colors: ['#0B0719', '#4C1D95', '#EC4899', '#22D3EE', '#FDE047', '#F8FAFC'],
  },
];

export function resolvePaletteColors(
  paletteId: DitherPaletteId,
  customPalette: readonly string[]
): string[] {
  if (paletteId === 'custom') {
    const clean = customPalette.filter((hex) => /^#[0-9a-fA-F]{6}$/.test(hex.trim()));
    return clean.length >= 2 ? clean.slice(0, 16) : ['#0F172A', '#F8FAFC'];
  }
  const found = RETRO_PALETTES.find((p) => p.id === paletteId);
  return found ? [...found.colors] : ['#0F172A', '#F8FAFC'];
}

export const RETRO_LOOKS: readonly RetroLookMeta[] = [
  {
    id: 'newspaper',
    nameEn: 'Newspaper',
    nameAr: 'صحيفة مطبوعة',
    accentHex: '#475569',
    apply: (seed) => ({
      lookId: 'newspaper',
      intensity: 100,
      seed,
      dither: {
        enabled: false,
        algorithm: 'bayer-4',
        paletteId: '1bit',
        customPalette: ['#1E293B', '#F1ECE1'],
        strength: 80,
        contrast: 12,
      },
      halftone: {
        enabled: true,
        screenMode: 'newspaper-dots',
        frequency: 9,
        angleDeg: 45,
        dotGain: 1.05,
        inkColor: '#1E293B',
        paperColor: '#F3EFE4',
        transparentPaper: false,
      },
      glitch: {
        enabled: true,
        rgbShiftPx: 0,
        scanlineDisplacement: 0,
        blockShift: 0,
        jpegArtifact: 0,
        vhsTracking: 0,
        crtCurvature: 0,
        bloom: 0,
        grain: 18,
      },
      riso: {
        enabled: false,
        ink1Hex: '#FF48B0',
        ink2Hex: '#0078BF',
        paperHex: '#FAF6EE',
        misregistrationPx: 4,
        risoGrain: 24,
      },
    }),
  },
  {
    id: 'zine',
    nameEn: 'Punk Zine',
    nameAr: 'مجلة زين مستقلة',
    accentHex: '#0F172A',
    apply: (seed) => ({
      lookId: 'zine',
      intensity: 100,
      seed,
      dither: {
        enabled: true,
        algorithm: 'atkinson',
        paletteId: '1bit',
        customPalette: ['#09090B', '#FAFAF9'],
        strength: 95,
        contrast: 26,
      },
      halftone: {
        enabled: false,
        screenMode: 'line-screen',
        frequency: 8,
        angleDeg: 25,
        dotGain: 1.1,
        inkColor: '#09090B',
        paperColor: '#FAFAF9',
        transparentPaper: false,
      },
      glitch: {
        enabled: true,
        rgbShiftPx: 0,
        scanlineDisplacement: 4,
        blockShift: 0,
        jpegArtifact: 0,
        vhsTracking: 0,
        crtCurvature: 0,
        bloom: 0,
        grain: 34,
      },
      riso: {
        enabled: false,
        ink1Hex: '#FF48B0',
        ink2Hex: '#0078BF',
        paperHex: '#FAF6EE',
        misregistrationPx: 3,
        risoGrain: 25,
      },
    }),
  },
  {
    id: 'gameboy-cam',
    nameEn: 'Game Boy Cam',
    nameAr: 'كاميرا جيم بوي',
    accentHex: '#306230',
    apply: (seed) => ({
      lookId: 'gameboy-cam',
      intensity: 100,
      seed,
      dither: {
        enabled: true,
        algorithm: 'bayer-4',
        paletteId: 'gameboy',
        customPalette: ['#0F380F', '#306230', '#8BAC0F', '#9BBC0F'],
        strength: 100,
        contrast: 15,
      },
      halftone: {
        enabled: false,
        screenMode: 'newspaper-dots',
        frequency: 10,
        angleDeg: 45,
        dotGain: 1,
        inkColor: '#0F380F',
        paperColor: '#9BBC0F',
        transparentPaper: false,
      },
      glitch: {
        enabled: true,
        rgbShiftPx: 0,
        scanlineDisplacement: 0,
        blockShift: 0,
        jpegArtifact: 0,
        vhsTracking: 0,
        crtCurvature: 14,
        bloom: 6,
        grain: 8,
      },
      riso: {
        enabled: false,
        ink1Hex: '#FF48B0',
        ink2Hex: '#0078BF',
        paperHex: '#FAF6EE',
        misregistrationPx: 4,
        risoGrain: 20,
      },
    }),
  },
  {
    id: 'riso-poster',
    nameEn: 'Riso Poster',
    nameAr: 'ملصق ريزوجراف',
    accentHex: '#FF48B0',
    apply: (seed) => ({
      lookId: 'riso-poster',
      intensity: 100,
      seed,
      dither: {
        enabled: false,
        algorithm: 'floyd-steinberg',
        paletteId: '1bit',
        customPalette: ['#0F172A', '#F8FAFC'],
        strength: 75,
        contrast: 8,
      },
      halftone: {
        enabled: false,
        screenMode: 'newspaper-dots',
        frequency: 8,
        angleDeg: 45,
        dotGain: 1,
        inkColor: '#0078BF',
        paperColor: '#FAF6EE',
        transparentPaper: false,
      },
      glitch: {
        enabled: false,
        rgbShiftPx: 0,
        scanlineDisplacement: 0,
        blockShift: 0,
        jpegArtifact: 0,
        vhsTracking: 0,
        crtCurvature: 0,
        bloom: 0,
        grain: 12,
      },
      riso: {
        enabled: true,
        ink1Hex: '#FF48B0',
        ink2Hex: '#0078BF',
        paperHex: '#FAF6EE',
        misregistrationPx: 6,
        risoGrain: 32,
      },
    }),
  },
  {
    id: 'vhs-tape',
    nameEn: 'VHS Tape',
    nameAr: 'شريط VHS قديم',
    accentHex: '#EF4444',
    apply: (seed) => ({
      lookId: 'vhs-tape',
      intensity: 100,
      seed,
      dither: {
        enabled: false,
        algorithm: 'bayer-2',
        paletteId: 'c64',
        customPalette: ['#0F172A', '#F8FAFC'],
        strength: 40,
        contrast: 4,
      },
      halftone: {
        enabled: false,
        screenMode: 'line-screen',
        frequency: 6,
        angleDeg: 0,
        dotGain: 1,
        inkColor: '#0F172A',
        paperColor: '#FFFFFF',
        transparentPaper: false,
      },
      glitch: {
        enabled: true,
        rgbShiftPx: 11,
        scanlineDisplacement: 16,
        blockShift: 8,
        jpegArtifact: 26,
        vhsTracking: 65,
        crtCurvature: 34,
        bloom: 28,
        grain: 42,
      },
      riso: {
        enabled: false,
        ink1Hex: '#FF48B0',
        ink2Hex: '#0078BF',
        paperHex: '#FAF6EE',
        misregistrationPx: 4,
        risoGrain: 20,
      },
    }),
  },
  {
    id: 'y2k-cyber',
    nameEn: 'Y2K Cyber',
    nameAr: 'سايبر Y2K',
    accentHex: '#06B6D4',
    apply: (seed) => ({
      lookId: 'y2k-cyber',
      intensity: 100,
      seed,
      dither: {
        enabled: true,
        algorithm: 'blue-noise',
        paletteId: 'vaporwave',
        customPalette: ['#0B0719', '#EC4899', '#22D3EE', '#F8FAFC'],
        strength: 85,
        contrast: 18,
      },
      halftone: {
        enabled: false,
        screenMode: 'cmyk-dots',
        frequency: 9,
        angleDeg: 15,
        dotGain: 1,
        inkColor: '#0F172A',
        paperColor: '#FFFFFF',
        transparentPaper: false,
      },
      glitch: {
        enabled: true,
        rgbShiftPx: 16,
        scanlineDisplacement: 12,
        blockShift: 18,
        jpegArtifact: 18,
        vhsTracking: 12,
        crtCurvature: 22,
        bloom: 42,
        grain: 14,
      },
      riso: {
        enabled: false,
        ink1Hex: '#FF48B0',
        ink2Hex: '#0078BF',
        paperHex: '#FAF6EE',
        misregistrationPx: 4,
        risoGrain: 20,
      },
    }),
  },
];

export const DEFAULT_RETRO_SETTINGS: RetroPipelineSettings = {
  ...RETRO_LOOKS[4].apply(2026), // starts with lively VHS Tape or Newspaper look ready to tweak
  aspectPreset: 'original',
  maskTarget: 'full',
};

export function applyLookPreset(
  lookId: Exclude<RetroLookId, 'custom'>,
  seed: number,
  current: RetroPipelineSettings
): RetroPipelineSettings {
  const found = RETRO_LOOKS.find((l) => l.id === lookId) ?? RETRO_LOOKS[0];
  return {
    ...found.apply(seed),
    aspectPreset: current.aspectPreset,
    maskTarget: current.maskTarget,
  };
}

/**
 * Generates deterministic random settings for the "Randomize" seed button.
 */
export function randomizeRetroSettings(
  seed: number,
  current: RetroPipelineSettings
): RetroPipelineSettings {
  const rng = createSeededRng(seed);
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)];
  const baseLook = pick(RETRO_LOOKS).id;
  const preset = applyLookPreset(baseLook, seed, current);
  return {
    ...preset,
    seed,
    intensity: Math.round(70 + rng() * 30),
    glitch: {
      ...preset.glitch,
      rgbShiftPx: preset.glitch.enabled ? Math.round(rng() * 24) : 0,
      scanlineDisplacement: preset.glitch.enabled ? Math.round(rng() * 22) : 0,
      blockShift: preset.glitch.enabled ? Math.round(rng() * 22) : 0,
    },
    halftone: {
      ...preset.halftone,
      frequency: Math.round(6 + rng() * 14),
      angleDeg: Math.round(rng() * 75),
    },
  };
}

/**
 * Encodes current seeded look & stack settings into a URL hash string `#retro=...`.
 */
export function encodeRetroSettingsHash(settings: RetroPipelineSettings): string {
  const json = JSON.stringify(settings);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `retro=${b64}`;
}

export function decodeRetroSettingsHash(hashStr: string): RetroPipelineSettings | null {
  const match = hashStr.match(/retro=([A-Za-z0-9\-_]+)/);
  if (!match) return null;
  try {
    let b64 = match[1].replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<RetroPipelineSettings>;
    if (!parsed || typeof parsed.seed !== 'number' || !parsed.dither || !parsed.halftone || !parsed.glitch || !parsed.riso) {
      return null;
    }
    return {
      ...DEFAULT_RETRO_SETTINGS,
      ...parsed,
    };
  } catch {
    return null;
  }
}
