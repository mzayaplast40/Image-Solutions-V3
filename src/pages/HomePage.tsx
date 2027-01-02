import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Captions,
  CheckCircle2,
  Clock,
  Crown,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Image,
  Network,
  Presentation,
  Star,
  Type,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { GlobalDropOverlay } from '../components/home/GlobalDropOverlay.tsx';
import { HeroPrismBackdrop } from '../components/home/HeroPrismBackdrop.tsx';
import { HomeAmbientGlow } from '../components/home/HomeAmbientGlow.tsx';
import { QuickWorkflowsSection } from '../components/home/QuickWorkflowsSection.tsx';
import { TrustImpactStrip } from '../components/home/TrustImpactStrip.tsx';
import { ColorDesignSectionIcon } from '../components/icons/ColorDesignIcons.tsx';
import { SearchBox } from '../components/search/SearchBox.tsx';
import { ToolCard } from '../components/tools/ToolCard.tsx';
import { getToolSeoHref } from '../config/seo-tools-config.ts';
import { AdSlot } from '../components/ads/AdSlot.tsx';
import { getLocalizedSection, isRtlLanguage } from '../i18n/languages.ts';
import { FLAGSHIP_SPOTLIGHT_STRINGS } from '../i18n/pitchDeckStrings.ts';
import { DIAGRAM_STUDIO_SEO_BY_LANG } from '../i18n/diagramStudioStrings.ts';
import { AI_CAPTION_STUDIO_SEO } from '../i18n/aiCaptionStudioStrings.ts';
import {
  getLocalizedCategory,
  getLocalizedTool,
  TOOL_STATUS_LABELS,
} from '../i18n/toolCatalogTranslations.ts';
import { applyPageSeo, buildHomeStructuredData } from '../lib/seo.ts';
import { loadSectionPage, loadToolPage } from '../lib/routePrefetch.ts';
import { SECTIONS, TOOLS } from '../registry/tools.ts';
import type { Language, SectionId } from '../types/tools.ts';
import heroStudioImg from '../assets/images/hero_madymax_studio_1797357889781.jpg';

const SECTION_ICONS = {
  image: Image,
  pdf: FileText,
  file: FolderKanban,
  text: Type,
  excel: FileSpreadsheet,
  'color-design': ColorDesignSectionIcon,
};

const INITIAL_VISIBLE_COUNT = 32;

const FEATURED_TOOL_ORDER = [
  'ai-caption-studio',
  'diagram-studio',
  'pitch-deck-generator',
  'favicon-app-icon-generator',
  'color-blindness-simulator',
  'pdf-assets-extractor',
  'password-generator-analyzer',
  'seo-sitemap-robots-generator',
  'code-formatter-minifier',
  'id-card-a4-merger',
  'email-signature-generator',
  'social-quote-maker',
  'og-preview-generator',
  'video-to-url',
  'ecommerce-product-photo-studio',
  'remove-object',
  'upscale-image',
  'website-image-analyzer',
  'infinite-zoom-animation',
  'droste-effect-generator',
  'video-merger-joiner',
  'convolution-kernel-lab',
  'edge-detection-line-art',
  'excel-to-charts-dashboard',
  'markdown-ascii-table-builder',
  'font-inspector-previewer',
  'pdf-table-splitter-xlsx',
  'device-mockup-studio',
  'smart-image-ocr-docx',
  'receipt-document-scanner',
  'pixel-art-mosaic-studio',
  'video-trimmer-aspect-resizer',
  'screen-audio-webcam-recorder',
  'remove-background',
  'video-to-audio',
  'pro-qr-generator-scanner',
  'barcode-generator-scanner',
  'cv-resume-builder',
  'smart-text-diff-similarity',
  'slug-hashtag-seo-optimizer',
  'bulk-text-list-transformer',
  'excel-sheet-splitter-merger',
  'arabic-name-splitter-normalizer',
  'excel-duplicate-detector-comparator',
  'smart-name-national-id-sorter',
  'seamless-carousel-splitter',
  '3d-ken-burns-motion-photo',
  'resize-image',
  'compress-image',
  'convert-image',
  'ai-image-generator',
  'crop-image',
  'remove-solid-background',
  'images-to-gif-maker',
  'favicon-generator',
  'merge-pdf',
  'compress-pdf',
  'pdf-editor',
  'word-pdf-converter',
  'csv-json-converter',
  'archive-zip-manager',
  'color-contrast-checker',
  'image-color-picker',
  'color-palette-generator',
  'css-gradient-generator',
  'color-wheel-meanings',
  'color-converter-shades',
  'mesh-gradient-glass',
  'color-mixer-matcher',
  'ui-theme-generator',
  'color-replacer-duotone',
  'css-box-shadow-neumorphism',
  'svg-background-pattern',
];

const FEATURED_RANK_MAP = new Map(FEATURED_TOOL_ORDER.map((id, idx) => [id, idx]));

interface FlagshipLangExtras {
  diagramShortDesc: string;
  diagramHighlights: [string, string, string];
  captionHighlights: [string, string, string];
  excelHighlights: [string, string, string];
}

const FLAGSHIP_SUITE_EXTRAS: Record<Language, FlagshipLangExtras> = {
  ar: {
    diagramShortDesc: 'مخططات انسيابية، هياكل تنظيمية، خرائط ذهنية وجانت بالعربية محلياً.',
    diagramHighlights: [
      'تحرير ثنائي بالصياغة النصية Mermaid والسحب والإفلات المباشر',
      'دعم أصيل لاتجاه RTL والخطوط العربية المدمجة بدون خادم',
      'تصدير نقي بصيغ SVG و PNG و PDF عالي الدقة للطباعة',
    ],
    captionHighlights: [
      'تفريغ صوتي محلي عبر Whisper (WebGPU/WASM) لـ 99+ لغة مع دعم العربية',
      'قص الفيديو غير التدميري عبر حذف الكلمات والصمت وكلمات التردد',
      '36 قالباً متحركاً بالخطوط العربية وتصدير MP4 و SRT و ASS و DOCX',
    ],
    excelHighlights: [
      'تنظيف الجداول الذكي، كشف التكرارات وفصل الأعمدة بضغطة واحدة',
      'توليد رسوم بيانية تفاعلية ولوحات مؤشرات فورية من ملفات Excel',
      'استيراد وتصدير XLSX و CSV سريع ومؤمّن داخل المتصفح 100%',
    ],
  },
  en: {
    diagramShortDesc: 'Flowcharts, org charts, mind maps & Gantt timelines locally in browser.',
    diagramHighlights: [
      'Dual-mode Mermaid text & drag-and-drop visual canvas in sync',
      'Native RTL & multilingual typography with zero external requests',
      'Print-ready vector SVG, high-DPI PNG & tiled PDF exports',
    ],
    captionHighlights: [
      'On-device Whisper AI (WebGPU/WASM) across 99+ languages with zero upload',
      'Cut video non-destructively by deleting words, fillers & silent pauses',
      '36 animated caption presets with RTL fonts & MP4/SRT/ASS/DOCX export',
    ],
    excelHighlights: [
      'Smart table cleanup, deduplication & multi-sheet merge/split tools',
      'Instant interactive charts & KPI dashboards from spreadsheets',
      'Fast 100% client-side XLSX & CSV processing with zero uploads',
    ],
  },
  ur: {
    diagramShortDesc: 'فلو چارٹس، تنظیمی ڈھانچے، مائنڈ میپس اور گینٹ ٹائم لائنز براؤزر میں۔',
    diagramHighlights: [
      'Mermaid کوڈ اور ڈریگ اینڈ ڈراپ کینوس کی دوہری ہم آہنگی',
      'مقامی نستعلیق اور RTL سپورٹ بغیر کسی سرور کے',
      'پرنٹ کے لیے SVG، PNG اور PDF میں فوری برآمدگی',
    ],
    captionHighlights: [
      'براؤزر میں Whisper AI ٹرانسکرپشن 99+ زبانوں میں بغیر اپ لوڈ کے',
      'الفاظ، وقفے اور خاموشی حذف کر کے ویڈیو کا نان ڈسٹرکٹیو کٹ',
      '36 اینیمیٹڈ اسٹائلز اور MP4/SRT/ASS/DOCX کی مکمل برآمدگی',
    ],
    excelHighlights: [
      'اسمارٹ ٹیبل کلین اپ، ڈپلیکیٹ کی شناخت اور شیٹ اسپلٹر',
      'ایکسسل ڈیٹا سے فوری چارٹس اور ڈیش بورڈز کی تیاری',
      'براؤزر میں مکمل محفوظ XLSX اور CSV پروسیسنگ',
    ],
  },
  fr: {
    diagramShortDesc: 'Organigrammes, flux, cartes mentales et Gantt en local dans le navigateur.',
    diagramHighlights: [
      'Édition double mode texte Mermaid et canevas visuel synchronisés',
      'Prise en charge native RTL et typographie multilingue locale',
      'Export vectoriel SVG, PNG haute résolution et PDF multipage',
    ],
    captionHighlights: [
      'Transcription locale Whisper AI (WebGPU/WASM) en 99+ langues sans envoi',
      'Montage non destructif par suppression de mots, hésitations et silences',
      '36 styles animés avec polices RTL et export MP4, SRT, ASS et DOCX',
    ],
    excelHighlights: [
      'Nettoyage intelligent, dédoublonnage et fusion de feuilles Excel',
      'Génération instantanée de graphiques et tableaux de bord KPI',
      'Traitement XLSX et CSV 100% local sans envoi de fichiers',
    ],
  },
  es: {
    diagramShortDesc: 'Diagramas de flujo, organigramas, mapas mentales y Gantt en tu navegador.',
    diagramHighlights: [
      'Editor dual sincronizado: sintaxis Mermaid y lienzo visual arrastrable',
      'Soporte nativo RTL y tipografía multilingüe sin conexión',
      'Exportación vectorial SVG, PNG de alta densidad y PDF para imprimir',
    ],
    captionHighlights: [
      'Transcripción local Whisper AI (WebGPU/WASM) en 99+ idiomas sin subir',
      'Corta el video borrando palabras, muletillas y pausas de silencio',
      '36 estilos animados con soporte RTL y exportación MP4, SRT, ASS y DOCX',
    ],
    excelHighlights: [
      'Limpieza inteligente, deduplicación y división de hojas Excel',
      'Gráficos interactivos y paneles KPI al instante desde tus datos',
      'Procesamiento XLSX y CSV 100% privado en el navegador',
    ],
  },
  de: {
    diagramShortDesc: 'Flussdiagramme, Organigramme, Mindmaps & Gantt lokal im Browser.',
    diagramHighlights: [
      'Synchroner Dual-Editor für Mermaid-Code und visuelles Drag-and-Drop',
      'Natives RTL-Layout und lokale Mehrsprachen-Typografie offline',
      'Verlustfreier SVG-, Hi-DPI-PNG- und mehrseitiger PDF-Export',
    ],
    captionHighlights: [
      'Lokale Whisper-KI (WebGPU/WASM) für 99+ Sprachen ohne Server-Upload',
      'Videoschnitt durch Löschen von Wörtern, Füllwörtern und Stille',
      '36 animierte Presets mit RTL-Schriften & MP4/SRT/ASS/DOCX-Export',
    ],
    excelHighlights: [
      'Intelligente Tabellenbereinigung, Duplikatprüfung & Blatt-Split',
      'Interaktive Diagramme und KPI-Dashboards direkt aus Tabellen',
      '100% lokale XLSX- und CSV-Verarbeitung ohne Cloud-Upload',
    ],
  },
  tr: {
    diagramShortDesc: 'Akış şemaları, organizasyon şemaları, zihin haritaları ve Gantt tarayıcıda.',
    diagramHighlights: [
      'Senkronize Mermaid kodu ve sürükle-bırak görsel tuval düzenleme',
      'Sunucusuz yerel RTL yönü ve çok dilli yazı tipi desteği',
      'Baskıya hazır vektör SVG, yüksek DPI PNG ve PDF dışa aktarım',
    ],
    captionHighlights: [
      '99+ dilde sunucusuz yerel Whisper AI (WebGPU/WASM) deşifresi',
      'Kelimeleri ve sessizliği silerek tahribatsız video kesme',
      '36 animasyonlu stil, RTL yazı tipleri ve MP4/SRT/ASS/DOCX çıkışı',
    ],
    excelHighlights: [
      'Akıllı tablo temizleme, yinelenen veri tespiti ve sayfa bölme',
      'Tablolardan anında etkileşimli grafikler ve KPI panoları',
      'Dosya yüklemeden %100 tarayıcı içi XLSX ve CSV işleme',
    ],
  },
  hi: {
    diagramShortDesc: 'फ्लोचार्ट, ऑर्ग चार्ट, माइंड मैप और गैंट टाइमलाइन सीधे ब्राउज़र में।',
    diagramHighlights: [
      'सिंक किए गए Mermaid टेक्स्ट और ड्रैग-एंड-ड्रॉप विज़ुअल कैनवास',
      'बिना सर्वर के मूल RTL और बहुभाषी फ़ॉन्ट सहायता',
      'प्रिंट-तैयार वेक्टर SVG, हाई-DPI PNG और PDF निर्यात',
    ],
    captionHighlights: [
      'बिना अपलोड 99+ भाषाओं में लोकल Whisper AI (WebGPU/WASM) ट्रांसक्रिप्शन',
      'शब्द और साइलेंस हटाकर नॉन-डिस्ट्रक्टिव वीडियो कटिंग',
      '36 एनिमेटेड कैप्शन प्रीसेट और MP4, SRT, ASS व DOCX एक्सपोर्ट',
    ],
    excelHighlights: [
      'स्मार्ट टेबल क्लीनअप, डुप्लिकेट पहचान और शीट स्प्लिट/मर्ज',
      'स्प्रेडशीट से तुरंत इंटरैक्टिव चार्ट और डैशबोर्ड निर्माण',
      'बिना किसी अपलोड के 100% ब्राउज़र-आधारित XLSX और CSV प्रोसेसिंग',
    ],
  },
  bn: {
    diagramShortDesc: 'ফ্লোচার্ট, অর্গ চার্ট, মাইন্ড ম্যাপ ও গ্যান্ট টাইমলাইন সরাসরি ব্রাউজারে।',
    diagramHighlights: [
      'সিঙ্ক করা Mermaid কোড এবং ড্র্যাগ-অ্যান্ড-ড্রপ ভিজ্যুয়াল ক্যানভাস',
      'সার্ভার ছাড়াই নেটিভ RTL ও বহুভাষিক ফন্ট সাপোর্ট',
      'প্রিন্ট-রেডি ভেক্টর SVG, হাই-DPI PNG এবং PDF এক্সপোর্ট',
    ],
    captionHighlights: [
      'আপলোড ছাড়াই ৯৯+ ভাষায় লোকাল Whisper AI (WebGPU/WASM) ট্রান্সক্রিপশন',
      'শব্দ ও নীরব অংশ মুছে নন-ডিস্ট্রাকটিভ ভিডিও কাটিং',
      '৩৬টি অ্যানিমেটেড ক্যাপশন স্টাইল এবং MP4, SRT, ASS ও DOCX এক্সপোর্ট',
    ],
    excelHighlights: [
      'স্মার্ট টেবিল ক্লিনআপ, ডুপ্লিকেট শনাক্তকরণ এবং শিট স্প্লিট/মার্জ',
      'স্প্রেডশিট থেকে তাৎক্ষণিক ইন্টারেক্টিভ চার্ট ও KPI ড্যাশবোর্ড',
      'কোনো আপলোড ছাড়াই ১০০% ব্রাউজারে XLSX ও CSV প্রসেসিং',
    ],
  },
  id: {
    diagramShortDesc: 'Diagram alir, bagan organisasi, peta pikiran & Gantt lokal di browser.',
    diagramHighlights: [
      'Editor ganda tersinkronisasi: teks Mermaid dan kanvas visual',
      'Dukungan RTL bawaan dan tipografi multibahasa tanpa server',
      'Ekspor vektor SVG, PNG resolusi tinggi, dan PDF siap cetak',
    ],
    captionHighlights: [
      'Transkripsi lokal Whisper AI (WebGPU/WASM) 99+ bahasa tanpa unggah',
      'Potong video non-destruktif dengan menghapus kata & jeda sunyi',
      '36 preset animasi teks RTL dan ekspor MP4, SRT, ASS & DOCX',
    ],
    excelHighlights: [
      'Pembersihan tabel cerdas, deteksi duplikat & pemisah sheet',
      'Grafik interaktif dan dasbor KPI instan dari spreadsheet',
      'Pemrosesan XLSX dan CSV 100% lokal tanpa unggah file',
    ],
  },
  pt: {
    diagramShortDesc: 'Fluxogramas, organogramas, mapas mentais e Gantt locais no navegador.',
    diagramHighlights: [
      'Editor duplo sincronizado: código Mermaid e tela visual interativa',
      'Suporte nativo a RTL e tipografia multilíngue totalmente offline',
      'Exportação vetorial em SVG, PNG em alta resolução e PDF',
    ],
    captionHighlights: [
      'Transcrição local Whisper AI (WebGPU/WASM) em 99+ idiomas sem upload',
      'Corte não destrutivo apagando palavras, vícios e pausas',
      '36 estilos animados com suporte RTL e exportação MP4/SRT/ASS/DOCX',
    ],
    excelHighlights: [
      'Limpeza inteligente de tabelas, remoção de duplicatas e divisão',
      'Gráficos interativos e painéis KPI instantâneos de planilhas',
      'Processamento XLSX e CSV 100% local sem enviar arquivos',
    ],
  },
  ru: {
    diagramShortDesc: 'Блок-схемы, оргструктуры, интеллект-карты и диаграммы Ганта в браузере.',
    diagramHighlights: [
      'Синхронный двойной режим: код Mermaid и визуальный холст',
      'Нативная поддержка RTL и встроенных шрифтов без сервера',
      'Экспорт в векторный SVG, четкий PNG и многостраничный PDF',
    ],
    captionHighlights: [
      'Локальная ИИ-транскрибация Whisper (WebGPU/WASM) для 99+ языков',
      'Монтаж видео удалением слов, пауз и тишины без потерь',
      '36 стилей анимации с поддержкой RTL и экспорт MP4/SRT/ASS/DOCX',
    ],
    excelHighlights: [
      'Умная очистка таблиц, поиск дубликатов и разделение листов',
      'Мгновенные интерактивные графики и дашборды из таблиц Excel',
      '100% локальная обработка XLSX и CSV без загрузки в облако',
    ],
  },
  zh: {
    diagramShortDesc: '直接在浏览器本地绘制流程图、组织架构图、思维导图与甘特图。',
    diagramHighlights: [
      'Mermaid 语法与可视化拖拽画布双向实时同步编辑',
      '原生支持 RTL 排版与多语言本地字体，无需联网',
      '支持矢量 SVG、高分 PNG 与分页 PDF 高清导出',
    ],
    captionHighlights: [
      '本地 Whisper AI (WebGPU/WASM) 支持 99+ 语言，无需上传文件',
      '通过删除文字、语气词与静音实现无损视频剪辑',
      '36 种动态字幕模板、RTL 字体及 MP4/SRT/ASS/DOCX 导出',
    ],
    excelHighlights: [
      '智能表格清洗、重复项检测与工作表一键拆分合并',
      '从电子表格即时生成交互式图表与 KPI 仪表盘',
      '100% 浏览器本地安全处理 XLSX 与 CSV，绝不上传文件',
    ],
  },
  ja: {
    diagramShortDesc: 'フロー図・組織図・マインドマップ・ガントチャートをブラウザで完結。',
    diagramHighlights: [
      'Mermaid構文とドラッグ＆ドロップ視覚編集を双方向で即時同期',
      'ネイティブRTLレイアウトと多言語ローカルフォントをオフライン対応',
      '印刷品質のベクターSVG、高解像度PNG、分割PDF書き出し',
    ],
    captionHighlights: [
      'ローカル Whisper AI (WebGPU/WASM) で99以上の言語を送信ゼロ文字起こし',
      '単語・フィラー・無音を消して非破壊で動画を自動カット',
      '36種のアニメーション字幕とRTL対応、MP4/SRT/ASS/DOCX書き出し',
    ],
    excelHighlights: [
      'スマート表クレンジング、重複検出、シート分割・結合を一括実行',
      'スプレッドシートからインタラクティブなグラフとKPIを即生成',
      'サーバー送信なし・100%ブラウザ完結のXLSX・CSV処理',
    ],
  },
  ko: {
    diagramShortDesc: '순서도, 조직도, 마인드맵, 간트 차트를 브라우저에서 로컬로 제작.',
    diagramHighlights: [
      'Mermaid 코드와 드래그 앤 드롭 시각적 캔버스 양방향 실시간 동기화',
      '서버 없이 네이티브 RTL 방향 및 다국어 로컬 글꼴 완벽 지원',
      '인쇄용 벡터 SVG, 고해상도 PNG 및 PDF 내보내기 지원',
    ],
    captionHighlights: [
      '업로드 없는 로컬 Whisper AI (WebGPU/WASM) 99+개 언어 자동 받아쓰기',
      '단어·추임새·무음 구간 삭제로 비파괴 영상 컷 편집',
      '36종 애니메이션 자막, RTL 폰트 및 MP4/SRT/ASS/DOCX 내보내기',
    ],
    excelHighlights: [
      '스마트 표 정리, 중복 데이터 감지 및 시트 분할/병합 기능',
      '스프레드시트에서 인터랙티브 차트와 KPI 대시보드 즉시 생성',
      '파일 업로드 없는 100% 브라우저 기반 XLSX·CSV 안전 처리',
    ],
  },
  it: {
    diagramShortDesc: 'Diagrammi di flusso, organigrammi, mappe mentali e Gantt nel browser.',
    diagramHighlights: [
      'Editor sincronizzato a doppia modalità: sintassi Mermaid e canvas',
      'Supporto nativo RTL e tipografia multilingue senza server',
      'Esportazione vettoriale SVG, PNG ad alta risoluzione e PDF',
    ],
    captionHighlights: [
      'Trascrizione locale Whisper AI (WebGPU/WASM) in 99+ lingue senza upload',
      'Taglio video non distruttivo rimuovendo parole e silenzi dal testo',
      '36 preset animati RTL ed esportazione MP4, SRT, ASS e DOCX',
    ],
    excelHighlights: [
      'Pulizia intelligente tabelle, rimozione duplicati e divisione fogli',
      'Grafici interattivi e dashboard KPI istantanee dai tuoi dati',
      'Elaborazione XLSX e CSV al 100% locale senza caricamenti',
    ],
  },
};

interface HomePageProps {
  forcedLang?: Language;
}

export function HomePage({ forcedLang }: HomePageProps = {}) {
  const {
    lang,
    setLang,
    t,
    ui,
    favoriteToolIds,
    recentToolIds,
    toggleFavorite,
    clearRecentTools,
  } = useApp();
  const [activeDivision, setActiveDivision] = useState<'all' | SectionId>('all');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_VISIBLE_COUNT);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const heroSectionRef = useRef<HTMLElement | null>(null);
  const belowHeroRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (forcedLang && forcedLang !== lang) {
      setLang(forcedLang);
    }
  }, [forcedLang, lang, setLang]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const effectiveLang = forcedLang ?? lang;
    applyPageSeo({
      title: `${ui.brandTitle} — ${ui.heroTitle}`,
      description: ui.heroSubtitle,
      canonicalPath: forcedLang ? `/${forcedLang}` : '/',
      lang: effectiveLang,
      robots: 'index, follow',
      structuredData: buildHomeStructuredData(effectiveLang, window.location.origin, forcedLang),
    });
  }, [forcedLang, lang, ui]);

  const activeTools = useMemo(() => {
    const seen = new Set<string>();
    return TOOLS.filter((tool) => {
      if (tool.status !== 'available' || seen.has(tool.id)) return false;
      seen.add(tool.id);
      return true;
    });
  }, []);
  const {
    imageCount,
    pdfCount,
    fileCount,
    textCount,
    excelCount,
    colorDesignCount,
  } = useMemo(() => {
    const counts = {
      imageCount: 0,
      pdfCount: 0,
      fileCount: 0,
      textCount: 0,
      excelCount: 0,
      colorDesignCount: 0,
    };
    for (const tool of activeTools) {
      if (tool.section === 'image') counts.imageCount += 1;
      else if (tool.section === 'pdf') counts.pdfCount += 1;
      else if (tool.section === 'file') counts.fileCount += 1;
      else if (tool.section === 'text') counts.textCount += 1;
      else if (tool.section === 'excel') counts.excelCount += 1;
      else if (tool.section === 'color-design') counts.colorDesignCount += 1;
    }
    return counts;
  }, [activeTools]);

  const toolById = useMemo(() => new Map(TOOLS.map((tool) => [tool.id, tool])), []);
  const favoriteTools = useMemo(
    () => favoriteToolIds.map((id) => toolById.get(id)).filter((item): item is NonNullable<typeof item> => Boolean(item)),
    [favoriteToolIds, toolById]
  );
  const recentTools = useMemo(
    () => recentToolIds.map((id) => toolById.get(id)).filter((item): item is NonNullable<typeof item> => Boolean(item)),
    [recentToolIds, toolById]
  );

  const divisionTools = useMemo(() => {
    if (activeDivision === 'all') {
      return [...activeTools].sort((a, b) => {
        const ra = FEATURED_RANK_MAP.get(a.id) ?? Number.MAX_SAFE_INTEGER;
        const rb = FEATURED_RANK_MAP.get(b.id) ?? Number.MAX_SAFE_INTEGER;
        return ra - rb;
      });
    }
    return activeTools.filter((tool) => tool.section === activeDivision);
  }, [activeTools, activeDivision]);

  const categories = useMemo(() => {
    const map = new Map<string, { ar: string; en: string }>();
    for (const tool of divisionTools) {
      map.set(tool.categoryEn, { ar: tool.categoryAr, en: tool.categoryEn });
    }
    return Array.from(map.values());
  }, [divisionTools]);

  const filteredTools = useMemo(() => {
    if (activeCategory === 'all') return divisionTools;
    return divisionTools.filter((tool) => tool.categoryEn === activeCategory);
  }, [divisionTools, activeCategory]);

  const visibleTools = useMemo(
    () => filteredTools.slice(0, visibleCount),
    [filteredTools, visibleCount]
  );

  const remainingCount = Math.max(0, filteredTools.length - visibleTools.length);

  const prefixHref = (path: string) => {
    if (!forcedLang) return path;
    return path === '/' ? `/${forcedLang}` : `/${forcedLang}${path}`;
  };

  const ArrowIcon = isRtlLanguage(lang) ? ArrowLeft : ArrowRight;
  const spotlight = FLAGSHIP_SPOTLIGHT_STRINGS[lang] || FLAGSHIP_SPOTLIGHT_STRINGS.en;
  const flagshipExtras = FLAGSHIP_SUITE_EXTRAS[lang] || FLAGSHIP_SUITE_EXTRAS.en;
  const pitchDeckTool = toolById.get('pitch-deck-generator');
  const diagramStudioTool = toolById.get('diagram-studio');
  const aiCaptionTool = toolById.get('ai-caption-studio');
  const excelStudioTool = toolById.get('excel-table-studio');
  const diagramSeo = DIAGRAM_STUDIO_SEO_BY_LANG[lang] ?? DIAGRAM_STUDIO_SEO_BY_LANG.en;
  const captionSeo = AI_CAPTION_STUDIO_SEO[lang] ?? AI_CAPTION_STUDIO_SEO.en;

  const flagshipCards = useMemo(() => {
    const cards: Array<{
      id: string;
      tool: NonNullable<typeof pitchDeckTool>;
      badge: string;
      title: string;
      description: string;
      highlights: readonly string[];
      formats: readonly string[];
      Icon: typeof Presentation;
      cardToneClass: string;
      iconWrapClass: string;
      badgeClass: string;
      checkClass: string;
      pillClass: string;
      ctaClass: string;
    }> = [];

    if (pitchDeckTool) {
      cards.push({
        id: pitchDeckTool.id,
        tool: pitchDeckTool,
        badge: spotlight.newProBadge,
        title: spotlight.pitchDeckTitle,
        description: spotlight.pitchDeckDesc,
        highlights: spotlight.pitchDeckHighlights.slice(0, 3),
        formats: ['PPTX', 'PDF', 'RTL'],
        Icon: Presentation,
        cardToneClass:
          'border-amber-500/35 bg-gradient-to-br from-[#0B0F19]/95 via-[#141A29]/95 to-[#24190B]/95 hover:border-amber-400/75 hover:shadow-[0_18px_46px_-18px_rgba(245,158,11,0.34)]',
        iconWrapClass: 'border-amber-400/35 bg-amber-400/15 text-amber-300',
        badgeClass: 'border-amber-400/45 bg-amber-400/15 text-amber-300',
        checkClass: 'text-amber-400',
        pillClass: 'border-amber-300/20 bg-amber-400/10 text-amber-100',
        ctaClass: 'bg-amber-400 text-slate-950 group-hover:bg-amber-300',
      });
    }

    if (diagramStudioTool) {
      cards.push({
        id: diagramStudioTool.id,
        tool: diagramStudioTool,
        badge: spotlight.newProBadge,
        title: diagramSeo.name,
        description: flagshipExtras.diagramShortDesc,
        highlights: flagshipExtras.diagramHighlights,
        formats: ['SVG', 'PNG', 'PDF'],
        Icon: Network,
        cardToneClass:
          'border-violet-500/35 bg-gradient-to-br from-[#0B0F19]/95 via-[#14142B]/95 to-[#211136]/95 hover:border-violet-400/75 hover:shadow-[0_18px_46px_-18px_rgba(139,92,246,0.36)]',
        iconWrapClass: 'border-violet-400/35 bg-violet-500/20 text-violet-300',
        badgeClass: 'border-violet-400/45 bg-violet-500/20 text-violet-300',
        checkClass: 'text-violet-400',
        pillClass: 'border-violet-300/20 bg-violet-500/15 text-violet-100',
        ctaClass: 'bg-violet-500 text-white group-hover:bg-violet-400',
      });
    }

    if (aiCaptionTool) {
      cards.push({
        id: aiCaptionTool.id,
        tool: aiCaptionTool,
        badge: spotlight.newProBadge,
        title: captionSeo.h1,
        description: captionSeo.shortDesc,
        highlights: flagshipExtras.captionHighlights,
        formats: ['MP4', 'SRT', 'RTL'],
        Icon: Captions,
        cardToneClass:
          'border-sky-500/35 bg-gradient-to-br from-[#0B0F19]/95 via-[#101C2D]/95 to-[#0A2033]/95 hover:border-sky-400/75 hover:shadow-[0_18px_46px_-18px_rgba(56,189,248,0.34)]',
        iconWrapClass: 'border-sky-400/35 bg-sky-500/15 text-sky-300',
        badgeClass: 'border-sky-400/40 bg-sky-500/15 text-sky-300',
        checkClass: 'text-sky-400',
        pillClass: 'border-sky-300/20 bg-sky-500/15 text-sky-100',
        ctaClass: 'bg-sky-400 text-slate-950 group-hover:bg-sky-300',
      });
    }

    if (excelStudioTool) {
      cards.push({
        id: excelStudioTool.id,
        tool: excelStudioTool,
        badge: spotlight.proBadge,
        title: spotlight.excelSuiteTitle,
        description: spotlight.excelSuiteDesc,
        highlights: flagshipExtras.excelHighlights,
        formats: ['XLSX', 'CSV', 'CHARTS'],
        Icon: FileSpreadsheet,
        cardToneClass:
          'border-emerald-500/35 bg-gradient-to-br from-[#0B0F19]/95 via-[#0F1E22]/95 to-[#0A251D]/95 hover:border-emerald-400/75 hover:shadow-[0_18px_46px_-18px_rgba(16,185,129,0.32)]',
        iconWrapClass: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300',
        badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
        checkClass: 'text-emerald-400',
        pillClass: 'border-emerald-300/20 bg-emerald-500/15 text-emerald-100',
        ctaClass: 'bg-emerald-400 text-slate-950 group-hover:bg-emerald-300',
      });
    }

    return cards;
  }, [
    pitchDeckTool,
    diagramStudioTool,
    aiCaptionTool,
    excelStudioTool,
    spotlight,
    diagramSeo.name,
    captionSeo.h1,
    captionSeo.shortDesc,
    flagshipExtras,
  ]);

  return (
    <div>
      <GlobalDropOverlay forcedLang={forcedLang} />
      {/* Hero Section */}
      <section
        ref={heroSectionRef}
        className="hero-surface relative isolate overflow-hidden border-b border-[var(--border-subtle)]"
      >
        <HeroPrismBackdrop hostRef={heroSectionRef} />
        <div className="relative z-10 mx-auto max-w-[1280px] px-4 py-10 md:px-8 md:py-14">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
            <div className="flex flex-col justify-center lg:col-span-7">
              <p className="text-sm font-semibold text-[var(--accent-text)]">
                {ui.heroEyebrow}
              </p>
              <h1
                className="mt-3 font-bold tracking-tight text-[var(--text-primary)]"
                style={{ fontSize: 'clamp(2.1rem, 4vw, 3.5rem)', lineHeight: 1.15, textWrap: 'balance' }}
              >
                {ui.heroTitle}
              </h1>
              <p className="mt-4 max-w-2xl text-base md:text-lg leading-relaxed text-[var(--text-secondary)]">
                {ui.heroSubtitle}
              </p>

              {/* Global Search Engine */}
              <div className="mt-7 max-w-2xl">
                <SearchBox />
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-4">
                <Link
                  to={forcedLang ? `/${forcedLang}/resize-image` : '/resize-image'}
                  onPointerEnter={() => { void loadToolPage(); }}
                  onFocus={() => { void loadToolPage(); }}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-lg brand-gradient px-6 py-2.5 text-sm font-bold text-white hover:opacity-90"
                >
                  <span>{ui.heroPrimaryCta}</span>
                  <ArrowIcon className="h-4 w-4" />
                </Link>
                <Link
                  to={forcedLang ? `/${forcedLang}/ai-image-generator` : '/ai-image-generator'}
                  onPointerEnter={() => { void loadToolPage(); }}
                  onFocus={() => { void loadToolPage(); }}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                >
                  <span>{ui.heroSecondaryCta}</span>
                </Link>
              </div>
            </div>

            {/* Hero Media Frame */}
            <div className="lg:col-span-5">
              <div className="relative w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card-contrast)] shadow-[0_12px_32px_-18px_rgba(0,0,0,0.22)] aspect-[4/3] sm:aspect-[16/10] lg:aspect-[5/4.6] min-h-[280px] sm:min-h-[340px] lg:min-h-[420px]">
                {!heroImgFailed ? (
                  <img
                    src={heroStudioImg}
                    alt={t('استوديو معالجة الصور والأدوات في Image Solutions – حلول الصور', 'Image Solutions digital media workspace')}
                    fetchPriority="high"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="h-full w-full object-cover object-center"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center p-8 text-center">
                    <p className="text-lg font-bold text-[var(--text-primary)]">{ui.brandTitle}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Below-Hero Sections with Soft Mouse-Tracking Ambient Backlight Glow */}
      <div ref={belowHeroRef} className="home-ambient-zone relative isolate overflow-hidden">
        <HomeAmbientGlow hostRef={belowHeroRef} />
        <div className="relative z-10">
      {/* Verified Platform Trust Strip & Local Activity Counter */}
      <TrustImpactStrip />

      {/* Compact Favorites & Recently Used Shelves */}
      {(favoriteTools.length > 0 || recentTools.length > 0) && (
        <section className="mx-auto max-w-[1280px] px-4 pt-10 md:px-8">
          <div
            className={`grid grid-cols-1 gap-4 ${
              favoriteTools.length > 0 && recentTools.length > 0 ? 'lg:grid-cols-2' : ''
            }`}
          >
            {favoriteTools.length > 0 && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="inline-flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                    <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                    <span>{ui.favorites}</span>
                    <span className="font-mono-tabular text-xs font-semibold text-[var(--text-secondary)]">
                      ({favoriteTools.length})
                    </span>
                  </h2>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {favoriteTools.map((tool) => {
                    const localizedTool = getLocalizedTool(tool, lang);
                    const SecIcon = SECTION_ICONS[tool.section];
                    return (
                    <div
                      key={tool.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] ps-2 pe-1 py-1 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--btn-primary)]"
                    >
                      {tool.section === 'color-design' ? (
                        <ColorDesignSectionIcon className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <SecIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
                      )}
                      <Link
                        to={getToolSeoHref(tool, forcedLang)}
                        className="transition-colors hover:text-[var(--nav-hover-gold)]"
                      >
                        {localizedTool.name}
                      </Link>
                      <button
                        type="button"
                        onClick={() => toggleFavorite(tool.id)}
                        aria-label={TOOL_STATUS_LABELS[lang].favRemoveAria(localizedTool.name)}
                        className="rounded p-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-amber-400 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                    );
                  })}
                </div>
              </div>
            )}

            {recentTools.length > 0 && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="inline-flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                    <Clock className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                    <span>{ui.recentlyUsed}</span>
                  </h2>
                  <button
                    type="button"
                    onClick={clearRecentTools}
                    className="text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline cursor-pointer"
                  >
                    {ui.clearHistory}
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {recentTools.map((tool) => {
                    const SecIcon = SECTION_ICONS[tool.section];
                    return (
                      <Link
                        key={tool.id}
                        to={getToolSeoHref(tool, forcedLang)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--nav-hover-gold)]/60 hover:text-[var(--nav-hover-gold)]"
                      >
                        {tool.section === 'color-design' ? (
                          <ColorDesignSectionIcon className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <SecIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
                        )}
                        <span>{getLocalizedTool(tool, lang).name}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Flagship Enterprise Suites Spotlight */}
      {flagshipCards.length > 0 && (
        <section
          aria-labelledby="flagship-suites-heading"
          className="mx-auto max-w-[1280px] px-4 pt-12 md:px-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--nav-hover-gold)]">
                <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{spotlight.badge}</span>
              </p>
              <h2
                id="flagship-suites-heading"
                className="mt-1 text-2xl font-bold text-[var(--text-primary)] md:text-3xl"
              >
                {spotlight.sectionTitle}
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)] md:text-base">
                {spotlight.sectionSubtitle}
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 sm:auto-rows-fr">
            {flagshipCards.map((card) => {
              const Icon = card.Icon;
              return (
                <Link
                  key={card.id}
                  to={getToolSeoHref(card.tool, forcedLang)}
                  onPointerEnter={() => { void loadToolPage(); }}
                  onFocus={() => { void loadToolPage(); }}
                  onPointerMove={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    const x = event.clientX - rect.left;
                    const y = event.clientY - rect.top;
                    event.currentTarget.style.setProperty('--card-mx', `${x.toFixed(1)}px`);
                    event.currentTarget.style.setProperty('--card-my', `${y.toFixed(1)}px`);
                  }}
                  className={`section-card-glow group relative flex h-full flex-col overflow-hidden rounded-2xl border p-6 sm:p-7 text-slate-50 shadow-lg backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 ${card.cardToneClass}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${card.iconWrapClass}`}>
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <span className={`rounded-lg border px-3 py-1 font-mono text-[11px] font-extrabold tracking-wider ${card.badgeClass}`}>
                        {card.badge}
                      </span>
                    </div>

                    <h3 className="mt-5 text-lg font-bold tracking-tight text-white sm:text-xl">
                      {card.title}
                    </h3>
                    <p
                      title={card.description}
                      className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-300 sm:text-sm"
                    >
                      {card.description}
                    </p>

                    <ul className="mt-5 space-y-2.5">
                      {card.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2.5 text-xs font-medium text-slate-200/95 sm:text-sm">
                          <CheckCircle2 className={`mt-0.5 h-4 w-4 shrink-0 ${card.checkClass}`} aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-auto pt-6">
                    <div className="flex flex-col gap-3.5 border-t border-white/10 pt-4">
                      <div className="flex flex-wrap items-center justify-start gap-1.5">
                        {card.formats.map((fmt) => (
                          <span
                            key={fmt}
                            dir="ltr"
                            className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider ${card.pillClass}`}
                          >
                            {fmt}
                          </span>
                        ))}
                      </div>

                      <span className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition sm:text-sm ${card.ctaClass}`}>
                        <span>{spotlight.launchCta}</span>
                        <ArrowIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* One-Click Ready Workflows powered by Smart Tool Chaining */}
      <QuickWorkflowsSection forcedLang={forcedLang} />

      {/* Five Main Platform Sections */}
      <section className="mx-auto max-w-[1280px] px-4 pt-14 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold text-[var(--text-primary)]">
              {ui.divisionsHeading}
            </h2>
            <p className="mt-2 text-base text-[var(--text-secondary)]">
              {ui.divisionsSubheading}
            </p>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {SECTIONS.map((sec, index) => {
            const Icon = SECTION_ICONS[sec.id];
            const isColorDesign = sec.id === 'color-design';
            const secLocalized = getLocalizedSection(sec, lang);
            return (
              <Link
                key={sec.id}
                to={prefixHref(`/sections/${sec.id}`)}
                onPointerEnter={() => { void loadSectionPage(); }}
                onFocus={() => { void loadSectionPage(); }}
                onPointerMove={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  const x = event.clientX - rect.left;
                  const y = event.clientY - rect.top;
                  event.currentTarget.style.setProperty('--card-mx', `${x.toFixed(1)}px`);
                  event.currentTarget.style.setProperty('--card-my', `${y.toFixed(1)}px`);
                }}
                className="section-card-glow group flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:border-[var(--btn-primary)]/45 hover:bg-[var(--bg-elevated)]"
              >
                <div>
                  <div className="flex items-center justify-between">
                    {isColorDesign ? (
                      <ColorDesignSectionIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--purple-panel)] text-[var(--accent-text)]">
                        <Icon className="h-5 w-5" />
                      </div>
                    )}
                    <span className="font-mono-tabular text-xs font-bold text-[var(--text-secondary)]">
                      0{index + 1}
                    </span>
                  </div>

                  <div className="mt-4 text-xs font-semibold text-[var(--accent-text)]">
                    {secLocalized.stageLabel ?? t(sec.stageLabelAr, sec.stageLabelEn)}
                  </div>

                  <h3 className="mt-1.5 text-xl font-bold text-[var(--text-primary)]">
                    {secLocalized.name}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {secLocalized.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center gap-2 text-sm font-bold text-[var(--accent-text)]">
                  <span>{ui.exploreDivision}</span>
                  <ArrowIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* AdSense-Ready Slot between divisions and tools catalog (renders nothing while ADS_ENABLED is false) */}
      <AdSlot
        slotName="homeBetweenSections"
        format="horizontal"
        className="max-w-[1280px] px-4 pt-12 md:px-8"
      />

      {/* Active Platform Solutions Catalog (Featured 12 + Filter & Show More) */}
      <section
        id="tools-catalog"
        className="mx-auto max-w-[1280px] px-4 pt-16 md:px-8"
        style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 720px' }}
      >
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold text-[var(--text-primary)]">
              {activeDivision === 'all' && activeCategory === 'all' && visibleCount === INITIAL_VISIBLE_COUNT
                ? ui.catalogTitle(activeTools.length)
                : ui.catalogTitle(filteredTools.length)}
            </h2>
            <p className="mt-2 text-base text-[var(--text-secondary)]">
              {ui.catalogSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: ui.allLabel(activeTools.length) },
                { id: 'image', label: `${ui.navImage} (${imageCount})` },
                { id: 'pdf', label: `${ui.navPdf} (${pdfCount})` },
                { id: 'file', label: `${ui.navFiles} (${fileCount})` },
                { id: 'text', label: `${ui.navText} (${textCount})` },
                { id: 'excel', label: `${ui.navExcel} (${excelCount})` },
                { id: 'color-design', label: `${ui.navColors} (${colorDesignCount})` },
              ] as const
            ).map((div) => (
              <button
                key={div.id}
                type="button"
                onClick={() => {
                  setActiveDivision(div.id);
                  setActiveCategory('all');
                  setVisibleCount(INITIAL_VISIBLE_COUNT);
                }}
                className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  activeDivision === div.id
                    ? 'brand-gradient text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                {div.label}
              </button>
            ))}
          </div>
        </div>

        {categories.length > 1 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveCategory('all');
                setVisibleCount(INITIAL_VISIBLE_COUNT);
              }}
              className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                activeCategory === 'all'
                  ? 'bg-[var(--btn-primary)] text-white'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              {ui.allCategories}
            </button>
            {categories.map((cat) => (
              <button
                key={cat.en}
                type="button"
                onClick={() => {
                  setActiveCategory(cat.en);
                  setVisibleCount(INITIAL_VISIBLE_COUNT);
                }}
                className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  activeCategory === cat.en
                    ? 'bg-[var(--btn-primary)] text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                {getLocalizedCategory(cat.ar, cat.en, lang)}
              </button>
            ))}
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleTools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} langPrefix={forcedLang} />
          ))}
        </div>

        {/* Pagination / Show More Controls */}
        {filteredTools.length > INITIAL_VISIBLE_COUNT && (
          <div className="mt-8 flex flex-col items-center gap-3">
            <p className="font-mono-tabular text-xs text-[var(--text-secondary)]">
              {ui.showingCount(visibleTools.length, filteredTools.length)}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {remainingCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setVisibleCount((prev) =>
                      Math.min(filteredTools.length, prev + INITIAL_VISIBLE_COUNT)
                    )
                  }
                  className="inline-flex min-h-[42px] items-center justify-center rounded-lg brand-gradient px-6 py-2 text-sm font-bold text-white transition-opacity hover:opacity-90"
                >
                  {ui.showMore(Math.min(remainingCount, INITIAL_VISIBLE_COUNT))}
                </button>
              )}
              {visibleCount > INITIAL_VISIBLE_COUNT && (
                <button
                  type="button"
                  onClick={() => setVisibleCount(INITIAL_VISIBLE_COUNT)}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-2 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                >
                  {ui.showLess}
                </button>
              )}
            </div>
          </div>
        )}
      </section>
        </div>
      </div>
    </div>
  );
}
