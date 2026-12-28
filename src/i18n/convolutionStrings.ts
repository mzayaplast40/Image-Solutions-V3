import type { Language } from '../types/tools.ts';
import type { KernelPresetId } from '../lib/convolutionEngine.ts';

export interface ConvolutionFaqItem {
  question: string;
  answer: string;
}

export interface ConvolutionUiStrings {
  heading: string;
  subheading: string;
  uploadBtn: string;
  loadSample: string;
  dropHint: string;
  sizeLabel: string;
  presetsLabel: string;
  presets: Record<KernelPresetId, string>;
  matrixTitle: string;
  kernelSumLabel: string;
  divisorLabel: string;
  normalizeBtn: string;
  offsetLabel: string;
  absoluteValue: string;
  edgeHandlingLabel: string;
  edges: {
    extend: string;
    mirror: string;
    wrap: string;
    transparent: string;
  };
  iterationsLabel: string;
  strengthLabel: string;
  grayscaleToggle: string;
  invertToggle: string;
  transparencyToggle: string;
  viewSplit: string;
  viewAfter: string;
  viewBefore: string;
  downloadPng: string;
  dimensionsStat: string;
  timeStat: string;
  resetBtn: string;
  processingLabel: string;
  localNote: string;
  compareTitle: string;
  compareCols: [string, string, string];
  compareRows: Array<[string, string, string]>;
}

const _CONVOLUTION_UI_BASE: Record<Exclude<Language, 'ur'>, ConvolutionUiStrings> = {
  ar: {
    heading: 'مصفوفة الالتفاف وفلاتر النواة المخصصة',
    subheading: 'عدّل مصفوفة النواة (3×3 / 5×5 / 7×7) بأرقام عشرية وسالبة لحظياً، وجرّب 16 فلتر التواء جاهزاً مع تحكم كامل في القاسم والإزاحة ومعالجة الحواف — محلياً 100%.',
    uploadBtn: 'اختر صورة',
    loadSample: 'معاينة نموذج',
    dropHint: 'اسحب صورة (PNG / JPG / WebP) أو شعاراً شفافاً — المعالجة محلية 100% دون رفع.',
    sizeLabel: 'حجم المصفوفة',
    presetsLabel: '16 إعداداً مسبقاً جاهزاً (Presets)',
    presets: {
      identity: 'الأصل (الهوية)',
      'box-blur-3': 'تمويه الصندوق 3×3',
      'box-blur-5': 'تمويه الصندوق 5×5',
      'gaussian-3': 'تمويه غاوسي 3×3',
      'gaussian-5': 'تمويه غاوسي 5×5',
      'gaussian-7': 'تمويه غاوسي 7×7',
      'motion-blur-h': 'تمويه الحركة الأفقي',
      sharpen: 'توضيح عادي',
      'sharpen-strong': 'توضيح قوي',
      'unsharp-5': 'قناع زيادة الحدة 5×5',
      'edge-4': 'كشف الحواف (4 جيران)',
      'edge-8': 'كشف الحواف (8 جيران)',
      'sobel-h': 'سوبل أفقي (Sobel H)',
      'sobel-v': 'سوبل عمودي (Sobel V)',
      emboss: 'نقش بارز (Emboss)',
      'gray-relief': 'نقش رمادي (Gray Relief)',
    },
    matrixTitle: 'مصفوفة الأوزان التفاعلية (قيم عشرية وسالبة)',
    kernelSumLabel: 'مجموع الأوزان',
    divisorLabel: 'القاسم (Divisor)',
    normalizeBtn: 'تطبيع تلقائي',
    offsetLabel: 'الإزاحة (Offset)',
    absoluteValue: 'القيمة المطلقة (Absolute Value)',
    edgeHandlingLabel: 'معالجة حدود الصورة',
    edges: {
      extend: 'تمديد (Extend)',
      mirror: 'انعكاس (Mirror)',
      wrap: 'التفاف للخامات (Wrap)',
      transparent: 'شفاف (Transparent)',
    },
    iterationsLabel: 'عدد التكرارات (Iterations)',
    strengthLabel: 'قوة المزج مع الأصل (Strength)',
    grayscaleToggle: 'تدرج الرمادي',
    invertToggle: 'عكس الألوان',
    transparencyToggle: 'تصفية الشفافية (تنعيم الشعارات)',
    viewSplit: 'مقارنة Before / After',
    viewAfter: 'النتيجة',
    viewBefore: 'الأصل',
    downloadPng: 'تنزيل PNG عالي الدقة',
    dimensionsStat: 'الأبعاد',
    timeStat: 'زمن التنفيذ',
    resetBtn: 'إعادة ضبط',
    processingLabel: 'جارٍ التطبيق...',
    localNote: 'تُجرى جميع حسابات مصفوفة الالتفاف محلياً 100% داخل متصفحك بدون رفع صورك.',
    compareTitle: 'دليل سريع لفئات فلاتر الالتفاف',
    compareCols: ['الفئة', 'مجموع الأوزان / الإزاحة', 'التأثير البصري'],
    compareRows: [
      ['التمويه (Blur)', 'موجب ومُطبَّع (Sum = Divisor)', 'ينعّم الصورة ويزيل الضوضاء مع الحفاظ على السطوع'],
      ['التوضيح (Sharpen)', 'مركز موجب عالٍ وحواف سالبة (Sum = 1)', 'يبرز التفاصيل الدقيقة ويزيد التباين المحلي'],
      ['كشف الحواف (Edges / Sobel)', 'مجموع الأوزان = 0 (+ Absolute)', 'يعزل الحدود والتغيرات الحادة باللون أو السطوع'],
      ['النقش البارز (Emboss / Relief)', 'أوزان متعاكسة قطرياً (+ Offset 128)', 'يمنح عمقاً مجسّماً ثلاثي الأبعاد للأسطح والنصوص'],
    ],
  },
  en: {
    heading: 'Convolution Matrix & Kernel Lab',
    subheading: 'Edit interactive 3×3, 5×5, or 7×7 kernels with decimal and negative weights, explore 16 built-in presets, and tune divisor, offset, edge wrapping & iterations — 100% local.',
    uploadBtn: 'Choose Image',
    loadSample: 'Load Sample',
    dropHint: 'Drop a PNG, JPG, WebP, or transparent logo — everything runs locally in your browser.',
    sizeLabel: 'Matrix Size',
    presetsLabel: '16 Built-in Kernel Presets',
    presets: {
      identity: 'Identity (Reset)',
      'box-blur-3': 'Box Blur 3×3',
      'box-blur-5': 'Box Blur 5×5',
      'gaussian-3': 'Gaussian Blur 3×3',
      'gaussian-5': 'Gaussian Blur 5×5',
      'gaussian-7': 'Gaussian Blur 7×7',
      'motion-blur-h': 'Motion Blur (Horiz)',
      sharpen: 'Sharpen',
      'sharpen-strong': 'Strong Sharpen',
      'unsharp-5': 'Unsharp Mask 5×5',
      'edge-4': 'Edge Detect (4-neighbor)',
      'edge-8': 'Edge Detect (8-neighbor)',
      'sobel-h': 'Sobel Horizontal',
      'sobel-v': 'Sobel Vertical',
      emboss: 'Emboss',
      'gray-relief': 'Gray Relief',
    },
    matrixTitle: 'Interactive Kernel Weights (Decimals & Negatives)',
    kernelSumLabel: 'Weight Sum',
    divisorLabel: 'Divisor',
    normalizeBtn: 'Normalize',
    offsetLabel: 'Offset',
    absoluteValue: 'Absolute Value (Show ± Edges)',
    edgeHandlingLabel: 'Edge Handling',
    edges: {
      extend: 'Extend',
      mirror: 'Mirror',
      wrap: 'Wrap Around',
      transparent: 'Transparent',
    },
    iterationsLabel: 'Iterations',
    strengthLabel: 'Strength Blend',
    grayscaleToggle: 'Grayscale',
    invertToggle: 'Invert Colors',
    transparencyToggle: 'Filter Transparency',
    viewSplit: 'Before / After Split',
    viewAfter: 'Filtered',
    viewBefore: 'Original',
    downloadPng: 'Download HD PNG',
    dimensionsStat: 'Dimensions',
    timeStat: 'Time',
    resetBtn: 'Reset',
    processingLabel: 'Applying...',
    localNote: 'All matrix convolution passes execute 100% locally in your browser with zero uploads.',
    compareTitle: 'Quick Guide to Kernel Filter Families',
    compareCols: ['Family', 'Sum / Offset Behavior', 'Visual Effect'],
    compareRows: [
      ['Blur / Smoothing', 'Positive & normalized (Sum = Divisor)', 'Softens noise & detail while preserving brightness'],
      ['Sharpen / Unsharp', 'High positive center, negative ring (Sum = 1)', 'Crispens fine textures and boosts local contrast'],
      ['Edge / Sobel', 'Zero sum (+ Absolute Value)', 'Isolates steep brightness or color transitions'],
      ['Emboss / Relief', 'Diagonal opposites (+ Offset 128)', 'Creates tactile 3D raised or carved relief depth'],
    ],
  },
  es: { heading: 'Matriz de Convolución y Laboratorio de Núcleos', subheading: 'Edita matrices 3×3, 5×5 o 7×7 en tiempo real con 16 preajustes, divisor, desplazamiento y bordes 100% local.', uploadBtn: 'Elegir imagen', loadSample: 'Ejemplo', dropHint: 'Arrastra PNG, JPG o WebP aquí.', sizeLabel: 'Tamaño', presetsLabel: '16 Preajustes', presets: { identity: 'Identidad', 'box-blur-3': 'Desenfoque caja 3×3', 'box-blur-5': 'Desenfoque caja 5×5', 'gaussian-3': 'Gaussiano 3×3', 'gaussian-5': 'Gaussiano 5×5', 'gaussian-7': 'Gaussiano 7×7', 'motion-blur-h': 'Movimiento horizontal', sharpen: 'Enfocar', 'sharpen-strong': 'Enfoque fuerte', 'unsharp-5': 'Máscara desenfoque 5×5', 'edge-4': 'Bordes 4 vecinos', 'edge-8': 'Bordes 8 vecinos', 'sobel-h': 'Sobel Horizontal', 'sobel-v': 'Sobel Vertical', emboss: 'Relieve', 'gray-relief': 'Relieve gris' }, matrixTitle: 'Pesos interactivos del núcleo', kernelSumLabel: 'Suma', divisorLabel: 'Divisor', normalizeBtn: 'Normalizar', offsetLabel: 'Desplazamiento', absoluteValue: 'Valor absoluto', edgeHandlingLabel: 'Manejo de bordes', edges: { extend: 'Extender', mirror: 'Espejo', wrap: 'Envolver', transparent: 'Transparente' }, iterationsLabel: 'Iteraciones', strengthLabel: 'Fuerza', grayscaleToggle: 'Escala grises', invertToggle: 'Invertir', transparencyToggle: 'Filtrar alfa', viewSplit: 'Antes / Después', viewAfter: 'Resultado', viewBefore: 'Original', downloadPng: 'Descargar PNG HD', dimensionsStat: 'Dimensiones', timeStat: 'Tiempo', resetBtn: 'Reiniciar', processingLabel: 'Aplicando…', localNote: '100% local en tu navegador.', compareTitle: 'Guía rápida de filtros', compareCols: ['Familia', 'Suma / Desplazamiento', 'Efecto'], compareRows: [['Desenfoque', 'Positiva y normalizada', 'Suaviza ruido'], ['Enfoque', 'Centro alto, Suma = 1', 'Resalta detalles'], ['Bordes / Sobel', 'Suma = 0 + Absoluto', 'Aísla bordes'], ['Relieve', 'Opuestos + Desplazamiento 128', 'Relieve 3D']] },
  fr: { heading: 'Matrice de Convolution & Labo de Noyaux', subheading: 'Modifiez des noyaux 3×3, 5×5 ou 7×7 en direct avec 16 préréglages, diviseur, décalage et gestion des bords en local.', uploadBtn: 'Choisir image', loadSample: 'Exemple', dropHint: 'Déposez PNG, JPG ou WebP.', sizeLabel: 'Taille', presetsLabel: '16 Préréglages', presets: { identity: 'Identité', 'box-blur-3': 'Flou boîte 3×3', 'box-blur-5': 'Flou boîte 5×5', 'gaussian-3': 'Gaussien 3×3', 'gaussian-5': 'Gaussien 5×5', 'gaussian-7': 'Gaussien 7×7', 'motion-blur-h': 'Flou mouvement H', sharpen: 'Netteté', 'sharpen-strong': 'Netteté forte', 'unsharp-5': 'Masque flou 5×5', 'edge-4': 'Contours 4 voisins', 'edge-8': 'Contours 8 voisins', 'sobel-h': 'Sobel Horizontal', 'sobel-v': 'Sobel Vertical', emboss: 'Estampage', 'gray-relief': 'Relief gris' }, matrixTitle: 'Poids interactifs du noyau', kernelSumLabel: 'Somme', divisorLabel: 'Diviseur', normalizeBtn: 'Normaliser', offsetLabel: 'Décalage', absoluteValue: 'Valeur absolue', edgeHandlingLabel: 'Gestion des bords', edges: { extend: 'Étendre', mirror: 'Miroir', wrap: 'Enrouler', transparent: 'Transparent' }, iterationsLabel: 'Itérations', strengthLabel: 'Intensité', grayscaleToggle: 'Niveaux de gris', invertToggle: 'Inverser', transparencyToggle: 'Filtrer alpha', viewSplit: 'Avant / Après', viewAfter: 'Résultat', viewBefore: 'Original', downloadPng: 'Télécharger PNG HD', dimensionsStat: 'Dimensions', timeStat: 'Temps', resetBtn: 'Réinitialiser', processingLabel: 'Calcul…', localNote: '100% local dans le navigateur.', compareTitle: 'Guide des filtres', compareCols: ['Famille', 'Somme / Décalage', 'Effet'], compareRows: [['Flou', 'Positive normalisée', 'Adoucit'], ['Netteté', 'Centre élevé, Somme = 1', 'Renforce détails'], ['Contours', 'Somme = 0 + Absolu', 'Détecte bords'], ['Relief', 'Opposés + Décalage 128', 'Profondeur 3D']] },
  de: { heading: 'Faltungsmatrix & Kernel-Labor', subheading: 'Interaktive 3×3-, 5×5- & 7×7-Filtermatrizen mit 16 Vorlagen, Divisor, Versatz und Randbehandlung 100% lokal bearbeiten.', uploadBtn: 'Bild wählen', loadSample: 'Beispiel', dropHint: 'PNG, JPG oder WebP hier ablegen.', sizeLabel: 'Matrixgröße', presetsLabel: '16 Vorlagen', presets: { identity: 'Identität', 'box-blur-3': 'Mittelwert-Weichzeichner 3×3', 'box-blur-5': 'Mittelwert-Weichzeichner 5×5', 'gaussian-3': 'Gauß-Weichzeichner 3×3', 'gaussian-5': 'Gauß-Weichzeichner 5×5', 'gaussian-7': 'Gauß-Weichzeichner 7×7', 'motion-blur-h': 'Bewegungsunschärfe H', sharpen: 'Schärfen', 'sharpen-strong': 'Stark schärfen', 'unsharp-5': 'Unscharf maskieren 5×5', 'edge-4': 'Kanten 4-Nachbarn', 'edge-8': 'Kanten 8-Nachbarn', 'sobel-h': 'Sobel Horizontal', 'sobel-v': 'Sobel Vertikal', emboss: 'Prägung', 'gray-relief': 'Graurelief' }, matrixTitle: 'Interaktive Kernel-Gewichte', kernelSumLabel: 'Summe', divisorLabel: 'Divisor', normalizeBtn: 'Normalisieren', offsetLabel: 'Versatz', absoluteValue: 'Absolutwert', edgeHandlingLabel: 'Randbehandlung', edges: { extend: 'Erweitern', mirror: 'Spiegeln', wrap: 'Kacheln', transparent: 'Transparent' }, iterationsLabel: 'Wiederholungen', strengthLabel: 'Stärke', grayscaleToggle: 'Graustufen', invertToggle: 'Invertieren', transparencyToggle: 'Alpha filtern', viewSplit: 'Vorher / Nachher', viewAfter: 'Ergebnis', viewBefore: 'Original', downloadPng: 'HD-PNG laden', dimensionsStat: 'Größe', timeStat: 'Zeit', resetBtn: 'Zurücksetzen', processingLabel: 'Berechne...', localNote: '100% lokal im Browser.', compareTitle: 'Filter-Übersicht', compareCols: ['Familie', 'Summe / Versatz', 'Wirkung'], compareRows: [['Weichzeichnen', 'Positiv normalisiert', 'Rauschen mildern'], ['Schärfen', 'Starkes Zentrum, Summe = 1', 'Details betonen'], ['Kanten / Sobel', 'Summe = 0 + Absolut', 'Umrisse isolieren'], ['Prägung / Relief', 'Diagonal + Versatz 128', '3D-Relief']] },
  it: { heading: 'Matrice di Convoluzione e Laboratorio Kernel', subheading: 'Modifica kernel 3×3, 5×5 e 7×7 in tempo reale con 16 preset, divisore, scostamento e bordi al 100% locale.', uploadBtn: 'Scegli immagine', loadSample: 'Esempio', dropHint: 'Trascina qui PNG, JPG o WebP.', sizeLabel: 'Dimensione', presetsLabel: '16 Preset', presets: { identity: 'Identità', 'box-blur-3': 'Sfocatura riquadro 3×3', 'box-blur-5': 'Sfocatura riquadro 5×5', 'gaussian-3': 'Gaussiano 3×3', 'gaussian-5': 'Gaussiano 5×5', 'gaussian-7': 'Gaussiano 7×7', 'motion-blur-h': 'Mosso orizzontale', sharpen: 'Nitidezza', 'sharpen-strong': 'Nitidezza forte', 'unsharp-5': 'Maschera contrasto 5×5', 'edge-4': 'Bordi 4 vicini', 'edge-8': 'Bordi 8 vicini', 'sobel-h': 'Sobel Orizzontale', 'sobel-v': 'Sobel Verticale', emboss: 'Rilievo', 'gray-relief': 'Rilievo grigio' }, matrixTitle: 'Pesi kernel interattivi', kernelSumLabel: 'Somma', divisorLabel: 'Divisore', normalizeBtn: 'Normalizza', offsetLabel: 'Scostamento', absoluteValue: 'Valore assoluto', edgeHandlingLabel: 'Gestione bordi', edges: { extend: 'Estendi', mirror: 'Specchio', wrap: 'Avvolgi', transparent: 'Trasparente' }, iterationsLabel: 'Iterazioni', strengthLabel: 'Intensità', grayscaleToggle: 'Scala di grigi', invertToggle: 'Inverti', transparencyToggle: 'Filtra alfa', viewSplit: 'Prima / Dopo', viewAfter: 'Risultato', viewBefore: 'Originale', downloadPng: 'Scarica PNG HD', dimensionsStat: 'Dimensioni', timeStat: 'Tempo', resetBtn: 'Reimposta', processingLabel: 'Elaborazione…', localNote: '100% locale nel browser.', compareTitle: 'Guida filtri', compareCols: ['Famiglia', 'Somma / Scostamento', 'Effetto'], compareRows: [['Sfocatura', 'Positiva normalizzata', 'Ammorbidisce'], ['Nitidezza', 'Centro alto, Somma = 1', 'Aumenta dettagli'], ['Bordi', 'Somma = 0 + Assoluto', 'Evidenzia margini'], ['Rilievo', 'Opposti + Scostamento 128', 'Effetto 3D']] },
  pt: { heading: 'Matriz de Convolução e Laboratório de Kernels', subheading: 'Edite matrizes 3×3, 5×5 e 7×7 ao vivo com 16 predefinições, divisor, deslocamento e bordas 100% local.', uploadBtn: 'Escolher imagem', loadSample: 'Exemplo', dropHint: 'Arraste PNG, JPG ou WebP aqui.', sizeLabel: 'Tamanho', presetsLabel: '16 Predefinições', presets: { identity: 'Identidade', 'box-blur-3': 'Desfoque de caixa 3×3', 'box-blur-5': 'Desfoque de caixa 5×5', 'gaussian-3': 'Gaussiano 3×3', 'gaussian-5': 'Gaussiano 5×5', 'gaussian-7': 'Gaussiano 7×7', 'motion-blur-h': 'Movimento horizontal', sharpen: 'Nitidez', 'sharpen-strong': 'Nitidez forte', 'unsharp-5': 'Máscara de nitidez 5×5', 'edge-4': 'Bordas 4 vizinhos', 'edge-8': 'Bordas 8 vizinhos', 'sobel-h': 'Sobel Horizontal', 'sobel-v': 'Sobel Vertical', emboss: 'Relevo', 'gray-relief': 'Relevo cinza' }, matrixTitle: 'Pesos interativos do kernel', kernelSumLabel: 'Soma', divisorLabel: 'Divisor', normalizeBtn: 'Normalizar', offsetLabel: 'Deslocamento', absoluteValue: 'Valor absoluto', edgeHandlingLabel: 'Tratamento de bordas', edges: { extend: 'Estender', mirror: 'Espelhar', wrap: 'Repetir', transparent: 'Transparente' }, iterationsLabel: 'Iterações', strengthLabel: 'Intensidade', grayscaleToggle: 'Escala de cinza', invertToggle: 'Inverter', transparencyToggle: 'Filtrar alfa', viewSplit: 'Antes / Depois', viewAfter: 'Resultado', viewBefore: 'Original', downloadPng: 'Baixar PNG HD', dimensionsStat: 'Dimensões', timeStat: 'Tempo', resetBtn: 'Redefinir', processingLabel: 'Aplicando...', localNote: '100% local no navegador.', compareTitle: 'Guia rápido', compareCols: ['Família', 'Soma / Deslocamento', 'Efeito'], compareRows: [['Desfoque', 'Positiva normalizada', 'Suaviza'], ['Nitidez', 'Centro alto, Soma = 1', 'Destaca detalhes'], ['Bordas', 'Soma = 0 + Absoluto', 'Isola contornos'], ['Relevo', 'Opostos + Deslocamento 128', 'Profundidade 3D']] },
  ru: { heading: 'Матрица свёртки и лаборатория ядер', subheading: 'Редактируйте ядра 3×3, 5×5 и 7×7 с 16 пресетами, делителем, смещением и режимами границ локально.', uploadBtn: 'Выбрать фото', loadSample: 'Пример', dropHint: 'Перетащите PNG, JPG или WebP.', sizeLabel: 'Размер', presetsLabel: '16 Пресетов', presets: { identity: 'Исходное', 'box-blur-3': 'Блюр коробки 3×3', 'box-blur-5': 'Блюр коробки 5×5', 'gaussian-3': 'Гаусс 3×3', 'gaussian-5': 'Гаусс 5×5', 'gaussian-7': 'Гаусс 7×7', 'motion-blur-h': 'Размытие движения H', sharpen: 'Резкость', 'sharpen-strong': 'Сильная резкость', 'unsharp-5': 'Нерезкая маска 5×5', 'edge-4': 'Границы (4 соседа)', 'edge-8': 'Границы (8 соседей)', 'sobel-h': 'Sobel Гориз.', 'sobel-v': 'Sobel Верт.', emboss: 'Тиснение (Emboss)', 'gray-relief': 'Серый рельеф' }, matrixTitle: 'Веса матрицы ядра', kernelSumLabel: 'Сумма', divisorLabel: 'Делитель', normalizeBtn: 'Нормализовать', offsetLabel: 'Смещение', absoluteValue: 'Модуль (Abs)', edgeHandlingLabel: 'Края изображения', edges: { extend: 'Растянуть', mirror: 'Зеркало', wrap: 'Повтор (Wrap)', transparent: 'Прозрачный' }, iterationsLabel: 'Повторы', strengthLabel: 'Сила', grayscaleToggle: 'Ч/Б', invertToggle: 'Инверсия', transparencyToggle: 'Фильтр альфа', viewSplit: 'До / После', viewAfter: 'Результат', viewBefore: 'Оригинал', downloadPng: 'Скачать HD PNG', dimensionsStat: 'Размер', timeStat: 'Время', resetBtn: 'Сброс', processingLabel: 'Расчёт...', localNote: '100% локально в браузере.', compareTitle: 'Справочник фильтров', compareCols: ['Группа', 'Сумма / Offset', 'Эффект'], compareRows: [['Размытие', 'Сумма = Делитель', 'Сглаживает шум'], ['Резкость', 'Сумма = 1', 'Чёткость деталей'], ['Границы', 'Сумма = 0 + Abs', 'Выделяет контуры'], ['Рельеф', '+ Offset 128', 'Объёмный 3D-эффект']] },
  zh: { heading: '卷积矩阵与自定义核实验室', subheading: '实时编辑 3×3 / 5×5 / 7×7 卷积核（支持小数与负数），内置 16 种预设、归一化、偏移与边缘模式，100% 本地处理。', uploadBtn: '选择图片', loadSample: '加载示例', dropHint: '拖放 PNG、JPG、WebP 或透明 Logo 到此处。', sizeLabel: '矩阵尺寸', presetsLabel: '16 款内置预设', presets: { identity: '恒等（原图）', 'box-blur-3': '均值模糊 3×3', 'box-blur-5': '均值模糊 5×5', 'gaussian-3': '高斯模糊 3×3', 'gaussian-5': '高斯模糊 5×5', 'gaussian-7': '高斯模糊 7×7', 'motion-blur-h': '水平动态模糊', sharpen: '锐化', 'sharpen-strong': '强力锐化', 'unsharp-5': '反锐化掩模 5×5', 'edge-4': '边缘检测（4 邻域）', 'edge-8': '边缘检测（8 邻域）', 'sobel-h': 'Sobel 水平', 'sobel-v': 'Sobel 垂直', emboss: '浮雕', 'gray-relief': '灰阶浮雕' }, matrixTitle: '交互式卷积权重', kernelSumLabel: '权重和', divisorLabel: '除数', normalizeBtn: '自动归一化', offsetLabel: '偏移', absoluteValue: '绝对值（显示正负边缘）', edgeHandlingLabel: '边界处理方式', edges: { extend: '边缘延伸', mirror: '镜像反射', wrap: '无缝平铺', transparent: '透明填充' }, iterationsLabel: '迭代次数', strengthLabel: '混合强度', grayscaleToggle: '灰度模式', invertToggle: '反色', transparencyToggle: '过滤透明通道', viewSplit: '前后对比', viewAfter: '结果', viewBefore: '原图', downloadPng: '下载高清 PNG', dimensionsStat: '尺寸', timeStat: '耗时', resetBtn: '重置', processingLabel: '计算中...', localNote: '全部矩阵运算 100% 在浏览器本地完成。', compareTitle: '卷积核类别速查', compareCols: ['类别', '权重和 / 偏移', '视觉效果'], compareRows: [['模糊平滑', '正值归一化', '降噪柔化并保留亮度'], ['锐化增强', '中心高值，总和=1', '增强纹理清晰度'], ['边缘检测', '总和=0 + 绝对值', '提取明暗与轮廓突变'], ['浮雕效果', '对角正负 + 偏移 128', '呈现立体浮雕感']] },
  ja: { heading: '畳み込み行列＆カーネルラボ', subheading: '3×3・5×5・7×7 カーネルを小数・負数対応で即時編集。16種プリセットと境界処理をブラウザ内で100%ローカル実行。', uploadBtn: '画像を選択', loadSample: 'サンプル', dropHint: 'PNG・JPG・WebP をドロップ。', sizeLabel: '行列サイズ', presetsLabel: '16 プリセット', presets: { identity: '恒等（リセット）', 'box-blur-3': 'ボックスぼかし 3×3', 'box-blur-5': 'ボックスぼかし 5×5', 'gaussian-3': 'ガウシアン 3×3', 'gaussian-5': 'ガウシアン 5×5', 'gaussian-7': 'ガウシアン 7×7', 'motion-blur-h': '水平モーションぼかし', sharpen: 'シャープ', 'sharpen-strong': '強シャープ', 'unsharp-5': 'アンシャープ 5×5', 'edge-4': 'エッジ（4近傍）', 'edge-8': 'エッジ（8近傍）', 'sobel-h': 'Sobel 水平', 'sobel-v': 'Sobel 垂直', emboss: 'エンボス', 'gray-relief': 'グレーレリーフ' }, matrixTitle: 'インタラクティブ重み行列', kernelSumLabel: '合計', divisorLabel: '除数', normalizeBtn: '正規化', offsetLabel: 'オフセット', absoluteValue: '絶対値（正負エッジ）', edgeHandlingLabel: '端の処理', edges: { extend: '延長', mirror: 'ミラー', wrap: 'ラップ', transparent: '透過' }, iterationsLabel: '反復回数', strengthLabel: '適用強度', grayscaleToggle: 'グレースケール', invertToggle: '色反転', transparencyToggle: '透過も処理', viewSplit: '比較', viewAfter: '結果', viewBefore: '元画像', downloadPng: 'HD PNG 保存', dimensionsStat: 'サイズ', timeStat: '時間', resetBtn: 'リセット', processingLabel: '処理中…', localNote: '100% ローカル処理。', compareTitle: 'フィルタ分類ガイド', compareCols: ['種類', '合計 / オフセット', '効果'], compareRows: [['ぼかし', '正値正規化', 'ノイズ軽減'], ['シャープ', '合計=1', '輪郭強調'], ['エッジ', '合計=0 + 絶対値', '境界抽出'], ['エンボス', '+ オフセット 128', '立体浮き彫り']] },
  ko: { heading: '합성곱 행렬 & 커널 랩', subheading: '소수·음수 가중치를 지원하는 3×3/5×5/7×7 커널 편집기와 16개 프리셋, 경계 처리를 100% 로컬에서 사용하세요.', uploadBtn: '이미지 선택', loadSample: '샘플', dropHint: 'PNG, JPG, WebP를 드롭하세요.', sizeLabel: '행렬 크기', presetsLabel: '16개 프리셋', presets: { identity: '항등(원본)', 'box-blur-3': '박스 블러 3×3', 'box-blur-5': '박스 블러 5×5', 'gaussian-3': '가우시안 3×3', 'gaussian-5': '가우시안 5×5', 'gaussian-7': '가우시안 7×7', 'motion-blur-h': '수평 모션 블러', sharpen: '선명하게', 'sharpen-strong': '강한 선명', 'unsharp-5': '언샤프 마스크 5×5', 'edge-4': '엣지 (4이웃)', 'edge-8': '엣지 (8이웃)', 'sobel-h': 'Sobel 수평', 'sobel-v': 'Sobel 수직', emboss: '엠보싱', 'gray-relief': '회색 부조' }, matrixTitle: '대화형 커널 가중치', kernelSumLabel: '합계', divisorLabel: '제수', normalizeBtn: '정규화', offsetLabel: '오프셋', absoluteValue: '절댓값 (± 엣지)', edgeHandlingLabel: '가장자리 처리', edges: { extend: '확장', mirror: '거울', wrap: '반복', transparent: '투명' }, iterationsLabel: '반복 횟수', strengthLabel: '강도', grayscaleToggle: '흑백', invertToggle: '색상 반전', transparencyToggle: '투명 채널 필터', viewSplit: '전/후 비교', viewAfter: '결과', viewBefore: '원본', downloadPng: 'HD PNG 저장', dimensionsStat: '크기', timeStat: '시간', resetBtn: '초기화', processingLabel: '적용 중…', localNote: '100% 브라우저 로컬 처리.', compareTitle: '커널 유형 가이드', compareCols: ['유형', '합계 / 오프셋', '효과'], compareRows: [['블러', '양수 정규화', '노이즈 완화'], ['샤픈', '합계=1', '세부 강조'], ['엣지', '합계=0 + Abs', '윤곽 추출'], ['엠보스', '+ 오프셋 128', '입체 질감']] },
  hi: { heading: 'कन्वोल्यूशन मैट्रिक्स और कर्नल लैब', subheading: '16 प्रीसेट, डिवाइज़र, ऑफ़सेट और एज हैंडलिंग के साथ 3×3/5×5/7×7 कर्नल को 100% लोकली संपादित करें।', uploadBtn: 'इमेज चुनें', loadSample: 'सैंपल', dropHint: 'PNG, JPG या WebP ड्रॉप करें।', sizeLabel: 'मैट्रिक्स आकार', presetsLabel: '16 प्रीसेट', presets: { identity: 'मूल', 'box-blur-3': 'बॉक्स ब्लर 3×3', 'box-blur-5': 'बॉक्स ब्लर 5×5', 'gaussian-3': 'गॉसियन 3×3', 'gaussian-5': 'गॉसियन 5×5', 'gaussian-7': 'गॉसियन 7×7', 'motion-blur-h': 'क्षैतिज मोशन ब्लर', sharpen: 'शार्पन', 'sharpen-strong': 'स्ट्रॉन्ग शार्पन', 'unsharp-5': 'अनशार्प मास्क 5×5', 'edge-4': 'एज 4-नेबर', 'edge-8': 'एज 8-नेबर', 'sobel-h': 'Sobel क्षैतिज', 'sobel-v': 'Sobel ऊर्ध्व', emboss: 'एम्बॉस', 'gray-relief': 'ग्रे रिलीफ़' }, matrixTitle: 'इंटरैक्टिव कर्नल वेट्स', kernelSumLabel: 'योग', divisorLabel: 'भाजक', normalizeBtn: 'नॉर्मलाइज़', offsetLabel: 'ऑफ़सेट', absoluteValue: 'निरपेक्ष मान', edgeHandlingLabel: 'किनारा हैंडलिंग', edges: { extend: 'विस्तार', mirror: 'मिरर', wrap: 'रैप अराउंड', transparent: 'पारदर्शी' }, iterationsLabel: 'दोहराव', strengthLabel: 'तीव्रता', grayscaleToggle: 'ग्रेस्केल', invertToggle: 'रंग उलटें', transparencyToggle: 'अल्फा फ़िल्टर', viewSplit: 'पहले / बाद में', viewAfter: 'परिणाम', viewBefore: 'मूल', downloadPng: 'HD PNG डाउनलोड', dimensionsStat: 'आयाम', timeStat: 'समय', resetBtn: 'रीसेट', processingLabel: 'लागू हो रहा है...', localNote: '100% लोकल ब्राउज़र प्रोसेसिंग।', compareTitle: 'फ़िल्टर गाइड', compareCols: ['श्रेणी', 'योग / ऑफ़सेट', 'प्रभाव'], compareRows: [['ब्लर', 'सकारात्मक सामान्यीकृत', 'शोर कम'], ['शार्पन', 'योग = 1', 'विवरण तेज़'], ['एज', 'योग = 0 + Abs', 'किनारे अलग'], ['एम्बॉस', '+ ऑफ़सेट 128', '3D उभार']] },
  bn: { heading: 'কনভোলিউশন ম্যাট্রিক্স ও কার্নেল ল্যাব', subheading: '১৬টি প্রিসেট, ডিভাইজর ও এজ হ্যান্ডলিংসহ 3×3/5×5/7×7 কার্নেল ম্যাট্রিক্স ১০০% লোকালি সম্পাদনা করুন।', uploadBtn: 'ছবি নির্বাচন', loadSample: 'নমুনা', dropHint: 'PNG, JPG বা WebP ড্রপ করুন।', sizeLabel: 'ম্যাট্রিক্স আকার', presetsLabel: '১৬টি প্রিসেট', presets: { identity: 'মূল', 'box-blur-3': 'বক্স ব্লার 3×3', 'box-blur-5': 'বক্স ব্লার 5×5', 'gaussian-3': 'গসিয়ান 3×3', 'gaussian-5': 'গসিয়ান 5×5', 'gaussian-7': 'গসিয়ান 7×7', 'motion-blur-h': 'আনুভূমিক মোশন ব্লার', sharpen: 'শার্পেন', 'sharpen-strong': 'স্ট্রং শার্পেন', 'unsharp-5': 'আনশার্প মাস্ক 5×5', 'edge-4': 'এজ (৪ প্রতিবেশী)', 'edge-8': 'এজ (৮ প্রতিবেশী)', 'sobel-h': 'Sobel আনুভূমিক', 'sobel-v': 'Sobel উল্লম্ব', emboss: 'এমবস', 'gray-relief': 'গ্রে রিলিফ' }, matrixTitle: 'ইন্টারেক্টিভ কার্নেল মান', kernelSumLabel: 'যোগফল', divisorLabel: 'ভাজক', normalizeBtn: 'নরমালাইজ', offsetLabel: 'অফসেট', absoluteValue: 'পরম মান (Abs)', edgeHandlingLabel: 'প্রান্ত হ্যান্ডলিং', edges: { extend: 'প্রসারিত', mirror: 'মিরর', wrap: 'র‍্যাপ', transparent: 'স্বচ্ছ' }, iterationsLabel: 'পুনরাবৃত্তি', strengthLabel: 'শক্তি', grayscaleToggle: 'গ্রেস্কেল', invertToggle: 'রঙ উল্টান', transparencyToggle: 'আলফা ফিল্টার', viewSplit: 'আগে / পরে', viewAfter: 'ফলাফল', viewBefore: 'মূল', downloadPng: 'HD PNG ডাউনলোড', dimensionsStat: 'আকার', timeStat: 'সময়', resetBtn: 'রিসেট', processingLabel: 'প্রক্রিয়া...', localNote: '১০০% লোকালি ব্রাউজারে চলে।', compareTitle: 'ফিল্টার গাইড', compareCols: ['শ্রেণি', 'যোগফল / অফসেট', 'ফলাফল'], compareRows: [['ব্লার', 'ধনাত্মক নরমালাইজড', 'নয়েজ কমায়'], ['শার্পেন', 'যোগফল = 1', 'সূক্ষ্মতা বাড়ায়'], ['এজ', 'যোগফল = 0 + Abs', 'সীমারেখা আলাদা'], ['এমবস', '+ Offset 128', '3D গভীরতা']] },
  tr: { heading: 'Evrişim Matrisi ve Çekirdek Laboratuvarı', subheading: '16 hazır ayar, bölen, ofset ve kenar yönetimi ile 3×3 / 5×5 / 7×7 çekirdek matrislerini %100 yerel düzenleyin.', uploadBtn: 'Görsel seç', loadSample: 'Örnek', dropHint: 'PNG, JPG veya WebP bırakın.', sizeLabel: 'Matris boyutu', presetsLabel: '16 Hazır Ayar', presets: { identity: 'Birim (Sıfırla)', 'box-blur-3': 'Kutu Bulanıklık 3×3', 'box-blur-5': 'Kutu Bulanıklık 5×5', 'gaussian-3': 'Gauss 3×3', 'gaussian-5': 'Gauss 5×5', 'gaussian-7': 'Gauss 7×7', 'motion-blur-h': 'Yatay Hareket', sharpen: 'Keskinleştir', 'sharpen-strong': 'Güçlü Keskin', 'unsharp-5': 'Keskinlik Maskesi 5×5', 'edge-4': 'Kenar (4 komşu)', 'edge-8': 'Kenar (8 komşu)', 'sobel-h': 'Sobel Yatay', 'sobel-v': 'Sobel Dikey', emboss: 'Kabartma (Emboss)', 'gray-relief': 'Gri Rölyef' }, matrixTitle: 'Etkileşimli Çekirdek Ağırlıkları', kernelSumLabel: 'Toplam', divisorLabel: 'Bölen', normalizeBtn: 'Normalize Et', offsetLabel: 'Ofset', absoluteValue: 'Mutlak Değer', edgeHandlingLabel: 'Kenar İşleme', edges: { extend: 'Uzat', mirror: 'Ayna', wrap: 'Sar (Wrap)', transparent: 'Şeffaf' }, iterationsLabel: 'Tekrar', strengthLabel: 'Güç', grayscaleToggle: 'Gri Tonlama', invertToggle: 'Renk Ters Çevir', transparencyToggle: 'Alfa Filtrele', viewSplit: 'Önce / Sonra', viewAfter: 'Sonuç', viewBefore: 'Orijinal', downloadPng: 'HD PNG İndir', dimensionsStat: 'Boyut', timeStat: 'Süre', resetBtn: 'Sıfırla', processingLabel: 'Uygulanıyor...', localNote: '%100 yerel tarayıcı işlemi.', compareTitle: 'Filtre Kılavuzu', compareCols: ['Aile', 'Toplam / Ofset', 'Etki'], compareRows: [['Bulanıklık', 'Pozitif normalize', 'Gürültü azaltır'], ['Keskinleştir', 'Toplam = 1', 'Detay vurgular'], ['Kenar / Sobel', 'Toplam = 0 + Abs', 'Sınırları ayırır'], ['Kabartma', '+ Offset 128', '3B derinlik']] },
  id: { heading: 'Matriks Konvolusi & Lab Kernel', subheading: 'Edit kernel 3×3, 5×5, atau 7×7 dengan desimal & angka negatif, 16 preset, divisor, offset, dan mode tepi 100% lokal.', uploadBtn: 'Pilih gambar', loadSample: 'Contoh', dropHint: 'Seret PNG, JPG, atau WebP ke sini.', sizeLabel: 'Ukuran matriks', presetsLabel: '16 Preset Siap Pakai', presets: { identity: 'Identitas', 'box-blur-3': 'Box Blur 3×3', 'box-blur-5': 'Box Blur 5×5', 'gaussian-3': 'Gaussian 3×3', 'gaussian-5': 'Gaussian 5×5', 'gaussian-7': 'Gaussian 7×7', 'motion-blur-h': 'Motion Blur H', sharpen: 'Pertajam', 'sharpen-strong': 'Pertajam Kuat', 'unsharp-5': 'Masker Penajam 5×5', 'edge-4': 'Tepi 4 tetangga', 'edge-8': 'Tepi 8 tetangga', 'sobel-h': 'Sobel Horizontal', 'sobel-v': 'Sobel Vertikal', emboss: 'Emboss', 'gray-relief': 'Relief Abu' }, matrixTitle: 'Bobot Kernel Interaktif', kernelSumLabel: 'Jumlah', divisorLabel: 'Pembagi', normalizeBtn: 'Normalisasi', offsetLabel: 'Offset', absoluteValue: 'Nilai Absolut', edgeHandlingLabel: 'Penanganan Tepi', edges: { extend: 'Perluas', mirror: 'Cermin', wrap: 'Bungkus (Wrap)', transparent: 'Transparan' }, iterationsLabel: 'Iterasi', strengthLabel: 'Kekuatan', grayscaleToggle: 'Grayscale', invertToggle: 'Balik Warna', transparencyToggle: 'Filter Alfa', viewSplit: 'Sebelum / Sesudah', viewAfter: 'Hasil', viewBefore: 'Asli', downloadPng: 'Unduh PNG HD', dimensionsStat: 'Dimensi', timeStat: 'Waktu', resetBtn: 'Reset', processingLabel: 'Menerapkan...', localNote: '100% lokal di browser.', compareTitle: 'Panduan filter', compareCols: ['Kategori', 'Jumlah / Offset', 'Efek'], compareRows: [['Blur', 'Positif ternormalisasi', 'Kurangi noise'], ['Sharpen', 'Jumlah = 1', 'Pertegas detail'], ['Tepi', 'Jumlah = 0 + Abs', 'Isolasi garis'], ['Emboss', '+ Offset 128', 'Efek timbul 3D']] },
};
export const CONVOLUTION_UI: Record<Language, ConvolutionUiStrings> = {
  ..._CONVOLUTION_UI_BASE,
  ur: {
    heading: 'کنوولوشن میٹرکس اور کرنل لیب',
    subheading: 'اعشاریہ اور منفی قدروں کے ساتھ انٹرایکٹو 3×3، 5×5، یا 7×7 کرنلز میں ترمیم کریں، 16 بلٹ ان پری سیٹس آزمائیں، اور ڈِوائزر، آف سیٹ، ایج ریپنگ اور تکرار کو منظم کریں — 100٪ لوکل۔',
    uploadBtn: 'تصویر منتخب کریں',
    loadSample: 'نمونہ لوڈ کریں',
    dropHint: 'یہاں PNG، JPG، WebP یا شفاف لوگو ڈراپ کریں — سب کچھ آپ کے براؤزر میں مقامی طور پر چلتا ہے۔',
    sizeLabel: 'میٹرکس سائز',
    presetsLabel: '16 بلٹ ان کرنل پری سیٹس',
    presets: {
      identity: 'شناخت (ری سیٹ)',
      'box-blur-3': 'باکس بلر 3×3',
      'box-blur-5': 'باکس بلر 5×5',
      'gaussian-3': 'گاشین بلر 3×3',
      'gaussian-5': 'گاشین بلر 5×5',
      'gaussian-7': 'گاشین بلر 7×7',
      'motion-blur-h': 'موشن بلر (افقی)',
      sharpen: 'تیز کریں',
      'sharpen-strong': 'شدید تیزی',
      'unsharp-5': 'ان شارپ ماسک 5×5',
      'edge-4': 'کناروں کی شناخت (4-ہمسایہ)',
      'edge-8': 'کناروں کی شناخت (8-ہمسایہ)',
      'sobel-h': 'سوبیل افقی',
      'sobel-v': 'سوبیل عمودی',
      emboss: 'ایمباس',
      'gray-relief': 'گرے ریلیف',
    },
    matrixTitle: 'انٹرایکٹو کرنل اوزان (اعشاریہ اور منفی)',
    kernelSumLabel: 'اوزان کا مجموعہ',
    divisorLabel: 'تقسیم کنندہ (Divisor)',
    normalizeBtn: 'نارملائز کریں',
    offsetLabel: 'آف سیٹ',
    absoluteValue: 'مطلق قدر (± کنارے دکھائیں)',
    edgeHandlingLabel: 'کناروں کی ہینڈلنگ',
    edges: {
      extend: 'پھیلائیں',
      mirror: 'آئینہ',
      wrap: 'گرد لپیٹیں',
      transparent: 'شفاف',
    },
    iterationsLabel: 'تکرار',
    strengthLabel: 'شدت کا امتزاج',
    grayscaleToggle: 'گرے اسکیل',
    invertToggle: 'رنگ الٹیں',
    transparencyToggle: 'شفافیت فلٹر کریں',
    viewSplit: 'پہلے / بعد موازنہ',
    viewAfter: 'فلٹر شدہ',
    viewBefore: 'اصل',
    downloadPng: 'ایچ ڈی PNG ڈاؤن لوڈ کریں',
    dimensionsStat: 'طول و عرض',
    timeStat: 'وقت',
    resetBtn: 'ری سیٹ',
    processingLabel: 'لاگو ہو رہا ہے...',
    localNote: 'تمام میٹرکس کنوولوشن پاسز بغیر کسی اپ لوڈ کے 100٪ آپ کے براؤزر میں چلتے ہیں۔',
    compareTitle: 'کرنل فلٹر خاندانوں کا فوری رہنما',
    compareCols: ['قسم', 'مجموعہ / آف سیٹ رویہ', 'بصری اثر'],
    compareRows: [
      ['بلر / نرمی', 'مثبت اور نارملائزڈ (مجموعہ = ڈِوائزر)', 'روشنی برقرار رکھتے ہوئے شور اور باریکیوں کو نرم کرتا ہے'],
      ['تیزی / ان شارپ', 'بلند مثبت مرکز، منفی حلقہ (مجموعہ = 1)', 'باریک بناوٹ کو تیز اور مقامی کنٹراسٹ بڑھاتا ہے'],
      ['کنارے / سوبیل', 'صفر مجموعہ (+ مطلق قدر)', 'تیز روشنی یا رنگ کی تبدیلیوں کو الگ کرتا ہے'],
      ['ایمباس / ریلیف', 'متقابل قطری (+ آف سیٹ 128)', 'تھری ڈی ابھری یا کندہ گہرائی پیدا کرتا ہے'],
    ],
  },
};

function mkFaqs(items: Array<[string, string]>): ConvolutionFaqItem[] {
  return items.map(([question, answer]) => ({ question, answer }));
}

export const CONVOLUTION_FAQS_BY_LANG: Partial<Record<Language, ConvolutionFaqItem[]>> = {
  es: mkFaqs([
    ['¿Qué tamaños de matriz admite?', '3×3, 5×5 y 7×7 con valores decimales y negativos en tiempo real.'],
    ['¿Para qué sirve Normalizar?', 'Ajusta el divisor a la suma de los pesos para mantener el brillo original.'],
    ['¿Se suben las imágenes?', 'No, todo ocurre 100% en tu navegador.'],
  ]),
  fr: mkFaqs([
    ['Quelles tailles de noyau sont gérées ?', '3×3, 5×5 et 7×7 avec décimales et valeurs négatives.'],
    ['À quoi sert Normaliser ?', 'Aligne le diviseur sur la somme des poids pour préserver la luminosité.'],
    ['Traitement local ?', 'Oui, 100% sans envoi serveur.'],
  ]),
  de: mkFaqs([
    ['Welche Kernelgrößen gibt es?', '3×3, 5×5 und 7×7 mit Dezimal- und Negativwerten.'],
    ['Was bewirkt Normalisieren?', 'Setzt den Divisor auf die Gewichtssumme, um die Helligkeit zu erhalten.'],
    ['Läuft alles lokal?', 'Ja, 100% im Browser ohne Uploads.'],
  ]),
  it: mkFaqs([
    ['Quali dimensioni sono supportate?', '3×3, 5×5 e 7×7 con decimali e numeri negativi.'],
    ['A cosa serve Normalizza?', 'Imposta il divisore alla somma dei pesi per preservare la luminosità.'],
    ['Elaborazione locale?', 'Sì, al 100% nel browser.'],
  ]),
  pt: mkFaqs([
    ['Quais tamanhos existem?', '3×3, 5×5 e 7×7 com números decimais e negativos.'],
    ['Para que serve Normalizar?', 'Ajusta o divisor à soma dos pesos para preservar o brilho.'],
    ['100% local?', 'Sim, sem upload para servidores.'],
  ]),
  ru: mkFaqs([
    ['Какие размеры матриц доступны?', '3×3, 5×5 и 7×7 с дробными и отрицательными числами.'],
    ['Зачем нужна нормализация?', 'Устанавливает делитель равным сумме весов для сохранения яркости.'],
    ['Файлы остаются локально?', 'Да, 100% в браузере.'],
  ]),
  zh: mkFaqs([
    ['支持哪些卷积核尺寸？', '支持 3×3、5×5 和 7×7，并可输入小数和负数。'],
    ['自动归一化有什么作用？', '将除数设为权重总和，防止图像变亮或变暗。'],
    ['图片会上传吗？', '不会，全程本地处理。'],
  ]),
  ja: mkFaqs([
    ['対応行列サイズは？', '3×3・5×5・7×7（小数・負数対応）。'],
    ['正規化ボタンの効果は？', '除数を重み合計に合わせて明るさを保ちます。'],
    ['ローカル処理？', 'はい、100% ブラウザ内です。'],
  ]),
  ko: mkFaqs([
    ['지원 행렬 크기는?', '소수·음수를 지원하는 3×3, 5×5, 7×7.'],
    ['정규화 기능은 무엇인가요?', '제수를 가중치 합계로 맞춰 밝기를 유지합니다.'],
    ['로컬에서 동작하나요?', '네, 100% 브라우저 처리입니다.'],
  ]),
  hi: mkFaqs([
    ['कौन से मैट्रिक्स आकार हैं?', '3×3, 5×5 और 7×7 (दशमलव और ऋणात्मक सहित)।'],
    ['नॉर्मलाइज़ क्या करता है?', 'ब्राइटनेस बनाए रखने के लिए भाजक को भार योग के बराबर सेट करता है।'],
    ['क्या यह लोकल है?', 'हाँ, 100% ब्राउज़र में।'],
  ]),
  bn: mkFaqs([
    ['কোন ম্যাট্রিক্স আকার চলে?', 'দশমিক ও ঋণাত্মকসহ 3×3, 5×5 এবং 7×7।'],
    ['নরমালাইজ কী করে?', 'উজ্জ্বলতা ধরে রাখতে ভাজককে মোট মানের সমান করে।'],
    ['সম্পূর্ণ লোকাল?', 'হ্যাঁ, ১০০% ব্রাউজারে।'],
  ]),
  tr: mkFaqs([
    ['Hangi matris boyutları var?', 'Ondalık ve negatif destekli 3×3, 5×5 ve 7×7.'],
    ['Normalize ne işe yarar?', 'Parlaklığı korumak için böleni ağırlık toplamına eşitler.'],
    ['Yerel mi çalışır?', 'Evet, %100 tarayıcıda.'],
  ]),
  id: mkFaqs([
    ['Ukuran matriks apa saja?', '3×3, 5×5, dan 7×7 dengan dukungan desimal & negatif.'],
    ['Fungsi Normalisasi?', 'Menyesuaikan pembagi ke jumlah bobot agar kecerahan tetap terjaga.'],
    ['100% lokal?', 'Ya, tanpa unggah file.'],
  ]),
  ur: mkFaqs([
    ['کون سے میٹرکس سائز دستیاب ہیں؟', 'اعشاریہ اور منفی قدروں کے ساتھ 3×3، 5×5 اور 7×7۔'],
    ['نارملائز کا کیا کام ہے؟', 'تقسیم کنندہ کو اوزان کے مجموعے کے برابر کر دیتا ہے تاکہ روشنی برقرار رہے۔'],
    ['کیا یہ 100٪ لوکل ہے؟', 'جی ہاں، بغیر کسی فائل اپ لوڈ کے۔'],
  ]),
};
