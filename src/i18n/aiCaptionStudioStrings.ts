import type { Language } from '../types/tools.ts';

export interface AiCaptionFaqItem {
  q: string;
  a: string;
}

export interface AiCaptionSeoLocale {
  title: string;
  h1: string;
  metaDescription: string;
  shortDesc: string;
  keywords: string[];
  faqs: AiCaptionFaqItem[];
}

export interface AiCaptionUiStrings {
  badgePrivacy: string;
  title: string;
  subtitle: string;
  sampleDemoBtn: string;
  recordMicBtn: string;
  stopMicBtn: string;
  uploadDropPrompt: string;
  transcribeBtn: string;
  pauseCancelBtn: string;
  resumeBtn: string;
  consentTitle: string;
  consentBody: string;
  consentAcceptBtn: string;
  consentCancelBtn: string;
  missingModelBanner: string;
  tabTranscript: string;
  tabStyle: string;
  tabInsights: string;
  tabExport: string;
  tabBatch: string;
  removeFillersBtn: string;
  removeSilenceBtn: string;
  autoSpeakersBtn: string;
  autoEmojiBtn: string;
  arabicNumeralsBtn: string;
  exportVideoBtn: string;
  exportSubtitlesBtn: string;
  brandKitBtn: string;
  saveProjectBtn: string;
  loadProjectBtn: string;
  glossaryPlaceholder: string;
  searchPlaceholder: string;
  replacePlaceholder: string;
  replaceAllBtn: string;
  chaptersHeading: string;
  summaryHeading: string;
  viralMomentsHeading: string;
  viralDisclaimer: string;
  bilingualBtn: string;
  reducedMotionLabel: string;
  clearCacheBtn: string;
  localCacheReady: string;
  localCacheMissing: string;
  exportClipBtn: string;
  thumbnailBtn: string;
}

export const AI_CAPTION_STUDIO_SEO: Record<Language, AiCaptionSeoLocale> = {
  en: {
    title: 'Free AI Video Captions & Audio Transcription Studio (Private, In-Browser) — Functivo',
    h1: 'AI Video Captions & Transcription Studio',
    metaDescription:
      'Auto-transcribe video and audio in 99+ languages and add animated TikTok, Reels & Shorts captions 100% locally in your browser. Zero upload, private.',
    shortDesc:
      '100% private in-browser AI transcription, text-based video cutting, 36 animated caption styles, and WebCodecs MP4/SRT/VTT/ASS export.',
    keywords: [
      'ai video captions generator',
      'offline whisper transcription browser',
      'arabic video subtitles generator',
      'tiktok reels animated captions free',
      'edit video by editing text free',
    ],
    faqs: [
      {
        q: 'Are my videos and audio uploaded to a server?',
        a: 'Never. Audio extraction, voice activity detection, Whisper AI speech recognition, transcript editing, and WebCodecs MP4/WebM rendering all run 100% locally inside your browser. Your media never leaves your device.',
      },
      {
        q: 'Why does the first transcription download a Whisper AI model (~75–480 MB)?',
        a: 'Because transcription executes locally on your CPU or GPU without cloud APIs, the quantized ONNX Whisper weights must be cached in your browser once. Subsequent sessions load instantly from the local Cache API, even offline.',
      },
      {
        q: 'Does it support Arabic (MSA and dialects) and mixed Arabic+English speech?',
        a: 'Yes. Selecting Small or Medium with Arabic (or Auto-Detect) handles Modern Standard Arabic, regional dialects, and mixed Arabic+English code-switching. Custom glossary terms and RTL caption fonts (Cairo, Tajawal, Noto Naskh, Noto Nastaliq Urdu) ensure clean connected rendering.',
      },
      {
        q: 'Which video, audio, and subtitle formats are supported?',
        a: 'Inputs include MP4, WebM, MOV, MP3, WAV, M4A, OGG, and direct microphone recording. Exports cover MP4 (H.264+AAC), WebM (VP9+Opus), SRT, VTT, ASS (Karaoke), LRC, TXT, Markdown, DOCX, CSV, JSON, and CMX 3600 EDL cut lists.',
      },
      {
        q: 'Can I edit the transcript to cut parts of the video?',
        a: 'Yes. Deleting words, removing filler words, or auto-trimming silent pauses updates a non-destructive cut list. Both the timeline playback and final MP4/WebM video export automatically splice out deleted sections with smooth audio crossfades.',
      },
      {
        q: 'How fast does it run?',
        a: 'On devices with WebGPU enabled, Whisper typically runs at 4x–12x faster than real time. On WebAssembly CPU fallback, Tiny and Base models transcribe quickly while Small and Medium trade extra time for higher multilingual accuracy.',
      },
    ],
  },
  ar: {
    title: 'استوديو الترجمة التلقائية وتفريغ الفيديو بالذكاء الاصطناعي (مجاناً وبخصوصية تامة) — Functivo',
    h1: 'استوديو الترجمة التلقائية وتفريغ الفيديو بالذكاء الاصطناعي',
    metaDescription:
      'حوّل الفيديو والصوت إلى نصوص وترجمة احترافية متحركة لـ TikTok و Reels والبودكاست داخل متصفحك 100% بدون رفع الملفات لأي خادم. مجاني تماماً ويدعم العربية.',
    shortDesc:
      'تفريغ صوتي ذكي محلي بالمتصفح، قص الفيديو عبر النص، 36 نمط ترجمة متحركة بالخطوط العربية، وتصدير MP4 و SRT و DOCX.',
    keywords: [
      'استوديو الترجمة التلقائية للفيديو',
      'تفريغ الفيديو والصوت إلى نص مجاناً',
      'ترجمة ريلز وتيك توك تلقائياً بالعربي',
      'تعديل الفيديو عبر تعديل النص',
      'تحويل الصوت لنص بدون نت',
    ],
    faqs: [
      {
        q: 'هل يتم رفع ملفات الفيديو أو الصوت إلى أي خادم؟',
        a: 'إطلاقاً. جميع عمليات فصل الصوت، كشف الكلام، تشغيل نموذج Whisper AI، تحرير النص، وتصدير الفيديو عبر WebCodecs تتم 100% محلياً داخل متصفحك دون مغادرة ملفاتك لجهازك.',
      },
      {
        q: 'لماذا يقوم التشغيل الأول بتنزيل نموذج الذكاء الاصطناعي (~75 إلى 480 ميجابايت)؟',
        a: 'لأن التفريغ يعمل مباشرة على جهازك بدون خوادم سحابية، يتم حفظ ملفات النموذج المضغوطة داخل ذاكرة المتصفح مرة واحدة فقط بعد موافقتك، وبعدها يعمل الاستوديو فوراً وحتى بدون إنترنت.',
      },
      {
        q: 'هل يدعم العربية (الفصحى واللهجات) والكلام المختلط عربي وإنجليزي؟',
        a: 'نعم. يوفّر نموذجا Small و Medium دقة عالية للفصحى واللهجات العربية والمحتوى المختلط مع الإنجليزية، مع معجم مصطلحات مخصص وخطوط عربية أصلية (Cairo و Tajawal و Noto Naskh و Noto Nastaliq Urdu) دون تقطع الحروف.',
      },
      {
        q: 'ما هي صيغ الفيديو والصوت والترجمة المدعومة؟',
        a: 'يدعم استيراد MP4 و WebM و MOV و MP3 و WAV و M4A و OGG وتسجيل الميكروفون، وتصدير فيديو MP4 و WebM بترجمة مدمجة إضافةً إلى ملفات SRT و VTT و ASS كاريوكي و LRC و TXT و Markdown و DOCX و CSV و JSON و EDL.',
      },
      {
        q: 'هل يمكنني تعديل النص لقص أجزاء من الفيديو مباشرة؟',
        a: 'نعم. عند حذف أي كلمة أو إزالة كلمات التردد أو حذف الصمت تلقائياً، ينشئ الاستوديو قائمة قص غير تدميرية تطبق تلقائياً على المعاينة وتصدير الفيديو النهائي مع تلاشي صوتي ناعم.',
      },
      {
        q: 'ما سرعة المعالجة؟',
        a: 'عند توفر WebGPU في المتصفح تصل السرعة إلى 4×–12× أسرع من الزمن الحقيقي، وفي وضع المعالج WASM يعمل نموذجا Tiny و Base بسرعة كبيرة بينما يمنحك Small و Medium أقصى دقة.',
      },
    ],
  },
  es: {
    title: 'Estudio Gratis de Subtítulos IA y Transcripción en el Navegador — Functivo',
    h1: 'Estudio de Subtítulos IA y Transcripción de Video',
    metaDescription:
      'Transcribe video y audio en más de 99 idiomas y añade subtítulos animados para TikTok, Reels y Shorts 100% en tu navegador. Sin subir archivos, gratis y privado.',
    shortDesc: 'Transcripción Whisper privada en el navegador, edición de video por texto, 36 estilos animados y exportación MP4/SRT/DOCX.',
    keywords: ['subtitulos ia video gratis', 'transcripcion audio local whisper'],
    faqs: [
      {
        q: '¿Se suben mis videos o audios a algún servidor?',
        a: 'Nunca. Todo el procesamiento (extracción de audio, Whisper IA, edición de texto y exportación MP4/WebM) ocurre 100% en tu navegador.',
      },
      {
        q: '¿Por qué la primera transcripción descarga un modelo Whisper (~75–480 MB)?',
        a: 'Para funcionar sin servidores externos, el modelo se guarda en la caché local del navegador una sola vez tras tu confirmación y luego funciona incluso sin conexión.',
      },
      {
        q: '¿Soporta árabe y habla bilingüe mixta?',
        a: 'Sí. Los modelos Small y Medium soportan árabe estándar, dialectos y mezcla de idiomas con fuentes RTL completas.',
      },
      {
        q: '¿Qué formatos de video, audio y subtítulos admite?',
        a: 'Admite MP4, WebM, MOV, MP3, WAV, M4A y OGG; exporta MP4, WebM, SRT, VTT, ASS, LRC, TXT, Markdown, DOCX, CSV, JSON y EDL.',
      },
      {
        q: '¿Puedo cortar el video editando el texto?',
        a: 'Sí. Eliminar palabras, muletillas o silencios actualiza cortes no destructivos aplicados al reproductor y a la exportación MP4/WebM.',
      },
      {
        q: '¿Qué tan rápido funciona?',
        a: 'Con WebGPU suele superar 4x–12x en tiempo real; en WASM los modelos Tiny y Base son muy ágiles.',
      },
    ],
  },
  fr: {
    title: 'Studio Gratuit de Sous-titres IA & Transcription Vidéo Locale — Functivo',
    h1: 'Studio de Sous-titres IA et Transcription Vidéo',
    metaDescription:
      'Transcrivez vos vidéos et audios en 99+ langues et créez des sous-titres animés TikTok & Reels 100% dans votre navigateur. Aucun envoi, gratuit et privé.',
    shortDesc: 'Transcription locale Whisper, montage vidéo par le texte, 36 styles animés et export MP4/SRT/VTT/ASS/DOCX.',
    keywords: ['sous titres ia navigateur', 'transcription audio locale gratuite'],
    faqs: [
      {
        q: 'Mes vidéos et fichiers audio sont-ils envoyés sur un serveur ?',
        a: 'Jamais. L’extraction audio, Whisper IA, le montage et l’exportation WebCodecs s’exécutent 100% localement dans votre navigateur.',
      },
      {
        q: 'Pourquoi faut-il télécharger un modèle Whisper (~75–480 Mo) la première fois ?',
        a: 'Le modèle est mis en cache localement une seule fois avec votre accord afin d’exécuter la reconnaissance vocale hors ligne et en toute confidentialité.',
      },
      {
        q: 'L’arabe et le discours bilingue mixte sont-ils pris en charge ?',
        a: 'Oui, avec rendu RTL natif, polices Cairo/Tajawal/Noto et modèles Small/Medium multilingues.',
      },
      {
        q: 'Quels formats vidéo, audio et sous-titres sont supportés ?',
        a: 'Import MP4, WebM, MOV, MP3, WAV, M4A, OGG ; export MP4, WebM, SRT, VTT, ASS, LRC, TXT, Markdown, DOCX, CSV, JSON et EDL.',
      },
      {
        q: 'Puis-je couper la vidéo en supprimant du texte ?',
        a: 'Oui. La suppression de mots, hésitations ou silences crée une liste de coupes non destructive appliquée à l’export vidéo.',
      },
      {
        q: 'Quelle est la vitesse d’exécution ?',
        a: 'Avec WebGPU, comptez généralement 4x à 12x le temps réel ; en WASM, Tiny et Base restent rapides.',
      },
    ],
  },
  de: {
    title: 'Kostenloses KI-Untertitel & Transkriptions-Studio im Browser — Functivo',
    h1: 'KI-Video-Untertitel & Transkriptions-Studio',
    metaDescription:
      'Transkribiere Videos & Audio in 99+ Sprachen mit animierten TikTok-, Reels- & Shorts-Untertiteln direkt im Browser. 100% privat ohne Upload.',
    shortDesc: 'Lokale Whisper-Transkription, Videoschnitt über Text, 36 Animations-Presets sowie MP4-, SRT-, VTT-, ASS- und DOCX-Export.',
    keywords: ['ki untertitel browser', 'whisper transkription lokal'],
    faqs: [
      {
        q: 'Werden meine Videos oder Audiodateien hochgeladen?',
        a: 'Nein. Audio-Extraktion, Whisper-KI, Textschnitt und WebCodecs-Rendering laufen vollständig lokal in Ihrem Browser.',
      },
      {
        q: 'Warum wird beim ersten Start ein Whisper-Modell (~75–480 MB) geladen?',
        a: 'Das Modell wird einmalig mit Ihrer Zustimmung im Browser-Cache gespeichert und funktioniert danach offline.',
      },
      {
        q: 'Werden Arabisch und gemischtsprachige Aufnahmen unterstützt?',
        a: 'Ja, inklusive echtem RTL-Rendering, arabischen Schriften und mehrsprachigem Small/Medium-Modell.',
      },
      {
        q: 'Welche Formate werden unterstützt?',
        a: 'MP4, WebM, MOV, MP3, WAV, M4A, OGG als Eingabe; MP4, WebM, SRT, VTT, ASS, LRC, TXT, Markdown, DOCX, CSV, JSON und EDL als Export.',
      },
      {
        q: 'Kann ich das Video durch Bearbeiten des Transkripts schneiden?',
        a: 'Ja. Gelöschte Wörter, Füllwörter und Stille werden als nicht-destruktive Schnittliste direkt im Export angewendet.',
      },
      {
        q: 'Wie schnell arbeitet das Studio?',
        a: 'Mit WebGPU häufig 4x–12x schneller als Echtzeit; unter WASM laufen Tiny und Base zügig.',
      },
    ],
  },
  pt: {
    title: 'Estúdio Grátis de Legendas IA e Transcrição no Navegador — Functivo',
    h1: 'Estúdio de Legendas IA e Transcrição de Vídeo',
    metaDescription:
      'Transcreva vídeos e áudios em 99+ idiomas com legendas animadas para TikTok e Reels direto no navegador. 100% privado, grátis e sem upload.',
    shortDesc: 'Transcrição Whisper local, corte de vídeo via texto, 36 estilos animados e exportação MP4/SRT/VTT/ASS/DOCX.',
    keywords: ['legendas ia video gratis', 'transcrever audio navegador'],
    faqs: [
      {
        q: 'Meus vídeos e áudios são enviados para um servidor?',
        a: 'Nunca. Todo o processamento ocorre 100% localmente no seu navegador.',
      },
      {
        q: 'Por que a primeira transcrição baixa um modelo Whisper (~75–480 MB)?',
        a: 'O modelo fica armazenado uma única vez no cache local para rodar offline com privacidade total.',
      },
      {
        q: 'Suporta árabe e fala bilíngue mista?',
        a: 'Sim, com suporte completo a RTL, fontes árabes e glossário personalizado.',
      },
      {
        q: 'Quais formatos de mídia e legenda são aceitos?',
        a: 'MP4, WebM, MOV, MP3, WAV, M4A, OGG na entrada e MP4, WebM, SRT, VTT, ASS, LRC, TXT, MD, DOCX, CSV, JSON e EDL na saída.',
      },
      {
        q: 'Posso cortar o vídeo editando o texto?',
        a: 'Sim, apagar palavras, vícios ou silêncios cria cortes não destrutivos aplicados ao vídeo final.',
      },
      {
        q: 'Qual é a velocidade?',
        a: 'Com WebGPU roda de 4x a 12x mais rápido que o tempo real.',
      },
    ],
  },
  it: {
    title: 'Studio Gratuito Sottotitoli IA e Trascrizione nel Browser — Functivo',
    h1: 'Studio Sottotitoli IA e Trascrizione Video',
    metaDescription:
      'Trascrivi video e audio in 99+ lingue e crea sottotitoli animati per TikTok, Reels e Shorts direttamente nel browser. Gratis, privato, zero upload.',
    shortDesc: 'Trascrizione Whisper locale, taglio video dal testo, 36 stili animati ed export MP4/SRT/VTT/ASS/DOCX.',
    keywords: ['sottotitoli ia video gratis', 'trascrizione locale browser'],
    faqs: [
      {
        q: 'I miei video e file audio vengono caricati su un server?',
        a: 'Mai. Tutto avviene al 100% localmente nel tuo browser.',
      },
      {
        q: 'Perché al primo avvio scarica un modello Whisper (~75–480 MB)?',
        a: 'Viene salvato una sola volta nella cache locale del browser per funzionare anche offline.',
      },
      {
        q: 'Supporta l’arabo e discorsi bilingui misti?',
        a: 'Sì, con rendering RTL nativo, font arabi dedicati e modelli multilingue.',
      },
      {
        q: 'Quali formati video, audio e sottotitoli sono supportati?',
        a: 'MP4, WebM, MOV, MP3, WAV, M4A, OGG in ingresso; MP4, WebM, SRT, VTT, ASS, LRC, TXT, MD, DOCX, CSV, JSON ed EDL in uscita.',
      },
      {
        q: 'Posso tagliare il video modificando il testo?',
        a: 'Sì, eliminando parole o pause silenziose si aggiorna la cut-list non distruttiva applicata all’export.',
      },
      {
        q: 'Quanto è veloce?',
        a: 'Con WebGPU raggiunge 4x–12x il tempo reale; in WASM Tiny e Base sono molto rapidi.',
      },
    ],
  },
  ru: {
    title: 'Бесплатная ИИ-студия субтитров и транскрибации в браузере — Functivo',
    h1: 'ИИ-студия субтитров и транскрибации видео',
    metaDescription:
      'Распознавайте речь из видео и аудио на 99+ языках с анимированными субтитрами для TikTok и Reels прямо в браузере. 100% приватно и бесплатно.',
    shortDesc: 'Локальная ИИ-транскрибация Whisper, монтаж видео по тексту, 36 стилей и экспорт MP4/SRT/VTT/ASS/DOCX.',
    keywords: ['ии субтитры видео браузер', 'транскрибация без загрузки на сервер'],
    faqs: [
      {
        q: 'Загружаются ли мои видео и аудио на сервер?',
        a: 'Никогда. Вся обработка и рендеринг WebCodecs выполняются 100% локально в браузере.',
      },
      {
        q: 'Зачем при первом запуске загружается модель Whisper (~75–480 МБ)?',
        a: 'Модель кэшируется в браузере один раз с вашего согласия, чтобы затем работать локально и офлайн.',
      },
      {
        q: 'Поддерживается ли арабский и смешанная двуязычная речь?',
        a: 'Да, с корректным RTL-рендерингом и арабскими шрифтами.',
      },
      {
        q: 'Какие форматы поддерживаются?',
        a: 'Вход: MP4, WebM, MOV, MP3, WAV, M4A, OGG. Выход: MP4, WebM, SRT, VTT, ASS, LRC, TXT, MD, DOCX, CSV, JSON, EDL.',
      },
      {
        q: 'Можно ли вырезать фрагменты видео через текст?',
        a: 'Да, удаление слов, слов-паразитов и тишины формирует неразрушающий список монтажных склеек.',
      },
      {
        q: 'Насколько быстро это работает?',
        a: 'С WebGPU обычно в 4–12 раз быстрее реального времени.',
      },
    ],
  },
  zh: {
    title: '免费浏览器本地 AI 视频字幕与语音转写工作室 — Functivo',
    h1: 'AI 视频字幕与语音转写工作室',
    metaDescription:
      '在浏览器本地 100% 离线识别 99+ 种语言音视频并生成 TikTok、Reels 动态字幕，支持文本剪辑视频与 MP4/SRT/DOCX 导出，无需上传隐私文件。',
    shortDesc: '纯浏览器本地 Whisper 转写、文字剪辑视频、36 种动态字幕样式与 MP4/SRT/ASS/DOCX 导出。',
    keywords: ['浏览器本地视频字幕', '免费AI语音转文字'],
    faqs: [
      {
        q: '我的视频和音频会上传到服务器吗？',
        a: '绝对不会。音频提取、Whisper 语音识别、文本剪辑和 MP4 导出均 100% 在您的浏览器本地完成。',
      },
      {
        q: '为什么首次转写需要下载约 75–480 MB 的模型？',
        a: '模型会在您同意后缓存至浏览器本地 Cache，以便后续秒开且支持离线使用。',
      },
      {
        q: '是否支持阿拉伯语及多语混说？',
        a: '支持。Small 与 Medium 模型配合专用阿语/乌尔都语字体可完整渲染 RTL 字幕。',
      },
      {
        q: '支持哪些音视频与字幕格式？',
        a: '支持 MP4、WebM、MOV、MP3、WAV、M4A、OGG 输入；支持 MP4、WebM、SRT、VTT、ASS、LRC、TXT、MD、DOCX、CSV、JSON、EDL 导出。',
      },
      {
        q: '能通过删改文字直接剪辑视频吗？',
        a: '可以。删除字词、语气词或静音片段会生成无损剪辑表并自动应用到导出的视频中。',
      },
      {
        q: '运行速度如何？',
        a: '开启 WebGPU 通常可达实时速度的 4–12 倍；CPU WASM 下 Tiny 和 Base 同样非常流畅。',
      },
    ],
  },
  ja: {
    title: '無料ブラウザ完結 AI 動画字幕・文字起こしスタジオ — Functivo',
    h1: 'AI 動画字幕・文字起こしスタジオ',
    metaDescription:
      '99以上の言語に対応した動画・音声の自動文字起こしとTikTok/Reels風アニメーション字幕をブラウザ内で完全ローカル処理。サーバー送信ゼロで無料。',
    shortDesc: 'ローカル Whisper 文字起こし、テキスト編集連動カット、36種の字幕スタイル、MP4/SRT/DOCX書き出し対応。',
    keywords: ['ai 動画字幕 無料 ブラウザ', 'ローカル 文字起こし whisper'],
    faqs: [
      {
        q: '動画や音声はサーバーにアップロードされますか？',
        a: 'いいえ。音声抽出から文字起こし、MP4書き出しまで100%ブラウザ内で完結します。',
      },
      {
        q: '初回に約75〜480MBのモデルをダウンロードするのはなぜですか？',
        a: 'ローカルAI推論のため一度だけキャッシュに保存され、2回目以降はオフラインでも即座に動作します。',
      },
      {
        q: 'アラビア語や多言語混在の発話に対応していますか？',
        a: 'はい。RTL専用フォントとSmall/Mediumモデルにより高精度で自然な字幕を描画できます。',
      },
      {
        q: '対応フォーマットは何ですか？',
        a: 'MP4/WebM/MOV/MP3/WAV/M4A/OGG入力と、MP4/WebM/SRT/VTT/ASS/LRC/TXT/MD/DOCX/CSV/JSON/EDL出力に対応しています。',
      },
      {
        q: 'テキストを消すだけで動画をカットできますか？',
        a: 'はい。単語やフィラー・無音の削除が非破壊カットリストとして動画書き出しに反映されます。',
      },
      {
        q: '処理速度はどのくらいですか？',
        a: 'WebGPU環境では実時間の4〜12倍速で動作します。',
      },
    ],
  },
  ko: {
    title: '무료 브라우저 로컬 AI 영상 자막 및 음성 받아쓰기 스튜디오 — Functivo',
    h1: 'AI 영상 자막 및 받아쓰기 스튜디오',
    metaDescription:
      '99개 이상의 언어를 브라우저에서 100% 로컬로 받아쓰고 TikTok·Reels 애니메이션 자막과 텍스트 기반 영상 컷편집을 무료로 진행하세요.',
    shortDesc: '로컬 Whisper 음성 인식, 텍스트 기반 컷편집, 36종 애니메이션 자막, MP4/SRT/ASS/DOCX 내보내기 지원.',
    keywords: ['무료 ai 자막 생성기', '로컬 영상 받아쓰기'],
    faqs: [
      {
        q: '내 동영상이나 오디오가 서버로 업로드되나요?',
        a: '아니요. 오디오 추출, Whisper AI 인식 및 MP4 렌더링 모두 브라우저 내부에서만 실행됩니다.',
      },
      {
        q: '첫 실행 시 왜 약 75~480MB 모델을 다운로드하나요?',
        a: '동의 후 브라우저 캐시에 한 번 저장하면 이후 오프라인에서도 빠르게 로컬 인식이 가능합니다.',
      },
      {
        q: '아랍어 및 혼합 언어도 지원하나요?',
        a: '네. RTL 전용 아랍어/우르두어 폰트와 Small/Medium 모델로 정확하게 처리합니다.',
      },
      {
        q: '어떤 형식을 지원하나요?',
        a: '입력 MP4/WebM/MOV/MP3/WAV/M4A/OGG, 출력 MP4/WebM/SRT/VTT/ASS/LRC/TXT/MD/DOCX/CSV/JSON/EDL을 지원합니다.',
      },
      {
        q: '텍스트를 지워서 영상을 자를 수 있나요?',
        a: '네. 단어·추임새·무음 제거가 비파괴 컷 리스트로 영상 내보내기에 반영됩니다.',
      },
      {
        q: '실행 속도는 얼마나 빠른가요?',
        a: 'WebGPU 사용 시 실시간보다 보통 4~12배 빠르게 처리됩니다.',
      },
    ],
  },
  hi: {
    title: 'मुफ़्त AI वीडियो कैप्शन और ट्रांसक्रिप्शन स्टूडियो (प्राइवेट, ब्राउज़र में) — Functivo',
    h1: 'AI वीडियो कैप्शन और ट्रांसक्रिप्शन स्टूडियो',
    metaDescription:
      'बिना सर्वर अपलोड के 99+ भाषाओं में वीडियो/ऑडियो ट्रांसक्राइब करें और TikTok व Reels के लिए एनिमेटेड कैप्शन जोड़ें। 100% प्राइवेट और मुफ़्त।',
    shortDesc: 'ब्राउज़र में प्राइवेट Whisper AI, टेक्स्ट से वीडियो कटिंग, 36 एनिमेटेड स्टाइल और MP4/SRT/DOCX एक्सपोर्ट।',
    keywords: ['फ्री एआई वीडियो कैप्शन', 'ऑफलाइन ऑडियो ट्रांसक्रिप्शन'],
    faqs: [
      {
        q: 'क्या मेरे वीडियो या ऑडियो किसी सर्वर पर अपलोड होते हैं?',
        a: 'बिल्कुल नहीं। पूरी प्रोसेसिंग 100% आपके ब्राउज़र के अंदर लोकल रूप से होती है।',
      },
      {
        q: 'पहली बार ~75–480 MB Whisper मॉडल क्यों डाउनलोड होता है?',
        a: 'क्लाउड API के बिना आपके डिवाइस पर चलाने के लिए मॉडल एक बार कैश होता है और फिर ऑफ़लाइन भी काम करता है।',
      },
      {
        q: 'क्या यह अरबी और मिश्रित भाषा को सपोर्ट करता है?',
        a: 'हाँ, पूर्ण RTL रेंडरिंग और बहुभाषी मॉडल के साथ।',
      },
      {
        q: 'कौन से फ़ॉर्मेट सपोर्टेड हैं?',
        a: 'MP4, WebM, MOV, MP3, WAV, M4A, OGG इनपुट और MP4, WebM, SRT, VTT, ASS, LRC, TXT, MD, DOCX, CSV, JSON, EDL एक्सपोर्ट।',
      },
      {
        q: 'क्या मैं टेक्स्ट एडिट करके वीडियो काट सकता हूँ?',
        a: 'हाँ, शब्द या साइलेंस हटाने पर एक्सपोर्ट वीडियो से वे हिस्से अपने आप कट जाते हैं।',
      },
      {
        q: 'यह कितनी तेज़ चलता है?',
        a: 'WebGPU के साथ यह आमतौर पर रियल-टाइम से 4x–12x तेज़ चलता है।',
      },
    ],
  },
  bn: {
    title: 'ফ্রি AI ভিডিও ক্যাপশন ও ট্রান্সক্রিপশন স্টুডিও (প্রাইভেট, ব্রাউজারে) — Functivo',
    h1: 'AI ভিডিও ক্যাপশন ও ট্রান্সক্রিপশন স্টুডিও',
    metaDescription:
      'কোনো সার্ভার আপলোড ছাড়াই ৯৯+ ভাষায় ভিডিও/অডিও ট্রান্সক্রাইব করুন এবং TikTok ও Reels-এর জন্য অ্যানিমেটেড ক্যাপশন যোগ করুন। ১০০% প্রাইভেট।',
    shortDesc: 'ব্রাউজারেই Whisper ট্রান্সক্রিপশন, টেক্সট দিয়ে ভিডিও কাটা, ৩৬টি অ্যানিমেটেড স্টাইল ও MP4/SRT/DOCX এক্সপোর্ট।',
    keywords: ['এআই ভিডিও ক্যাপশন ফ্রি', 'ব্রাউজার অডিও ট্রান্সক্রিপশন'],
    faqs: [
      {
        q: 'আমার ভিডিও বা অডিও কি কোনো সার্ভারে আপলোড হয়?',
        a: 'কখনোই না। সব প্রক্রিয়াকরণ ১০০% আপনার ব্রাউজারের ভেতরেই সম্পন্ন হয়।',
      },
      {
        q: 'প্রথমবার ~75–480 MB Whisper মডেল ডাউনলোড হয় কেন?',
        a: 'অফলাইনে ও প্রাইভেটভাবে চালানোর জন্য মডেলটি একবার ব্রাউজারে ক্যাশ করা হয়।',
      },
      {
        q: 'এটি কি আরবি ও মিশ্র ভাষা সাপোর্ট করে?',
        a: 'হ্যাঁ, সম্পূর্ণ RTL ফন্ট ও বহুভাষিক মডেলসহ।',
      },
      {
        q: 'কোন ফরম্যাটগুলো সাপোর্ট করে?',
        a: 'MP4, WebM, MOV, MP3, WAV, M4A, OGG ইনপুট এবং MP4, WebM, SRT, VTT, ASS, LRC, TXT, MD, DOCX, CSV, JSON, EDL এক্সপোর্ট।',
      },
      {
        q: 'টেক্সট এডিট করে কি ভিডিও কাটা যাবে?',
        a: 'হ্যাঁ, শব্দ বা নীরব অংশ মুছলে চূড়ান্ত ভিডিও থেকে সেই অংশ বাদ যায়।',
      },
      {
        q: 'এটি কত দ্রুত কাজ করে?',
        a: 'WebGPU থাকলে সাধারণত রিয়েল-টাইমের চেয়ে ৪–১২ গুণ দ্রুত চলে।',
      },
    ],
  },
  tr: {
    title: 'Ücretsiz Tarayıcı İçi Yapay Zeka Video Altyazı Stüdyosu — Functivo',
    h1: 'Yapay Zeka Video Altyazı ve Deşifre Stüdyosu',
    metaDescription:
      '99+ dilde video ve sesleri sunucuya yüklemeden tarayıcıda deşifre edin, TikTok ve Reels için animasyonlu altyazılar ekleyin. %100 gizli ve ücretsiz.',
    shortDesc: 'Tarayıcıda Whisper deşifre, metinle video kesme, 36 animasyon stili ve MP4/SRT/VTT/ASS/DOCX dışa aktarım.',
    keywords: ['otomatik altyazi oluşturucu', 'tarayicida ses metne cevirme'],
    faqs: [
      {
        q: 'Videolarım ve seslerim bir sunucuya yükleniyor mu?',
        a: 'Asla. Tüm işlemler %100 tarayıcınız içinde yerel olarak gerçekleşir.',
      },
      {
        q: 'İlk çalıştırmada neden ~75–480 MB Whisper modeli indiriliyor?',
        a: 'Onayınızla tarayıcı önbelleğine bir kez kaydedilir; sonraki kullanımlarda çevrimdışı bile anında açılır.',
      },
      {
        q: 'Arapça ve karışık dilli konuşmaları destekliyor mu?',
        a: 'Evet, tam RTL yazı tipleri ve çok dilli Small/Medium modelleriyle destekler.',
      },
      {
        q: 'Hangi formatlar destekleniyor?',
        a: 'MP4, WebM, MOV, MP3, WAV, M4A, OGG giriş; MP4, WebM, SRT, VTT, ASS, LRC, TXT, MD, DOCX, CSV, JSON ve EDL çıkış.',
      },
      {
        q: 'Metni düzenleyerek videodan bölüm kesebilir miyim?',
        a: 'Evet, silinen kelimeler ve sessizlikler nihai video dışa aktarımından otomatik kesilir.',
      },
      {
        q: 'Ne kadar hızlı çalışır?',
        a: 'WebGPU ile genellikle gerçek zamandan 4x–12x daha hızlı çalışır.',
      },
    ],
  },
  id: {
    title: 'Studio Teks Video AI & Transkripsi Gratis di Browser — Functivo',
    h1: 'Studio Teks Video AI & Transkripsi Audio',
    metaDescription:
      'Transkripsi video & audio dalam 99+ bahasa serta buat teks animasi TikTok & Reels 100% di browser Anda tanpa unggah ke server. Gratis dan privat.',
    shortDesc: 'Transkripsi Whisper lokal, potong video lewat teks, 36 gaya animasi, dan ekspor MP4/SRT/VTT/ASS/DOCX.',
    keywords: ['subtitle otomatis ai gratis', 'transkrip video di browser'],
    faqs: [
      {
        q: 'Apakah video atau audio saya diunggah ke server?',
        a: 'Tidak pernah. Semua pemrosesan berjalan 100% secara lokal di browser Anda.',
      },
      {
        q: 'Mengapa transkripsi pertama mengunduh model Whisper (~75–480 MB)?',
        a: 'Model disimpan di cache browser satu kali setelah persetujuan Anda agar dapat berjalan privat dan offline.',
      },
      {
        q: 'Apakah mendukung bahasa Arab dan campuran bahasa?',
        a: 'Ya, dengan rendering RTL asli dan font Arab lengkap.',
      },
      {
        q: 'Format apa saja yang didukung?',
        a: 'Input MP4, WebM, MOV, MP3, WAV, M4A, OGG dan ekspor MP4, WebM, SRT, VTT, ASS, LRC, TXT, MD, DOCX, CSV, JSON, EDL.',
      },
      {
        q: 'Bisakah saya memotong video dengan mengedit teks?',
        a: 'Ya, kata atau jeda sunyi yang dihapus otomatis dipotong saat ekspor video.',
      },
      {
        q: 'Seberapa cepat prosesnya?',
        a: 'Dengan WebGPU biasanya berjalan 4x–12x lebih cepat dari waktu nyata.',
      },
    ],
  },
  ur: {
    title: 'مفت AI ویڈیو کیپشنز اور آڈیو ٹرانسکرپشن اسٹوڈیو (براؤزر میں) — Functivo',
    h1: 'AI ویڈیو کیپشنز اور ٹرانسکرپشن اسٹوڈیو',
    metaDescription:
      'بغیر سرور اپ لوڈ کے 99+ زبانوں میں ویڈیو اور آڈیو کو ٹیکسٹ میں بدلیں اور TikTok و Reels کے لیے اینیمیٹڈ کیپشنز شامل کریں۔ 100% پرائیویٹ اور مفت۔',
    shortDesc: 'براؤزر میں Whisper ٹرانسکرپشن، ٹیکسٹ سے ویڈیو کٹنگ، 36 اسٹائلز اور MP4/SRT/DOCX ایکسپورٹ۔',
    keywords: ['مفت اردو سب ٹائٹلز', 'ویڈیو ٹیکسٹ کنورٹر براؤزر'],
    faqs: [
      {
        q: 'کیا میری ویڈیو یا آڈیو کسی سرور پر اپ لوڈ ہوتی ہے؟',
        a: 'ہرگز نہیں۔ تمام پروسیسنگ 100% آپ کے براؤزر میں مقامی طور پر ہوتی ہے۔',
      },
      {
        q: 'پہلی بار تقریباً 75–480 MB ماڈل کیوں ڈاؤن لوڈ ہوتا ہے؟',
        a: 'آف لائن اور پرائیویٹ چلانے کے لیے ماڈل ایک بار براؤزر کیش میں محفوظ کیا جاتا ہے۔',
      },
      {
        q: 'کیا یہ اردو، عربی اور مخلوط زبان کو سپورٹ کرتا ہے؟',
        a: 'جی ہاں، Noto Nastaliq Urdu اور RTL عربی فونٹس کی مکمل سپورٹ موجود ہے۔',
      },
      {
        q: 'کون سے فارمیٹس سپورٹ ہیں؟',
        a: 'ان پٹ MP4, WebM, MOV, MP3, WAV, M4A, OGG اور ایکسپورٹ MP4, WebM, SRT, VTT, ASS, LRC, TXT, MD, DOCX, CSV, JSON, EDL۔',
      },
      {
        q: 'کیا میں ٹیکسٹ ایڈٹ کر کے ویڈیو کاٹ سکتا ہوں؟',
        a: 'جی ہاں، حذف شدہ الفاظ اور خاموشی حتمی ویڈیو ایکسپورٹ سے خودکار کٹ جاتے ہیں۔',
      },
      {
        q: 'یہ کتنی تیزی سے چلتا ہے؟',
        a: 'WebGPU کے ساتھ یہ عام طور پر رئیل ٹائم سے 4x–12x تیز چلتا ہے۔',
      },
    ],
  },
};

const EN_UI: AiCaptionUiStrings = {
  badgePrivacy: '100% On-Device · Zero Upload · Local Whisper & WebCodecs',
  title: 'AI Video Captions & Transcription Studio',
  subtitle:
    'Transcribe MP4/WebM/audio locally, edit video by editing words, style 36 animated captions, and export MP4, SRT, VTT, ASS, DOCX & EDL.',
  sampleDemoBtn: 'Load Sample Clip & Transcript',
  recordMicBtn: 'Record Mic',
  stopMicBtn: 'Stop Recording',
  uploadDropPrompt: 'Drop MP4 / WebM / MOV / MP3 / WAV / M4A / OGG or click to browse',
  transcribeBtn: 'Transcribe Locally',
  pauseCancelBtn: 'Pause / Cancel',
  resumeBtn: 'Resume Job',
  consentTitle: 'Download Local Whisper Weights to Your Browser',
  consentBody:
    'Transcription runs 100% locally inside your browser. With your consent, weights are fetched once from this app origin and cached in Cache Storage for offline reuse.',
  consentAcceptBtn: 'Download & Transcribe',
  consentCancelBtn: 'Cancel',
  missingModelBanner:
    'Local Whisper ONNX model weights were not found under /public/models/. Add the required ONNX files listed below, or test all editor & export features right now with the 1-click Sample Clip.',
  tabTranscript: 'Transcript & Cuts',
  tabStyle: 'Captions (36)',
  tabInsights: 'Chapters & Clips',
  tabExport: 'Export',
  tabBatch: 'Batch Queue',
  removeFillersBtn: 'Remove Fillers',
  removeSilenceBtn: 'Trim Silence',
  autoSpeakersBtn: 'Auto Speakers',
  autoEmojiBtn: 'Auto Emoji',
  arabicNumeralsBtn: 'Arabic Numerals ٠-٩',
  exportVideoBtn: 'Export Captioned Video',
  exportSubtitlesBtn: 'Download Subtitle / Doc',
  brandKitBtn: 'Brand Kit',
  saveProjectBtn: 'Save JSON',
  loadProjectBtn: 'Load JSON',
  glossaryPlaceholder: 'Glossary terms (comma-separated, e.g. Functivo, Riyadh)',
  searchPlaceholder: 'Find in transcript...',
  replacePlaceholder: 'Replace with...',
  replaceAllBtn: 'Replace All',
  chaptersHeading: 'Auto Chapters (TF-IDF)',
  summaryHeading: 'Summary & Hashtags',
  viralMomentsHeading: 'Suggested Viral Moments',
  viralDisclaimer:
    'Heuristic suggestions based on speech energy, cadence, questions, and keywords.',
  bilingualBtn: 'Attach Secondary SRT/VTT Line',
  reducedMotionLabel: 'Reduced Motion',
  clearCacheBtn: 'Clear Model Cache',
  localCacheReady: 'Cached locally (Offline ready)',
  localCacheMissing: 'Not cached yet (checks /models/)',
  exportClipBtn: 'Export Clip',
  thumbnailBtn: 'Save Thumbnail PNG',
};

const AR_UI: AiCaptionUiStrings = {
  badgePrivacy: 'معالجة محلية 100% على جهازك · بدون رفع ملفات · Whisper و WebCodecs',
  title: 'استوديو الترجمة التلقائية وتفريغ الفيديو بالذكاء الاصطناعي',
  subtitle:
    'فرّغ الفيديو والصوت محلياً داخل متصفحك، قصّ المقاطع عبر تعديل الكلمات، صمّم 36 قالباً متحركاً، وصدّر MP4 و SRT و ASS و DOCX و EDL.',
  sampleDemoBtn: 'تحميل مقطع تجريبي فوري',
  recordMicBtn: 'تسجيل ميكروفون',
  stopMicBtn: 'إيقاف التسجيل',
  uploadDropPrompt: 'اسحب MP4 / WebM / MOV / MP3 / WAV / M4A / OGG أو انقر للاختيار',
  transcribeBtn: 'بدء التفريغ المحلي',
  pauseCancelBtn: 'إيقاف مؤقت / إلغاء',
  resumeBtn: 'استئناف المهمة',
  consentTitle: 'تنزيل نموذج Whisper محلياً إلى ذاكرة المتصفح',
  consentBody:
    'يعمل التفريغ 100% محلياً على جهازك. بموافقتك يتم جلب ملفات النموذج مرة واحدة من نفس النطاق وحفظها محلياً للعمل حتى بدون إنترنت.',
  consentAcceptBtn: 'موافق — تنزيل وتشغيل',
  consentCancelBtn: 'إلغاء',
  missingModelBanner:
    'ملفات أوزان Whisper المحلية غير موجودة حالياً في /public/models/. أضف ملفات ONNX المطلوبة أدناه، أو جرّب جميع أدوات القص والتصدير فوراً عبر المقطع التجريبي.',
  tabTranscript: 'النص والقص',
  tabStyle: 'الترجمة (36)',
  tabInsights: 'الفصول والمقتطفات',
  tabExport: 'التصدير',
  tabBatch: 'طابور الملفات',
  removeFillersBtn: 'إزالة كلمات التردد',
  removeSilenceBtn: 'حذف الصمت',
  autoSpeakersBtn: 'توزيع المتحدثين',
  autoEmojiBtn: 'إيموجي تلقائي',
  arabicNumeralsBtn: 'أرقام عربية ٠-٩',
  exportVideoBtn: 'تصدير الفيديو بالترجمة',
  exportSubtitlesBtn: 'تنزيل ملف الترجمة / المستند',
  brandKitBtn: 'الهوية التجارية',
  saveProjectBtn: 'حفظ JSON',
  loadProjectBtn: 'فتح JSON',
  glossaryPlaceholder: 'مصطلحات المعجم (مفصولة بفاصلة: Functivo, الرياض)',
  searchPlaceholder: 'بحث في النص...',
  replacePlaceholder: 'استبدال بـ...',
  replaceAllBtn: 'استبدال الكل',
  chaptersHeading: 'فصول تلقائية (TF-IDF)',
  summaryHeading: 'الملخص والوسوم',
  viralMomentsHeading: 'لقطات مقترحة للانتشار (Viral)',
  viralDisclaimer:
    'اقتراحات إحصائية مبنية محلياً على وتيرة الكلام وطاقة الصوت والأسئلة والكلمات المفتاحية.',
  bilingualBtn: 'دمج سطر ترجمة ثانٍ (SRT/VTT)',
  reducedMotionLabel: 'تقليل الحركة',
  clearCacheBtn: 'مسح ذاكرة النماذج',
  localCacheReady: 'محفوظ محلياً (يعمل دون إنترنت)',
  localCacheMissing: 'غير مخزّن بعد (/models/)',
  exportClipBtn: 'تصدير المقطع',
  thumbnailBtn: 'حفظ صورة مصغرة PNG',
};

const UR_UI: AiCaptionUiStrings = {
  ...EN_UI,
  badgePrivacy: '100% آپ کے ڈیوائس پر · بغیر اپ لوڈ · مقامی Whisper اور WebCodecs',
  title: 'AI ویڈیو کیپشنز اور ٹرانسکرپشن اسٹوڈیو',
  subtitle: 'براؤزر میں ویڈیو اور آڈیو ٹرانسکرائب کریں، ٹیکسٹ سے ویڈیو کاٹیں، اور MP4/SRT/DOCX ایکسپورٹ کریں۔',
  sampleDemoBtn: 'فوری ڈیمو کلپ لوڈ کریں',
  transcribeBtn: 'مقامی ٹرانسکرپشن شروع کریں',
  tabTranscript: 'ٹیکسٹ اور کٹنگ',
  tabStyle: 'کیپشن اسٹائل (36)',
  tabInsights: 'ابواب اور کلپس',
  tabExport: 'ایکسپورٹ',
  tabBatch: 'بیچ قطار',
  exportVideoBtn: 'کیپشنز کے ساتھ ویڈیو ایکسپورٹ',
  exportSubtitlesBtn: 'سب ٹائٹل / ڈاکومنٹ ڈاؤن لوڈ',
};

export function getAiCaptionUiStrings(lang: Language): AiCaptionUiStrings {
  if (lang === 'ar') return AR_UI;
  if (lang === 'ur') return UR_UI;
  return EN_UI;
}
