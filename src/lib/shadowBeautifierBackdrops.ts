// Backdrop library (60+ curated gradients/solids/mesh), OKLab k-means++ Auto-Backdrop, and procedural textures.

export type BackdropCategory = 'vivid' | 'light' | 'dark' | 'mesh' | 'utility';

export type BackdropPresetKind =
  | 'gradient'
  | 'radial'
  | 'mesh'
  | 'solid'
  | 'transparent'
  | 'custom-solid'
  | 'custom-gradient';

export interface CuratedBackdropPreset {
  id: string;
  category: BackdropCategory;
  kind: BackdropPresetKind;
  colors: string[];
  angleDeg?: number;
  seed?: number;
  labelAr: string;
  labelEn: string;
}

export const CURATED_BACKDROP_PRESETS: readonly CuratedBackdropPreset[] = [
  // Utility & Legacy-compatible IDs from shadowMockupEngine.ts
  { id: 'sunset-violet', category: 'vivid', kind: 'gradient', colors: ['#7C3AED', '#EC4899'], angleDeg: 135, labelAr: 'تدرج بنفسجي غروب', labelEn: 'Violet Sunset' },
  { id: 'ocean-indigo', category: 'vivid', kind: 'gradient', colors: ['#0EA5E9', '#4F46E5'], angleDeg: 135, labelAr: 'محيط أزرق نيون', labelEn: 'Ocean Indigo' },
  { id: 'emerald-mint', category: 'vivid', kind: 'gradient', colors: ['#10B981', '#0D9488'], angleDeg: 120, labelAr: 'أخضر زمردي ناعم', labelEn: 'Emerald Mint' },
  { id: 'amber-peach', category: 'vivid', kind: 'gradient', colors: ['#F59E0B', '#EF4444'], angleDeg: 135, labelAr: 'خوخي دافئ', labelEn: 'Warm Peach' },
  { id: 'midnight-slate', category: 'dark', kind: 'gradient', colors: ['#0F172A', '#1E1B4B'], angleDeg: 145, labelAr: 'ليلي داكن احترافي', labelEn: 'Midnight Slate' },
  { id: 'soft-studio', category: 'light', kind: 'gradient', colors: ['#F1F5F9', '#CBD5E1'], angleDeg: 135, labelAr: 'رمادي استوديو فاتح', labelEn: 'Soft Studio' },
  { id: 'pure-white', category: 'light', kind: 'solid', colors: ['#FFFFFF'], labelAr: 'أبيض نقي', labelEn: 'Pure White' },
  { id: 'transparent', category: 'utility', kind: 'transparent', colors: ['transparent'], labelAr: 'خلفية شفافة (PNG)', labelEn: 'Transparent (PNG)' },
  { id: 'custom-gradient', category: 'utility', kind: 'custom-gradient', colors: ['#6366F1', '#EC4899'], angleDeg: 135, labelAr: 'تدرج مخصص', labelEn: 'Custom Gradient' },
  { id: 'custom-solid', category: 'utility', kind: 'custom-solid', colors: ['#1E293B'], labelAr: 'لون صلب مخصص', labelEn: 'Custom Solid' },

  // Vivid Linear & Radial (20)
  { id: 'vivid-flamingo', category: 'vivid', kind: 'gradient', colors: ['#FF6CAB', '#7366FF'], angleDeg: 130, labelAr: 'فلامنغو مشرق', labelEn: 'Flamingo Pop' },
  { id: 'vivid-mango', category: 'vivid', kind: 'gradient', colors: ['#FFE259', '#FFA751'], angleDeg: 120, labelAr: 'مانجو ذهبي', labelEn: 'Golden Mango' },
  { id: 'vivid-coral', category: 'vivid', kind: 'gradient', colors: ['#FF7E5F', '#FEB47B'], angleDeg: 140, labelAr: 'مرجان دافئ', labelEn: 'Warm Coral' },
  { id: 'vivid-aurora', category: 'vivid', kind: 'gradient', colors: ['#00C9FF', '#92FE9D'], angleDeg: 135, labelAr: 'شفق سماوي', labelEn: 'Cyan Aurora' },
  { id: 'vivid-berry', category: 'vivid', kind: 'gradient', colors: ['#D946EF', '#F43F5E'], angleDeg: 125, labelAr: 'توت وردي', labelEn: 'Berry Rose' },
  { id: 'vivid-electric', category: 'vivid', kind: 'gradient', colors: ['#2563EB', '#06B6D4'], angleDeg: 115, labelAr: 'أزرق كهربائي', labelEn: 'Electric Blue' },
  { id: 'vivid-sunset-tri', category: 'vivid', kind: 'gradient', colors: ['#F97316', '#EC4899', '#8B5CF6'], angleDeg: 135, labelAr: 'غروب ثلاثي', labelEn: 'Tri Sunset' },
  { id: 'vivid-lime-teal', category: 'vivid', kind: 'gradient', colors: ['#84CC16', '#14B8A6'], angleDeg: 135, labelAr: 'ليمون وفيروزي', labelEn: 'Lime Teal' },
  { id: 'vivid-crimson', category: 'vivid', kind: 'gradient', colors: ['#F43F5E', '#FB923C'], angleDeg: 145, labelAr: 'قرمزي متوهج', labelEn: 'Glowing Crimson' },
  { id: 'vivid-hyper', category: 'vivid', kind: 'gradient', colors: ['#4F46E5', '#EC4899', '#F59E0B'], angleDeg: 120, labelAr: 'هايبر ألوان', labelEn: 'Hyper Chrome' },
  { id: 'vivid-aqua-deep', category: 'vivid', kind: 'gradient', colors: ['#0284C7', '#0D9488'], angleDeg: 130, labelAr: 'بحر عميق', labelEn: 'Deep Aqua' },
  { id: 'vivid-lavender-sky', category: 'vivid', kind: 'gradient', colors: ['#818CF8', '#C084FC', '#F472B6'], angleDeg: 135, labelAr: 'سماء لافندر', labelEn: 'Lavender Sky' },
  { id: 'vivid-ruby', category: 'vivid', kind: 'gradient', colors: ['#BE123C', '#7E22CE'], angleDeg: 140, labelAr: 'ياقوت ملكي', labelEn: 'Royal Ruby' },
  { id: 'vivid-lagoon', category: 'vivid', kind: 'radial', colors: ['#38BDF8', '#2563EB', '#1E3A8A'], labelAr: 'بحيرة شعاعية', labelEn: 'Lagoon Glow' },
  { id: 'vivid-citrus', category: 'vivid', kind: 'gradient', colors: ['#FACC15', '#22C55E'], angleDeg: 135, labelAr: 'حمضيات منتعشة', labelEn: 'Fresh Citrus' },
  { id: 'vivid-prism', category: 'vivid', kind: 'gradient', colors: ['#06B6D4', '#8B5CF6', '#EC4899'], angleDeg: 110, labelAr: 'منشور لوني', labelEn: 'Color Prism' },
  { id: 'vivid-peach-rose', category: 'vivid', kind: 'gradient', colors: ['#FDA4AF', '#FDBA74'], angleDeg: 135, labelAr: 'خوخ وورد', labelEn: 'Peach Rose' },
  { id: 'vivid-neon-mint', category: 'vivid', kind: 'gradient', colors: ['#34D399', '#3B82F6'], angleDeg: 140, labelAr: 'نعناع نيون', labelEn: 'Neon Mint' },
  { id: 'vivid-firefly', category: 'vivid', kind: 'radial', colors: ['#FDE047', '#F97316', '#9333EA'], labelAr: 'توهج ناري', labelEn: 'Solar Flare' },
  { id: 'vivid-orchid', category: 'vivid', kind: 'gradient', colors: ['#A855F7', '#6366F1'], angleDeg: 135, labelAr: 'أوركيد حيوي', labelEn: 'Vivid Orchid' },

  // Light / Clean / Pastel (16)
  { id: 'light-cloud', category: 'light', kind: 'gradient', colors: ['#F8FAFC', '#E2E8F0'], angleDeg: 135, labelAr: 'سحابة هادئة', labelEn: 'Calm Cloud' },
  { id: 'light-blush', category: 'light', kind: 'gradient', colors: ['#FFF1F2', '#FFE4E6', '#FCE7F3'], angleDeg: 135, labelAr: 'وردي باستيل', labelEn: 'Soft Blush' },
  { id: 'light-sky', category: 'light', kind: 'gradient', colors: ['#F0F9FF', '#E0F2FE', '#DBEAFE'], angleDeg: 135, labelAr: 'سماء صباحية', labelEn: 'Morning Sky' },
  { id: 'light-mint', category: 'light', kind: 'gradient', colors: ['#ECFDF5', '#D1FAE5', '#CCFBF1'], angleDeg: 130, labelAr: 'نعناع بارد', labelEn: 'Cool Mint' },
  { id: 'light-sand', category: 'light', kind: 'gradient', colors: ['#FFFBEB', '#FEF3C7', '#FDE68A'], angleDeg: 135, labelAr: 'رمال ناعمة', labelEn: 'Warm Sand' },
  { id: 'light-lilac', category: 'light', kind: 'gradient', colors: ['#F5F3FF', '#EDE9FE', '#FAE8FF'], angleDeg: 135, labelAr: 'ليلكي ناعم', labelEn: 'Soft Lilac' },
  { id: 'light-linen', category: 'light', kind: 'gradient', colors: ['#FAF8F5', '#EDE9E0'], angleDeg: 145, labelAr: 'كتان دافئ', labelEn: 'Warm Linen' },
  { id: 'light-pearl', category: 'light', kind: 'radial', colors: ['#FFFFFF', '#E2E8F0'], labelAr: 'لؤلؤي ناصع', labelEn: 'Pearl Halo' },
  { id: 'light-peach', category: 'light', kind: 'gradient', colors: ['#FFF7ED', '#FFEDD5', '#FFE4E6'], angleDeg: 125, labelAr: 'خوخي باستيل', labelEn: 'Pastel Peach' },
  { id: 'light-ice', category: 'light', kind: 'gradient', colors: ['#F0FDFA', '#E0E7FF'], angleDeg: 135, labelAr: 'جليد أزرق', labelEn: 'Ice Mist' },
  { id: 'light-paper', category: 'light', kind: 'solid', colors: ['#F8F7F4'], labelAr: 'ورق عاجي', labelEn: 'Ivory Paper' },
  { id: 'light-stone', category: 'light', kind: 'solid', colors: ['#E5E7EB'], labelAr: 'رمادي حجري', labelEn: 'Stone Gray' },
  { id: 'light-cream', category: 'light', kind: 'solid', colors: ['#FDF6EC'], labelAr: 'كريمي دافئ', labelEn: 'Soft Cream' },
  { id: 'light-sage', category: 'light', kind: 'gradient', colors: ['#F2F7F4', '#DCE7E0'], angleDeg: 140, labelAr: 'مريمية هادئة', labelEn: 'Muted Sage' },
  { id: 'light-macaroon', category: 'light', kind: 'gradient', colors: ['#FDE68A', '#FBCFE8', '#BFDBFE'], angleDeg: 135, labelAr: 'ماكرون مبهج', labelEn: 'Macaroon Pastel' },
  { id: 'light-silver', category: 'light', kind: 'gradient', colors: ['#FFFFFF', '#F3F4F6', '#D1D5DB'], angleDeg: 160, labelAr: 'فضي معدني', labelEn: 'Brushed Silver' },

  // Dark / Moody (16)
  { id: 'dark-obsidian', category: 'dark', kind: 'gradient', colors: ['#09090B', '#18181B'], angleDeg: 145, labelAr: 'أوبسيديان داكن', labelEn: 'Obsidian' },
  { id: 'dark-charcoal', category: 'dark', kind: 'solid', colors: ['#111827'], labelAr: 'فحمي عميق', labelEn: 'Deep Charcoal' },
  { id: 'dark-cosmos', category: 'dark', kind: 'radial', colors: ['#312E81', '#0F172A', '#020617'], labelAr: 'فضاء كوني', labelEn: 'Deep Cosmos' },
  { id: 'dark-aurora', category: 'dark', kind: 'gradient', colors: ['#042F2E', '#0F172A', '#1E1B4B'], angleDeg: 135, labelAr: 'شفق ليلي', labelEn: 'Night Aurora' },
  { id: 'dark-carbon', category: 'dark', kind: 'gradient', colors: ['#1F2937', '#030712'], angleDeg: 135, labelAr: 'كربون ناعم', labelEn: 'Carbon Matte' },
  { id: 'dark-wine', category: 'dark', kind: 'gradient', colors: ['#4C0519', '#0F172A'], angleDeg: 140, labelAr: 'عنابي ليلي', labelEn: 'Midnight Wine' },
  { id: 'dark-forest', category: 'dark', kind: 'gradient', colors: ['#052E16', '#0F172A'], angleDeg: 135, labelAr: 'غابة داكنة', labelEn: 'Dark Forest' },
  { id: 'dark-cobalt', category: 'dark', kind: 'gradient', colors: ['#172554', '#020617'], angleDeg: 135, labelAr: 'كوبالت عميق', labelEn: 'Deep Cobalt' },
  { id: 'dark-plum', category: 'dark', kind: 'gradient', colors: ['#3B0764', '#09090B'], angleDeg: 130, labelAr: 'برقوقي داكن', labelEn: 'Dark Plum' },
  { id: 'dark-bronze', category: 'dark', kind: 'gradient', colors: ['#451A03', '#0C0A09'], angleDeg: 135, labelAr: 'برونز فحمي', labelEn: 'Smoked Bronze' },
  { id: 'dark-graphite', category: 'dark', kind: 'gradient', colors: ['#374151', '#111827'], angleDeg: 160, labelAr: 'جرافيت أنيق', labelEn: 'Graphite' },
  { id: 'dark-oceanic', category: 'dark', kind: 'radial', colors: ['#0E7490', '#0F172A', '#020617'], labelAr: 'محيط ليلي', labelEn: 'Abyss Ocean' },
  { id: 'dark-emerald-glow', category: 'dark', kind: 'radial', colors: ['#065F46', '#09090B'], labelAr: 'هالة زمردية', labelEn: 'Emerald Halo' },
  { id: 'dark-violet-mist', category: 'dark', kind: 'radial', colors: ['#5B21B6', '#09090B'], labelAr: 'ضباب بنفسجي', labelEn: 'Violet Mist' },
  { id: 'dark-rose-noir', category: 'dark', kind: 'gradient', colors: ['#881337', '#18181B'], angleDeg: 140, labelAr: 'ورد داكن', labelEn: 'Rose Noir' },
  { id: 'dark-pitch', category: 'dark', kind: 'solid', colors: ['#020617'], labelAr: 'أسود ليلي', labelEn: 'Pitch Black' },

  // Mesh Gradients (10)
  { id: 'mesh-aurora', category: 'mesh', kind: 'mesh', colors: ['#4F46E5', '#EC4899', '#06B6D4', '#F59E0B'], seed: 11, labelAr: 'شبكة شفق', labelEn: 'Mesh Aurora' },
  { id: 'mesh-cotton', category: 'mesh', kind: 'mesh', colors: ['#FBCFE8', '#BFDBFE', '#DDD6FE', '#FEF3C7'], seed: 23, labelAr: 'شبكة قطنية', labelEn: 'Cotton Mesh' },
  { id: 'mesh-tropical', category: 'mesh', kind: 'mesh', colors: ['#10B981', '#0EA5E9', '#FACC15', '#14B8A6'], seed: 37, labelAr: 'شبكة استوائية', labelEn: 'Tropical Mesh' },
  { id: 'mesh-velvet', category: 'mesh', kind: 'mesh', colors: ['#312E81', '#7E22CE', '#BE185D', '#0F172A'], seed: 41, labelAr: 'شبكة مخملية', labelEn: 'Velvet Mesh' },
  { id: 'mesh-sunset', category: 'mesh', kind: 'mesh', colors: ['#F97316', '#EF4444', '#A855F7', '#FDE047'], seed: 53, labelAr: 'شبكة الغروب', labelEn: 'Sunset Mesh' },
  { id: 'mesh-glacial', category: 'mesh', kind: 'mesh', colors: ['#E0F2FE', '#93C5FD', '#C4B5FD', '#F8FAFC'], seed: 67, labelAr: 'شبكة جليدية', labelEn: 'Glacial Mesh' },
  { id: 'mesh-cyber', category: 'mesh', kind: 'mesh', colors: ['#020617', '#0EA5E9', '#EC4899', '#6366F1'], seed: 79, labelAr: 'شبكة سايبر', labelEn: 'Cyber Mesh' },
  { id: 'mesh-peach', category: 'mesh', kind: 'mesh', colors: ['#FED7AA', '#FDA4AF', '#FDE68A', '#FBCFE8'], seed: 89, labelAr: 'شبكة خوخية', labelEn: 'Peach Mesh' },
  { id: 'mesh-emerald', category: 'mesh', kind: 'mesh', colors: ['#064E3B', '#0D9488', '#34D399', '#0F172A'], seed: 97, labelAr: 'شبكة زمردية', labelEn: 'Emerald Mesh' },
  { id: 'mesh-nebula', category: 'mesh', kind: 'mesh', colors: ['#1E1B4B', '#4338CA', '#C026D3', '#2DD4BF'], seed: 109, labelAr: 'شبكة سديم', labelEn: 'Nebula Mesh' },
] as const;

export function getCuratedBackdropById(id: string): CuratedBackdropPreset {
  return (
    CURATED_BACKDROP_PRESETS.find((p) => p.id === id) ?? CURATED_BACKDROP_PRESETS[0]
  );
}

// ==========================================
// Deterministic PRNG (Mulberry32)
// ==========================================
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ==========================================
// Color Conversions & OKLab Math
// ==========================================
export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface OklabColor {
  L: number;
  a: number;
  b: number;
}

export function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

export function rgbToHex(rgb: RgbColor): string {
  const toHex = (n: number) => clampByte(n).toString(16).padStart(2, '0');
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`.toUpperCase();
}

export function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16) || 0,
      g: parseInt(clean[1] + clean[1], 16) || 0,
      b: parseInt(clean[2] + clean[2], 16) || 0,
    };
  }
  return {
    r: parseInt(clean.slice(0, 2), 16) || 0,
    g: parseInt(clean.slice(2, 4), 16) || 0,
    b: parseInt(clean.slice(4, 6), 16) || 0,
  };
}

function srgbChannelToLinear(c: number): number {
  const s = Math.max(0, Math.min(1, c / 255));
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function linearChannelToSrgb(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  const s =
    clamped <= 0.0031308
      ? 12.92 * clamped
      : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return clampByte(s * 255);
}

export function srgbToOklab(rgb: RgbColor): OklabColor {
  const r = srgbChannelToLinear(rgb.r);
  const g = srgbChannelToLinear(rgb.g);
  const b = srgbChannelToLinear(rgb.b);

  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  return {
    L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

export function oklabToSrgb(lab: OklabColor): RgbColor {
  const l_ = lab.L + 0.3963377774 * lab.a + 0.2158037573 * lab.b;
  const m_ = lab.L - 0.1055613458 * lab.a - 0.0638541728 * lab.b;
  const s_ = lab.L - 0.0894841775 * lab.a - 1.291485548 * lab.b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const b = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

  return {
    r: linearChannelToSrgb(r),
    g: linearChannelToSrgb(g),
    b: linearChannelToSrgb(b),
  };
}

export function oklabDeltaE(c1: OklabColor, c2: OklabColor): number {
  const dL = c1.L - c2.L;
  const da = c1.a - c2.a;
  const db = c1.b - c2.b;
  return Math.sqrt(dL * dL + da * da + db * db);
}

export function oklabChroma(c: OklabColor): number {
  return Math.sqrt(c.a * c.a + c.b * c.b);
}

// ==========================================
// Magic Auto-Backdrop (OKLab k-means++)
// ==========================================
export interface AutoBackdropResult {
  colors: string[]; // 4-5 ranked hex colors ready for mesh gradient
  seed: number;
}

export function extractMagicAutoBackdropFromPixels(
  rgba: Uint8ClampedArray,
  k = 6,
  seed = 42,
  lockedColors: ReadonlyArray<string | null> = []
): AutoBackdropResult {
  const rng = createSeededRandom(seed);
  const samples: OklabColor[] = [];
  const totalPixels = Math.floor(rgba.length / 4);
  const step = Math.max(1, Math.floor(totalPixels / 2500));

  for (let p = 0; p < totalPixels; p += step) {
    const idx = p * 4;
    const a = rgba[idx + 3];
    if (a < 180) continue;
    samples.push(srgbToOklab({ r: rgba[idx], g: rgba[idx + 1], b: rgba[idx + 2] }));
  }

  const fallback = ['#4F46E5', '#EC4899', '#0EA5E9', '#8B5CF6'];
  if (samples.length < 4) {
    return {
      colors: fallback.map((c, i) => lockedColors[i] ?? c),
      seed,
    };
  }

  const clusterCount = Math.max(3, Math.min(8, k, samples.length));
  const centroids: OklabColor[] = [];

  // 1) k-means++ initialization
  const firstIdx = Math.floor(rng() * samples.length);
  centroids.push({ ...samples[firstIdx] });

  while (centroids.length < clusterCount) {
    const dists = new Float64Array(samples.length);
    let sum = 0;
    for (let i = 0; i < samples.length; i++) {
      let minDistSq = Infinity;
      for (let c = 0; c < centroids.length; c++) {
        const d = oklabDeltaE(samples[i], centroids[c]);
        const dSq = d * d;
        if (dSq < minDistSq) minDistSq = dSq;
      }
      dists[i] = minDistSq;
      sum += minDistSq;
    }

    if (sum <= 1e-9) {
      centroids.push({ ...samples[Math.floor(rng() * samples.length)] });
      continue;
    }

    let target = rng() * sum;
    let picked = samples.length - 1;
    for (let i = 0; i < samples.length; i++) {
      target -= dists[i];
      if (target <= 0) {
        picked = i;
        break;
      }
    }
    centroids.push({ ...samples[picked] });
  }

  // 2) Run 10 Lloyd iterations
  const assignments = new Int32Array(samples.length);
  const counts = new Float64Array(clusterCount);
  const sumL = new Float64Array(clusterCount);
  const sumA = new Float64Array(clusterCount);
  const sumB = new Float64Array(clusterCount);

  for (let iter = 0; iter < 10; iter++) {
    counts.fill(0);
    sumL.fill(0);
    sumA.fill(0);
    sumB.fill(0);

    for (let i = 0; i < samples.length; i++) {
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < clusterCount; c++) {
        const d = oklabDeltaE(samples[i], centroids[c]);
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      assignments[i] = bestC;
      counts[bestC] += 1;
      sumL[bestC] += samples[i].L;
      sumA[bestC] += samples[i].a;
      sumB[bestC] += samples[i].b;
    }

    for (let c = 0; c < clusterCount; c++) {
      if (counts[c] > 0) {
        centroids[c] = {
          L: sumL[c] / counts[c],
          a: sumA[c] / counts[c],
          b: sumB[c] / counts[c],
        };
      }
    }
  }

  // 3) Rank clusters by population * chroma, drop near-duplicates by delta-E, clamp lightness
  const ranked = centroids
    .map((lab, idx) => {
      const pop = counts[idx] / samples.length;
      const chroma = oklabChroma(lab);
      // Slight floor on chroma so tasteful muted palettes still rank cleanly
      const score = pop * (chroma + 0.03);
      return { lab, pop, chroma, score };
    })
    .filter((item) => item.pop > 0)
    .sort((a, b) => b.score - a.score);

  const selected: OklabColor[] = [];
  for (const item of ranked) {
    const adjusted: OklabColor = {
      L: Math.max(0.22, Math.min(0.86, item.lab.L)),
      a: item.lab.a * 1.12, // gentle vibrancy boost for backdrop polish
      b: item.lab.b * 1.12,
    };
    const isDuplicate = selected.some((existing) => oklabDeltaE(existing, adjusted) < 0.09);
    if (!isDuplicate) {
      selected.push(adjusted);
    }
    if (selected.length >= 4) break;
  }

  // Pad to 4 colors with harmonious lightness/hue shifts if screenshot is monochrome
  while (selected.length < 4) {
    const base = selected[0] ?? srgbToOklab(hexToRgb('#4F46E5'));
    const shift = selected.length;
    const angle = shift * 0.9;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    selected.push({
      L: Math.max(0.2, Math.min(0.88, base.L + (shift % 2 === 0 ? 0.14 : -0.14))),
      a: base.a * cos - base.b * sin + 0.04,
      b: base.a * sin + base.b * cos + 0.03,
    });
  }

  const finalColors = selected.slice(0, 4).map((lab, i) => {
    const locked = lockedColors[i];
    if (locked && /^#[0-9a-fA-F]{6}$/.test(locked)) {
      return locked.toUpperCase();
    }
    return rgbToHex(oklabToSrgb(lab));
  });

  return { colors: finalColors, seed };
}

export function extractMagicAutoBackdropFromImage(
  source: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width: number; height: number },
  seed = 42,
  lockedColors: ReadonlyArray<string | null> = []
): AutoBackdropResult {
  const srcW = source.naturalWidth || source.width || 96;
  const srcH = source.naturalHeight || source.height || 96;
  const maxDim = 96;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(8, Math.round(srcW * scale));
  const h = Math.max(8, Math.round(srcH * scale));

  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const ctx = tmp.getContext('2d');
  if (!ctx) {
    return { colors: ['#4F46E5', '#EC4899', '#0EA5E9', '#8B5CF6'], seed };
  }
  ctx.drawImage(source, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  return extractMagicAutoBackdropFromPixels(data, 6, seed, lockedColors);
}

// ==========================================
// Procedural Canvas Backdrop Renderers
// ==========================================
export function getLinearGradPoints(
  width: number,
  height: number,
  angleDeg: number
): { x0: number; y0: number; x1: number; y1: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const cx = width / 2;
  const cy = height / 2;
  const len = Math.abs(width * dx) / 2 + Math.abs(height * dy) / 2;
  return {
    x0: cx - dx * len,
    y0: cy - dy * len,
    x1: cx + dx * len,
    y1: cy + dy * len,
  };
}

export function drawMeshGradient(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  colors: readonly string[],
  seed: number
): void {
  const safeColors = colors.length >= 2 ? colors : ['#4F46E5', '#EC4899', '#0EA5E9', '#8B5CF6'];
  const rng = createSeededRandom(seed || 17);

  // Render on a compact offscreen canvas then upscale cleanly for smooth organic mesh interpolation
  const lowW = 96;
  const lowH = Math.max(48, Math.min(144, Math.round((height / Math.max(1, width)) * lowW)));
  const off = document.createElement('canvas');
  off.width = lowW;
  off.height = lowH;
  const octx = off.getContext('2d');
  if (!octx) {
    ctx.fillStyle = safeColors[0];
    ctx.fillRect(0, 0, width, height);
    return;
  }

  // Base fill
  octx.fillStyle = safeColors[0];
  octx.fillRect(0, 0, lowW, lowH);

  // Layered radial blobs
  const blobCount = Math.max(6, safeColors.length * 2);
  for (let i = 0; i < blobCount; i++) {
    const color = safeColors[i % safeColors.length];
    const cx = (0.1 + rng() * 0.8) * lowW;
    const cy = (0.1 + rng() * 0.8) * lowH;
    const radius = (0.48 + rng() * 0.45) * Math.max(lowW, lowH);
    const rg = octx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    const rgb = hexToRgb(color);
    rg.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.92)`);
    rg.addColorStop(0.55, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.45)`);
    rg.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
    octx.fillStyle = rg;
    octx.fillRect(0, 0, lowW, lowH);
  }

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(off, 0, 0, width, height);
  ctx.restore();
}

export type ProceduralTextureMode = 'none' | 'paper' | 'marble' | 'dots' | 'grid';

export function drawProceduralTexture(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  mode: ProceduralTextureMode,
  intensity = 0.35
): void {
  if (mode === 'none' || intensity <= 0.001) return;
  const clamped = Math.max(0, Math.min(1, intensity));

  ctx.save();
  if (mode === 'dots') {
    const step = Math.max(22, Math.round(Math.min(width, height) / 28));
    const r = Math.max(1.2, step * 0.07);
    ctx.fillStyle = `rgba(255,255,255,${clamped * 0.28})`;
    for (let y = step / 2; y < height; y += step) {
      for (let x = step / 2; x < width; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (mode === 'grid') {
    const step = Math.max(32, Math.round(Math.min(width, height) / 18));
    ctx.strokeStyle = `rgba(255,255,255,${clamped * 0.16})`;
    ctx.lineWidth = Math.max(1, Math.round(Math.min(width, height) / 900));
    ctx.beginPath();
    for (let x = step; x < width; x += step) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    for (let y = step; y < height; y += step) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();
  } else if (mode === 'paper') {
    const tile = document.createElement('canvas');
    tile.width = 160;
    tile.height = 160;
    const tctx = tile.getContext('2d');
    if (tctx) {
      const img = tctx.createImageData(160, 160);
      const rng = createSeededRandom(2026);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.floor(215 + (rng() - 0.5) * 80);
        img.data[i] = v;
        img.data[i + 1] = v - 2;
        img.data[i + 2] = v - 6;
        img.data[i + 3] = Math.round(clamped * 42);
      }
      tctx.putImageData(img, 0, 0);
      // subtle paper fibers
      tctx.strokeStyle = `rgba(120, 110, 95, ${clamped * 0.08})`;
      tctx.lineWidth = 0.7;
      for (let k = 0; k < 28; k++) {
        const x = rng() * 160;
        const y = rng() * 160;
        const len = 8 + rng() * 18;
        const ang = rng() * Math.PI * 2;
        tctx.beginPath();
        tctx.moveTo(x, y);
        tctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        tctx.stroke();
      }
      const pat = ctx.createPattern(tile, 'repeat');
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, width, height);
      }
    }
  } else if (mode === 'marble') {
    // Organic diagonal translucent veins using layered sine-warped bezier strokes
    const rng = createSeededRandom(7331);
    const veinCount = 12;
    for (let v = 0; v < veinCount; v++) {
      ctx.beginPath();
      const startY = rng() * height;
      const waveAmp = height * (0.04 + rng() * 0.08);
      const freq = 1.8 + rng() * 2.4;
      const phase = rng() * Math.PI * 2;
      ctx.moveTo(-20, startY);
      const segments = 28;
      for (let s = 1; s <= segments; s++) {
        const t = s / segments;
        const x = t * (width + 40) - 20;
        const y =
          startY +
          Math.sin(t * Math.PI * freq + phase) * waveAmp +
          Math.cos(t * Math.PI * (freq * 2.3) + phase * 1.7) * (waveAmp * 0.25) +
          (t - 0.5) * height * 0.28;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle =
        v % 2 === 0
          ? `rgba(255,255,255,${clamped * (0.14 + rng() * 0.14)})`
          : `rgba(15,23,42,${clamped * (0.08 + rng() * 0.08)})`;
      ctx.lineWidth = Math.max(1.2, (width / 640) * (1 + rng() * 4.5));
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawGrainOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  amount: number
): void {
  if (amount <= 0.005) return;
  const tile = document.createElement('canvas');
  tile.width = 128;
  tile.height = 128;
  const tctx = tile.getContext('2d');
  if (!tctx) return;

  const img = tctx.createImageData(128, 128);
  const rng = createSeededRandom(9901);
  const alpha = Math.min(95, Math.round(amount * 85));
  for (let i = 0; i < img.data.length; i += 4) {
    const shade = rng() > 0.5 ? 255 : 0;
    img.data[i] = shade;
    img.data[i + 1] = shade;
    img.data[i + 2] = shade;
    img.data[i + 3] = Math.round(rng() * alpha);
  }
  tctx.putImageData(img, 0, 0);

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(0.65, amount));
  const pat = ctx.createPattern(tile, 'repeat');
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}

export function drawBlurredSourceBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  source: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width: number; height: number },
  blurAmount = 28
): void {
  const srcW = source.naturalWidth || source.width || 1280;
  const srcH = source.naturalHeight || source.height || 720;
  const coverScale = Math.max(width / srcW, height / srcH) * 1.18;
  const drawW = srcW * coverScale;
  const drawH = srcH * coverScale;
  const dx = (width - drawW) / 2;
  const dy = (height - drawH) / 2;

  ctx.save();
  ctx.filter = `blur(${Math.max(4, Math.min(64, blurAmount))}px) saturate(1.25)`;
  ctx.drawImage(source, dx, dy, drawW, drawH);
  ctx.restore();

  // Gentle dim veil so card stands out clearly
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

export function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  img: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width: number; height: number }
): void {
  const srcW = img.naturalWidth || img.width || 1280;
  const srcH = img.naturalHeight || img.height || 720;
  const coverScale = Math.max(width / srcW, height / srcH);
  const drawW = srcW * coverScale;
  const drawH = srcH * coverScale;
  ctx.drawImage(img, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
}
