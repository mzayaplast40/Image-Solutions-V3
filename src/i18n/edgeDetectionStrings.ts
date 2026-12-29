import type { Language } from '../types/tools.ts';

export interface EdgeFaqItem {
  question: string;
  answer: string;
}

export interface EdgeDetectionUiStrings {
  heading: string;
  subheading: string;
  uploadBtn: string;
  loadSample: string;
  dropHint: string;
  methodLabel: string;
  methods: {
    canny: string;
    xdog: string;
    log: string;
    gradient: string;
  };
  operatorLabel: string;
  blurSigma: string;
  autoThreshold: string;
  lowThreshold: string;
  highThreshold: string;
  lineStrength: string;
  shadingPct: string;
  sharpness: string;
  logThreshold: string;
  gradientThreshold: string;
  removeShortEdges: string;
  minEdgeLength: string;
  detectColorEdges: string;
  thickness: string;
  colorStyleLabel: string;
  styles: {
    'black-on-white': string;
    'white-on-black': string;
    'original-color': string;
    rainbow: string;
    transparent: string;
    custom: string;
  };
  edgeColorLabel: string;
  bgColorLabel: string;
  viewSplit: string;
  viewAfter: string;
  viewBefore: string;
  downloadPng: string;
  downloadSvg: string;
  exportingSvg: string;
  dimensionsStat: string;
  edgeRatioStat: string;
  timeStat: string;
  localNote: string;
  compareTitle: string;
  compareCols: [string, string, string];
  compareRows: Array<[string, string, string]>;
  processingLabel: string;
}

const _EDGE_DETECTION_UI_BASE: Record<Exclude<Language, 'ur'>, EdgeDetectionUiStrings> = {
  ar: {
    heading: 'اكتشاف الحواف وتحويل الصور إلى رسم خطي',
    subheading: 'حوّل أي صورة إلى رسم خطي دقيق أو متجهات SVG للقص بالليزر وصفحات التلوين عبر Canny وXDoG وLoG وGradient — محلياً 100%.',
    uploadBtn: 'اختر صورة',
    loadSample: 'معاينة نموذج',
    dropHint: 'اسحب صورة (PNG / JPG / WebP) أو اضغط للتحميل — لا تغادر الصورة جهازك أبداً.',
    methodLabel: 'خوارزمية كشف الحواف',
    methods: {
      canny: 'Canny',
      xdog: 'XDoG رسم خطي',
      log: 'LoG مغلق',
      gradient: 'Gradient تدرج',
    },
    operatorLabel: 'المؤثر الرياضي (Operator)',
    blurSigma: 'التنعيم لإزالة التشويش (Blur Sigma)',
    autoThreshold: 'ضبط تلقائي ذكي للعتبتين',
    lowThreshold: 'العتبة الدنيا (Low)',
    highThreshold: 'العتبة العليا (High)',
    lineStrength: 'قوة الخط (Line Strength)',
    shadingPct: 'التظليل الكوميدي (Shading %)',
    sharpness: 'الحدة (Sharpness)',
    logThreshold: 'عتبة العبور الصفري (LoG)',
    gradientThreshold: 'عتبة الشدة (Threshold)',
    removeShortEdges: 'إزالة الحواف القصيرة والنقاط الصغيرة',
    minEdgeLength: 'أقل طول للحافة (px)',
    detectColorEdges: 'كشف حواف الألوان (RGB)',
    thickness: 'سُمك الخط (Thickness px)',
    colorStyleLabel: 'نمط الألوان والخلفية',
    styles: {
      'black-on-white': 'أسود على أبيض (تلوين)',
      'white-on-black': 'أبيض على أسود',
      'original-color': 'ألوان الصورة الأصلية',
      rainbow: 'قوس قزح (Rainbow)',
      transparent: 'شفاف (ليزر/طباعة)',
      custom: 'ألوان مخصصة',
    },
    edgeColorLabel: 'لون الحافة',
    bgColorLabel: 'لون الخلفية',
    viewSplit: 'مقارنة Before / After',
    viewAfter: 'النتيجة',
    viewBefore: 'الأصل',
    downloadPng: 'تنزيل PNG عالي الدقة',
    downloadSvg: 'تصدير SVG متجهي (ليزر)',
    exportingSvg: 'جارٍ تتبّع المسارات...',
    dimensionsStat: 'الأبعاد',
    edgeRatioStat: 'نسبة الحواف',
    timeStat: 'الزمن',
    localNote: 'تُنفّذ جميع الخوارزميات الرياضية وتتبّع المسارات المتجهية SVG محلياً 100% داخل متصفحك.',
    compareTitle: 'مقارنة سريعة بين طرق اكتشاف الحواف',
    compareCols: ['الخوارزمية', 'شكل الخطوط', 'أفضل استخدام'],
    compareRows: [
      ['Canny', 'رفيعة ونظيفة ومتصلة', 'التتبع المتجهي SVG والقص بالليزر'],
      ['XDoG', 'رسم يدوي بالحبر والرصاص مع تظليل', 'صفحات التلوين والرسوم الكوميدية'],
      ['LoG', 'حواف مغلقة حول الكتل والأشكال', 'استخلاص المحيط الكلي للشكل'],
      ['Gradient', 'حواف ناعمة متدرجة (Sobel/Scharr...)', 'الفحص التقني وتوضيح التباين'],
    ],
    processingLabel: 'جارٍ المعالجة...',
  },
  en: {
    heading: 'Edge Detection & Line Art Studio',
    subheading: 'Convert any photo into crisp line art or laser-ready Vector SVG using Canny, XDoG, LoG & Gradient Magnitude — 100% local.',
    uploadBtn: 'Choose Image',
    loadSample: 'Load Sample',
    dropHint: 'Drop a PNG, JPG, or WebP image here — processing stays 100% inside your browser.',
    methodLabel: 'Detection Method',
    methods: {
      canny: 'Canny',
      xdog: 'XDoG Line Art',
      log: 'LoG Contours',
      gradient: 'Gradient',
    },
    operatorLabel: 'Gradient Operator',
    blurSigma: 'Denoise Blur Sigma',
    autoThreshold: 'Smart Auto Thresholds',
    lowThreshold: 'Low Threshold',
    highThreshold: 'High Threshold',
    lineStrength: 'Line Strength',
    shadingPct: 'Comic Shading %',
    sharpness: 'Sharpness',
    logThreshold: 'LoG Zero-Crossing Threshold',
    gradientThreshold: 'Magnitude Threshold',
    removeShortEdges: 'Remove Short Edges (Denoise Specks)',
    minEdgeLength: 'Min Edge Length (px)',
    detectColorEdges: 'Detect Color Edges (RGB)',
    thickness: 'Line Thickness (px)',
    colorStyleLabel: 'Color & Canvas Style',
    styles: {
      'black-on-white': 'Black on White (Coloring)',
      'white-on-black': 'White on Black',
      'original-color': 'Original Photo Colors',
      rainbow: 'Rainbow Orientation',
      transparent: 'Transparent (Laser/Print)',
      custom: 'Custom Colors',
    },
    edgeColorLabel: 'Edge Color',
    bgColorLabel: 'Background',
    viewSplit: 'Before / After Split',
    viewAfter: 'Line Art',
    viewBefore: 'Original',
    downloadPng: 'Download HD PNG',
    downloadSvg: 'Export Vector SVG (Laser)',
    exportingSvg: 'Tracing vector paths...',
    dimensionsStat: 'Dimensions',
    edgeRatioStat: 'Edge Coverage',
    timeStat: 'Time',
    localNote: 'All edge math and SVG vector path tracing run 100% locally in your browser with zero uploads.',
    compareTitle: 'Algorithm Comparison Guide',
    compareCols: ['Algorithm', 'Line Character', 'Best Use Case'],
    compareRows: [
      ['Canny', 'Thin, crisp & connected', 'Laser cutting, plotters & SVG tracing'],
      ['XDoG', 'Hand-drawn ink/pencil with shading', 'Coloring pages & comic illustrations'],
      ['LoG', 'Closed loops around shapes', 'Full silhouette & contour extraction'],
      ['Gradient', 'Smooth tonal edges (Sobel/Scharr...)', 'Technical analysis & soft contrast'],
    ],
    processingLabel: 'Processing...',
  },
  es: { heading: 'Detección de Bordes y Arte Lineal', subheading: 'Convierte fotos en arte lineal y SVG vectorial con Canny, XDoG, LoG y Gradiente 100% local.', uploadBtn: 'Elegir imagen', loadSample: 'Cargar ejemplo', dropHint: 'Arrastra PNG, JPG o WebP aquí.', methodLabel: 'Método de detección', methods: { canny: 'Canny', xdog: 'XDoG Lineal', log: 'LoG Cerrado', gradient: 'Gradiente' }, operatorLabel: 'Operador', blurSigma: 'Desenfoque sigma', autoThreshold: 'Umbral automático', lowThreshold: 'Umbral bajo', highThreshold: 'Umbral alto', lineStrength: 'Fuerza de línea', shadingPct: 'Sombreado %', sharpness: 'Nitidez', logThreshold: 'Umbral LoG', gradientThreshold: 'Umbral magnitud', removeShortEdges: 'Quitar bordes cortos', minEdgeLength: 'Longitud mín. (px)', detectColorEdges: 'Detectar bordes de color', thickness: 'Grosor (px)', colorStyleLabel: 'Estilo de color', styles: { 'black-on-white': 'Negro / Blanco', 'white-on-black': 'Blanco / Negro', 'original-color': 'Color original', rainbow: 'Arcoíris', transparent: 'Transparente (Láser)', custom: 'Personalizado' }, edgeColorLabel: 'Color borde', bgColorLabel: 'Fondo', viewSplit: 'Dividir Antes/Después', viewAfter: 'Resultado', viewBefore: 'Original', downloadPng: 'Descargar PNG HD', downloadSvg: 'Exportar SVG Láser', exportingSvg: 'Trazando SVG…', dimensionsStat: 'Dimensiones', edgeRatioStat: 'Bordes %', timeStat: 'Tiempo', localNote: 'Procesamiento 100% local en tu navegador.', compareTitle: 'Comparativa de algoritmos', compareCols: ['Algoritmo', 'Estilo de trazo', 'Uso ideal'], compareRows: [['Canny', 'Fino y continuo', 'Corte láser y SVG'], ['XDoG', 'Tinta/lápiz con sombreado', 'Páginas para colorear'], ['LoG', 'Contornos cerrados', 'Siluetas de objetos'], ['Gradiente', 'Suave degradado', 'Análisis técnico']], processingLabel: 'Procesando…' },
  fr: { heading: 'Détection de Contours & Dessin au Trait', subheading: 'Transformez vos photos en dessin au trait ou SVG vectoriel via Canny, XDoG, LoG et Gradient en local.', uploadBtn: 'Choisir image', loadSample: 'Exemple', dropHint: 'Déposez une image PNG, JPG ou WebP.', methodLabel: 'Méthode', methods: { canny: 'Canny', xdog: 'XDoG Trait', log: 'LoG Fermé', gradient: 'Gradient' }, operatorLabel: 'Opérateur', blurSigma: 'Flou sigma', autoThreshold: 'Seuils auto', lowThreshold: 'Seuil bas', highThreshold: 'Seuil haut', lineStrength: 'Force du trait', shadingPct: 'Ombrage %', sharpness: 'Netteté', logThreshold: 'Seuil LoG', gradientThreshold: 'Seuil gradient', removeShortEdges: 'Supprimer petits traits', minEdgeLength: 'Longueur min. (px)', detectColorEdges: 'Contours couleur (RGB)', thickness: 'Épaisseur (px)', colorStyleLabel: 'Style couleur', styles: { 'black-on-white': 'Noir / Blanc', 'white-on-black': 'Blanc / Noir', 'original-color': 'Couleurs origine', rainbow: 'Arc-en-ciel', transparent: 'Transparent (Laser)', custom: 'Personnalisé' }, edgeColorLabel: 'Couleur trait', bgColorLabel: 'Fond', viewSplit: 'Avant / Après', viewAfter: 'Résultat', viewBefore: 'Original', downloadPng: 'Télécharger PNG HD', downloadSvg: 'Exporter SVG Laser', exportingSvg: 'Vectorisation…', dimensionsStat: 'Dimensions', edgeRatioStat: 'Contours %', timeStat: 'Temps', localNote: '100% local sans envoi de fichier.', compareTitle: 'Comparaison des méthodes', compareCols: ['Algorithme', 'Rendu', 'Meilleur usage'], compareRows: [['Canny', 'Fins et continus', 'Découpe laser & SVG'], ['XDoG', 'Crayon/encre ombré', 'Coloriage & BD'], ['LoG', 'Contours fermés', 'Silhouettes'], ['Gradient', 'Progressif doux', 'Contraste technique']], processingLabel: 'Traitement…' },
  de: { heading: 'Kantenerkennung & Linienkunst-Studio', subheading: 'Fotos lokal mit Canny, XDoG, LoG & Gradient in saubere Linienzeichnungen und Laser-SVG verwandeln.', uploadBtn: 'Bild wählen', loadSample: 'Beispiel laden', dropHint: 'PNG, JPG oder WebP hier ablegen.', methodLabel: 'Erkennungsmethode', methods: { canny: 'Canny', xdog: 'XDoG Zeichnung', log: 'LoG Geschlossen', gradient: 'Gradient' }, operatorLabel: 'Operator', blurSigma: 'Weichzeichner Sigma', autoThreshold: 'Auto-Schwellen', lowThreshold: 'Untere Schwelle', highThreshold: 'Obere Schwelle', lineStrength: 'Linienstärke', shadingPct: 'Schattierung %', sharpness: 'Schärfe', logThreshold: 'LoG-Schwelle', gradientThreshold: 'Gradient-Schwelle', removeShortEdges: 'Kurze Kanten entfernen', minEdgeLength: 'Mindestlänge (px)', detectColorEdges: 'Farbkanten erkennen', thickness: 'Dicke (px)', colorStyleLabel: 'Farbstil', styles: { 'black-on-white': 'Schwarz / Weiß', 'white-on-black': 'Weiß / Schwarz', 'original-color': 'Originalfarben', rainbow: 'Regenbogen', transparent: 'Transparent (Laser)', custom: 'Eigene Farben' }, edgeColorLabel: 'Kantenfarbe', bgColorLabel: 'Hintergrund', viewSplit: 'Vorher / Nachher', viewAfter: 'Ergebnis', viewBefore: 'Original', downloadPng: 'HD-PNG laden', downloadSvg: 'Laser-SVG exportieren', exportingSvg: 'Pfade erstellen...', dimensionsStat: 'Größe', edgeRatioStat: 'Kanten %', timeStat: 'Zeit', localNote: '100% lokal im Browser ohne Upload.', compareTitle: 'Algorithmen im Vergleich', compareCols: ['Methode', 'Liniencharakter', 'Ideal für'], compareRows: [['Canny', 'Fein & verbunden', 'Laser & SVG-Plotter'], ['XDoG', 'Tinte/Bleistift mit Schatten', 'Malvorlagen & Comics'], ['LoG', 'Geschlossene Umrisse', 'Objektkonturen'], ['Gradient', 'Weiche Übergänge', 'Technische Analyse']], processingLabel: 'Verarbeite...' },
  it: { heading: 'Rilevamento Bordi e Arte Lineare', subheading: 'Trasforma foto in disegni al tratto e SVG vettoriali con Canny, XDoG, LoG e Gradiente al 100% locale.', uploadBtn: 'Scegli immagine', loadSample: 'Esempio', dropHint: 'Trascina qui PNG, JPG o WebP.', methodLabel: 'Metodo', methods: { canny: 'Canny', xdog: 'XDoG Tratto', log: 'LoG Chiuso', gradient: 'Gradiente' }, operatorLabel: 'Operatore', blurSigma: 'Sfocatura sigma', autoThreshold: 'Soglie auto', lowThreshold: 'Soglia bassa', highThreshold: 'Soglia alta', lineStrength: 'Forza linea', shadingPct: 'Ombreggiatura %', sharpness: 'Nitidezza', logThreshold: 'Soglia LoG', gradientThreshold: 'Soglia gradiente', removeShortEdges: 'Rimuovi bordi corti', minEdgeLength: 'Lunghezza min. (px)', detectColorEdges: 'Bordi a colori (RGB)', thickness: 'Spessore (px)', colorStyleLabel: 'Stile colore', styles: { 'black-on-white': 'Nero / Bianco', 'white-on-black': 'Bianco / Nero', 'original-color': 'Colori originali', rainbow: 'Arcobaleno', transparent: 'Trasparente (Laser)', custom: 'Personalizzato' }, edgeColorLabel: 'Colore bordo', bgColorLabel: 'Sfondo', viewSplit: 'Prima / Dopo', viewAfter: 'Risultato', viewBefore: 'Originale', downloadPng: 'Scarica PNG HD', downloadSvg: 'Esporta SVG Laser', exportingSvg: 'Tracciamento…', dimensionsStat: 'Dimensioni', edgeRatioStat: 'Bordi %', timeStat: 'Tempo', localNote: '100% locale nel browser.', compareTitle: 'Confronto algoritmi', compareCols: ['Algoritmo', 'Tipo di tratto', 'Uso migliore'], compareRows: [['Canny', 'Sottile e continuo', 'Taglio laser e SVG'], ['XDoG', 'Inchiostro/matita ombreggiato', 'Pagine da colorare'], ['LoG', 'Forme chiuse', 'Silhouette'], ['Gradiente', 'Sfumatura morbida', 'Analisi tecnica']], processingLabel: 'Elaborazione…' },
  pt: { heading: 'Detecção de Bordas e Arte Linear', subheading: 'Converta fotos em desenho linear e SVG vetorial com Canny, XDoG, LoG e Gradiente 100% local.', uploadBtn: 'Escolher imagem', loadSample: 'Exemplo', dropHint: 'Arraste PNG, JPG ou WebP aqui.', methodLabel: 'Método', methods: { canny: 'Canny', xdog: 'XDoG Linear', log: 'LoG Fechado', gradient: 'Gradiente' }, operatorLabel: 'Operador', blurSigma: 'Desfoque Sigma', autoThreshold: 'Limiares auto', lowThreshold: 'Limiar baixo', highThreshold: 'Limiar alto', lineStrength: 'Força da linha', shadingPct: 'Sombreado %', sharpness: 'Nitidez', logThreshold: 'Limiar LoG', gradientThreshold: 'Limiar gradiente', removeShortEdges: 'Remover bordas curtas', minEdgeLength: 'Tamanho mín. (px)', detectColorEdges: 'Bordas coloridas (RGB)', thickness: 'Espessura (px)', colorStyleLabel: 'Estilo de cor', styles: { 'black-on-white': 'Preto / Branco', 'white-on-black': 'Branco / Preto', 'original-color': 'Cores originais', rainbow: 'Arco-íris', transparent: 'Transparente (Laser)', custom: 'Personalizado' }, edgeColorLabel: 'Cor da borda', bgColorLabel: 'Fundo', viewSplit: 'Antes / Depois', viewAfter: 'Resultado', viewBefore: 'Original', downloadPng: 'Baixar PNG HD', downloadSvg: 'Exportar SVG Laser', exportingSvg: 'Vetorizando...', dimensionsStat: 'Dimensões', edgeRatioStat: 'Bordas %', timeStat: 'Tempo', localNote: '100% local no navegador.', compareTitle: 'Comparativo de métodos', compareCols: ['Algoritmo', 'Traço', 'Melhor uso'], compareRows: [['Canny', 'Fino e contínuo', 'Corte laser e SVG'], ['XDoG', 'Tinta/lápis com sombra', 'Páginas de colorir'], ['LoG', 'Contornos fechados', 'Silhuetas'], ['Gradiente', 'Suave degradê', 'Análise técnica']], processingLabel: 'Processando...' },
  ru: { heading: 'Выделение границ и штриховой графики', subheading: 'Преобразуйте фото в чистую графику и векторный SVG (Canny, XDoG, LoG, градиент) на 100% локально.', uploadBtn: 'Выбрать фото', loadSample: 'Пример', dropHint: 'Перетащите PNG, JPG или WebP.', methodLabel: 'Метод', methods: { canny: 'Canny', xdog: 'XDoG Рисунок', log: 'LoG Контуры', gradient: 'Градиент' }, operatorLabel: 'Оператор', blurSigma: 'Размытие (сигма)', autoThreshold: 'Автопороги', lowThreshold: 'Нижний порог', highThreshold: 'Верхний порог', lineStrength: 'Сила линии', shadingPct: 'Тени %', sharpness: 'Резкость', logThreshold: 'Порог LoG', gradientThreshold: 'Порог градиента', removeShortEdges: 'Удалять короткие линии', minEdgeLength: 'Мин. длина (px)', detectColorEdges: 'Цветные границы (RGB)', thickness: 'Толщина (px)', colorStyleLabel: 'Стиль цвета', styles: { 'black-on-white': 'Чёрный / Белый', 'white-on-black': 'Белый / Чёрный', 'original-color': 'Цвета оригинала', rainbow: 'Радуга', transparent: 'Прозрачный (Лазер)', custom: 'Свой цвет' }, edgeColorLabel: 'Цвет линий', bgColorLabel: 'Фон', viewSplit: 'До / После', viewAfter: 'Результат', viewBefore: 'Оригинал', downloadPng: 'Скачать HD PNG', downloadSvg: 'Экспорт SVG (Лазер)', exportingSvg: 'Трассировка...', dimensionsStat: 'Размер', edgeRatioStat: 'Границы %', timeStat: 'Время', localNote: '100% локально в браузере.', compareTitle: 'Сравнение алгоритмов', compareCols: ['Метод', 'Характер линий', 'Применение'], compareRows: [['Canny', 'Тонкие и связные', 'Лазерная резка и SVG'], ['XDoG', 'Тушь/карандаш с тенями', 'Раскраски и комиксы'], ['LoG', 'Замкнутые контуры', 'Силуэты'], ['Градиент', 'Плавный контраст', 'Технический анализ']], processingLabel: 'Обработка...' },
  zh: { heading: '边缘检测与线稿艺术工作室', subheading: '使用 Canny、XDoG、LoG 与梯度算子将照片转为高清线稿与激光雕刻矢量 SVG，100% 本地运行。', uploadBtn: '选择图片', loadSample: '加载示例', dropHint: '拖放 PNG、JPG 或 WebP 到此处，全程不上传。', methodLabel: '检测算法', methods: { canny: 'Canny 细线', xdog: 'XDoG 线稿', log: 'LoG 闭合轮廓', gradient: 'Gradient 梯度' }, operatorLabel: '梯度算子', blurSigma: '去噪模糊 Sigma', autoThreshold: '智能自动双阈值', lowThreshold: '低阈值', highThreshold: '高阈值', lineStrength: '线条力度', shadingPct: '漫画阴影 %', sharpness: '锐度', logThreshold: 'LoG 阈值', gradientThreshold: '梯度阈值', removeShortEdges: '移除短小杂边', minEdgeLength: '最短边长 (px)', detectColorEdges: '彩色边缘检测 (RGB)', thickness: '线宽 (px)', colorStyleLabel: '配色与背景', styles: { 'black-on-white': '白底黑线 (涂色)', 'white-on-black': '黑底白线', 'original-color': '原图色彩', rainbow: '彩虹渐变', transparent: '透明背景 (激光/印刷)', custom: '自定义配色' }, edgeColorLabel: '线条颜色', bgColorLabel: '背景颜色', viewSplit: '前后对比', viewAfter: '线稿效果', viewBefore: '原图', downloadPng: '下载高清 PNG', downloadSvg: '导出矢量 SVG (激光)', exportingSvg: '正在矢量化...', dimensionsStat: '尺寸', edgeRatioStat: '边缘占比', timeStat: '耗时', localNote: '全部算法与 SVG 路径追踪均在浏览器本地完成。', compareTitle: '算法对比说明', compareCols: ['算法', '线条特征', '适用场景'], compareRows: [['Canny', '纤细清晰且连续', '激光切割与 SVG 描边'], ['XDoG', '钢笔/铅笔手绘带阴影', '填色书与漫画线稿'], ['LoG', '闭合形状外轮廓', '主体轮廓提取'], ['Gradient', '平滑渐变边缘', '图像分析与对比度']], processingLabel: '处理中...' },
  ja: { heading: 'エッジ検出＆線画スタジオ', subheading: 'Canny・XDoG・LoG・勾配で写真を鮮明な線画とレーザー彫刻用 SVG に変換（100% ローカル）。', uploadBtn: '画像を選択', loadSample: 'サンプル読込', dropHint: 'PNG・JPG・WebP をドロップしてください。', methodLabel: '検出アルゴリズム', methods: { canny: 'Canny', xdog: 'XDoG 線画', log: 'LoG 閉曲線', gradient: '勾配' }, operatorLabel: 'オペレータ', blurSigma: 'ぼかし Sigma', autoThreshold: '自動しきい値', lowThreshold: '下限しきい値', highThreshold: '上限しきい値', lineStrength: '線の強さ', shadingPct: '陰影 %', sharpness: 'シャープさ', logThreshold: 'LoG しきい値', gradientThreshold: '勾配しきい値', removeShortEdges: '短いノイズ線を除去', minEdgeLength: '最小長（px）', detectColorEdges: 'カラーエッジ検出', thickness: '線の太さ（px）', colorStyleLabel: 'カラースタイル', styles: { 'black-on-white': '白地に黒（塗り絵）', 'white-on-black': '黒地に白', 'original-color': '元の色', rainbow: 'レインボー', transparent: '透過（レーザー）', custom: 'カスタム' }, edgeColorLabel: '線の色', bgColorLabel: '背景色', viewSplit: '比較スライダー', viewAfter: '線画', viewBefore: '元画像', downloadPng: 'HD PNG 保存', downloadSvg: 'SVG 出力（レーザー）', exportingSvg: 'パス生成中…', dimensionsStat: 'サイズ', edgeRatioStat: 'エッジ率', timeStat: '時間', localNote: '100% ブラウザ内でローカル処理されます。', compareTitle: 'アルゴリズム比較', compareCols: ['手法', '線の特徴', 'おすすめ用途'], compareRows: [['Canny', '細く滑らかで連続', 'レーザー加工・SVG'], ['XDoG', '手描き風・陰影対応', '塗り絵・コミック'], ['LoG', '閉じた輪郭', '形状抽出'], ['勾配', '柔らかな階調', '解析用途']], processingLabel: '処理中…' },
  ko: { heading: '엣지 검출 및 라인아트 스튜디오', subheading: 'Canny, XDoG, LoG, 기울기로 사진을 선명한 선화와 레이저용 벡터 SVG로 변환하세요 (100% 로컬).', uploadBtn: '이미지 선택', loadSample: '샘플 불러오기', dropHint: 'PNG, JPG, WebP 이미지를 올려놓으세요.', methodLabel: '검출 알고리즘', methods: { canny: 'Canny', xdog: 'XDoG 선화', log: 'LoG 폐곡선', gradient: '기울기' }, operatorLabel: '연산자', blurSigma: '블러 시그마', autoThreshold: '자동 임계값', lowThreshold: '낮은 임계값', highThreshold: '높은 임계값', lineStrength: '선 강도', shadingPct: '명암 %', sharpness: '선명도', logThreshold: 'LoG 임계값', gradientThreshold: '기울기 임계값', removeShortEdges: '짧은 노이즈 제거', minEdgeLength: '최소 길이 (px)', detectColorEdges: '컬러 엣지 검출', thickness: '선 두께 (px)', colorStyleLabel: '색상 스타일', styles: { 'black-on-white': '흰 배경/검은 선', 'white-on-black': '검은 배경/흰 선', 'original-color': '원본 색상', rainbow: '무지개', transparent: '투명 (레이저)', custom: '사용자 지정' }, edgeColorLabel: '선 색상', bgColorLabel: '배경', viewSplit: '전/후 비교', viewAfter: '결과', viewBefore: '원본', downloadPng: 'HD PNG 저장', downloadSvg: '레이저 SVG 저장', exportingSvg: '벡터 변환 중…', dimensionsStat: '크기', edgeRatioStat: '엣지 비율', timeStat: '시간', localNote: '업로드 없이 브라우저에서 100% 처리됩니다.', compareTitle: '알고리즘 비교', compareCols: ['알고리즘', '선 특징', '추천 용도'], compareRows: [['Canny', '얇고 연결된 선', '레이저 커팅·SVG'], ['XDoG', '손그림·명암 효과', '컬러링북·만화'], ['LoG', '닫힌 윤곽선', '외곽 추출'], ['기울기', '부드러운 명암', '기술 분석']], processingLabel: '처리 중…' },
  hi: { heading: 'एज डिटेक्शन और लाइन आर्ट स्टूडियो', subheading: 'Canny, XDoG, LoG व Gradient से फ़ोटो को लाइन आर्ट और लेज़र-रेडी SVG में 100% लोकल बदलें।', uploadBtn: 'इमेज चुनें', loadSample: 'सैंपल लोड', dropHint: 'PNG, JPG या WebP यहाँ ड्रॉप करें।', methodLabel: 'डिटेक्शन विधि', methods: { canny: 'Canny', xdog: 'XDoG लाइन आर्ट', log: 'LoG क्लोज़्ड', gradient: 'Gradient' }, operatorLabel: 'ऑपरेटर', blurSigma: 'ब्लर Sigma', autoThreshold: 'ऑटो थ्रेशोल्ड', lowThreshold: 'लो थ्रेशोल्ड', highThreshold: 'हाई थ्रेशोल्ड', lineStrength: 'लाइन स्ट्रेंथ', shadingPct: 'शेडिंग %', sharpness: 'शार्पनेस', logThreshold: 'LoG थ्रेशोल्ड', gradientThreshold: 'ग्रेडिएंट थ्रेशोल्ड', removeShortEdges: 'छोटे किनारे हटाएँ', minEdgeLength: 'न्यूनतम लंबाई (px)', detectColorEdges: 'रंगीन किनारे (RGB)', thickness: 'मोटाई (px)', colorStyleLabel: 'रंग शैली', styles: { 'black-on-white': 'सफ़ेद पर काला', 'white-on-black': 'काले पर सफ़ेद', 'original-color': 'मूल रंग', rainbow: 'इंद्रधनुष', transparent: 'पारदर्शी (लेज़र)', custom: 'कस्टम' }, edgeColorLabel: 'किनारे का रंग', bgColorLabel: 'बैकग्राउंड', viewSplit: 'पहले / बाद में', viewAfter: 'परिणाम', viewBefore: 'मूल', downloadPng: 'HD PNG डाउनलोड', downloadSvg: 'SVG एक्सपोर्ट (लेज़र)', exportingSvg: 'पाथ बन रहे हैं...', dimensionsStat: 'आयाम', edgeRatioStat: 'किनारे %', timeStat: 'समय', localNote: 'सभी गणना 100% आपके ब्राउज़र में लोकली होती है।', compareTitle: 'एल्गोरिदम तुलना', compareCols: ['विधि', 'रेखा प्रकार', 'सर्वश्रेष्ठ उपयोग'], compareRows: [['Canny', 'पतली और साफ़', 'लेज़र कट व SVG'], ['XDoG', 'स्केच व शेडिंग', 'कलरिंग पेज'], ['LoG', 'बंद आकार', 'आउटलाइन'], ['Gradient', 'नरम ढाल', 'तकनीकी जाँच']], processingLabel: 'प्रोसेसिंग...' },
  bn: { heading: 'এজ ডিটেকশন ও লাইন আর্ট স্টুডিও', subheading: 'Canny, XDoG, LoG ও Gradient দিয়ে ছবিকে নিখুঁত লাইন আর্ট ও লেজার-রেডি SVG-তে ১০০% লোকালি বদলান।', uploadBtn: 'ছবি নির্বাচন', loadSample: 'নমুনা লোড', dropHint: 'PNG, JPG বা WebP ছবি এখানে ড্রপ করুন।', methodLabel: 'পদ্ধতি', methods: { canny: 'Canny', xdog: 'XDoG লাইন আর্ট', log: 'LoG বদ্ধ', gradient: 'Gradient' }, operatorLabel: 'অপারেটর', blurSigma: 'ব্লার Sigma', autoThreshold: 'অটো থ্রেশহোল্ড', lowThreshold: 'নিম্ন থ্রেশহোল্ড', highThreshold: 'উচ্চ থ্রেশহোল্ড', lineStrength: 'রেখার শক্তি', shadingPct: 'শেডিং %', sharpness: 'শার্পনেস', logThreshold: 'LoG থ্রেশহোল্ড', gradientThreshold: 'গ্রেডিয়েন্ট থ্রেশহোল্ড', removeShortEdges: 'ছোট দাগ মুছুন', minEdgeLength: 'সর্বনিম্ন দৈর্ঘ্য (px)', detectColorEdges: 'রঙিন এজ (RGB)', thickness: 'পুরুত্ব (px)', colorStyleLabel: 'রঙের ধরন', styles: { 'black-on-white': 'সাদায় কালো', 'white-on-black': 'কালোয় সাদা', 'original-color': 'মূল রঙ', rainbow: 'রংধনু', transparent: 'স্বচ্ছ (লেজার)', custom: 'কাস্টম' }, edgeColorLabel: 'এজ রঙ', bgColorLabel: 'ব্যাকগ্রাউন্ড', viewSplit: 'আগে / পরে', viewAfter: 'ফলাফল', viewBefore: 'মূল', downloadPng: 'HD PNG ডাউনলোড', downloadSvg: 'SVG এক্সপোর্ট (লেজার)', exportingSvg: 'পাথ তৈরি হচ্ছে...', dimensionsStat: 'আকার', edgeRatioStat: 'এজ %', timeStat: 'সময়', localNote: 'সব প্রসেসিং ১০০% আপনার ব্রাউজারে হয়।', compareTitle: 'অ্যালগরিদম তুলনা', compareCols: ['পদ্ধতি', 'রেখার ধরন', 'সেরা ব্যবহার'], compareRows: [['Canny', 'চিকন ও পরিষ্কার', 'লেজার ও SVG'], ['XDoG', 'হাতে আঁকা ও শেড', 'কালারিং পেজ'], ['LoG', 'বদ্ধ সীমারেখা', 'আকৃতি পৃথকীকরণ'], ['Gradient', 'নরম গ্রেডিয়েন্ট', 'বিশ্লেষণ']], processingLabel: 'প্রক্রিয়াকরণ...' },
  tr: { heading: 'Kenar Algılama ve Çizgi Sanat Stüdyosu', subheading: 'Canny, XDoG, LoG ve Gradient ile fotoğrafları net çizgi sanata ve lazer uyumlu vektör SVG’ye %100 yerel dönüştürün.', uploadBtn: 'Görsel seç', loadSample: 'Örnek yükle', dropHint: 'PNG, JPG veya WebP görsel bırakın.', methodLabel: 'Algılama yöntemi', methods: { canny: 'Canny', xdog: 'XDoG Çizim', log: 'LoG Kapalı', gradient: 'Gradient' }, operatorLabel: 'Operatör', blurSigma: 'Bulanıklık Sigma', autoThreshold: 'Akıllı oto eşik', lowThreshold: 'Alt eşik', highThreshold: 'Üst eşik', lineStrength: 'Çizgi gücü', shadingPct: 'Gölgelendirme %', sharpness: 'Keskinlik', logThreshold: 'LoG eşiği', gradientThreshold: 'Gradyan eşiği', removeShortEdges: 'Kısa kenarları temizle', minEdgeLength: 'Min. uzunluk (px)', detectColorEdges: 'Renk kenarları (RGB)', thickness: 'Kalınlık (px)', colorStyleLabel: 'Renk stili', styles: { 'black-on-white': 'Beyazda Siyah', 'white-on-black': 'Siyahta Beyaz', 'original-color': 'Orijinal renk', rainbow: 'Gökkuşağı', transparent: 'Şeffaf (Lazer)', custom: 'Özel' }, edgeColorLabel: 'Çizgi rengi', bgColorLabel: 'Arka plan', viewSplit: 'Önce / Sonra', viewAfter: 'Sonuç', viewBefore: 'Orijinal', downloadPng: 'HD PNG İndir', downloadSvg: 'Lazer SVG İndir', exportingSvg: 'Vektörleniyor...', dimensionsStat: 'Boyut', edgeRatioStat: 'Kenar %', timeStat: 'Süre', localNote: '%100 yerel tarayıcı işlemi.', compareTitle: 'Algoritma karşılaştırması', compareCols: ['Yöntem', 'Çizgi yapısı', 'En iyi kullanım'], compareRows: [['Canny', 'İnce ve kesintisiz', 'Lazer kesim & SVG'], ['XDoG', 'Karakalem/mürekkep gölge', 'Boyama sayfaları'], ['LoG', 'Kapalı konturlar', 'Dış hat çıkarımı'], ['Gradient', 'Yumuşak geçişli', 'Teknik analiz']], processingLabel: 'İşleniyor...' },
  id: { heading: 'Studio Deteksi Tepi & Line Art', subheading: 'Ubah foto menjadi garis seni presisi dan SVG vektor siap laser dengan Canny, XDoG, LoG & Gradient 100% lokal.', uploadBtn: 'Pilih gambar', loadSample: 'Muat contoh', dropHint: 'Seret file PNG, JPG, atau WebP ke sini.', methodLabel: 'Metode deteksi', methods: { canny: 'Canny', xdog: 'XDoG Line Art', log: 'LoG Tertutup', gradient: 'Gradient' }, operatorLabel: 'Operator', blurSigma: 'Blur Sigma', autoThreshold: 'Ambang otomatis', lowThreshold: 'Ambang bawah', highThreshold: 'Ambang atas', lineStrength: 'Kekuatan garis', shadingPct: 'Arsir komik %', sharpness: 'Ketajaman', logThreshold: 'Ambang LoG', gradientThreshold: 'Ambang gradien', removeShortEdges: 'Hapus tepi pendek', minEdgeLength: 'Panjang min. (px)', detectColorEdges: 'Deteksi tepi warna', thickness: 'Ketebalan (px)', colorStyleLabel: 'Gaya warna', styles: { 'black-on-white': 'Hitam di Putih', 'white-on-black': 'Putih di Hitam', 'original-color': 'Warna asli', rainbow: 'Pelangi', transparent: 'Transparan (Laser)', custom: 'Kustom' }, edgeColorLabel: 'Warna garis', bgColorLabel: 'Latar belakang', viewSplit: 'Sebelum / Sesudah', viewAfter: 'Hasil', viewBefore: 'Asli', downloadPng: 'Unduh PNG HD', downloadSvg: 'Ekspor SVG Laser', exportingSvg: 'Melacak vektor...', dimensionsStat: 'Dimensi', edgeRatioStat: 'Rasio tepi', timeStat: 'Waktu', localNote: '100% lokal di browser tanpa unggah.', compareTitle: 'Perbandingan algoritma', compareCols: ['Algoritma', 'Karakter garis', 'Cocok untuk'], compareRows: [['Canny', 'Tipis & tersambung', 'Laser cutting & SVG'], ['XDoG', 'Sketsa tinta berbayang', 'Halaman mewarnai'], ['LoG', 'Garis luar tertutup', 'Ekstraksi siluet'], ['Gradient', 'Gradasi halus', 'Analisis teknis']], processingLabel: 'Memproses...' },
};
export const EDGE_DETECTION_UI: Record<Language, EdgeDetectionUiStrings> = {
  ..._EDGE_DETECTION_UI_BASE,
  ur: {
    heading: 'کناروں کی شناخت اور لائن آرٹ اسٹوڈیو',
    subheading: 'Canny، XDoG، LoG اور گریڈینٹ میگنی ٹیوڈ کی مدد سے کسی بھی تصویر کو واضح لائن آرٹ یا لیزر کے لیے تیار ویکٹر SVG میں تبدیل کریں — 100٪ لوکل۔',
    uploadBtn: 'تصویر منتخب کریں',
    loadSample: 'نمونہ لوڈ کریں',
    dropHint: 'یہاں PNG، JPG، یا WebP تصویر ڈراپ کریں — تمام عمل 100٪ آپ کے براؤزر میں ہوتا ہے۔',
    methodLabel: 'شناخت کا طریقہ',
    methods: {
      canny: 'کینی (Canny)',
      xdog: 'XDoG لائن آرٹ',
      log: 'LoG خاکے',
      gradient: 'گریڈینٹ',
    },
    operatorLabel: 'گریڈینٹ آپریٹر',
    blurSigma: 'شور کم کرنے والا بلر سگما',
    autoThreshold: 'اسمارٹ خودکار حدیں',
    lowThreshold: 'نچلی حد',
    highThreshold: 'اعلیٰ حد',
    lineStrength: 'لکیر کی شدت',
    shadingPct: 'کامک شیڈنگ ٪',
    sharpness: 'تیزی',
    logThreshold: 'LoG زیرو کراسنگ حد',
    gradientThreshold: 'میگنی ٹیوڈ حد',
    removeShortEdges: 'چھوٹے کنارے ہٹائیں (دھبے صاف کریں)',
    minEdgeLength: 'کم از کم کنارے کی لمبائی (px)',
    detectColorEdges: 'رنگین کنارے شناخت کریں (RGB)',
    thickness: 'لکیر کی موٹائی (px)',
    colorStyleLabel: 'رنگ اور کینوس اسٹائل',
    styles: {
      'black-on-white': 'سفید پر سیاہ (کلرنگ)',
      'white-on-black': 'سیاہ پر سفید',
      'original-color': 'اصل تصویر کے رنگ',
      rainbow: 'قوس قزح رخ',
      transparent: 'شفاف (لیزر / پرنٹ)',
      custom: 'حسبِ منشا رنگ',
    },
    edgeColorLabel: 'کنارے کا رنگ',
    bgColorLabel: 'پس منظر',
    viewSplit: 'پہلے / بعد موازنہ',
    viewAfter: 'لائن آرٹ',
    viewBefore: 'اصل',
    downloadPng: 'ایچ ڈی PNG ڈاؤن لوڈ کریں',
    downloadSvg: 'ویکٹر SVG ایکسپورٹ کریں (لیزر)',
    exportingSvg: 'ویکٹر راستے بنائے جا رہے ہیں...',
    dimensionsStat: 'طول و عرض',
    edgeRatioStat: 'کناروں کی کوریج',
    timeStat: 'وقت',
    localNote: 'تمام کناروں کی حساب کتاب اور SVG ویکٹر ٹریسنگ بغیر کسی اپ لوڈ کے 100٪ آپ کے براؤزر میں ہوتی ہے۔',
    compareTitle: 'الگورتھم موازنہ گائیڈ',
    compareCols: ['الگورتھم', 'لکیر کی نوعیت', 'بہترین استعمال'],
    compareRows: [
      ['Canny', 'باریک، صاف اور جڑی ہوئی', 'لیزر کٹنگ، پلاٹرز اور SVG ٹریسنگ'],
      ['XDoG', 'شیڈنگ کے ساتھ ہاتھ سے بنایا ہوا قلم/پنسل خاکہ', 'کلرنگ صفحات اور کامک عکاسی'],
      ['LoG', 'اشکال کے گرد بند حلقے', 'مکمل خاکے اور کنٹور کا اخراج'],
      ['Gradient', 'ہموار ٹونل کنارے (Sobel/Scharr...)', 'تکنیکی تجزیہ اور نرم کنٹراسٹ'],
    ],
    processingLabel: 'پروسیس ہو رہا ہے...',
  },
};

function mkFaqs(items: Array<[string, string]>): EdgeFaqItem[] {
  return items.map(([question, answer]) => ({ question, answer }));
}

export const EDGE_DETECTION_FAQS_BY_LANG: Partial<Record<Language, EdgeFaqItem[]>> = {
  es: mkFaqs([
    ['¿Qué algoritmos incluye el estudio?', 'Canny (líneas finas), XDoG (dibujo lineal y sombreado), LoG (contornos cerrados) y Gradient Magnitude (Sobel, Scharr, Prewitt, Roberts).'],
    ['¿El SVG sirve para corte láser y plotter?', 'Sí, traza contornos vectoriales limpios en elementos path escalables con fondo transparente opcional.'],
    ['¿Se suben mis imágenes?', 'No, todo el procesamiento ocurre 100% en tu navegador.'],
  ]),
  fr: mkFaqs([
    ['Quelles méthodes sont incluses ?', 'Canny, XDoG (dessin encre/crayon), LoG (contours fermés) et Gradient (Sobel, Scharr, Prewitt, Roberts).'],
    ['Le SVG est-il prêt pour la découpe laser ?', 'Oui, export vectoriel propre en chemins path avec fond transparent possible.'],
    ['Mes photos restent-elles privées ?', 'Oui, traitement 100% local sans upload.'],
  ]),
  de: mkFaqs([
    ['Welche Algorithmen gibt es?', 'Canny, XDoG (Line-Art & Schattierung), LoG (geschlossene Formen) und Gradient (Sobel, Scharr, Prewitt, Roberts).'],
    ['Eignet sich das SVG für Laserschneider?', 'Ja, echte vektorielle Pfade mit optional transparentem Hintergrund.'],
    ['Werden Bilder hochgeladen?', 'Nein, 100% lokal im Browser.'],
  ]),
  it: mkFaqs([
    ['Quali algoritmi sono disponibili?', 'Canny, XDoG, LoG e Gradient Magnitude con Sobel, Scharr, Prewitt e Roberts.'],
    ['L’SVG è adatto al taglio laser?', 'Sì, genera tracciati vettoriali puliti con sfondo trasparente opzionale.'],
    ['Le immagini restano private?', 'Sì, elaborazione locale al 100%.'],
  ]),
  pt: mkFaqs([
    ['Quais algoritmos estão incluídos?', 'Canny, XDoG, LoG e Gradient Magnitude (Sobel, Scharr, Prewitt e Roberts).'],
    ['O SVG funciona em corte a laser?', 'Sim, gera caminhos vetoriais limpos e fundo transparente opcional.'],
    ['As imagens são enviadas?', 'Não, 100% local no navegador.'],
  ]),
  ru: mkFaqs([
    ['Какие алгоритмы поддерживаются?', 'Canny, XDoG, LoG и величину градиента (Sobel, Scharr, Prewitt, Roberts).'],
    ['Подходит ли SVG для лазерной резки?', 'Да, создаются векторные контуры с прозрачным фоном.'],
    ['Загружаются ли фото?', 'Нет, обработка на 100% локальная.'],
  ]),
  zh: mkFaqs([
    ['包含哪些边缘检测算法？', '支持 Canny、XDoG 线稿、LoG 闭合轮廓和 Gradient 梯度（Sobel/Scharr/Prewitt/Roberts）。'],
    ['导出的 SVG 可用于激光雕刻吗？', '可以，工具追踪生成矢量 path 路径并支持透明背景。'],
    ['图片会上传到服务器吗？', '不会，100% 浏览器本地完成。'],
  ]),
  ja: mkFaqs([
    ['対応アルゴリズムは？', 'Canny・XDoG・LoG・Gradient（Sobel/Scharr/Prewitt/Roberts）。'],
    ['SVG はレーザー加工に使えますか？', 'はい、透過背景対応のベクターパスとして出力できます。'],
    ['画像は送信されますか？', 'いいえ、100% ローカル処理です。'],
  ]),
  ko: mkFaqs([
    ['어떤 알고리즘을 지원하나요?', 'Canny, XDoG, LoG 및 Gradient(Sobel, Scharr, Prewitt, Roberts).'],
    ['SVG가 레이저 커팅에 적합한가요?', '네, 투명 배경을 지원하는 깔끔한 벡터 path로 내보냅니다.'],
    ['이미지가 업로드되나요?', '아니요, 100% 브라우저 로컬입니다.'],
  ]),
  hi: mkFaqs([
    ['कौन से एल्गोरिदम शामिल हैं?', 'Canny, XDoG, LoG और Gradient (Sobel, Scharr, Prewitt, Roberts)।'],
    ['क्या SVG लेज़र कटिंग के लिए उपयुक्त है?', 'हाँ, यह पारदर्शी बैकग्राउंड के साथ साफ वेक्टर पाथ बनाता है।'],
    ['क्या फोटो अपलोड होती हैं?', 'नहीं, 100% लोकल प्रोसेसिंग।'],
  ]),
  bn: mkFaqs([
    ['কোন অ্যালগরিদমগুলো রয়েছে?', 'Canny, XDoG, LoG ও Gradient (Sobel, Scharr, Prewitt, Roberts)।'],
    ['SVG কি লেজার কাটিংয়ে ব্যবহার করা যাবে?', 'হ্যাঁ, স্বচ্ছ ব্যাকগ্রাউন্ডসহ নিখুঁত ভেক্টর পাথ তৈরি হয়।'],
    ['ছবি কি সার্ভারে আপলোড হয়?', 'না, ১০০% ব্রাউজারে চলে।'],
  ]),
  tr: mkFaqs([
    ['Hangi algoritmalar var?', 'Canny, XDoG, LoG ve Gradient (Sobel, Scharr, Prewitt, Roberts).'],
    ['SVG lazer kesime uygun mu?', 'Evet, şeffaf arka plan destekli temiz vektör path çıktısı verir.'],
    ['Görseller yüklenir mi?', 'Hayır, %100 yerel çalışır.'],
  ]),
  id: mkFaqs([
    ['Algoritma apa saja yang tersedia?', 'Canny, XDoG, LoG, dan Gradient (Sobel, Scharr, Prewitt, Roberts).'],
    ['Apakah SVG cocok untuk laser cutting?', 'Ya, mengekspor jalur vektor path rapi dengan opsi latar transparan.'],
    ['Apakah gambar diunggah?', 'Tidak, 100% lokal di browser.'],
  ]),
  ur: mkFaqs([
    ['کون سے الگورتھم دستیاب ہیں؟', 'Canny، XDoG، LoG اور گریڈیئنٹ (Sobel، Scharr، Prewitt، Roberts)۔'],
    ['کیا SVG لیزر کٹنگ کے لیے موزوں ہے؟', 'جی ہاں، شفاف پس منظر کے اختیار کے ساتھ صاف ویکٹر پاتھ برآمد کرتا ہے۔'],
    ['کیا تصاویر اپ لوڈ ہوتی ہیں؟', 'نہیں، تمام پروسیسنگ 100٪ براؤزر میں مقامی طور پر ہوتی ہے۔'],
  ]),
};
