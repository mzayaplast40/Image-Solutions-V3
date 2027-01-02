import type { SeoToolConfigEntry } from './seo-tools-config.ts';

/**
 * Batch 3: 12 File Tools + Split/Merge Sub-Route
 */
export const SEO_FILE_TOOLS_CONFIG: Record<string, SeoToolConfigEntry> = {
  'csv-to-json': {
    slug: 'csv-to-json',
    category: 'files',
    toolId: 'csv-json-converter',
    relatedSlugs: ['csv-to-excel', 'yaml-xml-converter', 'sql-converter'],
    ar: {
      name: 'تحويل CSV إلى JSON والعكس',
      title: 'تحويل CSV إلى JSON والعكس أونلاين مجاناً – معالجة محلية سريعة | حلول الصور',
      description:
        'حوّل ملفات CSV وTSV إلى JSON منسّق والعكس مع دعم الترميز العربي Windows-1256 وUTF-8 أونلاين مجاناً داخل متصفحك بخصوصية تامة دون رفع البيانات.',
      keywords: [
        'تحويل CSV إلى JSON',
        'تحويل JSON إلى CSV',
        'تحويل ملفات إكسل إلى JSON عربي',
        'CSV to JSON أونلاين مجاناً',
        'معالجة ملفات CSV محلياً',
      ],
      h1: 'تحويل ملفات CSV وTSV إلى JSON والعكس مع دعم العربية',
      intro:
        'حوّل الجداول النصية CSV/TSV إلى كائنات JSON مهيكلة أو حوّل مصفوفات JSON إلى ملف CSV متوافق مع Excel بضغطة واحدة مع كشف تلقائي للفاصل والترميز العربي.',
      steps: [
        'اختر ملف CSV/JSON أو الصق النص مباشرة في مساحة المحول.',
        'حدد نوع التحويل (CSV → JSON أو JSON → CSV)، والفاصل، وخيار ترميز UTF-8 BOM.',
        'انسخ النتيجة المنسقة أو نزّل الملف النهائي فوراً على جهازك.',
      ],
      faqs: [
        {
          question: 'هل يعالج المحول ملفات CSV العربية التي تظهر برموز غريبة (Windows-1256)؟',
          answer:
            'نعم، يكتشف المحرك ترميز Windows-1256 وUTF-16 ويصلح النصوص العربية تلقائياً مع إضافة UTF-8 BOM عند تصدير CSV.',
        },
        {
          question: 'هل يدعم التحويل من JSON المتداخل إلى جدول CSV مسطح؟',
          answer:
            'نعم، يقوم المحرك بتسطيح الحقول المتداخلة تلقائياً (Dot Notation) لتمثيلها بسلاسة في أعمدة CSV.',
        },
        {
          question: 'هل تُرفع بيانات العملاء أو ملفات CSV إلى أي خادم؟',
          answer:
            'لا إطلاقاً، تتم كافة عمليات التحويل والتنسيق داخل ذاكرة متصفحك فقط.',
        },
      ],
    },
    en: {
      name: 'CSV ↔ JSON Converter',
      title: 'CSV to JSON & JSON to CSV Converter Online Free | Image Solutions',
      description:
        'Convert CSV/TSV spreadsheets into clean JSON arrays and back online for free. Auto-detects delimiters and Arabic Windows-1256 encoding locally in browser.',
      keywords: [
        'csv to json online',
        'json to csv converter',
        'tsv to json free',
        'flatten nested json to csv',
        'arabic csv utf8 bom',
      ],
      h1: 'Bidirectional CSV / TSV ↔ JSON Converter in Browser',
      intro:
        'Convert delimited CSV or TSV sheets into formatted JSON—or flatten nested JSON objects into Excel-ready CSV with automatic delimiter detection and legacy encoding recovery.',
      steps: [
        'Drop your .csv, .tsv, or .json file, or paste raw text directly.',
        'Pick conversion direction, delimiter style, and UTF-8 BOM toggle.',
        'Copy structured output or download the converted file instantly.',
      ],
      faqs: [
        {
          question: 'Does it automatically detect comma vs semicolon delimiters?',
          answer:
            'Yes, comma, semicolon, tab, and pipe delimiters are auto-detected cleanly.',
        },
        {
          question: 'Can it recover Arabic characters from Windows-1256 CSV exports?',
          answer:
            'Yes, built-in encoding repair decodes legacy Arabic CSVs cleanly without mojibake.',
        },
        {
          question: 'Is my tabular data kept completely private?',
          answer:
            'Always—parsing and serialization run 100% locally in your browser.',
        },
      ],
    },
  },

  'markdown-converter': {
    slug: 'markdown-converter',
    category: 'files',
    toolId: 'txt-markdown-converter',
    relatedSlugs: ['epub-converter', 'pdf-to-word', 'yaml-xml-converter'],
    ar: {
      name: 'تحويل Markdown إلى HTML وPDF والعكس',
      title: 'تحويل Markdown إلى HTML وPDF والعكس أونلاين مجاناً | حلول الصور',
      description:
        'اكتب وحوّل ملفات Markdown وTXT إلى صفحات HTML5 أو مستندات PDF والعكس مع معاينة حية ودعم RTL أونلاين مجاناً داخل متصفحك بخصوصية تامة.',
      keywords: [
        'تحويل Markdown إلى HTML',
        'تحويل Markdown إلى PDF',
        'تحويل HTML إلى Markdown',
        'محرر Markdown عربي أونلاين',
        'markdown converter free',
      ],
      h1: 'تحويل Markdown وTXT إلى HTML وPDF مع معاينة فورية',
      intro:
        'حرّر نصوص Markdown مع معاينة حية فورية، وحوّل مستنداتك إلى HTML نظيف أو PDF أنيق جاهز للنشر، أو اعكس HTML إلى Markdown منظّم محلياً داخل متصفحك.',
      steps: [
        'الصق نص Markdown أو HTML أو ارفع ملف .md أو .txt أو .html.',
        'عاين التنسيق النهائي بالعربية RTL أو الإنجليزية مع عدّ الكلمات.',
        'نزّل الملف بالصيغة المطلوبة (HTML أو PDF أو Markdown أو TXT) فوراً.',
      ],
      faqs: [
        {
          question: 'هل يدعم المحول الجداول وقوالب الأكواد في Markdown (GFM)؟',
          answer:
            'نعم، يدعم العناوين، الجداول، القوائم، الاقتباسات، وكتل الأكواد البرمجية بالكامل.',
        },
        {
          question: 'هل يتم تعقيم HTML الناتج قبل المعاينة أو التحويل؟',
          answer:
            'نعم، يُعقم كود HTML تلقائياً من أي نصوص برمجية خبيثة XSS لحماية المستخدم.',
        },
        {
          question: 'هل يمكنني التحويل من HTML إلى Markdown؟',
          answer:
            'نعم، يتوفر وضع مخصص لتحويل صفحات HTML النظيفة إلى ملفات Markdown مرتبة.',
        },
      ],
    },
    en: {
      name: 'TXT & Markdown ↔ HTML / PDF',
      title: 'Markdown to HTML, PDF & HTML to Markdown Online Free | Image Solutions',
      description:
        'Convert Markdown and plain text to sanitized HTML5 or clean PDF and back online for free. Live RTL/LTR preview inside your browser with zero uploads.',
      keywords: [
        'markdown to html online',
        'markdown to pdf free',
        'html to markdown converter',
        'gfm markdown preview',
        'txt to pdf browser',
      ],
      h1: 'Convert Markdown & TXT to HTML / PDF and Back Locally',
      intro:
        'Write or import GitHub-flavored Markdown and export sanitized HTML5 or paginated PDFs—or turn existing HTML pages back into tidy Markdown inside your browser.',
      steps: [
        'Paste Markdown/HTML content or upload a .md, .txt, or .html file.',
        'Inspect the live RTL/LTR preview and switch output format.',
        'Copy clean markup or download HTML, PDF, or Markdown immediately.',
      ],
      faqs: [
        {
          question: 'Are tables, blockquotes, and fenced code blocks supported?',
          answer:
            'Yes, full GFM Markdown syntax including tables, links, lists, and code blocks is parsed cleanly.',
        },
        {
          question: 'Is HTML sanitized against scripts during conversion?',
          answer:
            'Yes, strict sanitization removes unsafe script tags and inline event handlers.',
        },
        {
          question: 'Does conversion work offline once loaded?',
          answer:
            'Yes, all parsing and PDF rendering execute strictly client-side.',
        },
      ],
    },
  },

  'file-metadata-inspector': {
    slug: 'file-metadata-inspector',
    category: 'files',
    toolId: 'file-metadata-inspector',
    relatedSlugs: ['file-hash-compare', 'remove-exif', 'redact-pdf'],
    ar: {
      name: 'فحص البصمة الوصفية والبيانات المخفية للملفات',
      title: 'فحص البيانات الوصفية والبصمة الثنائية للملفات أونلاين مجاناً | حلول الصور',
      description:
        'اكشف النوع الحقيقي للملفات عبر Magic Bytes، وافحص بيانات EXIF وPDF وDOCX المخفية، واحسب بصمات SHA-256 محلياً داخل متصفحك مجاناً بخصوصية تامة.',
      keywords: [
        'فحص البيانات الوصفية للملفات',
        'معرفة نوع الملف الحقيقي Magic Bytes',
        'فحص Metadata ملف PDF وصور',
        'كشف البيانات المخفية في الملفات',
        'file metadata inspector',
      ],
      h1: 'فحص البيانات الوصفية والمؤشر الثنائي (Magic Bytes) للملفات',
      intro:
        'افحص أي ملف لاكتشاف صيغته الحقيقية من ترويسته الثنائية بعيداً عن تغيير الامتداد، واقرأ بيانات EXIF أو خصائص PDF/Office المخفية وبصمة SHA-256 محلياً بأمان.',
      steps: [
        'اسحب أي ملف (صورة، PDF، مستند، أرشيف، أو ملف ثنائي) إلى منطقة الفحص.',
        'راجع ترويسة البايتات الأولى Magic Bytes ونوع MIME الحقيقي وحقول البيانات الوصفية.',
        'صدّر تقرير الفحص بصيغة JSON أو TXT أو تحقق من البصمة الأمنية.',
      ],
      faqs: [
        {
          question: 'لماذا يفيد فحص Magic Bytes عند الشك في ملف؟',
          answer:
            'لأنه يكشف الهوية الثنائية الحقيقية للملف حتى لو غيّر المرسل امتداد الملف أو اسمه يدوياً.',
        },
        {
          question: 'هل يقرأ الفاحص بيانات المؤلف داخل مستندات PDF وDOCX؟',
          answer:
            'نعم، يعرض الفاحص العنوان والمؤلف وتاريخ الإنشاء والبرنامج المستخدم من داخل المستند.',
        },
        {
          question: 'هل يُرفع الملف المشتبه فيه أو الحساس إلى خادم للفحص؟',
          answer:
            'لا نهائياً، يُقرأ أول 64 كيلوبايت والبنية الداخلية محلياً فقط دون مغادرة جهازك.',
        },
      ],
    },
    en: {
      name: 'File Metadata & Magic-Bytes Inspector',
      title: 'File Metadata & Magic-Bytes Inspector Online Free | Image Solutions',
      description:
        'Inspect true file types via Magic Bytes headers, audit embedded PDF/DOCX/EXIF metadata, and compute SHA-256 digests 100% locally in your browser for free.',
      keywords: [
        'file metadata inspector',
        'magic bytes file checker',
        'detect true file type',
        'inspect pdf docx properties',
        'browser file auditor',
      ],
      h1: 'Inspect True File Signatures (Magic Bytes) & Hidden Metadata',
      intro:
        'Verify whether a file matches its extension by reading raw Magic Bytes headers, extracting hidden PDF/Office/image properties, and generating SHA-256 checksums privately in browser.',
      steps: [
        'Drop any image, PDF, Office doc, archive, or binary file into the inspector.',
        'Review true detected MIME type, hex header signature, and embedded metadata keys.',
        'Export a clean JSON audit report or copy verified file hashes.',
      ],
      faqs: [
        {
          question: 'How does Magic Bytes inspection catch renamed files?',
          answer:
            'It reads binary file header signatures directly rather than trusting the filename extension.',
        },
        {
          question: 'What hidden metadata can it uncover?',
          answer:
            'It inspects camera EXIF details, PDF author/producer properties, DOCX core.xml tags, and archive contents.',
        },
        {
          question: 'Are inspected files ever sent over the network?',
          answer:
            'Never. Header analysis and hashing execute 100% locally inside your browser.',
        },
      ],
    },
  },

  'office-document-converter': {
    slug: 'office-document-converter',
    category: 'files',
    toolId: 'office-to-pdf',
    relatedSlugs: ['opendocument-converter', 'word-to-pdf', 'csv-to-excel'],
    ar: {
      name: 'تحويل مستندات Office وOpenDocument إلى PDF وصور',
      title: 'تحويل مستندات Office وODF إلى PDF وصور أونلاين مجاناً | حلول الصور',
      description:
        'حوّل مستندات Word DOCX وExcel XLSX وPowerPoint PPTX وملفات OpenDocument إلى PDF أو صور PNG عالية الدقة أونلاين مجاناً داخل متصفحك بخصوصية تامة.',
      keywords: [
        'تحويل مستندات Office إلى PDF',
        'تحويل ملفات Word وExcel إلى PDF',
        'تحويل مستندات العمل إلى صور',
        'office to pdf online free',
        'convert docx xlsx pptx browser',
      ],
      h1: 'تحويل مستندات Office (DOCX / XLSX / PPTX) وODF إلى PDF وصور',
      intro:
        'محول مكتبي شامل يعمل بالكامل داخل متصفحك لتحويل مستندات Word وجداول Excel وعروض PowerPoint وملفات OpenDocument إلى PDF أو صفحات صور منفصلة جاهزة للمشاركة.',
      steps: [
        'ارفع مستند DOCX أو XLSX أو PPTX أو ODT/ODS/ODP من جهازك.',
        'اختر صيغة التصدير (PDF أو صور PNG/JPG) وضبط اتجاه الصفحة.',
        'نفّذ التحويل المحلي ونزّل النتيجة منفردة أو في ملف ZIP.',
      ],
      faqs: [
        {
          question: 'هل أحتاج لتثبيت حزمة Microsoft Office لاستخدام المحول؟',
          answer:
            'لا نهائياً، يحلّل المحرك حزم XML داخل المستندات المكتبية مباشرة في المتصفح.',
        },
        {
          question: 'هل يمكن تصدير كل صفحة من المستند المكتبي كصورة مستقلة؟',
          answer:
            'نعم، يمكنك اختيار التصدير كملف PDF موحد أو كصور PNG/JPG عالية الدقة.',
        },
        {
          question: 'هل تدعم الأداة ملفات اللغة العربية RTL؟',
          answer:
            'نعم، تحترم المحركات النصوص العربية وتضمينها السليم أثناء التصيير.',
        },
      ],
    },
    en: {
      name: 'Office & ODF to PDF and Images Converter',
      title: 'Convert Office (DOCX, XLSX, PPTX) & ODF to PDF/Images Free | Image Solutions',
      description:
        'Convert Word, Excel, PowerPoint, and OpenDocument files to PDF or high-DPI images online for free inside your browser with complete local privacy.',
      keywords: [
        'office to pdf online',
        'convert docx xlsx to images',
        'opendocument to pdf free',
        'office converter no upload',
        'document to png converter',
      ],
      h1: 'Convert Office & OpenDocument Files to PDF and Images Locally',
      intro:
        'Turn Microsoft Office (.docx, .xlsx, .pptx) and OpenDocument (.odt, .ods, .odp) files into clean PDFs or crisp PNG/JPG pages inside your browser with zero software installs.',
      steps: [
        'Drop your Office or OpenDocument file into the browser converter.',
        'Choose PDF or Image export and review parsed content preview.',
        'Download the finished PDF document or ZIP bundle of page images.',
      ],
      faqs: [
        {
          question: 'Does this require Microsoft Office or cloud servers?',
          answer:
            'No, XML-based Office and ODF containers are parsed natively inside your browser.',
        },
        {
          question: 'Can I convert spreadsheets or presentations into PNG images?',
          answer:
            'Yes, you can export either multi-page PDFs or individual PNG/JPG images.',
        },
        {
          question: 'Are internal business files uploaded anywhere?',
          answer:
            'Never. All parsing and rendering stay strictly on your machine.',
        },
      ],
    },
  },

  'opendocument-converter': {
    slug: 'opendocument-converter',
    category: 'files',
    toolId: 'opendocument-converter',
    relatedSlugs: ['office-document-converter', 'csv-to-excel', 'pdf-to-word'],
    ar: {
      name: 'محول مستندات OpenDocument (ODT / ODS / ODP)',
      title: 'محول ملفات OpenDocument (ODT / ODS / ODP) أونلاين مجاناً | حلول الصور',
      description:
        'حوّل ملفات LibreOffice وOpenOffice بصيغ ODT وODS وODP إلى Word وExcel وPowerPoint وPDF والعكس أونلاين مجاناً داخل متصفحك بخصوصية تامة.',
      keywords: [
        'تحويل ODT إلى Word',
        'تحويل ODS إلى Excel',
        'تحويل ODP إلى PowerPoint',
        'فتح وتحويل OpenDocument أونلاين',
        'odt to docx converter free',
      ],
      h1: 'تحويل ملفات OpenDocument (ODT / ODS / ODP) إلى Office وPDF',
      intro:
        'مترجم فوري لصيغ LibreOffice المفتوحة (ODT وODS وODP) لتحويلها إلى صيغ Microsoft Office (DOCX وXLSX وPPTX) أو PDF وHTML محلياً مع تحويل عكسي سلس.',
      steps: [
        'اختر ملف ODT أو ODS أو ODP (أو ملف Office لتحويله إلى OpenDocument).',
        'حدد صيغة الإخراج المطلوبة وعاين المحتوى المستخرج.',
        'اضغط تحويل وحمّل الملف المتوافق فوراً.',
      ],
      faqs: [
        {
          question: 'هل تحوّل الأداة ملفات DOCX إلى ODT وXLSX إلى ODS أيضاً؟',
          answer:
            'نعم، التحويل ثنائي الاتجاه بين صيغ Microsoft Office وصيغ OpenDocument القياسية.',
        },
        {
          question: 'هل تبقى الجداول والأوراق سليمة عند تحويل ODS إلى Excel؟',
          answer:
            'نعم، تُنقل جميع الصفوف والأعمدة وأوراق العمل بدقة كاملة.',
        },
        {
          question: 'هل يتم التحويل دون الحاجة لتحميل LibreOffice؟',
          answer:
            'نعم، يقرأ المتصفح ملفات ODF ويبني مخرجاتها محلياً دون تثبيت برامج.',
        },
      ],
    },
    en: {
      name: 'OpenDocument Converter (ODT / ODS / ODP)',
      title: 'OpenDocument Converter (ODT, ODS, ODP ↔ Office / PDF) Free | Image Solutions',
      description:
        'Convert LibreOffice & OpenOffice ODT, ODS, and ODP files to DOCX, XLSX, PPTX, PDF, or HTML online for free inside your browser with full privacy.',
      keywords: [
        'odt to docx online',
        'ods to xlsx converter',
        'odp to pptx free',
        'opendocument to pdf',
        'convert libreoffice files',
      ],
      h1: 'Bidirectional OpenDocument Converter (ODT / ODS / ODP)',
      intro:
        'Bridge OpenDocument (.odt, .ods, .odp) and Microsoft Office (.docx, .xlsx, .pptx) formats effortlessly inside your browser—with PDF and HTML export support and zero server uploads.',
      steps: [
        'Upload your ODT, ODS, ODP, or Office document into the browser.',
        'Select your target Office, OpenDocument, HTML, or PDF output format.',
        'Convert locally and download the cleanly structured file.',
      ],
      faqs: [
        {
          question: 'Can I convert DOCX to ODT as well as ODT to DOCX?',
          answer:
            'Yes, conversion works bidirectionally between OpenDocument and Microsoft Office formats.',
        },
        {
          question: 'Are multi-sheet ODS spreadsheets preserved when exported to XLSX?',
          answer:
            'Yes, every worksheet tab and cell value transfers cleanly.',
        },
        {
          question: 'Do my documents stay private?',
          answer:
            'Yes, everything runs locally in your browser without server transfers.',
        },
      ],
    },
  },

  'csv-to-excel': {
    slug: 'csv-to-excel',
    category: 'files',
    toolId: 'excel-csv-converter',
    relatedSlugs: ['csv-to-json', 'extract-tables-pdf', 'sql-converter'],
    ar: {
      name: 'تحويل CSV إلى Excel والعكس',
      title: 'تحويل CSV إلى Excel والعكس أونلاين مجاناً – معالجة محلية سريعة | حلول الصور',
      description:
        'حوّل ملفات CSV وTSV إلى مصنفات Excel (XLSX) وODS والعكس مع إصلاح الترميز العربي Windows-1256 أونلاين مجاناً داخل متصفحك بخصوصية تامة.',
      keywords: [
        'تحويل CSV إلى Excel',
        'تحويل Excel إلى CSV',
        'تحويل XLSX إلى CSV عربي',
        'إصلاح حروف CSV العربية في إكسل',
        'csv to excel online free',
      ],
      h1: 'التحويل الثنائي بين CSV وExcel (XLSX / ODS) مع دعم العربية',
      intro:
        'حوّل ملفات CSV الفاصلة إلى ملفات Excel (.xlsx أو .ods) حقيقية بضبط عرض الأعمدة وتجميد الصف الأول، أو صدّر أوراق Excel إلى ملف CSV بترميز UTF-8 BOM سليم للعربية.',
      steps: [
        'ارفع ملف CSV أو TSV أو Excel (.xlsx / .ods) إلى مساحة العمل.',
        'اضبط الفاصل وإعدادات الترميز العربي واختر الورقة عند التصدير من Excel.',
        'نزّل مصنف XLSX/ODS أو ملف CSV المتوافق فوراً.',
      ],
      faqs: [
        {
          question: 'كيف تتغلب الأداة على مشكلة الحروف العربية المرموزة عند فتح CSV في Excel؟',
          answer:
            'تكتشف الترميز الأصلي وتُرفق علامة UTF-8 BOM القياسية ليتعرف Microsoft Excel على الحروف العربية تلقائياً.',
        },
        {
          question: 'هل تحوّل الأداة جميع أوراق Excel إلى ملفات CSV منفصلة؟',
          answer:
            'نعم، يمكنك اختيار أي ورقة عمل أو تنزيل جميع الأوراق معاً في ملف ZIP.',
        },
        {
          question: 'هل بيانات الجداول والرواتب آمنة في هذا المحول؟',
          answer:
            'آمنة تماماً لأن المعالجة تتم محلياً 100% في متصفحك دون اتصال بأي خادم.',
        },
      ],
    },
    en: {
      name: 'CSV ↔ Excel (.xlsx / .ods) Converter',
      title: 'Convert CSV to Excel (XLSX) & Excel to CSV Online Free | Image Solutions',
      description:
        'Bidirectional CSV/TSV ↔ Excel (.xlsx / .ods) converter with Arabic Windows-1256 repair and UTF-8 BOM support. Fast 100% local browser processing.',
      keywords: [
        'csv to excel online',
        'excel to csv converter',
        'xlsx to csv utf8 bom',
        'fix arabic csv in excel',
        'ods to csv free',
      ],
      h1: 'Bidirectional CSV ↔ Excel (.xlsx / .ods) Spreadsheet Converter',
      intro:
        'Convert CSV/TSV data into clean Excel (.xlsx) or OpenDocument (.ods) workbooks—or export Excel sheets to properly encoded UTF-8 BOM CSV files right inside your browser.',
      steps: [
        'Load your CSV, TSV, XLSX, or ODS file into the browser workspace.',
        'Review auto-detected delimiters, Arabic encoding, and sheet tabs.',
        'Download clean .xlsx, .ods, or UTF-8 BOM .csv files immediately.',
      ],
      faqs: [
        {
          question: 'Why do exported CSV files open cleanly in Excel with Arabic text?',
          answer:
            'We include a UTF-8 BOM header by default so Excel automatically picks UTF-8 instead of legacy ANSI codepages.',
        },
        {
          question: 'Can I convert multi-tab Excel files to CSV?',
          answer:
            'Yes, choose any single tab or batch-export every sheet into a ZIP archive.',
        },
        {
          question: 'Do spreadsheet files leave my device?',
          answer:
            'No, all binary XLSX/ODS and text CSV parsing executes strictly locally.',
        },
      ],
    },
  },

  'archive-extractor-compressor': {
    slug: 'archive-extractor-compressor',
    category: 'files',
    toolId: 'archive-zip-manager',
    relatedSlugs: ['split-merge-files', 'file-hash-compare', 'bulk-image-processor'],
    ar: {
      name: 'ضغط وفك ضغط الأرشيف (ZIP / TAR / TAR.GZ)',
      title: 'ضغط وفك ضغط ZIP وTAR وTAR.GZ أونلاين مجاناً | حلول الصور',
      description:
        'افتح وعاين محتويات ملفات ZIP وTAR وTAR.GZ واستخرج الملفات أو أنشئ أرشيفاً مضغوطاً وحوّل الصيغ أونلاين مجاناً داخل متصفحك بخصوصية تامة.',
      keywords: [
        'فك ضغط ZIP أونلاين',
        'ضغط الملفات إلى ZIP',
        'فتح ملفات TAR.GZ في المتصفح',
        'تحويل TAR إلى ZIP',
        'archive extractor online free',
      ],
      h1: 'فك ضغط وإنشاء وتحويل أرشيفات ZIP وTAR وTAR.GZ محلياً',
      intro:
        'تصفّح الملفات داخل الأرشيفات المضغوطة قبل استخراجها مع حماية أمنية ضد مسارات الاختراق Zip-Slip، أو أنشئ حزم ZIP وTAR.GZ جديدة وحوّل بينها في المتصفح.',
      steps: [
        'اسحب أرشيف ZIP/TAR/TAR.GZ لفتحه، أو أضف عدة ملفات لإنشاء أرشيف جديد.',
        'استعرض شجرة الملفات والأحجام أو حدد الصيغة الهدف للتحويل.',
        'استخرج أي ملف منفرد أو نزّل الأرشيف الكامل بضغطة واحدة.',
      ],
      faqs: [
        {
          question: 'هل يفحص فك الضغط مسارات الملفات الخطرة (Zip Slip)؟',
          answer:
            'نعم، يعقّم المحرك جميع أسماء المسارات ويرفض مسارات الاختراق ../ تلقائياً لحماية جهازك.',
        },
        {
          question: 'هل يمكنني تحويل أرشيف TAR.GZ إلى ZIP مباشرة في المتصفح؟',
          answer:
            'نعم، يفك الضغط تيار GZIP وTAR ثم يعيد تجميعه في ملف ZIP قياسي محلياً.',
        },
        {
          question: 'هل تُرفع ملفاتي المضغوطة لفك الضغط على خادم؟',
          answer:
            'لا نهائياً، كل عمليات الضغط وفك الضغط تتم داخل ذاكرة المتصفح عبر Compression Streams وJSZip.',
        },
      ],
    },
    en: {
      name: 'ZIP / TAR / TAR.GZ Archive Manager',
      title: 'Extract & Compress ZIP, TAR, TAR.GZ Archives Online Free | Image Solutions',
      description:
        'Inspect, extract, create, and convert ZIP, TAR, GZ, and TAR.GZ archives inside your browser for free with Zip-Slip path sanitization and zero uploads.',
      keywords: [
        'extract zip online',
        'open tar.gz in browser',
        'compress files to zip',
        'convert tar.gz to zip',
        'local archive manager free',
      ],
      h1: 'Extract, Compress & Convert ZIP, TAR & TAR.GZ Archives Locally',
      intro:
        'Browse compressed archive trees safely before extracting, repackage TAR.GZ packages into universal ZIP files, or compress multiple files into one bundle inside your browser.',
      steps: [
        'Drop a ZIP, TAR, GZ, or TAR.GZ archive to inspect—or drop files to pack a new archive.',
        'Preview file entries, sizes, and sanitized folder paths.',
        'Extract individual files or export a clean ZIP / TAR.GZ bundle.',
      ],
      faqs: [
        {
          question: 'Does the archive extractor protect against Zip-Slip paths?',
          answer:
            'Yes, all member paths are sanitized to strip leading slashes and parent directory traversals.',
        },
        {
          question: 'Can I convert a Linux .tar.gz archive into a Windows .zip file?',
          answer:
            'Yes, upload your .tar.gz and convert it directly into a standard ZIP archive locally.',
        },
        {
          question: 'Are compressed archives ever uploaded to remote servers?',
          answer:
            'Never. Decompression and packing run strictly inside your browser.',
        },
      ],
    },
  },

  'epub-converter': {
    slug: 'epub-converter',
    category: 'files',
    toolId: 'epub-ebook-converter',
    relatedSlugs: ['markdown-converter', 'pdf-to-word', 'extract-text-pdf'],
    ar: {
      name: 'قارئ ومحول الكتب الإلكترونية EPUB',
      title: 'محول وقارئ الكتب الإلكترونية EPUB أونلاين مجاناً | حلول الصور',
      description:
        'اقرأ وحوّل كتب EPUB إلى PDF وHTML5 وMarkdown وTXT، أو اصنع كتاب EPUB من ملفات Markdown وHTML أونلاين مجاناً داخل متصفحك بخصوصية تامة.',
      keywords: [
        'تحويل EPUB إلى PDF',
        'قارئ كتب EPUB أونلاين',
        'تحويل Markdown إلى EPUB',
        'تحويل EPUB إلى HTML وTXT',
        'epub converter online free',
      ],
      h1: 'قارئ ومحول الكتب الإلكترونية (EPUB ↔ PDF / HTML / Markdown)',
      intro:
        'استعرض فصول وبيانات الكتب الإلكترونية EPUB محلياً وحوّلها إلى PDF أو HTML5 أو Markdown، أو أنشئ كتاباً إلكترونياً EPUB مع فهرس فصول تلقائي من نصوصك.',
      steps: [
        'افتح ملف .epub للقراءة والتحويل، أو أدخل محتوى Markdown/HTML لبناء كتاب EPUB.',
        'راجع فهرس الفصول والغلاف وبيانات المؤلف واللغة (عربي/إنجليزي).',
        'صدّر الكتاب بصيغة PDF أو HTML أو Markdown أو .epub جاهز للقارئات.',
      ],
      faqs: [
        {
          question: 'هل يحافظ محول EPUB على اتجاه الكتب العربية من اليمين لليسار؟',
          answer:
            'نعم، يدعم ضبط اتجاه RTL في خصائص الحزمة وملفات XHTML والفهرس للكتب العربية.',
        },
        {
          question: 'هل يمكن تحويل مقال أو مستند Markdown طويل إلى كتاب EPUB؟',
          answer:
            'نعم، يقسّم المحرك المستند تلقائياً بناءً على العناوين إلى فصول مترابطة بجدول محتويات.',
        },
        {
          question: 'هل يعمل المحول دون تثبيت قارئ كتب؟',
          answer:
            'نعم، يمكنك معاينة الفصول وتصديرها محلياً داخل المتصفح.',
        },
      ],
    },
    en: {
      name: 'EPUB eBook Converter',
      title: 'EPUB to PDF, HTML, Markdown & Creator Online Free | Image Solutions',
      description:
        'Read and convert EPUB eBooks to PDF, HTML5, Markdown, or TXT—or build EPUB books from Markdown/HTML locally in your browser with RTL Arabic support.',
      keywords: [
        'epub to pdf online',
        'convert markdown to epub',
        'epub reader converter',
        'epub to html markdown',
        'create epub ebook free',
      ],
      h1: 'EPUB eBook Reader & Bidirectional Converter in Browser',
      intro:
        'Inspect EPUB chapters, metadata, and tables of contents locally—convert eBooks to clean PDF, HTML5, or Markdown, or package Markdown articles into valid EPUB files.',
      steps: [
        'Load an .epub book or input Markdown/HTML content to package.',
        'Inspect chapter navigation, book metadata, and RTL/LTR direction.',
        'Download clean PDF, HTML5, Markdown, or packaged .epub output.',
      ],
      faqs: [
        {
          question: 'Does EPUB conversion support Arabic RTL books?',
          answer:
            'Yes, both reader parsing and EPUB package building support RTL spine direction and Arabic UTF-8 typography.',
        },
        {
          question: 'Can I turn a Markdown manuscript into a chaptered EPUB?',
          answer:
            'Yes, headings automatically split into navigable chapters with an EPUB table of contents.',
        },
        {
          question: 'Are DRM-free books processed locally?',
          answer:
            'Yes, everything runs inside your browser with zero uploads.',
        },
      ],
    },
  },

  'yaml-xml-converter': {
    slug: 'yaml-xml-converter',
    category: 'files',
    toolId: 'data-format-converter',
    relatedSlugs: ['csv-to-json', 'sql-converter', 'markdown-converter'],
    ar: {
      name: 'محول وتنسيق YAML وXML وJSON وINI',
      title: 'تحويل وتنسيق YAML وXML وJSON وINI أونلاين مجاناً | حلول الصور',
      description:
        'حوّل ونقّح صيغ البيانات والإعدادات YAML ↔ JSON ↔ XML ↔ INI / .env مع كشف أخطاء البنية أونلاين مجاناً داخل متصفحك بخصوصية تامة.',
      keywords: [
        'تحويل YAML إلى JSON',
        'تحويل XML إلى JSON',
        'تحويل JSON إلى YAML وXML',
        'تنسيق ملفات INI و.env',
        'yaml xml json converter',
      ],
      h1: 'محول وتنسيق البيانات المهيكلة (JSON ↔ YAML ↔ XML ↔ INI)',
      intro:
        'حوّل بسلاسة بين ملفات الإعدادات والبرمجة الشائعة: JSON وYAML وXML وملفات INI / .env محلياً داخل متصفحك دون تسريب مفاتيح أو إعدادات السيرفر.',
      steps: [
        'الصق النص أو ارفع ملف .json أو .yaml أو .xml أو .ini/.env.',
        'اختر صيغة الهدف وتحقق من خلو البنية من أخطاء الصياغة.',
        'انسخ المخرج المنسّق فوراً أو نزّله بالامتداد الصحيح.',
      ],
      faqs: [
        {
          question: 'هل يفحص المحول صيغ XML لمنع ثغرات الكيانات الخارجية (XXE)؟',
          answer:
            'نعم، يتم التحليل داخل المتصفح بمحلل آمن يتجاهل تعريفات الكيانات الخطرة DOCTYPE.',
        },
        {
          question: 'هل ملفات .env وإعدادات السيرفر آمنة عند لصقها هنا؟',
          answer:
            'آمنة 100% لأن التحويل يجري داخل متصفحك فقط دون أي اتصال خارجي أو تسجيل للبيانات.',
        },
        {
          question: 'هل يدعم التنسيق التحقق من صحة JSON وتجميله؟',
          answer:
            'نعم، ينبهك فوراً لأي فاصلة زائدة أو قوس ناقص مع تجميل أو ضغط الكود.',
        },
      ],
    },
    en: {
      name: 'JSON ↔ YAML ↔ XML ↔ INI / .env Converter',
      title: 'YAML, XML, JSON & INI / .env Converter Online Free | Image Solutions',
      description:
        'Convert and validate JSON, YAML, XML, and INI / .env configuration files bidirectionally inside your browser for free with zero server logging.',
      keywords: [
        'yaml to json online',
        'xml to json converter',
        'json to yaml free',
        'ini env converter',
        'format validate yaml xml',
      ],
      h1: 'Convert & Format JSON, YAML, XML & INI / .env Safely Locally',
      intro:
        'Translate structured developer configs and API payloads between JSON, YAML, XML, and INI/.env formats entirely inside your browser—keeping sensitive config data off external servers.',
      steps: [
        'Paste config text or upload .json, .yaml, .yml, .xml, .ini, or .env files.',
        'Pick your target serialization format and verify clean syntax.',
        'Copy formatted code or download the converted config file.',
      ],
      faqs: [
        {
          question: 'Are .env secrets or API config files sent to any server?',
          answer:
            'Never. Parsing and conversion execute 100% client-side with zero telemetry or network requests.',
        },
        {
          question: 'Does XML parsing block unsafe DOCTYPE entity expansion?',
          answer:
            'Yes, safe in-browser parsing ignores external entity resolution.',
        },
        {
          question: 'Can I also minify or pretty-print JSON and XML?',
          answer:
            'Yes, instant formatting and indentation controls are built right in.',
        },
      ],
    },
  },

  'sql-converter': {
    slug: 'sql-converter',
    category: 'files',
    toolId: 'sql-sqlite-converter',
    relatedSlugs: ['csv-to-json', 'csv-to-excel', 'yaml-xml-converter'],
    ar: {
      name: 'محول قواعد بيانات SQL إلى CSV وJSON وExcel',
      title: 'تحويل ملفات SQL Dump إلى CSV وJSON وExcel أونلاين مجاناً | حلول الصور',
      description:
        'حوّل تفريغات SQL (CREATE/INSERT) لـ MySQL وPostgreSQL وSQLite إلى جداول CSV وJSON وExcel والعكس أونلاين مجاناً داخل متصفحك بخصوصية تامة.',
      keywords: [
        'تحويل SQL إلى CSV',
        'تحويل SQL إلى Excel',
        'تحويل SQL إلى JSON',
        'تحويل CSV وJSON إلى أوامر INSERT SQL',
        'sql dump converter online',
      ],
      h1: 'تحويل تفريغات SQL إلى CSV وJSON وExcel وإنشاء جمل INSERT',
      intro:
        'استخرج الجداول والصفوف من ملفات .sql الكبيرة (MySQL / PostgreSQL / SQLite) وصدّرها إلى Excel أو CSV أو JSON، أو حوّل جداولك إلى أوامر CREATE وINSERT SQL جاهزة محلياً.',
      steps: [
        'اختر الاتجاه: SQL إلى جداول، أو CSV/JSON/Excel إلى أوامر SQL.',
        'اختر لهجة قاعدة البيانات (PostgreSQL، MySQL، أو SQLite) وراجع الجداول المكتشفة.',
        'نزّل الجدول بصيغة CSV/JSON/XLSX أو انسخ أوامر SQL الناتجة.',
      ],
      faqs: [
        {
          question: 'ما لهجات SQL المدعومة في المحول؟',
          answer:
            'يدعم أوامر PostgreSQL وMySQL/MariaDB وSQLite القياسية بما فيها النصوص العربية المُهَرّبة.',
        },
        {
          question: 'هل أستطيع تحويل ملف SQL يحتوي على عدة جداول مرة واحدة؟',
          answer:
            'نعم، يكتشف المحرك كل جدول ويسمح بمعاينته أو تصدير جميع الجداول في ملف ZIP أو Excel واحد.',
        },
        {
          question: 'هل بيانات قاعدة البيانات آمنة عند استخدام الأداة؟',
          answer:
            'نعم، يجري التحليل والاستخراج 100% محلياً داخل متصفحك دون رفع ملف .sql لأي خادم.',
        },
      ],
    },
    en: {
      name: 'SQL Dump ↔ CSV / JSON / Excel Converter',
      title: 'Convert SQL Dump to CSV, JSON & Excel Online Free | Image Solutions',
      description:
        'Parse MySQL, PostgreSQL, and SQLite .sql dumps into CSV, JSON, and Excel (.xlsx) sheets—or generate clean SQL INSERT scripts locally in your browser.',
      keywords: [
        'sql to csv online',
        'sql dump to excel',
        'sql to json converter',
        'json to sql insert generator',
        'local sql parser free',
      ],
      h1: 'Convert SQL Dumps to CSV, JSON & Excel — and Back Locally',
      intro:
        'Extract tables from .sql backup dumps directly into Excel, JSON, or CSV without spinning up a database server—or turn CSV/JSON arrays into clean PostgreSQL, MySQL, or SQLite INSERT statements.',
      steps: [
        'Pick SQL → Tabular or Tabular → SQL mode and paste or upload your file.',
        'Select dialect (PostgreSQL, MySQL, SQLite) and preview parsed tables.',
        'Export individual tables to CSV/JSON/XLSX or download all tables as a ZIP.',
      ],
      faqs: [
        {
          question: 'Can a multi-table SQL dump be exported all at once?',
          answer:
            'Yes, parsed tables can be browsed individually or batch-exported into a single ZIP bundle or multi-sheet XLSX.',
        },
        {
          question: 'Does SQL generation escape quotes and Arabic strings properly?',
          answer:
            'Yes, string literals and dialect identifiers are properly escaped to avoid syntax errors.',
        },
        {
          question: 'Are database backups ever uploaded online?',
          answer:
            'Never. SQL parsing runs strictly inside your browser.',
        },
      ],
    },
  },

  'subtitle-sync-editor': {
    slug: 'subtitle-sync-editor',
    category: 'files',
    toolId: 'subtitle-srt-vtt-converter',
    relatedSlugs: ['markdown-converter', 'file-metadata-inspector', 'yaml-xml-converter'],
    ar: {
      name: 'استوديو الترجمة الذكية ومزامنة SRT وWebVTT',
      title: 'توليد الترجمة تلقائياً بالذكاء الاصطناعي (Whisper) ومزامنة SRT وWebVTT مجاناً | حلول الصور',
      description:
        'استخرج ترجمة الفيديو والصوت تلقائياً بـ Whisper محلياً دون رفع ملفاتك، حرّر السطور على الموجة الصوتية، صحح الانجراف بنقطتين، وصدّر SRT وVTT وASS Karaoke وLRC وJSON مع إصلاح Windows-1256 العربي.',
      keywords: [
        'توليد ترجمة الفيديو تلقائيا بالعربي',
        'تفريغ الفيديو الى srt بالذكاء الاصطناعي محليا',
        'تحويل SRT إلى WebVTT',
        'مزامنة ملف الترجمة وتصحيح الانجراف',
        'إصلاح حروف الترجمة العربية Windows-1256',
      ],
      h1: 'استوديو الترجمة التلقائية (Whisper) ومزامنة ملفات SRT ↔ WebVTT ↔ ASS ↔ LRC',
      intro:
        'حوّل الصوت والفيديو إلى ترجمة احترافية دقيقة الكلمات مباشرة داخل متصفحك عبر نموذج Whisper المحلي، وحرّر التوقيتات على الموجة الصوتية مع تصحيح الانجراف الزمني بنقطتين، فحص سرعة القراءة (CPS)، دمج ترجمتين، وتصدير كل الصيغ بحزمة ZIP.',
      steps: [
        'ارفع ملف فيديو/صوت لتوليد الترجمة تلقائياً عبر Whisper المحلي (بعد موافقتك على حفظ النموذج)، أو ارفع/ألصق ملف ترجمة (.srt، .vtt، .ass، .lrc، .json).',
        'استخدم الموجة الصوتية والمشغل للمعاينة المباشرة، وقسّم أو ادمج السطور، وطبّق الإزاحة أو تصحيح الانجراف بنقطتين، وأصلح التداخلات وسرعة القراءة.',
        'أضف ترجمة لغة ثانية عند الحاجة أو نسّق التشكيل والترقيم العربي، ثم نزّل الملف بالصيغة المطلوبة أو صدّر كل الصيغ في ملف ZIP واحد.',
      ],
      faqs: [
        {
          question: 'كيف تعمل ميزة توليد الترجمة التلقائية (Whisper) داخل المتصفح دون خادم؟',
          answer:
            'بعد موافقتك الصريحة على نافذة التحميل التي تعرض حجم النموذج (Tiny ~75MB أو Base ~145MB أو Small ~480MB)، تُجلب ملفات النموذج من خادم التطبيق نفسه وتُحفظ في Cache API للعمل دون إنترنت. يُفك ترميز الصوت محلياً عبر Web Audio ويُحلل في Web Worker باستخدام WebGPU أو WASM دون مغادرة جهازك.',
        },
        {
          question: 'ما هي دقة التعرّف التلقائي على اللهجات العربية والكلمات؟',
          answer:
            'تتفاوت دقة التفريغ والتوقيتات على مستوى الكلمة حسب حجم النموذج المختار واللهجة وجودة التسجيل والضجيج المحيط؛ لذلك يُنصح باختيار نموذج Small للغة العربية ومراجعة السطور سريعاً داخل محرر الخط الزمني.',
        },
        {
          question: 'كيف أصحح تأخر الترجمة التدريجي عن الفيلم (تأخر يتزايد بمرور الوقت)؟',
          answer:
            'استخدم أداة «تصحيح الانجراف الزمني بنقطتين»: أدخل التوقيت القديم والتوقيت الصحيح لأول جملة في بداية الفيديو ولجملة قريبة من نهايته، وسيعيد المحرك قياس كل السطور خطياً بدقة الميلي ثانية.',
        },
        {
          question: 'هل تحافظ الأداة على اللغة العربية التالفة (Windows-1256) وعلامات الترقيم؟',
          answer:
            'نعم، يكتشف فاحص الترميز ملفات Windows-1256 وUTF-16 تلقائياً ويعيد بناء النص العربي السليم بترميز UTF-8 نظيف، مع أدوات مخصصة لإزالة التشكيل/التطويل وتوحيد علامات الترقيم (؟ ، ؛) وتغليف محارف الاتجاه RTL وتضمين UTF-8 BOM.',
        },
        {
          question: 'ما فائدة تحذيرات سرعة القراءة (CPS) وإصلاح التداخلات؟',
          answer:
            'يحسب الاستوديو عدد الأحرف في الثانية لكل سطر وينبهك عند تجاوز 20 أو 25 حرفاً/ثانية لكي يتمكن المشاهد من القراءة بارتياح، كما يتيح إصلاح أي تداخل زمني بين السطور بضغطة واحدة.',
        },
        {
          question: 'هل يمكن دمج ترجمتين في وقت واحد وتصدير ملفات كاريوكي ASS أو حزمة ZIP؟',
          answer:
            'نعم، في تبويب «ترجمة مزدوجة» يمكنك رفع ملف اللغة الثانية لدمجه زمنياً مع السطور الحالية، كما يمكنك التصدير بصيغ SRT وWebVTT وASS وASS Karaoke ({\\k}) وLRC وEnhanced LRC وTXT وJSON أو تنزيلها كلها في ملف ZIP واحد.',
        },
      ],
    },
    en: {
      name: 'Pro Subtitle Studio & Local Whisper Auto-Captions',
      title: 'Auto-Caption Video Offline (Whisper) & Subtitle Sync Editor (SRT, VTT, ASS, LRC) | Image Solutions',
      description:
        'Generate word-timed captions locally with on-device Whisper (WebGPU/WASM), edit on interactive waveform & video preview, fix two-anchor drift, merge bilingual tracks, check CPS, and export SRT/VTT/ASS Karaoke/LRC/JSON/ZIP.',
      keywords: [
        'offline whisper auto captions browser',
        'srt to vtt converter',
        'two anchor subtitle drift fix',
        'bilingual dual subtitle merger',
        'fix arabic windows-1256 subtitles',
      ],
      h1: 'Pro Subtitle Studio: Local Whisper Captions & Timeline Sync (SRT ↔ WebVTT ↔ ASS ↔ LRC)',
      intro:
        'Transcribe any video or audio file into word-timed captions 100% locally using on-device Whisper (Tiny, Base, or Small), fine-tune cues against an interactive waveform and live Canvas caption overlay, repair timing drift and overlaps, merge dual languages, and export every format.',
      steps: [
        'Upload an audio/video file to generate word-timed captions locally with Whisper (cached offline after consent), or load/paste an existing .srt, .vtt, .ass, .lrc, or .json track.',
        'Scrub the interactive waveform, preview Canvas caption burn-in styles, split/merge cues, check CPS speed warnings, or run two-anchor drift correction.',
        'Optionally merge a second language track or normalize Arabic diacritics/punctuation, then download any format or a complete ZIP bundle.',
      ],
      faqs: [
        {
          question: 'How does on-device Whisper auto-captioning protect my privacy?',
          answer:
            'Audio is decoded locally in Web Audio and processed inside a browser Web Worker (WebGPU or WASM). After your consent in the size dialog, model weights are fetched strictly from this app origin and cached via Cache API for offline reuse—no media is ever uploaded.',
        },
        {
          question: 'Does transcription accuracy depend on model size and dialect?',
          answer:
            'Yes. Larger models (such as Small vs Tiny) generally yield better recognition for Arabic dialects and noisy speech, though results still benefit from quick review in the inline timeline editor.',
        },
        {
          question: 'How do I fix progressive subtitle drift where captions go out of sync near the end?',
          answer:
            'Use Two-Anchor Timing Drift Correction by entering the old and true timestamps for one cue near the start and one near the end; the studio stretches or compresses every cue proportionally.',
        },
        {
          question: 'Can it rescue garbled Windows-1256 Arabic `.srt` files and clean diacritics?',
          answer:
            'Yes. Automatic encoding detection rescues Windows-1256 and UTF-16 into clean UTF-8, and dedicated Arabic normalization tools strip tashkeel/tatweel, unify Arabic punctuation, and wrap Unicode RTL markers.',
        },
        {
          question: 'What export formats and bilingual tools are included?',
          answer:
            'You can merge a secondary subtitle file for dual-language output and export SRT, WebVTT, ASS, ASS Karaoke (\\k tags), LRC, Enhanced LRC, TXT, JSON, or all formats bundled inside a single ZIP archive.',
        },
      ],
    },
  },

  'file-hash-compare': {
    slug: 'file-hash-compare',
    category: 'files',
    toolId: 'file-hash-compare-split',
    relatedSlugs: ['split-merge-files', 'file-metadata-inspector', 'archive-extractor-compressor'],
    workbenchPreset: { fileStage4SubMode: 'checksum' },
    ar: {
      name: 'فحص التجزئة Hash والمقارنة الثنائية للملفات',
      title: 'فحص التجزئة SHA-256 وMD5 والمقارنة الثنائية للملفات أونلاين مجاناً | حلول الصور',
      description:
        'احسب بصمات SHA-256 وSHA-512 وMD5 وCRC-32 وقارن أي ملفين بايت ببايت لاكتشاف أول اختلاف أونلاين مجاناً داخل متصفحك بخصوصية تامة.',
      keywords: [
        'حساب بصمة SHA-256 للملف',
        'التحقق من سلامة الملفات MD5',
        'مقارنة ملفين بايت ببايت',
        'فحص تجزئة الملفات أونلاين',
        'file checksum compare online',
      ],
      h1: 'فحص بصمات SHA-256 وMD5 والمقارنة الثنائية الدقيقة للملفات',
      intro:
        'تأكد من سلامة تنزيلاتك ومطابقة النسخ الاحتياطية عبر حساب بصمات التجزئة التشفيرية المتعددة (CRC-32، MD5، SHA-1، SHA-256، SHA-512) ومقارنة ملفين على مستوى البايت في متصفحك.',
      steps: [
        'اسحب الملف لفحص بصماته، أو انتقل لتبويب المقارنة لرفع ملفين (أ و ب).',
        'أدخل البصمة المتوقعة للتحقق التلقائي من التطابق، أو افحص مواضع اختلاف البايتات.',
        'انسخ بصمات التجزئة أو نزّل تقرير المقارنة الثنائية فوراً.',
      ],
      faqs: [
        {
          question: 'ما هي خوارزميات التجزئة التي تحسبها الأداة في نفس الوقت؟',
          answer:
            'تحسب الأداة خوارزميات CRC-32 وMD5 وSHA-1 وSHA-256 وSHA-512 دفعة واحدة داخل متصفحك.',
        },
        {
          question: 'كيف تفيد المقارنة الثنائية بين ملفين؟',
          answer:
            'تحدد نسبة التطابق الإجمالية وتعرض عنوان البايت (Hex Offset) لأول الاختلافات حتى لو اختلفا في بايت واحد فقط.',
        },
        {
          question: 'هل يتم رفع ملفاتي الحساسة لحساب Hash؟',
          answer:
            'لا إطلاقاً، يعتمد الحساب على Web Crypto API المحلي داخل متصفحك دون نقل بايت واحد عبر الشبكة.',
        },
      ],
    },
    en: {
      name: 'File Checksum Audit & Binary Compare',
      title: 'SHA-256 / MD5 File Checksum & Binary Diff Online Free | Image Solutions',
      description:
        'Compute CRC-32, MD5, SHA-1, SHA-256, and SHA-512 checksums and run byte-level binary comparisons locally in your browser for free with zero uploads.',
      keywords: [
        'sha256 file checksum online',
        'verify md5 hash browser',
        'binary file diff tool',
        'compare two files byte by byte',
        'local file integrity checker',
      ],
      h1: 'Cryptographic File Hash Audit & Byte-Level Binary Diff',
      intro:
        'Verify software downloads and inspect binary builds by computing five simultaneous checksums (CRC-32, MD5, SHA-1, SHA-256, SHA-512) and diffing files down to exact hex offsets locally.',
      steps: [
        'Drop a file to compute checksums or load two files to run a binary comparison.',
        'Paste an expected hash string to confirm an exact match or inspect hex offsets.',
        'Copy verified digests or download a comparison summary.',
      ],
      faqs: [
        {
          question: 'Which hash algorithms are generated simultaneously?',
          answer:
            'Every inspected file outputs CRC-32, MD5, SHA-1, SHA-256, and SHA-512 digests in one pass.',
        },
        {
          question: 'Are huge files uploaded to calculate SHA-256?',
          answer:
            'No, hardware-accelerated browser Web Crypto hashes files purely in local memory.',
        },
        {
          question: 'Can binary diff locate single-byte differences?',
          answer:
            'Yes, it reports match percentage, size deltas, and exact hex offsets of differences.',
        },
      ],
    },
  },

  'split-merge-files': {
    slug: 'split-merge-files',
    category: 'files',
    toolId: 'file-hash-compare-split',
    isSubRoute: true,
    parentSlug: 'file-hash-compare',
    relatedSlugs: ['file-hash-compare', 'archive-extractor-compressor', 'merge-pdf'],
    workbenchPreset: { fileStage4SubMode: 'split-merge' },
    ar: {
      name: 'تقسيم ودمج الملفات الكبيرة',
      title: 'تقسيم ودمج الملفات الكبيرة أونلاين مجاناً – معالجة محلية سريعة | حلول الصور',
      description:
        'قسّم الملفات الكبيرة إلى أجزاء متساوية الحجم مع ملف تحقق SHA-256 Manifest ثم أعد دمجها بضغطة واحدة أونلاين مجاناً داخل متصفحك بخصوصية تامة.',
      keywords: [
        'تقسيم الملفات الكبيرة',
        'تقطيع ملف إلى أجزاء',
        'دمج أجزاء الملف المفصولة',
        'split merge large files online',
        'تقسيم ملف مع التحقق SHA-256',
      ],
      h1: 'تقسيم الملفات الكبيرة إلى أجزاء وإعادة دمجها مع تحقق SHA-256',
      intro:
        'تجاوز قيود أحجام المرفقات عبر تقسيم أي ملف إلى أجزاء ثنائية متساوية (.part-001...) مصحوبة بملف manifest.json للتحقق من سلامتها، وإعادة دمجها في أي وقت محلياً.',
      steps: [
        'ارفع الملف الكبير واختر حجم الجزء المطلوب (مثل 1MB أو 10MB أو قيمة مخصصة).',
        'نزّل الأجزاء المقسّمة وملف التحقق داخل أرشيف ZIP منظم.',
        'لإعادة الدمج: ارفع الأجزاء في تبويب الدمج ليتم التحقق من SHA-256 وإرجاع الملف الأصلي مطابقاً 100%.',
      ],
      faqs: [
        {
          question: 'كيف أضمن أن الملف بعد إعادة الدمج لم يتلف أو يفقد بايتاً واحداً؟',
          answer:
            'يرفق المحرك بصمة SHA-256 للملف الأصلي في manifest.json ويطابقها تلقائياً فور دمج الأجزاء.',
        },
        {
          question: 'هل يعمل التقسيم والدمج على أي نوع ملف مثل الفيديو أو الأرشيف؟',
          answer:
            'نعم، يتعامل المحرك مع البايتات الخام لأي نوع ملف دون تغيير محتواه.',
        },
        {
          question: 'هل تُرفع ملفاتي الكبيرة عند تقسيمها؟',
          answer:
            'لا نهائياً، يُقسّم الملف ويُدمج داخل متصفحك بسرعة كبيرة دون أي استهلاك لرفع الإنترنت.',
        },
      ],
    },
    en: {
      name: 'Split & Merge Large Files',
      title: 'Split & Reassemble Large Files Online Free | Image Solutions',
      description:
        'Split large files into fixed-size binary chunks with SHA-256 manifest verification and reassemble them anytime inside your browser for free.',
      keywords: [
        'split large file into chunks',
        'merge file parts online',
        'binary file splitter browser',
        'reassemble split parts sha256',
        'split file for email limit',
      ],
      h1: 'Split Large Files into Chunks & Reassemble with SHA-256 Check',
      intro:
        'Break oversized files into exact byte chunks (.part-001...) paired with a SHA-256 integrity manifest—and reassemble them back into a bit-identical file inside your browser.',
      steps: [
        'Select any large file and choose a target chunk size (preset MB or custom KB).',
        'Download split parts alongside manifest.json inside a clean ZIP package.',
        'To merge back, load all parts in Merge mode to verify SHA-256 integrity and download.',
      ],
      faqs: [
        {
          question: 'How do I verify the reassembled file is bit-identical to the original?',
          answer:
            'Each split bundle includes a manifest.json storing the original SHA-256 digest checked automatically upon merge.',
        },
        {
          question: 'Does splitting work with videos, ISOs, or encrypted backups?',
          answer:
            'Yes, raw binary chunking works identically on any file extension.',
        },
        {
          question: 'Are split or merged files sent across the network?',
          answer:
            'Never. Chunking and reassembly execute 100% locally in browser memory.',
        },
      ],
    },
  },

  'json-formatter-validator': {
    slug: 'json-formatter-validator',
    category: 'files',
    toolId: 'json-formatter-validator',
    relatedSlugs: ['yaml-xml-converter', 'csv-to-json', 'text-diff-checker'],
    ar: {
      name: 'استوديو وفاحص وتنسيق JSON الاحترافي',
      title: 'منسق وفاحص JSON الاحترافي ومحرك استعلامات JSONPath وjq أونلاين مجاناً | حلول الصور',
      description:
        'نسّق وتحقق من صحة JSON بالسطر والعمود، استعلم بـ JSONPath وjq، تحقق من مخطط JSON Schema، قارن الفروق Diff وPatch، وأصلح صياغة JSON التالفة محلياً 100%.',
      keywords: [
        'منسق JSON أونلاين',
        'فحص أخطاء JSON بالسطر والعمود',
        'استعلامات JSONPath و jq بالعربي',
        'مقارنة ملفات JSON diff patch',
        'توليد مخطط JSON Schema',
      ],
      h1: 'استوديو تنسيق وفحص JSON الشامل: استعلامات JSONPath وjq ومخطط Schema ومقارنة Diff',
      intro:
        'بيئة متكاملة لمطوري الويب ومحللي البيانات: نسّق وافحص صياغة JSON بدقة السطر والعمود، نفّذ استعلامات JSONPath وjq مع اقتراح المسارات، أصلح الفواصل وعلامات التنصيص المكسورة تلقائياً، تحقق من مخططات JSON Schema، وقارن الفروق الهيكلية مع تصدير RFC 6902 Patch وتوليد أكواد TypeScript وPython وGo وCSV.',
      steps: [
        'الصق كود JSON أو ارفع ملف .json أو جرّب البيانات النموذجية مع فحص فوري للصياغة.',
        'استخدم أدوات التنسيق (2/4 مسافات أو Tab)، الضغط (Minify)، ترتيب المفاتيح، أو اضغط «إصلاح الصياغة» لمعالجة الفواصل الزائدة وعلامات التنصيص الفردية.',
        'تصفح عبر شجرة العقد أو شبكة الجدول، ونفّذ استعلامات JSONPath وjq، أو تحقّق من مخطط Schema وقارن الفروق ثم صدّر بالصيغة التي تختارها.',
      ],
      faqs: [
        {
          question: 'كيف يكتشف الاستوديو موضع خطأ صياغة JSON ويوفر زر الانتقال للخطأ؟',
          answer:
            'يحلل المحرك رسالة محلل JSON ويستخرج موقع البايت بدقة ليحوله إلى رقم السطر والعمود مع إبراز السطر المتأثر، كما يتيح زر «انتقال لمكان الخطأ» التمرير ووضع المؤشر عند نقطة الخطأ فوراً.',
        },
        {
          question: 'ما هي استعلامات JSONPath وjq المدعومة وكيف يمكن حفظها؟',
          answer:
            'يدعم محرك الاستعلامات معيار JSONPath (RFC 9535) ومحرك مرشحات jq بما يشمل الأنابيب (|)، واستخراج الحقول (.field)، ومطابقة المصفوفات (.[]), والدوال المدمجة (keys, length, map, select). يمكنك النقر على أي عقدة في الشجرة لنسخ مسارها وحفظ استعلاماتك المفضلة محلياً في المتصفح.',
        },
        {
          question: 'ما الذي يفعله وضع «إصلاح التنسيق التالف» في JSON؟',
          answer:
            'يعالج تلقائياً الفواصل الزائدة اللاحقة (trailing commas)، علامات التنصيص الفردية، التعليقات (// و /* */)، المفاتيح غير المحاطة باقتباس، إغلاق الأقواس المفتوحة في الملفات المبتورة، وتحويل خطوط JSONL/NDJSON إلى مصفوفة صالحة.',
        },
        {
          question: 'كيف تتعامل الأداة مع الأرقام الكبيرة جداً لمنع فقدان الدقة الحسابية؟',
          answer:
            'تستخدم الأداة تقنية التحليل اللاخساري (Lossless BigNum) للحفاظ على الأرقام الصحيحة الضخمة (مثل معرفات تويتر وسلاسل الكتل 64-bit) دون تقريبها أو تحويلها لقيم غير دقيقة بموجب قيود IEEE-754.',
        },
        {
          question: 'كيف تعمل مقارنة الفروق الهيكلية (Structural JSON Diff) وتصدير Patch؟',
          answer:
            'تقارن الأداة مستندين مع تجاهل ترتيب المفاتيح، مع خيار مطابقة عناصر المصفوفات بواسطة حقل معرف مخصص (مثل id أو uuid)، وتوفر تصديراً رسمياً لترقيع التغييرات بتنسيق RFC 6902 JSON Patch.',
        },
        {
          question: 'هل يمكن توليد واجهات TypeScript وأكواد Python وGo تلقائياً؟',
          answer:
            'نعم، يحلل الاستوديو بنية البيانات ويولد فوراً واجهات TypeScript Interfaces، وفئات Python Dataclass، وهياكل Go Struct، بالإضافة إلى تصدير جداول CSV وبيانات YAML بضغطة زر واحدة.',
        },
      ],
    },
    en: {
      name: 'Pro JSON Formatter, Validator & Query Studio',
      title: 'Pro JSON Formatter, Validator, JSONPath & jq Query Studio Online Free | Image Solutions',
      description:
        'Format, validate by line/column, query with JSONPath & jq, validate JSON Schema, compute structural diffs with RFC 6902 patch, repair broken JSON, and generate TypeScript/Python/Go types locally 100%.',
      keywords: [
        'json formatter validator pro',
        'jsonpath and jq filter online',
        'json schema validator generator',
        'structural json diff patch rfc 6902',
        'repair broken json single quotes trailing commas',
      ],
      h1: 'Pro JSON Studio: Formatting, Exact Validation, JSONPath/jq Queries, Schema & Diff',
      intro:
        'Comprehensive developer workbench: validate and format JSON with exact line/column error feedback, execute live JSONPath (RFC 9535) and jq queries with path autocompletion, repair corrupted syntax, validate Draft-07/2019/2020 schemas, diff documents, and generate TypeScript/Python/Go code.',
      steps: [
        'Paste raw JSON, upload a `.json` file, or load the built-in sample payload with instant syntax feedback.',
        'Format (2/4 spaces or Tab), minify, sort keys, or click Repair Broken JSON to fix trailing commas and quotes.',
        'Explore via collapsible Tree or Table view, run JSONPath/jq queries, validate schemas, diff revisions, and export code types.',
      ],
      faqs: [
        {
          question: 'How does the tool pinpoint syntax errors and support jumping to the exact error location?',
          answer:
            'The validator parses syntax error byte positions into exact line and column coordinates, displays the offending snippet, and features a "Jump to Error" button that scrolls and selects the error point.',
        },
        {
          question: 'What JSONPath and jq query capabilities are supported?',
          answer:
            'The studio runs RFC 9535 JSONPath alongside a pure-JS jq engine supporting pipes (|), field selectors, array slicing, map(), select(), keys, and length. You can click any node in Tree View to copy its path and save queries locally.',
        },
        {
          question: 'How does the automatic JSON Repair feature work?',
          answer:
            'Repair mode cleans trailing commas, normalizes single quotes to double quotes, strips comments, quotes naked object keys, closes unterminated braces/brackets on truncated files, and converts JSONL/NDJSON into arrays.',
        },
        {
          question: 'How does exact big-number handling protect 64-bit integers from precision loss?',
          answer:
            'Our lossless big-number engine preserves integers exceeding Number.MAX_SAFE_INTEGER (such as Snowflake IDs and crypto balances) without IEEE-754 floating-point rounding.',
        },
        {
          question: 'How does the structural JSON Diff work with array item matching?',
          answer:
            'The diff engine compares two documents regardless of key order, matches array items by a chosen key (e.g. id, uuid), and exports changes as standard RFC 6902 JSON Patch operations.',
        },
        {
          question: 'Can I generate TypeScript, Python, Go, CSV, and YAML code directly from my JSON?',
          answer:
            'Yes, the Code Generation tab creates typed TypeScript interfaces, Python dataclasses, Go structs, CSV spreadsheets, and clean YAML with one-click copy and download.',
        },
      ],
    },
  },

  'password-generator-checker': {
    slug: 'password-generator-checker',
    category: 'files',
    toolId: 'password-generator-checker',
    relatedSlugs: ['file-hash-compare', 'protect-unlock-pdf', 'text-encoder-decoder'],
    ar: {
      name: 'مولد كلمات المرور القوية وفاحص قوتها',
      title: 'مولد كلمات المرور القوية وفاحص القوة أونلاين مجانًا | حلول الصور',
      description:
        'ولّد كلمات مرور عشوائية وعبارات مرور سهلة الحفظ مشفّرة محليًا عبر Web Crypto وافحص الإنتروبيا ووقت الكسر التقديري دون إرسال أي بيانات للإنترنت.',
      keywords: [
        'مولد كلمات مرور قوية',
        'فاحص قوة كلمة المرور',
        'توليد كلمة سر عشوائية',
        'وقت كسر كلمة المرور',
        'password generator strength checker',
      ],
      h1: 'مولد كلمات المرور القوية وعبارات المرور وفاحص القوة محليًا',
      intro:
        'أنشئ كلمات مرور عشوائية مشفّرة من 8 إلى 128 حرفًا أو عبارات مرور سهلة الحفظ باستخدام window.crypto.getRandomValues، وافحص قوة أي كلمة مرور ومقياس الإنتروبيا ووقت الكسر التقديري دون اتصال بأي خادم.',
      steps: [
        'اختر وضع التوليد (كلمة مرور عشوائية أو عبارة مرور) واضبط الطول والخيارات المطلوبة.',
        'ولّد من 1 إلى 10 كلمات مرور دفعة واحدة وانسخها بضغطة واحدة.',
        'اختبر أي كلمة مرور داخل فاحص القوة لمعرفة الإنتروبيا والوقت التقديري لكسرها ونصائح التحسين.',
      ],
      faqs: [
        {
          question: 'كيف تضمن الأداة عشوائية حقيقية وآمنة لكلمات المرور؟',
          answer:
            'تعتمد حصريًا على واجهة التشفير الآمنة في المتصفح window.crypto.getRandomValues مع خوارزمية إزالة الانحياز (Rejection Sampling).',
        },
        {
          question: 'هل يتم حفظ أو إرسال كلمات المرور لأي خادم؟',
          answer:
            'لا نهائيًا، يعمل المولد والفاحص محليًا 100% داخل ذاكرة متصفحك فقط دون تخزين أو اتصال خارجي.',
        },
        {
          question: 'ما هو وضع عبارة المرور سهلة الحفظ (Passphrase)؟',
          answer:
            'يولّد من 4 إلى 8 كلمات عشوائية مفصولة بشرطة يسهل تذكرها وكتابتها مع إمكانية تكبير الحروف وإضافة رقم لرفع الأمان.',
        },
      ],
    },
    en: {
      name: 'Strong Password Generator & Strength Checker',
      title: 'Strong Password Generator, Passphrase & Crack-Time Checker | Image Solutions',
      description:
        'Generate cryptographically secure random passwords (8–128 chars) or memorable passphrases locally via Web Crypto and measure entropy and crack time.',
      keywords: [
        'strong password generator',
        'password strength checker',
        'passphrase generator online',
        'password entropy crack time',
        'web crypto password maker',
      ],
      h1: 'Cryptographic Password Generator, Passphrases & Crack-Time Checker',
      intro:
        'Create truly random passwords (8–128 characters) or hyphenated memorable passphrases powered strictly by window.crypto.getRandomValues, and audit any password’s entropy bits and realistic brute-force crack time locally.',
      steps: [
        'Pick Random Password or Memorable Passphrase mode and configure length/character options.',
        'Generate 1 to 10 secure passwords at once and copy any entry in one click.',
        'Type or paste any password in the Strength Checker to inspect entropy bits, crack time, and tips.',
      ],
      faqs: [
        {
          question: 'Does the generator use cryptographically secure randomness?',
          answer:
            'Yes—it exclusively uses `window.crypto.getRandomValues` with rejection sampling to eliminate modulo bias.',
        },
        {
          question: 'Are generated or checked passwords ever sent over the network?',
          answer:
            'Never. Everything runs 100% inside browser memory with zero logging or server calls.',
        },
        {
          question: 'How is estimated crack time calculated?',
          answer:
            'Using realistic effective entropy (penalizing common words, repeats, and sequences) against an offline GPU rig trying 10 billion guesses per second.',
        },
      ],
    },
  },

  'unix-timestamp-converter': {
    slug: 'unix-timestamp-converter',
    category: 'files',
    toolId: 'unix-timestamp-converter',
    relatedSlugs: ['json-formatter-validator', 'sql-converter', 'password-generator-checker'],
    ar: {
      name: 'محول الطوابع الزمنية والتوقيت',
      title: 'محول Unix Timestamp إلى تاريخ ووقت والعكس مجانًا | حلول الملفات',
      description:
        'اعرض Unix Timestamp الحالي بالثواني والملي ثانية وحوّل أي طابع زمني إلى تاريخ UTC ومحلي ووقت نسبي (منذ 3 أيام) والعكس محليًا 100%.',
      keywords: [
        'محول unix timestamp',
        'تحويل timestamp إلى تاريخ',
        'تحويل التاريخ إلى epoch',
        'الوقت الحالي بالثواني',
        'unix timestamp converter online',
      ],
      h1: 'محول الطوابع الزمنية (Unix Timestamp ↔ Date/Time) المباشر',
      intro:
        'تابع الوقت الحالي بصيغة Unix Epoch بالثواني والملي ثانية مع نسخ فوري، وحوّل أي طابع زمني إلى تاريخ UTC ومحلي ونسبي أو حوّل أي تاريخ إلى Timestamp محليًا بدقة.',
      steps: [
        'انسخ Unix Timestamp الحالي بالثواني أو الملي ثانية أو أوقفه مؤقتًا.',
        'أدخل أي رقم Timestamp لتحويله إلى تاريخ ISO وUTC ومحلي ووقت نسبي.',
        'استخدم اللوحة المقابلة لتحويل أي تاريخ ووقت إلى Unix Seconds وMilliseconds.',
      ],
      faqs: [
        {
          question: 'هل يكتشف المحول تلقائيًا الثواني مقابل الملي ثانية؟',
          answer:
            'نعم، يميز تلقائيًا بين الأرقام من 10 خانات (ثوانٍ) و13 خانة (ملي ثانية) مع إمكانية التحديد اليدوي.',
        },
        {
          question: 'هل يدعم عرض الوقت النسبي مثل «منذ 3 أيام»؟',
          answer:
            'نعم، يحسب الفارق الزمني ويعرضه بالعربية والإنجليزية للماضي والمستقبل.',
        },
        {
          question: 'هل يدعم التحويل بتوقيت UTC أو التوقيت المحلي؟',
          answer:
            'نعم، يمكنك التبديل بين تفسير التاريخ المدخل كتوقيت محلي أو توقيت عالمي UTC.',
        },
      ],
    },
    en: {
      name: 'Unix Timestamp Converter',
      title: 'Unix Timestamp Converter – Epoch Seconds/ms ↔ Date & UTC | File Solutions',
      description:
        'View the live Unix Epoch timestamp in seconds and milliseconds and convert any timestamp to UTC, local, and relative time (or vice versa) 100% locally.',
      keywords: [
        'unix timestamp converter',
        'epoch to date online',
        'date to unix timestamp',
        'current unix time seconds',
        'milliseconds timestamp utc',
      ],
      h1: 'Live Unix Timestamp (Epoch) ↔ Date & UTC Converter',
      intro:
        'Track the live Unix clock in seconds and milliseconds with one-click copy, convert any timestamp into readable UTC, Local, ISO-8601, and relative time, or convert dates back into epoch numbers.',
      steps: [
        'Copy the live current Unix timestamp in seconds or milliseconds—pause anytime.',
        'Enter a timestamp to auto-detect seconds vs ms and view UTC, local, and relative output.',
        'Use the Date → Timestamp panel with UTC or Local toggle to generate exact epoch values.',
      ],
      faqs: [
        {
          question: 'Does it auto-detect seconds vs milliseconds?',
          answer:
            'Yes, 10-digit values are parsed as seconds and 12+ digit values as milliseconds automatically, with manual override.',
        },
        {
          question: 'Can I convert dates before 1970 (negative timestamps)?',
          answer:
            'Yes, negative Unix timestamps are supported cleanly.',
        },
        {
          question: 'Does conversion depend on a backend server?',
          answer:
            'No, all epoch math runs strictly locally inside your browser.',
        },
      ],
    },
  },

  'fake-test-data-generator': {
    slug: 'fake-test-data-generator',
    category: 'files',
    toolId: 'fake-test-data-generator',
    relatedSlugs: ['json-formatter-validator', 'sql-converter', 'csv-to-json'],
    ar: {
      name: 'مولد البيانات التجريبية للمطورين',
      title: 'مولد البيانات التجريبية JSON وCSV وSQL مجانًا | حلول الملفات',
      description:
        'ولّد من 1 إلى 100 سجل بيانات وهمية واقعية (أسماء، إيميلات، هواتف، مدن، شركات، UUID، تواريخ) محليًا وصدّرها فورًا بصيغة JSON أو CSV أو SQL INSERT.',
      keywords: [
        'مولد بيانات تجريبية',
        'بيانات وهمية للاختبار',
        'توليد json csv sql وهمي',
        'مولد uuid وأسماء تجريبية',
        'fake test data generator',
      ],
      h1: 'مولد البيانات التجريبية للمطورين (JSON / CSV / SQL INSERT)',
      intro:
        'أنشئ بيانات اختبار واقعية بالعربية أو الإنجليزية أو مختلطة لقواعد البيانات وواجهات API محليًا 100% — مع اختيار الحقول وعدد السجلات (1 إلى 100) والتصدير الفوري.',
      steps: [
        'حدد عدد السجلات (من 1 إلى 100) ولغة البيانات (عربي، إنجليزي، أو مختلط).',
        'فعّل أو ألغِ الحقول المطلوبة (UUID، الاسم، الإيميل، الهاتف، المدينة، الشركة، التاريخ).',
        'عاين النتيجة في الجدول ثم انسخ أو نزّل ملف JSON أو CSV أو SQL INSERT فورًا.',
      ],
      faqs: [
        {
          question: 'هل الإيميلات والأرقام المولّدة حقيقية أم آمنة للاختبار؟',
          answer:
            'كل البيانات وهمية وآمنة تمامًا وتستخدم نطاقات محجوزة للاختبار مثل example.com.',
        },
        {
          question: 'هل يدعم التصدير المباشر كأوامر SQL INSERT؟',
          answer:
            'نعم، يمكنك تحديد اسم الجدول وتنزيل ملف .sql يحتوي أوامر INSERT جاهزة للتنفيذ.',
        },
        {
          question: 'هل تعمل الأداة بدون اتصال بالإنترنت أو خادم؟',
          answer:
            'نعم، يتم توليد وتصدير جميع السجلات محليًا 100% داخل متصفحك.',
        },
      ],
    },
    en: {
      name: 'Fake Test Data Generator',
      title: 'Fake Test Data Generator – Mock JSON, CSV & SQL INSERT Free | File Solutions',
      description:
        'Generate 1 to 100 realistic mock records (names, emails, phones, cities, companies, UUIDs, dates) locally and export straight to JSON, CSV, or SQL INSERT.',
      keywords: [
        'fake test data generator',
        'mock json csv sql generator',
        'dummy user data arabic english',
        'generate uuid test records',
        'sql insert seed generator',
      ],
      h1: 'Local Fake Test Data Generator for Developers (JSON / CSV / SQL)',
      intro:
        'Create realistic Arabic, English, or mixed seed records (1–100 rows) with UUIDs, names, emails, phones, cities, companies, and dates right inside your browser—export ready for APIs and databases.',
      steps: [
        'Pick record count (1–100), data locale (Arabic, English, or Mixed), and SQL table name.',
        'Toggle the fields you need: UUID, name, email, phone, city, company, and date.',
        'Preview inside Table View, then copy or download JSON, CSV, or SQL INSERT.',
      ],
      faqs: [
        {
          question: 'Are generated emails safe to use in QA environments?',
          answer:
            'Yes—emails exclusively use reserved test domains like `example.com` and `test.local`.',
        },
        {
          question: 'Does exported CSV support Arabic names in Excel?',
          answer:
            'Yes, CSV downloads include a UTF-8 BOM header so Excel opens Arabic characters cleanly.',
        },
        {
          question: 'Is any generated dataset sent to a remote API?',
          answer:
            'Never—all mock records are synthesized strictly locally inside your browser.',
        },
      ],
    },
  },

  'csv-list-cleaner': {
    slug: 'csv-list-cleaner',
    category: 'files',
    toolId: 'csv-list-cleaner',
    relatedSlugs: ['csv-to-excel', 'csv-to-json', 'fake-test-data-generator'],
    ar: {
      name: 'منظف ومزيل تكرارات قوائم CSV و Excel الذكي',
      title: 'منظف ومزيل تكرارات قوائم CSV و Excel ذكي | مطابقة ضبابية ووصفات تنظيف محليًا',
      description:
        'نظّف ملفات CSV وExcel محليًا 100%: إزالة التكرارات التامة والضبابية، توحيد النصوص والأرقام العربية، تحويل الهواتف إلى E.164، فحص جودة الأعمدة، وتطبيق وصفات تنظيف آلية.',
      keywords: [
        'ازالة تكرارات CSV',
        'تنظيف ملفات Excel',
        'مطابقة ضبابية للجداول',
        'فحص جودة اعمدة الاكسل',
        'deduplicate csv excel online',
      ],
      h1: 'منظف ومزيل تكرارات قوائم CSV و Excel مع المطابقة الضبابية والتحليل النوعي',
      intro:
        'مساحة عمل متطورة لتنظيف وتدقيق جداول البيانات وقوائم العملاء محليًا في المتصفح: كشف التكرارات المتطابقة والتقريبية، توحيد الأسماء والهواتف، وتحليل جودة كل عمود مع تصدير نظيف بدون أي خادم.',
      steps: [
        'ارفع ملف CSV أو TSV أو XLSX أو الصق البيانات مباشرة مع إمكانية تصحيح الترميز (Windows-1256).',
        'اختر وضع المطابقة (تطابق تام أو ضبابي Fuzzy)، وحدد أعمدة الفحص واستراتيجية الإبقاء ومعالجة النصوص العربية.',
        'استعرض تحليل جودة الأعمدة، وطبّق خطوات التنظيف (قص المسافات، فصل الأسماء، ملء الفراغات)، ثم صدّر CSV أو Excel مع ورقة المكررات المحذوفة.',
      ],
      faqs: [
        {
          question: 'كيف تعمل المطابقة الضبابية (Fuzzy Matching) في اكتشاف الأسماء والمدخلات المكررة؟',
          answer:
            'تعتمد الأداة على خوارزميات Jaro-Winkler و Levenshtein مع تقنية التقسيم بالبادئات (Prefix Blocking) لقياس درجة التشابه بين النصوص، مما يتيح اكتشاف التكرارات الناتجة عن أخطاء إملائية أو اختلافات طفيفة في الكتابة بنسبة ثقة قابلة للتعديل.',
        },
        {
          question: 'ما هي قواعد المعالجة اللغوية العربية المطبقة عند فحص التكرار؟',
          answer:
            'تشمل إزالة التشكيل والتطويل، وتوحيد الهمزات (أ، إ، آ إلى ا)، وتوحيد الياء والألف المقصورة (ى إلى ي)، وتوحيد التاء المربوطة والهاء (ة إلى ه)، وتحويل الأرقام العربية الهندية (٠-٩) إلى أرقام قياسية لضمان مطابقة متكاملة.',
        },
        {
          question: 'كيف يتم فحص وتحليل جودة الأعمدة (Column Profiling) واكتشاف الشذوذ؟',
          answer:
            'يحلل المحرك كل عمود تلقائيًا لتحديد نوعه (بريد، هاتف، تاريخ، رقم قومي مصري، هوية سعودية، آيبان، إلخ)، ويحسب نسبة الخلايا الفارغة والقيم الفريدة وأكثر القيم تكرارًا، مع تنبيه فوري بالقيم الشاذة التي تخالف النسق العام للعمود.',
        },
        {
          question: 'ما هي وصفات التنظيف (Cleaning Recipes) وكيف يمكن إعادة استخدامها؟',
          answer:
            'الوصفة هي سلسلة من خطوات التنظيف المتتالية (مثل قص المسافات، تغيير حالة الأحرف، فصل الأسماء، ملء الفراغات، واستبدال Regex) يمكن تطبيقها بنقرة واحدة وتصديرها كملف JSON لتطبيقها لاحقًا على ملفات أخرى تلقائيًا.',
        },
        {
          question: 'كيف تحل الأداة مشكلة تشوه الحروف العربية (Mojibake) وتوافق Excel؟',
          answer:
            'توفر الأداة كشفًا ذكيًا لترميز Windows-1256 العربي مع زر إصلاح فوري للملفات المشوهة، وتضيف تلقائيًا وسم UTF-8 BOM عند تصدير CSV لفتح الحروف العربية في Microsoft Excel بدقة وبدون أي تشوه.',
        },
        {
          question: 'هل يمكن تنزيل سجل السجلات المكررة التي تم حذفها في ورقة منفصلة؟',
          answer:
            'نعم، يتيح خيار التصدير إلى Excel (.xlsx) تضمين ورقة إضافية مخصصة تحتوي على جميع السجلات المكررة المحذوفة للرجوع إليها والتدقيق عليها في أي وقت.',
        },
      ],
    },
    en: {
      name: 'Smart CSV & Excel List Cleaner & Deduplicator',
      title: 'Smart CSV & Excel List Cleaner & Deduplicator | Fuzzy Matching & Recipe Studio',
      description:
        'Clean CSV and Excel files 100% locally: exact & fuzzy deduplication, Arabic normalization, E.164 phone formatting, column profiling, and automated cleaning recipes.',
      keywords: [
        'csv duplicate remover',
        'excel list cleaner online',
        'fuzzy deduplication spreadsheet',
        'column profiling validation csv',
        'remove blank rows xlsx',
      ],
      h1: 'Smart CSV & Excel List Cleaner, Fuzzy Deduplicator & Column Profiler',
      intro:
        'A comprehensive browser-local data preparation studio for spreadsheets and contact lists: detect exact and fuzzy duplicates, normalize names and phone numbers, inspect column distributions, and automate cleaning steps without any server upload.',
      steps: [
        'Upload a CSV, TSV, or XLSX file or paste raw rows, with automatic encoding detection and Windows-1256 mojibake repair.',
        'Choose matching mode (exact or fuzzy Jaro-Winkler/Levenshtein), comparison columns, retention strategy, and Arabic/phone normalization.',
        'Inspect column profiles and outliers, apply cleaning steps (whitespace trim, name splitting, blank filling), and export to CSV or multi-sheet Excel.',
      ],
      faqs: [
        {
          question: 'How does fuzzy matching locate approximate duplicate rows?',
          answer:
            'The engine uses Jaro-Winkler and Levenshtein algorithms with prefix blocking to compare candidate strings, identifying duplicate entries caused by typos or minor variations above your chosen similarity threshold.',
        },
        {
          question: 'What Arabic language normalizations are available for deduplication?',
          answer:
            'It strips tashkeel diacritics and tatweel, unifies alef/hamza forms, harmonizes ya and alif maqsura, equates ta-marbuta with ha, and converts Arabic-Indic numerals to standard ASCII digits.',
        },
        {
          question: 'What is column profiling and outlier detection?',
          answer:
            'Each column is scanned to infer types (email, phone, dates, Egyptian/Saudi national IDs, IBANs, etc.), computing null percentages, unique counts, top frequencies, and flagging anomalous cells that deviate from the expected pattern.',
        },
        {
          question: 'What are cleaning recipes and how do I save them?',
          answer:
            'A recipe is a reproducible sequence of transformation steps (such as trimming spaces, casing, splitting names, or regex replacements) that can be saved as JSON and reapplied to future spreadsheets.',
        },
        {
          question: 'How does it prevent Arabic mojibake in Microsoft Excel?',
          answer:
            'CSV exports automatically include a UTF-8 BOM, and native XLSX exports set right-to-left orientation, guaranteeing Arabic text opens cleanly without corruption in Excel.',
        },
        {
          question: 'Can I export removed duplicate rows into a separate worksheet?',
          answer:
            'Yes—the Excel (.xlsx) export includes a dedicated "Removed Duplicates" sheet so you can audit all pruned rows alongside the cleaned dataset.',
        },
      ],
    },
  },

  'video-to-audio': {
    slug: 'video-to-audio',
    category: 'files',
    toolId: 'video-to-audio',
    relatedSlugs: ['subtitle-sync-editor', 'file-metadata-inspector', 'archive-extractor-compressor'],
    ar: {
      name: 'ضغط الفيديو بحجم مستهدف دقيق واستخراج الصوت Pro',
      title: 'ضغط الفيديو إلى حجم محدد (8/10/16/25 MB) واستخراج MP3/M4A/OGG محلياً | حلول الملفات',
      description:
        'اضغط الفيديو داخل المتصفح لحجم دقيق مضمون (أقل من 8 MB أو 10/20 MB ديسكورد أو 16 MB واتساب أو 25 MB بريد) عبر WebCodecs أو استخرج الصوت بصيغ MP3 وWAV وM4A وOGG وOPUS مع موازنة EBU R128 ودعم حتى 20 ملفاً دفعة واحدة.',
      keywords: [
        'ضغط الفيديو إلى حجم محدد',
        'ضغط الفيديو للواتساب 16 ميجا',
        'ضغط الفيديو للديسكورد 10 ميجا',
        'استخراج الصوت من الفيديو mp3 m4a opus',
        'موازنة الصوت ebu r128 محلياً',
      ],
      h1: 'ضغط الفيديو بحجم مستهدف مضمون واستخراج الصوت الاحترافي محلياً',
      intro:
        'محرك ضغط دقيق يعمل 100% داخل جهازك عبر WebCodecs وWeb Workers لضمان عدم تجاوز الحد المطلوب لواتساب وديسكورد والبريد الإلكتروني مع تقرير حجم مفصل، إلى جانب استخراج الصوت بصيغ MP3 وWAV وM4A وOGG وOPUS وموازنة EBU R128 ومعالجة حتى 20 ملفاً دفعة واحدة في أرشيف ZIP.',
      steps: [
        'ارفع الفيديو لمعاينة الأبعاد والمدة والموجة الصوتية واكتشاف تسريع العتاد (GPU) وتقدير الميزانية.',
        'اختر الحجم المستهدف (8/10/16/20/25/50 MB أو مخصص) والترميز (H.264/VP9/AV1)، أو انتقل لاستخراج الصوت Pro.',
        'تابع نسبة الإنجاز والوقت المتبقي الفعلي ثم حمّل الفيديو أو الصوت أو تقرير الحجم أو أرشيف الدفعة ZIP مباشرة.',
      ],
      faqs: [
        {
          question: 'كيف تضمن الأداة أن الفيديو المضغوط لا يتجاوز الحجم المستهدف (مثل 10 MB أو 16 MB)؟',
          answer:
            'يحسب المحرك ميزانية معدل البت بدقة بناءً على مدة الفيديو وهامش الأمان وحجم الحاوية وصوت المسار، ثم يشفّر الملف عبر WebCodecs ويفحص الحجم الفعلي الناتج، وإذا تجاوز الحد يعيد الضبط في جولة تحقق ثانية ليصل تحت السقف المحدد.',
        },
        {
          question: 'هل تُرفع ملفاتي إلى أي خادم خارجي أثناء الضغط أو استخراج الصوت؟',
          answer:
            'لا نهائياً؛ تتم جميع مراحل فك الترميز والتشفير والدمج داخل متصفحك (عبر Web Worker محلي وWebCodecs أو MediaRecorder الاحتياطي) دون إرسال أي بيانات عبر الشبكة.',
        },
        {
          question: 'ما صيغ الفيديو والترميزات المدعومة وماذا يحدث إن لم يدعم متصفحي WebCodecs؟',
          answer:
            'يدعم المحرك ترميزات H.264 (MP4) وVP9 (WebM) وAV1 مع كشف تلقائي لدعم تسريع العتاد، وفي المتصفحات القديمة ينتقل تلقائياً وبسلاسة إلى مسار MediaRecorder الاحتياطي دون انقطاع.',
        },
        {
          question: 'ما الصيغ المتاحة في استخراج الصوت وما فائدة موازنة EBU R128؟',
          answer:
            'يمكنك الاستخراج بصيغ MP3 وWAV وM4A (AAC) وOGG وOPUS مع ضبط معدل العينة والبت والأحادية والقص، وتعمل موازنة EBU R128 (-16 LUFS) على توحيد شدة الصوت المسموعة وحماية الذروة من التشويه.',
        },
        {
          question: 'هل يمكنني استخراج الصوت من عدة فيديوهات دفعة واحدة وتنزيلها في ملف واحد؟',
          answer:
            'نعم، تتيح لوحة الاستخراج الجماعي إضافة حتى 20 ملف فيديو أو صوت دفعة واحدة، وتطبيق الصيغة وإعدادات الموازنة المختارة عليها ثم تنزيلها داخل ملف ZIP مع تقرير استخراج JSON.',
        },
        {
          question: 'هل تتوفر خيارات للتحكم في صوت الفيديو أثناء الضغط أو الحصول على تقرير؟',
          answer:
            'نعم، يمكنك الإبقاء على الصوت أو كتمه تماماً أو تحويله إلى صوت أحادي منخفض البت للمكالمات، كما يمكنك تحميل تقرير الحجم والإعدادات بصيغتي JSON وHTML بعد كل عملية.',
        },
      ],
    },
    en: {
      name: 'Exact Target-Size Video Compressor & Pro Audio Extractor',
      title: 'Compress Video to Exact MB Size (8/10/16/25 MB) & Extract MP3/M4A/OGG Locally | File Solutions',
      description:
        'Hit exact file-size limits (under 8 MB, 10/20 MB Discord, 16 MB WhatsApp, 25 MB Email, custom MB) in a WebCodecs Worker with hardware acceleration detection, or extract MP3, WAV, M4A, OGG & OPUS audio with EBU R128 loudness and 20-file ZIP batch export.',
      keywords: [
        'compress video to exact mb size',
        'compress video under 10mb discord',
        'compress video 16mb whatsapp',
        'webcodecs video compressor local',
        'extract m4a opus ogg mp3 ebu r128 batch zip',
      ],
      h1: 'Exact Target-Size Video Compressor & Pro Audio Extractor',
      intro:
        'Client-side WebCodecs Worker engine with iterative size verification to hit Discord, WhatsApp, email, or custom MB targets reliably—plus Pro audio extraction to MP3, WAV, M4A (AAC), OGG, and OPUS with EBU R128 loudness normalization and 20-file ZIP batch processing.',
      steps: [
        'Drop a video or audio file to inspect resolution, duration, waveform, LUFS loudness, and hardware codec support.',
        'Pick a target-size limit (8/10/16/20/25/50 MB or custom), codec (H.264/VP9/AV1), and resolution/audio cap—or switch to Pro Audio Extraction.',
        'Track live pass progress and ETA, then download your compressed MP4/WebM, extracted audio, JSON/HTML size report, or 20-file batch ZIP.',
      ],
      faqs: [
        {
          question: 'How does the engine hit exact target MB sizes like 10 MB for Discord or 16 MB for WhatsApp?',
          answer:
            'It calculates exact video and audio bitrate budgets from duration and container overhead, encodes in a WebCodecs Worker, checks real byte size, and automatically runs a tightened verification pass if an output ever overshoots.',
        },
        {
          question: 'Are my files uploaded to a server?',
          answer:
            'Never—all WebCodecs transcoding, Mediabunny muxing, EBU R128 audio analysis, and batch ZIP packaging run 100% locally inside your browser.',
        },
        {
          question: 'What codecs are supported and what happens if WebCodecs is unavailable?',
          answer:
            'You can choose H.264 (MP4), VP9 (WebM), or AV1 (MP4) with automatic hardware-acceleration probing, and the engine automatically falls back to browser MediaRecorder if WebCodecs is unavailable.',
        },
        {
          question: 'Which audio formats and normalization modes are supported?',
          answer:
            'Export MP3, lossless WAV, M4A (AAC), OGG, or OPUS with bitrate/sample-rate/channel/trim controls and optional EBU R128 (-16 LUFS) true-peak-limited normalization.',
        },
        {
          question: 'Can I batch extract audio from multiple videos at once?',
          answer:
            'Yes—queue up to 20 video or audio files and export them together with an extraction manifest inside a single ZIP archive.',
        },
        {
          question: 'Can I inspect encoding results after compression?',
          answer:
            'Every target-size compression provides a PASS/OVER target status badge alongside downloadable JSON and self-contained HTML size reports.',
        },
      ],
    },
  },

  'audio-trimmer-ringtone-maker': {
    slug: 'audio-trimmer-ringtone-maker',
    category: 'files',
    toolId: 'audio-trimmer-ringtone-maker',
    relatedSlugs: ['video-to-audio', 'subtitle-sync-editor', 'file-metadata-inspector'],
    ar: {
      name: 'قاصّ وصانع المقاطع الصوتية والنغمات',
      title: 'قص الصوت وصناعة النغمات MP3 و WAV بالموجة الصوتية مجاناً | حلول الملفات',
      description:
        'استعرض الموجة الصوتية التفاعلية لأي ملف صوتي وحدد بداية ونهاية المقطع بدقة مع التلاشي التدريجي (Fade In/Out) والتراجع والإعادة وتصدير MP3 أو WAV محلياً.',
      keywords: [
        'قص الصوت أونلاين',
        'صانع نغمات الجوال',
        'تقطيع ملفات MP3',
        'تلاشي الصوت Fade In Out',
        'audio trimmer waveform',
      ],
      h1: 'قاصّ وصانع المقاطع الصوتية والنغمات بالموجة التفاعلية محلياً 100%',
      intro:
        'حوّل أي ملف MP3 أو WAV أو OGG أو M4A إلى نغمة رنين أو مقطع صوتي نظيف داخل متصفحك دون رفع الملفات: موجة صوتية تفاعلية، مقابض سحب دقيقة، قوالب 15/30/40/60 ثانية، تلاشي Fade In/Out، وتصدير MP3 أو WAV.',
      steps: [
        'ارفع ملفك الصوتي أو جرّب النغمة النموذجية المدمجة لعرض الموجة الصوتية التفاعلية.',
        'اسحب مقبضي البداية والنهاية واضبط مدة التلاشي Fade In/Out ومستوى الصوت مع المعاينة المباشرة.',
        'اختر MP3 أو WAV وجودة الترميز ثم صدّر المقطع النظيف فوراً على جهازك.',
      ],
      faqs: [
        {
          question: 'هل تُرفع ملفاتي الصوتية لأي خادم خارجي؟',
          answer:
            'لا إطلاقاً — تتم قراءة الموجة الصوتية والقص وتطبيق Fade In/Out وترميز MP3/WAV محلياً 100% داخل متصفحك.',
        },
        {
          question: 'هل يمكنني تجربة المقطع قبل تنزيله؟',
          answer:
            'نعم، يوفر المشغّل المدمج تشغيل المقطع المحدد مع خيار التكرار (Loop) وسماع تأثير التلاشي مباشرة.',
        },
        {
          question: 'ما هي أفضل صيغة لتصدير نغمات الهاتف؟',
          answer:
            'صيغة MP3 بجودة 192 kbps تعطي حجماً صغيراً ونقاءً ممتازاً للنغمات والمشاركة السريعة.',
        },
      ],
    },
    en: {
      name: 'Audio Trimmer & Ringtone Maker',
      title: 'Free Audio Trimmer & Ringtone Maker (Waveform MP3/WAV) | File Solutions',
      description:
        'Visualize the interactive waveform of any audio file, drag precise start/end trim handles, apply smooth Fade In/Out, undo/redo edits, and export MP3 or WAV locally.',
      keywords: [
        'audio trimmer online free',
        'ringtone maker mp3 wav',
        'waveform audio cutter',
        'fade in fade out audio',
        'trim mp3 locally browser',
      ],
      h1: 'Interactive Waveform Audio Trimmer & Ringtone Maker (100% Local)',
      intro:
        'Cut songs, voice notes, and podcasts into clean ringtones or clips strictly inside your browser with zero uploads. Drag waveform handles, pick 15/30/40/60s presets, preview live Fade In/Out envelopes, and export MP3 or lossless WAV.',
      steps: [
        'Upload an audio file (MP3, WAV, OGG, M4A, FLAC) or launch the built-in demo chime clip.',
        'Drag the start and end trim handles or use duration presets, adjust Fade In/Out and volume, and audition live.',
        'Select MP3 (up to 320 kbps) or lossless WAV and download your trimmed clip immediately.',
      ],
      faqs: [
        {
          question: 'Are my audio tracks uploaded to a server?',
          answer:
            'Never. Decoding, waveform rendering, Fade In/Out DSP, and MP3/WAV encoding run 100% client-side in your browser.',
        },
        {
          question: 'Can I undo trim handle adjustments?',
          answer:
            'Yes—use the Undo and Redo controls directly under the waveform or press Ctrl+Z and Ctrl+Y / Ctrl+Shift+Z.',
        },
        {
          question: 'Should I export as MP3 or WAV?',
          answer:
            'Choose MP3 for compact ringtones and fast sharing, or WAV for uncompressed 16-bit PCM editing quality.',
        },
      ],
    },
  },
  'screen-audio-webcam-recorder': {
    slug: 'screen-audio-webcam-recorder',
    category: 'files',
    toolId: 'screen-audio-webcam-recorder',
    relatedSlugs: ['video-to-audio', 'audio-trimmer-ringtone-maker', 'file-metadata-inspector'],
    ar: {
      name: 'مسجّل الشاشة والصوت والكاميرا الذكي',
      title: 'مسجّل الشاشة والصوت والكاميرا أون لاين (محلي 100% بدون علامة مائية)',
      description:
        'سجّل الشاشة الكاملة أو نافذة تطبيق أو تبويب متصفح مع المايكروفون وصوت النظام وكاميرا الويب (PiP) محلياً 100% بدون رفع وصدّر WebM/MP4.',
      keywords: [
        'مسجل الشاشة اون لاين',
        'تصوير الشاشة مع الصوت والكاميرا',
        'مسجل شاشة بدون علامة مائية',
        'تسجيل الشاشة صوت النظام',
        'مسجل شاشة محلي في المتصفح',
      ],
      h1: 'مسجّل الشاشة والصوت والكاميرا الذكي (محلي 100% بدون رفع)',
      intro:
        'سجّل شروحاتك واجتماعاتك وعروضك التقديمية مباشرة داخل متصفحك بدون تثبيت برامج وبدون علامات مائية. يدعم اختيار الشاشة أو النافذة أو التبويب، دمج المايكروفون وصوت النظام، كاميرا ويب مدمجة (PiP) قابلة للتخصيص، عد تنازلي 3-2-1، إيقاف مؤقت واستئناف، ومعاينة وتصدير فوري بصيغة WebM أو MP4.',
      steps: [
        'اختر مصدر التسجيل (الشاشة الكاملة، نافذة تطبيق، أو تبويب متصفح) وفعّل المايكروفون أو صوت النظام أو كاميرا الويب.',
        'اضبط مكان وحجم وشكل نافذة الكاميرا (PiP) ودقة التصدير (720p/1080p/Source) ومعدل الإطارات، ثم اضغط «ابدأ التسجيل».',
        'تحكم بالتسجيل عبر أزرار الإيقاف المؤقت والاستئناف أو كتم المايك، ثم اضغط «إيقاف ومعاينة» لتحميل الفيديو مباشرة.',
      ],
      faqs: [
        {
          question: 'هل تُرفع التسجيلات إلى أي خادم خارجي؟',
          answer:
            'لا إطلاقاً؛ يعمل المسجل 100% محلياً داخل ذاكرة المتصفح ولا يغادر أي مقطع فيديو جهازك.',
        },
        {
          question: 'كيف أسجل صوت النظام الداخلي والمايكروفون معاً؟',
          answer:
            'فعّل الخيارين في اللوحة الجانبية ثم فعّل خيار «مشاركة الصوت» داخل نافذة اختيار الشاشة في Chrome أو Edge ليتم دمجهما تلقائياً.',
        },
        {
          question: 'هل يدعم التصدير بصيغة MP4 وWebM؟',
          answer:
            'نعم، يمكنك اختيار WebM أو MP4، وإذا لم يدعم متصفحك ترميز MP4 مباشرةً عبر MediaRecorder سيتم التصدير تلقائياً بصيغة WebM عالية الجودة.',
        },
      ],
    },
    en: {
      name: 'Smart Screen, Audio & Webcam Recorder',
      title: 'Free Screen, Audio & Webcam Recorder Online (100% Local, No Watermark)',
      description:
        'Record full screen, app window, or browser tab with mic, system audio, and webcam PiP 100% locally in your browser. Export WebM/MP4 with zero watermarks.',
      keywords: [
        'online screen recorder',
        'screen and webcam recorder',
        'screen recorder no watermark',
        'record browser tab with audio',
        'client-side screen capture webm mp4',
      ],
      h1: 'Smart Screen, Audio & Webcam Recorder (100% Local & Private)',
      intro:
        'Capture tutorials, product demos, and presentations right inside your browser with zero software installs and zero watermarks. Pick full screen, window, or tab capture, mix microphone and system audio, overlay a customizable webcam PiP bubble, enjoy 3-2-1 countdown and Pause/Resume controls, and download WebM or MP4 immediately.',
      steps: [
        'Select your capture source (Full Screen, App Window, or Browser Tab) and toggle Microphone, System Audio, or Webcam PiP.',
        'Adjust PiP corner position, size, frame shape, mirror flip, resolution (720p/1080p/Source), and FPS, then click Start Recording.',
        'Use Pause/Resume or Mute Mic during capture, then click Stop & Preview to play back and download your video immediately.',
      ],
      faqs: [
        {
          question: 'Are my screen recordings uploaded to any server?',
          answer:
            'Never. Capture, audio mixing, webcam compositing, and encoding happen 100% inside your browser memory.',
        },
        {
          question: 'How do I capture both system audio and my microphone?',
          answer:
            'Toggle both options on and check "Share audio" in the browser picker dialog; the local Web Audio mixer blends them automatically.',
        },
        {
          question: 'Does it export both WebM and MP4?',
          answer:
            'Yes—choose WebM or MP4. If your browser does not natively encode MP4 via MediaRecorder, it automatically falls back to high-quality WebM.',
        },
      ],
    },
  },
  'video-trimmer-aspect-resizer': {
    slug: 'video-trimmer-aspect-resizer',
    category: 'files',
    toolId: 'video-trimmer-aspect-resizer',
    relatedSlugs: ['screen-audio-webcam-recorder', 'video-to-audio', 'audio-trimmer-ringtone-maker'],
    ar: {
      name: 'مُقطّع ومُغيّر أبعاد الفيديو الاحترافي',
      title: 'مُقطّع ومُغيّر أبعاد الفيديو أون لاين (16:9، 9:16، 1:1 محلي 100% بدون علامة مائية)',
      description:
        'أداة متقدمة لقص الفيديوهات وتغيير أبعادها لمنصات تيك توك، ريلز، وشورتس مع خلفية ضبابية ذكية، تتبع الموضوع بالذكاء الاصطناعي، تقطيع فوري، وإضافة نصوص وتأثيرات محلياً 100%.',
      keywords: [
        'تقطيع الفيديو اون لاين',
        'تغيير ابعاد الفيديو ريلز تيك توك',
        'قص الفيديو بدون علامة مائية',
        'تحويل فيديو 16:9 الى 9:16',
        'مقطع فيديو محلي في المتصفح',
      ],
      h1: 'مُقطّع ومُغيّر أبعاد الفيديو الاحترافي (بدون علامة مائية، معالجة محلية 100%)',
      intro:
        'قص مقاطع الفيديو وغيّر نسب أبعادها فوراً لمنصات YouTube وInstagram وTikTok وShorts مباشرة داخل متصفحك بدون رفع وبدون علامات مائية. يضم خطاً زمنياً تفاعلياً، وتقطيعاً فوريار، وخلفية ضبابية ذكية، وإضافة نصوص وتأثيرات، وتصدير WebM/MP4 وGIF.',
      steps: [
        'ارفع الفيديو بالسحب والإفلات أو اضغط «فيديو تجريبي» لإنشاء مقطع فوري محلياً بدون أي رفع لخادم.',
        'حدد نقطتي البداية والنهاية على الخط الزمني التفاعلي واختر نسبة الأبعاد (16:9، 9:16، 1:1، 4:5، مخصص) ونمط الخلفية والصوت.',
        'اضغط «تصدير الفيديو» لمشاهدة التقدم المباشر، ثم عاين المقطع النهائي وحمّله بصيغة WebM أو MP4 أو GIF.',
      ],
      faqs: [
        {
          question: 'هل تُرفع الفيديوهات إلى أي خادم خارجي؟',
          answer:
            'لا إطلاقاً؛ تتم معالجة وتقطيع وتغيير أبعاد وتصدير الفيديو 100% محلياً داخل ذاكرة المتصفح دون إرسال أي بايت للشبكة.',
        },
        {
          question: 'كيف أحوّل فيديو أفقي 16:9 إلى 9:16 دون قص المشهد؟',
          answer:
            'اختر قالب 9:16 ونمط «خلفية ضبابية ذكية» ليظهر الفيديو كاملاً في المنتصف فوق خلفية متناسقة مموهة مأخوذة من نفس المشهد.',
        },
        {
          question: 'هل يدعم التصدير بصيغة MP4 وWebM وGIF بدون علامة مائية؟',
          answer:
            'نعم، يدعم التصدير بصيغ WebM وMP4 وGIF المتحرك بدون أي علامة مائية، مع تحويل تلقائي إلى WebM إن لم يدعم المتصفح ترميز MP4 مباشرة.',
        },
        {
          question: 'هل تتضمن الأداة ميزات متقدمة مثل السرعة وإضافة النصوص؟',
          answer:
            'نعم، تتيح الأداة التحكم بالسرعة، تلاشي الصوت، تدوير الفيديو وقلبه، وإضافة نصوص وعلامات مائية آمنة بالكامل.',
        },
        {
          question: 'كيف يعمل وضع التقطيع الفوري والتتبع الذكي؟',
          answer:
            'يعتمد التقطيع الفوري على استخراج الحزم بدون إعادة ضغط حيثما أمكن، بينما يقوم التتبع الذكي باكتشاف المواضيع الحيوية لتوسيط الإطار تلقائياً.',
        },
      ],
    },
    en: {
      name: 'Smart Video Trimmer & Aspect Ratio Resizer',
      title: 'Free Video Trimmer & Aspect Ratio Resizer Online (100% Local, No Watermark)',
      description:
        'Trim videos on an interactive timeline and resize for YouTube, Reels, TikTok & Instagram with smart blur backdrop, solid color pad, or crop—export WebM/MP4 locally.',
      keywords: [
        'online video trimmer',
        'video aspect ratio resizer',
        'convert 16:9 to 9:16 online',
        'client-side video editor no watermark',
        'trim resize video webm mp4',
      ],
      h1: 'Smart Video Trimmer & Aspect Ratio Resizer (100% Local & Private)',
      intro:
        'Trim clips and reframe aspect ratios for YouTube, Reels, TikTok, Shorts, and Instagram right in your browser with zero uploads and zero watermarks. Includes an interactive timeline with selection playback, smart blurred backdrop, solid color padding, cover crop, audio mute toggle, and direct WebM/MP4 export.',
      steps: [
        'Drag and drop your video file or click Load Demo Clip to generate a local sample clip immediately.',
        'Set Start and End handles on the interactive timeline, pick an aspect preset (16:9, 9:16, 1:1, 4:5, custom), backdrop style, and audio setting.',
        'Click Export Video to track live progress, preview the finished clip inline, and download WebM or MP4.',
      ],
      faqs: [
        {
          question: 'Are my videos uploaded to any external server?',
          answer:
            'Never. Decoding, trimming, aspect-ratio reframing, and encoding all run 100% locally inside your browser.',
        },
        {
          question: 'How do I convert 16:9 footage into 9:16 without cutting off subjects?',
          answer:
            'Choose the 9:16 preset and enable Smart Blurred Backdrop so the full frame stays centered over a matching blurred canvas.',
        },
        {
          question: 'Can I export both WebM and MP4 with no watermark?',
          answer:
            'Yes—choose WebM or MP4 with zero watermarks. If your browser cannot natively encode MP4 via MediaRecorder, it automatically falls back to high-quality WebM.',
        },
      ],
    },
  },
  'pitch-deck-generator': {
    slug: 'pitch-deck-generator',
    category: 'files',
    toolId: 'pitch-deck-generator',
    relatedSlugs: ['powerpoint-html-pdf-converter', 'pdf-editor', 'merge-pdf'],
    ar: {
      name: 'صانع العروض التقديمية وعروض المستثمرين (Pitch Deck)',
      title: 'صانع عروض تقديمية وPitch Deck مجاني – من النص إلى PPTX بدون رفع',
      description:
        'أداة مجانية لإنشاء عروض تقديمية وعروض مستثمرين احترافية من النصوص وMarkdown وPDF مع تصدير PPTX وPDF وHTML محلياً 100% بدون علامة مائية.',
      keywords: [
        'صانع عروض تقديمية مجاني',
        'pitch deck generator online',
        'تحويل النص إلى powerpoint pptx',
        'صانع pitch deck عربي',
        'عروض تقديمية بدون علامة مائية',
      ],
      h1: 'صانع العروض التقديمية وعروض المستثمرين (Pitch Deck)',
      intro:
        'حوّل أفكارك وملفات النصوص وMarkdown وPDF إلى عروض تقديمية احترافية وعروض مستثمرين (Pitch Decks) بصيغة PowerPoint (PPTX) وPDF وHTML مباشرة داخل متصفحك مجاناً وبدون أي رفع للسيرفر أو علامات مائية.',
      steps: [
        'اختر قالباً جاهزاً (عرض استثماري، مبيعات، مقترح وكالة) أو الصق هيكل النص أو Markdown أو ارفع مستند PDF.',
        'استخدم المححر البصري للشرائح لتعديل النصوص والمحتوى والتنسيقات مع دعم كامل للغة العربية واتجاه RTL.',
        'صدّر العرض مباشرة بصيغة PowerPoint (PPTX) قابلة للتحرير، أو مستند PDF، أو صفحة HTML مستقلة.',
      ],
      faqs: [
        {
          question: 'هل الأداة مجانية حقاً وخالية من العلامات المائية؟',
          answer:
            'نعم تماماً، الأداة مجانية 100% ولا تضيف أي علامات مائية على العروض المصدّرة بصيغة PPTX أو PDF.',
        },
        {
          question: 'كيف أحول خطة عمل أو نص Markdown إلى شرائح PowerPoint؟',
          answer:
            'اكتب أو الصق العناوين والنقاط في تبويب الهيكل، وسيقوم المحرك تلقائياً بتوزيعها على الشرائح وتصميمها.',
        },
        {
          question: 'هل يدعم التصدير صيغة PPTX قابلة للتحرير مع دعم اللغة العربية RTL؟',
          answer:
            'نعم، يتم تصدير ملفات PPTX بنصوص حقيقية قابلة للتعديل مع دعم كامل لتخطيطات RTL العربية.',
        },
        {
          question: 'هل يمكنني استيراد ملفات PDF أو نصوص خارجية؟',
          answer:
            'نعم، يمكنك استيراد ملفات النصوص وMarkdown وملفات PDF لاستخراج محتواها وتحويله إلى شرائح.',
        },
        {
          question: 'هل يعمل البرنامج بدون إنترنت محلياً بالكامل؟',
          answer:
            'نعم، تتم معالجة وتوليد وتصدير جميع العروض محلياً داخل ذاكرة المتصفح بخصوصية تامة.',
        },
        {
          question: 'ما هي الهياكل الجاهزة المتوفرة في المنصة؟',
          answer:
            'تتضمن الأداة قوالب جاهزة لعروض المستثمرين (Startup Pitch)، عروض المبيعات، مقترحات الوكالات، والمزيد.',
        },
      ],
    },
    en: {
      name: 'Pitch Deck & Presentation Generator',
      title: 'Free Pitch Deck & Presentation Maker – Text to PPTX, No Upload',
      description:
        'Create professional pitch decks and presentations from text, outlines, Markdown, or PDFs with editable PPTX, PDF, and HTML export — 100% local and free.',
      keywords: [
        'free pitch deck generator',
        'presentation maker online',
        'convert markdown to pptx',
        'pitch deck creator no watermark',
        'client-side slides generator',
      ],
      h1: 'Free Pitch Deck & Presentation Generator',
      intro:
        'Transform outlines, Markdown, notes, or PDFs into polished pitch decks and professional presentations with fully editable PowerPoint (PPTX), PDF, and standalone HTML export right in your browser with zero server uploads and zero watermarks.',
      steps: [
        'Pick a template (Startup pitch, Sales deck, Agency proposal) or paste your outline, Markdown, or PDF.',
        'Customize your slides in the visual editor with robust RTL support, layout templates, and speaker notes.',
        'Export directly to editable PowerPoint (PPTX), PDF document, or offline HTML5 presentation deck.',
      ],
      faqs: [
        {
          question: 'Is this pitch deck generator really free with no watermarks?',
          answer:
            'Yes, 100% free with zero watermarks on any exported PPTX, PDF, or HTML presentation.',
        },
        {
          question: 'How do I turn Markdown or an outline into a PowerPoint presentation?',
          answer:
            'Paste your outline in the Outline tab using standard headings and bullets; our engine builds formatted slides automatically.',
        },
        {
          question: 'Does it export editable PPTX with Arabic RTL support?',
          answer:
            'Yes, exported PPTX files use native text boxes and support RTL paragraph alignment.',
        },
        {
          question: 'Can I import a PDF or text file to build slides?',
          answer:
            'Yes, you can import outlines, Markdown files, or text to instantly generate structured slide decks.',
        },
        {
          question: 'Does it work offline?',
          answer:
            'Yes, all presentation building, rendering, and export processing run entirely inside your browser.',
        },
        {
          question: 'What pitch deck templates are available?',
          answer:
            'Templates include Startup Pitch, Sales Deck, Agency Proposal, QBR, Investor Update, and Product Launch.',
        },
      ],
    },
  },
  'diagram-studio': {
    slug: 'diagram-studio',
    category: 'files',
    toolId: 'diagram-studio',
    relatedSlugs: ['pitch-deck-generator', 'pdf-editor', 'merge-pdf'],
    ar: {
      name: 'استوديو المخططات الانسيابية والهياكل التنظيمية',
      title: 'صانع مخططات انسيابية وهيكل تنظيمي وخرائط ذهنية مجاني – من Mermaid بدون رفع',
      description:
        'أنشئ المخططات الانسيابية والهياكل التنظيمية مجاناً داخل متصفحك بخصوصية تامة ودعم RTL، من النص أو Mermaid مع تصدير SVG وPNG وPDF بدون علامة مائية أو تسجيل.',
      keywords: [
        'صانع مخططات انسيابية مجاني',
        'رسم هيكل تنظيمي اونلاين',
        'تحويل mermaid الى مخطط',
        'خرائط ذهنية عربي RTL',
        'استوديو المخططات والرسوم التوضيحية',
      ],
      h1: 'استوديو المخططات الانسيابية والهياكل التنظيمية والخرائط الذهنية',
      intro:
        'منصة متكاملة تعمل محلياً 100% داخل متصفحك لتحويل النصوص، أكواد Mermaid، مخططات draw.io، وجداول CSV إلى مخططات انسيابية، هياكل تنظيمية، خرائط ذهنية، وجداول Gantt مع دعم عربي وأردو RTL أصيل.',
      steps: [
        'اكتب أو الصق كود Mermaid أو جدول CSV أو نصاً متدرجاً، أو اختر من 32+ قالباً جاهزاً بالعربية والإنجليزية.',
        'حرّر المخطط بالسحب والإفلات، فعّل اتجاه RTL والممرات والترتيب التلقائي، وخصّص الألوان والأشكال.',
        'صدّر المخطط فوراً بصيغة SVG قابلة للتحرير أو PNG عالية الدقة أو PDF للطباعة أو صفحة HTML تفاعلية.',
      ],
      faqs: [
        {
          question: 'هل الأداة مجانية تماماً وتحافظ على خصوصية مخططاتي دون رفع؟',
          answer:
            'نعم، الاستوديو مجاني 100% ويعمل بالكامل داخل متصفحك (Client-Side) باستخدام Web Workers وIndexedDB، ولا تغادر مخططاتك أو بياناتك جهازك إطلاقاً.',
        },
        {
          question: 'كيف أحوّل النص أو كود Mermaid إلى مخطط انسيابي؟',
          answer:
            'الصق كود Mermaid أو أي قائمة نصية متدرجة في محرر الكود على الجانب، وسيرسم المحرك المخطط فوراً مع مزامنة ثنائية الاتجاه عند السحب أو التعديل على اللوحة.',
        },
        {
          question: 'هل تدعم الأداة اللغة العربية والأردو واتجاه RTL بشكل صحيح؟',
          answer:
            'نعم، تستخدم الأداة خطوطاً مدمجة محلياً (Cairo وIBM Plex وNoto Nastaliq Urdu) مع unicode-bidi: plaintext وتبديل كامل لاتجاه المخطط (RL) والممرات والجدول الزمني.',
        },
        {
          question: 'كيف أنشئ هيكلاً تنظيمياً من جدول Excel أو ملف CSV؟',
          answer:
            'ألصق أو استورد ملف CSV بأعمدة (الاسم، المسمى، المدير، القسم) ليُبنى الهيكل التنظيمي تلقائياً مع حساب عدد المرؤوسين وكشف التكرار والحلقات.',
        },
        {
          question: 'ما هي صيغ التصدير المتاحة؟ وهل تُضاف علامات مائية؟',
          answer:
            'يمكنك التصدير دون أي علامة مائية بصيغ SVG قابل لإعادة التعديل، PNG فائق الدقة، PDF جاهز للطباعة (ملاءمة أو تقسيم صفحات)، HTML5 تفاعلي، Mermaid، و.drawio.',
        },
        {
          question: 'هل يمكنني استيراد ملفات draw.io والعمل بدون إنترنت؟',
          answer:
            'نعم، يدعم الاستوديو استيراد ملفات .drawio و.xml (بما فيها المضغوطة) ويعمل تطبيق PWA بالكامل دون اتصال بالإنترنت.',
        },
      ],
    },
    en: {
      name: 'Flowchart, Org Chart & Mind Map Studio',
      title: 'Free Flowchart, Org Chart & Mind Map Maker – Mermaid to Diagram, No Upload',
      description:
        'Create flowcharts, org charts, mind maps, swimlanes, and Gantt charts free in your browser. Mermaid or drag-and-drop, Arabic RTL support, SVG/PNG/PDF export.',
      keywords: [
        'free flowchart maker',
        'mermaid to diagram',
        'org chart from csv',
        'arabic rtl diagram studio',
        'offline mind map tool',
      ],
      h1: 'Free Flowchart, Org Chart & Mind Map Studio',
      intro:
        'A 100% browser-local diagramming studio converting Mermaid syntax, Markdown outlines, CSV org tables, and .drawio files into interactive flowcharts, org charts, mind maps, Gantt timelines, and ERDs with native Arabic/Urdu RTL typography and zero uploads.',
      steps: [
        'Write or paste Mermaid code, a CSV org sheet, or an outline—or pick from 32+ templates.',
        'Edit visually with drag-and-drop shapes, swimlanes, smart orthogonal connectors, and RTL layout mirroring.',
        'Export crisp native SVG, high-DPI PNG, print-ready tiled PDF, draw.io XML, or an offline interactive HTML5 viewer.',
      ],
      faqs: [
        {
          question: 'Is this diagram studio really free and private with zero uploads?',
          answer:
            'Yes—everything runs 100% inside your browser using local Web Workers and IndexedDB. Your diagrams, org charts, and CSV data never leave your device, with zero watermarks or sign-up.',
        },
        {
          question: 'How do I turn text or Mermaid code into a flowchart?',
          answer:
            'Switch to Split or Code view, write or paste Mermaid syntax (flowchart, mindmap, gantt, timeline, erDiagram) or an indented Markdown outline, and both the code and visual canvas stay synchronized automatically.',
        },
        {
          question: 'Does it support Arabic and right-to-left (RTL) diagrams correctly?',
          answer:
            'Yes. Labels use bundled Arabic and Urdu fonts with per-paragraph unicode-bidi: plaintext shaping, word-boundary wrapping, and an RTL diagram switch that mirrors flow direction, org trees, mind maps, and Gantt axes.',
        },
        {
          question: 'How do I build an org chart from a spreadsheet or CSV?',
          answer:
            'Paste or import a CSV with name, title, manager, and optional department/photo/email columns. The studio builds a tidy hierarchical tree with headcount roll-up badges and duplicate or cycle detection.',
        },
        {
          question: 'Which export formats are supported (SVG, PNG, PDF, Mermaid, HTML)?',
          answer:
            'You can export pure editable SVG (no foreignObject), 1x–4x high-DPI PNG, print-ready fitted or multi-page tiled PDF, Mermaid code, .drawio XML, CSV/Markdown, and an offline interactive HTML5 viewer.',
        },
        {
          question: 'Can I import draw.io files and work offline?',
          answer:
            'Yes. Upload uncompressed or compressed .drawio / .xml files directly on the canvas, and use the studio anytime offline with automatic local IndexedDB project saving.',
        },
      ],
    },
  },
  'ai-caption-studio': {
    slug: 'ai-caption-studio',
    category: 'files',
    toolId: 'ai-caption-studio',
    relatedSlugs: ['subtitle-srt-vtt-converter', 'video-to-audio', 'audio-visualizer-audiogram'],
    ar: {
      name: 'استوديو الترجمة التلقائية وتفريغ الفيديو بالذكاء الاصطناعي',
      title: 'استوديو الترجمة التلقائية وتفريغ الفيديو بالذكاء الاصطناعي (مجاناً وبخصوصية تامة) — Functivo',
      description:
        'حوّل الفيديو والصوت إلى نصوص وترجمة احترافية متحركة لـ TikTok و Reels والبودكاست داخل متصفحك 100% بدون رفع الملفات لأي خادم. مجاني تماماً ويدعم العربية.',
      keywords: [
        'استوديو الترجمة التلقائية للفيديو',
        'تفريغ الفيديو والصوت إلى نص مجاناً',
        'ترجمة ريلز وتيك توك تلقائياً بالعربي',
        'تعديل الفيديو عبر تعديل النص',
        'تحويل الصوت لنص بدون نت',
      ],
      h1: 'استوديو الترجمة التلقائية وتفريغ الفيديو بالذكاء الاصطناعي',
      intro:
        'منصة ذكية تعمل 100% محلياً داخل متصفحك لتفريغ الصوت والفيديو بـ 99+ لغة، وقص الفيديو مباشرة عبر تحرير النص، وتصميم ترجمة متحركة بـ 36 قالباً والخطوط العربية والأردية، وتصدير MP4 وWebM وSRT وASS وDOCX بدون رفع أي ملفات.',
      steps: [
        'اسحب ملف الفيديو أو الصوت، سجّل بالميكروفون، أو جرّب المقطع التجريبي الفوري ثم شغّل نموذج Whisper محلياً.',
        'عدّل النص أو احذف كلمات التردد والصمت ليُقص الفيديو تلقائياً، واختر من 36 نمط ترجمة متحركة.',
        'صدّر فيديو MP4/WebM بالترجمة المدمجة أو ملفات SRT وVTT وASS وDOCX وEDL مباشرة من جهازك.',
      ],
      faqs: [
        {
          question: 'هل يتم رفع ملفات الفيديو أو الصوت إلى أي خادم؟',
          answer:
            'إطلاقاً. جميع عمليات فصل الصوت، كشف الكلام، تشغيل نموذج Whisper AI، تحرير النص، وتصدير الفيديو عبر WebCodecs تتم 100% محلياً داخل متصفحك دون مغادرة ملفاتك لجهازك.',
        },
        {
          question: 'لماذا يقوم التشغيل الأول بتنزيل نموذج الذكاء الاصطناعي (~75 إلى 480 ميجابايت)؟',
          answer:
            'لأن التفريغ يعمل مباشرة على جهازك بدون خوادم سحابية، يتم حفظ ملفات النموذج المضغوطة داخل ذاكرة المتصفح مرة واحدة فقط بعد موافقتك، وبعدها يعمل الاستوديو فوراً وحتى بدون إنترنت.',
        },
        {
          question: 'هل يدعم العربية (الفصحى واللهجات) والكلام المختلط عربي وإنجليزي؟',
          answer:
            'نعم. يوفّر نموذجا Small و Medium دقة عالية للفصحى واللهجات العربية والمحتوى المختلط مع الإنجليزية، مع معجم مصطلحات مخصص وخطوط عربية أصلية (Cairo و Tajawal و Noto Naskh و Noto Nastaliq Urdu) دون تقطع الحروف.',
        },
        {
          question: 'ما هي صيغ الفيديو والصوت والترجمة المدعومة؟',
          answer:
            'يدعم استيراد MP4 و WebM و MOV و MP3 و WAV و M4A و OGG وتسجيل الميكروفون، وتصدير فيديو MP4 و WebM بترجمة مدمجة إضافةً إلى ملفات SRT و VTT و ASS كاريوكي و LRC و TXT و Markdown و DOCX و CSV و JSON و EDL.',
        },
        {
          question: 'هل يمكنني تعديل النص لقص أجزاء من الفيديو مباشرة؟',
          answer:
            'نعم. عند حذف أي كلمة أو إزالة كلمات التردد أو حذف الصمت تلقائياً، ينشئ الاستوديو قائمة قص غير تدميرية تطبق تلقائياً على المعاينة وتصدير الفيديو النهائي مع تلاشي صوتي ناعم.',
        },
        {
          question: 'ما سرعة المعالجة؟',
          answer:
            'عند توفر WebGPU في المتصفح تصل السرعة إلى 4×–12× أسرع من الزمن الحقيقي، وفي وضع المعالج WASM يعمل نموذجا Tiny و Base بسرعة كبيرة بينما يمنحك Small و Medium أقصى دقة.',
        },
      ],
    },
    en: {
      name: 'AI Video Captions & Transcription Studio',
      title: 'Free AI Video Captions & Audio Transcription Studio (Private, In-Browser) — Functivo',
      description:
        'Auto-transcribe video and audio in 99+ languages and add animated TikTok, Reels & Shorts captions 100% locally in your browser. Zero upload, private.',
      keywords: [
        'ai video captions generator',
        'offline whisper transcription browser',
        'arabic video subtitles generator',
        'tiktok reels animated captions free',
        'edit video by editing text free',
      ],
      h1: 'AI Video Captions & Transcription Studio',
      intro:
        'A 100% browser-local AI transcription and animated captions studio with zero uploads: run Whisper ONNX via WebGPU/WASM, cut video by deleting transcript words and pauses, style 36 kinetic presets with RTL fonts, and export MP4, WebM, SRT, VTT, ASS, DOCX, and EDL.',
      steps: [
        'Drop a video/audio file, record via microphone, or load the 1-click sample clip and run local Whisper transcription.',
        'Edit words, remove fillers/silences to cut video non-destructively, and customize 36 animated caption presets.',
        'Export hardware-accelerated MP4/WebM burned-in video, viral clip cuts, or SRT/VTT/ASS/DOCX/EDL files 100% locally.',
      ],
      faqs: [
        {
          question: 'Are my videos and audio uploaded to a server?',
          answer:
            'Never. Audio extraction, voice activity detection, Whisper AI speech recognition, transcript editing, and WebCodecs MP4/WebM rendering all run 100% locally inside your browser. Your media never leaves your device.',
        },
        {
          question: 'Why does the first transcription download a Whisper AI model (~75–480 MB)?',
          answer:
            'Because transcription executes locally on your CPU or GPU without cloud APIs, the quantized ONNX Whisper weights must be cached in your browser once. Subsequent sessions load instantly from the local Cache API, even offline.',
        },
        {
          question: 'Does it support Arabic (MSA and dialects) and mixed Arabic+English speech?',
          answer:
            'Yes. Selecting Small or Medium with Arabic (or Auto-Detect) handles Modern Standard Arabic, regional dialects, and mixed Arabic+English code-switching. Custom glossary terms and RTL caption fonts (Cairo, Tajawal, Noto Naskh, Noto Nastaliq Urdu) ensure clean connected rendering.',
        },
        {
          question: 'Which video, audio, and subtitle formats are supported?',
          answer:
            'Inputs include MP4, WebM, MOV, MP3, WAV, M4A, OGG, and direct microphone recording. Exports cover MP4 (H.264+AAC), WebM (VP9+Opus), SRT, VTT, ASS (Karaoke), LRC, TXT, Markdown, DOCX, CSV, JSON, and CMX 3600 EDL cut lists.',
        },
        {
          question: 'Can I edit the transcript to cut parts of the video?',
          answer:
            'Yes. Deleting words, removing filler words, or auto-trimming silent pauses updates a non-destructive cut list. Both the timeline playback and final MP4/WebM video export automatically splice out deleted sections with smooth audio crossfades.',
        },
        {
          question: 'How fast does it run?',
          answer:
            'On devices with WebGPU enabled, Whisper typically runs at 4x–12x faster than real time. On WebAssembly CPU fallback, Tiny and Base models transcribe quickly while Small and Medium trade extra time for higher multilingual accuracy.',
        },
      ],
    },
  },
};
