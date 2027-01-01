import type { SeoToolConfigEntry } from './seo-tools-config.ts';

export const SEO_STAGE4_CONFIG: Record<string, SeoToolConfigEntry> = {
  'excel-to-charts-dashboard': {
    slug: 'excel-to-charts-dashboard',
    category: 'excel',
    toolId: 'excel-to-charts-dashboard',
    relatedSlugs: ['excel-table-studio', 'excel-sheet-splitter-merger', 'csv-to-json'],
    ar: {
      name: 'محول جداول Excel إلى رسوم بيانية تفاعلية',
      title: 'تحويل Excel وCSV إلى رسوم بيانية تفاعلية وتصدير PNG/SVG مجاناً | حلول الصور',
      description:
        'ارفع ملف Excel أو CSV، اختر الأعمدة وطريقة التجميع (مجموع/متوسط/عدد)، وأنشئ رسوماً بيانية احترافية (أعمدة، خطوط، مساحة، دائري) مع تصدير PNG وSVG عالي الدقة محلياً 100%.',
      keywords: [
        'تحويل excel الى رسم بياني',
        'انشاء رسوم بيانية اون لاين',
        'تحويل csv الى شارت png svg',
        'لوحة بيانات تفاعلية من اكسيل',
        'excel to chart generator مجاني',
      ],
      h1: 'محول جداول Excel وCSV إلى رسوم بيانية تفاعلية ولوحة بيانات',
      intro:
        'حوّل بيانات جداول Excel وCSV مباشرة إلى رسوم بيانية أنيقة جاهزة للتقارير والعروض التقديمية بـ 5 أنماط احترافية و6 لوحات ألوان وتجميع تلقائي وتصدير PNG/SVG عالي الدقة — محلياً 100% داخل المتصفح.',
      steps: [
        'ارفع ملف Excel (.xlsx) أو CSV من جهازك أو اضغط «بيانات تجريبية» للمعاينة الفورية.',
        'اختر نوع الرسم البياني (أعمدة، أفقي، خطوط، مساحة، دائري) وحدد عمود التسميات والأعمدة الرقمية وطريقة التجميع.',
        'خصّص العنوان والألوان والخلفية الداكنة/الفاتحة ثم نزّل الصورة بصيغة PNG عالية الدقة أو SVG متجهي.',
      ],
      faqs: [
        {
          question: 'ما أنواع الرسوم البيانية المدعومة في الأداة؟',
          answer:
            'تدعم الأداة 5 أنماط احترافية: أعمدة رأسية (Bar)، أعمدة أفقية (Horizontal Bar)، خطوط (Line)، مساحة (Area)، ورسم دائري مجوّف (Donut).',
        },
        {
          question: 'هل يمكنني تصدير الرسم البياني بجودة عالية للطباعة والعروض؟',
          answer:
            'نعم، يمكنك التصدير بصيغة PNG عالية الدقة (1800×1020) أو SVG متجهي قابل للتكبير إلى أي مقاس دون فقدان الحدة.',
        },
        {
          question: 'هل تُرفع ملفات Excel المالية الخاصة بي إلى خادم خارجي؟',
          answer:
            'لا إطلاقاً، تتم قراءة ملف Excel وتحليل الأعمدة وتوليد الرسم البياني وتصديره محلياً 100% داخل ذاكرة متصفحك.',
        },
      ],
    },
    en: {
      name: 'Excel to Interactive Charts & Dashboard',
      title: 'Excel & CSV to Charts Generator Online Free — Export HD PNG & SVG | Image Solutions',
      description:
        'Upload Excel (.xlsx) or CSV files, pick columns and aggregations (Sum/Avg/Count), and build customizable Bar, Line, Area & Donut charts exported as HD PNG or Vector SVG — 100% local.',
      keywords: [
        'excel to chart generator online',
        'csv to graph svg png free',
        'interactive excel dashboard maker',
        'bar line donut chart builder',
        'browser local spreadsheet charts',
      ],
      h1: 'Excel & CSV to Interactive Charts & Presentation Dashboard',
      intro:
        'Turn spreadsheet data into presentation-ready charts in seconds with 5 chart types, 6 designer color themes, automatic Sum/Avg/Count aggregation, and crisp HD PNG or Vector SVG export — 100% client-side.',
      steps: [
        'Upload an Excel (.xlsx) or CSV spreadsheet, or click Sample Data to preview immediately.',
        'Select your chart type, label column (X-axis), numeric series columns, and aggregation method.',
        'Customize title, theme palette, canvas mode, and download HD PNG or scalable Vector SVG.',
      ],
      faqs: [
        {
          question: 'Which chart types are supported?',
          answer:
            'You can switch instantly between Vertical Bar, Horizontal Bar, Line, Area, and Donut charts using the same dataset.',
        },
        {
          question: 'Can I export vector SVG and high-resolution PNG?',
          answer:
            'Yes—download crisp 1800×1020 PNG images for slides or infinitely scalable SVG markup for reports and web embeds.',
        },
        {
          question: 'Are my spreadsheets uploaded to a server?',
          answer:
            'Never. Parsing, aggregation, SVG rendering, and PNG rasterization execute 100% locally in your browser.',
        },
      ],
    },
  },

  'markdown-ascii-table-builder': {
    slug: 'markdown-ascii-table-builder',
    category: 'text',
    toolId: 'markdown-ascii-table-builder',
    relatedSlugs: ['live-markdown-editor', 'csv-to-json', 'excel-table-studio'],
    ar: {
      name: 'مُنشئ ومُنسّق الجداول والمخططات النصية',
      title: 'مُنشئ جداول Markdown وHTML وCSV وASCII وUnicode مع استيراد Excel | حلول الصور',
      description:
        'محرر بصري لإنشاء وتنسيق الجداول وتحويلها فوراً بين Markdown وHTML وCSV وJSON وASCII وUnicode مع التحكم بالمحاذاة والاستيراد المباشر من Excel محلياً 100%.',
      keywords: [
        'منشئ جداول markdown اون لاين',
        'محول جداول ascii unicode',
        'تحويل excel الى جدول markdown',
        'مولد جداول html csv json',
        'markdown table generator مجاني',
      ],
      h1: 'مُنشئ ومُنسّق الجداول النصية: Markdown وHTML وCSV وASCII وUnicode',
      intro:
        'صمّم جداولك بصرياً أو استوردها مباشرة من ملفات Excel/CSV أو اللصق النصي، وحوّلها في الوقت الفعلي إلى 6 صيغ جاهزة للتوثيق والبرمجة والملاحظات مع محاذاة مستقلة لكل عمود.',
      steps: [
        'عدّل الخلايا مباشرة في المحرر البصري أو استورد ملف Excel/CSV أو الصق جدولاً نصياً.',
        'تحكّم بمحاذاة كل عمود (يسار/وسط/يمين) وأضف أو احذف الصفوف والأعمدة بحرية.',
        'اختر الصيغة المطلوبة (Markdown، HTML، CSV، ASCII، Unicode، JSON) وانسخ الكود أو نزّل الملف.',
      ],
      faqs: [
        {
          question: 'ما هي الصيغ التي يولّدها منشئ الجداول؟',
          answer:
            'يدعم التوليد الفوري لـ Markdown وHTML وCSV وJSON وجداول ASCII الكلاسيكية وجداول إطارات Unicode الجمالية.',
        },
        {
          question: 'هل يمكنني استيراد جدول من Excel أو لصق بيانات من Google Sheets؟',
          answer:
            'نعم، يمكنك رفع ملف .xlsx أو .csv مباشرة أو استخدام زر «لصق جدول نصي» لتحويل بيانات CSV أو TSV أو Markdown.',
        },
        {
          question: 'هل تُحفظ أو تُرفع بيانات الجدول إلى أي جهة خارجية؟',
          answer:
            'لا، يعمل المحرر البصري وجميع محولات الصيغ محلياً 100% داخل متصفحك دون اتصال بالخادم.',
        },
      ],
    },
    en: {
      name: 'Markdown & ASCII Table Builder',
      title: 'Markdown, HTML, CSV & ASCII Table Generator Online Free | Image Solutions',
      description:
        'Visual table editor converting live between Markdown, HTML, CSV, JSON, ASCII & Unicode box tables with per-column alignment and direct Excel/CSV import — 100% local.',
      keywords: [
        'markdown table generator online',
        'ascii unicode table builder',
        'excel to markdown table converter',
        'visual html csv table editor',
        'free table formatter tool',
      ],
      h1: 'Visual Markdown, HTML, CSV, ASCII & Unicode Table Builder',
      intro:
        'Build and format clean documentation tables visually, import directly from Excel/CSV or pasted text, toggle column alignment, and export instantaneously across 6 code-ready formats.',
      steps: [
        'Edit cells directly in the grid, import an Excel/CSV file, or paste CSV/TSV/Markdown text.',
        'Add or delete rows and columns and cycle each column alignment (left, center, right).',
        'Pick your output format (Markdown, HTML, CSV, ASCII, Unicode, JSON) to copy or download.',
      ],
      faqs: [
        {
          question: 'Which output formats are supported?',
          answer:
            'Instant live conversion between Markdown, HTML, CSV, JSON, classic ASCII tables, and Unicode box-drawing tables.',
        },
        {
          question: 'Can I import an existing Excel sheet or pasted table?',
          answer:
            'Yes—import .xlsx/.csv files directly or paste raw CSV, TSV, or Markdown table text to populate the visual grid.',
        },
        {
          question: 'Is all table conversion done locally?',
          answer:
            'Yes, 100% client-side in your browser with zero server uploads.',
        },
      ],
    },
  },

  'font-inspector-previewer': {
    slug: 'font-inspector-previewer',
    category: 'files',
    toolId: 'font-inspector-previewer',
    relatedSlugs: ['file-metadata-inspector', 'file-hash-compare', 'yaml-xml-converter'],
    ar: {
      name: 'فاحص ومُحلّل خطوط الويب (@font-face)',
      title: 'فاحص ومُحلّل خطوط الويب TTF وOTF وWOFF وWOFF2 وتوليد @font-face CSS | حلول الصور',
      description:
        'ارفع ملفات الخطوط (TTF, OTF, WOFF, WOFF2) لمعاينتها فوراً بنصوص عربية وإنجليزية مخصصة، فحص الأوزان والجداول وعدد الرموز، وتوليد كود @font-face جاهز لـ CSS محلياً 100%.',
      keywords: [
        'فاحص خطوط الويب',
        'معاينة ملفات ttf otf woff2',
        'توليد كود font-face css',
        'تحليل اوزان الخطوط والرموز',
        'web font inspector previewer مجاني',
      ],
      h1: 'فاحص ومُحلّل خطوط الويب: معاينة حية وتوليد كود @font-face CSS',
      intro:
        'اختبر ملفات خطوطك محلياً قبل إضافتها إلى موقعك أو مشروعك: عاين النصوص العربية والإنجليزية بتحكم دقيق في الحجم والارتفاع والوزن والتباعد، اقرأ جداول SFNT وعدد الرموز، وانسخ كود @font-face جاهزاً.',
      steps: [
        'اسحب أو اختر ملف خط (.ttf أو .otf أو .woff أو .woff2) من جهازك ليُحمّل محلياً في الذاكرة.',
        'جرّب قوالب النصوص العربية والإنجليزية والمزدوجة وعدّل الحجم وارتفاع السطر والتباعد والوزن واتجاه RTL.',
        'اطّلع على معلومات SFNT وجدول الرموز ثم انسخ أو نزّل كود @font-face CSS بصيغة مسار أو Base64.',
      ],
      faqs: [
        {
          question: 'ما صيغ الخطوط المدعومة في الفاحص؟',
          answer:
            'يدعم الفاحص ملفات TTF وOTF وWOFF وWOFF2 مباشرة عبر واجهة FontFace المدمجة في المتصفح.',
        },
        {
          question: 'هل يمكنني تضمين الخط داخل كود CSS مباشرة؟',
          answer:
            'نعم، فعّل خيار «تضمين الخط داخل CSS (Base64)» لتوليد كود @font-face مكتفٍ ذاتياً بصيغة Data URI.',
        },
        {
          question: 'هل تُرفع ملفات الخطوط المرخصة إلى خادم خارجي؟',
          answer:
            'لا مطلقاً، تُقرأ ملفات الخطوط وتُفحص وتُعرض محلياً 100% داخل متصفحك لحماية تراخيصك.',
        },
      ],
    },
    en: {
      name: 'Web Font Inspector & Previewer',
      title: 'Web Font Inspector & Previewer Online — TTF, OTF, WOFF2 & @font-face CSS | Image Solutions',
      description:
        'Upload TTF, OTF, WOFF & WOFF2 font files to preview Arabic/English text live, inspect SFNT weights & glyph counts, and generate ready @font-face CSS locally.',
      keywords: [
        'web font inspector online',
        'woff2 ttf otf previewer',
        'font face css generator',
        'sfnt metadata glyph viewer',
        'local font testing tool',
      ],
      h1: 'Web Font Inspector, Live Previewer & @font-face CSS Generator',
      intro:
        'Inspect local TTF, OTF, WOFF, and WOFF2 binaries safely before deploying them: test Arabic and English typography live, inspect SFNT tables and glyph metrics, and copy ready @font-face CSS rules.',
      steps: [
        'Drop or select a .ttf, .otf, .woff, or .woff2 font file from your device.',
        'Preview Arabic, English, Mixed, Numbers, or custom text with size, line-height, tracking, weight, and RTL controls.',
        'Review SFNT metadata and copy or download the ready @font-face CSS (hosted path or Base64 inline).',
      ],
      faqs: [
        {
          question: 'Which font formats can I inspect?',
          answer:
            'TTF, OTF, WOFF, and WOFF2 are all supported via native browser FontFace loading and binary header detection.',
        },
        {
          question: 'Can I generate self-contained Base64 @font-face CSS?',
          answer:
            'Yes—toggle Inline as Base64 Data URI to embed the font directly inside your generated stylesheet.',
        },
        {
          question: 'Are my licensed font files uploaded?',
          answer:
            'Never. Every inspection, preview, and CSS generation step stays 100% inside your local browser.',
        },
      ],
    },
  },

  'pdf-table-splitter-xlsx': {
    slug: 'pdf-table-splitter-xlsx',
    category: 'pdf',
    toolId: 'pdf-table-splitter-xlsx',
    relatedSlugs: ['extract-tables-pdf', 'pdf-to-excel', 'excel-table-studio'],
    ar: {
      name: 'مُقسّم ومُستخرج الجداول من PDF إلى Excel',
      title: 'مُقسّم ومُستخرج الجداول من PDF إلى Excel (.xlsx) مع صف المجاميع | حلول الصور',
      description:
        'استخرج الجداول والبيانات الرقمية من ملفات PDF النصية، قسّم كل صفحة إلى ورقة Excel مستقلة أو ادمجها، مع حساب تلقائي للمجاميع الرقمية SUM وتصدير XLSX وCSV محلياً 100%.',
      keywords: [
        'استخراج الجداول من pdf الى excel',
        'تقسيم جداول pdf الى اوراق اكسيل',
        'تحويل جداول pdf الى xlsx csv',
        'حساب مجاميع جداول pdf تلقائيا',
        'pdf table splitter excel مجاني',
      ],
      h1: 'مُقسّم ومُستخرج الجداول من PDF إلى أوراق Excel متعددة (XLSX / CSV)',
      intro:
        'حوّل تقارير وكشوف PDF النصية متعددة الصفحات إلى مصنفات Excel منظمة مع تقسيم تلقائي لكل صفحة في ورقة عمل مستقلة، واكتشاف ذكي للأعمدة الرقمية وصف إجماليات SUM ومحرر خلايا فوري قبل التصدير.',
      steps: [
        'ارفع ملف PDF نصي يحتوي على جداول أو جرّب ملف المبيعات التجريبي المكوّن من صفحتين.',
        'اضبط حساسية فصل الأعمدة وفعّل خيار تقسيم كل صفحة إلى ورقة مستقلة وصف الإجماليات SUM عند الحاجة.',
        'راجع أو عدّل الخلايا داخل الجدول ثم صدّر النتيجة إلى ملف Excel (.xlsx) أو CSV.',
      ],
      faqs: [
        {
          question: 'هل يضع المُقسّم كل صفحة PDF في ورقة Excel منفصلة؟',
          answer:
            'نعم، عند تفعيل خيار «تقسيم كل صفحة إلى ورقة Excel مستقلة» تُنشأ ورقة منظمة باسم Page_1 وPage_2 وهكذا مع تنسيق رأس الجدول.',
        },
        {
          question: 'هل يكتشف الأداة الأعمدة الرقمية ويضيف صف الإجمالي؟',
          answer:
            'نعم، تتعرف الأداة تلقائياً على الأعمدة الرقمية وتحسب مجموعها وتضيف صف الإجماليات (SUM) داخل المعاينة وملف Excel المُصدّر.',
        },
        {
          question: 'هل يعالج الأداة ملفات PDF المصوّرة أو التي تظهر حروفها العربية باليونانية؟',
          answer:
            'نعم، يكتشف المحرك تلقائياً ترميز الخطوط العربية التالف (الذي يظهر كحروف يونانية أو رموز) والصفحات المصوّرة ويستعيد الجدول بالعربية بدقة عبر محرك OCR المحلي مع دعم تصدير Excel RTL وCSV بترميز UTF-8 BOM.',
        },
      ],
    },
    en: {
      name: 'PDF Table Splitter & Extractor to Excel',
      title: 'PDF Table Splitter & Extractor to Excel (.xlsx) Free — Auto SUM | Image Solutions',
      description:
        'Extract structured tables from multi-page text or scanned PDFs with automatic Arabic broken-font OCR recovery, split each page into its own Excel sheet, auto-sum numeric columns, and export XLSX or CSV — 100% local.',
      keywords: [
        'pdf table splitter to excel',
        'extract pdf tables multi sheet xlsx',
        'pdf financial table extractor csv',
        'auto sum pdf to excel browser',
        'free local pdf table parser',
      ],
      h1: 'PDF Table Splitter & Multi-Sheet Excel Extractor (XLSX / CSV)',
      intro:
        'Extract structured rows and numeric columns from text-based or scanned multi-page PDF reports—with automatic Arabic broken-encoding OCR recovery—split each page into a dedicated Excel sheet with styled headers and SUM totals, edit cells inline, and export locally.',
      steps: [
        'Upload a text-based or scanned PDF containing tables, or launch our built-in 2-page financial ledger sample PDF.',
        'Adjust column split sensitivity, direction (Auto/RTL/LTR), per-page sheet splitting, first-row headers, and automatic SUM totals.',
        'Review or edit extracted cells directly in the grid, then export formatted Excel (.xlsx) or UTF-8 BOM CSV.',
      ],
      faqs: [
        {
          question: 'Can each PDF page become its own Excel worksheet?',
          answer:
            'Yes—enable Split each PDF page into its own sheet to generate separate styled tabs (Page_1, Page_2, etc.) inside one workbook.',
        },
        {
          question: 'Does it automatically calculate numeric column totals?',
          answer:
            'Yes, numeric columns are detected automatically and summed into a highlighted TOTAL row in both the preview table and exported XLSX.',
        },
        {
          question: 'Does it work with scanned PDFs or broken Arabic fonts showing Greek characters?',
          answer:
            'Yes—when broken /ToUnicode CMaps (Greek glyphs) or scanned pages are detected, the parser automatically runs local Arabic/English OCR recovery and exports RTL-ready XLSX and UTF-8 BOM CSV.',
        },
      ],
    },
  },

  'edge-detection-line-art': {
    slug: 'edge-detection-line-art',
    category: 'images',
    toolId: 'edge-detection-line-art',
    relatedSlugs: ['image-to-sketch-pixel', 'remove-solid-background', 'device-mockup-studio'],
    ar: {
      name: 'اكتشاف الحواف وتحويل الصور إلى رسم خطي',
      title: 'اكتشاف الحواف وتحويل الصور إلى رسم خطي (Canny وXDoG وLoG وSVG) | حلول الصور',
      description:
        'حوّل أي صورة إلى رسم خطي احترافي أو ملف SVG متجهي جاهز للقص بالليزر والتطريز وصفحات التلوين باستخدام Canny وXDoG وLoG وSobel/Scharr/Prewitt/Roberts محلياً 100%.',
      keywords: [
        'اكتشاف الحواف في الصور',
        'تحويل الصورة الى رسم خطي svg',
        'canny edge detector اون لاين',
        'xdog line art للصفحات التلوين',
        'تحويل صورة الى svg للقص بالليزر',
      ],
      h1: 'اكتشاف الحواف وتحويل الصور إلى رسم خطي ومتجهات SVG',
      intro:
        'استوديو متكامل لكشف الحواف وتحويل الصور إلى خطوط رفيعة أو رسم يدوي بالحبر والرصاص عبر 4 خوارزميات علمية (Canny، XDoG، LoG، Gradient Magnitude) مع تنعيم Blur Sigma وتنظيف النقاط وتصدير PNG وSVG متجهي للقص بالليزر والتطريز.',
      steps: [
        'ارفع صورة PNG أو JPG أو WebP أو جرّب النموذج المعماري المدمج مباشرة.',
        'اختر الخوارزمية المناسبة (Canny أو XDoG أو LoG أو Gradient) واضبط Blur Sigma والسُمك ونمط الألوان.',
        'قارن قبل وبعد عبر شريط المقارنة، ثم نزّل PNG عالي الدقة أو صدّر SVG متجهي للقص بالليزر.',
      ],
      faqs: [
        {
          question: 'ما هي خوارزميات كشف الحواف المدعومة في الأداة؟',
          answer:
            'تدعم الأداة 4 طرق علمية مستقلة: Canny Edge Detector بخطوط رفيعة ومتصلة، XDoG للرسم الخطي والتظليل الكوميدي، Laplacian of Gaussian (LoG) للخطوط المغلقة، وGradient Magnitude بمؤثرات Sobel وScharr وPrewitt وRoberts.',
        },
        {
          question: 'هل ملف SVG المُصدّر مناسب للقص بالليزر والتطريز؟',
          answer:
            'نعم، يقوم المحرك بتتبع المسارات المتصلة وتحويلها إلى منحنيات path متجهية مبسّطة قابلة للتكبير بلا حدود، مع خيار خلفية شفافة للطباعة والنقش بالليزر.',
        },
        {
          question: 'هل تُرفع صوري إلى خادم خارجي أثناء التحويل؟',
          answer:
            'لا إطلاقاً، تُنفّذ جميع الخوارزميات الرياضية وتتبّع المسارات المتجهية SVG محلياً 100% داخل ذاكرة متصفحك.',
        },
      ],
    },
    en: {
      name: 'Edge Detection & Line Art Studio',
      title: 'Edge Detection & Line Art Studio Online — Canny, XDoG, LoG & Laser SVG | Image Solutions',
      description:
        'Convert photos into crisp line art or laser-ready Vector SVG using Canny, XDoG, LoG & Gradient Magnitude (Sobel, Scharr, Prewitt, Roberts) — 100% local in your browser.',
      keywords: [
        'edge detection online free',
        'canny edge detector svg',
        'xdog line art generator',
        'photo to svg laser cutting',
        'sobel scharr log edge finder',
      ],
      h1: 'Edge Detection & Line Art Studio — Canny, XDoG, LoG & Vector SVG',
      intro:
        'Transform photographs into clean technical outlines, coloring book ink drawings, or laser-cutting SVG paths with Canny, XDoG, Laplacian of Gaussian (LoG), and Gradient Magnitude operators — processed 100% locally.',
      steps: [
        'Upload a PNG, JPG, or WebP image—or explore instantly with the built-in architectural sample.',
        'Pick Canny, XDoG, LoG, or Gradient Magnitude and fine-tune Blur Sigma, speck removal, thickness, and color style.',
        'Inspect Before/After live, then export HD PNG or traced Vector SVG ready for laser cutting and embroidery.',
      ],
      faqs: [
        {
          question: 'Which edge detection algorithms are included?',
          answer:
            'Four independent methods: Canny (with smart auto hysteresis thresholds), XDoG (ink/pencil line art + comic shading), Laplacian of Gaussian (closed zero-crossing contours), and Gradient Magnitude (Sobel, Scharr, Prewitt, Roberts).',
        },
        {
          question: 'Is the exported SVG ready for laser cutting and plotters?',
          answer:
            'Yes—connected edges are traced into simplified scalable SVG <path> polylines, and choosing Transparent mode strips the background for engraving and print workflows.',
        },
        {
          question: 'Do my photos leave my device?',
          answer:
            'Never. Every blur kernel, gradient operator, hysteresis pass, and SVG path trace runs 100% locally in your browser.',
        },
      ],
    },
  },

  'convolution-kernel-lab': {
    slug: 'convolution-kernel-lab',
    category: 'images',
    toolId: 'convolution-kernel-lab',
    relatedSlugs: ['edge-detection-line-art', 'compress-image', 'image-converter'],
    ar: {
      name: 'مصفوفة الالتفاف وفلاتر النواة المخصصة',
      title: 'مصفوفة الالتفاف وفلاتر النواة المخصصة (3×3 و5×5 و7×7) | حلول الصور',
      description:
        'طبّق فلاتر مصفوفة الالتفاف (Convolution Matrix) التفاعلية بأحجام 3×3 و5×5 و7×7 مع 16 إعداداً جاهزاً (Gaussian Blur، Sharpen، Sobel، Emboss، Unsharp Mask) والتطبيع التلقائي محلياً 100%.',
      keywords: [
        'مصفوفة الالتفاف للصور',
        'convolution matrix online',
        'custom kernel filter image',
        'gaussian blur sobel emboss kernel',
        'فلتر نواة مخصص للصور',
      ],
      h1: 'مصفوفة الالتفاف وفلاتر النواة المخصصة (3×3 و5×5 و7×7)',
      intro:
        'مختبر تفاعلي لفلاتر مصفوفة الالتفاف الرياضية يعمل محلياً 100% داخل المتصفح: عدّل خلايا النواة بأحجام 3×3 و5×5 و7×7 بأرقام عشرية وسالبة مع معاينة لحظية، أو اختر من 16 إعداداً جاهزاً مع التطبيع التلقائي وتكرار الفلتر والتحكم في الحواف والشفافية.',
      steps: [
        'ارفع صورة PNG أو JPG أو WebP أو جرّب النموذج المدمج داخل المختبر.',
        'اختر حجم النواة (3×3 أو 5×5 أو 7×7) وعدّل الخلايا مباشرة أو اختر أحد الإعدادات الجاهزة الـ 16.',
        'اضبط القاسم (أو فعّل التطبيع التلقائي) والإزاحة والحواف والتكرارات، ثم قارن قبل وبعد ونزّل PNG عالي الدقة.',
      ],
      faqs: [
        {
          question: 'ما هي أحجام مصفوفة النواة المدعومة؟',
          answer:
            'تدعم الأداة مصفوفات تفاعلية بأحجام 3×3 و5×5 و7×7 مع إمكانية كتابة قيم صحيحة وعشرية وسالبة داخل كل خلية وتحديث الصورة لحظياً.',
        },
        {
          question: 'ما فائدة زر «تطبيع تلقائي» (Normalize)؟',
          answer:
            'يضبط القاسم (Divisor) تلقائياً ليساوي مجموع خلايا المصفوفة للحفاظ على سطوع الصورة الأصلي عند تطبيق فلاتر التمويه أو التوضيح، أو يعيده إلى 1 إذا كان المجموع صفراً.',
        },
        {
          question: 'هل تُرفع صوري إلى أي خادم خارجي؟',
          answer:
            'لا إطلاقاً، تُنفّذ جميع حسابات الالتفاف الرياضي وتصدير PNG محلياً 100% داخل ذاكرة متصفحك.',
        },
      ],
    },
    en: {
      name: 'Convolution Matrix & Kernel Lab',
      title: 'Convolution Matrix & Custom Kernel Filter Lab (3×3, 5×5, 7×7) | Image Solutions',
      description:
        'Design and preview live 3×3, 5×5, and 7×7 convolution kernels with 16 built-in presets (Box/Gaussian Blur, Motion Blur, Sharpen, Unsharp Mask, Sobel, Emboss, Gray Relief) — 100% local in your browser.',
      keywords: [
        'convolution matrix online',
        'custom image kernel filter',
        '3x3 5x5 7x7 kernel editor',
        'gaussian blur sobel emboss kernel',
        'unsharp mask convolution tool',
      ],
      h1: 'Convolution Matrix & Custom Kernel Lab (3×3, 5×5, 7×7)',
      intro:
        'Interactive browser-local convolution studio: edit decimal and negative kernel weights in real time across 3×3, 5×5, and 7×7 grids, load 16 classic image processing presets, normalize divisors automatically, control edge handling, iterations, blend strength, and export HD PNG.',
      steps: [
        'Upload a PNG, JPG, or WebP photo—or experiment instantly with the built-in studio sample.',
        'Pick a 3×3, 5×5, or 7×7 matrix size, load one of the 16 presets, or type decimal/negative weights live.',
        'Tune Divisor (with Auto Normalize), Offset, Edge Handling, Iterations, and Strength, then compare Before/After and export HD PNG.',
      ],
      faqs: [
        {
          question: 'Which kernel matrix sizes are supported?',
          answer:
            'You can interactively edit 3×3, 5×5, and 7×7 matrices using positive, negative, and decimal numbers with instant live canvas updates.',
        },
        {
          question: 'What does the Auto Normalize button do?',
          answer:
            'It sets the Divisor to the sum of all kernel weights so average brightness stays balanced (and safely falls back to 1 for zero-sum edge kernels).',
        },
        {
          question: 'Do my images leave my browser?',
          answer:
            'Never. Every convolution pass and PNG export runs 100% locally inside your browser memory.',
        },
      ],
    },
  },

  'video-merger-joiner': {
    slug: 'video-merger-joiner',
    category: 'files',
    toolId: 'video-merger-joiner',
    relatedSlugs: ['video-trimmer-aspect-resizer', 'screen-audio-webcam-recorder', 'video-to-audio'],
    ar: {
      name: 'دامج مقاطع الفيديو السريع',
      title: 'دامج مقاطع الفيديو السريع اون لاين مجاناً (بدون رفع للسيرفر) | حلول الصور',
      description:
        'ادمج عدة مقاطع فيديو (MP4 وWebM وMOV) محلياً 100% داخل المتصفح مع إعادة الترتيب والقص وتوحيد الأبعاد (16:9 و9:16 و1:1 و4:5) وخلفية ضبابية ذكية وانتقال Fade وتصدير WebM/MP4.',
      keywords: [
        'دمج مقاطع الفيديو اون لاين',
        'برنامج دمج الفيديو بدون رفع',
        'video merger online free local',
        'join multiple videos browser',
        'دمج فيديوهات مختلفة المقاس',
      ],
      h1: 'دامج مقاطع الفيديو السريع — 100% محلي داخل المتصفح',
      intro:
        'اجمع مقاطع فيديو متعددة في فيديو واحد متناسق محلياً 100% داخل المتصفح: اسحب وأفلت لإعادة الترتيب، قص بداية ونهاية كل مقطع، وحّد الأبعاد (16:9 أو 9:16 أو 1:1 أو 4:5 أو مقاس الأول) مع خلفية ضبابية ذكية أو سوداء وانتقال Fade ناعم وتصدير فوري بصيغة WebM / MP4.',
      steps: [
        'ارفع مقطعي فيديو أو أكثر من جهازك (أو بالسحب والإفلات، أو جرّب المقطعين التجريبيين).',
        'أعد ترتيب المقاطع واضبط قص البداية والنهاية وكتم الصوت، واختر نسبة الأبعاد والخلفية والانتقال Fade.',
        'عاين التسلسل مباشرة ثم اضغط «دمج وتصدير الفيديو» لتحميل النتيجة محلياً 100%.',
      ],
      faqs: [
        {
          question: 'هل تُرفع مقاطع الفيديو إلى أي خادم أثناء الدمج؟',
          answer:
            'لا إطلاقاً، تتم قراءة المقاطع وتوحيد الأبعاد والدمج وتصدير الفيديو النهائي محلياً 100% داخل ذاكرة متصفحك.',
        },
        {
          question: 'هل يمكنني دمج مقاطع فيديو بأبعاد واتجاهات مختلفة (عرضي وطولي)؟',
          answer:
            'نعم، يمكنك توحيد جميع المقاطع إلى 16:9 أو 9:16 أو 1:1 أو 4:5 أو مقاس أول فيديو مع خيار خلفية ضبابية ذكية لإزالة الحواف السوداء.',
        },
        {
          question: 'هل يدعم الدمج إضافة انتقال ناعم وقص المقاطع قبل التصدير؟',
          answer:
            'نعم، يمكنك قص بداية ونهاية كل مقطع وكتم صوته بشكل فردي مع تفعيل انتقال Fade ناعم (0.3 أو 0.6 أو 1.0 ثانية) بين المقاطع.',
        },
      ],
    },
    en: {
      name: 'Client-Side Video Merger & Joiner',
      title: 'Fast Video Merger & Joiner Online (100% Local, Zero Uploads) | Image Solutions',
      description:
        'Merge multiple MP4, WebM & MOV videos locally in your browser. Reorder, trim, unify aspect ratios (16:9, 9:16, 1:1, 4:5), add Smart Blur backgrounds & Fade transitions — export WebM/MP4 with zero uploads.',
      keywords: [
        'video merger online free',
        'join multiple videos in browser',
        'merge videos without uploading',
        'combine horizontal and vertical video',
        'client side video joiner webm mp4',
      ],
      h1: 'Client-Side Video Merger & Joiner — 100% Local in Browser',
      intro:
        'Combine multiple video clips directly inside your browser without uploading a single byte. Drag to reorder, trim start/end points, mute individual clips, unify aspect ratios with Smart Blur or black backgrounds, add smooth Fade transitions, and export crisp WebM or MP4.',
      steps: [
        'Upload two or more videos via drag-and-drop (or load the 2 built-in mixed-ratio demo clips).',
        'Reorder clips, trim start/end times, pick aspect ratio, Smart Blur or black fill, and Fade transition.',
        'Preview the sequence live, then click Merge & Export to download locally.',
      ],
      faqs: [
        {
          question: 'Are my videos uploaded to any server?',
          answer:
            'Never. Every frame composite, audio mix, and final export executes 100% locally inside your browser memory.',
        },
        {
          question: 'Can I combine landscape and portrait videos seamlessly?',
          answer:
            'Yes—unify output to 16:9, 9:16, 1:1, 4:5, or match the first clip, with Smart Blur fill to eliminate harsh black bars.',
        },
        {
          question: 'Can I trim clips and add transitions before merging?',
          answer:
            'Yes—set per-clip start/end trims, mute individual clips, and enable smooth Fade transitions (0.3s, 0.6s, or 1.0s).',
        },
      ],
    },
  },
  'droste-effect-generator': {
    slug: 'droste-effect-generator',
    category: 'images',
    toolId: 'droste-effect-generator',
    relatedSlugs: ['remove-solid-background', 'device-mockup-studio', 'image-filters'],
    ar: {
      name: 'مولد تأثير دروستي وصورة داخل صورة',
      title: 'مولد تأثير دروستي وصورة داخل صورة — محلي 100% مع PNG شفاف',
      description:
        'أنشئ تأثير دروستي لانهائياً بصورة داخل صورة بقراءة بكسلات دقيقة من الأصل، سحب المركز، دوران لكل مستوى، وضع خلف الصورة لـ PNG وتنعيم 1x/2x/3x.',
      keywords: [
        'مولد تأثير دروستي',
        'صورة داخل صورة لا نهائية',
        'droste effect عربي',
        'إطار PNG مفرغ متكرر',
        'تكرار الصورة داخل نفسها',
      ],
      h1: 'مولد تأثير دروستي وصورة داخل صورة (Droste Effect Generator)',
      intro:
        'أداة محلية 100% ترسم نسخاً متكررة لانهائية من الصورة داخل نفسها بالقراءة المباشرة من الصورة الأصلية مع دعم شفافية PNG وتصدير عالي الدقة.',
      steps: [
        'ارفع صورة عادية أو إطار PNG شفافاً مفرغاً (أو جرّب أحد المثالين الجاهزين).',
        'اسحب مركز التداخل بالماوس فوق الصورة واضبط الحجم (%) والدوران لكل مستوى ووضعية الدمج.',
        'فعّل تنعيم الحواف (1x/2x/3x) وحافظ على الشفافية ثم صدّر صورة PNG بدقة كاملة.',
      ],
      faqs: [
        {
          question: 'هل تُرفع صوري إلى أي خادم خارجي؟',
          answer: 'لا أبداً، تتم كافة الحسابات ومعالجة البكسلات 100% محلياً داخل متصفحك.',
        },
        {
          question: 'ما الفرق بين هذه الأداة وأداة الحلزون المائي؟',
          answer:
            'مولد دروستي ينتج نسخاً مستقيمة وحادة مباشرة من الصورة الأصلية، بينما الحلزون المائي ينفذ التفافاً لوغاريتمياً حلزونياً.',
        },
        {
          question: 'كيف يعمل وضع «خلف الصورة» مع PNG؟',
          answer: 'تظهر النسخ المتكررة فقط داخل الفتحات الشفافة في الإطارات أو النوافذ المفرغة بصيغة PNG.',
        },
      ],
    },
    en: {
      name: 'Droste Effect Generator (PiP)',
      title: 'Droste Effect Generator (PiP) — Exact Local Recursion & PNG Export',
      description:
        'Generate razor-sharp infinite Droste picture-in-picture art locally with exact original sampling, draggable center, hollow PNG Behind mode & 1x/2x/3x AA.',
      keywords: [
        'droste effect generator',
        'infinite picture in picture',
        'recursive image maker',
        'png frame droste',
        'client-side droste effect',
      ],
      h1: 'Droste Effect Generator (Picture-in-Picture)',
      intro:
        'A 100% browser-local Droste studio that inverse-samples every nested copy directly from your untouched original image for razor-sharp infinite recursion.',
      steps: [
        'Upload a photo or a transparent hollow PNG frame (or click one of the 2 built-in demos).',
        'Drag the center target right over the image, then tune Scale (%), Rotation per level (°), and Above/Behind blend mode.',
        'Select Anti-Aliasing (1x/2x/3x), preserve transparency, and export a full-resolution PNG.',
      ],
      faqs: [
        {
          question: 'Are my images uploaded to any server?',
          answer: 'Never. All pixel sampling and rendering run 100% locally inside your browser.',
        },
        {
          question: 'How is this different from the Droste Spiral?',
          answer:
            'Exact Droste PiP produces crisp straight nested frames directly from the original image rather than a logarithmic spiral warp.',
        },
        {
          question: 'How does Behind Image mode work with PNG frames?',
          answer:
            'Your original frame stays on top while smaller recursive copies shine exclusively through transparent openings.',
        },
      ],
    },
  },
  'infinite-zoom-animation': {
    slug: 'infinite-zoom-animation',
    category: 'images',
    toolId: 'infinite-zoom-animation',
    relatedSlugs: ['video-to-audio', 'video-trimmer-aspect-resizer', 'droste-effect-generator'],
    ar: {
      name: 'مولد الرسوم المتحركة للتكبير اللانهائي',
      title: 'مولد الرسوم المتحركة للتكبير اللانهائي — فيديو MP4/WebM وGIF سلس 100%',
      description:
        'حوّل أي صورة إلى حلقة تكبير لانهائي سلسة بلا قفزات (Seamless Loop) بصيغة GIF أو WebM أو MP4 حتى 1080px مع خيوط حلزونية ودعم PNG الشفاف محلياً 100%.',
      keywords: [
        'التكبير اللانهائي متحرك',
        'infinite zoom animation',
        'فيديو تكبير لانهائي seamless loop',
        'gif تكبير لانهائي',
        'مولد حلقة زوم لا نهائية',
      ],
      h1: 'مولد الرسوم المتحركة للتكبير اللانهائي (Infinite Zoom Animation)',
      intro:
        'أداة محلية 100% تولّد حلقة تكبير لانهائي متكررة بسلاسة تامة رياضياً باستخدام التحويل اللوغاريتمي المركب وتُصدّر كفيديو MP4/WebM أو GIF شفاف.',
      steps: [
        'ارفع صورتك أو إطار PNG شفافاً (أو جرّب مثال النفق الكوني أو الإطار المفرغ).',
        'اسحب مركز التكبير فوق الصورة واضبط الحجم، الاتجاه (Zoom In/Out)، المدة، عدد اللفات والخيوط الحلزونية.',
        'اختر صيغة التصدير (GIF / WebM / MP4) والأبعاد (400/720/1080px) وFPS ثم نزّل الحلقة محلياً.',
      ],
      faqs: [
        {
          question: 'هل تُرفع صوري إلى أي خادم خارجي؟',
          answer: 'لا أبداً، كل خطوة معالجة وتشفير فيديو أو GIF تتم 100% محلياً داخل متصفحك.',
        },
        {
          question: 'كيف تضمن الأداة حلقة متكررة بدون قفزة؟',
          answer: 'يعتمد المحرك على التحويل اللوغاريتمي المركب الدوري بحيث يعود الإطار الأخير مطابقاً للأول تماماً.',
        },
        {
          question: 'ما صيغ وأبعاد التصدير المدعومة؟',
          answer: 'GIF (مع دعم الشفافية)، WebM وMP4 بأبعاد 400px أو 720px أو 1080px ومعدل 24/30/50 إطاراً/ثانية.',
        },
      ],
    },
    en: {
      name: 'Infinite Zoom Animation Generator',
      title: 'Infinite Zoom Animation Generator — Seamless GIF, WebM & MP4 Loops',
      description:
        'Turn any photo or hollow PNG into a mathematically seamless Infinite Zoom GIF, WebM, or MP4 loop up to 1080px with spiral strands & 100% local rendering.',
      keywords: [
        'infinite zoom animation generator',
        'seamless loop zoom gif',
        'droste zoom video maker',
        'infinite tunnel video browser',
        'local infinite zoom mp4',
      ],
      h1: 'Infinite Zoom Animation Generator (Seamless Loop)',
      intro:
        'A 100% browser-local exponential zoom studio that produces mathematically seamless GIF, WebM, and MP4 loops using complex-logarithm Droste mapping.',
      steps: [
        'Upload an image or transparent PNG frame (or launch the Neon Portal / Hollow Frame demo).',
        'Drag the zoom center directly over the preview and tune scale, direction (In/Out), duration, cycles, and spiral strands.',
        'Choose GIF, WebM, or MP4, set resolution (400/720/1080px) and FPS (24/30/50), and export locally.',
      ],
      faqs: [
        {
          question: 'Are my images uploaded to any server?',
          answer: 'Never. Every frame render and GIF/video encode runs 100% locally in your browser.',
        },
        {
          question: 'How is the animation perfectly seamless?',
          answer: 'Exact periodic complex-logarithm phase wrapping makes the final frame match the opening frame with zero jump.',
        },
        {
          question: 'Which export formats and resolutions are supported?',
          answer: 'Transparent GIF, WebM, and MP4 at 400px, 720px, or 1080px with 24, 30, or 50 FPS.',
        },
      ],
    },
  },
  'website-image-analyzer': {
    slug: 'website-image-analyzer',
    category: 'images',
    toolId: 'website-image-analyzer',
    relatedSlugs: ['compress-image', 'image-converter', 'bulk-image-processor'],
    ar: {
      name: 'محلل ومُكتشف توفير الصور وسرعة الصفحات للمواقع',
      title: 'محلل ومُكتشف توفير الصور وسرعة الصفحات للمواقع — WebP وZIP | حلول الصور',
      description:
        'افحص رابط أي صفحة أو الصق كود HTML/روابط الصور لقياس الضغط الفعلي إلى WebP/JPG ومقارنة زمن التحميل على 3G/4G/Wi-Fi وتحميل كل الصور المحسّنة في ZIP.',
      keywords: [
        'محلل صور المواقع',
        'توفير الصور وسرعة الصفحات',
        'website image analyzer',
        'فحص سرعة تحميل الصور webp',
        'ضغط صور الموقع zip',
      ],
      h1: 'محلل ومُكتشف توفير الصور وسرعة الصفحات للمواقع',
      intro:
        'أداة فحص وضغط متقدمة تتيح لك تحليل أي صفحة ويب أو كود HTML أو صور محلية لقياس حجم التوفير الفعلي بالتحويل إلى WebP/JPG ومقارنة السرعة على 3G و4G وWi-Fi وتنزيل كل الصور المحسّنة في ملف ZIP واحد.',
      steps: [
        'أدخل رابط الصفحة أو جرّب «نموذج متجر جاهز»، أو الصق كود HTML أو روابط الصور مباشرة.',
        'استعرض نسبة التوفير، تقييم صحة صور الصفحة، ومقارنة زمن التحميل على 3G و4G وWi-Fi.',
        'صفّ الصور حسب تنبيهات SEO والأداء ثم حمّلها فردياً أو دفعة واحدة في ملف ZIP.',
      ],
      faqs: [
        {
          question: 'هل تعمل الأداة عند منع الموقع للجلب المباشر (CORS)؟',
          answer: 'نعم، تتوفر طريقة بديلة فورية بلصق كود HTML أو روابط الصور أو رفعها محلياً بالإضافة إلى تجربة نموذج متجر جاهزة.',
        },
        {
          question: 'هل يمكن تحميل جميع الصور المحسّنة دفعة واحدة؟',
          answer: 'نعم، زر واحد يجمع كل الصور المضغوطة إلى WebP/JPG مع تقرير CSV داخل ملف ZIP.',
        },
        {
          question: 'ما سرعات الشبكة في مقارنة الزمن؟',
          answer: '3G بطيء (1.6Mbps)، 4G متوسط (10Mbps)، وWi-Fi سريع (50Mbps).',
        },
      ],
    },
    en: {
      name: 'Website Image Savings & Speed Analyzer',
      title: 'Website Image Savings & Speed Analyzer — Real WebP Benchmark & ZIP',
      description:
        'Audit any page URL or paste HTML/URLs to detect legacy formats, benchmark real browser WebP/JPG compression, compare 3G/4G/Wi-Fi load times, and download optimized ZIP.',
      keywords: [
        'website image savings analyzer',
        'page image speed audit',
        'webp compression benchmark',
        'bulk optimize website images zip',
        'core web vitals images',
      ],
      h1: 'Website Image Savings & Speed Analyzer',
      intro:
        'Discover heavy images, legacy formats, and SEO warnings on any web page—benchmark real browser WebP/JPG compression, compare 3G/4G/Wi-Fi load times, and batch-download optimized images in ZIP.',
      steps: [
        'Enter a public page URL, run the Sample Store Audit, or switch to Paste HTML / URLs or local upload.',
        'Inspect total savings (%), page health rating, and Slow 3G / 4G / Wi-Fi speed impact bars.',
        'Filter SEO/performance alerts, download single optimized images, or export everything in one ZIP.',
      ],
      faqs: [
        {
          question: 'What if a target website blocks direct fetching (CORS)?',
          answer: 'Switch cleanly to Paste HTML / URLs, upload local images, or launch the built-in Sample Store Audit.',
        },
        {
          question: 'Can I download all optimized images together?',
          answer: 'Yes—one click bundles every browser-compressed image plus a CSV report into a single ZIP file.',
        },
        {
          question: 'Which connection speeds are compared?',
          answer: 'Slow 3G (1.6 Mbps), Average 4G (10 Mbps), and Fast Wi-Fi (50 Mbps).',
        },
      ],
    },
  },
  'remove-object': {
    slug: 'remove-object',
    category: 'images',
    toolId: 'remove-object',
    relatedSlugs: ['upscale-image', 'draw-blur-image', 'crop-image'],
    ar: {
      name: 'إزالة العناصر والأشخاص',
      title: 'إزالة العناصر والأشخاص من الصور مجاناً — LaMa AI + محلي 100% بدون رفع',
      description:
        'احذف الأشخاص والأسلاك والعناصر غير المرغوبة من صورك بنقرة واحدة باستخدام LaMa (Apache-2.0) أو الوضع السريع داخل متصفحك، مع قائمة انتظار، فرشاة ختم، سجل غير محدود وتصدير بالدقة الأصلية.',
      keywords: [
        'إزالة العناصر من الصور',
        'حذف شخص من الصورة مجانا',
        'ممحاة سحرية LaMa',
        'تنظيف الصور بدون رفع',
        'ترميم الصور بالذكاء الاصطناعي',
      ],
      h1: 'إزالة العناصر والأشخاص من الصور بالذكاء الاصطناعي محلياً',
      intro:
        'استوديو متكامل لحذف الأشخاص والعناصر المزعجة باستخدام نموذج LaMa (Apache-2.0) بدقة fp32 أو الوضع السريع الفوري، مع التحديد بنقرة (+/-)، قائمة إزالة متعددة، اقتراح الأشخاص في الخلفية، فرشاة الختم والمعالجة، ومقارنة قبل/بعد بعدسة مكبّرة.',
      steps: [
        'ارفع صورة JPG أو PNG أو WebP، أو اضغط «تجربة نموذج شاطئ جاهز» للاختبار الفوري.',
        'حدد العنصر بنقرة واحدة (+/-) أو بالفرشاة والمستطيل والتحديد الحر، أو أضف عدة عناصر للقائمة.',
        'اختر «LaMa AI» أو الوضع «السريع» لإزالة الكل، ونقّح التفاصيل بفرشاة الختم ثم صدّر أو انسخ للحافظة.',
      ],
      faqs: [
        {
          question: 'هل تعمل أداة إزالة العناصر محلياً دون رفع الصور؟',
          answer: 'نعم، يعمل الوضع السريع ونموذج LaMa (Apache-2.0) بالكامل داخل متصفحك بدون رفع أي صورة إلى أي خادم.',
        },
        {
          question: 'لماذا يستخدم محرك LaMa دقة fp32 بدلاً من fp16؟',
          answer: 'لأن طبقات FFC في LaMa قد تُنتج تشوهات لونية أو بقعاً سوداء مع fp16، لذا نلتزم بدقة fp32 لنتيجة نقية مع مطابقة تحبيب الصورة.',
        },
        {
          question: 'كيف أحافظ على جودة الصور الكبيرة عند الإزالة؟',
          answer: 'يقتص المحرك نافذة سياق حول القناع ويعالجها عند دقة النموذج ثم يدمجها بالدقة الكاملة بحواف ناعمة فتبقى بقية الصورة مطابقة تماماً للأصل.',
        },
        {
          question: 'هل يمكنني حذف عدة أشخاص في الخلفية دفعة واحدة؟',
          answer: 'نعم، استخدم زر «اقتراح أشخاص في الخلفية» لتحديدهم تلقائياً وإضافتهم إلى قائمة الانتظار ثم اضغط «إزالة الكل».',
        },
        {
          question: 'ما هي أدوات التحديد والتنقيح الجديدة في الأداة؟',
          answer: 'تتضمن الأداة التحديد بنقرة (+/-)، الفرشاة، المستطيل، التحديد الحر، ممحاة القناع، فرشاة الختم والمعالجة (Clone/Heal)، وعدسة قبل/بعد.',
        },
        {
          question: 'هل يدعم التصدير الدقة الأصلية والنسخ المباشر للحافظة؟',
          answer: 'نعم، يمكنك التصدير بصيغة PNG أو JPG أو WebP بالدقة الأصلية للصورة المرفوعة، أو نسخها مباشرة إلى الحافظة بضغطة زر.',
        },
      ],
    },
    en: {
      name: 'Magic Object & Person Remover',
      title: 'Magic Object & Person Remover — Free Local Inpainting + Optional AI',
      description:
        'Erase unwanted people, wires, and clutter using Brush, Rectangle, or Lasso selection with seamless 100% local content-aware inpainting and optional AI.',
      keywords: [
        'magic object remover',
        'remove person from photo',
        'free inpainting tool',
        'photo clutter eraser',
        'content aware fill online',
      ],
      h1: 'Magic Object & Person Remover',
      intro:
        'Paint over distractions using Brush, Rectangle, or Freehand Lasso and reconstruct natural backgrounds instantly inside your browser with before/after comparison.',
      steps: [
        'Upload a JPG, PNG, or WebP photo or load the built-in Beach Demo Sample.',
        'Select unwanted clutter with Brush, Rectangle, or Lasso and refine edge feathering.',
        'Run local instant cleanup (or optional AI mode), compare before/after, and export.',
      ],
      faqs: [
        {
          question: 'Does it work locally without uploading photos?',
          answer: 'Yes—100% client-side content-aware fill runs immediately with zero uploads, plus optional AI mode.',
        },
        {
          question: 'Are pixels outside the mask kept intact?',
          answer: 'Yes, every pixel outside your selection stays bit-for-bit identical.',
        },
        {
          question: 'Which export formats are supported?',
          answer: 'Export directly to PNG, JPG, or WebP with adjustable compression quality.',
        },
      ],
    },
  },
  'upscale-image': {
    slug: 'upscale-image',
    category: 'images',
    toolId: 'upscale-image',
    relatedSlugs: ['remove-object', 'resize-image', 'compress-image'],
    ar: {
      name: 'تكبير وتحسين جودة الصورة',
      title: 'تكبير الصور 2× و3× و4× و4K محلياً — Real-ESRGAN بدون رفع | حلول الصور',
      description:
        'كبّر صورك 2× و3× و4× أو إلى 4K محلياً بدون رفع: محرك خفيف أو Real-ESRGAN x4plus بتقطيع بلا فواصل، أوضاع صور وأنمي ونصوص وJPEG، معاينة الوجه، دفعة 30 صورة ZIP وتصدير PNG/JPG/WebP/AVIF.',
      keywords: [
        'تكبير الصورة بدون فقدان الجودة',
        'تحسين جودة الصورة بالذكاء الاصطناعي',
        'تكبير الصور 4k محلياً',
        'تكبير صور الأنمي والنصوص',
        'تكبير عدة صور دفعة واحدة',
      ],
      h1: 'تكبير وتحسين جودة الصور محلياً (Real-ESRGAN 4× + أوضاع متعددة + دفعة 30 صورة)',
      intro:
        'أداة تكبير فائقة الدقة تعمل داخل متصفحك بخصوصية تامة: اختر بين المحرك الخفيف الفوري أو نموذج Real-ESRGAN x4plus (رخصة BSD-3-Clause) بتقطيع متداخل ودمج بلا فواصل، مع أوضاع الصور والأنمي والنصوص وإزالة تشويش JPEG، ومعاينة الوجه المكبّرة وتصدير PNG/JPG/WebP/AVIF.',
      steps: [
        'ارفع صورة واحدة أو أضف حتى 30 صورة في تبويب «معالجة دفعية»، ثم اختر المحرك «الخفيف» أو «العصبي Real-ESRGAN 4×».',
        'اختر وضع المعالجة (صور، رسومات/أنمي، نصوص ومستندات، أو إزالة تشويش أولاً) وحدد التكبير 2× أو 3× أو 4× أو مقاساً مخصصاً مثل 4K.',
        'قارن النتيجة بسلايدر قبل/بعد المتزامن أو معاينة منطقة الوجه، ثم حمّل PNG أو JPG أو WebP أو AVIF مع رؤية الحجم الفعلي.',
      ],
      faqs: [
        {
          question: 'هل تعمل أداة تكبير الصور بالذكاء الاصطناعي محلياً بدون رفع الملفات؟',
          answer: 'نعم، يعمل المحركان داخل متصفحك بالكامل دون رفع أي صورة لأي خادم. المحرك «الخفيف» يبدأ فوراً، بينما يُحمّل نموذج Real-ESRGAN x4plus (حوالي 67 ميجابايت) من نطاق الموقع بعد موافقتك ويُحفظ محلياً للعمل بدون إنترنت.',
        },
        {
          question: 'كيف تتجنب الأداة ظهور خطوط فاصلة عند تكبير الصور الكبيرة؟',
          answer: 'يُقسّم النموذج العصبي الصورة إلى مربعات متداخلة مع دمج حواف ناعم (Feathered Blending) وحجم مربع تلقائي يتناسب مع ذاكرة الجهاز، فتخرج الصورة متماسكة تماماً بلا أي خطوط لحام.',
        },
        {
          question: 'ما هي الأوضاع الأربعة المتاحة وكيف أختار الأنسب؟',
          answer: 'اختر «صور» للقطات الواقعية، و«رسومات / أنمي» للخطوط المسطحة، و«نصوص ومستندات» للتشذيب المسبق وتحسين التباين للخطوط الدقيقة، و«إزالة تشويش أولاً» لتنظيف تكتلات ضغط JPEG قبل التكبير.',
        },
        {
          question: 'هل يمكنني التكبير إلى 3× أو دقة 4K أو مقاس مخصص؟',
          answer: 'نعم، يدعم 2× و3× و4× ومقاساً مخصصاً مثل 4K (3840px) أو 3000px. وفي الوضع العصبي عند طلب 2× أو 3× يُعالج الموديل بدقة 4× ثم يُصغّر بنعومة للحصول على أعلى حدة.',
        },
        {
          question: 'ما فائدة معاينة منطقة الوجه والعدسة؟',
          answer: 'تحدد الأداة منطقة الوجه تلقائياً لعرض مقارنة مكبّرة جنباً إلى جنب قبل التنزيل، كما يمكنك تشغيل عدسة قبل/بعد وسلايدر المقارنة المتوافق مع العربية والأردية.',
        },
        {
          question: 'هل تدعم المعالجة الدفعية وصيغة AVIF وحماية الذاكرة؟',
          answer: 'نعم، يمكنك تكبير حتى 30 صورة دفعة واحدة وتنزيلها في ملف ZIP واحد، مع تحذير تلقائي للصور الأكبر من 16 ميجابكسل، وتصدير PNG/JPG/WebP/AVIF مع إظهار الحجم والأبعاد الفعلية.',
        },
      ],
    },
    en: {
      name: 'AI Image Upscaler & Enhancer',
      title: 'AI Image Upscaler & Enhancer (2x / 4x) — Sharp Edge-Preserving Local Tool',
      description:
        'Upscale images 2x or 4x locally with progressive Catmull-Rom scaling, bilateral denoising, halo-free luminance sharpening, and before/after slider.',
      keywords: [
        'ai image upscaler 2x 4x',
        'enhance photo quality online',
        'edge preserving upscale',
        'denoise and sharpen image',
        'increase image resolution',
      ],
      h1: 'AI Image Upscaler & Enhancer (2x / 4x)',
      intro:
        'Increase image resolution 2x or 4x directly in your browser using progressive Catmull-Rom interpolation, bilateral denoise, and luminance sharpening with live comparison.',
      steps: [
        'Upload a photo or launch the built-in Low-Res Sample.',
        'Pick 2x or 4x scale and choose a preset (Photo, Crisp Edges, Restore, or Illustration).',
        'Inspect edges with the before/after slider and zoom, then export PNG, JPG, or WebP.',
      ],
      faqs: [
        {
          question: 'Does 2x and 4x upscaling run locally?',
          answer: 'Yes, processing runs 100% inside your browser up to a safe 4096px edge limit.',
        },
        {
          question: 'Are transparent PNGs preserved?',
          answer: 'Yes, alpha transparency stays intact in PNG and WebP exports.',
        },
        {
          question: 'Can I compare sharpness before and after?',
          answer: 'Yes—use the interactive vertical split slider with Fit, 1x, and 2x preview zoom.',
        },
      ],
    },
  },
  'ecommerce-product-photo-studio': {
    slug: 'ecommerce-product-photo-studio',
    category: 'images',
    toolId: 'ecommerce-product-photo-studio',
    relatedSlugs: ['remove-background', 'compress-image', 'website-image-analyzer'],
    ar: {
      name: 'استوديو تجهيز صور المنتجات للمتاجر الإلكترونية والكتالوجات',
      title: 'استوديو صور المنتجات (23 قالباً لـ Shopify وAmazon وWalmart والسوشيال ميديا) | حلول الصور',
      description:
        'جهّز صور منتجاتك دفعة واحدة عبر 23 قالباً للمتاجر العالمية (Shopify، Amazon، Noon، Walmart، TikTok Shop، Temu، Shein) والسوشيال ميديا (Instagram، YouTube، Pinterest، X) مع تصدير ZIP وCSV/JSON.',
      keywords: [
        'استوديو صور منتجات',
        'تجهيز صور شوبيفاي وامازون وولمارت',
        'مقاسات صور انستغرام وتيك توك شوب',
        'خلفية بيضاء امازون نون وولمارت',
        'تسمية صور SKU',
      ],
      h1: 'استوديو تجهيز صور المنتجات للمتاجر الإلكترونية والكتالوجات',
      intro:
        'أداة محلية 100% داخل المتصفح مع 23 قالباً جاهزاً في شريط أنيق قابل للفلترة: 15 متجراً عالمياً (Shopify، WooCommerce، Amazon، Noon، Walmart، TikTok Shop، Temu & Shein، Target & Zalando، Etsy، eBay، AliExpress، Mercado Libre، Rakuten، سلة وزد، Magento/OpenCart) و7 منصات سوشيال ميديا (Instagram، TikTok، Facebook، LinkedIn، Pinterest، YouTube، X، Snapchat/WhatsApp) ومقاس مخصص.',
      steps: [
        'صفِّ القوالب حسب (الكل | المتاجر العالمية | السوشيال ميديا | مخصص) واختر أحد القوالب الـ 23.',
        'ارفع صور منتجاتك دفعة واحدة أو جرّب 3 منتجات جاهزة.',
        'عدّل الظل والإضاءة وتسمية SKU ثم حمّل الكتالوج في ملف ZIP مع ملفات البيانات.',
      ],
      faqs: [
        {
          question: 'هل تُرفع صور المنتجات إلى أي خادم؟',
          answer: 'لا، تعمل الأداة بالكامل داخل متصفحك مع تصدير فوري لملف ZIP وCSV/JSON.',
        },
        {
          question: 'هل تتوافق القوالب مع شروط Amazon وNoon وWalmart؟',
          answer: 'نعم، تُفعَّل الخلفية البيضاء النقية #FFFFFF ومقاس 2000×2000 px تلقائياً.',
        },
        {
          question: 'ما عدد القوالب المتاحة للمتاجر والسوشيال ميديا؟',
          answer: '23 قالباً: 15 متجراً ومنصة عالمية و7 قوالب سوشيال ميديا ومقاساً مخصصاً قابلة للفلترة السريعة.',
        },
      ],
    },
    en: {
      name: 'Global E-commerce Product Photo Studio',
      title: 'E-commerce & Social Product Photo Studio — 23 Presets (Amazon, Walmart, IG) | Image Solutions',
      description:
        'Batch-frame product photos across 23 global store & social media presets including Shopify, Amazon, Noon, Walmart, TikTok Shop, Temu/Shein, Target/Zalando, Instagram, Pinterest, YouTube, and X with ZIP & CSV/JSON export.',
      keywords: [
        'ecommerce product photo studio',
        'amazon walmart white background maker',
        'instagram tiktok shop product image resizer',
        'batch sku image naming zip',
        'social media product photo presets',
      ],
      h1: 'Global E-commerce Product Photo Studio',
      intro:
        'Prepare storefront & social-ad catalogs 100% locally in your browser with 23 filterable presets spanning 15 global marketplaces (Shopify, Amazon, Noon, Walmart, TikTok Shop, Temu & Shein, Target & Zalando, Magento/OpenCart, Etsy, eBay, Salla/Zid) and 7 social commerce formats (Instagram, TikTok, Facebook/LinkedIn, Pinterest, YouTube, X, Snapchat/WhatsApp), plus Custom.',
      steps: [
        'Filter the single-row bar (All | Global Stores | Social Media | Custom) and pick one of 23 presets.',
        'Drop product photos in batch or launch the built-in 3 Demo Products pack.',
        'Fine-tune padding, shadows, lighting, and SKU naming, then export ZIP + CSV/JSON.',
      ],
      faqs: [
        {
          question: 'Are my product images uploaded to a server?',
          answer: 'Never. All processing, encoding, and ZIP archive generation run 100% locally in browser memory.',
        },
        {
          question: 'Do Amazon, Noon, and Walmart presets enforce pure white backgrounds?',
          answer: 'Yes—all three apply 2000×2000 px output and lock pure #FFFFFF white backgrounds automatically.',
        },
        {
          question: 'How many store and social media presets are included?',
          answer: '23 presets total: 15 global stores/marketplaces, 7 social commerce/ad sizes, and Custom dimensions.',
        },
      ],
    },
  },
  'video-to-url': {
    slug: 'video-to-url',
    category: 'files',
    toolId: 'video-to-url',
    relatedSlugs: ['video-trimmer-aspect-resizer', 'video-to-audio', 'video-merger-joiner'],
    ar: {
      name: 'محوّل الفيديو إلى رابط وكود تضمين',
      title: 'تحويل الفيديو إلى رابط مباشر وكود تضمين HTML5 <video> مجاناً | حلول الصور',
      description:
        'حوّل أي فيديو MP4 أو WebM أو MOV محلياً داخل المتصفح إلى رابط معاينة Blob URL فوري وكود تضمين HTML5 <video> مع التقاط صورة الغلاف Poster وتحويل المقاطع أقل من 5 MB إلى Data URI.',
      keywords: [
        'تحويل الفيديو الى رابط',
        'كود تضمين فيديو html5',
        'video to url converter',
        'video to data uri base64',
        'مولد كود video html مع غلاف poster',
      ],
      h1: 'محوّل الفيديو إلى رابط مباشر وكود تضمين HTML5 متكامل',
      intro:
        'أنشئ فوراً رابط معاينة محلي Blob URL لأي فيديو MP4 أو WebM أو MOV مع مولّد كود <video> المخصّص (controls, autoplay, loop, muted, playsinline)، والتقاط صورة الغلاف Poster بصيغة WebP/JPG، وتوليد Data URI للمقاطع أقل من 5 MB محلياً 100%.',
      steps: [
        'اختر ملف الفيديو من جهازك أو اسحبه لمنطقة الرفع أو جرّب فيديو العينة الفوري.',
        'اضبط خصائص مشغل التضمين HTML5 والتقط أي إطار من الفيديو كصورة غلاف (Poster) بصيغة WebP أو JPG.',
        'انسخ رابط Blob URL أو كود التضمين <video> أو رابط Video Data URI للمقاطع الأقل من 5 MB أو نزّل صفحة HTML كاملة.',
      ],
      faqs: [
        {
          question: 'هل يتم رفع ملف الفيديو إلى أي خادم عند تحويله لرابط؟',
          answer:
            'لا نهائياً؛ تتم معالجة الفيديو بالكامل محلياً في ذاكرة متصفحك، سواء عند إنشاء رابط Blob URL الفوري أو عند ترميز Data URI أو التقاط إطار الغلاف.',
        },
        {
          question: 'ما الفرق بين رابط Blob URL ورابط Data URI للفيديو؟',
          answer:
            'رابط Blob URL قصير وفوري للمعاينة والاختبار أثناء جلستك الحالية مهما كان حجم الفيديو، بينما رابط Data URI يضمّن ملف الفيديو نفسه داخل كود HTML ليعمل مستقلاً بالكامل للمقاطع الأصغر من 5 MB.',
        },
        {
          question: 'هل يمكنني التقاط صورة غلاف (Poster) وتضمينها داخل الكود تلقائياً؟',
          answer:
            'نعم، يمكنك تحريك شريط الفيديو إلى أي ثانية ثم الضغط على «التقاط الإطار الحالي» لتوليد صورة WebP أو JPG تُضاف تلقائياً كسمة poster داخل كود <video>.',
        },
      ],
    },
    en: {
      name: 'Video to URL & HTML5 Embed Generator',
      title: 'Video to URL & HTML5 <video> Embed Generator (Local & Free) | Image Solutions',
      description:
        'Convert MP4, WebM, MOV, and OGV videos locally in your browser into an instant Blob URL, customizable HTML5 <video> embed snippet, WebP/JPG Poster frame URI, and < 5 MB Data URI.',
      keywords: [
        'video to url converter',
        'html5 video embed code generator',
        'video to data uri base64',
        'video blob url generator',
        'video poster frame extractor',
      ],
      h1: 'Video to URL & HTML5 Embed Code Generator',
      intro:
        'Generate instant local Blob preview URLs, customizable HTML5 <video> tags (controls, autoplay, loop, muted, playsinline, responsive width), WebP/JPG poster frame URIs, and self-contained Data URIs for clips under 5 MB — 100% locally in your browser.',
      steps: [
        'Drop an MP4, WebM, MOV, M4V, or OGV video file or launch the instant interactive demo clip.',
        'Configure HTML5 player attributes and scrub to capture any frame as a WebP or JPG poster image.',
        'Copy the instant Blob URL, HTML5 <video> snippet, self-contained HTML page, or Data URI (< 5 MB) in one click.',
      ],
      faqs: [
        {
          question: 'Is my video uploaded to any external server?',
          answer:
            'Never. Blob URL creation, HTML5 embed generation, poster frame capture, and Data URI encoding run 100% locally inside your browser.',
        },
        {
          question: 'When should I use Blob URL vs Video Data URI?',
          answer:
            'Use Blob URL for zero-overhead instant local preview regardless of file size, and use Video Data URI (< 5 MB) when you want a fully self-contained Base64 string embedded inside standalone HTML files.',
        },
        {
          question: 'Can I capture a custom poster thumbnail directly inside this tool?',
          answer:
            'Yes. Scrub the video player to any timestamp and capture a compressed WebP or JPG poster frame to download or inject straight into your <video poster="..."> code.',
        },
      ],
    },
  },
  'social-quote-maker': {
    slug: 'social-quote-maker',
    category: 'images',
    toolId: 'social-quote-maker',
    relatedSlugs: ['ecommerce-product-photo-studio', 'seamless-carousel-splitter', 'add-text-to-image'],
    ar: {
      name: 'صانع منشورات وبطاقات الاقتباس الاحترافية',
      title: 'صانع بطاقات الاقتباس ومنشورات السوشيال ميديا PNG/WebP مجاناً | حلول الصور',
      description:
        'صمّم بطاقات اقتباس احترافية لمربع إنستجرام 1:1 وستوري 9:16 وإكس/لينكدإن 16:9 بخطوط عربية وإنجليزية وتأثير Glassmorphism وتدرجات فاخرة وتصدير فوري PNG/WebP محلياً 100%.',
      keywords: [
        'صانع بطاقات اقتباس',
        'تصميم منشورات اقتباسات',
        'social quote maker',
        'instagram quote card generator',
        'glassmorphism quote maker',
      ],
      h1: 'صانع منشورات وبطاقات الاقتباس الاحترافية (1:1 و9:16 و16:9)',
      intro:
        'حوّل نصوصك واقتباساتك إلى بطاقات بصرية أنيقة جاهزة للنشر الفوري على إنستجرام وستوري وإكس ولينكدإن باستخدام خلفيات متدرجة فاخرة أو بطاقة زجاجية Glassmorphism أو صورك الخاصة — محلياً 100% داخل متصفحك.',
      steps: [
        'اختر المقاس المطلوب (Instagram 1:1 أو Story 9:16 أو X/LinkedIn 16:9) وأدخل نص الاقتباس.',
        'خصّص الخلفية (تدرج فاخر، بطاقة زجاجية Glassmorphism، أو صورة مرفوعة) واختر الخط العربي أو الإنجليزي والحجم والمحاذاة.',
        'أضف اسم الحساب والصورة الرمزية وعلامة التوثيق ثم صدّر البطاقة فوراً بجودة عالية PNG أو WebP.',
      ],
      faqs: [
        {
          question: 'هل تعمل الأداة بدون رفع الصور أو النصوص إلى الإنترنت؟',
          answer:
            'نعم، يتم تصميم البطاقة ومعالجة الصور وتصدير PNG/WebP محلياً 100% داخل ذاكرة متصفحك.',
        },
        {
          question: 'هل تدعم الخطوط العربية وتنسيق RTL بشكل احترافي؟',
          answer:
            'نعم، تضم الأداة خطوطاً عربية شهيرة مثل Cairo وTajawal وAlmarai وAmiri وAref Ruqaa مع اكتشاف تلقائي لاتجاه الكتابة RTL/LTR.',
        },
        {
          question: 'ما هي دقة التصدير لكل مقاس؟',
          answer:
            '1080×1080 لمربع إنستجرام 1:1، و1080×1920 للستوري والريلز 9:16، و1200×675 لمنصتي X ولينكدإن 16:9.',
        },
      ],
    },
    en: {
      name: 'Social Quote & Post Card Maker',
      title: 'Social Quote & Post Card Maker — 1:1, 9:16 & 16:9 PNG/WebP | Image Solutions',
      description:
        'Design stunning Instagram Square (1:1), Story (9:16), and X/LinkedIn (16:9) quote cards with luxury gradients, Glassmorphism, Arabic/English fonts, avatars & PNG/WebP export — 100% local.',
      keywords: [
        'social quote maker',
        'quote card generator online',
        'instagram quote creator',
        'glassmorphism post maker',
        'arabic quote image designer',
      ],
      h1: 'Social Quote & Post Card Maker — Luxury Gradients & Glassmorphism',
      intro:
        'Turn words and quotes into scroll-stopping social visuals sized for Instagram Square, Stories, X, and LinkedIn with luxury gradients, frosted Glassmorphism cards, custom background images, Arabic & English webfonts, and full-resolution PNG/WebP export.',
      steps: [
        'Select your aspect preset (1:1 Square, 9:16 Story, or 16:9 X/LinkedIn) and type your quote.',
        'Pick a luxury gradient, frosted Glassmorphism style, or custom photo, and fine-tune typography and alignment.',
        'Add author name, handle, and avatar, then download full-resolution PNG/WebP or copy to clipboard.',
      ],
      faqs: [
        {
          question: 'Are my photos or quotes uploaded anywhere?',
          answer:
            'Never. Every gradient, blur, avatar crop, and PNG/WebP export runs 100% locally in your browser.',
        },
        {
          question: 'Does it include Arabic fonts and RTL wrapping?',
          answer:
            'Yes—includes Cairo, Tajawal, Almarai, Amiri, Aref Ruqaa, and Changa alongside English fonts with auto RTL/LTR detection.',
        },
        {
          question: 'What resolution are exported files?',
          answer:
            'Full native resolution: 1080×1080 (1:1), 1080×1920 (9:16), and 1200×675 (16:9) with zero watermarks.',
        },
      ],
    },
  },
  'og-preview-generator': {
    slug: 'og-preview-generator',
    category: 'text',
    toolId: 'og-preview-generator',
    relatedSlugs: ['slug-hashtag-seo-optimizer', 'social-quote-maker', 'website-image-analyzer'],
    ar: {
      name: 'مولّد ومعاين بطاقات الروابط والسوشيال ميديا',
      title: 'مولّد ومعاين بطاقات الروابط Open Graph لـ 5 منصات | حلول الصور',
      description:
        'عاين شكل روابط موقعك على WhatsApp وFacebook وX وLinkedIn وTelegram بالوضعين الليلي والنهاري، وولّد صورة 1200×630 وانسخ أكواد HTML Meta Tags الجاهزة بضغطة واحدة.',
      keywords: [
        'معاين بطاقات الروابط',
        'مولد open graph',
        'معاينة رابط واتساب وفيسبوك',
        'مولد بطاقة 1200x630',
        'twitter card meta generator',
      ],
      h1: 'مولّد ومعاين بطاقات الروابط والسوشيال ميديا (Open Graph)',
      intro:
        'اختبر مظهر روابطك قبل مشاركتها عبر 5 منصات (WhatsApp وFacebook وX/Twitter وLinkedIn وTelegram) في الوضعين النهاري والليلي، وولّد صورة OG قياسية 1200×630 مع نسخ كامل وسوم HTML Meta وOpen Graph محلياً 100%.',
      steps: [
        'أدخل عنوان الصفحة والوصف والرابط واسم الموقع وحساب X.',
        'ارفع صورة معاينة لفحص أبعادها أو ولّد بطاقة Open Graph قياسية 1200×630 ونزّلها PNG/WebP.',
        'قارن المعاينات عبر المنصات الخمس في الوضع الليلي والنهاري ثم انسخ أكواد HTML Meta الجاهزة.',
      ],
      faqs: [
        {
          question: 'ما هو المقاس المثالي لصورة Open Graph؟',
          answer:
            'المقاس الموصى به عالمياً هو 1200×630 بكسل بنسبة عرض إلى ارتفاع 1.91:1.',
        },
        {
          question: 'هل يدعم المعاين الوضعين الليلي والنهاري؟',
          answer:
            'نعم، يمكنك التبديل فوراً بين الوضع الليلي والنهاري لمشاهدة كيف يبدو الرابط على WhatsApp وFacebook وX وLinkedIn وTelegram.',
        },
        {
          question: 'كيف أستخدم أكواد HTML Meta المولّدة؟',
          answer:
            'انسخ جميع الوسوم بضغطة واحدة والصقها داخل وسم <head> في موقعك أو نزّلها كملف .html جاهز.',
        },
      ],
    },
    en: {
      name: 'Open Graph Link Card Generator & Previewer',
      title: 'Open Graph Link Previewer & 1200×630 OG Card Generator | Image Solutions',
      description:
        'Preview links live on WhatsApp, Facebook, X, LinkedIn & Telegram in Light/Dark modes, generate crisp 1200×630 OG cards (PNG/WebP), and copy HTML Meta Tags locally.',
      keywords: [
        'open graph preview generator',
        'social link preview tool',
        'og image 1200x630 generator',
        'whatsapp facebook link preview',
        'html meta tags generator',
      ],
      h1: 'Open Graph Link Card Generator & 5-Platform Previewer',
      intro:
        'Verify how your links render across WhatsApp, Facebook, X/Twitter, LinkedIn, and Telegram in both Light and Dark modes. Generate branded 1200×630 OG images and copy complete HTML Meta, Open Graph, and Twitter Card tags in one click.',
      steps: [
        'Fill in your page title, description, canonical URL, site name, and optional X handle.',
        'Upload a preview image to check its resolution or design a 1200×630 OG card exported as PNG/WebP.',
        'Review all 5 platform previews in Light/Dark modes and copy or download the complete HTML meta tags.',
      ],
      faqs: [
        {
          question: 'What is the standard Open Graph image dimension?',
          answer:
            '1200×630 pixels (1.91:1 aspect ratio) is the universal recommended size across major social and chat apps.',
        },
        {
          question: 'Which platforms are previewed live?',
          answer:
            'WhatsApp, Facebook, X/Twitter (summary & summary_large_image), LinkedIn, and Telegram in both Light and Dark themes.',
        },
        {
          question: 'Where do I paste the generated HTML meta tags?',
          answer:
            'Inside the <head> section of your HTML pages or framework metadata definitions.',
        },
      ],
    },
  },
  'id-card-a4-merger': {
    slug: 'id-card-a4-merger',
    category: 'pdf',
    toolId: 'id-card-a4-merger',
    relatedSlugs: ['images-to-pdf', 'receipt-document-scanner', 'passport-id-photo-maker'],
    ar: {
      name: 'مُجمّع البطاقات والمستندات وجهين في صفحة A4',
      title: 'دمج وجه وظهر البطاقة الشخصية أو الرخصة في ورقة A4 PDF مجاناً | حلول الصور',
      description:
        'ارفع صورة الوجه والظهر (بطاقة شخصية، رخصة، كارت عمل) مع قص وتعديل الميلان وتصفية الخلفية، ورتّبها بالحجم القياسي الحقيقي 8.56×5.4 سم في ورقة A4 جاهزة للطباعة PDF/PNG.',
      keywords: [
        'دمج وجه وظهر البطاقة في ورقة A4',
        'طباعة البطاقة الشخصية وجهين pdf',
        'تجميع رخصة القيادة A4',
        'id card front back a4 merger',
        'طباعة كارت العمل بحجمه الحقيقي',
      ],
      h1: 'مُجمّع البطاقات والمستندات وجهين في صفحة A4 بالحجم القياسي الحقيقي',
      intro:
        'اجمع وجه وظهر البطاقة الشخصية أو الرخصة أو كارت العمل تلقائياً في منتصف صفحة A4 بمقاس ISO القياسي الحقيقي (8.56 × 5.4 سم) مع قص وتدوير وتعديل الميلان وتصفية الخلفية للطباعة وتكرار النسخة وتصدير PDF أو PNG بدقة 300 DPI — محلياً 100%.',
      steps: [
        'ارفع صورة الوجه الأمامي والوجه الخلفي للبطاقة (أو جرّب البطاقة النموذجية المدمجة).',
        'اضبط القص والتكبير وتعديل الميلان واختر فلتر التباين التلقائي أو الأبيض والأسود للطباعة.',
        'اختر عدد النسخ المكررة (1× إلى 4×) ثم نزّل ملف PDF جاهزاً للطباعة أو PNG بدقة 300 DPI.',
      ],
      faqs: [
        {
          question: 'هل تُرفع صور بطاقتي الشخصية إلى الإنترنت؟',
          answer:
            'لا إطلاقاً، تتم جميع عمليات القص والتصفية وتجميع صفحة PDF محلياً 100% داخل متصفحك.',
        },
        {
          question: 'ما هو الحجم الفيزيائي للبطاقة داخل ورقة A4؟',
          answer:
            'المقاس القياسي العالمي ISO/IEC 7810 ID-1 (8.56 × 5.4 سم) مع خيار كارت العمل (9.0 × 5.0 سم).',
        },
        {
          question: 'هل يمكن تكرار النسخة على نفس ورقة A4؟',
          answer:
            'نعم، يمكنك تكرار زوج الوجه والظهر حتى 4 مرات تلقائياً مع خطوط قص منقّطة.',
        },
      ],
    },
    en: {
      name: 'ID Card Front & Back A4 Merger',
      title: 'ID Card Front & Back A4 Merger — True 8.56×5.4 cm Print PDF | Image Solutions',
      description:
        'Combine front and back ID cards, driver licenses, or business cards onto a single A4 sheet at true 8.56×5.4 cm size with crop, deskew, B&W print cleanup & 300 DPI PDF/PNG export.',
      keywords: [
        'id card front and back a4 pdf',
        'combine id card images on one page',
        'print id card actual size 8.56x5.4',
        'driver license a4 sheet maker',
        'client side id card copier',
      ],
      h1: 'ID Card & License Front/Back A4 Merger (True 8.56×5.4 cm)',
      intro:
        'Place front and back scans of ID cards, driver licenses, or business cards neatly centered on A4 paper at true ISO/IEC 7810 ID-1 scale (8.56 × 5.4 cm). Adjust crop zoom, 90° rotation, ±15° deskew, B&W print cleanup, sheet repeats, and export 300 DPI PDF or PNG locally.',
      steps: [
        'Upload Front and Back photos of your card (or launch the built-in sample ID card).',
        'Adjust crop zoom, pan, tilt deskew, and apply Auto Clean contrast or Crisp B&W ink-saver filtering.',
        'Select repeat copies (1×–4×) and cut guides, then export Print-Ready PDF, 300 DPI PNG, or print directly.',
      ],
      faqs: [
        {
          question: 'Do my sensitive ID photos leave my device?',
          answer:
            'Never. Every crop, filter pass, and PDF build runs 100% locally in your browser.',
        },
        {
          question: 'How do I print at actual physical card dimensions?',
          answer:
            'Download the PDF and choose "100% / Actual Size" in your printer settings rather than Fit to Page.',
        },
        {
          question: 'Can I place multiple copies on one A4 page?',
          answer:
            'Yes—repeat 1× to 4× front-and-back pairs automatically depending on orientation and layout.',
        },
      ],
    },
  },
  'email-signature-generator': {
    slug: 'email-signature-generator',
    category: 'text',
    toolId: 'email-signature-generator',
    relatedSlugs: ['electronic-signature-maker', 'og-preview-generator', 'slug-hashtag-seo-optimizer'],
    ar: {
      name: 'مولّد التوقيع الإلكتروني الاحترافي للبريد',
      title: 'مولّد التوقيع الإلكتروني للبريد (Gmail وOutlook وApple Mail) | حلول الصور',
      description:
        'صمّم توقيع بريد إلكتروني احترافياً بـ 5 قوالب عصرية متوافقة مع Gmail وOutlook وApple Mail مع الصورة والشعار وأيقونات السوشيال وزر نسخ التوقيع المنسّق مباشرة.',
      keywords: [
        'مولد توقيع بريد الكتروني',
        'تصميم توقيع gmail احترافي',
        'توقيع outlook html',
        'email signature generator عربي',
        'نسخ توقيع البريد المنسق',
      ],
      h1: 'مولّد التوقيع الإلكتروني الاحترافي للبريد (Gmail / Outlook / Apple Mail)',
      intro:
        'أنشئ توقيعاً احترافياً متوافقاً تماماً مع Gmail وOutlook وApple Mail بدون أي خبرة برمجية عبر 5 قوالب جداول HTML آمنة تدعم العربية والإنجليزية والصورة الشخصية وأيقونات السوشيال ميديا ونسخ التوقيع المنسّق بضغطة واحدة.',
      steps: [
        'اختر قالباً من القوالب الـ 5 وأدخل الاسم والمسمى الوظيفي والشركة وبيانات التواصل.',
        'أضف الصورة أو الشعار واختر لون الهوية والخط وروابط السوشيال ميديا.',
        'اضغط «نسخ التوقيع المنسق» والصقه فوراً في إعدادات Gmail أو Outlook أو Apple Mail.',
      ],
      faqs: [
        {
          question: 'هل أحتاج خبرة برمجية لإضافة التوقيع إلى بريدي؟',
          answer:
            'لا إطلاقاً؛ استخدم زر «نسخ التوقيع المنسق» ثم الصقه مباشرة باستخدام Ctrl+V في إعدادات بريدك.',
        },
        {
          question: 'هل تحافظ القوالب على التنسيق في Gmail وOutlook؟',
          answer:
            'نعم، جميع القوالب مبنية بجداول HTML مضمنة CSS الآمنة التي تدعمها عميلات البريد الكبرى.',
        },
        {
          question: 'هل يدعم التوقيع اللغة العربية والخطوط المتوافقة؟',
          answer:
            'نعم، مع اكتشاف تلقائي لاتجاه RTL/LTR وتوفير خطوط قياسية متوافقة مع جميع الأجهزة.',
        },
      ],
    },
    en: {
      name: 'Professional Email Signature Generator',
      title: 'Free Email Signature Generator — Gmail, Outlook & Apple Mail | Image Solutions',
      description:
        'Build table-safe HTML email signatures for Gmail, Outlook & Apple Mail with 5 modern templates, logo/avatar, social badges, Copy Rich Signature & HTML download.',
      keywords: [
        'email signature generator free',
        'gmail html signature maker',
        'outlook email signature builder',
        'apple mail rich signature',
        'copy rich email signature',
      ],
      h1: 'Professional Email Signature Generator (Gmail, Outlook & Apple Mail)',
      intro:
        'Create clean, brand-matched HTML table signatures that render consistently in Gmail, Outlook, and Apple Mail—with RTL/LTR auto detection, avatar/logo support, solid social icons, live inbox previews, and one-click Copy Rich Signature.',
      steps: [
        'Choose from 5 modern templates and fill in your name, role, company, and contact details.',
        'Upload your photo/logo or paste an HTTPS URL, pick brand color, font, and social profiles.',
        'Click Copy Rich Signature and paste directly into Gmail, Outlook, or Apple Mail—or download HTML.',
      ],
      faqs: [
        {
          question: 'Do I need coding knowledge to install the signature?',
          answer:
            'Not at all—click Copy Rich Signature and paste straight into your email settings with Ctrl+V / Cmd+V.',
        },
        {
          question: 'Why do these templates hold up in Outlook and Gmail?',
          answer:
            'They rely exclusively on inline-styled HTML tables (avoiding unsupported flexbox/grid layouts).',
        },
        {
          question: 'Can I include Arabic and English signatures?',
          answer:
            'Yes—RTL/LTR direction adapts automatically to your name, title, and company text.',
        },
      ],
    },
  },
  'seo-sitemap-robots-generator': {
    slug: 'seo-sitemap-robots-generator',
    category: 'files',
    toolId: 'seo-sitemap-robots-generator',
    relatedSlugs: ['og-preview-generator', 'slug-hashtag-seo-optimizer', 'code-formatter-minifier'],
    ar: {
      name: 'مولّد ملفات Sitemap.xml و Robots.txt للسيو',
      title: 'مولّد Sitemap.xml و Robots.txt للسيو مع حظر بوتات الذكاء الاصطناعي | حلول الصور',
      description:
        'ولّد ملف robots.txt بقوالب WordPress وNext.js والمتاجر وتحكم في بوتات AI، وأنشئ ملف sitemap.xml قياسياً مع Priority وChangefreq وتحميل مباشر محلياً 100%.',
      keywords: [
        'مولد robots.txt',
        'مولد sitemap.xml',
        'حظر بوتات الذكاء الاصطناعي gptbot',
        'wordpress robots txt generator',
        'خريطة الموقع للسيو',
      ],
      h1: 'مولّد ملفات Sitemap.xml و Robots.txt الاحترافي للسيو',
      intro:
        'أنشئ ملف robots.txt بقوالب جاهزة لـ WordPress وNext.js والمتاجر الإلكترونية ووضع Staging مع تحكم مستقل في بوتات الذكاء الاصطناعي، وولّد ملف sitemap.xml قياسياً من قائمة روابطك مع Priority وChangefreq وLastmod وتحميل فوري.',
      steps: [
        'في تبويب robots.txt اختر القالب المناسب واضبط السماح أو الحظر لبوتات الذكاء الاصطناعي ومحركات البحث.',
        'في تبويب sitemap.xml ألصق روابطك وحدد الأولوية وتكرار التحديث والتاريخ لكل صفحة.',
        'انسخ المحتوى أو حمّل ملفي robots.txt وsitemap.xml مباشرة لرفعهما في جذر موقعك.',
      ],
      faqs: [
        {
          question: 'هل يمكنني حظر بوتات الذكاء الاصطناعي مثل GPTBot وClaudeBot فقط؟',
          answer:
            'نعم، يمكنك السماح لمحركات البحث مثل Googlebot وحظر بوتات AI بنقرة واحدة.',
        },
        {
          question: 'هل يزيل مولّد sitemap.xml الروابط المكررة تلقائياً؟',
          answer:
            'نعم، يحوّل المسارات النسبية إلى روابط كاملة ويزيل التكرار ويهرب رموز XML تلقائياً.',
        },
        {
          question: 'هل تُحفظ روابط موقعي على أي خادم؟',
          answer:
            'لا إطلاقاً، تتم كل عملية التوليد والتنزيل محلياً 100% داخل متصفحك.',
        },
      ],
    },
    en: {
      name: 'Sitemap.xml & Robots.txt SEO Generator',
      title: 'Sitemap.xml & Robots.txt Generator — WordPress, Next.js & AI Bots | Image Solutions',
      description:
        'Create valid robots.txt files with WordPress, Next.js, E-commerce & AI crawler controls, plus standards-compliant sitemap.xml with priority, changefreq & downloads.',
      keywords: [
        'robots txt generator online',
        'sitemap xml builder free',
        'block gptbot claudebot robots',
        'nextjs wordpress robots preset',
        'seo sitemap generator local',
      ],
      h1: 'Sitemap.xml & Robots.txt SEO File Generator',
      intro:
        'Generate clean robots.txt files with presets for WordPress, Next.js/React, E-commerce, and Staging plus independent AI crawler toggles, alongside standards-compliant sitemap.xml output with editable Priority, Changefreq, and Lastmod.',
      steps: [
        'Configure robots.txt using a ready platform preset and allow/block toggles for AI crawlers and search bots.',
        'Paste your URLs or relative paths in sitemap.xml and set Priority, Changefreq, and Lastmod.',
        'Copy or download robots.txt and sitemap.xml directly to place at your domain root.',
      ],
      faqs: [
        {
          question: 'Can I block AI bots while keeping Google Search allowed?',
          answer:
            'Yes—click Block All AI to disallow GPTBot, ClaudeBot, PerplexityBot, and others while leaving search bots allowed.',
        },
        {
          question: 'Does the sitemap generator accept relative paths?',
          answer:
            'Yes—relative paths like /about are expanded with your base domain, deduplicated, and XML-escaped.',
        },
        {
          question: 'Are my URLs uploaded anywhere?',
          answer:
            'Never. Everything generates and downloads 100% locally inside your browser.',
        },
      ],
    },
  },
  'code-formatter-minifier': {
    slug: 'code-formatter-minifier',
    category: 'files',
    toolId: 'code-formatter-minifier',
    relatedSlugs: ['json-formatter-validator', 'yaml-xml-converter', 'seo-sitemap-robots-generator'],
    ar: {
      name: 'مُنسّق ومُضغّط ومُدقّق الأكواد (JSON / HTML / CSS / XML)',
      title: 'مُنسّق ومُضغّط الأكواد JSON وHTML وCSS وXML مع فحص الأخطاء | حلول الصور',
      description:
        'محرر مزدوج لتنسيق (Beautify) أو ضغط (Minify) أكواد JSON وHTML وCSS وXML مع حساب نسبة توفير الحجم بالبايت والنسبة المئوية وفحص الأخطاء النحوية برقم السطر.',
      keywords: [
        'منسق ومضغط الاكواد',
        'beautify minify html css xml json',
        'فاحص اخطاء الكود برقم السطر',
        'ضغط css html لتسريع الموقع',
        'code formatter minifier online',
      ],
      h1: 'مُنسّق ومُضغّط ومُدقّق الأكواد (JSON / HTML / CSS / XML)',
      intro:
        'محرر مزدوج سريع يعمل محلياً 100% لتنسيق الأكواد (Beautify) أو ضغطها (Minify) عبر JSON وHTML وCSS وXML مع حساب التوفير الفوري بالبايت والنسبة المئوية وتحديد رقم السطر عند اكتشاف أي خطأ نحوي.',
      steps: [
        'الصق الكود أو ارفع ملف .json أو .html أو .css أو .xml واضغط «كشف تلقائي» إن لزم.',
        'اختر وضع التنسيق (Beautify) مع المسافة البادئة أو وضع الضغط (Minify) لتقليل حجم الملف.',
        'راجع حالة الفحص النحوي ثم انسخ النتيجة أو نزّل الملف مباشرة.',
      ],
      faqs: [
        {
          question: 'ما اللغات المدعومة في الأداة؟',
          answer:
            'تدعم الأداة 4 لغات أساسية للويب: JSON وHTML وCSS وXML مع كشف تلقائي للغة.',
        },
        {
          question: 'هل تعرض الأداة رقم السطر عند وجود خطأ؟',
          answer:
            'نعم، يفحص المحرك الأخطاء النحوية لحظياً ويُظهر رقم السطر وتفاصيل الخطأ بوضوح.',
        },
        {
          question: 'هل يُرفع الكود المصدري إلى الإنترنت؟',
          answer:
            'لا إطلاقاً، تتم كل عمليات التنسيق والضغط والفحص محلياً 100% داخل متصفحك.',
        },
      ],
    },
    en: {
      name: 'Code Formatter, Minifier & Validator (JSON / HTML / CSS / XML)',
      title: 'Code Formatter, Minifier & Validator — JSON, HTML, CSS & XML | Image Solutions',
      description:
        'Dual-pane Beautify & Minify tool for JSON, HTML, CSS & XML with real-time byte-savings %, line-level syntax validation, auto-detect, copy & file download.',
      keywords: [
        'code formatter minifier',
        'html css xml beautifier',
        'json syntax validator line number',
        'minify html css json online',
        'local code beautifier',
      ],
      h1: 'Code Formatter, Minifier & Validator (JSON / HTML / CSS / XML)',
      intro:
        'Beautify messy code or minify payloads for faster websites across JSON, HTML, CSS, and XML in one dual-pane local studio—complete with byte-savings %, line-number syntax diagnostics, file uploads, copy, and download.',
      steps: [
        'Paste code or upload a JSON, HTML, CSS, or XML file (or click Auto Detect).',
        'Toggle Beautify (2/4 spaces or Tab) or Minify and track saved bytes and percentage live.',
        'Check syntax validation diagnostics, then copy or download the formatted file.',
      ],
      faqs: [
        {
          question: 'Which code formats are supported?',
          answer:
            'JSON, HTML, CSS, and XML with automatic language detection and file upload support.',
        },
        {
          question: 'Does it flag syntax errors with line numbers?',
          answer:
            'Yes—live validation highlights JSON parse errors, malformed XML, unclosed HTML tags, and CSS brace issues with line numbers.',
        },
        {
          question: 'Is my source code sent to a server?',
          answer:
            'Never. Every transformation and validation check runs 100% locally in your browser.',
        },
      ],
    },
  },
  'pdf-assets-extractor': {
    slug: 'pdf-assets-extractor',
    category: 'pdf',
    toolId: 'pdf-assets-extractor',
    relatedSlugs: ['extract-text-pdf', 'pdf-to-images', 'extract-tables-pdf'],
    ar: {
      name: 'مُستخرج الروابط والصور عالية الجودة من PDF',
      title: 'استخراج الروابط التشعبية والصور الأصلية من PDF إلى CSV/TXT/ZIP | حلول الصور',
      description:
        'افحص أي ملف PDF محلياً لاستخراج جميع الروابط التشعبية مع أرقام صفحاتها إلى CSV/TXT واستخراج الصور المدمجة بجودتها الأصلية وتحميلها فردياً أو في ZIP واحد.',
      keywords: [
        'استخراج الروابط من PDF',
        'استخراج صور PDF الأصلية',
        'pdf links extractor csv',
        'extract images from pdf zip',
        'فحص روابط بي دي اف محليا',
      ],
      h1: 'مُستخرج الروابط التشعبية والصور عالية الجودة من PDF',
      intro:
        'استخرج جميع الروابط القابلة للنقر والروابط النصية والبريد الإلكتروني مع رقم الصفحة لتصديرها كـ CSV أو TXT، واسحب جميع الصور المدمجة بجودتها الأصلية داخل أرشيف ZIP واحد — محلياً 100% داخل متصفحك.',
      steps: [
        'ارفع ملف PDF أو اسحبه لمنطقة الفحص أو جرّب الملف النموذجي المدمج.',
        'صفّي الروابط حسب النوع أو المصدر وأزل المكرر ثم صدّر CSV أو TXT.',
        'حمّل الصور الأصلية فردياً أو اضغط «تحميل الكل ZIP».',
      ],
      faqs: [
        {
          question: 'هل تُرفع ملفات PDF الخاصة بي للخادم؟',
          answer: 'لا إطلاقاً، كل خطوات الاستخراج والضغط تعمل محلياً 100% داخل متصفحك.',
        },
        {
          question: 'هل تُحفظ الصور بجودتها الأصلية؟',
          answer: 'نعم، تُستخرج ملفات JPEG الخام بلا فقدان وملفات PNG بكامل أبعادها الأصلية.',
        },
        {
          question: 'هل يستخرج الروابط النصية غير القابلة للنقر؟',
          answer: 'نعم، يلتقط الروابط القابلة للنقر Annotations وكذلك الروابط وعناوين البريد المكتوبة نصياً.',
        },
      ],
    },
    en: {
      name: 'PDF Links & Original Images Extractor',
      title: 'PDF Links & Original Images Extractor — CSV, TXT & ZIP | Image Solutions',
      description:
        'Scan any PDF locally to extract all hyperlinks with page numbers to CSV/TXT and download embedded images at original quality individually or in a single ZIP.',
      keywords: [
        'pdf hyperlinks extractor',
        'extract pdf images original quality',
        'export pdf links csv txt',
        'pdf assets extractor zip',
        'local pdf image extractor',
      ],
      h1: 'PDF Hyperlinks & Original-Quality Images Extractor',
      intro:
        'Inspect clickable PDF link annotations plus inline text URLs/emails tagged with page numbers for CSV/TXT export, and pull lossless raw JPEG and PNG assets directly into a single ZIP archive—100% locally.',
      steps: [
        'Drop a PDF file onto the workspace or launch the built-in sample catalog PDF.',
        'Filter, search, and deduplicate extracted links, then copy all or export CSV/TXT.',
        'Preview original image dimensions and download individually or bundle all into ZIP.',
      ],
      faqs: [
        {
          question: 'Are PDF files uploaded anywhere?',
          answer: 'Never. Every scan, image extraction, and ZIP build runs 100% locally in your browser.',
        },
        {
          question: 'Are images extracted losslessly?',
          answer: 'Yes—raw /DCTDecode JPEG streams are extracted byte-for-byte, and PNG/Flate assets retain full resolution.',
        },
        {
          question: 'Does it capture plain-text URLs inside paragraphs?',
          answer: 'Yes—it captures both clickable link annotations and inline URLs or email addresses.',
        },
      ],
    },
  },
  'password-generator-analyzer': {
    slug: 'password-generator-analyzer',
    category: 'text',
    toolId: 'password-generator-analyzer',
    relatedSlugs: ['password-generator-checker', 'file-hash-compare', 'text-encoder-decoder'],
    ar: {
      name: 'مولّد كلمات المرور الآمنة وفاحص القوة والتشفير',
      title: 'مولّد كلمات المرور الآمنة وفاحص الإنتروبيا ووقت الكسر وSHA-256 | حلول الصور',
      description:
        'ولّد كلمات مرور عشوائية وعبارات مرور ورموز PIN عبر CSPRNG، وافحص القوة والإنتروبيا ووقت الكسر عبر 3 سيناريوهات وتجزئة SHA-256/512 محلياً 100%.',
      keywords: [
        'مولد كلمات المرور الآمنة',
        'فاحص قوة كلمة المرور',
        'حاسبة الإنتروبيا ووقت الكسر',
        'password generator entropy analyzer',
        'تجزئة sha256 محليا',
      ],
      h1: 'مولّد كلمات المرور الآمنة وفاحص القوة والتشفير (CSPRNG)',
      intro:
        'استوديو أمان محلي 100% يولّد كلمات مرور عشوائية (8–128)، وعبارات مرور قابلة للتذكر، ورموز PIN، مع قياس إنتروبيا شانون وتقدير وقت الكسر عبر 3 سيناريوهات هجوم، ومعاينة تجزئة SHA-256/Salted/SHA-512 دون إنترنت.',
      steps: [
        'اختر وضع كلمة مرور عشوائية أو عبارة مرور أو رمز PIN.',
        'تحكّم بالطول ومجموعات الأحرف واستبعاد الأحرف المتشابهة أو الصق كلمة مرور لفحصها.',
        'راجع مقياس القوة وسيناريوهات وقت الكسر وتجزئة SHA ثم انسخ أو نزّل الدفعة كـ TXT.',
      ],
      faqs: [
        {
          question: 'هل يغادر أي حرف من كلمة المرور جهازي؟',
          answer: 'لا إطلاقاً، كل التوليد والفحص والتجزئة يعمل محلياً داخل متصفحك عبر Web Crypto API.',
        },
        {
          question: 'ما هي سيناريوهات وقت الكسر المحسوبة؟',
          answer: 'يحسب المحرك الوقت التقديري لهجوم إلكتروني مقيد (100/ث)، وGPU محلي (10¹⁰/ث)، وعنقود GPU ضخم (10¹²/ث).',
        },
        {
          question: 'هل يمكنني توليد عدة كلمات مرور دفعة واحدة؟',
          answer: 'نعم، حتى 20 كلمة مرور أو عبارة مرور في دفعة واحدة مع نسخ الكل أو تحميل TXT.',
        },
      ],
    },
    en: {
      name: 'Password Generator, Strength Analyzer & Hasher',
      title: 'CSPRNG Password Generator, Entropy Analyzer & SHA-256 Hasher | Image Solutions',
      description:
        'Generate secure passwords, passphrases & PINs locally with Web Crypto CSPRNG, Shannon entropy, 3-scenario crack times, pattern diagnostics & salted SHA-256/512 hashing.',
      keywords: [
        'secure password generator local',
        'passphrase generator entropy',
        'password crack time calculator',
        'shannon entropy password checker',
        'salted sha256 browser hash',
      ],
      h1: 'Password Generator, Entropy Analyzer & Local SHA Hasher',
      intro:
        'Generate unbiased CSPRNG passwords (8–128 chars), memorable Diceware-style passphrases, and crypto PINs, inspect live Shannon entropy and 3-scenario crack times, detect weak patterns, and compute salted SHA-256/SHA-512 digests—100% locally.',
      steps: [
        'Select Random Password, Memorable Passphrase, or Crypto PIN mode.',
        'Tune length, character sets, and similar-char exclusions—or type any password to audit live.',
        'Inspect strength score, crack scenarios, and local SHA hashes, then copy or export batch TXT.',
      ],
      faqs: [
        {
          question: 'Does any password character leave my browser?',
          answer: 'Never. Generation, analysis, and SHA hashing run 100% locally using the Web Crypto API.',
        },
        {
          question: 'Which crack-time attack rates are modeled?',
          answer: 'Online throttled (100/sec), fast offline GPU rig (10¹⁰/sec), and massive GPU cluster (10¹²/sec).',
        },
        {
          question: 'Can I generate batches of passwords?',
          answer: 'Yes—generate up to 20 items at once with copy-all and TXT download.',
        },
      ],
    },
  },
  'favicon-app-icon-generator': {
    slug: 'favicon-app-icon-generator',
    category: 'color-design',
    toolId: 'favicon-app-icon-generator',
    relatedSlugs: ['favicon-generator', 'ui-theme-generator', 'pro-qr-generator-scanner'],
    ar: {
      name: 'مولّد حزمة أيقونات المواقع والتطبيقات (Favicon & App Icons Pack)',
      title: 'مولّد حزمة Favicon وApp Icons وsite.webmanifest (ZIP) | حلول الصور',
      description:
        'ارفع شعاراً واحداً وولّد جميع مقاسات الأيقونات القياسية (16–512 وfavicon.ico وApple Touch وAndroid Chrome) مع site.webmanifest وكود HTML وتحميل ZIP محلياً 100%.',
      keywords: [
        'مولد favicon zip',
        'صانع ايقونات التطبيقات',
        'site.webmanifest generator',
        'apple touch icon 180x180',
        'favicon app icon generator',
      ],
      h1: 'مولّد حزمة أيقونات المواقع والتطبيقات (Favicon & App Icons Pack)',
      intro:
        'حوّل شعارك إلى حزمة كاملة جاهزة للنشر تضم 16×16 و32×32 و48×48 وfavicon.ico وapple-touch-icon 180×180 وandroid-chrome 192×192 و512×512 مع خلفيات وتدرجات وقص دائري/مربع ودليل Maskable 80% وsite.webmanifest وكود HTML وتحميل ZIP واحد.',
      steps: [
        'ارفع صورة شعارك أو جرّب الشعار التجريبي المدمج.',
        'اختر شكل القص والخلفية الثابتة أو المتدرجة واضبط هوامش الأمان.',
        'انسخ كود HTML أو حمّل الحزمة الكاملة كملف ZIP واحد.',
      ],
      faqs: [
        {
          question: 'ما المقاسات المضمّنة في حزمة ZIP؟',
          answer: '16×16 و32×32 و48×48 وfavicon.ico متعدد الدقات و180×180 و192×192 و512×512 مع site.webmanifest وكود HTML.',
        },
        {
          question: 'هل يدعم دليل المنطقة الآمنة لأيقونات Maskable؟',
          answer: 'نعم، يتضمن زراً لإظهار دائرة الأمان 80% لضمان عدم قص الشعار على أجهزة أندرويد.',
        },
        {
          question: 'هل يُرفع شعاري لأي خادم؟',
          answer: 'لا إطلاقاً، تتم كل خطوات التصميم وتوليد ICO وZIP محلياً 100% داخل متصفحك.',
        },
      ],
    },
    en: {
      name: 'Favicon & App Icons Pack Generator',
      title: 'Favicon & App Icons Pack Generator (ICO, 16–512, Manifest & ZIP) | Image Solutions',
      description:
        'Generate 16–512 PNGs, multi-res favicon.ico, apple-touch-icon 180, android-chrome 192/512, editable site.webmanifest & HTML tags from one logo — 100% local ZIP.',
      keywords: [
        'favicon app icons pack generator',
        'favicon ico 16 32 48 zip',
        'site webmanifest generator',
        'apple touch icon generator',
        'pwa maskable icon maker',
      ],
      h1: 'Favicon & App Icons Pack Generator (16–512 + Manifest + ZIP)',
      intro:
        'Design polished favicons and PWA app icons with square, rounded, or circle masks, solid or gradient backgrounds, safe-zone padding, live Browser Tab/SERP/Mobile mockups, multi-res favicon.ico, site.webmanifest, HTML snippet, and one-click ZIP export.',
      steps: [
        'Upload your logo (PNG/SVG/JPG/WebP) or customize the built-in emblem.',
        'Pick shape mask, background fill, and safe-zone padding while checking live mockups.',
        'Copy the <head> HTML snippet or download the full ZIP pack.',
      ],
      faqs: [
        {
          question: 'Which files are included in the ZIP bundle?',
          answer: '16/32/48 PNGs, multi-res favicon.ico, apple-touch-icon 180, android-chrome 192 & 512, site.webmanifest, and favicon-snippet.html.',
        },
        {
          question: 'Does it preview maskable safe zones?',
          answer: 'Yes—toggle the 80% inner safe-zone circle to prevent unwanted cropping on Android launchers.',
        },
        {
          question: 'Does my logo leave my device?',
          answer: 'Never. Everything generates and zips 100% locally in your browser.',
        },
      ],
    },
  },
  'color-blindness-simulator': {
    slug: 'color-blindness-simulator',
    category: 'color-design',
    toolId: 'color-blindness-simulator',
    relatedSlugs: ['color-contrast-checker', 'color-palette-generator', 'ui-theme-generator'],
    ar: {
      name: 'مُحاكي عمى الألوان وفاحص وضوح التصاميم',
      title: 'مُحاكي عمى الألوان (8 أنواع) مع مقارنة قبل/بعد وتقرير PNG | حلول الصور',
      description:
        'ارفع أي صورة أو واجهة تصميم وعاينها لحظياً عبر 8 أنواع من عمى الألوان (Protanopia, Deuteranopia, Tritanopia, Achromatopsia...) مع مقارنة قبل/بعد وتصدير PNG.',
      keywords: [
        'محاكي عمى الألوان',
        'فاحص وضوح التصاميم',
        'protanopia deuteranopia simulator',
        'color blindness image checker',
        'تقرير عمى الالوان png',
      ],
      h1: 'مُحاكي عمى الألوان وفاحص وضوح التصاميم (8 أنواع)',
      intro:
        'اختبر وضوح واجهاتك والرسوم البيانية عبر 8 أنواع من قصور الرؤية اللونية مع شريط مقارنة تفاعلي (قبل/بعد)، وعرض متجاور، وشبكة الـ 8 أنواع معاً، وتصدير تقارير PNG جاهزة لفرق التصميم والهندسة محلياً 100%.',
      steps: [
        'ارفع لقطة شاشة أو تصميماً أو الصق بـ Ctrl+V أو افتح نموذج لوحة التحكم المدمج.',
        'جرّب أنواع الرؤية اللونية الـ 8 واستخدم شريط قبل/بعد أو شبكة الكل (8).',
        'صدّر صورة المقارنة أو تقرير الشبكة الكاملة بصيغة PNG.',
      ],
      faqs: [
        {
          question: 'كم نوعاً من عمى الألوان تحاكيه الأداة؟',
          answer: 'تحاكي 8 أنواع دقيقة (Protanopia, Protanomaly, Deuteranopia, Deuteranomaly, Tritanopia, Tritanomaly, Achromatopsia, Achromatomaly) مع الرؤية الطبيعية.',
        },
        {
          question: 'هل يمكنني تصدير تقرير للتصميم أو فريق الجودة؟',
          answer: 'نعم، تتوفر أزرار تصدير صورة مقارنة قبل/بعد مع نسبة تغيّر اللون وتقرير شبكة الـ 8 أنواع كاملة PNG.',
        },
        {
          question: 'هل تُرفع صوري إلى الإنترنت؟',
          answer: 'لا إطلاقاً، تتم المحاكاة والتصدير محلياً 100% داخل متصفحك.',
        },
      ],
    },
    en: {
      name: 'Color Blindness Simulator & Accessibility Inspector',
      title: 'Color Blindness Simulator — 8 Vision Types & PNG Reports | Image Solutions',
      description:
        'Upload any image or UI design to preview 8 color vision deficiency types live with Before/After split slider, All-8 grid, shift metrics & exportable PNG reports.',
      keywords: [
        'color blindness simulator online',
        'protanopia deuteranopia tritanopia test',
        'ui accessibility vision checker',
        'before after color blind slider',
        'cvd matrix report png',
      ],
      h1: 'Color Blindness Simulator & UI Clarity Inspector (8 Modes)',
      intro:
        'Test screenshots, charts, and brand assets live across Protanopia, Protanomaly, Deuteranopia, Deuteranomaly, Tritanopia, Tritanomaly, Achromatopsia, and Achromatomaly with interactive Before/After comparisons and exportable PNG QA reports.',
      steps: [
        'Upload a screenshot, paste with Ctrl+V, or inspect the built-in UI accessibility sample.',
        'Toggle across all 8 deficiency types with Split Slider, Side-by-Side, or All-8 Grid.',
        'Export an annotated Before/After comparison PNG or full 4×2 matrix report.',
      ],
      faqs: [
        {
          question: 'Which 8 vision modes are included?',
          answer: 'Protanopia, Protanomaly, Deuteranopia, Deuteranomaly, Tritanopia, Tritanomaly, Achromatopsia, and Achromatomaly (plus Normal Vision).',
        },
        {
          question: 'Can I download QA comparison images?',
          answer: 'Yes—export both annotated Before/After PNGs and full 4×2 All-8 Grid reports.',
        },
        {
          question: 'Are screenshots uploaded to a server?',
          answer: 'Never. Simulation and PNG export run 100% locally in your browser.',
        },
      ],
    },
  },
  'rtl-meme-generator': {
    slug: 'rtl-meme-generator',
    category: 'images',
    toolId: 'rtl-meme-generator',
    relatedSlugs: ['social-quote-maker', 'add-text-to-image', 'whatsapp-sticker-maker'],
    ar: {
      name: 'صانع الميمز بالعربية – كتابة عربية متصلة بدون تقطيع',
      title: 'صانع ميمز مجاني – اكتب بالعربية والأردية بحروف متصلة على الصور | حلول الصور',
      description:
        'صمّم ميمز بالعربية والأردية والإنجليزية بحروف متصلة 100% بدون تقطيع مع قوالب 2/3/4 لوحات ومحاكي التغريدات واقتطاع الملصقات بحدود بيضاء وتصدير 1:1 و4:5 و9:16 محلياً.',
      keywords: [
        'صانع ميمز مجاني',
        'صانع ميمز بالعربية',
        'كتابة عربية متصلة على الصور',
        'rtl meme generator',
        'arabic urdu meme maker',
      ],
      h1: 'صانع الميمز بالعربية – كتابة عربية وأردية متصلة بدون تقطيع',
      intro:
        'حوّل أي صورة إلى ميم سريع الانتشار بالعربية والأردية والإنجليزية عبر محرك رسم Canvas يضمن اتصال الحروف تماماً، مع فحص فوري للاتصال، قوالب متعددة اللوحات، تغريدات مزيفة متوافقة مع RTL، وتصدير فوري للريلز وتيك توك محلياً 100%.',
      steps: [
        'ارفع صورة أو ألصقها بـ Ctrl+V أو اختر قالباً جاهزاً (ميم كلاسيكي، شريط علوي، 2/3/4 لوحات، أو تغريدة مزيفة).',
        'اكتب نصك بالعربية أو الأردية أو الإنجليزية مع ضبط تلقائي لاتجاه RTL والحجم والحدود المتصلة.',
        'أضف فقاعة كلام أو ملصق اقتطاع العنصر بحدود بيضاء ثم صدّر PNG/JPG/WebP أو انسخ الصورة فوراً.',
      ],
      faqs: [
        {
          question: 'كيف تضمن الأداة كتابة عربية وأردية متصلة بدون تقطيع؟',
          answer:
            'ترسم الأداة كل سطر كوحدة متصلة كاملة مع ضبط ctx.direction وتثبيت letterSpacing: 0 وتقسيم الأسطر على حدود الكلمات فقط عبر Intl.Segmenter.',
        },
        {
          question: 'هل تعمل الأداة بدون رفع الصور إلى خوادم خارجية؟',
          answer:
            'نعم، تتم المعالجة واقتطاع الملصقات وتوليد التصدير بالكامل داخل ذاكرة متصفحك محلياً 100%.',
        },
        {
          question: 'ما هي مقاسات التصدير الجاهزة للسوشيال ميديا؟',
          answer:
            'تشمل المقاس الأصلي التلقائي، 1:1 (1080×1080)، 4:5 لإنستجرام (1080×1350)، و9:16 لريلز وتيك توك (1080×1920) مع أدلة المناطق الآمنة.',
        },
      ],
    },
    en: {
      name: 'RTL-Safe Meme Generator & Viral Caption Maker',
      title: 'RTL-Safe Meme Generator — Connected Arabic, Urdu & Viral Captions | Image Solutions',
      description:
        'Create viral memes with 100% connected Arabic & Urdu RTL typography, 2/3/4-panel layouts, RTL fake tweet/chat cards, white-outlined subject cutouts & 9:16 export — 100% local.',
      keywords: [
        'rtl meme generator',
        'arabic meme maker connected letters',
        'urdu meme caption creator',
        'fake tweet meme builder rtl',
        'expanding brain meme maker arabic',
      ],
      h1: 'RTL-Safe Meme Generator — Connected Arabic & Urdu Caption Studio',
      intro:
        'Design viral memes in Arabic, Urdu, and English directly in your browser with whole-run connected script shaping, live Connected Letters diagnostics, 2/3/4-panel grids, RTL-mirrored Fake Tweet/Chat cards, and instant 1:1 / 4:5 / 9:16 export.',
      steps: [
        'Upload, drop, paste with Ctrl+V, or pick a trending template (Caption Bar, 2/3/4-panel, or Fake Tweet/Chat).',
        'Write in Arabic, Urdu, or English with automatic RTL detection, script-matched typography, and clean outer strokes.',
        'Add RTL speech bubbles or white-outlined subject cutouts, then export PNG/JPG/WebP or copy straight to clipboard.',
      ],
      faqs: [
        {
          question: 'How does it prevent disconnected or reversed Arabic letters?',
          answer:
            'Each line renders as a complete shaped run with explicit ctx.direction, 0px letter-spacing, and Intl.Segmenter word-boundary wrapping so letters stay joined.',
        },
        {
          question: 'Are my photos or custom memes sent to any server?',
          answer:
            'Never. Canvas compositing, sticker cutouts, and full-resolution exports run 100% locally in your browser.',
        },
        {
          question: 'Which social export ratios and safe guides are built in?',
          answer:
            'Auto, 1:1 Square (1080×1080), 4:5 Portrait (1080×1350), and 9:16 Reels/TikTok (1080×1920) with preview-only Safe Zone overlays.',
        },
      ],
    },
  },
  'ascii-braille-art': {
    slug: 'ascii-braille-art',
    category: 'images',
    toolId: 'ascii-braille-art',
    relatedSlugs: ['pixel-art-mosaic-studio', 'edge-detection-line-art', 'markdown-ascii-table-builder'],
    ar: {
      name: 'محوّل الصورة إلى فن ASCII وبرايل ورموز يونيكود',
      title: 'تحويل الصورة إلى فن ASCII وبرايل – انسخ والصق في ديسكورد مجانًا بدون رفع | حلول الصور',
      description:
        'حوّل أي صورة أو شعار نصي إلى نقاط برايل ورموز ASCII بدقة مذهلة في متصفحك، مع ضبط تلقائي لحدود ديسكورد (2000 حرف) وتصدير PNG بتأثير CRT وSVG وHTML وANSI ملون محلياً.',
      keywords: [
        'تحويل الصورة إلى فن ASCII',
        'صانع فن برايل ديسكورد',
        'نسخ ولصق رموز برايل من الصور',
        'image to braille art',
        'ascii art generator discord',
      ],
      h1: 'تحويل الصورة إلى فن ASCII وبرايل ورموز يونيكود (انسخ لديسكورد مجاناً)',
      intro:
        'اصنع رسومات نصية عالية التفاصيل من صورك وشعاراتك داخل المتصفح عبر محرك Rec. 709 و5 خوارزميات تدرج لنقاط برايل، مع قوالب ديسكورد وإكس وتويتش ومخرجات LTR معزولة تضمن ثبات الأسطر عند النسخ في الواجهة العربية.',
      steps: [
        'ارفع صورة أو اسحبها أو ألصقها عبر Ctrl+V، أو اكتب نصاً لتحويله لبنر رموز، أو شغّل الكاميرا محلياً.',
        'اختر نمط برايل أو ASCII المفصل أو كتل CP437 أو الإيموجي، أو انقر قالب ديسكورد لضبط عدد الأعمدة تلقائياً تحت 2000 حرف.',
        'انسخ النص مباشرةً أو صدّر لوحة CRT خضراء/كهرمانية بصيغة PNG عالية الدقة أو SVG أو ANSI (.ans) أو HTML ملون.',
      ],
      faqs: [
        {
          question: 'كيف تتجنب تبعثر رسمة ديسكورد أو اختفاء المسافات الفارغة؟',
          answer:
            'تتيح الأداة قالب ديسكورد التلقائي تحت 2000 حرف مع استبدال الخلايا الفارغة برمز U+2804 وخيار تغليف الكود ``` للحفاظ على محاذاة الأعمدة.',
        },
        {
          question: 'هل تعمل المعالجة للصور الكبيرة بسلاسة دون تجميد المتصفح؟',
          answer:
            'نعم، تعالج الأداة الصور الكبيرة وحسابات برايل الكثيفة داخل خيط Web Worker منفصل مع إلغاء فوري للمهام القديمة أثناء تحريك أشرطة الضبط.',
        },
        {
          question: 'هل تبقى الصور محمية على جهازي؟',
          answer:
            'نعم تماماً، يعمل التحويل والكاميرا الحية وتوليد PNG وHTML محلياً 100% دون رفع أي صورة إلى الإنترنت.',
        },
      ],
    },
    en: {
      name: 'Image to ASCII, Unicode & Braille Art Generator',
      title: 'Image to ASCII & Braille Art Generator — Copy Paste for Discord Free | Image Solutions',
      description:
        'Convert photos, text banners, GIFs, and webcam frames into crisp Braille dot art, 70-level ASCII, CP437 blocks, and OKLab emoji mosaics locally with Discord 2000-char auto-fit & CRT PNG/SVG/ANS exports.',
      keywords: [
        'image to ascii art generator',
        'image to braille converter discord',
        'unicode braille dot art maker',
        'emoji mosaic oklab converter',
        'terminal crt png ascii exporter',
      ],
      h1: 'Image to ASCII, Unicode & Braille Art Generator (Discord Copy-Paste)',
      intro:
        'Transform images, typed banners, animated GIFs, and webcam feeds into sharp Braille dot matrices, 70-level ASCII gradients, CP437 quadrant blocks, and OKLab emoji mosaics 100% in your browser with Worker acceleration and strict-LTR copy safety.',
      steps: [
        'Upload, drag-drop, paste with Ctrl+V, switch to Text/Banner mode, or enable your local webcam.',
        'Select Braille (Otsu, Floyd-Steinberg, Atkinson, Bayer, Blue Noise), ASCII, CP437, or a Discord/X chat-fit preset.',
        'Copy straight to clipboard or export as 1x–4x CRT PNG, vector SVG, .txt, 24-bit .ans, or colored .html.',
      ],
      faqs: [
        {
          question: 'How does it guarantee output fits Discord 2,000-character messages?',
          answer:
            'Click the Discord preset to automatically solve columns/rows under 1,990 characters, optionally wrap in triple backticks, and enable non-collapsing U+2804 blanks.',
        },
        {
          question: 'Why does the output remain strictly LTR in Arabic and Urdu mode?',
          answer:
            'Multiline ASCII/Braille requires exact left-to-right column alignment; isolating output with direction:ltr and stripping hidden marks ensures copy/paste never breaks.',
        },
        {
          question: 'Are photos or webcam frames uploaded anywhere?',
          answer:
            'Never. Web Worker dithering, Rec. 709 sampling, and all PNG/SVG/HTML/ANS exports execute 100% locally in your browser.',
        },
      ],
    },
  },
  'retro-dither-halftone-glitch': {
    slug: 'retro-dither-halftone-glitch',
    category: 'images',
    toolId: 'retro-dither-halftone-glitch',
    relatedSlugs: ['ascii-braille-art', 'pixel-art-mosaic-studio', 'edge-detection-line-art'],
    ar: {
      name: 'استوديو الهافتون والديذر والغليتش للصور',
      title: 'استوديو الهافتون والديذر والغليتش للصور – تأثير VHS وريزوجراف SVG مجاناً | حلول الصور',
      description:
        'استوديو مجاني داخل المتصفح لتطبيق تأثيرات الديذر الكلاسيكي، ونقاط الهافتون المتجهة SVG، وغليتش شرائط VHS وشاشات CRT عبر WebGL2، وطباعة Risograph بلونين مع قناع الذكاء الاصطناعي وتصدير WebM.',
      keywords: [
        'استوديو الهافتون والديذر والغليتش',
        'تحويل الصورة إلى نقاط صحيفة هافتون',
        'فلتر VHS و CRT وغليتش للصور أونلاين',
        'طباعة ريزوجراف بلونين متراكبين',
        'تأثير Game Boy و Bayer dithering',
      ],
      h1: 'استوديو الهافتون والديذر والغليتش وشرائط VHS للصور (WebGL2 + SVG)',
      intro:
        'حوّل صورك فوراً إلى لوحات مطبوعة بتقنيات الديذر الكلاسيكي (Floyd-Steinberg وAtkinson وBayer وBlue Noise) وشبكات الهافتون النقطية وCMYK المتجهة، مع مظللات WebGL2 حية لتشويش شرائط VHS وانحناء شاشات CRT وطباعة Risograph بلونين في متصفحك بالكامل.',
      steps: [
        'ارفع صورتك أو ألصقها عبر Ctrl+V أو جرّب أحد المظاهر الستة الجاهزة في معرض الأداة بنقرة واحدة.',
        'ادمج تأثيرات الديذر والهافتون والغليتش والريزوجراف، واختر قناع العنصر أو الخلفية بالذكاء الاصطناعي أو الفرشاة اليدوية.',
        'صدّر نتيجتك بصيغ PNG أو PNG شفاف أو JPG أو WebP أو متجه SVG صافي للهافتون أو حلقة WebM متحركة لنسب 1:1 و4:5 و9:16.',
      ],
      faqs: [
        {
          question: 'ما الخوارزميات ولوحات الألوان المتوفرة في قسم الديذر؟',
          answer:
            'يوفر الاستوديو 6 خوارزميات: Floyd-Steinberg وAtkinson وBayer 2×2 و4×4 و8×8 وBlue Noise، مع لوحات 1-Bit وGame Boy وCGA وCommodore 64 وشاشة كهرمانية وY2K ولوحة مخصصة حتى 16 لوناً.',
        },
        {
          question: 'هل يدعم الهافتون تصدير ملفات SVG متجهية للطباعة؟',
          answer:
            'نعم، يمكنك التبديل بين نقاط الصحيفة والخطوط والمعينات وشبكة CMYK المائلة وتصدير شبكة الهافتون كملف SVG متجهي مع خيار ورق شفاف.',
        },
        {
          question: 'كيف تعمل تأثيرات الغليتش وVHS المتحركة بمعدل 60 إطاراً في الثانية؟',
          answer:
            'يعمل محرك WebGL2 مدمج على بطاقة الرسومات لتشغيل انزياح RGB وتشويه خطوط المسح وانحناء CRT وتذبذب تتبع VHS مباشرةً مع احتياط تلقائي عبر Web Worker.',
        },
        {
          question: 'هل يمكن تطبيق التأثير على الشخص فقط أو الخلفية فقط؟',
          answer:
            'نعم، يعيد الاستوديو استخدام محرك عزل العنصر بالذكاء الاصطناعي محلياً لتطبيق المؤثرات على العنصر أو الخلفية فقط، بالإضافة إلى فرشاة تلوين يدوية لقناع الطبقات.',
        },
        {
          question: 'هل يمكن حفظ النتيجة كفيديو متحرك أو مشاركة الإعدادات؟',
          answer:
            'بالتأكيد؛ يمكنك ضبط النسبة على 1:1 أو 4:5 أو 9:16 وتسجيل حلقة فيديو WebM مباشرةً، أو نسخ رابط #retro لمشاركة نفس البذرة والإعدادات.',
        },
      ],
    },
    en: {
      name: 'Retro Dither, Halftone & Glitch Studio',
      title: 'Retro Dither, Halftone & Glitch Studio — WebGL2 VHS, CRT, SVG & WebM | Image Solutions',
      description:
        'Browser-local retro design studio combining 6 dithering algorithms, CMYK & newspaper vector SVG halftones, 60fps WebGL2 VHS/CRT glitches, and 2-color Risograph with AI masks & WebM loops.',
      keywords: [
        'retro dither halftone glitch studio',
        'floyd steinberg bayer blue noise online',
        'vector svg halftone generator free',
        'vhs crt glitch photo editor webgl',
        'risograph two color print effect',
      ],
      h1: 'Retro Dither, Halftone & Glitch Studio (WebGL2, Vector SVG & WebM)',
      intro:
        'Stack classic error-diffusion dithering, rotated newspaper and CMYK halftone screens, 60fps WebGL2 VHS/CRT signal glitches, and two-color Risograph misregistration 100% locally in your browser with AI subject masking and one-click looks.',
      steps: [
        'Upload, drag-drop, or paste an image (Ctrl+V), or preview instantly using one of the 6 one-click gallery looks.',
        'Tune dithering palettes (up to 16 custom colors), halftone frequency/angle, VHS/CRT glitch sliders, or Subject/Background/Brush masks.',
        'Export PNG, Transparent PNG, JPG, WebP, scalable Vector Halftone SVG, or looping 1:1 / 4:5 / 9:16 Animated WebM clips.',
      ],
      faqs: [
        {
          question: 'Which dithering modes and retro palettes are included?',
          answer:
            'Six engines—Floyd-Steinberg, Atkinson, Bayer 2×2/4×4/8×8, and Blue Noise—paired with 1-Bit, Game Boy, CGA, C64, Amber CRT, Y2K Neon, and custom palettes up to 16 colors.',
        },
        {
          question: 'Can I export true scalable Vector SVG halftone dots?',
          answer:
            'Yes—switch between newspaper dots, line screens, diamond grids, or rotated 4-plate CMYK screens and download pure <svg> vector artwork with optional transparent paper.',
        },
        {
          question: 'How does the live 60fps VHS & CRT preview work without lagging?',
          answer:
            'Heavy pixel quantization runs inside a non-blocking Web Worker while WebGL2 shaders animate RGB shifts, scanline tears, VHS tracking, CRT curvature, bloom, and grain at 60fps.',
        },
        {
          question: 'Can I isolate effects to only the foreground subject or background?',
          answer:
            'Yes—choose Subject Only or Background Only to compute a local AI foreground mask, or select Brush Mask to paint areas interactively with apply/erase strokes.',
        },
        {
          question: 'Are my photos or animated WebM exports processed on any server?',
          answer:
            'Never. Everything—AI segmentation, WebGL2 shaders, SVG tracing, and WebM capture—runs 100% privately inside your browser.',
        },
      ],
    },
  },
  'steganography-invisible-watermark': {
    slug: 'steganography-invisible-watermark',
    category: 'images',
    toolId: 'steganography-invisible-watermark',
    relatedSlugs: ['watermark-image', 'image-metadata-viewer', 'encrypt-pdf'],
    ar: {
      name: 'إخفاء رسالة سرية داخل الصورة وعلامة مائية غير مرئية',
      title: 'إخفاء رسالة سرية داخل الصورة وعلامة مائية غير مرئية (AES-GCM وDCT) | حلول الصور',
      description:
        'أداة مجانية لإخفاء النصوص والملفات والصور السرية داخل ملفات PNG محلياً بتشفير AES-GCM 256-bit، وتضمين علامة مائية غير مرئية بتقنية DCT تقاوم ضغط JPEG مع قياس PSNR.',
      keywords: [
        'إخفاء رسالة سرية داخل الصورة',
        'علامة مائية غير مرئية للصور',
        'ستيجانوغرافي تشفير رسالة في PNG',
        'كشف الرسالة المخفية في الصورة',
        'إخفاء صورة داخل صورة مجانا',
      ],
      h1: 'إخفاء رسالة سرية داخل الصورة وعلامة مائية غير مرئية لحماية الملكية (100% محلي)',
      intro:
        'أخفِ رسائلك وملفاتك وصوراً أخرى داخل بكسلات صور PNG بلا فقدان مع ترتيب عشوائي بكلمة مرور وتشفير Web Crypto AES-GCM، وأضف علامة مائية خفية في نطاق الترددات DCT تبقى قابلة للتحقق بعد إعادة الضغط مع خريطة الفروقات 36×.',
      steps: [
        'اختر صورة الغلاف أو ألصقها (Ctrl+V) لمشاهدة السعة المتاحة بالبايت والكيلوبايت.',
        'أدخل النص السري أو الملف أو الصورة المخفية، واضبط عدد بتات التضمين وكلمة المرور وتشفير AES-GCM أو تبويب العلامة المائية DCT.',
        'نزّل صورة PNG الناتجة بأبعادها الأصلية وأرسلها كـ«ملف / مستند» لضمان عدم ضغط البتات السرية.',
      ],
      faqs: [
        {
          question: 'كيف أحمي رسالتي داخل الصورة بكلمة مرور وتشفير قوي؟',
          answer:
            'تستخدم الأداة كلمة المرور لبعثرة أماكن البكسلات عشوائياً، ومع تفعيل خيار AES-GCM تُشفّر البيانات بمفتاح 256-bit عبر واجهة Web Crypto القياسية قبل التضمين.',
        },
        {
          question: 'هل تصمد العلامة المائية غير المرئية (DCT) أمام إعادة الضغط أو تغيير الحجم؟',
          answer:
            'نعم، تُزرع علامة الملكية بتقنية الترددات الوسطى DCT مع تكرار موزّع، مما يتيح التحقق منها واستعادة معرّف المالك ونسبة الثقة حتى بعد ضغط JPEG خفيف أو تغيير طفيف في الأبعاد.',
        },
        {
          question: 'ما هي ميزة إخفاء صورة داخل صورة وكيف تُكشف؟',
          answer:
            'تتيح لك ضغط وتضمين صورة سرية كاملة داخل صورة الغلاف، ثم الضغط على زر «كشف الصورة المخفية بنقرة» لمقارنتها فوراً بسلايدر قبل وبعد.',
        },
        {
          question: 'لماذا تفقد الرسالة عند إرسال الصورة كصورة عادية عبر واتساب أو إنستغرام؟',
          answer:
            'تقوم تلك المنصات بإعادة ضغط الصور تلقائياً بصيغة JPEG مما يغيّر البتات الدنيا LSB؛ لذلك نوصي دائماً بمشاركة بطاقة اللغز أو ملف PNG كـ «ملف / مستند (Document)».',
        },
        {
          question: 'هل يتم إرسال صوري أو كلماتي السرية إلى خادم خارجي؟',
          answer:
            'لا إطلاقاً؛ تعمل خوارزميات التشفير، ومعالج Web Worker، وفحص PSNR، وكشف العلامات المائية محلياً بالكامل داخل متصفحك.',
        },
      ],
    },
    en: {
      name: 'Hidden Message & Invisible Watermark',
      title: 'Hidden Message & Invisible Watermark — AES-GCM LSB PNG & DCT Free | Image Solutions',
      description:
        'Embed AES-GCM encrypted messages, small files, or secret images inside lossless PNG pixels (1–3 bpc LSB) plus JPEG-resilient DCT invisible ownership watermarks 100% locally.',
      keywords: [
        'hide message in image steganography',
        'invisible watermark dct verify ownership',
        'aes gcm lsb png encoder decoder',
        'secret image in image stego tool',
        'shareable steganography puzzle card png',
      ],
      h1: 'Hidden Message & Invisible Watermark Studio (AES-GCM LSB & DCT)',
      intro:
        'Conceal secret text, binary files, or an entire hidden photo inside lossless PNG pixels using password-seeded shuffling and Web Crypto AES-GCM, or embed a mid-band DCT ownership watermark that survives mild JPEG recompression.',
      steps: [
        'Upload, drop, or paste (Ctrl+V) a cover photo and check the live lossless capacity meter.',
        'Hide UTF-8 text, a file, or a secret image with 1–3 LSB bits + optional AES-GCM password, or embed a 16-char DCT Owner ID.',
        'Verify imperceptibility with PSNR & 36× diff view, export lossless PNG at native dimensions, and share as an uncompressed File/Document.',
      ],
      faqs: [
        {
          question: 'How does password security work for hidden LSB payloads?',
          answer:
            'Your password deterministically seeds the pseudo-random pixel permutation and optionally derives a 256-bit AES-GCM key via 120,000-iteration PBKDF2 in Web Crypto.',
        },
        {
          question: 'Why does the DCT invisible watermark survive mild JPEG compression?',
          answer:
            'Unlike spatial LSB bits, the DCT watermark modulates mid-band 8×8 luminance frequencies with redundant block voting, surviving mild JPEG saves and slight resizing.',
        },
        {
          question: 'How does Secret-Image-in-Image fit a second photo cleanly?',
          answer:
            'The studio adaptively sizes your secret photo inside the cover’s exact opaque-pixel byte budget and includes a one-click Reveal tool with a Before/After wipe preview.',
        },
        {
          question: 'Why shouldn’t I send encoded LSB PNGs as regular photos on WhatsApp or X?',
          answer:
            'Social platforms recompress photo uploads to lossy JPEG, wiping LSB data. Always send the exported PNG or Shareable Puzzle Card as an uncompressed File/Document.',
        },
        {
          question: 'Are any cover images, payloads, or passwords uploaded to a server?',
          answer:
            'Never. Every Web Crypto call, Worker pixel shuffle, DCT correlation, and PNG export executes 100% locally in your browser.',
        },
      ],
    },
  },
  'audio-visualizer-audiogram': {
    slug: 'audio-visualizer-audiogram',
    category: 'files',
    toolId: 'audio-visualizer-audiogram',
    relatedSlugs: ['video-trimmer-aspect-resizer', 'audio-trimmer-ringtone-maker', '3d-ken-burns-motion-photo'],
    ar: {
      name: 'صانع فيديو موجات الصوت والبودكاست',
      title: 'صانع فيديو موجات الصوت والبودكاست (MP4/WebM وكلمات متزامنة) | حلول الصور',
      description:
        'صمّم فيديوهات موجات صوتية احترافية للبودكاست والقرآن والريلز بمقاسات 9:16 و1:1 و16:9 مع نصوص عربية متزامنة كلمة بكلمة وتصدير MP4/WebM 1080p في متصفحك مجاناً.',
      keywords: [
        'صانع فيديو موجات الصوت والبودكاست',
        'تحويل الصوت إلى فيديو للموبايل والريلز',
        'أوديوجرام عربي كلمات متزامنة',
        'فيديو تلاوة قرآن موجات صوتية',
        'صانع موجات صوتية MP4 محلي',
      ],
      h1: 'صانع فيديو موجات الصوت والبودكاست والريلز بكلمات متزامنة (100% محلي)',
      intro:
        'حوّل حلقات البودكاست والتلاوات والملفات الصوتية أو تسجيلات الميكروفون إلى فيديوهات أوديوجرام جذابة بأبعاد 9:16 و1:1 و4:5 و16:9، مع 5 أنماط طيف صوتي ونبض تفاعلي للغلاف وكلمات عربية متصلة كلمة بكلمة.',
      steps: [
        'ارفع ملف MP3 أو WAV أو M4A أو OGG أو سجّل بالميكروفون، ثم اختر صورة الغلاف والشعار.',
        'حدد مقتطف 15 أو 30 أو 60 ثانية من شريط الموجة، واختر القالب المناسب (تلاوة، نشيد، بودكاست، Lo-Fi) وأبعاد العرض.',
        'ألصق الكلمات أو استورد ملف SRT/VTT (أو استعمل المزامنة بالضغط)، ثم صدّر فيديو MP4/WebM بدقة 720p أو 1080p محلياً.',
      ],
      faqs: [
        {
          question: 'كيف أحوّل مقطع بودكاست أو تلاوة إلى فيديو ريلز 9:16 بسهولة؟',
          answer:
            'ارفع الملف الصوتي واختر مدة 15 أو 30 أو 60 ثانية من مسطرة الموجة، ثم حدد نسبة 9:16 وفعّل المناطق الآمنة أثناء المعاينة لترتيب النصوص والغلاف بعيداً عن أزرار التطبيقات.',
        },
        {
          question: 'هل تدعم الكلمات المتحركة اللغة العربية والأردية دون تقطيع للحروف؟',
          answer:
            'نعم، يضبط محرك Canvas اتجاه RTL الصحيح مع خطوط عربية واضحة لترسم الكلمات متصلة وتُميّز الكلمة المنطوقة لحظياً فوق الموجات.',
        },
        {
          question: 'ماذا أفعل إذا لم يتوفر لدي ملف توقيت SRT أو VTT؟',
          answer:
            'يمكنك لصق الكلمات كأسطر عادية أو الضغط على «وضع المزامنة بالضغط (Tap-to-Sync)» لتحديد لحظة بداية كل جملة أثناء الاستماع وبناء ملف SRT تلقائياً.',
        },
        {
          question: 'ما هي خيارات الجودة ومعدل الإطارات عند التصدير؟',
          answer:
            'يمكنك التصدير بصيغة MP4 (H.264 + AAC) أو WebM (VP9 + Opus) بدقة 720p أو 1080p وبمعدل 30 أو 60 إطاراً في الثانية، أو حفظ بوستر PNG ثابت فوراً.',
        },
        {
          question: 'هل يتم إرسال ملفاتي الصوتية أو تسجيلاتي إلى خادم خارجي؟',
          answer:
            'لا؛ تجري جميع مراحل فك ترميز الصوت، ورسم الإطارات في Web Worker، وتجميع ملف الفيديو داخل متصفحك فقط دون رفع أي بيانات.',
        },
      ],
    },
    en: {
      name: 'Audio Visualizer & Audiogram Video Maker',
      title: 'Audio Visualizer & Audiogram Video Maker — MP4 Reels & Synced Captions | Image Solutions',
      description:
        'Create MP4/WebM audiogram videos from MP3/WAV/M4A/OGG audio or mic recordings with 5 spectrum styles, beat-reactive cover pulse, 15/30/60s clip scrubber & RTL captions 100% locally.',
      keywords: [
        'audio visualizer audiogram maker',
        'podcast reel video waveform generator',
        'synced word captions mp4 webm online',
        'circular audio spectrum creator free',
        'quran nasheed audiogram video maker',
      ],
      h1: 'Audio Visualizer & Audiogram Video Maker (MP4 / WebM & Synced Captions)',
      intro:
        'Turn podcasts, songs, voice memos, or recitations into social-ready 9:16, 1:1, 4:5, or 16:9 audiogram videos 100% locally using Web Audio API, OfflineAudioContext, Radix-2 FFT inside a Web Worker, and WebCodecs.',
      steps: [
        'Upload an MP3/WAV/M4A/OGG track, record from your microphone, or load the built-in synth demo and attach cover artwork.',
        'Pick a 15s, 30s, or 60s highlight on the waveform scrubber, choose an aspect ratio & style preset (Quran, Nasheed, Podcast, Lo-Fi).',
        'Import .SRT/.VTT captions or tap-to-sync plain lyrics, then render deterministic 720p/1080p MP4/WebM video or save a PNG poster.',
      ],
      faqs: [
        {
          question: 'What visualizers and presets are included in the Audiogram Studio?',
          answer:
            'You get 5 live-reactive Canvas visualizers—Bars, Mirrored Bars, Circular Spectrum, Waveform Line, and Particles—with smoothing/beat pulse sliders and 4 instant presets (Quran, Nasheed, Podcast, Lo-Fi).',
        },
        {
          question: 'How does Manual Tap-to-Sync work for lyrics or speech?',
          answer:
            'Paste un-timed lines into the caption box, click Tap-to-Sync Mode, and tap on each phrase while listening to automatically generate accurate SRT word-level cues.',
        },
        {
          question: 'Are social Reels/Shorts Safe-Zone guides included in the exported video?',
          answer:
            'No. Safe-Zone overlays are strictly preview-only guides so you can position your title, spectrum, and captions cleanly without appearing in your rendered MP4, WebM, or PNG.',
        },
        {
          question: 'How is audio-video sync kept accurate during MP4 and WebM export?',
          answer:
            'Export renders the exact trimmed range deterministically through OfflineAudioContext (48kHz stereo) and computes per-frame Radix-2 FFT data inside an OffscreenCanvas Web Worker.',
        },
        {
          question: 'Does any audio recording or track leave my device?',
          answer:
            'Never. Everything runs 100% client-side in your browser with zero backend uploads.',
        },
      ],
    },
  },
  'lut-film-color-grader': {
    slug: 'lut-film-color-grader',
    category: 'images',
    toolId: 'lut-film-color-grader',
    relatedSlugs: ['image-filters', 'color-replacer-duotone', 'adjust-image'],
    ar: {
      name: 'محرر ألوان LUT ولوك الأفلام',
      title: 'محرر ألوان LUT ولوك الأفلام (.cube / Hald CLUT ومطابقة الألوان) | حلول الصور',
      description:
        'محرر ألوان سينمائي بـ WebGL2 في متصفحك: استيراد .cube وHald CLUT، 8 لوكات أفلام، منحنيات RGB، خلاط HSL، مطابقة ألوان أي صورة مرجعية، وتصدير .cube (33³) وZIP محلياً مجاناً.',
      keywords: [
        'محرر ألوان LUT ولوك الأفلام',
        'تلوين الصور مثل الأفلام .cube',
        'مطابقة ألوان صورة مرجعية',
        'تحويل Hald CLUT إلى LUT',
        'منحنيات RGB وخلاط HSL للصور',
      ],
      h1: 'محرر ألوان LUT ولوك الأفلام السينمائية ومطابقة الألوان (100% محلي)',
      intro:
        'امنح صورك طابعاً سينمائياً فورياً عبر محرك WebGL2 الثلاثي الأبعاد: ركّب ملفات .cube (1D/3D) أو صور Hald CLUT، أو استخدم 8 لوكات أفلام جاهزة، أو انقل إضاءة وألوان أي صورة مرجعية تلقائياً مع مخططات Histogram وWaveform الحية.',
      steps: [
        'ارفع صورتك أو اسحبها أو الصقها عبر Ctrl+V، أو اختبر الإعدادات مباشرة على صورة المعايرة المدمجة.',
        'اختر لوك فيلم جاهز أو ارفع ملف .cube / Hald CLUT، ثم اضبط التعريض والمنحنيات وخلاط HSL والتدرج اللوني أو طابق لوك صورة مرجعية.',
        'صدّر الصورة بالدقة الكاملة (PNG/JPG/WebP)، أو صورة مقارنة قبل/بعد، أو ملف .cube (33³)، أو لون حتى 100 صورة في ZIP.',
      ],
      faqs: [
        {
          question: 'ما ملفات الـ LUT التي يمكنني استيرادها وتصديرها في المحرر؟',
          answer:
            'يمكنك استيراد ملفات .cube القياسية (ثلاثية الأبعاد 3D وأحادية 1D) وكذلك صور Hald CLUT المربعة بصيغة PNG، كما يمكنك حرق كامل تعديلاتك في ملف .cube (33³) جديد للاستخدام في DaVinci Resolve أو Premiere.',
        },
        {
          question: 'كيف تعمل ميزة «مطابقة هذا اللوك» (Match This Look) من صورة مرجعية؟',
          answer:
            'يحلل المحرك إحصائيات اللون والإضاءة في فضاء CIE L*a*b* للصورة المرجعية وينقل توازنها وتباينها إلى صورتك عبر خوارزمية Reinhard الفورية مع إمكانية ضبط قوة التأثير.',
        },
        {
          question: 'هل يعمل المحرر بسلاسة على الصور الكبيرة والأجهزة بدون WebGL2؟',
          answer:
            'نعم، يقسم المحرك الصور الكبيرة تلقائياً إلى بلاطات متداخلة لتفادي حدود الذاكرة، ويتعافى من فقدان السياق مع وجود محرك Canvas 2D احتياطي يطابق جميع التأثيرات.',
        },
        {
          question: 'هل يمكنني تلوين دفعة صور كاملة ومشاركة الإعدادات؟',
          answer:
            'نعم، يدعم تبويب «مطابقة ودُفعات» تطبيق اللوك على ما يصل إلى 100 صورة بالدقة الكاملة وتنزيلها في ملف ZIP واحد، مع ميزة نسخ رابط الإعدادات #lut=... لمشاركة الوصفة بضغطة زر.',
        },
        {
          question: 'هل تُرفع صوري أو ملفات .cube إلى أي خادم خارجي؟',
          answer:
            'لا إطلاقاً؛ جميع الحسابات الرسومية عبر WebGL2 ومطابقة الألوان وحزم ملفات ZIP تجري 100% محلياً داخل متصفحك.',
        },
      ],
    },
    en: {
      name: 'LUT & Film Look Color Grader',
      title: 'LUT & Film Look Color Grader — .cube, Hald CLUT & Look Match | Image Solutions',
      description:
        '100% client-side WebGL2 film color grading studio: apply 1D/3D .cube & Hald CLUTs, tone curves, 6-band HSL, CIE L*a*b* Match Look, live scopes, 33³ .cube bake & 100-image batch ZIP.',
      keywords: [
        'lut film color grader online',
        'apply .cube lut to photo webgl2',
        'match color look reference image lab',
        'hald clut png to cube exporter',
        'batch photo color grading zip',
      ],
      h1: 'LUT & Film Look Color Grader (.cube, Hald CLUT & Match Look)',
      intro:
        'Grade photos with cinema precision in real time via WebGL2 (with tiled high-res processing and Canvas 2D fallback): load .cube or Hald CLUTs, sculpt Fritsch-Carlson Tone Curves & 6-band HSL, match any reference image look in CIE L*a*b*, and export 33³ .cube LUTs or 100-photo ZIP batches.',
      steps: [
        'Upload, drag-drop, or paste (Ctrl+V) a photo—or explore immediately with the built-in calibration scene.',
        'Apply one of 8 procedural film looks, import a .cube / Hald CLUT file, or drop a reference frame for automatic CIE L*a*b* Match Look.',
        'Monitor RGB/Luma Histogram & Waveform scopes as you dial Curves, HSL, Split Toning & Halation, then export PNG/JPG/WebP, Before/After PNG, 33³ .cube, or Batch ZIP.',
      ],
      faqs: [
        {
          question: 'Which LUT formats are supported for import and export?',
          answer:
            'You can import 1D and 3D .cube LUTs plus square Hald CLUT PNGs, and bake your combined grade stack (including Match Look and Curves) into a standard 33³ .cube file.',
        },
        {
          question: 'How does "Match This Look" transfer color from a reference photo?',
          answer:
            'It computes CIE L*a*b* mean and standard deviation across both your source image and reference frame using Reinhard color transfer, then lets you blend strength smoothly and even bake it into a .cube LUT.',
        },
        {
          question: 'Are high-resolution photos and non-WebGL2 browsers handled safely?',
          answer:
            'Yes. Large images are automatically tiled on WebGL2 with overlap margin, context loss triggers safe restoration, and a full Canvas 2D fallback matches the pipeline identically.',
        },
        {
          question: 'Can I batch grade multiple photos and share looks?',
          answer:
            'Yes. Batch mode processes up to 100 photos at full resolution into one downloadable ZIP, and Share Look URL encodes the entire grade into a shareable #lut=... URL hash.',
        },
        {
          question: 'Do any photos, reference frames, or custom LUTs leave my device?',
          answer:
            'Never. All shaders, Lab color math, and ZIP compression run 100% locally in your browser.',
        },
      ],
    },
  },
  'face-plate-anonymizer': {
    slug: 'face-plate-anonymizer',
    category: 'images',
    toolId: 'face-plate-anonymizer',
    relatedSlugs: ['draw-blur-image', 'remove-exif', 'smart-image-ocr-docx'],
    ar: {
      name: 'إخفاء الوجوه ولوحات السيارات تلقائيًا',
      title: 'إخفاء الوجوه ولوحات السيارات تلقائيًا وحذف GPS (100% محلي) | حلول الصور',
      description:
        'اكتشف وأخفِ الوجوه ولوحات السيارات وأرقام الهواتف والإيميلات داخل متصفحك بدون رفع: حرق نهائي للبيكسلات، استثناء الجمهور، لقطات الفيديو، دفعة 50 صورة ZIP وتقرير أعداد فقط.',
      keywords: [
        'إخفاء الوجوه ولوحات السيارات تلقائيا',
        'تمويه الوجوه في الصور',
        'طمس لوحة السيارة محليا',
        'حذف موقع GPS من الصورة',
        'إخفاء رقم الهاتف والإيميل في لقطة الشاشة',
      ],
      h1: 'إخفاء الوجوه ولوحات السيارات تلقائيًا وحماية الخصوصية محليًا',
      intro:
        'احمِ خصوصية الأشخاص والمركبات والبيانات الشخصية في صورك ولقطات الفيديو مباشرة داخل متصفحك: كشف تلقائي للوجوه ولوحات السيارات مع OCR محلي اختياري للهواتف والإيميلات، وحرق نهائي للبيكسلات وإزالة GPS.',
      steps: [
        'ارفع صورة أو اسحبها أو الصقها عبر Ctrl+V، أو حمّل فيديو والتقط الإطار المناسب.',
        'شغّل «فحص الخصوصية الذكي» واضغط على أي وجه لإبقائه ظاهرًا عند الحاجة، أو ارسم مربعات يدوية.',
        'اختر نمط الإخفاء (الشريط الأسود هو الأقوى) ثم صدّر الصورة أو دفعة ZIP حتى 50 صورة أو تقرير الأعداد JSON/HTML.',
      ],
      faqs: [
        {
          question: 'هل تعمل أداة إخفاء الوجوه ولوحات السيارات بدون إنترنت أو رفع للصور؟',
          answer:
            'نعم، تعمل بالكامل داخل جهازك باستخدام FaceDetector المدمج أو Web Worker محلي مع حرق نهائي للبيكسلات وإزالة GPS دون إرسال أي ملف إلى أي خادم.',
        },
        {
          question: 'هل يمكنني كشف أرقام الهواتف والإيميلات في لقطات الشاشة؟',
          answer:
            'نعم، فعّل خيار OCR المحلي ضمن «فحص الخصوصية الذكي» ليتم تحديد أرقام الهواتف والإيميلات وأكواد اللوحات بالاعتماد على ملفات Tesseract المحلية فقط.',
        },
        {
          question: 'كيف أُبقي وجهًا واحدًا ظاهرًا وأخفي باقي وجوه الجمهور؟',
          answer:
            'بعد انتهاء الفحص، اضغط مباشرة على المربع الذي تريد إبقاءه ظاهرًا ليتحول إلى «مستثنى»، بينما تُخفى جميع الوجوه والعناصر الأخرى تلقائيًا.',
        },
        {
          question: 'ما الفرق الأمني بين الشريط الأسود والتمويه أو البكسل؟',
          answer:
            'الشريط الأسود أو اللون المصمت يستبدلان البيكسلات بالكامل وهو الخيار الأقوى لإخفاء الأسرار، بينما التمويه الخفيف أو البكسل قد يبقي بعض القرائن البصرية.',
        },
        {
          question: 'هل يحتوي تقرير JSON/HTML على أي صور أو نصوص حساسة؟',
          answer:
            'لا مطلقاً؛ يضم التقرير الأعداد والإحصاءات فقط حسب النوع وحالة إزالة EXIF/GPS دون تخزين أي صورة أو بيانات شخصية.',
        },
      ],
    },
    en: {
      name: 'Face & Plate Anonymizer',
      title: 'Face & Plate Anonymizer — Auto Redact, Crowd Protect & GPS Scrub | Image Solutions',
      description:
        '100% client-side tool to auto-detect and permanently redact faces, license plates, phones & emails with video-frame capture, 50-image batch ZIP, EXIF GPS stripping & counts-only reports.',
      keywords: [
        'face and plate anonymizer offline',
        'auto blur faces license plates browser',
        'redact phone email screenshot locally',
        'batch anonymize photos zip exif gps',
        'protect the crowd face redaction',
      ],
      h1: 'Face & Plate Anonymizer (100% On-Device Privacy Redaction)',
      intro:
        'Detect and permanently burn out faces, license plates, phone numbers, and emails locally inside your browser—with native FaceDetector or Web Worker fallback, video-frame capture, 50-image batch ZIP, and lossless EXIF GPS stripping.',
      steps: [
        'Upload, drag-drop, or paste (Ctrl+V) an image, or load an MP4/WebM/MOV video to capture a still frame.',
        'Run Smart Privacy Sweep (optionally enabling local OCR for phones, emails & plates), click any box to protect/keep visible, or draw manual boxes.',
        'Choose a style (Black Bar recommended for secrets), then download burned-in PNG/JPG/WebP, Before/After PNG, 50-photo Batch ZIP, or counts-only JSON/HTML report.',
      ],
      faqs: [
        {
          question: 'Do my images or videos ever leave my device?',
          answer:
            'No. Detection, permanent pixel redaction, EXIF GPS stripping, and batch ZIP export run 100% locally in your browser with zero uploads and zero CDN calls.',
        },
        {
          question: 'Can it find phone numbers and email addresses in screenshots?',
          answer:
            'Yes. Enable the optional local OCR checkbox before Smart Privacy Sweep to reuse bundled offline Tesseract assets and flag emails, phones, and plate-like codes.',
        },
        {
          question: 'How does "protect the crowd" selective face toggle work?',
          answer:
            'Click any detected box on the canvas or in the region list to toggle it between Redacted and Visible while all other detected items remain hidden.',
        },
        {
          question: 'Is blur or pixelate safe for hiding secrets?',
          answer:
            'The app explicitly warns that light blur and pixelation are weaker than an opaque Black Bar or Solid Color, which completely overwrite the original pixel values.',
        },
        {
          question: 'What gets exported in the JSON/HTML redaction report?',
          answer:
            'Only aggregate counts (dimensions, style, GPS scrubbed status, and counts per category). Zero image data and zero raw personal text are ever written.',
        },
      ],
    },
  },
  'long-screenshot-stitcher': {
    slug: 'long-screenshot-stitcher',
    category: 'images',
    toolId: 'long-screenshot-stitcher',
    relatedSlugs: ['collage-maker', 'seamless-carousel-splitter', 'merge-pdf'],
    ar: {
      name: 'دمج لقطات الشاشة في صورة طويلة تلقائيًا',
      title: 'دمج لقطات الشاشة في صورة طويلة تلقائيًا بدون رفع (PDF / ZIP) | حلول الصور',
      description:
        'ادمج من 2 إلى 50 لقطة شاشة عموديًا أو أفقيًا أو بانوراما داخل متصفحك: كشف التداخل تلقائيًا، حذف الهيدر والكيبورد، معاينة وسحب الوصلات، وتصدير PNG أو PDF متعدد الصفحات أو ZIP.',
      keywords: [
        'دمج لقطات الشاشة في صورة طويلة',
        'تجميع سكرين شوت المحادثات',
        'دمج لقطات الشاشة تلقائيا بدون برامج',
        'حذف لوحة المفاتيح والهيدر من لقطات الشاشة',
        'تحويل عدة لقطات شاشة إلى PDF',
      ],
      h1: 'دمج لقطات الشاشة في صورة طويلة تلقائيًا (100% داخل متصفحك)',
      intro:
        'حوّل محادثاتك وإيصالاتك ولقطات التصفح المتتابعة إلى صورة طويلة واحدة متصلة بنقرة واحدة: كشف ذكي للتداخل داخل Web Worker، حذف الشرائط الثابتة والكيبورد، سحب يدوي لضبط الوصلات، وتصدير آمن بصيغة PNG/JPG/WebP أو PDF أو ZIP.',
      steps: [
        'أضف من 2 إلى 50 لقطة شاشة مرتبة بالسحب والإفلات أو Ctrl+V، أو اختبر فورًا على اللقطات التجريبية.',
        'فعّل وضع المحادثة / الإيصال لحذف الهيدر الثابت ولوحة المفاتيح، وراجع الوصلات منخفضة الثقة بسحبها يدويًا.',
        'أضف إطار عرض بسيط أو مربعات تمويه خصوصية عند الحاجة، ثم نزّل الصورة أو صفحات A4 أو ملف PDF أو ZIP.',
      ],
      faqs: [
        {
          question: 'هل تُرفع لقطات الشاشة الخاصة بي إلى أي خادم خارجي؟',
          answer:
            'لا إطلاقاً؛ يجري كشف التداخل وحذف الشرائط الثابتة والرسم بالتقسيم وتوليد PDF أو ZIP بنسبة 100% داخل متصفحك دون رفع أي صورة.',
        },
        {
          question: 'كيف تزيل الأداة الهيدر العلوي ولوحة المفاتيح المتكررة في المحادثات؟',
          answer:
            'يحلل وضع «المحادثة / الإيصال التلقائي» تشابه الصفوف العلوية والسفلية عبر جميع اللقطات، فيقص شريط الحالة والعنوان والكيبورد والأشرطة السفلية الثابتة قبل حساب التداخل.',
        },
        {
          question: 'هل يمكنني تعديل مكان الوصلة يدويًا إذا كان التداخل غير دقيق؟',
          answer:
            'نعم، كل وصلة تعرض شارة ثقة، وعند الضغط عليها تظهر معاينة مكبّرة يمكنك سحبها مباشرة أو تحريك منزلق التداخل لضبطها بدقة البكسل.',
        },
        {
          question: 'ماذا يحدث عندما تكون الصورة المدمجة طويلة جدًا وتتجاوز حد المتصفح؟',
          answer:
            'يقوم المحرك تلقائيًا بالتقسيم إلى أجزاء آمنة تحترم حد Canvas بالمتصفح (~16,000 بكسل)، ويمكنك أيضًا اختيار تقسيم A4 أو 1080×1920 وتنزيل الكل في ملف ZIP أو PDF متعدد الصفحات.',
        },
        {
          question: 'هل تدعم الأداة إخفاء الأسماء والأرقام وحذف بيانات EXIF؟',
          answer:
            'نعم، يضم تبويب «الخصوصية» أداة لرسم مربعات تمويه يدوية على الأسماء والصور الشخصية والأرقام، مع خيار إزالة بيانات EXIF/GPS تلقائيًا عند التصدير.',
        },
      ],
    },
    en: {
      name: 'Long Screenshot Stitcher',
      title: 'Long Screenshot Stitcher — Auto Merge Scrolling Chats & Receipts | Image Solutions',
      description:
        '100% client-side tool to stitch 2–50 screenshots vertically, horizontally, or as a panorama: remove sticky headers/keyboards, drag-adjust seams, blur PII & export PNG/PDF/ZIP.',
      keywords: [
        'long screenshot stitcher online',
        'merge scrolling screenshots automatically',
        'stitch chat screenshots remove keyboard',
        'combine screenshots to multi page pdf',
        'panorama screenshot stitcher browser',
      ],
      h1: 'Long Screenshot Stitcher (Auto-Overlap & Scrolling Chat Merger)',
      intro:
        'Merge 2–50 ordered screenshots seamlessly inside your browser with Web Worker overlap detection, automatic sticky header and keyboard trimming, draggable seam inspection, simple Canvas frames, privacy blur, and tiled PNG/JPG/WebP, PDF, or ZIP export.',
      steps: [
        'Add 2–50 screenshots via file picker, drag-drop, or Ctrl+V paste (or explore immediately with the built-in Demo Chat).',
        'Use Scrolling Chat/Receipt mode to trim repeating top/bottom bars, check confidence badges, and drag any seam preview to adjust overlap precisely.',
        'Optionally add a simple device frame, max-width preset (1080px), or manual privacy blur boxes, then download PNG/JPG/WebP, multi-page PDF, or ZIP parts.',
      ],
      faqs: [
        {
          question: 'Are my screenshots ever uploaded to a server?',
          answer:
            'Never. Overlap detection runs inside a local Web Worker, and rendering, EXIF stripping, PDF generation, and ZIP packaging happen 100% on your device.',
        },
        {
          question: 'How does Scrolling Chat / Receipt mode remove keyboards and sticky headers?',
          answer:
            'It detects repeating top and bottom luminance bands across all frames and trims status bars, sticky headers, on-screen keyboards, and bottom composer bars before matching overlaps.',
        },
        {
          question: 'Can I fix a low-confidence seam manually?',
          answer:
            'Yes. Every seam displays a confidence badge, and clicking it opens a zoomed seam preview you can drag directly or fine-tune with a pixel slider.',
        },
        {
          question: 'How are ultra-tall screenshots handled safely in the browser?',
          answer:
            'Tiled rendering honors a ~16,000 px canvas edge limit and automatically splits oversized outputs into numbered parts for ZIP or multi-page PDF export.',
        },
        {
          question: 'Does it support horizontal stitching, panorama shift, and privacy blurring?',
          answer:
            'Yes. Switch between Vertical, Horizontal, and feature-based Panorama shift modes, draw manual blur boxes over names or avatars, and strip EXIF metadata on export.',
        },
      ],
    },
  },
  'image-to-svg-vectorizer': {
    slug: 'image-to-svg-vectorizer',
    category: 'images',
    toolId: 'image-to-svg-vectorizer',
    relatedSlugs: ['edge-detection-line-art', 'convert-image', 'pixel-art-mosaic-studio'],
    ar: {
      name: 'محوّل الصورة إلى SVG – تحويل الشعار إلى متجه',
      title: 'محوّل الصورة إلى SVG – تحويل الشعار إلى متجه نظيف (Potrace & DXF) | حلول الصور',
      description:
        'حوّل الصور والشعارات (PNG/JPG/WebP) إلى SVG متجه نظيف داخل متصفحك بدون رفع: تتبع Potrace ومنحنيات Bezier، ألوان OKLab حتى 32، وضع تنظيف الشعارات، تصدير DXF/PDF ومقارنة حية 1600%.',
      keywords: [
        'تحويل الصورة إلى SVG',
        'تحويل الشعار إلى متجه',
        'تحويل PNG إلى SVG بدون رفع',
        'تحويل صورة إلى DXF للكريكت والليزر',
        'تتبع الشعارات Potrace اونلاين',
      ],
      h1: 'محوّل الصورة إلى SVG – تحويل الشعار إلى متجه (100% محليًا)',
      intro:
        'حوّل الشعارات والرسوميات النقطية إلى مسارات SVG نقية عالية الدقة عبر محرك Potrace مع منحنيات Bezier وتكميم OKLab متعدد الألوان (2–32)، ومحاذاة تلقائية للشعارات، وقوالب Cricut والليزر، ومقارنة حية حتى تكبير 1600%.',
      steps: [
        'ارفع صورة الشعار أو اسحبها أو الصقها عبر Ctrl+V، أو ابدأ مباشرة بالشعار التجريبي المدمج.',
        'اختر بين الوضع أحادي اللون (Potrace) أو متعدد الألوان (OKLab من 2 إلى 32) وفعّل تنظيف الشعارات أو قوالب القص.',
        'قارن الأصل بالمتجه عند تكبير حتى 1600% مع متابعة نسبة التطابق، ثم نزّل SVG أو DXF أو PDF متجه حقيقي.',
      ],
      faqs: [
        {
          question: 'هل تُرفع صوري أو شعاراتي إلى أي خادم خارجي عند التحويل إلى SVG؟',
          answer:
            'لا إطلاقًا؛ تتم جميع مراحل تتبع الحواف وتكميم OKLab وحساب نسبة التطابق وتوليد ملفات SVG وDXF وPDF داخل متصفحك عبر Web Worker.',
        },
        {
          question: 'ما الفرق بين التتبع أحادي اللون Potrace ومتعدد الألوان OKLab؟',
          answer:
            'وضع Potrace مثالي للشعارات أحادية اللون والخطوط والأختام والقص بالليزر عبر عتبة Otsu التلقائية، بينما يوزع وضع OKLab الصورة إلى 2–32 طبقة لونية إدراكية متراكبة.',
        },
        {
          question: 'هل تدعم الأداة التصدير المباشر لآلات Cricut والقص بالليزر؟',
          answer:
            'نعم، تتضمن قوالب جاهزة «Cricut / فينيل» و«قص بالليزر (خطوط)» مع تصدير DXF R12 بمقياس المليمتر وطبقات مفصولة لكل لون، وملف PDF متجه حقيقي.',
        },
        {
          question: 'كيف تعمل ميزة تنظيف الشعارات ومحاذاة الزوايا تلقائيًا؟',
          answer:
            'تقوم ميزة Logo-Clean Auto-Snap بتصحيح الحواف شبه الأفقية وشبه الرأسية الناتجة عن تعرّج البكسلات وإزالة العقد الزائدة لجعل الشعار حادًا ومناسبًا للطباعة والويب.',
        },
        {
          question: 'كيف أتحقق من دقة النتيجة قبل التنزيل؟',
          answer:
            'استخدم وضع منزلق المقارنة أو التراكب أو جنبًا إلى جنب عند تكبير يصل إلى 1600%، وراقب نسبة التطابق الحية (Fidelity Score) وعدد المسارات والعقد في الشريط العلوي.',
        },
      ],
    },
    en: {
      name: 'Image to SVG Vectorizer',
      title: 'Image to SVG Vectorizer — Logo Tracer, OKLab Multi-Color & DXF | Image Solutions',
      description:
        '100% client-side raster-to-SVG vectorizer: Potrace contour tracing, cubic Bezier curves, OKLab k-means (2–32 colors), Logo-Clean Auto-Snap, Cricut/Laser DXF & Vector PDF, and live 1600% diff view.',
      keywords: [
        'image to svg vectorizer online',
        'convert png logo to clean svg',
        'potrace oklab multi color svg tracer',
        'png to dxf cricut laser cutter',
        'svg diff view fidelity score',
      ],
      h1: 'Image to SVG Vectorizer (Potrace, OKLab Multi-Color & DXF Export)',
      intro:
        'Trace PNG, JPG, and WebP logos into crisp, scalable SVG paths entirely inside your browser using a Web Worker Potrace engine, OKLab k-means color quantization (2–32 layers), Logo-Clean Auto-Snap, Cricut/Laser cutting presets, and a live 1600% fidelity diff view.',
      steps: [
        'Upload a logo or image via picker, drag-drop, or Ctrl+V paste (or test immediately with the built-in geometric emblem).',
        'Select Monochrome Potrace or Multi-Color OKLab (2–32 colors), adjust curve tolerance and speckle removal, and toggle Logo-Clean Auto-Snap or a cutting preset.',
        'Inspect razor-sharp edges at up to 1600% zoom with live fidelity scoring, then copy SVG or download SVG, DXF R12, or true Vector PDF.',
      ],
      faqs: [
        {
          question: 'Are my logos or images ever uploaded to a server?',
          answer:
            'Never. Every stage—preprocessing, OKLab quantization, Potrace contour tracing, fidelity scoring, and SVG/DXF/PDF export—runs 100% locally in your browser.',
        },
        {
          question: 'How does Multi-Color OKLab differ from Monochrome Potrace?',
          answer:
            'Monochrome Potrace traces a single crisp ink layer using Otsu or manual thresholding for stamps and laser cuts. Multi-Color OKLab perceptually clusters 2–32 colors into clean stacked layers.',
        },
        {
          question: 'What is Logo-Clean Auto-Snap?',
          answer:
            'It snaps near-horizontal and near-vertical polygon segments caused by pixel stair-stepping onto true orthogonal axes and merges redundant collinear vertices.',
        },
        {
          question: 'Can I cut these vector files on Cricut, Silhouette, or laser cutters?',
          answer:
            'Yes. Choose the Cricut / Vinyl or Laser Cut preset and export millimeter-scaled DXF R12 files with per-color layers, clean SVG, or true vector PDF.',
        },
        {
          question: 'How does the live 1600% diff view calculate fidelity?',
          answer:
            'It re-rasterizes the generated SVG offscreen at matching dimensions and compares every pixel against the original raster to display MAE, PSNR, and exact Fidelity Score %.',
        },
      ],
    },
  },
  'photo-3d-parallax-depth': {
    slug: 'photo-3d-parallax-depth',
    category: 'images',
    toolId: 'photo-3d-parallax-depth',
    relatedSlugs: ['3d-ken-burns-motion-photo', 'infinite-zoom-animation', 'remove-background'],
    ar: {
      name: 'صانع فيديو 3D بعمق من الصورة – تأثير بارالاكس',
      title: 'حوّل صورتك إلى فيديو ثلاثي الأبعاد بعمق مجانًا – بارالاكس بدون رفع | حلول الصور',
      description:
        'حوّل أي صورة ثابتة إلى فيديو ثلاثي الأبعاد بعمق وتأثير بارالاكس سينمائي داخل متصفحك مجانًا بدون رفع: عمق AI محلي أو فرشاة يدوية، دولي زوم، وملء الفراغات، وتصدير MP4/WebM/GIF/WebP وHTML تفاعلي.',
      keywords: [
        'حوّل صورتك إلى فيديو ثلاثي الأبعاد بعمق مجانًا',
        'تأثير بارالاكس للصور بدون برامج',
        'صانع فيديو 3D بعمق من الصورة',
        'تحويل صورة ثابتة إلى فيديو dolly zoom',
        'إنشاء صورة 3D متحركة wigglegram',
      ],
      h1: 'حوّل صورتك إلى فيديو ثلاثي الأبعاد بعمق مجانًا – بارالاكس بدون رفع',
      intro:
        'امنح صورك عمقًا سينمائيًا ثلاثي الأبعاد وحركة كاميرا واقعية 100% داخل متصفحك: عارض WebGL2 مجسّم مع ملء ذكي للخلفيات المخفية، وعمق تلقائي محلي أو فرشاة وقناع عنصر، و7 حركات مثل Dolly Zoom وWigglegram، ومؤثرات التركيز والضباب وتصدير MP4 وWebM وGIF وWebP وHTML تفاعلي.',
      steps: [
        'ارفع صورتك أو اسحبها أو الصقها عبر Ctrl+V، أو ابدأ فورًا بالمشهد التجريبي ثلاثي الأبعاد.',
        'اختر خريطة العمق (قناع العنصر، تدرج، فرشاة يدوية، أو عمق AI محلي) واضبط التنعيم الحافظ للحواف والتباين.',
        'اختر حركة الكاميرا ومؤثرات Rack Focus والضباب، ثم صدّر فيديو MP4/WebM أو GIF أو WebP أو حزمة 3D ZIP أو ملف HTML تفاعلي.',
      ],
      faqs: [
        {
          question: 'هل يتم رفع صوري إلى أي خادم لتحويلها إلى فيديو 3D بارالاكس؟',
          answer:
            'لا إطلاقًا؛ يجري حساب خريطة العمق والتجسيم عبر WebGL2 وملء الفراغات وتصدير MP4 وWebM وGIF وWebP وHTML بنسبة 100% محليًا داخل متصفحك.',
        },
        {
          question: 'كيف أستخدم العمق التلقائي (Depth Anything V2) بدون إنترنت أو CDN؟',
          answer:
            'تطلب الأداة موافقتك قبل تحميل النموذج المحلي (~100 MB) من نفس الخادم وتخزينه في Cache API. وإن لم تكن ملفات النموذج مضافة بعد، تعرض لك الأداة مساراتها وتواصل العمل فورًا بقناع العنصر والتدرجات وفرشاة العمق.',
        },
        {
          question: 'ما هي حركة Dolly Zoom (Vertigo) المتوفرة في الأداة؟',
          answer:
            'تُحرّك الكاميرا للأمام أو الخلف مع تعديل مجال الرؤية (FOV) بالاتجاه المعاكس لإبقاء حجم العنصر الرئيسي ثابتًا بينما تتحرك الخلفية بتشويه سينمائي جذاب.',
        },
        {
          question: 'هل تظهر تشوّهات أو ثقوب خلف العنصر الأمامي عند الدوران؟',
          answer:
            'لا؛ يولّد المحرك طبقة خلفية موسّعة (Disocclusion Fill) من وحدات الخلفية المجاورة ويقيّد تمدد الحواف الحادة للحصول على حركة سلسة ونظيفة.',
        },
        {
          question: 'ما الصيغ التي يمكنني تصدير ومشاركة الفيديو ثلاثي الأبعاد بها؟',
          answer:
            'يمكنك التصدير بصيغ MP4 (H.264) وWebM (VP9) بدقة 30/60 إطارًا وبمقاسات 9:16 و4:5 و1:1 و16:9، بالإضافة إلى GIF متحرك وWebP متحرك وخريطة العمق PNG وحزمة ZIP وملف HTML تفاعلي يدعم الجيروسكوب.',
        },
      ],
    },
    en: {
      name: 'Photo to 3D Parallax Depth Video Maker',
      title: 'Photo to 3D Parallax Depth Video Maker — Free, Local & Offline | Image Solutions',
      description:
        '100% client-side Photo to 3D Parallax Depth Video Maker: WebGL2 displaced mesh, local Depth Anything V2 or manual/brush depth, Dolly Zoom (Vertigo), Rack Focus & MP4/WebM/GIF/WebP/HTML export.',
      keywords: [
        'photo to 3d parallax video maker',
        'convert photo to 3d depth video free',
        'dolly zoom vertigo photo animator online',
        'depth anything v2 browser local',
        'wigglegram 3d gif webp html embed',
      ],
      h1: 'Photo to 3D Parallax Depth Video Maker (WebGL2, Dolly Zoom & Offline PWA)',
      intro:
        'Transform any flat image into a smooth 3D parallax video directly in your browser. Features local zero-CDN Depth Anything V2 Small (WebGPU/WASM + Cache API) or instant subject-mask, gradient, and brush depth, disocclusion background fill, 7 cinematic camera presets, Rack Focus FX, and MP4/WebM/GIF/WebP/ZIP/HTML exports.',
      steps: [
        'Upload a photo via picker, drag-drop, or Ctrl+V paste (or test live with the built-in multi-depth demo scene).',
        'Pick a depth source (Auto AI Depth, Subject Mask, Gradient, or Near/Far Brush) and refine it with edge-aware smoothing and levels.',
        'Select a cinematic camera preset (Orbit, Dolly Zoom, Wigglegram, Loop-Perfect, or Custom Keyframes), add Depth FX, and export MP4/WebM/GIF/WebP/ZIP/HTML.',
      ],
      faqs: [
        {
          question: 'Are my photos ever uploaded to a server?',
          answer:
            'Never. Depth generation, WebGL2 rendering, disocclusion background fill, and MP4/WebM/GIF/WebP/HTML exports execute 100% locally in your browser.',
        },
        {
          question: 'How does zero-CDN local Auto Depth work?',
          answer:
            'After showing a ~100 MB consent dialog, the Web Worker loads Depth Anything V2 Small ONNX strictly from this app’s own origin (public/models/depth-anything-v2-small/) and caches it via Cache API.',
        },
        {
          question: 'What if the local model files are not yet added?',
          answer:
            'The workbench immediately shows the exact required file paths and seamlessly provides Subject Mask depth, Radial/Vertical/Linear gradients, and an interactive Near/Far depth brush.',
        },
        {
          question: 'How does the renderer reduce stretching and holes around edges?',
          answer:
            'It uses vertex-shader edge-stretch clamping paired with a depth-dilated inpainted background texture layer placed behind the displaced mesh.',
        },
        {
          question: 'Which export formats and aspect ratios are supported?',
          answer:
            'Export MP4 (H.264) and WebM (VP9) at 30/60 fps in 9:16, 4:5, 1:1, and 16:9, plus animated GIF, looping animated WebP, PNG depth map, 3D Photo Pack ZIP, and a self-contained gyro-enabled HTML embed.',
        },
      ],
    },
  },
};
