import type { CanvasBackgroundConfig } from '../designStudio.ts';

export type StudioLayerType = 'image' | 'text' | 'shape' | 'sticker' | 'group';

export type StudioBlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion';

export const BLEND_MODES: ReadonlyArray<{ id: StudioBlendMode; labelEn: string; labelAr: string }> = [
  { id: 'source-over', labelEn: 'Normal', labelAr: 'عادي' },
  { id: 'multiply', labelEn: 'Multiply', labelAr: 'ضرب (Multiply)' },
  { id: 'screen', labelEn: 'Screen', labelAr: 'شاشة (Screen)' },
  { id: 'overlay', labelEn: 'Overlay', labelAr: 'تراكب (Overlay)' },
  { id: 'darken', labelEn: 'Darken', labelAr: 'تغميق' },
  { id: 'lighten', labelEn: 'Lighten', labelAr: 'تفتيح' },
  { id: 'color-dodge', labelEn: 'Color Dodge', labelAr: 'توهج لوني' },
  { id: 'color-burn', labelEn: 'Color Burn', labelAr: 'حرق لوني' },
  { id: 'hard-light', labelEn: 'Hard Light', labelAr: 'ضوء قوي' },
  { id: 'soft-light', labelEn: 'Soft Light', labelAr: 'ضوء ناعم' },
  { id: 'difference', labelEn: 'Difference', labelAr: 'فرق' },
  { id: 'exclusion', labelEn: 'Exclusion', labelAr: 'استبعاد' },
];

export type LayerMaskShape = 'none' | 'rect' | 'rounded' | 'ellipse' | 'circle' | 'diamond';

export interface LayerMaskConfig {
  shape: LayerMaskShape;
  cornerRadius: number;
  insetPct: number;
  invert: boolean;
}

export const DEFAULT_LAYER_MASK: LayerMaskConfig = {
  shape: 'none',
  cornerRadius: 24,
  insetPct: 0,
  invert: false,
};

export interface StudioLayerBase {
  id: string;
  type: StudioLayerType;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number;
  blendMode: StudioBlendMode;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  zIndex: number;
  parentId: string | null;
  mask: LayerMaskConfig;
}

export interface StudioImageLayer extends StudioLayerBase {
  type: 'image';
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  isBrandLogo?: boolean;
}

export type TextDirectionMode = 'auto' | 'rtl' | 'ltr';

export interface StudioTextLayer extends StudioLayerBase {
  type: 'text';
  text: string;
  fontSize: number;
  fontFamily: string;
  fontWeight: number;
  color: string;
  bgColor: string | null;
  strokeColor: string | null;
  strokeWidth: number;
  shadow: boolean;
  direction: TextDirectionMode;
  textAlign: 'left' | 'center' | 'right' | 'start';
  lineHeight: number;
  letterSpacing: number;
  typographyPresetId?: string;
}

export type StudioShapeKind =
  | 'rect'
  | 'rounded-rect'
  | 'circle'
  | 'triangle'
  | 'star'
  | 'hexagon'
  | 'arrow'
  | 'badge'
  | 'line';

export interface StudioShapeLayer extends StudioLayerBase {
  type: 'shape';
  shapeKind: StudioShapeKind;
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  cornerRadius: number;
}

export interface StudioStickerLayer extends StudioLayerBase {
  type: 'sticker';
  emoji: string;
  label?: string;
  badgeColor?: string;
  textColor?: string;
}

export interface StudioGroupLayer extends StudioLayerBase {
  type: 'group';
  expanded: boolean;
}

export type StudioLayer =
  | StudioImageLayer
  | StudioTextLayer
  | StudioShapeLayer
  | StudioStickerLayer
  | StudioGroupLayer;

export interface StudioDocument {
  schemaVersion: 2;
  id: string;
  title: string;
  width: number;
  height: number;
  background: CanvasBackgroundConfig;
  layers: StudioLayer[];
  updatedAt: number;
}

export interface StudioSnapGuide {
  axis: 'x' | 'y';
  position: number;
  kind: 'center' | 'edge';
}

export type AlignMode = 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom';

export interface MagicResizePreset {
  id: string;
  labelEn: string;
  labelAr: string;
  width: number;
  height: number;
  safeMarginPct: number;
  category: 'social' | 'video' | 'print';
}

export const MAGIC_RESIZE_PRESETS: ReadonlyArray<MagicResizePreset> = [
  { id: 'ig-post', labelEn: 'Instagram Post (1:1)', labelAr: 'منشور إنستقرام (1:1)', width: 1080, height: 1080, safeMarginPct: 6, category: 'social' },
  { id: 'ig-story', labelEn: 'Instagram Story (9:16)', labelAr: 'ستوري إنستقرام (9:16)', width: 1080, height: 1920, safeMarginPct: 12, category: 'social' },
  { id: 'ig-reel-cover', labelEn: 'Instagram Reel Cover', labelAr: 'غلاف ريلز إنستقرام', width: 1080, height: 1920, safeMarginPct: 14, category: 'social' },
  { id: 'yt-thumb', labelEn: 'YouTube Thumbnail (16:9)', labelAr: 'مصغرة يوتيوب (16:9)', width: 1280, height: 720, safeMarginPct: 6, category: 'video' },
  { id: 'linkedin-post', labelEn: 'LinkedIn Post', labelAr: 'منشور لينكدإن', width: 1200, height: 627, safeMarginPct: 6, category: 'social' },
  { id: 'x-header', labelEn: 'X Header Banner', labelAr: 'غلاف منصة X', width: 1500, height: 500, safeMarginPct: 8, category: 'social' },
  { id: 'fb-cover', labelEn: 'Facebook Cover', labelAr: 'غلاف فيسبوك', width: 1640, height: 924, safeMarginPct: 8, category: 'social' },
  { id: 'pinterest-pin', labelEn: 'Pinterest Pin (2:3)', labelAr: 'بنترست (2:3)', width: 1000, height: 1500, safeMarginPct: 7, category: 'social' },
  { id: 'wa-status', labelEn: 'WhatsApp Status (9:16)', labelAr: 'حالة واتساب (9:16)', width: 1080, height: 1920, safeMarginPct: 11, category: 'social' },
  { id: 'print-a4', labelEn: 'A4 Print (300 DPI)', labelAr: 'طباعة A4', width: 2480, height: 3508, safeMarginPct: 6, category: 'print' },
  { id: 'print-a5', labelEn: 'A5 Print (300 DPI)', labelAr: 'طباعة A5', width: 1748, height: 2480, safeMarginPct: 6, category: 'print' },
];

export interface ArabicTypographyPreset {
  id: string;
  labelEn: string;
  labelAr: string;
  fontFamily: string;
  fontWeight: number;
  lineHeight: number;
  letterSpacing: number;
  sampleAr: string;
}

export const ARABIC_TYPOGRAPHY_PRESETS: ReadonlyArray<ArabicTypographyPreset> = [
  {
    id: 'ibm-plex-modern',
    labelEn: 'IBM Plex Arabic (Local)',
    labelAr: 'آي بي إم عربي (محلي)',
    fontFamily: '"IBM Plex Sans Arabic", sans-serif',
    fontWeight: 700,
    lineHeight: 1.3,
    letterSpacing: 0,
    sampleAr: 'تصميم عربي عصري واضح',
  },
  {
    id: 'naskh-classic',
    labelEn: 'Naskh Classic',
    labelAr: 'نسخ كلاسيكي (Naskh)',
    fontFamily: '"Amiri", "IBM Plex Sans Arabic", Georgia, serif',
    fontWeight: 700,
    lineHeight: 1.48,
    letterSpacing: 0,
    sampleAr: 'جمال الخط العربي الأصيل',
  },
  {
    id: 'kufi-geometric',
    labelEn: 'Kufi Geometric',
    labelAr: 'كوفي هندسي (Kufi)',
    fontFamily: '"Cairo", "Changa", "IBM Plex Sans Arabic", sans-serif',
    fontWeight: 800,
    lineHeight: 1.22,
    letterSpacing: 0.5,
    sampleAr: 'عناوين كوفية قوية ومتوازنة',
  },
  {
    id: 'thuluth-display',
    labelEn: 'Thuluth Display Style',
    labelAr: 'طابع الثلث الفاخر (Thuluth)',
    fontFamily: '"Amiri", "Scheherazade New", "IBM Plex Sans Arabic", serif',
    fontWeight: 400,
    lineHeight: 1.62,
    letterSpacing: 0,
    sampleAr: 'بسم الله إبداع متجدد',
  },
  {
    id: 'promo-bold',
    labelEn: 'Display Poster Bold',
    labelAr: 'إعلاني عريض للملصقات',
    fontFamily: '"Changa", "Almarai", "IBM Plex Sans Arabic", sans-serif',
    fontWeight: 800,
    lineHeight: 1.18,
    letterSpacing: 0,
    sampleAr: 'عرض حصري لفترة محدودة',
  },
];

export interface LocalStickerAsset {
  id: string;
  emoji: string;
  labelEn: string;
  labelAr: string;
  badgeColor?: string;
  textColor?: string;
  label?: string;
}

export const LOCAL_STICKER_ASSETS: ReadonlyArray<LocalStickerAsset> = [
  { id: 'fire', emoji: '🔥', labelEn: 'Hot / Trending', labelAr: 'رائج' },
  { id: 'sparkle', emoji: '✨', labelEn: 'Sparkles', labelAr: 'بريق' },
  { id: 'star', emoji: '⭐', labelEn: 'Star', labelAr: 'نجمة' },
  { id: 'crown', emoji: '👑', labelEn: 'VIP Crown', labelAr: 'تاج VIP' },
  { id: 'heart', emoji: '💜', labelEn: 'Heart', labelAr: 'قلب' },
  { id: 'rocket', emoji: '🚀', labelEn: 'Launch', labelAr: 'إطلاق' },
  { id: 'gift', emoji: '🎁', labelEn: 'Gift', labelAr: 'هدية' },
  { id: 'check', emoji: '✅', labelEn: 'Verified', labelAr: 'موثّق' },
  { id: 'megaphone', emoji: '📣', labelEn: 'Announcement', labelAr: 'إعلان' },
  { id: 'trophy', emoji: '🏆', labelEn: 'Award', labelAr: 'جائزة' },
  { id: 'badge-new', emoji: '', labelEn: 'NEW Badge', labelAr: 'شارة جديد', badgeColor: '#C209C1', textColor: '#FFFFFF', label: 'NEW' },
  { id: 'badge-sale', emoji: '', labelEn: 'SALE -30%', labelAr: 'خصم -30%', badgeColor: '#E11D48', textColor: '#FFFFFF', label: '-30%' },
];

export interface BrandFontEntry {
  id: string;
  family: string;
  dataBase64: string;
  mimeType: string;
}

export interface BrandKit {
  id: string;
  name: string;
  logoDataUrl: string | null;
  palette: string[];
  primaryFont: string;
  secondaryFont: string;
  fonts: BrandFontEntry[];
  updatedAt: number;
}

export const DEFAULT_BRAND_KIT: BrandKit = {
  id: 'default-brand',
  name: 'Default Brand',
  logoDataUrl: null,
  palette: ['#49045F', '#C209C1', '#FFFFFF', '#0A0A0C', '#F59E0B'],
  primaryFont: '"IBM Plex Sans Arabic", sans-serif',
  secondaryFont: '"Cairo", "IBM Plex Sans Arabic", sans-serif',
  fonts: [],
  updatedAt: 0,
};

export type ExportFormat = 'png' | 'jpg' | 'webp' | 'svg' | 'pdf' | 'json';

export type StudioWorkerInMessage = {
  type: 'raster-export';
  requestId: number;
  width: number;
  height: number;
  scale: number;
  format: 'png' | 'jpg' | 'webp';
  quality: number;
  transparent: boolean;
  bitmap: ImageBitmap;
};

export type StudioWorkerOutMessage =
  | {
      type: 'raster-result';
      requestId: number;
      buffer: ArrayBuffer;
      mimeType: string;
    }
  | {
      type: 'error';
      requestId: number;
      message: string;
    };
