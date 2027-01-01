import type { SeoToolConfigEntry } from './seo-tools-config.ts';

export const SEO_PITCH_DECK_CONFIG: Record<string, SeoToolConfigEntry> = {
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
};
