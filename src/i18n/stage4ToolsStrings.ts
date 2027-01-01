import type { Language } from '../types/tools.ts';

export interface Stage4FaqItem {
  question: string;
  answer: string;
}

export interface ExcelChartUiStrings {
  heading: string;
  subheading: string;
  uploadBtn: string;
  loadSample: string;
  chartType: string;
  types: {
    bar: string;
    'horizontal-bar': string;
    line: string;
    area: string;
    donut: string;
  };
  labelColumn: string;
  valueColumns: string;
  aggregation: string;
  aggs: { sum: string; avg: string; count: string; first: string };
  titleLabel: string;
  subtitleLabel: string;
  themeLabel: string;
  darkBg: string;
  showGrid: string;
  showValues: string;
  showLegend: string;
  downloadPng: string;
  downloadSvg: string;
  localNote: string;
  totalLabel: string;
}

export interface TableBuilderUiStrings {
  heading: string;
  subheading: string;
  importExcel: string;
  pasteBtn: string;
  pastePlaceholder: string;
  applyPaste: string;
  addRow: string;
  addCol: string;
  removeRow: string;
  removeCol: string;
  resetSample: string;
  alignLabel: string;
  outputFormat: string;
  copyBtn: string;
  copied: string;
  downloadBtn: string;
  localNote: string;
}

export interface FontInspectorUiStrings {
  heading: string;
  subheading: string;
  uploadBtn: string;
  dropHint: string;
  previewTextLabel: string;
  presets: { arabic: string; english: string; mixed: string; numbers: string; pangram: string };
  fontSize: string;
  lineHeight: string;
  letterSpacing: string;
  fontWeight: string;
  italicToggle: string;
  rtlToggle: string;
  metadataTitle: string;
  glyphSampleTitle: string;
  cssTitle: string;
  baseUrlLabel: string;
  inlineBase64: string;
  copyCss: string;
  copied: string;
  downloadCss: string;
  localNote: string;
  loadedStatus: string;
  errorPrefix: string;
}

export interface PdfTableSplitterUiStrings {
  heading: string;
  subheading: string;
  uploadBtn: string;
  loadSample: string;
  emptyHint: string;
  gapSensitivity: string;
  firstRowHeader: string;
  splitByPage: string;
  includeTotals: string;
  reparseBtn: string;
  pageTab: string;
  rowsLabel: string;
  colsLabel: string;
  numericColsLabel: string;
  addRow: string;
  exportXlsx: string;
  exportCsv: string;
  parsing: string;
  totalsRowLabel: string;
  localNote: string;
  noTablesWarn: string;
  ocrRecovering: string;
  ocrRecoveredBanner: string;
  ocrBtn: string;
  switchToPdfLayer: string;
  switchToOcrLayer: string;
  tableDirLabel: string;
  dirAuto: string;
  dirRtl: string;
  dirLtr: string;
}

const _EXCEL_CHART_UI_BASE: Record<Exclude<Language, 'ur'>, ExcelChartUiStrings> = {
  ar: {
    heading: 'محول جداول Excel إلى رسوم بيانية تفاعلية',
    subheading: 'ارفع ملف Excel أو CSV، اختر الأعمدة، وصدّر رسوماً بيانية عالية الدقة (PNG / SVG) للعرض والتقارير — محلياً 100%.',
    uploadBtn: 'رفع Excel / CSV',
    loadSample: 'بيانات تجريبية',
    chartType: 'نوع الرسم البياني',
    types: { bar: 'أعمدة', 'horizontal-bar': 'أفقي', line: 'خطوط', area: 'مساحة', donut: 'دائري' },
    labelColumn: 'عمود التسميات (المحور X)',
    valueColumns: 'الأعمدة الرقمية (السلاسل)',
    aggregation: 'طريقة التجميع',
    aggs: { sum: 'مجموع', avg: 'متوسط', count: 'عدد', first: 'أول قيمة' },
    titleLabel: 'عنوان الرسم البياني',
    subtitleLabel: 'عنوان فرعي',
    themeLabel: 'لوحة الألوان',
    darkBg: 'خلفية داكنة',
    showGrid: 'خطوط الشبكة',
    showValues: 'إظهار القيم',
    showLegend: 'مفتاح الألوان',
    downloadPng: 'تنزيل PNG عالي الدقة',
    downloadSvg: 'تنزيل SVG متجهي',
    localNote: 'تُقرأ ملفات Excel وتُنشأ الرسوم محلياً 100% دون رفع بياناتك.',
    totalLabel: 'الإجمالي',
  },
  en: {
    heading: 'Excel to Interactive Charts & Dashboard',
    subheading: 'Upload Excel or CSV, choose columns, customize themes & aggregations, and export crisp PNG/SVG charts — 100% local.',
    uploadBtn: 'Upload Excel / CSV',
    loadSample: 'Sample Data',
    chartType: 'Chart Type',
    types: { bar: 'Bar', 'horizontal-bar': 'Horizontal', line: 'Line', area: 'Area', donut: 'Donut' },
    labelColumn: 'Label Column (X-Axis)',
    valueColumns: 'Numeric Columns (Series)',
    aggregation: 'Aggregation',
    aggs: { sum: 'Sum', avg: 'Avg', count: 'Count', first: 'First' },
    titleLabel: 'Chart Title',
    subtitleLabel: 'Subtitle',
    themeLabel: 'Color Theme',
    darkBg: 'Dark Canvas',
    showGrid: 'Gridlines',
    showValues: 'Show Values',
    showLegend: 'Show Legend',
    downloadPng: 'Download HD PNG',
    downloadSvg: 'Download Vector SVG',
    localNote: 'Spreadsheets are parsed and charts rendered 100% locally in your browser.',
    totalLabel: 'Total',
  },
  es: {
    heading: 'Excel a Gráficos Interactivos y Panel',
    subheading: 'Sube Excel o CSV, elige columnas y exporta gráficos PNG/SVG de alta resolución 100% local.',
    uploadBtn: 'Subir Excel / CSV',
    loadSample: 'Datos ejemplo',
    chartType: 'Tipo de gráfico',
    types: { bar: 'Barras', 'horizontal-bar': 'Horizontal', line: 'Líneas', area: 'Área', donut: 'Dona' },
    labelColumn: 'Columna etiqueta (X)',
    valueColumns: 'Columnas numéricas',
    aggregation: 'Agregación',
    aggs: { sum: 'Suma', avg: 'Prom.', count: 'Conteo', first: 'Primero' },
    titleLabel: 'Título',
    subtitleLabel: 'Subtítulo',
    themeLabel: 'Tema de color',
    darkBg: 'Fondo oscuro',
    showGrid: 'Cuadrícula',
    showValues: 'Mostrar valores',
    showLegend: 'Leyenda',
    downloadPng: 'Descargar PNG HD',
    downloadSvg: 'Descargar SVG',
    localNote: '100% local en tu navegador sin subir hojas de cálculo.',
    totalLabel: 'Total',
  },
  fr: {
    heading: 'Excel vers Graphiques Interactifs & Tableau de bord',
    subheading: 'Importez Excel ou CSV, choisissez vos colonnes et exportez des graphiques PNG/SVG HD en local.',
    uploadBtn: 'Importer Excel / CSV',
    loadSample: 'Données exemple',
    chartType: 'Type de graphique',
    types: { bar: 'Barres', 'horizontal-bar': 'Horizontal', line: 'Courbes', area: 'Aires', donut: 'Anneau' },
    labelColumn: 'Colonne libellé (X)',
    valueColumns: 'Colonnes numériques',
    aggregation: 'Agrégation',
    aggs: { sum: 'Somme', avg: 'Moy.', count: 'Nombre', first: 'Premier' },
    titleLabel: 'Titre',
    subtitleLabel: 'Sous-titre',
    themeLabel: 'Thème couleur',
    darkBg: 'Fond sombre',
    showGrid: 'Grille',
    showValues: 'Afficher valeurs',
    showLegend: 'Légende',
    downloadPng: 'Télécharger PNG HD',
    downloadSvg: 'Télécharger SVG',
    localNote: 'Traitement 100% local dans votre navigateur sans envoi.',
    totalLabel: 'Total',
  },
  de: {
    heading: 'Excel zu interaktiven Diagrammen & Dashboard',
    subheading: 'Excel oder CSV hochladen, Spalten wählen und gestochen scharfe PNG/SVG-Diagramme 100% lokal exportieren.',
    uploadBtn: 'Excel / CSV laden',
    loadSample: 'Beispieldaten',
    chartType: 'Diagrammtyp',
    types: { bar: 'Säulen', 'horizontal-bar': 'Balken', line: 'Linien', area: 'Fläche', donut: 'Donut' },
    labelColumn: 'Beschriftung (X-Achse)',
    valueColumns: 'Zahlenspalten',
    aggregation: 'Aggregation',
    aggs: { sum: 'Summe', avg: 'Schnitt', count: 'Anzahl', first: 'Erster' },
    titleLabel: 'Titel',
    subtitleLabel: 'Untertitel',
    themeLabel: 'Farbthema',
    darkBg: 'Dunkler Hintergrund',
    showGrid: 'Gitternetz',
    showValues: 'Werte zeigen',
    showLegend: 'Legende',
    downloadPng: 'HD-PNG speichern',
    downloadSvg: 'SVG speichern',
    localNote: '100% lokale Verarbeitung im Browser ohne Uploads.',
    totalLabel: 'Gesamt',
  },
  it: {
    heading: 'Excel in Grafici Interattivi e Pannello',
    subheading: 'Carica Excel o CSV, scegli le colonne ed esporta grafici PNG/SVG ad alta risoluzione in locale.',
    uploadBtn: 'Carica Excel / CSV',
    loadSample: 'Dati esempio',
    chartType: 'Tipo grafico',
    types: { bar: 'Barre', 'horizontal-bar': 'Orizzontale', line: 'Linee', area: 'Area', donut: 'Ciambella' },
    labelColumn: 'Colonna etichetta (X)',
    valueColumns: 'Colonne numeriche',
    aggregation: 'Aggregazione',
    aggs: { sum: 'Somma', avg: 'Media', count: 'Conteggio', first: 'Primo' },
    titleLabel: 'Titolo',
    subtitleLabel: 'Sottotitolo',
    themeLabel: 'Tema colore',
    darkBg: 'Sfondo scuro',
    showGrid: 'Griglia',
    showValues: 'Mostra valori',
    showLegend: 'Legenda',
    downloadPng: 'Scarica PNG HD',
    downloadSvg: 'Scarica SVG',
    localNote: 'Elaborazione 100% locale nel browser.',
    totalLabel: 'Totale',
  },
  pt: {
    heading: 'Excel para Gráficos Interativos e Dashboard',
    subheading: 'Envie Excel ou CSV, escolha colunas e exporte gráficos PNG/SVG HD 100% locais.',
    uploadBtn: 'Enviar Excel / CSV',
    loadSample: 'Dados exemplo',
    chartType: 'Tipo de gráfico',
    types: { bar: 'Barras', 'horizontal-bar': 'Horizontal', line: 'Linhas', area: 'Área', donut: 'Rosca' },
    labelColumn: 'Coluna rótulo (X)',
    valueColumns: 'Colunas numéricas',
    aggregation: 'Agregação',
    aggs: { sum: 'Soma', avg: 'Média', count: 'Contagem', first: 'Primeiro' },
    titleLabel: 'Título',
    subtitleLabel: 'Subtítulo',
    themeLabel: 'Tema de cores',
    darkBg: 'Fundo escuro',
    showGrid: 'Grade',
    showValues: 'Mostrar valores',
    showLegend: 'Legenda',
    downloadPng: 'Baixar PNG HD',
    downloadSvg: 'Baixar SVG',
    localNote: '100% local no navegador sem envios.',
    totalLabel: 'Total',
  },
  ru: {
    heading: 'Excel в интерактивные графики и дашборды',
    subheading: 'Загрузите Excel или CSV, выберите столбцы и экспортируйте графики PNG/SVG в высоком качестве локально.',
    uploadBtn: 'Загрузить Excel / CSV',
    loadSample: 'Пример данных',
    chartType: 'Тип графика',
    types: { bar: 'Столбцы', 'horizontal-bar': 'Гориз.', line: 'Линия', area: 'Область', donut: 'Кольцо' },
    labelColumn: 'Столбец подписей (X)',
    valueColumns: 'Числовые столбцы',
    aggregation: 'Агрегация',
    aggs: { sum: 'Сумма', avg: 'Среднее', count: 'Кол-во', first: 'Первое' },
    titleLabel: 'Заголовок',
    subtitleLabel: 'Подзаголовок',
    themeLabel: 'Цветовая тема',
    darkBg: 'Тёмный фон',
    showGrid: 'Сетка',
    showValues: 'Значения',
    showLegend: 'Легенда',
    downloadPng: 'Скачать HD PNG',
    downloadSvg: 'Скачать SVG',
    localNote: '100% локально в браузере без отправки таблиц.',
    totalLabel: 'Итого',
  },
  zh: {
    heading: 'Excel 转交互式图表与数据看板',
    subheading: '上传 Excel 或 CSV，选择字段即可生成柱状图、折线图、饼环图并导出高清 PNG/SVG，100% 本地处理。',
    uploadBtn: '上传 Excel / CSV',
    loadSample: '加载示例数据',
    chartType: '图表类型',
    types: { bar: '柱状图', 'horizontal-bar': '条形图', line: '折线图', area: '面积图', donut: '环形图' },
    labelColumn: '分类列（X轴）',
    valueColumns: '数值列（数据系列）',
    aggregation: '聚合方式',
    aggs: { sum: '求和', avg: '平均', count: '计数', first: '首值' },
    titleLabel: '图表标题',
    subtitleLabel: '副标题',
    themeLabel: '配色主题',
    darkBg: '深色背景',
    showGrid: '网格线',
    showValues: '显示数值',
    showLegend: '显示图例',
    downloadPng: '下载高清 PNG',
    downloadSvg: '下载矢量 SVG',
    localNote: '全程在本地浏览器解析与渲染，数据绝不上传。',
    totalLabel: '合计',
  },
  ja: {
    heading: 'Excel→インタラクティブグラフ変換',
    subheading: 'Excel・CSV を読み込んで列を選ぶだけで棒・折れ線・円グラフを作成し HD PNG/SVG 出力（100% ローカル）。',
    uploadBtn: 'Excel / CSV 読込',
    loadSample: 'サンプルデータ',
    chartType: 'グラフ種類',
    types: { bar: '縦棒', 'horizontal-bar': '横棒', line: '折れ線', area: '面', donut: 'ドーナツ' },
    labelColumn: 'ラベル列（X軸）',
    valueColumns: '数値列（系列）',
    aggregation: '集計方法',
    aggs: { sum: '合計', avg: '平均', count: '件数', first: '先頭' },
    titleLabel: 'タイトル',
    subtitleLabel: 'サブタイトル',
    themeLabel: 'カラーテーマ',
    darkBg: 'ダーク背景',
    showGrid: 'グリッド線',
    showValues: '値を表示',
    showLegend: '凡例',
    downloadPng: 'HD PNG 保存',
    downloadSvg: 'SVG 保存',
    localNote: 'すべての表データはブラウザ内でローカル処理されます。',
    totalLabel: '合計',
  },
  ko: {
    heading: 'Excel 인터랙티브 차트 및 대시보드 변환기',
    subheading: 'Excel/CSV 업로드 후 열을 선택해 막대·선·도넛 차트를 만들고 HD PNG/SVG로 저장하세요 (100% 로컬).',
    uploadBtn: 'Excel / CSV 업로드',
    loadSample: '샘플 데이터',
    chartType: '차트 유형',
    types: { bar: '막대', 'horizontal-bar': '가로막대', line: '선', area: '영역', donut: '도넛' },
    labelColumn: '레이블 열 (X축)',
    valueColumns: '숫자 열 (시리즈)',
    aggregation: '집계 방식',
    aggs: { sum: '합계', avg: '평균', count: '개수', first: '첫 값' },
    titleLabel: '차트 제목',
    subtitleLabel: '부제목',
    themeLabel: '색상 테마',
    darkBg: '어두운 배경',
    showGrid: '눈금선',
    showValues: '값 표시',
    showLegend: '범례',
    downloadPng: 'HD PNG 다운로드',
    downloadSvg: 'SVG 다운로드',
    localNote: '업로드 없이 브라우저에서 100% 로컬로 생성됩니다.',
    totalLabel: '합계',
  },
  hi: {
    heading: 'Excel से इंटरैक्टिव चार्ट और डैशबोर्ड',
    subheading: 'Excel या CSV अपलोड करें, कॉलम चुनें और HD PNG/SVG में शानदार चार्ट डाउनलोड करें — 100% लोकल।',
    uploadBtn: 'Excel / CSV अपलोड',
    loadSample: 'सैंपल डेटा',
    chartType: 'चार्ट प्रकार',
    types: { bar: 'बार', 'horizontal-bar': 'क्षैतिज', line: 'लाइन', area: 'एरिया', donut: 'डोनट' },
    labelColumn: 'लेबल कॉलम (X)',
    valueColumns: 'संख्यात्मक कॉलम',
    aggregation: 'एकत्रीकरण',
    aggs: { sum: 'योग', avg: 'औसत', count: 'गिनती', first: 'पहला' },
    titleLabel: 'शीर्षक',
    subtitleLabel: 'उप-शीर्षक',
    themeLabel: 'रंग थीम',
    darkBg: 'डार्क बैकग्राउंड',
    showGrid: 'ग्रिडलाइन',
    showValues: 'मान दिखाएँ',
    showLegend: 'लीजेंड',
    downloadPng: 'HD PNG डाउनलोड',
    downloadSvg: 'SVG डाउनलोड',
    localNote: 'आपकी फ़ाइलें बिना अपलोड के ब्राउज़र में ही प्रोसेस होती हैं।',
    totalLabel: 'कुल',
  },
  bn: {
    heading: 'Excel থেকে ইন্টারঅ্যাক্টিভ চার্ট ও ড্যাশবোর্ড',
    subheading: 'Excel বা CSV আপলোড করে কলাম বাছাই করুন এবং HD PNG/SVG চার্ট এক্সপোর্ট করুন — ১০০% লোকাল।',
    uploadBtn: 'Excel / CSV আপলোড',
    loadSample: 'নমুনা ডেটা',
    chartType: 'চার্টের ধরন',
    types: { bar: 'বার', 'horizontal-bar': 'আনুভূমিক', line: 'লাইন', area: 'এরিয়া', donut: 'ডোনাট' },
    labelColumn: 'লেবেল কলাম (X)',
    valueColumns: 'সংখ্যাসূচক কলাম',
    aggregation: 'হিসাব পদ্ধতি',
    aggs: { sum: 'যোগফল', avg: 'গড়', count: 'সংখ্যা', first: 'প্রথম' },
    titleLabel: 'শিরোনাম',
    subtitleLabel: 'উপ-শিরোনাম',
    themeLabel: 'কালার থিম',
    darkBg: 'ডার্ক ব্যাকগ্রাউন্ড',
    showGrid: 'গ্রিডলাইন',
    showValues: 'মান দেখান',
    showLegend: 'লিজেন্ড',
    downloadPng: 'HD PNG ডাউনলোড',
    downloadSvg: 'SVG ডাউনলোড',
    localNote: 'কোনো আপলোড ছাড়াই সম্পূর্ণ আপনার ব্রাউজারে প্রক্রিয়া হয়।',
    totalLabel: 'মোট',
  },
  tr: {
    heading: 'Excel’den Etkileşimli Grafik ve Pano',
    subheading: 'Excel veya CSV yükleyin, sütunları seçin ve HD PNG/SVG grafikler dışa aktarın — %100 yerel.',
    uploadBtn: 'Excel / CSV yükle',
    loadSample: 'Örnek veri',
    chartType: 'Grafik türü',
    types: { bar: 'Sütun', 'horizontal-bar': 'Yatay', line: 'Çizgi', area: 'Alan', donut: 'Halka' },
    labelColumn: 'Etiket sütunu (X)',
    valueColumns: 'Sayısal sütunlar',
    aggregation: 'Toplama',
    aggs: { sum: 'Toplam', avg: 'Ort.', count: 'Sayı', first: 'İlk' },
    titleLabel: 'Başlık',
    subtitleLabel: 'Alt başlık',
    themeLabel: 'Renk teması',
    darkBg: 'Koyu arka plan',
    showGrid: 'Izgara',
    showValues: 'Değerleri göster',
    showLegend: 'Gösterge',
    downloadPng: 'HD PNG İndir',
    downloadSvg: 'SVG İndir',
    localNote: 'Tablolar sunucuya gitmeden %100 yerel işlenir.',
    totalLabel: 'Toplam',
  },
  id: {
    heading: 'Excel ke Grafik Interaktif & Dashboard',
    subheading: 'Unggah Excel/CSV, pilih kolom, lalu ekspor grafik PNG/SVG resolusi tinggi 100% lokal.',
    uploadBtn: 'Unggah Excel / CSV',
    loadSample: 'Data contoh',
    chartType: 'Jenis grafik',
    types: { bar: 'Batang', 'horizontal-bar': 'Horizontal', line: 'Garis', area: 'Area', donut: 'Donat' },
    labelColumn: 'Kolom label (X)',
    valueColumns: 'Kolom numerik',
    aggregation: 'Agregasi',
    aggs: { sum: 'Jumlah', avg: 'Rata²', count: 'Hitung', first: 'Pertama' },
    titleLabel: 'Judul grafik',
    subtitleLabel: 'Subjudul',
    themeLabel: 'Tema warna',
    darkBg: 'Latar gelap',
    showGrid: 'Garis grid',
    showValues: 'Tampilkan nilai',
    showLegend: 'Legenda',
    downloadPng: 'Unduh PNG HD',
    downloadSvg: 'Unduh SVG',
    localNote: 'Semua spreadsheet diproses 100% lokal di browser.',
    totalLabel: 'Total',
  },
};
export const EXCEL_CHART_UI: Record<Language, ExcelChartUiStrings> = {
  ..._EXCEL_CHART_UI_BASE,
  ur: {
    heading: 'ایکسل سے انٹرایکٹو چارٹس اور ڈیش بورڈ',
    subheading: 'ایکسل یا CSV اپ لوڈ کریں، کالم منتخب کریں، تھیمز اور جمع کے طریقے حسبِ منشا بنائیں اور واضح PNG/SVG چارٹس ایکسپورٹ کریں — 100٪ لوکل۔',
    uploadBtn: 'ایکسل / CSV اپ لوڈ کریں',
    loadSample: 'نمونہ ڈیٹا',
    chartType: 'چارٹ کی قسم',
    types: { bar: 'بار', 'horizontal-bar': 'افقی', line: 'لائن', area: 'ایریا', donut: 'ڈونٹ' },
    labelColumn: 'لیبل کالم (X-محور)',
    valueColumns: 'عددی کالمز (سیریز)',
    aggregation: 'مجموعہ',
    aggs: { sum: 'جمع', avg: 'اوسط', count: 'گنتی', first: 'پہلا' },
    titleLabel: 'چارٹ کا عنوان',
    subtitleLabel: 'ذیلی عنوان',
    themeLabel: 'رنگ تھیم',
    darkBg: 'تاریک کینوس',
    showGrid: 'گرڈ لائنیں',
    showValues: 'اقدار دکھائیں',
    showLegend: 'لیجنڈ دکھائیں',
    downloadPng: 'ایچ ڈی PNG ڈاؤن لوڈ کریں',
    downloadSvg: 'ویکٹر SVG ڈاؤن لوڈ کریں',
    localNote: 'اسپریڈ شیٹس 100٪ آپ کے براؤزر میں مقامی طور پر پڑھی اور چارٹس بنائے جاتے ہیں۔',
    totalLabel: 'کل',
  },
};

const _TABLE_BUILDER_UI_BASE: Record<Exclude<Language, 'ur'>, TableBuilderUiStrings> = {
  ar: {
    heading: 'مُنشئ ومُنسّق الجداول والمخططات النصية',
    subheading: 'محرر بصري للجداول مع تحويل فوري بين Markdown وHTML وCSV وJSON وASCII وUnicode واستيراد مباشر من Excel.',
    importExcel: 'استيراد Excel / CSV',
    pasteBtn: 'لصق جدول نصي',
    pastePlaceholder: 'الصق بيانات CSV أو TSV أو Markdown هنا...',
    applyPaste: 'تحويل إلى جدول',
    addRow: '+ صف',
    addCol: '+ عمود',
    removeRow: 'حذف صف',
    removeCol: 'حذف عمود',
    resetSample: 'نموذج افتراضي',
    alignLabel: 'المحاذاة',
    outputFormat: 'صيغة التصدير الفورية',
    copyBtn: 'نسخ الكود',
    copied: 'تم النسخ!',
    downloadBtn: 'تنزيل الملف',
    localNote: 'يعمل بالكامل محلياً داخل متصفحك بدون رفع أي بيانات.',
  },
  en: {
    heading: 'Markdown & ASCII Table Builder',
    subheading: 'Visual grid editor converting live between Markdown, HTML, CSV, JSON, ASCII & Unicode box tables — with Excel import.',
    importExcel: 'Import Excel / CSV',
    pasteBtn: 'Paste Table',
    pastePlaceholder: 'Paste CSV, TSV, or Markdown table here...',
    applyPaste: 'Convert to Grid',
    addRow: '+ Row',
    addCol: '+ Column',
    removeRow: 'Del Row',
    removeCol: 'Del Col',
    resetSample: 'Reset Sample',
    alignLabel: 'Align',
    outputFormat: 'Live Output Format',
    copyBtn: 'Copy Output',
    copied: 'Copied!',
    downloadBtn: 'Download',
    localNote: '100% browser-local processing with instant formatting.',
  },
  es: { heading: 'Creador de Tablas Markdown y ASCII', subheading: 'Editor visual con conversión instantánea a Markdown, HTML, CSV, JSON, ASCII y Unicode + importación Excel.', importExcel: 'Importar Excel', pasteBtn: 'Pegar tabla', pastePlaceholder: 'Pega CSV, TSV o Markdown aquí...', applyPaste: 'Convertir', addRow: '+ Fila', addCol: '+ Col.', removeRow: 'Borrar fila', removeCol: 'Borrar col.', resetSample: 'Ejemplo', alignLabel: 'Alinear', outputFormat: 'Formato de salida', copyBtn: 'Copiar', copied: '¡Copiado!', downloadBtn: 'Descargar', localNote: 'Procesamiento 100% local.' },
  fr: { heading: 'Générateur de Tableaux Markdown & ASCII', subheading: 'Éditeur visuel convertissant en direct vers Markdown, HTML, CSV, JSON, ASCII et Unicode + import Excel.', importExcel: 'Importer Excel', pasteBtn: 'Coller tableau', pastePlaceholder: 'Collez CSV, TSV ou Markdown ici...', applyPaste: 'Convertir', addRow: '+ Ligne', addCol: '+ Col.', removeRow: 'Suppr. ligne', removeCol: 'Suppr. col.', resetSample: 'Exemple', alignLabel: 'Aligner', outputFormat: 'Format de sortie', copyBtn: 'Copier', copied: 'Copié !', downloadBtn: 'Télécharger', localNote: 'Traitement 100% local.' },
  de: { heading: 'Markdown- & ASCII-Tabellen-Builder', subheading: 'Visueller Editor mit Live-Export nach Markdown, HTML, CSV, JSON, ASCII & Unicode inkl. Excel-Import.', importExcel: 'Excel importieren', pasteBtn: 'Tabelle einfügen', pastePlaceholder: 'CSV, TSV oder Markdown hier einfügen...', applyPaste: 'Übernehmen', addRow: '+ Zeile', addCol: '+ Spalte', removeRow: 'Zeile entf.', removeCol: 'Spalte entf.', resetSample: 'Beispiel', alignLabel: 'Ausrichten', outputFormat: 'Ausgabeformat', copyBtn: 'Kopieren', copied: 'Kopiert!', downloadBtn: 'Speichern', localNote: '100% lokal im Browser.' },
  it: { heading: 'Costruttore Tabelle Markdown e ASCII', subheading: 'Editor visivo con conversione live tra Markdown, HTML, CSV, JSON, ASCII e Unicode + import Excel.', importExcel: 'Importa Excel', pasteBtn: 'Incolla tabella', pastePlaceholder: 'Incolla CSV, TSV o Markdown qui...', applyPaste: 'Converti', addRow: '+ Riga', addCol: '+ Col.', removeRow: 'Elimina riga', removeCol: 'Elimina col.', resetSample: 'Esempio', alignLabel: 'Allinea', outputFormat: 'Formato output', copyBtn: 'Copia', copied: 'Copiato!', downloadBtn: 'Scarica', localNote: '100% locale nel browser.' },
  pt: { heading: 'Construtor de Tabelas Markdown e ASCII', subheading: 'Editor visual com conversão ao vivo para Markdown, HTML, CSV, JSON, ASCII e Unicode + importação Excel.', importExcel: 'Importar Excel', pasteBtn: 'Colar tabela', pastePlaceholder: 'Cole CSV, TSV ou Markdown aqui...', applyPaste: 'Converter', addRow: '+ Linha', addCol: '+ Col.', removeRow: 'Apagar linha', removeCol: 'Apagar col.', resetSample: 'Exemplo', alignLabel: 'Alinhar', outputFormat: 'Formato de saída', copyBtn: 'Copiar', copied: 'Copiado!', downloadBtn: 'Baixar', localNote: '100% local no navegador.' },
  ru: { heading: 'Конструктор таблиц Markdown и ASCII', subheading: 'Визуальный редактор с мгновенной конвертацией в Markdown, HTML, CSV, JSON, ASCII и Unicode + импорт Excel.', importExcel: 'Импорт Excel', pasteBtn: 'Вставить таблицу', pastePlaceholder: 'Вставьте CSV, TSV или Markdown...', applyPaste: 'Применить', addRow: '+ Строка', addCol: '+ Столбец', removeRow: 'Удал. строку', removeCol: 'Удал. столбец', resetSample: 'Пример', alignLabel: 'Выравнивание', outputFormat: 'Формат вывода', copyBtn: 'Копировать', copied: 'Скопировано!', downloadBtn: 'Скачать', localNote: '100% локально в браузере.' },
  zh: { heading: 'Markdown 与 ASCII 表格生成器', subheading: '可视化表格编辑器，实时转换为 Markdown、HTML、CSV、JSON、ASCII 与 Unicode 字符表格，支持导入 Excel。', importExcel: '导入 Excel/CSV', pasteBtn: '粘贴文本表格', pastePlaceholder: '在此粘贴 CSV、TSV 或 Markdown 表格...', applyPaste: '转为表格', addRow: '+ 行', addCol: '+ 列', removeRow: '删除行', removeCol: '删除列', resetSample: '示例数据', alignLabel: '对齐', outputFormat: '实时输出格式', copyBtn: '复制代码', copied: '已复制！', downloadBtn: '下载文件', localNote: '100% 本地浏览器处理，无数据上传。' },
  ja: { heading: 'Markdown＆ASCII テーブル作成ツール', subheading: 'Excel 読み込み対応の視覚エディタで Markdown・HTML・CSV・JSON・ASCII・Unicode 表を即時変換。', importExcel: 'Excel 読込', pasteBtn: '表を貼付', pastePlaceholder: 'CSV・TSV・Markdown 表を貼り付け...', applyPaste: '変換', addRow: '+ 行', addCol: '+ 列', removeRow: '行削除', removeCol: '列削除', resetSample: 'サンプル', alignLabel: '配置', outputFormat: '出力形式', copyBtn: 'コピー', copied: 'コピー済', downloadBtn: '保存', localNote: 'ブラウザ内で 100% ローカル処理。' },
  ko: { heading: 'Markdown & ASCII 표 생성기', subheading: 'Excel 불러오기를 지원하는 시각적 표 편집기로 Markdown, HTML, CSV, JSON, ASCII, Unicode 표를 즉시 변환합니다.', importExcel: 'Excel 가져오기', pasteBtn: '표 붙여넣기', pastePlaceholder: 'CSV, TSV 또는 Markdown 표를 붙여넣으세요...', applyPaste: '변환', addRow: '+ 행', addCol: '+ 열', removeRow: '행 삭제', removeCol: '열 삭제', resetSample: '샘플', alignLabel: '정렬', outputFormat: '출력 형식', copyBtn: '복사', copied: '복사됨!', downloadBtn: '다운로드', localNote: '100% 브라우저 로컬 처리.' },
  hi: { heading: 'Markdown और ASCII तालिका निर्माता', subheading: 'Excel आयात के साथ Markdown, HTML, CSV, JSON, ASCII और Unicode टेबल के बीच तुरंत रूपांतरण करें।', importExcel: 'Excel आयात', pasteBtn: 'तालिका पेस्ट', pastePlaceholder: 'यहाँ CSV, TSV या Markdown पेस्ट करें...', applyPaste: 'बदलें', addRow: '+ पंक्ति', addCol: '+ कॉलम', removeRow: 'पंक्ति हटाएँ', removeCol: 'कॉलम हटाएँ', resetSample: 'सैंपल', alignLabel: 'संरेखण', outputFormat: 'आउटपुट फ़ॉर्मेट', copyBtn: 'कॉपी करें', copied: 'कॉपी हो गया!', downloadBtn: 'डाउनलोड', localNote: '100% लोकल ब्राउज़र प्रोसेसिंग।' },
  bn: { heading: 'Markdown ও ASCII টেবিল বিল্ডার', subheading: 'Excel ইমপোর্টসহ Markdown, HTML, CSV, JSON, ASCII ও Unicode টেবিলে তাৎক্ষণিক রূপান্তর।', importExcel: 'Excel ইমপোর্ট', pasteBtn: 'টেবিল পেস্ট', pastePlaceholder: 'CSV, TSV বা Markdown এখানে পেস্ট করুন...', applyPaste: 'রূপান্তর', addRow: '+ সারি', addCol: '+ কলাম', removeRow: 'সারি মুছুন', removeCol: 'কলাম মুছুন', resetSample: 'নমুনা', alignLabel: 'অ্যালাইন', outputFormat: 'আউটপুট ফরম্যাট', copyBtn: 'কপি করুন', copied: 'কপি হয়েছে!', downloadBtn: 'ডাউনলোড', localNote: '১০০% লোকালি ব্রাউজারে চলে।' },
  tr: { heading: 'Markdown ve ASCII Tablo Oluşturucu', subheading: 'Excel içe aktarma ile Markdown, HTML, CSV, JSON, ASCII ve Unicode tablolar arasında anlık dönüştürücü.', importExcel: 'Excel içe aktar', pasteBtn: 'Tablo yapıştır', pastePlaceholder: 'CSV, TSV veya Markdown yapıştırın...', applyPaste: 'Dönüştür', addRow: '+ Satır', addCol: '+ Sütun', removeRow: 'Satır sil', removeCol: 'Sütun sil', resetSample: 'Örnek', alignLabel: 'Hizalama', outputFormat: 'Çıktı formatı', copyBtn: 'Kopyala', copied: 'Kopyalandı!', downloadBtn: 'İndir', localNote: '%100 yerel tarayıcı işlemi.' },
  id: { heading: 'Pembuat Tabel Markdown & ASCII', subheading: 'Editor visual dengan impor Excel untuk konversi instan ke Markdown, HTML, CSV, JSON, ASCII, dan Unicode.', importExcel: 'Impor Excel', pasteBtn: 'Tempel tabel', pastePlaceholder: 'Tempel CSV, TSV, atau Markdown di sini...', applyPaste: 'Konversi', addRow: '+ Baris', addCol: '+ Kolom', removeRow: 'Hapus baris', removeCol: 'Hapus kolom', resetSample: 'Contoh', alignLabel: 'Rata', outputFormat: 'Format keluaran', copyBtn: 'Salin', copied: 'Disalin!', downloadBtn: 'Unduh', localNote: '100% lokal di browser.' },
};
export const TABLE_BUILDER_UI: Record<Language, TableBuilderUiStrings> = {
  ..._TABLE_BUILDER_UI_BASE,
  ur: {
    heading: 'مارک ڈاؤن اور ASCII ٹیبل بلڈر',
    subheading: 'بصری گرڈ ایڈیٹر جو Markdown، HTML، CSV، JSON، ASCII اور Unicode باکس جدولوں میں براہِ راست تبدیل کرتا ہے — ایکسل امپورٹ کے ساتھ۔',
    importExcel: 'ایکسل / CSV امپورٹ کریں',
    pasteBtn: 'جدول پیسٹ کریں',
    pastePlaceholder: 'یہاں CSV، TSV یا Markdown جدول پیسٹ کریں...',
    applyPaste: 'گرڈ میں تبدیل کریں',
    addRow: '+ قطار',
    addCol: '+ کالم',
    removeRow: 'قطار حذف کریں',
    removeCol: 'کالم حذف کریں',
    resetSample: 'نمونہ ری سیٹ کریں',
    alignLabel: 'الائنمنٹ',
    outputFormat: 'لائیو آؤٹ پٹ فارمیٹ',
    copyBtn: 'آؤٹ پٹ کاپی کریں',
    copied: 'کاپی ہو گیا!',
    downloadBtn: 'ڈاؤن لوڈ',
    localNote: 'فوری فارمیٹنگ کے ساتھ 100٪ براؤزر لوکل پروسیسنگ۔',
  },
};

const _FONT_INSPECTOR_UI_BASE: Record<Exclude<Language, 'ur'>, FontInspectorUiStrings> = {
  ar: {
    heading: 'فاحص ومُحلّل خطوط الويب (@font-face)',
    subheading: 'ارفع ملفات الخطوط (TTF, OTF, WOFF, WOFF2) لمعاينتها بنصوص عربية وإنجليزية، فحص الأوزان والجداول، وتوليد كود CSS جاهز.',
    uploadBtn: 'اختر ملف خط',
    dropHint: 'اسحب ملف خط (.ttf, .otf, .woff, .woff2) أو اضغط لاختيار ملف من جهازك.',
    previewTextLabel: 'نص المعاينة المباشرة',
    presets: { arabic: 'عربي', english: 'إنجليزي', mixed: 'مزدوج', numbers: 'أرقام ورموز', pangram: 'بانجرام' },
    fontSize: 'حجم الخط',
    lineHeight: 'ارتفاع السطر',
    letterSpacing: 'تباعد الأحرف',
    fontWeight: 'الوزن (Weight)',
    italicToggle: 'مائل (Italic)',
    rtlToggle: 'اتجاه RTL',
    metadataTitle: 'تفاصيل ومعلومات الخط',
    glyphSampleTitle: 'عينة الحروف والأرقام والرموز',
    cssTitle: 'كود @font-face الجاهز لـ CSS',
    baseUrlLabel: 'مسار الخط في موقعك',
    inlineBase64: 'تضمين الخط داخل CSS (Base64)',
    copyCss: 'نسخ كود CSS',
    copied: 'تم النسخ!',
    downloadCss: 'تنزيل ملف CSS',
    localNote: 'يُفحص ملف الخط ويُحمّل محلياً 100% داخل ذاكرة متصفحك دون رفعه.',
    loadedStatus: 'تم تحميل الخط بنجاح:',
    errorPrefix: 'تعذر قراءة ملف الخط: ',
  },
  en: {
    heading: 'Web Font Inspector & Previewer (@font-face)',
    subheading: 'Inspect TTF, OTF, WOFF & WOFF2 files locally with Arabic/English live previews, SFNT metadata, and ready CSS @font-face snippets.',
    uploadBtn: 'Choose Font File',
    dropHint: 'Drop a font file (.ttf, .otf, .woff, .woff2) or click to browse from your device.',
    previewTextLabel: 'Live Preview Text',
    presets: { arabic: 'Arabic', english: 'English', mixed: 'Mixed', numbers: 'Numbers', pangram: 'Pangram' },
    fontSize: 'Font Size',
    lineHeight: 'Line Height',
    letterSpacing: 'Letter Spacing',
    fontWeight: 'Weight',
    italicToggle: 'Italic',
    rtlToggle: 'RTL Direction',
    metadataTitle: 'Font Metadata & Metrics',
    glyphSampleTitle: 'Character & Glyph Specimen',
    cssTitle: 'Ready @font-face CSS Code',
    baseUrlLabel: 'Hosting Base Path',
    inlineBase64: 'Inline as Base64 Data URI',
    copyCss: 'Copy CSS',
    copied: 'Copied!',
    downloadCss: 'Download CSS',
    localNote: 'Font binaries are parsed and previewed 100% locally in your browser.',
    loadedStatus: 'Loaded font successfully:',
    errorPrefix: 'Failed to load font: ',
  },
  es: { heading: 'Inspector y Visor de Fuentes Web', subheading: 'Analiza archivos TTF, OTF, WOFF y WOFF2 localmente y genera @font-face CSS listo.', uploadBtn: 'Elegir fuente', dropHint: 'Arrastra un archivo .ttf, .otf, .woff o .woff2.', previewTextLabel: 'Texto de prueba', presets: { arabic: 'Árabe', english: 'Inglés', mixed: 'Mixto', numbers: 'Números', pangram: 'Pangrama' }, fontSize: 'Tamaño', lineHeight: 'Interlineado', letterSpacing: 'Espaciado', fontWeight: 'Peso', italicToggle: 'Cursiva', rtlToggle: 'RTL', metadataTitle: 'Metadatos', glyphSampleTitle: 'Muestra de glifos', cssTitle: 'Código @font-face CSS', baseUrlLabel: 'Ruta base', inlineBase64: 'Incrustar Base64', copyCss: 'Copiar CSS', copied: '¡Copiado!', downloadCss: 'Descargar CSS', localNote: '100% local sin subir fuentes.', loadedStatus: 'Fuente cargada:', errorPrefix: 'Error: ' },
  fr: { heading: 'Inspecteur et Aperçu de Polices Web', subheading: 'Inspectez vos fichiers TTF, OTF, WOFF et WOFF2 en local et générez le code @font-face CSS.', uploadBtn: 'Choisir police', dropHint: 'Déposez un fichier .ttf, .otf, .woff ou .woff2.', previewTextLabel: 'Texte d’aperçu', presets: { arabic: 'Arabe', english: 'Anglais', mixed: 'Mixte', numbers: 'Chiffres', pangram: 'Pangramme' }, fontSize: 'Taille', lineHeight: 'Hauteur ligne', letterSpacing: 'Espacement', fontWeight: 'Graisse', italicToggle: 'Italique', rtlToggle: 'RTL', metadataTitle: 'Métadonnées', glyphSampleTitle: 'Spécimen glyphes', cssTitle: 'Code @font-face CSS', baseUrlLabel: 'Chemin base', inlineBase64: 'Intégrer Base64', copyCss: 'Copier CSS', copied: 'Copié !', downloadCss: 'Télécharger CSS', localNote: '100% local dans le navigateur.', loadedStatus: 'Police chargée :', errorPrefix: 'Erreur : ' },
  de: { heading: 'Web-Font-Inspektor & Vorschau', subheading: 'TTF, OTF, WOFF & WOFF2 lokal prüfen, Metadaten auslesen und fertiges @font-face CSS erstellen.', uploadBtn: 'Schrift wählen', dropHint: 'Datei (.ttf, .otf, .woff, .woff2) ablegen oder auswählen.', previewTextLabel: 'Vorschautext', presets: { arabic: 'Arabisch', english: 'Englisch', mixed: 'Gemischt', numbers: 'Zahlen', pangram: 'Pangramm' }, fontSize: 'Größe', lineHeight: 'Zeilenhöhe', letterSpacing: 'Laufweite', fontWeight: 'Stärke', italicToggle: 'Kursiv', rtlToggle: 'RTL', metadataTitle: 'Schrift-Metadaten', glyphSampleTitle: 'Glyphen-Übersicht', cssTitle: 'CSS @font-face Code', baseUrlLabel: 'Basispfad', inlineBase64: 'Als Base64 einbetten', copyCss: 'CSS kopieren', copied: 'Kopiert!', downloadCss: 'CSS laden', localNote: '100% lokal ohne Uploads.', loadedStatus: 'Schrift geladen:', errorPrefix: 'Fehler: ' },
  it: { heading: 'Ispettore e Anteprima Font Web', subheading: 'Analizza file TTF, OTF, WOFF e WOFF2 in locale e genera CSS @font-face pronto.', uploadBtn: 'Scegli font', dropHint: 'Trascina un file .ttf, .otf, .woff o .woff2.', previewTextLabel: 'Testo anteprima', presets: { arabic: 'Arabo', english: 'Inglese', mixed: 'Misto', numbers: 'Numeri', pangram: 'Pangramma' }, fontSize: 'Dimensione', lineHeight: 'Interlinea', letterSpacing: 'Spaziatura', fontWeight: 'Peso', italicToggle: 'Corsivo', rtlToggle: 'RTL', metadataTitle: 'Metadati', glyphSampleTitle: 'Campione glifi', cssTitle: 'Codice CSS @font-face', baseUrlLabel: 'Percorso base', inlineBase64: 'Incorpora Base64', copyCss: 'Copia CSS', copied: 'Copiato!', downloadCss: 'Scarica CSS', localNote: '100% locale nel browser.', loadedStatus: 'Font caricato:', errorPrefix: 'Errore: ' },
  pt: { heading: 'Inspetor e Prévia de Fontes Web', subheading: 'Analise fontes TTF, OTF, WOFF e WOFF2 localmente e gere código CSS @font-face pronto.', uploadBtn: 'Escolher fonte', dropHint: 'Solte um arquivo .ttf, .otf, .woff ou .woff2.', previewTextLabel: 'Texto de prévia', presets: { arabic: 'Árabe', english: 'Inglês', mixed: 'Misto', numbers: 'Números', pangram: 'Pangrama' }, fontSize: 'Tamanho', lineHeight: 'Altura linha', letterSpacing: 'Espaçamento', fontWeight: 'Peso', italicToggle: 'Itálico', rtlToggle: 'RTL', metadataTitle: 'Metadados', glyphSampleTitle: 'Amostra de glifos', cssTitle: 'Código CSS @font-face', baseUrlLabel: 'Caminho base', inlineBase64: 'Embutir Base64', copyCss: 'Copiar CSS', copied: 'Copiado!', downloadCss: 'Baixar CSS', localNote: '100% local no navegador.', loadedStatus: 'Fonte carregada:', errorPrefix: 'Erro: ' },
  ru: { heading: 'Инспектор и просмотрщик веб-шрифтов', subheading: 'Проверяйте TTF, OTF, WOFF и WOFF2 локально и генерируйте готовый код @font-face CSS.', uploadBtn: 'Выбрать шрифт', dropHint: 'Перетащите .ttf, .otf, .woff или .woff2 файл.', previewTextLabel: 'Текст предпросмотра', presets: { arabic: 'Арабский', english: 'Английский', mixed: 'Смешанный', numbers: 'Числа', pangram: 'Панграмма' }, fontSize: 'Размер', lineHeight: 'Высота строки', letterSpacing: 'Трекинг', fontWeight: 'Насыщенность', italicToggle: 'Курсив', rtlToggle: 'RTL', metadataTitle: 'Метаданные', glyphSampleTitle: 'Набор символов', cssTitle: 'Код @font-face CSS', baseUrlLabel: 'Путь на сайте', inlineBase64: 'Встроить Base64', copyCss: 'Копировать CSS', copied: 'Скопировано!', downloadCss: 'Скачать CSS', localNote: '100% локально в браузере.', loadedStatus: 'Шрифт загружен:', errorPrefix: 'Ошибка: ' },
  zh: { heading: 'Web 字体检查与预览器 (@font-face)', subheading: '本地上传 TTF/OTF/WOFF/WOFF2 实时预览多语言文本、查看元数据并生成 CSS @font-face 代码。', uploadBtn: '选择字体文件', dropHint: '拖放 .ttf、.otf、.woff 或 .woff2 字体文件到此处。', previewTextLabel: '实时预览文本', presets: { arabic: '阿拉伯语', english: '英语', mixed: '混合', numbers: '数字', pangram: '例句' }, fontSize: '字号', lineHeight: '行高', letterSpacing: '字距', fontWeight: '字重', italicToggle: '斜体', rtlToggle: 'RTL', metadataTitle: '字体元数据', glyphSampleTitle: '字符样本', cssTitle: 'CSS @font-face 代码', baseUrlLabel: '字体路径', inlineBase64: '内嵌 Base64', copyCss: '复制 CSS', copied: '已复制！', downloadCss: '下载 CSS', localNote: '字体文件 100% 本地解析与预览。', loadedStatus: '已加载字体：', errorPrefix: '加载失败：' },
  ja: { heading: 'Web フォント検査＆プレビュー', subheading: 'TTF・OTF・WOFF・WOFF2 をローカル解析し多言語プレビューと @font-face CSS を生成。', uploadBtn: 'フォント選択', dropHint: '.ttf・.otf・.woff・.woff2 ファイルをドロップしてください。', previewTextLabel: 'プレビュー文', presets: { arabic: 'アラビア語', english: '英語', mixed: '混合', numbers: '数字', pangram: 'パングラム' }, fontSize: 'サイズ', lineHeight: '行高', letterSpacing: '字間', fontWeight: '太さ', italicToggle: '斜体', rtlToggle: 'RTL', metadataTitle: 'メタデータ', glyphSampleTitle: '文字サンプル', cssTitle: '@font-face CSS', baseUrlLabel: 'ベースパス', inlineBase64: 'Base64 埋込', copyCss: 'CSS コピー', copied: 'コピー済', downloadCss: 'CSS 保存', localNote: 'フォントは 100% ブラウザ内で解析。', loadedStatus: '読込完了:', errorPrefix: 'エラー: ' },
  ko: { heading: '웹 폰트 분석 및 미리보기 (@font-face)', subheading: 'TTF, OTF, WOFF, WOFF2 파일을 로컬에서 미리보기하고 메타데이터와 CSS @font-face 코드를 생성하세요.', uploadBtn: '폰트 파일 선택', dropHint: '.ttf, .otf, .woff, .woff2 파일을 올려놓으세요.', previewTextLabel: '미리보기 문구', presets: { arabic: '아랍어', english: '영어', mixed: '혼합', numbers: '숫자', pangram: '팬그램' }, fontSize: '크기', lineHeight: '줄간격', letterSpacing: '자간', fontWeight: '굵기', italicToggle: '기울임', rtlToggle: 'RTL', metadataTitle: '폰트 메타데이터', glyphSampleTitle: '문자 샘플', cssTitle: '@font-face CSS', baseUrlLabel: '기본 경로', inlineBase64: 'Base64 내장', copyCss: 'CSS 복사', copied: '복사됨!', downloadCss: 'CSS 저장', localNote: '100% 로컬 브라우저 분석.', loadedStatus: '폰트 로드 완료:', errorPrefix: '오류: ' },
  hi: { heading: 'वेब फ़ॉन्ट इंस्पेक्टर और प्रीव्यूअर', subheading: 'TTF, OTF, WOFF, WOFF2 फ़ाइलें लोकली जाँचें और तैयार @font-face CSS कोड पाएँ।', uploadBtn: 'फ़ॉन्ट चुनें', dropHint: '.ttf, .otf, .woff या .woff2 फ़ाइल ड्रॉप करें।', previewTextLabel: 'लाइव प्रीव्यू टेक्स्ट', presets: { arabic: 'अरबी', english: 'अंग्रेज़ी', mixed: 'मिश्रित', numbers: 'अंक', pangram: 'पैनग्राम' }, fontSize: 'आकार', lineHeight: 'लाइन ऊँचाई', letterSpacing: 'अक्षर दूरी', fontWeight: 'वज़न', italicToggle: 'इटैलिक', rtlToggle: 'RTL', metadataTitle: 'फ़ॉन्ट विवरण', glyphSampleTitle: 'अक्षर नमूना', cssTitle: '@font-face CSS', baseUrlLabel: 'बेस पाथ', inlineBase64: 'Base64 इनलाइन', copyCss: 'CSS कॉपी', copied: 'कॉपी हो गया!', downloadCss: 'CSS डाउनलोड', localNote: '100% ब्राउज़र में लोकल जाँच।', loadedStatus: 'फ़ॉन्ट लोड:', errorPrefix: 'त्रुटि: ' },
  bn: { heading: 'ওয়েব ফন্ট ইন্সপেক্টর ও প্রিভিউয়ার', subheading: 'TTF, OTF, WOFF, WOFF2 লোকালি পরীক্ষা করুন এবং প্রস্তুত @font-face CSS পান।', uploadBtn: 'ফন্ট নির্বাচন করুন', dropHint: '.ttf, .otf, .woff বা .woff2 ফাইল ড্রপ করুন।', previewTextLabel: 'লাইভ প্রিভিউ টেক্সট', presets: { arabic: 'আরবি', english: 'ইংরেজি', mixed: 'মিশ্র', numbers: 'সংখ্যা', pangram: 'প্যানগ্রাম' }, fontSize: 'আকার', lineHeight: 'লাইন হাইট', letterSpacing: 'অক্ষর দূরত্ব', fontWeight: 'ওয়েট', italicToggle: 'ইটালিক', rtlToggle: 'RTL', metadataTitle: 'ফন্ট মেটাডেটা', glyphSampleTitle: 'অক্ষর নমুনা', cssTitle: '@font-face CSS', baseUrlLabel: 'বেস পাথ', inlineBase64: 'Base64 ইনলাইন', copyCss: 'CSS কপি', copied: 'কপি হয়েছে!', downloadCss: 'CSS ডাউনলোড', localNote: '১০০% লোকালি ব্রাউজারে চলে।', loadedStatus: 'ফন্ট লোড হয়েছে:', errorPrefix: 'ত্রুটি: ' },
  tr: { heading: 'Web Font İnceleyici ve Önizleyici', subheading: 'TTF, OTF, WOFF ve WOFF2 dosyalarını yerel inceleyin, hazır @font-face CSS kodu oluşturun.', uploadBtn: 'Font seç', dropHint: '.ttf, .otf, .woff veya .woff2 dosyası bırakın.', previewTextLabel: 'Önizleme metni', presets: { arabic: 'Arapça', english: 'İngilizce', mixed: 'Karışık', numbers: 'Rakamlar', pangram: 'Pangram' }, fontSize: 'Boyut', lineHeight: 'Satır yüksekliği', letterSpacing: 'Harf aralığı', fontWeight: 'Kalınlık', italicToggle: 'İtalik', rtlToggle: 'RTL', metadataTitle: 'Font bilgileri', glyphSampleTitle: 'Karakter örneği', cssTitle: '@font-face CSS', baseUrlLabel: 'Kök yol', inlineBase64: 'Base64 göm', copyCss: 'CSS kopyala', copied: 'Kopyalandı!', downloadCss: 'CSS indir', localNote: '%100 yerel tarayıcı analizi.', loadedStatus: 'Font yüklendi:', errorPrefix: 'Hata: ' },
  id: { heading: 'Inspektor & Pratinjau Font Web', subheading: 'Periksa file TTF, OTF, WOFF, dan WOFF2 secara lokal dan hasilkan kode @font-face CSS siap pakai.', uploadBtn: 'Pilih font', dropHint: 'Seret file .ttf, .otf, .woff, atau .woff2 ke sini.', previewTextLabel: 'Teks pratinjau', presets: { arabic: 'Arab', english: 'Inggris', mixed: 'Campur', numbers: 'Angka', pangram: 'Pangram' }, fontSize: 'Ukuran', lineHeight: 'Tinggi baris', letterSpacing: 'Spasi huruf', fontWeight: 'Bobot', italicToggle: 'Miring', rtlToggle: 'RTL', metadataTitle: 'Metadata Font', glyphSampleTitle: 'Sampel karakter', cssTitle: 'Kode @font-face CSS', baseUrlLabel: 'Path dasar', inlineBase64: 'Sematkan Base64', copyCss: 'Salin CSS', copied: 'Disalin!', downloadCss: 'Unduh CSS', localNote: '100% lokal di browser.', loadedStatus: 'Font dimuat:', errorPrefix: 'Kesalahan: ' },
};
export const FONT_INSPECTOR_UI: Record<Language, FontInspectorUiStrings> = {
  ..._FONT_INSPECTOR_UI_BASE,
  ur: {
    heading: 'ویب فونٹ انسپکٹر اور پیش نظارہ کار (@font-face)',
    subheading: 'TTF، OTF، WOFF اور WOFF2 فائلوں کا مقامی طور پر معائنہ کریں، اردو/عربی/انگریزی لائیو پیش نظارہ، SFNT میٹا ڈیٹا اور تیار CSS کوڈ حاصل کریں۔',
    uploadBtn: 'فونٹ فائل منتخب کریں',
    dropHint: 'یہاں فونٹ فائل (.ttf, .otf, .woff, .woff2) ڈراپ کریں یا ڈیوائس سے منتخب کریں۔',
    previewTextLabel: 'لائیو پیش نظارہ متن',
    presets: { arabic: 'عربی', english: 'انگریزی', mixed: 'ملا جلا', numbers: 'اعداد', pangram: 'مکمل جملہ' },
    fontSize: 'فونٹ سائز',
    lineHeight: 'لائن کی اونچائی',
    letterSpacing: 'حروف کا فاصلہ',
    fontWeight: 'وزن',
    italicToggle: 'ترچھا',
    rtlToggle: 'RTL سمت',
    metadataTitle: 'فونٹ میٹا ڈیٹا اور پیمائشیں',
    glyphSampleTitle: 'حروف اور گلف نمونہ',
    cssTitle: 'تیار @font-face CSS کوڈ',
    baseUrlLabel: 'ہوسٹنگ بنیادی پاتھ',
    inlineBase64: 'Base64 ڈیٹا URI کے بطور شامل کریں',
    copyCss: 'CSS کاپی کریں',
    copied: 'کاپی ہو گیا!',
    downloadCss: 'CSS ڈاؤن لوڈ کریں',
    localNote: 'فونٹ فائلیں 100٪ آپ کے براؤزر میں مقامی طور پر تجزیہ اور دکھائی جاتی ہیں۔',
    loadedStatus: 'فونٹ کامیابی سے لوڈ ہو گیا:',
    errorPrefix: 'فونٹ لوڈ کرنے میں ناکامی: ',
  },
};

const _PDF_TABLE_SPLITTER_UI_BASE: Record<Exclude<Language, 'ur'>, PdfTableSplitterUiStrings> = {
  ar: {
    heading: 'مُقسّم ومُستخرج الجداول من PDF إلى Excel',
    subheading: 'استخرج الجداول العربية والإنجليزية والأرقام من ملفات PDF النصية أو المصوّرة، قسّم كل صفحة إلى ورقة Excel مستقلة مع صف المجاميع التلقائي.',
    uploadBtn: 'اختر ملف PDF',
    loadSample: 'PDF مالي تجريبي (صفحتان)',
    emptyHint: 'ارفع ملف PDF يحتوي على جداول (عربي أو إنجليزي أو مصوّر) أو جرّب ملف المبيعات التجريبي.',
    gapSensitivity: 'حساسية فصل الأعمدة',
    firstRowHeader: 'اعتبار الصف الأول عناوين',
    splitByPage: 'تقسيم كل صفحة إلى ورقة Excel مستقلة',
    includeTotals: 'إضافة صف الإجماليات الرقمية (SUM)',
    reparseBtn: 'إعادة تحليل الجداول',
    pageTab: 'صفحة',
    rowsLabel: 'صفوف',
    colsLabel: 'أعمدة',
    numericColsLabel: 'أعمدة رقمية',
    addRow: '+ إضافة صف',
    exportXlsx: 'تصدير Excel (.xlsx)',
    exportCsv: 'تصدير CSV',
    parsing: 'جارٍ تحليل الجداول...',
    totalsRowLabel: 'الإجمالي',
    localNote: 'تُحلّل ملفات PDF وتُستعاد الجداول العربية عبر OCR المحلي وتُصدّر Excel محلياً 100% داخل متصفحك.',
    noTablesWarn: 'لم يُعثر على نص جدولي في طبقة PDF؛ جاري تشغيل الاستعادة البصرية بالمسح الضوئي (OCR).',
    ocrRecovering: 'تم اكتشاف ترميز خطوط عربي تالف (حروف يونانية/ToUnicode) أو صفحة مصوّرة — جارٍ استعادة الجدول بالعربية عبر OCR المحلي...',
    ocrRecoveredBanner: 'تم اكتشاف ترميز خطوط تالف داخل PDF (تظهر كحروف يونانية/رموز) واستعادة الجدول العربي بدقة عبر OCR المحلي — راجع الخلايا أو بدّل المصدر عند الحاجة.',
    ocrBtn: 'استعادة بالعربية عبر OCR محلي',
    switchToPdfLayer: 'التبديل إلى طبقة نص PDF',
    switchToOcrLayer: 'التبديل إلى جدول OCR المستعاد',
    tableDirLabel: 'اتجاه الأعمدة',
    dirAuto: 'تلقائي',
    dirRtl: 'عربي RTL',
    dirLtr: 'يسار-يمين LTR',
  },
  en: {
    heading: 'PDF Table Splitter & Extractor to Excel',
    subheading: 'Extract structured Arabic/English tables & numeric columns from text or scanned PDFs, split pages into Excel sheets, and auto-sum totals.',
    uploadBtn: 'Choose PDF File',
    loadSample: 'Load 2-Page Sample PDF',
    emptyHint: 'Upload a PDF containing tables (text or scanned), or launch our built-in 2-page financial ledger PDF.',
    gapSensitivity: 'Column Split Sensitivity',
    firstRowHeader: 'First row as headers',
    splitByPage: 'Split each PDF page into its own sheet',
    includeTotals: 'Append automatic numeric SUM row',
    reparseBtn: 'Re-parse Tables',
    pageTab: 'Page',
    rowsLabel: 'Rows',
    colsLabel: 'Cols',
    numericColsLabel: 'Numeric Cols',
    addRow: '+ Add Row',
    exportXlsx: 'Export Excel (.xlsx)',
    exportCsv: 'Export CSV',
    parsing: 'Parsing PDF tables...',
    totalsRowLabel: 'TOTAL',
    localNote: 'PDF parsing, local Arabic/English OCR recovery, and multi-sheet XLSX export run 100% locally in your browser.',
    noTablesWarn: 'No selectable table text detected (running local OCR recovery automatically).',
    ocrRecovering: 'Detected broken font CMap/Greek glyphs or scanned pages — recovering readable Arabic/English tables via local OCR...',
    ocrRecoveredBanner: 'Detected corrupt PDF font encoding (broken ToUnicode/Greek glyphs) and automatically recovered readable tables via local Arabic/English OCR.',
    ocrBtn: 'Recover Arabic via Local OCR',
    switchToPdfLayer: 'Switch to Raw PDF Layer',
    switchToOcrLayer: 'Switch to Recovered OCR',
    tableDirLabel: 'Direction',
    dirAuto: 'Auto',
    dirRtl: 'RTL',
    dirLtr: 'LTR',
  },
  es: { heading: 'Divisor y Extractor de Tablas PDF a Excel', subheading: 'Extrae tablas numéricas de PDF a hojas separadas de Excel con fila de totales SUM automática.', uploadBtn: 'Elegir PDF', loadSample: 'PDF ejemplo (2 págs)', emptyHint: 'Sube un PDF de texto o escaneado o usa el ejemplo.', gapSensitivity: 'Sensibilidad columnas', firstRowHeader: 'Primera fila encabezado', splitByPage: 'Una hoja por página', includeTotals: 'Añadir fila TOTAL (SUM)', reparseBtn: 'Reanalizar', pageTab: 'Página', rowsLabel: 'Filas', colsLabel: 'Cols', numericColsLabel: 'Numéricas', addRow: '+ Fila', exportXlsx: 'Exportar XLSX', exportCsv: 'Exportar CSV', parsing: 'Analizando...', totalsRowLabel: 'TOTAL', localNote: '100% local en el navegador.', noTablesWarn: 'Sin texto tabular; iniciando OCR local.', ocrRecovering: 'Detectada codificación dañada o escaneo — recuperando tabla con OCR local...', ocrRecoveredBanner: 'Se detectaron fuentes PDF dañadas y se recuperó la tabla automáticamente con OCR local (Árabe/Inglés).', ocrBtn: 'Recuperar con OCR local', switchToPdfLayer: 'Ver capa PDF', switchToOcrLayer: 'Ver tabla OCR', tableDirLabel: 'Dirección', dirAuto: 'Auto', dirRtl: 'RTL', dirLtr: 'LTR' },
  fr: { heading: 'Extracteur & Séparateur de Tableaux PDF vers Excel', subheading: 'Extrayez des tableaux PDF vers des feuilles Excel distinctes avec ligne de totaux SUM automatique.', uploadBtn: 'Choisir PDF', loadSample: 'PDF exemple (2 p.)', emptyHint: 'Importez un PDF texte ou scanné ou testez l’exemple.', gapSensitivity: 'Sensibilité colonnes', firstRowHeader: '1re ligne en-tête', splitByPage: 'Une feuille par page', includeTotals: 'Ajouter ligne TOTAL', reparseBtn: 'Réanalyser', pageTab: 'Page', rowsLabel: 'Lignes', colsLabel: 'Col.', numericColsLabel: 'Numériques', addRow: '+ Ligne', exportXlsx: 'Exporter XLSX', exportCsv: 'Exporter CSV', parsing: 'Analyse...', totalsRowLabel: 'TOTAL', localNote: '100% local dans votre navigateur.', noTablesWarn: 'Aucun texte détecté ; lancement de l’OCR local.', ocrRecovering: 'Encodage corrompu ou scan détecté — récupération OCR locale en cours...', ocrRecoveredBanner: 'Polices PDF corrompues détectées et tableau récupéré via OCR local (Arabe/Anglais).', ocrBtn: 'Récupérer via OCR local', switchToPdfLayer: 'Couche PDF', switchToOcrLayer: 'Couche OCR', tableDirLabel: 'Direction', dirAuto: 'Auto', dirRtl: 'RTL', dirLtr: 'LTR' },
  de: { heading: 'PDF-Tabellen-Splitter & Excel-Extraktor', subheading: 'Tabellen aus PDF-Dateien in getrennte Excel-Blätter samt automatischer SUM-Zeile extrahieren.', uploadBtn: 'PDF wählen', loadSample: 'Beispiel-PDF (2 S.)', emptyHint: 'PDF laden oder Beispiel starten.', gapSensitivity: 'Spaltenabstand', firstRowHeader: 'Erste Zeile Kopfzeile', splitByPage: 'Ein Blatt pro Seite', includeTotals: 'SUM-Summenzeile', reparseBtn: 'Neu analysieren', pageTab: 'Seite', rowsLabel: 'Zeilen', colsLabel: 'Spalten', numericColsLabel: 'Numerisch', addRow: '+ Zeile', exportXlsx: 'XLSX exportieren', exportCsv: 'CSV exportieren', parsing: 'Analysiere...', totalsRowLabel: 'GESAMT', localNote: '100% lokal im Browser.', noTablesWarn: 'Kein Tabellentext — lokales OCR startet.', ocrRecovering: 'Fehlerhafte Font-Kodierung/Scan erkannt — lokale OCR-Wiederherstellung läuft...', ocrRecoveredBanner: 'Defekte PDF-Schriftkodierung erkannt und Tabelle automatisch per lokalem OCR (AR/EN) wiederhergestellt.', ocrBtn: 'Per lokalem OCR wiederherstellen', switchToPdfLayer: 'PDF-Ebene', switchToOcrLayer: 'OCR-Ebene', tableDirLabel: 'Richtung', dirAuto: 'Auto', dirRtl: 'RTL', dirLtr: 'LTR' },
  it: { heading: 'Divisore ed Estrattore Tabelle PDF in Excel', subheading: 'Estrai tabelle da PDF in fogli Excel separati con riga totali SUM automatica.', uploadBtn: 'Scegli PDF', loadSample: 'PDF esempio (2 pag.)', emptyHint: 'Carica un PDF o prova l’esempio.', gapSensitivity: 'Sensibilità colonne', firstRowHeader: 'Prima riga intestazione', splitByPage: 'Un foglio per pagina', includeTotals: 'Aggiungi riga TOTALE', reparseBtn: 'Rianalizza', pageTab: 'Pagina', rowsLabel: 'Righe', colsLabel: 'Col.', numericColsLabel: 'Numeriche', addRow: '+ Riga', exportXlsx: 'Esporta XLSX', exportCsv: 'Esporta CSV', parsing: 'Analisi...', totalsRowLabel: 'TOTALE', localNote: '100% locale nel browser.', noTablesWarn: 'Nessun testo rilevato; avvio OCR locale.', ocrRecovering: 'Codifica font danneggiata o scansione — recupero OCR locale in corso...', ocrRecoveredBanner: 'Codifica font PDF danneggiata rilevata e tabella recuperata tramite OCR locale (Arabo/Inglese).', ocrBtn: 'Recupera con OCR locale', switchToPdfLayer: 'Livello PDF', switchToOcrLayer: 'Livello OCR', tableDirLabel: 'Direzione', dirAuto: 'Auto', dirRtl: 'RTL', dirLtr: 'LTR' },
  pt: { heading: 'Divisor e Extrator de Tabelas PDF para Excel', subheading: 'Extraia tabelas PDF em abas separadas do Excel com linha de totais SUM automática.', uploadBtn: 'Escolher PDF', loadSample: 'PDF exemplo (2 pág.)', emptyHint: 'Envie um PDF ou carregue o exemplo.', gapSensitivity: 'Sensibilidade colunas', firstRowHeader: 'Primeira linha cabeçalho', splitByPage: 'Uma aba por página', includeTotals: 'Adicionar linha TOTAL', reparseBtn: 'Reanalisar', pageTab: 'Página', rowsLabel: 'Linhas', colsLabel: 'Col.', numericColsLabel: 'Numéricas', addRow: '+ Linha', exportXlsx: 'Exportar XLSX', exportCsv: 'Exportar CSV', parsing: 'Analisando...', totalsRowLabel: 'TOTAL', localNote: '100% local no navegador.', noTablesWarn: 'Sem texto detectado; iniciando OCR local.', ocrRecovering: 'Codificação de fonte corrompida ou PDF digitalizado — recuperando via OCR local...', ocrRecoveredBanner: 'Codificação de fonte corrompida detectada e tabela recuperada via OCR local (Árabe/Inglês).', ocrBtn: 'Recuperar com OCR local', switchToPdfLayer: 'Camada PDF', switchToOcrLayer: 'Camada OCR', tableDirLabel: 'Direção', dirAuto: 'Auto', dirRtl: 'RTL', dirLtr: 'LTR' },
  ru: { heading: 'Разделитель и извлечение таблиц PDF в Excel', subheading: 'Извлекайте таблицы из PDF на отдельные листы Excel с автоматической строкой сумм SUM.', uploadBtn: 'Выбрать PDF', loadSample: 'Пример PDF (2 стр.)', emptyHint: 'Загрузите PDF или откройте пример.', gapSensitivity: 'Чувствительность колонок', firstRowHeader: 'Первая строка — шапка', splitByPage: 'Лист на каждую страницу', includeTotals: 'Добавить строку ИТОГО', reparseBtn: 'Переразобрать', pageTab: 'Стр.', rowsLabel: 'Строк', colsLabel: 'Колонок', numericColsLabel: 'Числовых', addRow: '+ Строка', exportXlsx: 'Экспорт XLSX', exportCsv: 'Экспорт CSV', parsing: 'Анализ...', totalsRowLabel: 'ИТОГО', localNote: '100% локально в браузере.', noTablesWarn: 'Текст не найден — запуск локального OCR.', ocrRecovering: 'Обнаружена битая кодировка или скан — восстановление таблицы через локальный OCR...', ocrRecoveredBanner: 'Обнаружена повреждённая кодировка шрифта PDF; таблица восстановлена локальным OCR (арабский/английский).', ocrBtn: 'Восстановить через OCR', switchToPdfLayer: 'Слой PDF', switchToOcrLayer: 'Слой OCR', tableDirLabel: 'Направление', dirAuto: 'Авто', dirRtl: 'RTL', dirLtr: 'LTR' },
  zh: { heading: 'PDF 表格拆分与提取转 Excel 工具', subheading: '从文本或扫描 PDF 提取结构化表格与数字列，支持按页拆分为多个 Excel 工作表并自动汇总。', uploadBtn: '选择 PDF 文件', loadSample: '加载 2 页示例 PDF', emptyHint: '请上传包含表格的 PDF 或加载内置示例。', gapSensitivity: '分列灵敏度', firstRowHeader: '首行作为表头', splitByPage: '每页拆分为独立工作表', includeTotals: '添加自动汇总行 (SUM)', reparseBtn: '重新识别', pageTab: '页', rowsLabel: '行', colsLabel: '列', numericColsLabel: '数字列', addRow: '+ 新增行', exportXlsx: '导出 Excel (.xlsx)', exportCsv: '导出 CSV', parsing: '正在解析...', totalsRowLabel: '合计', localNote: '100% 在浏览器本地解析并生成 XLSX。', noTablesWarn: '未检测到可选表格文字，正启动本地 OCR 识别。', ocrRecovering: '检测到字体编码异常/乱码或扫描页 — 正在通过本地 OCR 恢复阿语/英语表格...', ocrRecoveredBanner: '已检测到 PDF 字体编码损坏并通过本地阿语/英语 OCR 自动恢复准确表格。', ocrBtn: '本地 OCR 恢复', switchToPdfLayer: '切换为原始 PDF 层', switchToOcrLayer: '切换为 OCR 恢复层', tableDirLabel: '方向', dirAuto: '自动', dirRtl: 'RTL', dirLtr: 'LTR' },
  ja: { heading: 'PDF 表分割＆Excel 抽出ツール', subheading: 'PDF から表データを抽出し、ページ別シート分割と自動合計行付きで XLSX/CSV 出力。', uploadBtn: 'PDF 選択', loadSample: '2ページ例 PDF', emptyHint: '表を含む PDF を選ぶかサンプルを実行。', gapSensitivity: '列分割感度', firstRowHeader: '先頭行を見出しにする', splitByPage: 'ページごとにシート分割', includeTotals: '自動合計行 (SUM) 追加', reparseBtn: '再解析', pageTab: 'ページ', rowsLabel: '行', colsLabel: '列', numericColsLabel: '数値列', addRow: '+ 行追加', exportXlsx: 'XLSX 出力', exportCsv: 'CSV 出力', parsing: '解析中...', totalsRowLabel: '合計', localNote: '100% ブラウザ内でローカル処理。', noTablesWarn: 'テキスト層がないためローカル OCR を実行します。', ocrRecovering: '文字化け・破損フォントまたはスキャンを検出 — ローカル OCR で表を復元中...', ocrRecoveredBanner: 'PDF フォントの文字化けを検出し、ローカル OCR（アラビア語/英語）で表を自動復元しました。', ocrBtn: 'ローカル OCR で復元', switchToPdfLayer: 'PDF レイヤー', switchToOcrLayer: 'OCR 復元結果', tableDirLabel: '方向', dirAuto: '自動', dirRtl: 'RTL', dirLtr: 'LTR' },
  ko: { heading: 'PDF 표 분할 및 Excel 추출기', subheading: 'PDF에서 표를 추출해 페이지별 시트로 분할하고 자동 합계 행(SUM)과 함께 XLSX로 저장합니다.', uploadBtn: 'PDF 선택', loadSample: '2페이지 샘플 PDF', emptyHint: '표가 포함된 PDF를 업로드하거나 샘플을 불러오세요.', gapSensitivity: '열 분할 민감도', firstRowHeader: '첫 행을 헤더로 사용', splitByPage: '페이지별 시트 분할', includeTotals: '자동 합계 행 (SUM) 추가', reparseBtn: '다시 분석', pageTab: '페이지', rowsLabel: '행', colsLabel: '열', numericColsLabel: '숫자 열', addRow: '+ 행 추가', exportXlsx: 'XLSX 내보내기', exportCsv: 'CSV 내보내기', parsing: '분석 중...', totalsRowLabel: '합계', localNote: '100% 브라우저 로컬 처리.', noTablesWarn: '표 텍스트가 없어 로컬 OCR을 실행합니다.', ocrRecovering: '깨진 글꼴 인코딩 또는 스캔 페이지 감지 — 로컬 OCR로 표 복구 중...', ocrRecoveredBanner: '손상된 PDF 글꼴 인코딩을 감지하여 로컬 아랍어/영어 OCR로 표를 자동 복구했습니다.', ocrBtn: '로컬 OCR 복구', switchToPdfLayer: '원본 PDF 레이어', switchToOcrLayer: 'OCR 복구 레이어', tableDirLabel: '방향', dirAuto: '자동', dirRtl: 'RTL', dirLtr: 'LTR' },
  hi: { heading: 'PDF टेबल स्प्लिटर और Excel एक्सट्रैक्टर', subheading: 'PDF से टेबल निकालकर प्रत्येक पेज को अलग Excel शीट में बाँटें और स्वतः SUM पंक्ति जोड़ें।', uploadBtn: 'PDF चुनें', loadSample: '2-पेज सैंपल PDF', emptyHint: 'टेबल वाला PDF अपलोड करें या सैंपल आज़माएँ।', gapSensitivity: 'कॉलम संवेदनशीलता', firstRowHeader: 'पहली पंक्ति हेडर', splitByPage: 'हर पेज अलग शीट में', includeTotals: 'ऑटो SUM पंक्ति जोड़ें', reparseBtn: 'पुनः विश्लेषण', pageTab: 'पेज', rowsLabel: 'पंक्तियाँ', colsLabel: 'कॉलम', numericColsLabel: 'संख्यात्मक', addRow: '+ पंक्ति', exportXlsx: 'XLSX एक्सपोर्ट', exportCsv: 'CSV एक्सपोर्ट', parsing: 'विश्लेषण...', totalsRowLabel: 'कुल', localNote: '100% लोकल ब्राउज़र प्रोसेसिंग।', noTablesWarn: 'टेक्स्ट लेयर नहीं मिली; लोकल OCR चल रहा है।', ocrRecovering: 'खराब फ़ॉन्ट एन्कोडिंग या स्कैन मिला — लोकल OCR से टेबल पुनर्प्राप्त हो रही है...', ocrRecoveredBanner: 'खराब PDF फ़ॉन्ट एन्कोडिंग मिली और लोकल अरबी/अंग्रेज़ी OCR द्वारा टेबल सटीक रूप से पुनर्प्राप्त की गई।', ocrBtn: 'लोकल OCR से सुधारें', switchToPdfLayer: 'PDF लेयर', switchToOcrLayer: 'OCR लेयर', tableDirLabel: 'दिशा', dirAuto: 'ऑटो', dirRtl: 'RTL', dirLtr: 'LTR' },
  bn: { heading: 'PDF টেবিল স্প্লিটার ও Excel এক্সট্রাক্টর', subheading: 'PDF থেকে টেবিল আলাদা করে প্রতি পৃষ্ঠাকে পৃথক Excel শিট ও স্বয়ংক্রিয় SUM সারিসহ সেভ করুন।', uploadBtn: 'PDF নির্বাচন করুন', loadSample: '২-পৃষ্ঠা নমুনা PDF', emptyHint: 'টেবিলযুক্ত PDF আপলোড করুন বা নমুনা লোড করুন।', gapSensitivity: 'কলাম সংবেদনশীলতা', firstRowHeader: 'প্রথম সারি হেডার', splitByPage: 'প্রতি পৃষ্ঠা আলাদা শিট', includeTotals: 'স্বয়ংক্রিয় SUM সারি', reparseBtn: 'পুনরায় বিশ্লেষণ', pageTab: 'পৃষ্ঠা', rowsLabel: 'সারি', colsLabel: 'কলাম', numericColsLabel: 'সংখ্যা কলাম', addRow: '+ সারি', exportXlsx: 'XLSX এক্সপোর্ট', exportCsv: 'CSV এক্সপোর্ট', parsing: 'বিশ্লেষণ হচ্ছে...', totalsRowLabel: 'মোট', localNote: '১০০% লোকালি ব্রাউজারে চলে।', noTablesWarn: 'টেক্সট পাওয়া যায়নি; লোকাল OCR চলছে।', ocrRecovering: 'ক্ষতিগ্রস্ত ফন্ট এনকোডিং বা স্ক্যান শনাক্ত — লোকাল OCR দিয়ে টেবিল পুনরুদ্ধার হচ্ছে...', ocrRecoveredBanner: 'ক্ষতিগ্রস্ত PDF ফন্ট এনকোডিং শনাক্ত করে লোকাল আরবি/ইংরেজি OCR-এর মাধ্যমে টেবিল পুনরুদ্ধার করা হয়েছে।', ocrBtn: 'লোকাল OCR পুনরুদ্ধার', switchToPdfLayer: 'PDF লেয়ার', switchToOcrLayer: 'OCR লেয়ার', tableDirLabel: 'দিক', dirAuto: 'অটো', dirRtl: 'RTL', dirLtr: 'LTR' },
  tr: { heading: 'PDF Tablo Ayırıcı ve Excel Çıkarıcı', subheading: 'PDF’lerden tabloları çıkarıp sayfa bazlı Excel sekmelerine otomatik SUM satırıyla aktarın.', uploadBtn: 'PDF seç', loadSample: '2 sayfalık örnek PDF', emptyHint: 'Tablo içeren PDF yükleyin veya örneği açın.', gapSensitivity: 'Sütun hassasiyeti', firstRowHeader: 'İlk satır başlık', splitByPage: 'Her sayfa ayrı sayfa', includeTotals: 'Otomatik SUM satırı', reparseBtn: 'Yeniden ayrıştır', pageTab: 'Sayfa', rowsLabel: 'Satır', colsLabel: 'Sütun', numericColsLabel: 'Sayısal', addRow: '+ Satır', exportXlsx: 'XLSX İndir', exportCsv: 'CSV İndir', parsing: 'Ayrıştırılıyor...', totalsRowLabel: 'TOPLAM', localNote: '%100 yerel tarayıcı işlemi.', noTablesWarn: 'Metin bulunamadı; yerel OCR başlatılıyor.', ocrRecovering: 'Bozuk yazı tipi kodlaması veya tarama algılandı — yerel OCR ile tablo kurtarılıyor...', ocrRecoveredBanner: 'Bozuk PDF yazı tipi kodlaması algılandı ve tablo yerel Arapça/İngilizce OCR ile otomatik kurtarıldı.', ocrBtn: 'Yerel OCR ile Kurtar', switchToPdfLayer: 'PDF Katmanı', switchToOcrLayer: 'OCR Katmanı', tableDirLabel: 'Yön', dirAuto: 'Oto', dirRtl: 'RTL', dirLtr: 'LTR' },
  id: { heading: 'Pemisah & Ekstraktor Tabel PDF ke Excel', subheading: 'Ekstrak tabel dari PDF teks atau pindaian ke lembar Excel terpisah lengkap dengan baris total SUM otomatis.', uploadBtn: 'Pilih PDF', loadSample: 'Contoh PDF 2 hal.', emptyHint: 'Unggah PDF berisi tabel atau buka contoh.', gapSensitivity: 'Sensitivitas kolom', firstRowHeader: 'Baris pertama header', splitByPage: 'Pisah per halaman sheet', includeTotals: 'Tambah baris TOTAL (SUM)', reparseBtn: 'Ulangi analisis', pageTab: 'Halaman', rowsLabel: 'Baris', colsLabel: 'Kolom', numericColsLabel: 'Numerik', addRow: '+ Baris', exportXlsx: 'Ekspor XLSX', exportCsv: 'Ekspor CSV', parsing: 'Menganalisis...', totalsRowLabel: 'TOTAL', localNote: '100% lokal di browser.', noTablesWarn: 'Teks tabel tidak ditemukan; menjalankan OCR lokal.', ocrRecovering: 'Encoding font rusak atau halaman pindaian terdeteksi — memulihkan tabel lewat OCR lokal...', ocrRecoveredBanner: 'Encoding font PDF rusak terdeteksi dan tabel dipulihkan otomatis lewat OCR lokal (Arab/Inggris).', ocrBtn: 'Pulihkan via OCR Lokal', switchToPdfLayer: 'Lapisan PDF', switchToOcrLayer: 'Lapisan OCR', tableDirLabel: 'Arah', dirAuto: 'Oto', dirRtl: 'RTL', dirLtr: 'LTR' },
};
export const PDF_TABLE_SPLITTER_UI: Record<Language, PdfTableSplitterUiStrings> = {
  ..._PDF_TABLE_SPLITTER_UI_BASE,
  ur: {
    heading: 'PDF ٹیبل اسپلٹر اور ایکسل ایکسٹریکٹر',
    subheading: 'ٹیکسٹ یا اسکین شدہ PDF سے عربی/انگریزی جدول اور عددی کالم نکالیں، صفحات کو الگ الگ ایکسل شیٹس میں تقسیم کریں اور خودکار مجموعہ حاصل کریں۔',
    uploadBtn: 'PDF فائل منتخب کریں',
    loadSample: '2 صفحات کی نمونہ PDF لوڈ کریں',
    emptyHint: 'جدول پر مشتمل PDF اپ لوڈ کریں یا ہمارا بلٹ ان 2 صفحات کا مالیاتی نمونہ کھولیں۔',
    gapSensitivity: 'کالم تقسیم کی حساسیت',
    firstRowHeader: 'پہلی قطار بطور ہیڈرز',
    splitByPage: 'ہر PDF صفحے کو الگ شیٹ میں تقسیم کریں',
    includeTotals: 'خودکار عددی مجموعہ قطار شامل کریں',
    reparseBtn: 'جدول دوبارہ پڑھیں',
    pageTab: 'صفحہ',
    rowsLabel: 'قطاریں',
    colsLabel: 'کالمز',
    numericColsLabel: 'عددی کالمز',
    addRow: '+ قطار شامل کریں',
    exportXlsx: 'ایکسل ایکسپورٹ کریں (.xlsx)',
    exportCsv: 'CSV ایکسپورٹ کریں',
    parsing: 'PDF جدول پڑھے جا رہے ہیں...',
    totalsRowLabel: 'کل مجموعہ',
    localNote: 'PDF تجزیہ، مقامی عربی/انگریزی OCR بحالی اور ملٹی شیٹ XLSX ایکسپورٹ 100٪ آپ کے براؤزر میں ہوتا ہے۔',
    noTablesWarn: 'منتخب کرنے کے قابل جدول متن نہیں ملا؛ مقامی OCR بحالی خودکار طور پر شروع ہو رہی ہے۔',
    ocrRecovering: 'خراب PDF فونٹ انکوڈنگ (یونانی حروف/ToUnicode) یا اسکین شدہ صفحہ ملا — مقامی OCR کے ذریعے جدول بحال کی جا رہی ہے...',
    ocrRecoveredBanner: 'خراب PDF فونٹ انکوڈنگ کی نشاندہی ہوئی اور مقامی عربی/انگریزی OCR کے ذریعے جدول درست طور پر بحال کر لی گئی۔',
    ocrBtn: 'مقامی OCR سے بحال کریں',
    switchToPdfLayer: 'PDF ٹیکسٹ لیئر دیکھیں',
    switchToOcrLayer: 'OCR بحال شدہ جدول دیکھیں',
    tableDirLabel: 'سمت',
    dirAuto: 'خودکار',
    dirRtl: 'دائیں سے بائیں RTL',
    dirLtr: 'بائیں سے دائیں LTR',
  },
};

// ── 13 Non-AR/EN SEO FAQ Maps for all 4 Stage 4 Tools ─────────────────────────
function mkFaqs(arr: Array<[string, string]>): Stage4FaqItem[] {
  return arr.map(([question, answer]) => ({ question, answer }));
}

export const EXCEL_CHART_FAQS_BY_LANG: Partial<Record<Language, Stage4FaqItem[]>> = {
  es: mkFaqs([['¿Qué gráficos soporta?', 'Barras verticales, horizontales, líneas, área y anillo (donut).'], ['¿Puedo exportar en SVG vectorial?', 'Sí, exporta tanto PNG HD como SVG escalable.'], ['¿Se suben mis archivos Excel?', 'No, todo ocurre 100% en tu navegador.']]),
  fr: mkFaqs([['Quels types de graphiques ?', 'Barres, horizontal, courbes, aires et anneau.'], ['Export vectoriel SVG ?', 'Oui, export PNG HD et SVG vectoriel inclus.'], ['Mes fichiers restent-ils privés ?', 'Oui, 100% local sans upload.']]),
  de: mkFaqs([['Welche Diagrammtypen gibt es?', 'Säulen, Balken, Linien, Fläche und Donut.'], ['Gibt es SVG-Export?', 'Ja, HD-PNG und Vektor-SVG sind verfügbar.'], ['Werden Tabellen hochgeladen?', 'Nein, alles läuft 100% lokal im Browser.']]),
  it: mkFaqs([['Quali grafici sono supportati?', 'Barre, orizzontale, linee, area e ciambella.'], ['Posso esportare in SVG?', 'Sì, sia PNG HD sia SVG vettoriale.'], ['I file restano privati?', 'Sì, elaborazione locale al 100%.']]),
  pt: mkFaqs([['Quais gráficos estão disponíveis?', 'Barras, horizontal, linhas, área e rosca.'], ['Suporta exportação SVG?', 'Sim, exporte PNG HD e SVG vetorial.'], ['Meus arquivos são enviados?', 'Não, tudo é local no navegador.']]),
  ru: mkFaqs([['Какие графики поддерживаются?', 'Столбцы, горизонтальные, линии, области и кольцевые диаграммы.'], ['Есть ли экспорт в SVG?', 'Да, доступны HD PNG и векторный SVG.'], ['Загружаются ли файлы на сервер?', 'Нет, всё выполняется локально.']]),
  zh: mkFaqs([['支持哪些图表类型？', '支持柱状图、条形图、折线图、面积图和环形图。'], ['是否支持导出矢量 SVG？', '支持高清 PNG 与无限缩放 SVG 导出。'], ['Excel 数据会上传吗？', '不会，全程在本地浏览器处理。']]),
  ja: mkFaqs([['対応グラフは？', '縦棒・横棒・折れ線・面・ドーナツグラフ。'], ['SVG 出力できますか？', 'はい、HD PNG と SVG の両方を保存可能。'], ['データは送信されますか？', 'いいえ、100% ローカル処理です。']]),
  ko: mkFaqs([['지원 차트 종류는?', '막대, 가로막대, 선, 영역, 도넛 차트.'], ['SVG 저장이 가능한가요?', '네, HD PNG와 벡터 SVG를 지원합니다.'], ['파일이 서버로 전송되나요?', '아니요, 100% 브라우저 로컬 처리입니다.']]),
  hi: mkFaqs([['कौन से चार्ट उपलब्ध हैं?', 'बार, क्षैतिज बार, लाइन, एरिया और डोनट चार्ट।'], ['क्या SVG एक्सपोर्ट मिलता है?', 'हाँ, HD PNG और वेक्टर SVG दोनों।'], ['क्या डेटा अपलोड होता है?', 'नहीं, सब कुछ लोकली चलता है।']]),
  bn: mkFaqs([['কোন চার্টগুলো রয়েছে?', 'বার, আনুভূমিক বার, লাইন, এরিয়া ও ডোনাট চার্ট।'], ['SVG এক্সপোর্ট করা যায়?', 'হ্যাঁ, HD PNG ও ভেক্টর SVG উভয়ই।'], ['ফাইল কি সার্ভারে যায়?', 'না, ১০০% ব্রাউজারে চলে।']]),
  tr: mkFaqs([['Hangi grafikler var?', 'Sütun, yatay, çizgi, alan ve halka grafikler.'], ['SVG çıktısı alabilir miyim?', 'Evet, HD PNG ve vektör SVG desteklenir.'], ['Dosyalar yüklenir mi?', 'Hayır, %100 yerel çalışır.']]),
  id: mkFaqs([['Jenis grafik apa saja?', 'Batang, horizontal, garis, area, dan donat.'], ['Bisa ekspor SVG vektor?', 'Ya, mendukung HD PNG dan SVG.'], ['Apakah data diunggah?', 'Tidak, semua diproses lokal di browser.']]),
  ur: mkFaqs([['کون سے چارٹ دستیاب ہیں؟', 'بار، افقی بار، لائن، ایریا اور ڈونٹ چارٹس۔'], ['کیا ویکٹر SVG برآمد ہوتا ہے؟', 'جی ہاں، HD PNG اور SVG دونوں دستیاب ہیں۔'], ['کیا ڈیٹا اپ لوڈ ہوتا ہے؟', 'نہیں، سب کچھ آپ کے براؤزر میں مقامی طور پر چلتا ہے۔']]),
};

export const TABLE_BUILDER_FAQS_BY_LANG: Partial<Record<Language, Stage4FaqItem[]>> = {
  es: mkFaqs([['¿A qué formatos convierte?', 'Markdown, HTML, CSV, JSON, ASCII y tablas Unicode.'], ['¿Puedo importar desde Excel?', 'Sí, importa .xlsx y .csv directamente.'], ['¿Funciona sin servidor?', 'Sí, 100% local en tu navegador.']]),
  fr: mkFaqs([['Quels formats sont générés ?', 'Markdown, HTML, CSV, JSON, ASCII et Unicode.'], ['Import Excel possible ?', 'Oui, fichiers .xlsx et .csv pris en charge.'], ['Traitement local ?', 'Oui, 100% dans le navigateur.']]),
  de: mkFaqs([['Welche Formate werden erzeugt?', 'Markdown, HTML, CSV, JSON, ASCII und Unicode.'], ['Excel-Import enthalten?', 'Ja, .xlsx und .csv direkt importieren.'], ['Läuft es lokal?', 'Ja, 100% im Browser.']]),
  it: mkFaqs([['Quali formati genera?', 'Markdown, HTML, CSV, JSON, ASCII e Unicode.'], ['Supporta import Excel?', 'Sì, file .xlsx e .csv diretti.'], ['È locale al 100%?', 'Sì, nel browser.']]),
  pt: mkFaqs([['Quais formatos são gerados?', 'Markdown, HTML, CSV, JSON, ASCII e Unicode.'], ['Importa Excel?', 'Sim, arquivos .xlsx e .csv direto.'], ['É 100% local?', 'Sim, no navegador.']]),
  ru: mkFaqs([['Какие форматы доступны?', 'Markdown, HTML, CSV, JSON, ASCII и Unicode.'], ['Есть импорт из Excel?', 'Да, поддержка .xlsx и .csv.'], ['Работает локально?', 'Да, 100% в браузере.']]),
  zh: mkFaqs([['支持哪些表格格式？', '支持 Markdown、HTML、CSV、JSON、ASCII 与 Unicode 字符表。'], ['可以直接导入 Excel 吗？', '可以，支持直接导入 .xlsx 和 .csv。'], ['是否本地处理？', '是的，100% 浏览器本地完成。']]),
  ja: mkFaqs([['対応出力形式は？', 'Markdown・HTML・CSV・JSON・ASCII・Unicode。'], ['Excel 読込可能？', 'はい、.xlsx と .csv に対応。'], ['ローカル処理？', 'はい、ブラウザ内で完結します。']]),
  ko: mkFaqs([['어떤 형식으로 변환되나요?', 'Markdown, HTML, CSV, JSON, ASCII, Unicode.'], ['Excel 불러오기 지원?', '네, .xlsx 및 .csv 지원.'], ['로컬 작동하나요?', '네, 100% 브라우저에서 실행됩니다.']]),
  hi: mkFaqs([['कौन से फ़ॉर्मेट मिलते हैं?', 'Markdown, HTML, CSV, JSON, ASCII और Unicode।'], ['क्या Excel इम्पोर्ट है?', 'हाँ, .xlsx व .csv सीधे लोड करें।'], ['क्या यह लोकल है?', 'हाँ, 100% ब्राउज़र में चलता है।']]),
  bn: mkFaqs([['কোন ফরম্যাটে রূপান্তর হয়?', 'Markdown, HTML, CSV, JSON, ASCII ও Unicode।'], ['Excel ইমপোর্ট আছে?', 'হ্যাঁ, .xlsx ও .csv সমর্থিত।'], ['এটি কি লোকাল?', 'হ্যাঁ, ১০০% ব্রাউজারে চলে।']]),
  tr: mkFaqs([['Hangi formatlara dönüştürür?', 'Markdown, HTML, CSV, JSON, ASCII ve Unicode.'], ['Excel içe aktarılır mı?', 'Evet, .xlsx ve .csv desteklenir.'], ['Yerel mi çalışır?', 'Evet, %100 tarayıcıda.']]),
  id: mkFaqs([['Format apa saja?', 'Markdown, HTML, CSV, JSON, ASCII, dan Unicode.'], ['Bisa impor Excel?', 'Ya, mendukung .xlsx dan .csv.'], ['Apakah lokal?', 'Ya, 100% di browser.']]),
  ur: mkFaqs([['کون سے فارمیٹس دستیاب ہیں؟', 'Markdown، HTML، CSV، JSON، ASCII اور Unicode۔'], ['کیا Excel درآمد ہو سکتا ہے؟', 'جی ہاں، .xlsx اور .csv کی مکمل سہولت ہے۔'], ['کیا یہ 100٪ لوکل ہے؟', 'جی ہاں، تمام عمل براؤزر میں ہوتا ہے۔']]),
};

export const FONT_INSPECTOR_FAQS_BY_LANG: Partial<Record<Language, Stage4FaqItem[]>> = {
  es: mkFaqs([['¿Qué formatos de fuente admite?', 'TTF, OTF, WOFF y WOFF2 localmente.'], ['¿Genera código @font-face?', 'Sí, listo para copiar con ruta o Base64.'], ['¿Se suben mis fuentes?', 'Nunca, 100% en el navegador.']]),
  fr: mkFaqs([['Formats pris en charge ?', 'TTF, OTF, WOFF et WOFF2 en local.'], ['Code @font-face généré ?', 'Oui, prêt à copier (URL ou Base64).'], ['Polices confidentielles ?', 'Oui, aucun envoi serveur.']]),
  de: mkFaqs([['Welche Font-Formate?', 'TTF, OTF, WOFF und WOFF2 lokal.'], ['Mit @font-face CSS?', 'Ja, als Pfad oder Base64 Data-URI.'], ['Bleiben Dateien privat?', 'Ja, 100% im Browser.']]),
  it: mkFaqs([['Formati supportati?', 'TTF, OTF, WOFF e WOFF2 in locale.'], ['Genera @font-face?', 'Sì, con percorso o Base64.'], ['File caricati online?', 'No, 100% locale.']]),
  pt: mkFaqs([['Quais formatos aceita?', 'TTF, OTF, WOFF e WOFF2 localmente.'], ['Gera @font-face CSS?', 'Sim, com caminho ou Base64.'], ['Privacidade total?', 'Sim, sem uploads.']]),
  ru: mkFaqs([['Какие форматы шрифтов?', 'TTF, OTF, WOFF и WOFF2 локально.'], ['Генерирует @font-face?', 'Да, с URL или Base64.'], ['Файлы не загружаются?', 'Да, всё в браузере.']]),
  zh: mkFaqs([['支持哪些字体格式？', '本地支持 TTF、OTF、WOFF 和 WOFF2。'], ['自动生成 @font-face 吗？', '是的，支持路径模式或 Base64 内嵌。'], ['字体会上传吗？', '不会，全程本地加载预览。']]),
  ja: mkFaqs([['対応形式は？', 'TTF・OTF・WOFF・WOFF2。'], ['@font-face を生成？', 'はい、URL 形式と Base64 に対応。'], ['安全ですか？', '100% ブラウザ内で動作します。']]),
  ko: mkFaqs([['지원 폰트 형식은?', 'TTF, OTF, WOFF, WOFF2.'], ['@font-face CSS 생성?', '네, 경로 및 Base64 지원.'], ['업로드가 되나요?', '아니요, 100% 로컬입니다.']]),
  hi: mkFaqs([['कौन से फ़ॉर्मेट?', 'TTF, OTF, WOFF और WOFF2।'], ['क्या @font-face CSS बनता है?', 'हाँ, URL या Base64 के साथ।'], ['क्या यह सुरक्षित है?', 'हाँ, 100% लोकल।']]),
  bn: mkFaqs([['কোন ফরম্যাট চলে?', 'TTF, OTF, WOFF ও WOFF2।'], ['@font-face কোড পাওয়া যায়?', 'হ্যাঁ, URL বা Base64 সহ।'], ['ফাইল আপলোড হয়?', 'না, ১০০% লোকাল।']]),
  tr: mkFaqs([['Hangi font formatları?', 'TTF, OTF, WOFF ve WOFF2.'], ['@font-face CSS üretir mi?', 'Evet, yol veya Base64 ile.'], ['Yerel mi çalışır?', 'Evet, %100 tarayıcıda.']]),
  id: mkFaqs([['Format font apa saja?', 'TTF, OTF, WOFF, dan WOFF2.'], ['Membuat @font-face CSS?', 'Ya, dengan URL atau Base64.'], ['Apakah aman?', 'Ya, 100% lokal di browser.']]),
  ur: mkFaqs([['کون سے فونٹ فارمیٹس چلتے ہیں؟', 'TTF، OTF، WOFF اور WOFF2۔'], ['کیا @font-face CSS تیار ہوتا ہے؟', 'جی ہاں، URL یا Base64 کے ساتھ۔'], ['کیا یہ محفوظ ہے؟', 'جی ہاں، 100٪ براؤزر میں مقامی طور پر کام کرتا ہے۔']]),
};

export const PDF_TABLE_SPLITTER_FAQS_BY_LANG: Partial<Record<Language, Stage4FaqItem[]>> = {
  es: mkFaqs([['¿Divide cada página en una hoja Excel?', 'Sí, activa la opción Una hoja por página.'], ['¿Calcula totales automáticamente?', 'Sí, detecta columnas numéricas y añade fila SUM.'], ['¿Mis PDF permanecen privados?', 'Totalmente, 100% local en tu navegador.']]),
  fr: mkFaqs([['Une feuille Excel par page ?', 'Oui, chaque page peut être exportée dans son propre onglet.'], ['Totaux automatiques ?', 'Oui, détection numérique avec ligne SUM.'], ['Confidentialité ?', '100% local dans le navigateur.']]),
  de: mkFaqs([['Pro PDF-Seite ein Blatt?', 'Ja, einfach die Option aktivieren.'], ['Automatische Summen?', 'Ja, numerische Spalten erhalten eine SUM-Zeile.'], ['Lokal & privat?', 'Ja, 100% im Browser.']]),
  it: mkFaqs([['Un foglio per pagina?', 'Sì, esporta ogni pagina PDF su un foglio Excel dedicato.'], ['Totali automatici?', 'Sì, con riga SUM automatica.'], ['Privacy garantita?', 'Sì, elaborazione locale al 100%.']]),
  pt: mkFaqs([['Uma aba Excel por página?', 'Sim, divide automaticamente por página PDF.'], ['Soma automática?', 'Sim, detecta números e gera linha SUM.'], ['Totalmente local?', 'Sim, 100% no navegador.']]),
  ru: mkFaqs([['Лист на каждую страницу?', 'Да, можно разбить страницы PDF по отдельным листам XLSX.'], ['Автосумма?', 'Да, добавляется строка SUM для числовых столбцов.'], ['Локально?', 'Да, 100% в браузере.']]),
  zh: mkFaqs([['能把每页拆成单独 Excel 表吗？', '可以，勾选按页拆分即可生成多工作表 XLSX。'], ['自动计算合计数吗？', '是的，自动识别数字列并添加 SUM 汇总行。'], ['是否上传 PDF？', '不会，100% 浏览器本地处理。']]),
  ja: mkFaqs([['ページ別にシート分割可能？', 'はい、ページごとに別シートへ出力できます。'], ['合計行を自動追加？', 'はい、数値列を検出して SUM 行を追加します。'], ['ローカル処理？', 'はい、ブラウザ内で完結します。']]),
  ko: mkFaqs([['페이지별 시트 분할 지원?', '네, 각 PDF 페이지를 별도 시트로 저장합니다.'], ['자동 합계 지원?', '네, 숫자 열을 인식해 SUM 행을 추가합니다.'], ['업로드 없이 처리?', '네, 100% 로컬 처리입니다.']]),
  hi: mkFaqs([['हर पेज अलग शीट में?', 'हाँ, हर PDF पेज को अलग Excel शीट में निकालें।'], ['ऑटो SUM रो मिलती है?', 'हाँ, संख्यात्मक कॉलम स्वतः जुड़ते हैं।'], ['क्या फ़ाइल लोकल रहती है?', 'हाँ, 100% ब्राउज़र में।']]),
  bn: mkFaqs([['প্রতি পৃষ্ঠা আলাদা শিট?', 'হ্যাঁ, প্রতিটি PDF পৃষ্ঠা আলাদা Excel শিটে যায়।'], ['স্বয়ংক্রিয় SUM সারি?', 'হ্যাঁ, সংখ্যার কলামে মোট যোগ হয়।'], ['সম্পূর্ণ লোকাল?', 'হ্যাঁ, ১০০% ব্রাউজারে।']]),
  tr: mkFaqs([['Her sayfa ayrı Excel sekmesi mi?', 'Evet, sayfa bazlı ayırma desteklenir.'], ['Otomatik SUM satırı?', 'Evet, sayısal sütunlar için eklenir.'], ['Yerel işlem mi?', 'Evet, %100 tarayıcıda.']]),
  id: mkFaqs([['Pisah sheet per halaman PDF?', 'Ya, setiap halaman bisa menjadi sheet Excel terpisah.'], ['Hitung total otomatis?', 'Ya, baris SUM ditambahkan untuk kolom angka.'], ['100% lokal?', 'Ya, tanpa unggah file.']]),
  ur: mkFaqs([['کیا ہر PDF صفحہ الگ شیٹ بن سکتا ہے؟', 'جی ہاں، ہر صفحہ الگ Excel شیٹ کے طور پر محفوظ ہوتا ہے۔'], ['کیا خودکار مجموعہ ملتا ہے؟', 'جی ہاں، عددی کالموں کے لیے خودکار SUM قطار شامل کی جاتی ہے۔'], ['کیا یہ 100٪ لوکل ہے؟', 'جی ہاں، بغیر کسی فائل اپ لوڈ کے۔']]),
};
