import type { SeoToolConfigEntry } from './seo-tools-config.ts';

export const SEO_STAGE4_CONFIG: Record<string, SeoToolConfigEntry> = {
  'excel-to-charts-dashboard': {
    slug: 'excel-to-charts-dashboard',
    category: 'excel',
    toolId: 'excel-to-charts-dashboard',
    relatedSlugs: ['excel-table-studio', 'excel-sheet-splitter-merger', 'csv-json-converter'],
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
    relatedSlugs: ['live-markdown-editor', 'csv-json-converter', 'excel-table-studio'],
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
    relatedSlugs: ['file-metadata-inspector', 'file-hash-compare', 'data-format-converter'],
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
    relatedSlugs: ['pdf-table-extract', 'pdf-to-excel', 'excel-table-studio'],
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
};
