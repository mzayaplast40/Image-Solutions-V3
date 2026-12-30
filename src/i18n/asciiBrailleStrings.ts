import type { Language } from '../types/tools.ts';

export interface AsciiBrailleStrings {
  badgeLocal: string;
  uploadBtn: string;
  pasteHint: string;
  sourceModeImage: string;
  sourceModeText: string;
  sourceModeWebcam: string;
  textBannerPlaceholder: string;
  generateFromText: string;
  webcamStart: string;
  webcamStop: string;
  webcamCaptureAnimated: string;
  gifDecodeBtn: string;
  exportAnimatedHtml: string;
  originalTitle: string;
  resultTitle: string;
  charCounter: string;
  lineCounter: string;
  discordOk: string;
  discordOver: string;
  modeLabel: string;
  colsLabel: string;
  cellAspectLabel: string;
  brightnessLabel: string;
  contrastLabel: string;
  gammaLabel: string;
  thresholdLabel: string;
  edgeEmphasisLabel: string;
  ditherLabel: string;
  colorModeLabel: string;
  lookLabel: string;
  customCharsLabel: string;
  toggleOtsu: string;
  toggleAutoLevels: string;
  toggleLinearLum: string;
  toggleInvert: string;
  toggleNonCollapsingBlank: string;
  toggleCodeBlock: string;
  toggleScanlines: string;
  toggleGlow: string;
  tabModes: string;
  tabPresets: string;
  tabLooks: string;
  tabExport: string;
  copyPlain: string;
  copyDiscordBlock: string;
  copiedToast: string;
  shareBtn: string;
  downloadTxt: string;
  downloadAns: string;
  downloadHtml: string;
  downloadPng: string;
  downloadSvg: string;
  pngScaleLabel: string;
  workerActive: string;
}

const AR: AsciiBrailleStrings = {
  badgeLocal: 'معالجة محلية 100% — الصور لا تغادر جهازك',
  uploadBtn: 'اختر صورة أو اسحبها',
  pasteHint: 'أو الصق بـ Ctrl+V (يدعم صور GIF متحركة)',
  sourceModeImage: 'صورة / GIF',
  sourceModeText: 'نص / شعار إلى فن',
  sourceModeWebcam: 'كاميرا حية',
  textBannerPlaceholder: 'اكتب كلمة أو اسماً لتحويله لبنر ASCII أو برايل...',
  generateFromText: 'تحويل النص',
  webcamStart: 'تشغيل الكاميرا محلياً',
  webcamStop: 'إيقاف الكاميرا',
  webcamCaptureAnimated: 'التقاط 16 إطاراً متحركاً (HTML)',
  gifDecodeBtn: 'تحويل GIF متحرك إلى HTML',
  exportAnimatedHtml: 'تصدير HTML متحرك',
  originalTitle: 'الصورة الأصلية',
  resultTitle: 'النتيجة (LTR ثابت للنسخ الدقيق)',
  charCounter: 'حرف',
  lineCounter: 'سطر',
  discordOk: 'جاهز لديسكورد (≤ 2000 حرف)',
  discordOver: 'يتجاوز حد رسالة ديسكورد المجانية (2000)',
  modeLabel: 'نمط الرموز',
  colsLabel: 'الأعمدة (الدقة العرضية)',
  cellAspectLabel: 'نسبة الخلية (تعديل الارتفاع)',
  brightnessLabel: 'السطوع',
  contrastLabel: 'التباين',
  gammaLabel: 'جاما',
  thresholdLabel: 'العتبة اليدوية',
  edgeEmphasisLabel: 'إبراز الحواف (Sobel)',
  ditherLabel: 'تدرج النقاط لبرايل',
  colorModeLabel: 'نظام الألوان',
  lookLabel: 'مظهر الطرفية (Look)',
  customCharsLabel: 'مجموعة حروفك المخصصة (ترتيب تلقائي بالكثافة)',
  toggleOtsu: 'عتبة تلقائية ذكية (Otsu)',
  toggleAutoLevels: 'موازنة مستويات الإضاءة',
  toggleLinearLum: 'سطوع Rec. 709 الخطي',
  toggleInvert: 'عكس الألوان (سلبي)',
  toggleNonCollapsingBlank: 'منع انهيار الفراغات في الشات (U+2804)',
  toggleCodeBlock: 'تغليف بكود ديسكورد (```)',
  toggleScanlines: 'خطوط مسح شاشة CRT',
  toggleGlow: 'توهج الفوسفور',
  tabModes: 'الخوارزمية والضبط',
  tabPresets: 'قوالب الشات',
  tabLooks: 'المظهر والألوان',
  tabExport: 'التصدير والنسخ',
  copyPlain: 'نسخ النص',
  copyDiscordBlock: 'نسخ كود ديسكورد ```',
  copiedToast: 'تم النسخ!',
  shareBtn: 'مشاركة',
  downloadTxt: 'ملف TXT',
  downloadAns: 'ANSI ملون (.ans)',
  downloadHtml: 'HTML ملون',
  downloadPng: 'PNG عالية الدقة',
  downloadSvg: 'متجهي SVG',
  pngScaleLabel: 'دقة PNG',
  workerActive: 'معالجة Worker',
};

const EN: AsciiBrailleStrings = {
  badgeLocal: '100% Client-Side — Images never leave your device',
  uploadBtn: 'Upload or Drop Image',
  pasteHint: 'Or paste with Ctrl+V (supports GIF & WebP)',
  sourceModeImage: 'Image / GIF',
  sourceModeText: 'Text / Logo Art',
  sourceModeWebcam: 'Webcam',
  textBannerPlaceholder: 'Type text or brand name for ASCII/Braille banner...',
  generateFromText: 'Render Banner',
  webcamStart: 'Start Local Webcam',
  webcamStop: 'Stop Webcam',
  webcamCaptureAnimated: 'Record 16 Animated Frames (HTML)',
  gifDecodeBtn: 'Animated GIF → HTML',
  exportAnimatedHtml: 'Export Animated HTML',
  originalTitle: 'Original Source',
  resultTitle: 'Terminal Output (Strict LTR)',
  charCounter: 'chars',
  lineCounter: 'lines',
  discordOk: 'Fits Discord (< 2000)',
  discordOver: 'Exceeds Discord 2000-char limit',
  modeLabel: 'Art Mode',
  colsLabel: 'Columns',
  cellAspectLabel: 'Cell Aspect Ratio',
  brightnessLabel: 'Brightness',
  contrastLabel: 'Contrast',
  gammaLabel: 'Gamma',
  thresholdLabel: 'Manual Threshold',
  edgeEmphasisLabel: 'Local Edge Emphasis',
  ditherLabel: 'Braille Dithering',
  colorModeLabel: 'Color Mode',
  lookLabel: 'Terminal Look',
  customCharsLabel: 'Custom Characters (auto-sorted by ink density)',
  toggleOtsu: 'Otsu Auto-Threshold',
  toggleAutoLevels: 'Auto-Levels Stretch',
  toggleLinearLum: 'Linear Rec. 709 Luminance',
  toggleInvert: 'Invert Polarity',
  toggleNonCollapsingBlank: 'Chat-Safe Non-Collapsing Blanks (U+2804)',
  toggleCodeBlock: 'Wrap in ``` Code Block',
  toggleScanlines: 'CRT Scanlines',
  toggleGlow: 'Phosphor Glow',
  tabModes: 'Mode & Tuning',
  tabPresets: 'Chat Presets',
  tabLooks: 'Looks & Color',
  tabExport: 'Export Hub',
  copyPlain: 'Copy Text',
  copyDiscordBlock: 'Copy Discord ```',
  copiedToast: 'Copied!',
  shareBtn: 'Share',
  downloadTxt: '.TXT',
  downloadAns: '24-bit .ANS',
  downloadHtml: 'Color .HTML',
  downloadPng: 'Crisp PNG',
  downloadSvg: 'Vector SVG',
  pngScaleLabel: 'PNG Scale',
  workerActive: 'Worker Engine',
};

const UR: AsciiBrailleStrings = {
  ...EN,
  badgeLocal: '100% لوکل پروسیسنگ — تصاویر آپ کے آلے سے باہر نہیں جاتیں',
  uploadBtn: 'تصویر اپ لوڈ یا ڈراپ کریں',
  pasteHint: 'یا Ctrl+V سے پیسٹ کریں',
  sourceModeImage: 'تصویر / GIF',
  sourceModeText: 'متن سے بینر آرٹ',
  sourceModeWebcam: 'ویب کیم',
  originalTitle: 'اصل تصویر',
  resultTitle: 'نتیجہ (صحیح کاپی کے لیے مستقل LTR)',
  discordOk: 'ڈسکارڈ کے لیے موزوں (≤ 2000)',
  discordOver: '2000 حروف کی حد سے زیادہ',
  tabModes: 'موڈ اور سیٹنگز',
  tabPresets: 'چیٹ پری سیٹس',
  tabLooks: 'ٹرمینل لُک',
  tabExport: 'ایکسپورٹ ہب',
  copyPlain: 'متن کاپی کریں',
  copyDiscordBlock: 'ڈسکارڈ کوڈ کاپی ```',
  copiedToast: 'کاپی ہوگیا!',
  shareBtn: 'شیئر کریں',
};

export const ASCII_BRAILLE_STRINGS: Record<Language, AsciiBrailleStrings> = {
  ar: AR,
  en: EN,
  ur: UR,
  es: {
    ...EN,
    badgeLocal: '100% Local — Tus imágenes nunca salen de tu dispositivo',
    uploadBtn: 'Subir o soltar imagen',
    pasteHint: 'O pega con Ctrl+V (compatible con GIF)',
    originalTitle: 'Imagen original',
    resultTitle: 'Salida de terminal (LTR)',
    discordOk: 'Cabe en Discord (< 2000)',
    tabModes: 'Modo y ajustes',
    tabPresets: 'Preajustes Chat',
    tabLooks: 'Estilo y color',
    tabExport: 'Exportar',
    copyPlain: 'Copiar texto',
    copiedToast: '¡Copiado!',
  },
  fr: {
    ...EN,
    badgeLocal: '100% Local — Vos images restent sur votre appareil',
    uploadBtn: 'Importer ou déposer une image',
    pasteHint: 'Ou coller avec Ctrl+V',
    originalTitle: 'Image source',
    resultTitle: 'Rendu terminal (LTR strict)',
    discordOk: 'Compatible Discord (< 2000)',
    tabModes: 'Mode & réglages',
    tabPresets: 'Formats Chat',
    tabLooks: 'Styles & couleurs',
    tabExport: 'Exporter',
    copyPlain: 'Copier le texte',
    copiedToast: 'Copié !',
  },
  de: {
    ...EN,
    badgeLocal: '100% Lokal — Bilder verlassen niemals Ihr Gerät',
    uploadBtn: 'Bild hochladen oder ablegen',
    pasteHint: 'Oder mit Strg+V einfügen',
    originalTitle: 'Originalbild',
    resultTitle: 'Terminal-Ausgabe (LTR)',
    discordOk: 'Passt in Discord (< 2000)',
    tabModes: 'Modus & Feinabstimmung',
    tabPresets: 'Chat-Vorlagen',
    tabLooks: 'Look & Farben',
    tabExport: 'Export-Hub',
    copyPlain: 'Text kopieren',
    copiedToast: 'Kopiert!',
  },
  pt: {
    ...EN,
    badgeLocal: '100% Local — Imagens nunca saem do dispositivo',
    uploadBtn: 'Enviar ou soltar imagem',
    pasteHint: 'Ou cole com Ctrl+V',
    originalTitle: 'Imagem original',
    resultTitle: 'Saída terminal (LTR)',
    discordOk: 'Cabe no Discord (< 2000)',
    tabModes: 'Modo e ajustes',
    tabPresets: 'Modelos Chat',
    tabLooks: 'Visual e cor',
    tabExport: 'Exportar',
    copyPlain: 'Copiar texto',
    copiedToast: 'Copiado!',
  },
  it: {
    ...EN,
    badgeLocal: '100% Locale — Le immagini non lasciano il dispositivo',
    uploadBtn: 'Carica o trascina immagine',
    pasteHint: 'Oppure incolla con Ctrl+V',
    originalTitle: 'Originale',
    resultTitle: 'Output terminale (LTR)',
    discordOk: 'Adatto a Discord (< 2000)',
    tabModes: 'Modalità e parametri',
    tabPresets: 'Preset Chat',
    tabLooks: 'Stile e colore',
    tabExport: 'Esporta',
    copyPlain: 'Copia testo',
    copiedToast: 'Copiato!',
  },
  ru: {
    ...EN,
    badgeLocal: '100% локально — изображения не покидают устройство',
    uploadBtn: 'Загрузите или перетащите фото',
    pasteHint: 'Или вставьте через Ctrl+V',
    originalTitle: 'Исходное фото',
    resultTitle: 'Вывод терминала (LTR)',
    discordOk: 'Подходит для Discord (< 2000)',
    discordOver: 'Превышен лимит Discord (2000)',
    tabModes: 'Режим и фильтры',
    tabPresets: 'Пресеты чатов',
    tabLooks: 'Стиль и цвет',
    tabExport: 'Экспорт',
    copyPlain: 'Копировать текст',
    copiedToast: 'Скопировано!',
  },
  zh: {
    ...EN,
    badgeLocal: '100% 本地处理 — 图片永不离开您的设备',
    uploadBtn: '上传或拖放图片',
    pasteHint: '或按 Ctrl+V 粘贴（支持动态 GIF）',
    originalTitle: '原图参考',
    resultTitle: '字符画输出（严格 LTR）',
    discordOk: '符合 Discord 2000 字限制',
    tabModes: '模式与调参',
    tabPresets: '社交平台预设',
    tabLooks: '终端风格',
    tabExport: '导出中心',
    copyPlain: '复制文本',
    copiedToast: '已复制!',
  },
  ja: {
    ...EN,
    badgeLocal: '100% ローカル処理 — 画像は端末外へ送信されません',
    uploadBtn: '画像をアップロード・ドロップ',
    pasteHint: 'または Ctrl+V で貼り付け',
    originalTitle: '元画像',
    resultTitle: 'ターミナル出力（LTR 固定）',
    discordOk: 'Discord 2000文字以内 OK',
    tabModes: 'モード・調整',
    tabPresets: 'SNS プリセット',
    tabLooks: '外観・カラー',
    tabExport: '書き出し',
    copyPlain: 'テキストをコピー',
    copiedToast: 'コピー完了',
  },
  ko: {
    ...EN,
    badgeLocal: '100% 로컬 처리 — 이미지가 기기를 떠나지 않습니다',
    uploadBtn: '이미지 업로드 또는 드롭',
    pasteHint: '또는 Ctrl+V 붙여넣기',
    originalTitle: '원본 이미지',
    resultTitle: '터미널 출력 (LTR 고정)',
    discordOk: 'Discord 2000자 제한 이내',
    tabModes: '모드 & 설정',
    tabPresets: '채팅 프리셋',
    tabLooks: '테마 & 색상',
    tabExport: '내보내기',
    copyPlain: '텍스트 복사',
    copiedToast: '복사됨!',
  },
  hi: {
    ...EN,
    badgeLocal: '100% लोकल प्रोसेसिंग — फ़ोटो डिवाइस से बाहर नहीं जाती',
    uploadBtn: 'इमेज अपलोड या ड्रॉप करें',
    pasteHint: 'या Ctrl+V से पेस्ट करें',
    originalTitle: 'मूल इमेज',
    resultTitle: 'टर्मिनल आउटपुट (LTR)',
    discordOk: 'Discord (< 2000) के लिए उपयुक्त',
    tabModes: 'मोड व सेटिंग्स',
    tabPresets: 'चैट प्रीसेट',
    tabLooks: 'थीम व रंग',
    tabExport: 'एक्सपोर्ट हब',
    copyPlain: 'टेक्स्ट कॉपी करें',
    copiedToast: 'कॉपी हुआ!',
  },
  bn: {
    ...EN,
    badgeLocal: '১০০% লোকাল প্রসেসিং — ছবি ডিভাইসের বাইরে যায় না',
    uploadBtn: 'ছবি আপলোড বা ড্রপ করুন',
    pasteHint: 'অথবা Ctrl+V দিয়ে পেস্ট করুন',
    originalTitle: 'মূল ছবি',
    resultTitle: 'টার্মিনাল আউটপুট (LTR)',
    discordOk: 'Discord (< 2000)-এর জন্য উপযুক্ত',
    tabModes: 'মোড ও টিউনিং',
    tabPresets: 'চ্যাট প্রিসেট',
    tabLooks: 'লুক ও রঙ',
    tabExport: 'এক্সপোর্ট হাব',
    copyPlain: 'টেক্সট কপি করুন',
    copiedToast: 'কপি হয়েছে!',
  },
  tr: {
    ...EN,
    badgeLocal: '%100 Yerel İşlem — Görseller cihazınızdan çıkmaz',
    uploadBtn: 'Görsel yükle veya sürükle',
    pasteHint: 'Veya Ctrl+V ile yapıştırın',
    originalTitle: 'Orijinal Görsel',
    resultTitle: 'Terminal Çıktısı (LTR)',
    discordOk: 'Discord sınırına uygun (< 2000)',
    tabModes: 'Mod ve Ayarlar',
    tabPresets: 'Sohbet Şablonları',
    tabLooks: 'Görünüm ve Renk',
    tabExport: 'Dışa Aktar',
    copyPlain: 'Metni Kopyala',
    copiedToast: 'Kopyalandı!',
  },
  id: {
    ...EN,
    badgeLocal: '100% Lokal di Perangkat — Gambar tidak pernah diunggah',
    uploadBtn: 'Unggah atau seret gambar',
    pasteHint: 'Atau tempel dengan Ctrl+V',
    originalTitle: 'Gambar Asli',
    resultTitle: 'Hasil Terminal (LTR)',
    discordOk: 'Pas untuk Discord (< 2000)',
    tabModes: 'Mode & Pengaturan',
    tabPresets: 'Preset Chat',
    tabLooks: 'Tampilan & Warna',
    tabExport: 'Ekspor',
    copyPlain: 'Salin Teks',
    copiedToast: 'Tersalin!',
  },
};

export function getAsciiBrailleStrings(lang: Language): AsciiBrailleStrings {
  return ASCII_BRAILLE_STRINGS[lang] ?? EN;
}
