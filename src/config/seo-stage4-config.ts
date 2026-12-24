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
};
