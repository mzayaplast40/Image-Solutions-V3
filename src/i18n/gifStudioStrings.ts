import type { Language } from '../types/tools.ts';

export interface GifStudioStrings {
  modeImages: string;
  modeVideo: string;
  addImagesBtn: string;
  uploadVideoBtn: string;
  sampleBtn: string;
  extractVideoBtn: string;
  extractingVideo: string;
  trimRange: string;
  fpsLabel: string;
  timelineTitle: string;
  playBtn: string;
  pauseBtn: string;
  previewSpeed: string;
  duplicateFrame: string;
  deleteFrame: string;
  frameDelayMs: string;
  dragReorderHint: string;
  tabOutput: string;
  tabMotion: string;
  tabCaptions: string;
  tabPalette: string;
  platformPreset: string;
  formatLabel: string;
  widthLabel: string;
  heightLabel: string;
  fitMode: string;
  fitCover: string;
  fitContain: string;
  transparentBg: string;
  transparentSquare: string;
  bgColor: string;
  targetSizeEngine: string;
  targetLimitLabel: string;
  qualityVsSize: string;
  fitsTarget: string;
  exceedsTarget: string;
  loopFinderBtn: string;
  loopSuggestionText: string;
  applyLoopRange: string;
  makeSeamless: string;
  boomerangLabel: string;
  reverseLabel: string;
  speedRampLabel: string;
  rampNormal: string;
  rampSlowMid: string;
  rampFastMid: string;
  rampEase: string;
  loopCountLabel: string;
  loopInfinite: string;
  loopOnce: string;
  addCaptionBtn: string;
  captionTextPlaceholder: string;
  captionStyleImpact: string;
  captionStyleModern: string;
  captionStyleFloat: string;
  captionDirAuto: string;
  captionDirRtl: string;
  captionDirLtr: string;
  captionStartFrame: string;
  captionEndFrame: string;
  captionFontSize: string;
  dragCaptionHint: string;
  progressBarOverlay: string;
  watermarkToggle: string;
  watermarkLabel: string;
  paletteTitle: string;
  maxColorsLabel: string;
  localPalettes: string;
  ditherToggle: string;
  ditherStrength: string;
  frameDiffLabel: string;
  webpQuality: string;
  bandingWarning: string;
  ditherCompareTitle: string;
  ditherOff: string;
  ditherOn: string;
  encodeBtn: string;
  cancelBtn: string;
  encodingPhase: string;
  etaLabel: string;
  downloadBtn: string;
  copyBtn: string;
  copiedBtn: string;
  shareBtn: string;
  sizeBefore: string;
  sizeAfter: string;
  privacyNote: string;
  controlsToggle: string;
  closePanel: string;
  emptyPrompt: string;
}

const EN: GifStudioStrings = {
  modeImages: 'Images',
  modeVideo: 'Video to GIF',
  addImagesBtn: 'Add Images',
  uploadVideoBtn: 'Choose Video (MP4/WebM/MOV)',
  sampleBtn: 'Sample Frames',
  extractVideoBtn: 'Extract Frames',
  extractingVideo: 'Extracting frames…',
  trimRange: 'Clip Range (max 30s)',
  fpsLabel: 'Capture FPS',
  timelineTitle: 'Timeline & Frames',
  playBtn: 'Play',
  pauseBtn: 'Pause',
  previewSpeed: 'Speed',
  duplicateFrame: 'Duplicate',
  deleteFrame: 'Delete',
  frameDelayMs: 'Delay (ms)',
  dragReorderHint: 'Drag frames to reorder',
  tabOutput: 'Format & Size',
  tabMotion: 'Loop & Speed',
  tabCaptions: 'Captions',
  tabPalette: 'Palette',
  platformPreset: 'Platform & Sticker Presets',
  formatLabel: 'Output Format',
  widthLabel: 'Width',
  heightLabel: 'Height',
  fitMode: 'Fit Mode',
  fitCover: 'Cover (Crop)',
  fitContain: 'Contain (Pad)',
  transparentBg: 'Transparent Background',
  transparentSquare: 'Square Transparent Sticker Canvas',
  bgColor: 'Canvas Fill',
  targetSizeEngine: 'Target-Size Compression Engine',
  targetLimitLabel: 'Target Limit (0 = off)',
  qualityVsSize: 'Quality vs Size Priority',
  fitsTarget: 'Fits target limit',
  exceedsTarget: 'Best effort exceeds limit',
  loopFinderBtn: 'Find Seamless Loop',
  loopSuggestionText: 'Best loop candidate',
  applyLoopRange: 'Trim to Loop',
  makeSeamless: 'Make Seamless (Crossfade Tail)',
  boomerangLabel: 'Boomerang (Ping-Pong)',
  reverseLabel: 'Reverse Order',
  speedRampLabel: 'Speed Ramp',
  rampNormal: 'Normal',
  rampSlowMid: 'Slow Middle',
  rampFastMid: 'Fast Middle',
  rampEase: 'Ease In/Out',
  loopCountLabel: 'Repeat Count',
  loopInfinite: 'Infinite (0)',
  loopOnce: 'Play Once (1)',
  addCaptionBtn: 'Add Caption / Meme Text',
  captionTextPlaceholder: 'Type caption or meme text…',
  captionStyleImpact: 'Meme Outline',
  captionStyleModern: 'Caption Bar',
  captionStyleFloat: 'Floating Pill',
  captionDirAuto: 'Auto',
  captionDirRtl: 'RTL',
  captionDirLtr: 'LTR',
  captionStartFrame: 'From frame',
  captionEndFrame: 'To frame',
  captionFontSize: 'Size',
  dragCaptionHint: 'Drag caption text directly on preview',
  progressBarOverlay: 'Bottom Progress Bar',
  watermarkToggle: 'Small Brand Watermark',
  watermarkLabel: 'Made with Image Solutions',
  paletteTitle: 'Smart Palette Inspector',
  maxColorsLabel: 'Max Colors',
  localPalettes: 'High Quality (Per-frame palettes)',
  ditherToggle: 'Floyd-Steinberg Dithering',
  ditherStrength: 'Dither Strength',
  frameDiffLabel: 'Transparency Frame Differencing',
  webpQuality: 'WebP Frame Quality',
  bandingWarning: 'Low color count or high quantization error may cause gradient banding.',
  ditherCompareTitle: 'Dithering Comparison (Drag Split)',
  ditherOff: 'Dither OFF',
  ditherOn: 'Dither ON',
  encodeBtn: 'Encode Animation',
  cancelBtn: 'Cancel',
  encodingPhase: 'Encoding in Web Worker…',
  etaLabel: 'ETA',
  downloadBtn: 'Download',
  copyBtn: 'Copy Image',
  copiedBtn: 'Copied!',
  shareBtn: 'Share',
  sizeBefore: 'Source Size',
  sizeAfter: 'Encoded Size',
  privacyNote: '100% client-side Web Worker encoding. Files never leave your device.',
  controlsToggle: 'Studio Controls',
  closePanel: 'Done',
  emptyPrompt: 'Upload a video or multiple images, or load sample frames to begin.',
};

const AR: GifStudioStrings = {
  modeImages: 'صور متعددة',
  modeVideo: 'فيديو إلى GIF',
  addImagesBtn: 'إضافة صور',
  uploadVideoBtn: 'اختر فيديو (MP4/WebM/MOV)',
  sampleBtn: 'إطارات جاهزة',
  extractVideoBtn: 'استخراج الإطارات',
  extractingVideo: 'جارٍ استخراج الإطارات…',
  trimRange: 'نطاق القص (الحد 30 ث)',
  fpsLabel: 'الإطارات/ثانية',
  timelineTitle: 'الخط الزمني والإطارات',
  playBtn: 'تشغيل',
  pauseBtn: 'إيقاف',
  previewSpeed: 'السرعة',
  duplicateFrame: 'تكرار',
  deleteFrame: 'حذف',
  frameDelayMs: 'المدة (ms)',
  dragReorderHint: 'اسحب الإطارات لإعادة الترتيب',
  tabOutput: 'الصيغة والحجم',
  tabMotion: 'اللوب والسرعة',
  tabCaptions: 'النصوص والميمز',
  tabPalette: 'الألوان',
  platformPreset: 'قوالب المنصات والملصقات',
  formatLabel: 'صيغة الإخراج',
  widthLabel: 'العرض',
  heightLabel: 'الارتفاع',
  fitMode: 'الملاءمة',
  fitCover: 'تعبئة (Cover)',
  fitContain: 'احتواء (Contain)',
  transparentBg: 'خلفية شفافة',
  transparentSquare: 'إطار مربع شفاف للملصقات',
  bgColor: 'لون الخلفية',
  targetSizeEngine: 'محرك الضغط للحجم المستهدف',
  targetLimitLabel: 'الحد الأقصى للحجم',
  qualityVsSize: 'أولوية الجودة مقابل الحجم',
  fitsTarget: 'يطابق الحد المطلوب',
  exceedsTarget: 'أفضل نتيجة تتجاوز الحد قليلاً',
  loopFinderBtn: 'اكتشاف أفضل حلقة سلسة',
  loopSuggestionText: 'أفضل تطابق للوب',
  applyLoopRange: 'تطبيق النطاق',
  makeSeamless: 'دمج نهاية سلس (Crossfade)',
  boomerangLabel: 'ذهاب وإياب (Boomerang)',
  reverseLabel: 'عكس الاتجاه',
  speedRampLabel: 'تدرّج السرعة',
  rampNormal: 'عادي',
  rampSlowMid: 'تباطؤ بالمنتصف',
  rampFastMid: 'تسارع بالمنتصف',
  rampEase: 'ناعم',
  loopCountLabel: 'عدد التكرارات',
  loopInfinite: 'لا نهائي (0)',
  loopOnce: 'مرة واحدة (1)',
  addCaptionBtn: 'إضافة نص أو تعليق ميم',
  captionTextPlaceholder: 'اكتب النص هنا…',
  captionStyleImpact: 'ميم محدّد',
  captionStyleModern: 'شريط حديث',
  captionStyleFloat: 'شارة عائمة',
  captionDirAuto: 'تلقائي',
  captionDirRtl: 'يمين لليسار',
  captionDirLtr: 'يسار لليمين',
  captionStartFrame: 'من إطار',
  captionEndFrame: 'إلى إطار',
  captionFontSize: 'حجم الخط',
  dragCaptionHint: 'اسحب النص مباشرة فوق المعاينة',
  progressBarOverlay: 'شريط تقدم سفلي',
  watermarkToggle: 'علامة مائية صغيرة',
  watermarkLabel: 'صُنع عبر حلول الصور',
  paletteTitle: 'محسّن لوحة الألوان الذكي',
  maxColorsLabel: 'أقصى عدد ألوان',
  localPalettes: 'جودة عالية (لوحة لكل إطار)',
  ditherToggle: 'تمويه التدرج (Floyd-Steinberg)',
  ditherStrength: 'قوة التمويه',
  frameDiffLabel: 'ضغط فرق الإطارات بالشفافية',
  webpQuality: 'جودة إطارات WebP',
  bandingWarning: 'قلة الألوان أو التدرجات القوية قد تُظهر تقطّعاً لونياً (Banding).',
  ditherCompareTitle: 'مقارنة التمويه (بدون / مع)',
  ditherOff: 'بدون تمويه',
  ditherOn: 'مع التمويه',
  encodeBtn: 'ترميز الملف المتحرك',
  cancelBtn: 'إلغاء',
  encodingPhase: 'جارٍ الترميز داخل Web Worker…',
  etaLabel: 'الوقت المتبقي',
  downloadBtn: 'تنزيل',
  copyBtn: 'نسخ الصورة',
  copiedBtn: 'تم النسخ!',
  shareBtn: 'مشاركة',
  sizeBefore: 'حجم المصدر',
  sizeAfter: 'الحجم النهائي',
  privacyNote: 'معالجة كاملة داخل المتصفح عبر Web Worker — ملفاتك لا تغادر جهازك.',
  controlsToggle: 'إعدادات الاستوديو',
  closePanel: 'تم',
  emptyPrompt: 'ارفع فيديو أو صوراً متعددة، أو جرّب الإطارات الجاهزة للبدء.',
};

const ES: GifStudioStrings = {
  ...EN,
  modeImages: 'Imágenes',
  modeVideo: 'Video a GIF',
  addImagesBtn: 'Añadir imágenes',
  uploadVideoBtn: 'Elegir video (MP4/WebM/MOV)',
  sampleBtn: 'Ejemplo',
  extractVideoBtn: 'Extraer fotogramas',
  tabOutput: 'Formato y tamaño',
  tabMotion: 'Bucle y velocidad',
  tabCaptions: 'Textos',
  tabPalette: 'Paleta',
  platformPreset: 'Preajustes de stickers y redes',
  transparentBg: 'Fondo transparente',
  targetSizeEngine: 'Compresión a tamaño objetivo',
  fitsTarget: 'Cumple el límite',
  loopFinderBtn: 'Buscar bucle perfecto',
  makeSeamless: 'Hacer bucle fluido',
  boomerangLabel: 'Boomerang',
  reverseLabel: 'Invertir',
  addCaptionBtn: 'Añadir texto',
  encodeBtn: 'Generar animación',
  cancelBtn: 'Cancelar',
  downloadBtn: 'Descargar',
  copyBtn: 'Copiar',
  copiedBtn: '¡Copiado!',
  shareBtn: 'Compartir',
  controlsToggle: 'Controles',
  closePanel: 'Listo',
};

const FR: GifStudioStrings = {
  ...EN,
  modeImages: 'Images',
  modeVideo: 'Vidéo en GIF',
  addImagesBtn: 'Ajouter des images',
  uploadVideoBtn: 'Choisir une vidéo (MP4/WebM/MOV)',
  sampleBtn: 'Exemple',
  extractVideoBtn: 'Extraire les images',
  tabOutput: 'Format & Taille',
  tabMotion: 'Boucle & Vitesse',
  tabCaptions: 'Textes',
  tabPalette: 'Palette',
  platformPreset: 'Préréglages stickers & réseaux',
  transparentBg: 'Fond transparent',
  targetSizeEngine: 'Moteur de taille cible',
  fitsTarget: 'Conforme à la limite',
  loopFinderBtn: 'Trouver boucle fluide',
  makeSeamless: 'Rendre fluide (Fondu)',
  boomerangLabel: 'Boomerang',
  reverseLabel: 'Inverser',
  addCaptionBtn: 'Ajouter un texte',
  encodeBtn: 'Encoder l’animation',
  cancelBtn: 'Annuler',
  downloadBtn: 'Télécharger',
  copyBtn: 'Copier',
  copiedBtn: 'Copié !',
  shareBtn: 'Partager',
  controlsToggle: 'Réglages',
  closePanel: 'Terminé',
};

const DE: GifStudioStrings = {
  ...EN,
  modeImages: 'Bilder',
  modeVideo: 'Video zu GIF',
  addImagesBtn: 'Bilder hinzufügen',
  uploadVideoBtn: 'Video wählen (MP4/WebM/MOV)',
  sampleBtn: 'Beispiel',
  extractVideoBtn: 'Frames extrahieren',
  tabOutput: 'Format & Größe',
  tabMotion: 'Loop & Tempo',
  tabCaptions: 'Texte',
  tabPalette: 'Palette',
  platformPreset: 'Sticker- & Plattform-Presets',
  transparentBg: 'Transparenter Hintergrund',
  targetSizeEngine: 'Zielgrößen-Engine',
  fitsTarget: 'Passt ins Limit',
  loopFinderBtn: 'Nahtlosen Loop finden',
  makeSeamless: 'Übergang glätten',
  boomerangLabel: 'Boomerang',
  reverseLabel: 'Rückwärts',
  addCaptionBtn: 'Text hinzufügen',
  encodeBtn: 'Animation erstellen',
  cancelBtn: 'Abbrechen',
  downloadBtn: 'Herunterladen',
  copyBtn: 'Kopieren',
  copiedBtn: 'Kopiert!',
  shareBtn: 'Teilen',
  controlsToggle: 'Steuerung',
  closePanel: 'Fertig',
};

const PT: GifStudioStrings = {
  ...EN,
  modeImages: 'Imagens',
  modeVideo: 'Vídeo para GIF',
  addImagesBtn: 'Adicionar imagens',
  uploadVideoBtn: 'Escolher vídeo (MP4/WebM/MOV)',
  sampleBtn: 'Exemplo',
  extractVideoBtn: 'Extrair quadros',
  tabOutput: 'Formato e Tamanho',
  tabMotion: 'Loop e Velocidade',
  tabCaptions: 'Legendas',
  tabPalette: 'Paleta',
  transparentBg: 'Fundo transparente',
  loopFinderBtn: 'Encontrar loop perfeito',
  makeSeamless: 'Suavizar loop',
  encodeBtn: 'Gerar animação',
  cancelBtn: 'Cancelar',
  downloadBtn: 'Baixar',
  copyBtn: 'Copiar',
  shareBtn: 'Compartilhar',
  controlsToggle: 'Controles',
  closePanel: 'Concluir',
};

const IT: GifStudioStrings = {
  ...EN,
  modeImages: 'Immagini',
  modeVideo: 'Video in GIF',
  addImagesBtn: 'Aggiungi immagini',
  uploadVideoBtn: 'Scegli video (MP4/WebM/MOV)',
  sampleBtn: 'Esempio',
  extractVideoBtn: 'Estrai fotogrammi',
  tabOutput: 'Formato e Peso',
  tabMotion: 'Loop e Velocità',
  tabCaptions: 'Testi',
  tabPalette: 'Tavolozza',
  transparentBg: 'Sfondo trasparente',
  loopFinderBtn: 'Trova loop fluido',
  encodeBtn: 'Esporta animazione',
  cancelBtn: 'Annulla',
  downloadBtn: 'Scarica',
  copyBtn: 'Copia',
  shareBtn: 'Condividi',
  controlsToggle: 'Controlli',
  closePanel: 'Fatto',
};

const RU: GifStudioStrings = {
  ...EN,
  modeImages: 'Картинки',
  modeVideo: 'Видео в GIF',
  addImagesBtn: 'Добавить фото',
  uploadVideoBtn: 'Выбрать видео (MP4/WebM/MOV)',
  sampleBtn: 'Пример',
  extractVideoBtn: 'Извлечь кадры',
  extractingVideo: 'Извлечение кадров…',
  timelineTitle: 'Таймлайн и кадры',
  playBtn: 'Пуск',
  pauseBtn: 'Пауза',
  tabOutput: 'Формат и вес',
  tabMotion: 'Луп и скорость',
  tabCaptions: 'Титры',
  tabPalette: 'Палитра',
  platformPreset: 'Пресеты стикеров и соцсетей',
  transparentBg: 'Прозрачный фон',
  targetSizeEngine: 'Подбор под целевой размер',
  fitsTarget: 'Вписывается в лимит',
  loopFinderBtn: 'Найти плавный цикл',
  makeSeamless: 'Сгладить стык цикла',
  boomerangLabel: 'Бумеранг',
  reverseLabel: 'Реверс',
  addCaptionBtn: 'Добавить текст',
  ditherToggle: 'Дизеринг Флойда-Стейнберга',
  encodeBtn: 'Создать анимацию',
  cancelBtn: 'Отмена',
  downloadBtn: 'Скачать',
  copyBtn: 'Копировать',
  copiedBtn: 'Скопировано!',
  shareBtn: 'Поделиться',
  controlsToggle: 'Настройки',
  closePanel: 'Готово',
};

const ZH: GifStudioStrings = {
  ...EN,
  modeImages: '多图合成',
  modeVideo: '视频转 GIF',
  addImagesBtn: '添加图片',
  uploadVideoBtn: '选择视频 (MP4/WebM/MOV)',
  sampleBtn: '示例帧',
  extractVideoBtn: '提取视频帧',
  timelineTitle: '时间轴与帧列表',
  playBtn: '播放',
  pauseBtn: '暂停',
  tabOutput: '格式与大小',
  tabMotion: '循环与速度',
  tabCaptions: '字幕贴纸',
  tabPalette: '调色板',
  platformPreset: '平台与表情包预设',
  transparentBg: '透明背景',
  targetSizeEngine: '目标体积自动压缩',
  fitsTarget: '符合体积限制',
  loopFinderBtn: '智能寻找无缝循环',
  makeSeamless: '首尾渐融无缝循环',
  boomerangLabel: '往返循环 (Boomerang)',
  reverseLabel: '倒放',
  addCaptionBtn: '添加字幕 / Meme 文字',
  ditherToggle: 'Floyd-Steinberg 抖动',
  encodeBtn: '生成动画',
  cancelBtn: '取消',
  downloadBtn: '下载',
  copyBtn: '复制图片',
  copiedBtn: '已复制！',
  shareBtn: '分享',
  controlsToggle: '控制面板',
  closePanel: '完成',
};

const JA: GifStudioStrings = {
  ...EN,
  modeImages: '画像から',
  modeVideo: '動画から GIF',
  addImagesBtn: '画像を追加',
  uploadVideoBtn: '動画を選択 (MP4/WebM/MOV)',
  sampleBtn: 'サンプル',
  extractVideoBtn: 'フレーム抽出',
  tabOutput: '形式とサイズ',
  tabMotion: 'ループと速度',
  tabCaptions: 'テキスト',
  tabPalette: 'パレット',
  transparentBg: '透過背景',
  targetSizeEngine: '目標サイズ自動圧縮',
  loopFinderBtn: 'シームレスループ検出',
  makeSeamless: 'フェードで繋ぐ',
  boomerangLabel: 'ブーメラン',
  addCaptionBtn: 'テキスト追加',
  encodeBtn: 'アニメーション作成',
  cancelBtn: 'キャンセル',
  downloadBtn: 'ダウンロード',
  copyBtn: 'コピー',
  shareBtn: '共有',
  controlsToggle: '設定',
  closePanel: '完了',
};

const KO: GifStudioStrings = {
  ...EN,
  modeImages: '이미지',
  modeVideo: '비디오 → GIF',
  addImagesBtn: '이미지 추가',
  uploadVideoBtn: '비디오 선택 (MP4/WebM/MOV)',
  sampleBtn: '샘플',
  extractVideoBtn: '프레임 추출',
  tabOutput: '형식·크기',
  tabMotion: '반복·속도',
  tabCaptions: '자막',
  tabPalette: '팔레트',
  transparentBg: '투명 배경',
  loopFinderBtn: '자연스러운 루프 찾기',
  makeSeamless: '부드럽게 연결',
  boomerangLabel: '부메랑',
  addCaptionBtn: '자막 추가',
  encodeBtn: '애니메이션 생성',
  cancelBtn: '취소',
  downloadBtn: '다운로드',
  copyBtn: '복사',
  shareBtn: '공유',
  controlsToggle: '설정',
  closePanel: '완료',
};

const HI: GifStudioStrings = {
  ...EN,
  modeImages: 'चित्र',
  modeVideo: 'वीडियो से GIF',
  addImagesBtn: 'चित्र जोड़ें',
  uploadVideoBtn: 'वीडियो चुनें (MP4/WebM/MOV)',
  sampleBtn: 'सैंपल',
  extractVideoBtn: 'फ़्रेम निकालें',
  tabOutput: 'फ़ॉर्मेट व आकार',
  tabMotion: 'लूप व गति',
  tabCaptions: 'टेक्स्ट',
  tabPalette: 'रंग पैलेट',
  transparentBg: 'पारदर्शी बैकग्राउंड',
  loopFinderBtn: 'बेहतरीन लूप खोजें',
  boomerangLabel: 'बूमरैंग',
  addCaptionBtn: 'टेक्स्ट जोड़ें',
  encodeBtn: 'एनीमेशन बनाएँ',
  cancelBtn: 'रद्द करें',
  downloadBtn: 'डाउनलोड',
  copyBtn: 'कॉपी करें',
  shareBtn: 'शेयर',
  controlsToggle: 'कंट्रोल',
  closePanel: 'हो गया',
};

const BN: GifStudioStrings = {
  ...EN,
  modeImages: 'ছবি',
  modeVideo: 'ভিডিও থেকে GIF',
  addImagesBtn: 'ছবি যোগ করুন',
  uploadVideoBtn: 'ভিডিও বেছে নিন',
  sampleBtn: 'নমুনা',
  extractVideoBtn: 'ফ্রেম আলাদা করুন',
  tabOutput: 'ফরম্যাট ও সাইজ',
  tabMotion: 'লুপ ও গতি',
  tabCaptions: 'ক্যাপশন',
  tabPalette: 'প্যালেট',
  transparentBg: 'স্বচ্ছ ব্যাকগ্রাউন্ড',
  encodeBtn: 'অ্যানিমেশন তৈরি করুন',
  cancelBtn: 'বাতিল',
  downloadBtn: 'ডাউনলোড',
  copyBtn: 'কপি',
  shareBtn: 'শেয়ার',
  controlsToggle: 'কন্ট্রোল',
  closePanel: 'সম্পন্ন',
};

const TR: GifStudioStrings = {
  ...EN,
  modeImages: 'Görseller',
  modeVideo: 'Videodan GIF',
  addImagesBtn: 'Görsel Ekle',
  uploadVideoBtn: 'Video Seç (MP4/WebM/MOV)',
  sampleBtn: 'Örnek',
  extractVideoBtn: 'Kareleri Çıkar',
  tabOutput: 'Biçim & Boyut',
  tabMotion: 'Döngü & Hız',
  tabCaptions: 'Metin',
  tabPalette: 'Palet',
  transparentBg: 'Şeffaf Arka Plan',
  loopFinderBtn: 'Kusursuz Döngü Bul',
  makeSeamless: 'Yumuşak Geçiş Yap',
  boomerangLabel: 'Bumerang',
  addCaptionBtn: 'Metin Ekle',
  encodeBtn: 'Animasyonu Oluştur',
  cancelBtn: 'İptal',
  downloadBtn: 'İndir',
  copyBtn: 'Kopyala',
  shareBtn: 'Paylaş',
  controlsToggle: 'Kontroller',
  closePanel: 'Tamam',
};

const ID: GifStudioStrings = {
  ...EN,
  modeImages: 'Gambar',
  modeVideo: 'Video ke GIF',
  addImagesBtn: 'Tambah Gambar',
  uploadVideoBtn: 'Pilih Video (MP4/WebM/MOV)',
  sampleBtn: 'Contoh',
  extractVideoBtn: 'Ekstrak Frame',
  tabOutput: 'Format & Ukuran',
  tabMotion: 'Loop & Kecepatan',
  tabCaptions: 'Teks',
  tabPalette: 'Palet',
  transparentBg: 'Latar Transparan',
  loopFinderBtn: 'Cari Loop Mulus',
  boomerangLabel: 'Boomerang',
  addCaptionBtn: 'Tambah Teks',
  encodeBtn: 'Buat Animasi',
  cancelBtn: 'Batal',
  downloadBtn: 'Unduh',
  copyBtn: 'Salin',
  shareBtn: 'Bagikan',
  controlsToggle: 'Kontrol',
  closePanel: 'Selesai',
};

const UR: GifStudioStrings = {
  ...AR,
  modeImages: 'تصاویر',
  modeVideo: 'ویڈیو سے GIF',
  addImagesBtn: 'تصاویر شامل کریں',
  uploadVideoBtn: 'ویڈیو منتخب کریں (MP4/WebM/MOV)',
  sampleBtn: 'نمونہ فریمز',
  extractVideoBtn: 'فریمز نکالیں',
  extractingVideo: 'فریمز نکالے جا رہے ہیں…',
  timelineTitle: 'ٹائم لائن اور فریمز',
  playBtn: 'چلائیں',
  pauseBtn: 'روکیں',
  tabOutput: 'فارمیٹ اور سائز',
  tabMotion: 'لوپ اور رفتار',
  tabCaptions: 'متن اور میمز',
  tabPalette: 'رنگ',
  platformPreset: 'اسٹیکرز اور پلیٹ فارم پری سیٹس',
  transparentBg: 'شفاف پس منظر',
  targetSizeEngine: 'ہدف سائز کمپریشن',
  fitsTarget: 'حد کے مطابق ہے',
  loopFinderBtn: 'بہترین لوپ تلاش کریں',
  makeSeamless: 'ہموار لوپ بنائیں',
  boomerangLabel: 'بومرانگ',
  reverseLabel: 'الٹا چلائیں',
  addCaptionBtn: 'متن شامل کریں',
  encodeBtn: 'اینیمیشن بنائیں',
  cancelBtn: 'منسوخ کریں',
  downloadBtn: 'ڈاؤن لوڈ',
  copyBtn: 'کاپی کریں',
  copiedBtn: 'کاپی ہوگیا!',
  shareBtn: 'شیئر کریں',
  controlsToggle: 'کنٹرولز',
  closePanel: 'مکمل',
};

export const GIF_STUDIO_STRINGS: Record<Language, GifStudioStrings> = {
  ar: AR,
  en: EN,
  es: ES,
  fr: FR,
  de: DE,
  pt: PT,
  it: IT,
  ru: RU,
  zh: ZH,
  ja: JA,
  ko: KO,
  hi: HI,
  bn: BN,
  tr: TR,
  id: ID,
  ur: UR,
};

export function getGifStudioStrings(lang: Language): GifStudioStrings {
  return GIF_STUDIO_STRINGS[lang] ?? EN;
}
