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
          question: 'هل يعمل هذا المحوّل مع ملفات PDF المصوّرة (Scanned)؟',
          answer:
            'تُصمَّم هذه الأداة لملفات PDF النصية لاستخراج دقيق 100%. أما للمستندات المصورة فاستخدم أداة استخراج النصوص OCR المدمجة في المنصة.',
        },
      ],
    },
    en: {
      name: 'PDF Table Splitter & Extractor to Excel',
      title: 'PDF Table Splitter & Extractor to Excel (.xlsx) Free — Auto SUM | Image Solutions',
      description:
        'Extract structured tables from multi-page text PDFs, split each page into its own Excel sheet, auto-sum numeric columns, edit cells live, and export XLSX or CSV — 100% local.',
      keywords: [
        'pdf table splitter to excel',
        'extract pdf tables multi sheet xlsx',
        'pdf financial table extractor csv',
        'auto sum pdf to excel browser',
        'free local pdf table parser',
      ],
      h1: 'PDF Table Splitter & Multi-Sheet Excel Extractor (XLSX / CSV)',
      intro:
        'Extract structured rows and numeric columns from text-based multi-page PDF reports, automatically split each page into a dedicated Excel sheet with styled headers and SUM totals, edit cells inline, and export locally.',
      steps: [
        'Upload a text-based PDF containing tables, or launch our built-in 2-page financial ledger sample PDF.',
        'Adjust column split sensitivity and toggle per-page sheet splitting, first-row headers, and automatic SUM totals.',
        'Review or edit extracted cells directly in the grid, then export formatted Excel (.xlsx) or CSV.',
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
          question: 'Does it work with scanned image-only PDFs?',
          answer:
            'This parser targets selectable text-based PDFs for exact tabular fidelity. For scanned documents, use our built-in Smart OCR Extractor tool.',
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
      title: 'إزالة العناصر والأشخاص من الصور مجاناً — معالجة محلية 100% + AI',
      description:
        'احذف الأشخاص والأسلاك والعناصر غير المرغوبة بفرشاة أو مستطيل أو تحديد حر مع إعادة بناء الخلفية بسلاسة محلياً 100% وخيار AI.',
      keywords: [
        'إزالة العناصر من الصور',
        'حذف شخص من الصورة',
        'ممحاة سحرية مجانية',
        'تنظيف الصور',
        'ترميم الصور',
      ],
      h1: 'إزالة العناصر والأشخاص من الصور بذكاء',
      intro:
        'استوديو متكامل لتحديد الأشخاص والعناصر غير المرغوبة بفرشاة قابلة لتغيير الحجم أو مستطيل أو تحديد حر (Lasso) مع ملء الخلفية محلياً فوراً ومقارنة قبل/بعد.',
      steps: [
        'ارفع صورة أو اضغط «تجربة نموذج شاطئ جاهز» للاختبار الفوري.',
        'حدد العنصر غير المرغوب بالفرشاة أو المستطيل أو التحديد الحر.',
        'اضغط «إزالة العنصر» ثم قارن قبل/بعد وحمّل النتيجة بصيغة PNG/JPG/WebP.',
      ],
      faqs: [
        {
          question: 'هل تعمل الأداة محلياً دون رفع الصور؟',
          answer: 'نعم، المحرك المحلي يعمل 100% داخل متصفحك مع خيار تحسين إضافي عبر AI عند توفر المفتاح.',
        },
        {
          question: 'هل تتأثر أجزاء الصورة خارج التحديد؟',
          answer: 'لا، تبقى كافة البكسلات خارج التحديد بدقتها الأصلية تماماً.',
        },
        {
          question: 'ما هي الصيغ المدعومة للتصدير؟',
          answer: 'يمكنك التحميل بصيغة PNG أو JPG أو WebP مع التحكم في الجودة.',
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
      title: 'تكبير وتحسين جودة الصور 2x و 4x مجاناً — حواف حادة وإزالة التشويش',
      description:
        'كبّر الصور 2x و 4x داخل متصفحك مع تحسين الحدة وتنعيم الحواف وإزالة التشويش ومقارنة تفاعلية قبل/بعد وتصدير PNG/JPG/WebP.',
      keywords: [
        'تكبير الصورة بدون فقدان الجودة',
        'تحسين جودة الصورة',
        'رفع دقة الصور 2x 4x',
        'إزالة التشويش',
        'توضيح الصور',
      ],
      h1: 'تكبير وتحسين جودة الصورة (2x / 4x)',
      intro:
        'استوديو تكبير متدرج حاد يرفع دقة الصور بمضاعفات 2x و 4x محلياً باستخدام Catmull-Rom مع إزالة التشويش وشحذ السطوع دون هالات لونية.',
      steps: [
        'ارفع صورة منخفضة الدقة أو جرّب النموذج الجاهز.',
        'اختر 2x أو 4x وأحد الأوضاع الأربعة (صور / نصوص / صور قديمة / رسومات).',
        'افحص التفاصيل بسلايدر قبل/بعد والتكبير ثم حمّل الصورة عالية الدقة.',
      ],
      faqs: [
        {
          question: 'هل يدعم التكبير 2x و 4x محلياً؟',
          answer: 'نعم، يعمل محلياً 100% حتى 4096 بكسل لحماية ذاكرة المتصفح.',
        },
        {
          question: 'هل يحافظ على شفافية صور PNG؟',
          answer: 'نعم، تبقى قناة الشفافية محفوظة عند التصدير إلى PNG أو WebP.',
        },
        {
          question: 'هل يمكن مقارنة الحدة قبل وبعد التكبير؟',
          answer: 'نعم، باستخدام سلايدر المقارنة التفاعلي وأزرار التكبير (Fit / 1x / 2x).',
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
};
