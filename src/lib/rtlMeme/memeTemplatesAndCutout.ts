import {
  DEFAULT_BG_REMOVER_SETTINGS,
  applyMatteAndDecontaminate,
  segmentForegroundMask,
} from '../aiBgRemoverEngine.ts';
import { buildDilatedOutlineMask } from '../whatsappStickerEngine.ts';
import type {
  MemeDocumentState,
  MemeLayoutMode,
  MemePanelSlot,
  MemeTextLayer,
} from './memeTypes.ts';

export interface MemeTemplatePreset {
  id: MemeLayoutMode;
  badgeEn: string;
  badgeAr: string;
  buildState: (lang: string, currentPanels?: MemePanelSlot[]) => MemeDocumentState;
}

export interface StylePalettePreset {
  id: string;
  nameAr: string;
  nameEn: string;
  fillColor: string;
  fillGradientEnabled: boolean;
  fillGradientEnd: string;
  strokeColor: string;
  strokeWidth: number;
  captionBg: string;
  captionText: string;
  panelDividerColor: string;
}

export const MEME_STYLE_PALETTES: StylePalettePreset[] = [
  {
    id: 'classic-impact',
    nameAr: 'كلاسيكي أبيض بحدود سوداء',
    nameEn: 'Classic White + Black Stroke',
    fillColor: '#FFFFFF',
    fillGradientEnabled: false,
    fillGradientEnd: '#FACC15',
    strokeColor: '#000000',
    strokeWidth: 4,
    captionBg: '#FFFFFF',
    captionText: '#0F172A',
    panelDividerColor: '#0F172A',
  },
  {
    id: 'gold-viral',
    nameAr: 'تدرج ذهبي فاقع',
    nameEn: 'Viral Gold Gradient',
    fillColor: '#FEF08A',
    fillGradientEnabled: true,
    fillGradientEnd: '#F97316',
    strokeColor: '#1E1B4B',
    strokeWidth: 4,
    captionBg: '#0F172A',
    captionText: '#FEF08A',
    panelDividerColor: '#FACC15',
  },
  {
    id: 'neon-cyan',
    nameAr: 'نيون سماوي للريلز',
    nameEn: 'Reels Neon Cyan',
    fillColor: '#67E8F9',
    fillGradientEnabled: true,
    fillGradientEnd: '#E879F9',
    strokeColor: '#09090B',
    strokeWidth: 5,
    captionBg: '#18181B',
    captionText: '#F4F4F5',
    panelDividerColor: '#27272A',
  },
  {
    id: 'crimson-breaking',
    nameAr: 'عاجل أحمر جريء',
    nameEn: 'Breaking Bold Red',
    fillColor: '#FFFFFF',
    fillGradientEnabled: false,
    fillGradientEnd: '#FCA5A5',
    strokeColor: '#991B1B',
    strokeWidth: 5,
    captionBg: '#B91C1C',
    captionText: '#FFFFFF',
    panelDividerColor: '#FFFFFF',
  },
  {
    id: 'emerald-clean',
    nameAr: 'أخضر عصري هادئ',
    nameEn: 'Clean Mint Modern',
    fillColor: '#ECFDF5',
    fillGradientEnabled: true,
    fillGradientEnd: '#34D399',
    strokeColor: '#064E3B',
    strokeWidth: 4,
    captionBg: '#FFFBEB',
    captionText: '#064E3B',
    panelDividerColor: '#064E3B',
  },
];

export const MEME_CAPTION_IDEAS: Record<'ar' | 'en' | 'ur', string[]> = {
  ar: [
    'أنا: سأنام مبكراً الليلة — أيضاً أنا الساعة ٣ فجراً:',
    'لما تعدل كود صغير يوم الخميس ويختفي الموقع بالكامل',
    'شكلي وأنا أقرأ رسالة "ممكن تعديل بسيط؟" قبل التسليم بخمس دقائق',
    'عندما تقول "آخر حلقة وأنام" وتشرق الشمس عليك',
    'الفارق بين الخطة في خيالي والتنفيذ على أرض الواقع',
    'لما القهوة تخلص قبل ما يبدأ الاجتماع الصباحي',
    'أنتظر التحميل ٩٩٪ وكأنه سيتحرك بنظراتي الحادة',
    'لما تفتح الثلاجة للمرة الخامسة وتتوقع ظهور وجبة جديدة',
  ],
  en: [
    'Me: I will go to bed early tonight — Also me at 3:14 AM:',
    'When a "quick 5-minute fix" turns into rewriting four files',
    'The exact moment you hear "Just one tiny revision before launch"',
    'Me staring at the 99% progress bar thinking eye contact helps',
    'Plan in my head vs. the actual first prototype on screen',
    'Opening the fridge for the 4th time expecting new snacks to spawn',
    'Coffee running on fumes before the Monday standup even starts',
    'Nobody: — Brain at 2 AM: Remember that thing from 2014?',
  ],
  ur: [
    'میں: آج جلدی سو جاؤں گا — رات تین بجے کا منظر:',
    'جب "صرف پانچ منٹ کا کام" پورے دن پر بھاری پڑ جائے',
    'جب کلائنٹ آخری وقت میں کہے: بس ایک چھوٹی سی تبدیلی کر دیں',
    'اسکرین کو گھورنے سے ڈاؤن لوڈ تیز نہیں ہوتا مگر دل کو تسلی رہتی ہے',
    'صبح چائے ختم ہو جائے اور میٹنگ شروع ہونے والی ہو',
    'دماغ میں بننے والا منصوبہ بمقابلہ اصل نتیجہ',
  ],
};

function makeTextLayer(partial: Partial<MemeTextLayer> & Pick<MemeTextLayer, 'id' | 'label' | 'text'>): MemeTextLayer {
  return {
    x: 0.5,
    y: 0.14,
    widthRatio: 0.88,
    heightRatio: 0.2,
    rotationDeg: 0,
    fontSizeMin: 18,
    fontSizeMax: 68,
    fontKey: 'auto',
    fontWeight: 800,
    direction: 'auto',
    align: 'center',
    uppercaseLatin: true,
    fillColor: '#FFFFFF',
    fillGradientEnabled: false,
    fillGradientEnd: '#FACC15',
    strokeColor: '#000000',
    strokeWidth: 4,
    shadowBlur: 4,
    shadowColor: 'rgba(0,0,0,0.65)',
    glowEnabled: false,
    glowColor: '#D946EF',
    boxBgEnabled: false,
    boxBgColor: '#000000',
    boxBgOpacity: 0.55,
    autoFit: true,
    ...partial,
  };
}

function defaultPanels(existing?: MemePanelSlot[]): MemePanelSlot[] {
  return [0, 1, 2, 3].map((idx) => {
    const found = existing?.find((p) => p.slotIndex === idx);
    return (
      found ?? {
        slotIndex: idx,
        fit: 'cover',
        zoom: 1,
        offsetX: 0,
        offsetY: 0,
      }
    );
  });
}

function pickSampleCopy(lang: string) {
  if (lang === 'ur') {
    return {
      top: 'جب کوڈ پہلی ہی کوشش میں چل جائے',
      bottom: 'اور آپ خود حیران رہ جائیں',
      caption: 'پورا دن بچانے والا لمحہ جب سب کچھ ایک کلک میں درست ہو جائے',
      lower: 'فوری بریکنگ: چائے کے بغیر کوئی کام نہیں ہوگا',
      tweetName: 'ڈیجیٹل کریئیٹر',
      tweetHandle: '@ur_memes_studio',
      tweetBody: 'اب اردو نستعلیق اور عربی الفاظ تصویر پر بغیر کسی ٹوٹ پھوٹ کے جڑے ہوئے نظر آتے ہیں!',
      panel1: 'توقع بمقابلہ حقیقت',
      panel2: 'اصل نتیجہ جب وقت کم ہو',
      r1: 'پہلی نظر میں آئیڈیا',
      r2: 'تجربے کے بعد کا موڈ',
      r3: 'آخری منٹ کی کامیابی',
      tier1: 'عام ٹیکسٹ ڈالنا',
      tier2: 'متن کو خودکار فٹ کرنا',
      tier3: 'مکمل RTL سپورٹ شامل کرنا',
      tier4: 'ایک کلک میں 9:16 ریلز تیار',
    };
  }
  if (lang === 'ar') {
    return {
      top: 'عندما يعمل التصميم من أول محاولة',
      bottom: 'وتكتشف أنك نسيت حفظ الملف',
      caption: 'لحظة الإدراك لما تفتح الثلاجة للمرة الخامسة وتنتظر معجزة جديدة',
      lower: 'عاجل: قهوة الصباح لم تعد تكفي لهذا المشروع',
      tweetName: 'صانع المحتوى',
      tweetHandle: '@arabic_memes',
      tweetBody: 'أخيراً كتابة عربية متصلة بالكامل على الميمز والصور بدون حروف مقطّعة ولا مربعات!',
      panel1: 'الخطة في خيالي',
      panel2: 'التنفيذ ساعة التسليم',
      r1: 'المستوى الأول: فكرة سريعة',
      r2: 'المستوى الثاني: تفاصيل أكثر',
      r3: 'المستوى الثالث: نتيجة أسطورية',
      tier1: 'نص عادي بدون تنسيق',
      tier2: 'ضبط الحجم والحدود يدوياً',
      tier3: 'توافق ذكي مع العربية والأردية RTL',
      tier4: 'تصدير فوري لريلز وتيك توك 9:16',
    };
  }
  return {
    top: 'WHEN THE EXPORT WORKS ON TRY #1',
    bottom: 'AND ZERO LETTERS ARE BROKEN',
    caption: 'Me opening the fridge for the fourth time today hoping new snacks magically spawned',
    lower: 'BREAKING: Morning coffee officially promoted to lead developer',
    tweetName: 'Meme Architect',
    tweetHandle: '@rtl_meme_lab',
    tweetBody: 'Crisp connected Arabic & Urdu typography mixed with classic viral formats — rendered 100% locally on Canvas!',
    panel1: 'Plan in my head',
    panel2: 'Live demo on Friday',
    r1: 'Idea at 9 AM',
    r2: 'Scope at 2 PM',
    r3: 'Shipped at 5 PM',
    tier1: 'Plain unstyled caption',
    tier2: 'Manual outline + drop shadow',
    tier3: 'Auto-fit mixed Arabic + English RTL',
    tier4: 'One-tap 9:16 Reels export kit',
  };
}

export const MEME_TRENDING_TEMPLATES: MemeTemplatePreset[] = [
  {
    id: 'impact-macro',
    badgeAr: 'ميم كلاسيكي (أعلى/أسفل)',
    badgeEn: 'Classic Top/Bottom',
    buildState: (lang, currentPanels) => {
      const c = pickSampleCopy(lang);
      return {
        layoutMode: 'impact-macro',
        aspectPreset: 'auto',
        canvasBgColor: '#111827',
        blankWidth: 1080,
        blankHeight: 1080,
        panelGapPx: 12,
        panelDividerColor: '#0F172A',
        captionBar: {
          text: c.caption,
          bgColor: '#FFFFFF',
          textColor: '#0F172A',
          fontKey: 'auto',
          align: 'center',
        },
        fakeSocial: {
          kind: 'tweet',
          displayName: c.tweetName,
          handle: c.tweetHandle,
          timestamp: '10:42 AM · 42K',
          body: c.tweetBody,
          darkCard: false,
          verified: true,
          rtlMirror: lang === 'ar' || lang === 'ur',
          avatarInitials: 'IM',
          avatarBgColor: '#9333EA',
          likesCount: '14.2K',
          repostsCount: '2.8K',
          chatSenderLabel: c.tweetName,
        },
        panels: defaultPanels(currentPanels),
        textLayers: [
          makeTextLayer({
            id: 'top-caption',
            label: lang === 'ar' ? 'النص العلوي' : 'Top Text',
            text: c.top,
            x: 0.5,
            y: 0.12,
            widthRatio: 0.9,
            heightRatio: 0.2,
          }),
          makeTextLayer({
            id: 'bottom-caption',
            label: lang === 'ar' ? 'النص السفلي' : 'Bottom Text',
            text: c.bottom,
            x: 0.5,
            y: 0.87,
            widthRatio: 0.9,
            heightRatio: 0.2,
          }),
        ],
        stickerLayers: [],
        selectedLayerId: 'top-caption',
        selectedLayerKind: 'text',
        showSafeZones: false,
        showWatermark: false,
      };
    },
  },
  {
    id: 'caption-bar',
    badgeAr: 'شريط تعليق علوي (TikTok / X)',
    badgeEn: 'Top Caption Bar',
    buildState: (lang, currentPanels) => {
      const base = MEME_TRENDING_TEMPLATES[0].buildState(lang, currentPanels);
      return {
        ...base,
        layoutMode: 'caption-bar',
        aspectPreset: '1:1',
        textLayers: [],
        selectedLayerId: null,
        selectedLayerKind: null,
      };
    },
  },
  {
    id: 'lower-third',
    badgeAr: 'شريط خبر عاجل سفلي',
    badgeEn: 'Lower-Third News Bar',
    buildState: (lang, currentPanels) => {
      const c = pickSampleCopy(lang);
      const base = MEME_TRENDING_TEMPLATES[0].buildState(lang, currentPanels);
      return {
        ...base,
        layoutMode: 'lower-third',
        textLayers: [
          makeTextLayer({
            id: 'lower-news',
            label: lang === 'ar' ? 'شريط الخبر' : 'Lower Third',
            text: c.lower,
            x: 0.5,
            y: 0.87,
            widthRatio: 0.88,
            heightRatio: 0.14,
            fontSizeMax: 44,
            fillColor: '#FFFFFF',
            strokeColor: '#7F1D1D',
            strokeWidth: 2,
            boxBgEnabled: false,
          }),
        ],
        selectedLayerId: 'lower-news',
        selectedLayerKind: 'text',
      };
    },
  },
  {
    id: 'fake-tweet',
    badgeAr: 'تغريدة سوشيال مزيفة RTL',
    badgeEn: 'Fake Tweet Card',
    buildState: (lang, currentPanels) => {
      const base = MEME_TRENDING_TEMPLATES[0].buildState(lang, currentPanels);
      return {
        ...base,
        layoutMode: 'fake-tweet',
        aspectPreset: '1:1',
        canvasBgColor: '#0F172A',
        textLayers: [],
        selectedLayerId: null,
        selectedLayerKind: null,
      };
    },
  },
  {
    id: 'fake-chat',
    badgeAr: 'محادثة رسالة سريعة',
    badgeEn: 'Fake Chat Bubble',
    buildState: (lang, currentPanels) => {
      const base = MEME_TRENDING_TEMPLATES[0].buildState(lang, currentPanels);
      return {
        ...base,
        layoutMode: 'fake-chat',
        aspectPreset: '4:5',
        canvasBgColor: '#0B141A',
        fakeSocial: {
          ...base.fakeSocial,
          kind: 'chat',
        },
        textLayers: [],
        selectedLayerId: null,
        selectedLayerKind: null,
      };
    },
  },
  {
    id: 'two-panel',
    badgeAr: 'مقارنة لوحتين (2-Panel)',
    badgeEn: '2-Panel Compare',
    buildState: (lang, currentPanels) => {
      const c = pickSampleCopy(lang);
      const base = MEME_TRENDING_TEMPLATES[0].buildState(lang, currentPanels);
      return {
        ...base,
        layoutMode: 'two-panel',
        aspectPreset: '1:1',
        textLayers: [
          makeTextLayer({
            id: 'panel-left',
            label: lang === 'ar' ? 'اللوحة 1' : 'Panel 1',
            text: c.panel1,
            x: 0.25,
            y: 0.86,
            widthRatio: 0.42,
            heightRatio: 0.16,
            fontSizeMax: 44,
          }),
          makeTextLayer({
            id: 'panel-right',
            label: lang === 'ar' ? 'اللوحة 2' : 'Panel 2',
            text: c.panel2,
            x: 0.75,
            y: 0.86,
            widthRatio: 0.42,
            heightRatio: 0.16,
            fontSizeMax: 44,
          }),
        ],
        selectedLayerId: 'panel-left',
        selectedLayerKind: 'text',
      };
    },
  },
  {
    id: 'three-reaction',
    badgeAr: 'ردة فعل 3 مستويات',
    badgeEn: '3-Layer Reaction',
    buildState: (lang, currentPanels) => {
      const c = pickSampleCopy(lang);
      const base = MEME_TRENDING_TEMPLATES[0].buildState(lang, currentPanels);
      return {
        ...base,
        layoutMode: 'three-reaction',
        aspectPreset: '4:5',
        canvasBgColor: '#FFFFFF',
        textLayers: [
          makeTextLayer({
            id: 'react-1',
            label: lang === 'ar' ? 'صف 1' : 'Row 1',
            text: c.r1,
            x: 0.27,
            y: 0.17,
            widthRatio: 0.44,
            heightRatio: 0.24,
            fontSizeMax: 42,
            fillColor: '#0F172A',
            strokeWidth: 0,
            shadowBlur: 0,
          }),
          makeTextLayer({
            id: 'react-2',
            label: lang === 'ar' ? 'صف 2' : 'Row 2',
            text: c.r2,
            x: 0.27,
            y: 0.5,
            widthRatio: 0.44,
            heightRatio: 0.24,
            fontSizeMax: 42,
            fillColor: '#0F172A',
            strokeWidth: 0,
            shadowBlur: 0,
          }),
          makeTextLayer({
            id: 'react-3',
            label: lang === 'ar' ? 'صف 3' : 'Row 3',
            text: c.r3,
            x: 0.27,
            y: 0.83,
            widthRatio: 0.44,
            heightRatio: 0.24,
            fontSizeMax: 42,
            fillColor: '#0F172A',
            strokeWidth: 0,
            shadowBlur: 0,
          }),
        ],
        selectedLayerId: 'react-1',
        selectedLayerKind: 'text',
      };
    },
  },
  {
    id: 'four-tier',
    badgeAr: 'تصاعد 4 مراحل (Expanding Brain)',
    badgeEn: '4-Tier Escalation',
    buildState: (lang, currentPanels) => {
      const c = pickSampleCopy(lang);
      const base = MEME_TRENDING_TEMPLATES[0].buildState(lang, currentPanels);
      return {
        ...base,
        layoutMode: 'four-tier',
        aspectPreset: '4:5',
        canvasBgColor: '#FFFFFF',
        textLayers: [
          makeTextLayer({
            id: 'tier-1',
            label: lang === 'ar' ? 'المرحلة 1' : 'Tier 1',
            text: c.tier1,
            x: 0.27,
            y: 0.125,
            widthRatio: 0.44,
            heightRatio: 0.18,
            fontSizeMax: 38,
            fillColor: '#0F172A',
            strokeWidth: 0,
            shadowBlur: 0,
          }),
          makeTextLayer({
            id: 'tier-2',
            label: lang === 'ar' ? 'المرحلة 2' : 'Tier 2',
            text: c.tier2,
            x: 0.27,
            y: 0.375,
            widthRatio: 0.44,
            heightRatio: 0.18,
            fontSizeMax: 38,
            fillColor: '#0F172A',
            strokeWidth: 0,
            shadowBlur: 0,
          }),
          makeTextLayer({
            id: 'tier-3',
            label: lang === 'ar' ? 'المرحلة 3' : 'Tier 3',
            text: c.tier3,
            x: 0.27,
            y: 0.625,
            widthRatio: 0.44,
            heightRatio: 0.18,
            fontSizeMax: 38,
            fillColor: '#0F172A',
            strokeWidth: 0,
            shadowBlur: 0,
          }),
          makeTextLayer({
            id: 'tier-4',
            label: lang === 'ar' ? 'المرحلة 4' : 'Tier 4',
            text: c.tier4,
            x: 0.27,
            y: 0.875,
            widthRatio: 0.44,
            heightRatio: 0.18,
            fontSizeMax: 38,
            fillColor: '#0F172A',
            strokeWidth: 0,
            shadowBlur: 0,
          }),
        ],
        selectedLayerId: 'tier-1',
        selectedLayerKind: 'text',
      };
    },
  },
  {
    id: 'free-canvas',
    badgeAr: 'مساحة حرة وطبقات متعددة',
    badgeEn: 'Free Layers Canvas',
    buildState: (lang, currentPanels) => {
      const base = MEME_TRENDING_TEMPLATES[0].buildState(lang, currentPanels);
      return {
        ...base,
        layoutMode: 'free-canvas',
        textLayers: [
          makeTextLayer({
            id: 'free-1',
            label: lang === 'ar' ? 'طبقة 1' : 'Layer 1',
            text: pickSampleCopy(lang).top,
            x: 0.5,
            y: 0.5,
            widthRatio: 0.82,
            heightRatio: 0.24,
          }),
        ],
        selectedLayerId: 'free-1',
        selectedLayerKind: 'text',
      };
    },
  },
];

export function createInitialMemeState(lang: string): MemeDocumentState {
  return MEME_TRENDING_TEMPLATES[0].buildState(lang);
}

export function shuffleMemeStyle(state: MemeDocumentState): MemeDocumentState {
  const randomIdx = Math.floor(Math.random() * MEME_STYLE_PALETTES.length);
  const currentStroke = state.textLayers[0]?.strokeColor;
  const altPalette =
    MEME_STYLE_PALETTES[randomIdx].strokeColor === currentStroke
      ? MEME_STYLE_PALETTES[(randomIdx + 1) % MEME_STYLE_PALETTES.length]
      : MEME_STYLE_PALETTES[randomIdx];

  const isLightPanelLayout =
    state.layoutMode === 'three-reaction' || state.layoutMode === 'four-tier';

  return {
    ...state,
    panelDividerColor: altPalette.panelDividerColor,
    captionBar: {
      ...state.captionBar,
      bgColor: altPalette.captionBg,
      textColor: altPalette.captionText,
    },
    fakeSocial: {
      ...state.fakeSocial,
      darkCard: !state.fakeSocial.darkCard,
    },
    textLayers: state.textLayers.map((layer) => ({
      ...layer,
      fillColor: isLightPanelLayout ? '#0F172A' : altPalette.fillColor,
      fillGradientEnabled: isLightPanelLayout ? false : altPalette.fillGradientEnabled,
      fillGradientEnd: altPalette.fillGradientEnd,
      strokeColor: isLightPanelLayout ? '#FFFFFF' : altPalette.strokeColor,
      strokeWidth: isLightPanelLayout ? 0 : altPalette.strokeWidth,
    })),
  };
}

export interface SubjectCutoutResult {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  foregroundRatio: number;
}

/**
 * Extracts a subject cutout sticker with crisp white die-cut outline by calling
 * the read-only foreground segmentation & dilated outline helpers.
 */
export function extractSubjectStickerCutout(
  sourceImg: HTMLImageElement,
  outlineRadiusPx = 10
): SubjectCutoutResult {
  const maxDim = 560;
  const srcW = sourceImg.naturalWidth || sourceImg.width || 400;
  const srcH = sourceImg.naturalHeight || sourceImg.height || 400;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(64, Math.round(srcW * scale));
  const h = Math.max(64, Math.round(srcH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const wCtx = work.getContext('2d');
  if (!wCtx) {
    return { canvas: work, width: w, height: h, foregroundRatio: 0 };
  }
  wCtx.drawImage(sourceImg, 0, 0, w, h);
  const imgData = wCtx.getImageData(0, 0, w, h);

  const seg = segmentForegroundMask(imgData.data, w, h, {
    ...DEFAULT_BG_REMOVER_SETTINGS,
    sensitivity: 56,
    edgeSmoothness: 2,
    subjectFocus: 68,
  });
  const cutoutRgba = applyMatteAndDecontaminate(imgData.data, seg.alpha, null, w, h, 55);
  const outlineMask = buildDilatedOutlineMask(cutoutRgba, w, h, outlineRadiusPx);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    return { canvas: outCanvas, width: w, height: h, foregroundRatio: seg.foregroundRatio };
  }

  const finalData = outCtx.createImageData(w, h);
  const dst = finalData.data;
  const total = w * h;
  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const fgA = cutoutRgba[idx + 3];
    if (fgA > 16) {
      dst[idx] = cutoutRgba[idx];
      dst[idx + 1] = cutoutRgba[idx + 1];
      dst[idx + 2] = cutoutRgba[idx + 2];
      dst[idx + 3] = fgA;
    } else if (outlineMask[i] > 0) {
      dst[idx] = 255;
      dst[idx + 1] = 255;
      dst[idx + 2] = 255;
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(finalData, 0, 0);

  return {
    canvas: outCanvas,
    width: w,
    height: h,
    foregroundRatio: seg.foregroundRatio,
  };
}
