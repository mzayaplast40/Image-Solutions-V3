export type DeckThemeId =
  | 'modern-dark'
  | 'clean-light'
  | 'executive'
  | 'vibrant'
  | 'sunset'
  | 'emerald'
  | 'royal-gold'
  | 'emerald-gulf'
  | 'nordic-minimalist'
  | 'cyber-neon'
  | 'terracotta-creative'
  | 'medical-teal'
  | 'obsidian-crimson'
  | 'sapphire-sovereign';

export type ExecutiveTemplateId =
  | 'medical-clinic'
  | 'ecommerce-growth'
  | 'educational-course'
  | 'real-estate-portfolio'
  | 'saas-roadmap-2027'
  | 'gov-ngo-proposal'
  | 'startup-pitch'
  | 'sales-deck';

export interface SlideElement {
  id: string;
  type: 'title' | 'subtitle' | 'bullet' | 'text' | 'image' | 'chart' | 'quote' | 'kpi' | 'table';
  content: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
}

export interface SlideModel {
  id: string;
  layout:
    | 'title'
    | 'section'
    | 'bullets'
    | 'two-column'
    | 'image-text'
    | 'kpi-grid'
    | 'quote'
    | 'table'
    | 'timeline'
    | 'team'
    | 'closing';
  title: string;
  subtitle?: string;
  elements: SlideElement[];
  notes?: string;
  hidden?: boolean;
}

export interface DeckModel {
  id: string;
  title: string;
  theme: DeckThemeId;
  aspectRatio: '16:9' | '4:3' | '1:1' | '9:16';
  slides: SlideModel[];
  updatedAt: number;
}

export interface DeckThemeDefinition {
  id: DeckThemeId;
  isLuxury: boolean;
  bgClass: string;
  textClass: string;
  subTextClass: string;
  bulletDotClass: string;
  badgeClass: string;
  displayFontCss: string;
  bodyFontCss: string;
  pptFontFace: string;
  bgHex: string;
  titleHex: string;
  bodyHex: string;
  accentHex: string;
  swatches: [string, string, string];
}

export const PITCH_DECK_THEMES: DeckThemeDefinition[] = [
  {
    id: 'royal-gold',
    isLuxury: true,
    bgClass: 'bg-gradient-to-br from-[#0B0F19] via-[#111827] to-[#1C160C] text-[#FBF7EE] border-[#D4AF37]/40',
    textClass: 'text-[#FDE68A]',
    subTextClass: 'text-[#E5E0D5]',
    bulletDotClass: 'bg-[#D4AF37]',
    badgeClass: 'border-[#D4AF37]/50 bg-[#D4AF37]/15 text-[#FDE68A]',
    displayFontCss: "'Playfair Display', 'Amiri', Georgia, serif",
    bodyFontCss: "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif",
    pptFontFace: 'Georgia',
    bgHex: '0B0F19',
    titleHex: 'FDE68A',
    bodyHex: 'E5E0D5',
    accentHex: 'D4AF37',
    swatches: ['#0B0F19', '#D4AF37', '#FDE68A'],
  },
  {
    id: 'emerald-gulf',
    isLuxury: true,
    bgClass: 'bg-gradient-to-br from-[#022C22] via-[#064E3B] to-[#042F2E] text-[#FAF8F5] border-[#C9A227]/40',
    textClass: 'text-[#FAF8F5]',
    subTextClass: 'text-[#D1FAE5]',
    bulletDotClass: 'bg-[#EAB308]',
    badgeClass: 'border-[#EAB308]/50 bg-[#EAB308]/15 text-[#FEF08A]',
    displayFontCss: "'Cairo', 'Plus Jakarta Sans', system-ui, sans-serif",
    bodyFontCss: "'Tajawal', 'Cairo', system-ui, sans-serif",
    pptFontFace: 'Calibri',
    bgHex: '022C22',
    titleHex: 'FAF8F5',
    bodyHex: 'D1FAE5',
    accentHex: 'EAB308',
    swatches: ['#022C22', '#065F46', '#EAB308'],
  },
  {
    id: 'nordic-minimalist',
    isLuxury: true,
    bgClass: 'bg-[#F8FAFC] text-[#0F172A] border-[#CBD5E1]',
    textClass: 'text-[#0F172A]',
    subTextClass: 'text-[#334155]',
    bulletDotClass: 'bg-[#2563EB]',
    badgeClass: 'border-[#2563EB]/30 bg-[#EFF6FF] text-[#1D4ED8]',
    displayFontCss: "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif",
    bodyFontCss: "'Plus Jakarta Sans', 'Noto Sans Arabic', system-ui, sans-serif",
    pptFontFace: 'Arial',
    bgHex: 'F8FAFC',
    titleHex: '0F172A',
    bodyHex: '334155',
    accentHex: '2563EB',
    swatches: ['#F8FAFC', '#0F172A', '#2563EB'],
  },
  {
    id: 'cyber-neon',
    isLuxury: true,
    bgClass: 'bg-gradient-to-br from-[#05070D] via-[#0F0B24] to-[#041824] text-[#ECFEFF] border-[#22D3EE]/40',
    textClass: 'text-[#22D3EE]',
    subTextClass: 'text-[#E2E8F0]',
    bulletDotClass: 'bg-[#A855F7]',
    badgeClass: 'border-[#22D3EE]/40 bg-[#22D3EE]/10 text-[#67E8F9]',
    displayFontCss: "'Changa', 'Plus Jakarta Sans', system-ui, sans-serif",
    bodyFontCss: "'JetBrains Mono', 'Cairo', monospace",
    pptFontFace: 'Consolas',
    bgHex: '05070D',
    titleHex: '22D3EE',
    bodyHex: 'E2E8F0',
    accentHex: 'A855F7',
    swatches: ['#05070D', '#22D3EE', '#A855F7'],
  },
  {
    id: 'terracotta-creative',
    isLuxury: true,
    bgClass: 'bg-gradient-to-br from-[#FAF5F0] via-[#F5EBE0] to-[#EFE2D3] text-[#292524] border-[#C2410C]/30',
    textClass: 'text-[#7C2D12]',
    subTextClass: 'text-[#44403C]',
    bulletDotClass: 'bg-[#C2410C]',
    badgeClass: 'border-[#C2410C]/35 bg-[#C2410C]/10 text-[#9A3412]',
    displayFontCss: "'Playfair Display', 'Amiri', Georgia, serif",
    bodyFontCss: "'Plus Jakarta Sans', 'Tajawal', system-ui, sans-serif",
    pptFontFace: 'Georgia',
    bgHex: 'FAF5F0',
    titleHex: '7C2D12',
    bodyHex: '44403C',
    accentHex: 'C2410C',
    swatches: ['#FAF5F0', '#C2410C', '#7C2D12'],
  },
  {
    id: 'medical-teal',
    isLuxury: true,
    bgClass: 'bg-gradient-to-br from-[#F0FDFA] via-[#FFFFFF] to-[#CCFBF1] text-[#134E4A] border-[#0D9488]/30',
    textClass: 'text-[#0F766E]',
    subTextClass: 'text-[#1E293B]',
    bulletDotClass: 'bg-[#0D9488]',
    badgeClass: 'border-[#0D9488]/35 bg-[#0D9488]/10 text-[#0F766E]',
    displayFontCss: "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif",
    bodyFontCss: "'Noto Sans Arabic', 'Plus Jakarta Sans', system-ui, sans-serif",
    pptFontFace: 'Calibri',
    bgHex: 'F0FDFA',
    titleHex: '0F766E',
    bodyHex: '1E293B',
    accentHex: '0D9488',
    swatches: ['#F0FDFA', '#0F766E', '#0D9488'],
  },
  {
    id: 'obsidian-crimson',
    isLuxury: true,
    bgClass: 'bg-gradient-to-br from-[#111113] via-[#1A1016] to-[#270914] text-[#F4F4F5] border-[#E11D48]/40',
    textClass: 'text-[#FFFFFF]',
    subTextClass: 'text-[#E4E4E7]',
    bulletDotClass: 'bg-[#FB7185]',
    badgeClass: 'border-[#E11D48]/45 bg-[#E11D48]/15 text-[#FDA4AF]',
    displayFontCss: "'Oswald', 'Changa', system-ui, sans-serif",
    bodyFontCss: "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif",
    pptFontFace: 'Arial',
    bgHex: '111113',
    titleHex: 'FFFFFF',
    bodyHex: 'E4E4E7',
    accentHex: 'E11D48',
    swatches: ['#111113', '#E11D48', '#FDA4AF'],
  },
  {
    id: 'sapphire-sovereign',
    isLuxury: true,
    bgClass: 'bg-gradient-to-br from-[#0A192F] via-[#0F2744] to-[#172A45] text-[#F8FAFC] border-[#60A5FA]/35',
    textClass: 'text-[#F8FAFC]',
    subTextClass: 'text-[#CBD5E1]',
    bulletDotClass: 'bg-[#60A5FA]',
    badgeClass: 'border-[#60A5FA]/40 bg-[#60A5FA]/15 text-[#BAE6FD]',
    displayFontCss: "'Plus Jakarta Sans', 'Almarai', system-ui, sans-serif",
    bodyFontCss: "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif",
    pptFontFace: 'Calibri',
    bgHex: '0A192F',
    titleHex: 'F8FAFC',
    bodyHex: 'CBD5E1',
    accentHex: '60A5FA',
    swatches: ['#0A192F', '#1D4ED8', '#60A5FA'],
  },
  {
    id: 'modern-dark',
    isLuxury: false,
    bgClass: 'bg-zinc-950 text-white border-zinc-800',
    textClass: 'text-white',
    subTextClass: 'text-zinc-300',
    bulletDotClass: 'bg-violet-400',
    badgeClass: 'border-violet-500/40 bg-violet-500/15 text-violet-300',
    displayFontCss: "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif",
    bodyFontCss: "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif",
    pptFontFace: 'Calibri',
    bgHex: '09090B',
    titleHex: 'FAFAFA',
    bodyHex: 'D4D4D8',
    accentHex: 'A78BFA',
    swatches: ['#09090B', '#27272A', '#A78BFA'],
  },
  {
    id: 'clean-light',
    isLuxury: false,
    bgClass: 'bg-white text-zinc-900 border-zinc-200',
    textClass: 'text-zinc-900',
    subTextClass: 'text-zinc-700',
    bulletDotClass: 'bg-indigo-600',
    badgeClass: 'border-indigo-500/30 bg-indigo-50 text-indigo-700',
    displayFontCss: "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif",
    bodyFontCss: "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif",
    pptFontFace: 'Calibri',
    bgHex: 'FFFFFF',
    titleHex: '18181B',
    bodyHex: '3F3F46',
    accentHex: '4F46E5',
    swatches: ['#FFFFFF', '#18181B', '#4F46E5'],
  },
  {
    id: 'executive',
    isLuxury: false,
    bgClass: 'bg-slate-950 text-slate-50 border-slate-800',
    textClass: 'text-slate-50',
    subTextClass: 'text-slate-300',
    bulletDotClass: 'bg-sky-400',
    badgeClass: 'border-sky-400/35 bg-sky-500/15 text-sky-300',
    displayFontCss: "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif",
    bodyFontCss: "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif",
    pptFontFace: 'Calibri',
    bgHex: '0F172A',
    titleHex: 'F8FAFC',
    bodyHex: 'CBD5E1',
    accentHex: '38BDF8',
    swatches: ['#0F172A', '#334155', '#38BDF8'],
  },
  {
    id: 'vibrant',
    isLuxury: false,
    bgClass: 'bg-gradient-to-br from-purple-950 via-zinc-950 to-indigo-950 text-white border-purple-800/60',
    textClass: 'text-white',
    subTextClass: 'text-purple-100',
    bulletDotClass: 'bg-fuchsia-400',
    badgeClass: 'border-fuchsia-400/40 bg-fuchsia-500/15 text-fuchsia-200',
    displayFontCss: "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif",
    bodyFontCss: "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif",
    pptFontFace: 'Calibri',
    bgHex: '2E1065',
    titleHex: 'FFFFFF',
    bodyHex: 'F3E8FF',
    accentHex: 'E879F9',
    swatches: ['#2E1065', '#4C1D95', '#E879F9'],
  },
  {
    id: 'sunset',
    isLuxury: false,
    bgClass: 'bg-gradient-to-br from-stone-950 via-neutral-950 to-amber-950 text-amber-50 border-amber-800/40',
    textClass: 'text-amber-50',
    subTextClass: 'text-amber-100/90',
    bulletDotClass: 'bg-amber-400',
    badgeClass: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
    displayFontCss: "'Playfair Display', 'Amiri', Georgia, serif",
    bodyFontCss: "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif",
    pptFontFace: 'Georgia',
    bgHex: '1C1917',
    titleHex: 'FFFBEB',
    bodyHex: 'FDE68A',
    accentHex: 'FBBF24',
    swatches: ['#1C1917', '#78350F', '#FBBF24'],
  },
  {
    id: 'emerald',
    isLuxury: false,
    bgClass: 'bg-gradient-to-br from-emerald-950 via-zinc-950 to-teal-950 text-emerald-50 border-emerald-800/50',
    textClass: 'text-emerald-50',
    subTextClass: 'text-emerald-100/90',
    bulletDotClass: 'bg-emerald-400',
    badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
    displayFontCss: "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif",
    bodyFontCss: "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif",
    pptFontFace: 'Calibri',
    bgHex: '022C22',
    titleHex: 'ECFDF5',
    bodyHex: 'A7F3D0',
    accentHex: '34D399',
    swatches: ['#022C22', '#065F46', '#34D399'],
  },
];

export interface ExecutiveTemplate {
  id: ExecutiveTemplateId;
  suggestedTheme: DeckThemeId;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  outlineAr: string;
  outlineEn: string;
}

export const EXECUTIVE_TEMPLATES: ExecutiveTemplate[] = [
  {
    id: 'medical-clinic',
    suggestedTheme: 'medical-teal',
    titleAr: 'ملف عيادة طبية ومركز رعاية صحية',
    titleEn: 'Medical & Healthcare Clinic Profile',
    subtitleAr: 'رعاية تخصصية متكاملة بأعلى معايير الجودة الطبية',
    subtitleEn: 'Integrated Specialty Care & Clinical Excellence',
    outlineAr: `# مركز النخبة الطبي التخصصي
- رعاية صحية متكاملة بمعايير اعتماد دولية
- تشخيص دقيق وأحدث التقنيات العلاجية في مكان واحد

## الأقسام والتخصصات الطبية
- عيادات طب الأسرة والباطنة والسكري
- مركز طب الأسنان التجميلي وزراعة الأسنان
- قسم النساء والولادة ورعاية صحة الأم والطفل
- مختبر تحاليل متكامل وأشعة رقمية ثلاثية الأبعاد

## التقنيات والتجهيزات التشخيصية
- أجهزة أشعة مقطعية منخفضة الإشعاع
- نظام ملف طبي إلكتروني موحد لحفظ تاريخ المريض
- ربط فوري للنتائج الطبية عبر تطبيق المريض

## رحلة المريض وتجربة الزيارة
- حجز مواعيد إلكتروني فوري دون انتظار طويل
- متابعة ما بعد الزيارة من فريق الرعاية الطبية
- خصوصية تامة وبيئة استشفائية هادئة ومريحة

## مؤشرات الجودة والاعتماد
- 98.4% نسبة رضا المرضى خلال الربع الأخير
- أكثر من 35 استشارياً وأخصائياً معتمداً
- خدمة طوارئ ورعاية عاجلة على مدار 24 ساعة

## التواصل وحجز المواعيد
- الموقع: شارع الملك فهد — برج الرعاية الطبية
- الهاتف الموحد: 9200-00000 | مواعيد يومية 8 ص – 11 م`,
    outlineEn: `# Apex Specialty Medical Center
- Patient-first clinical care backed by international accreditation
- Precision diagnostics and multidisciplinary specialists under one roof

## Core Medical Specialties
- Internal Medicine, Endocrinology & Preventive Family Care
- Cosmetic Dentistry, Implantology & Orthodontics
- Women's Health, Pediatrics & Maternal Wellness
- Automated Clinical Lab & 3D Digital Imaging Suite

## Diagnostic & Digital Infrastructure
- Low-dose high-resolution CT and digital radiography
- Unified Electronic Health Record (EHR) with encrypted patient portal
- Same-day diagnostic reporting and tele-consultation follow-ups

## Patient Journey & Hospitality
- Seamless digital scheduling with under 10-minute average wait time
- Dedicated care coordinators for chronic and post-op recovery
- Calm, accessible clinical suites built for privacy and comfort

## Clinical Quality & Accreditation KPIs
- 98.4% Verified Patient Satisfaction Score across 18,000+ visits
- 35+ Board-Certified Consultants & Fellowship Specialists
- 24/7 Urgent Care & Rapid Triage Unit

## Appointments & Partnerships
- Corporate healthcare plans and major medical insurers accepted
- Book online or via patient concierge: care@apexmedical.example`,
  },
  {
    id: 'ecommerce-growth',
    suggestedTheme: 'obsidian-crimson',
    titleAr: 'خطة نمو المتاجر الإلكترونية والتجزئة',
    titleEn: 'E-Commerce & Retail Growth Plan',
    subtitleAr: 'مضاعفة المبيعات وتحسين معدل التحويل والولاء',
    subtitleEn: 'Scaling Conversion, Retention & Omnichannel Revenue',
    outlineAr: `# خطة نمو التجارة الإلكترونية 2027
- استراتيجية شاملة لرفع الإيرادات بنسبة 180% خلال 12 شهراً
- دمج القنوات الرقمية مع تجربة التجزئة السريعة

## تحليل الفرص وسلوك المستهلك
- 74% من الطلبات تأتي عبر الهواتف الذكية والدفع السريع
- ارتفاع متوسط قيمة السلة عند تفعيل التوصيات المخصصة
- فجوة واضحة في تجربة الشحن السريع في نفس اليوم

## قمع الاستحواذ والتحويل (Funnel Optimization)
- إعادة تصميم صفحات المنتجات وتقليل خطوات الدفع إلى خطوتين
- حملات تسويق بالمحتوى والشراكة مع صناع المحتوى المتخصصين
- استرداد السلات المتروكة تلقائياً عبر WhatsApp والبريد الإلكتروني

## الولاء وزيادة القيمة الدائمة للعميل (LTV)
- إطلاق برنامج نقاط ومكافآت متعدد المستويات
- باقات اشتراك شهرية للمنتجات الاستهلاكية المتكررة
- خدمة عملاء استباقية مدعومة بالبيانات الفورية

## اللوجستيات وسلاسل الإمداد
- ربط المستودعات الإقليمية لتقليص زمن التوصيل إلى 24 ساعة
- أتمتة إدارة المخزون والتنبؤ بالطلب في المواسم
- سياسة استبدال مرنة ترفع ثقة المتسوقين الجدد

## التوقعات المالية وخارطة التنفيذ
- الربع الأول والثاني: تحسين المتجر ورفع معدل التحويل إلى 4.2%
- الربع الثالث والرابع: التوسع الإقليمي ومضاعفة العائد على الإنفاق الإعلاني`,
    outlineEn: `# E-Commerce & Retail Growth Blueprint 2027
- Omnichannel strategy to scale annual GMV by 180% in 12 months
- Frictionless mobile checkout paired with high-retention loyalty loops

## Market Signals & Customer Insights
- 74% of purchase volume originates on mobile devices
- Personalized product bundles increase Average Order Value by 28%
- Same-day fulfillment is the #1 driver of repeat urban purchases

## Acquisition & Conversion Optimization
- Two-tap express checkout with Apple Pay, Mada, and BNPL options
- High-intent creator partnerships and paid search restructuring
- Automated cart recovery workflows across WhatsApp and email

## Retention & Customer Lifetime Value (LTV)
- Tiered VIP loyalty program with early access drops
- Subscribe-and-save replenishment plans for core SKUs
- Post-purchase onboarding sequences driving 42% repeat rate

## Supply Chain & Fulfillment Excellence
- Regional micro-fulfillment hubs reducing delivery SLA under 24h
- AI-assisted demand forecasting for Ramadan, Black Friday & Q4 peaks
- Instant self-serve returns portal boosting first-time buyer trust

## Financial Targets & Quarterly Rollout
- H1 Focus: Checkout conversion lift from 2.4% to 4.2%
- H2 Focus: Cross-border expansion & 4.5x blended ROAS target`,
  },
  {
    id: 'educational-course',
    suggestedTheme: 'terracotta-creative',
    titleAr: 'حقيبة دورة تدريبية وورشة عمل تفاعلية',
    titleEn: 'Educational Course & Workshop Deck',
    subtitleAr: 'منهج تطبيقي منظم لنقل المهارات وبناء المشاريع',
    subtitleEn: 'Structured Hands-On Curriculum & Interactive Labs',
    outlineAr: `# البرنامج التدريبي الاحترافي: إتقان المهارات الحديثة
- رحلة تعليمية تطبيقية من التأسيس إلى التنفيذ العملي
- مصممة للمحترفين والفرق الطموحة خلال 4 أسابيع

## أهداف التعلم والمخرجات المتوقعة
- استيعاب المفاهيم الأساسية وتطبيقها في سيناريوهات حقيقية
- بناء مشروع تخرج متكامل قابل للعرض في ملف الأعمال
- إتقان أدوات التحليل وحل المشكلات المنهجي

## هيكل المحاور والوحدات التدريبية
- الوحدة 1: الأساسيات وبناء الإطار المفاهيمي الصحيح
- الوحدة 2: التصميم العملي وأدوات الإنتاج المتقدمة
- الوحدة 3: دراسات حالة واقعية وتحليل الأخطاء الشائعة
- الوحدة 4: المشروع التطبيقي والمراجعة النهائية

## الأنشطة والتطبيقات العملية داخل الورشة
- تمارين جماعية تفاعلية كل 45 دقيقة
- قوالب عمل جاهزة وتدريب مباشر خطوة بخطوة
- جلسات نقاش مفتوحة وتغذية راجعة فورية للمتدربين

## نظام التقييم والشهادة المعتمدة
- تقييم مستمر للمهام الأسبوعية بنسبة 40%
- مناقشة المشروع الختامي أمام لجنة التقييم بنسبة 60%
- شهادة إتمام رقمية موثقة مع توصيات التطوير المهني

## المصادر والمتابعة بعد الدورة
- مكتبة مراجع وقوالب رقمية محدثة مدى الحياة
- مجتمع خريجين للتواصل وتبادل الفرص والخبرات`,
    outlineEn: `# Applied Mastery Workshop & Certification Track
- A practical 4-week cohort transforming theory into real deliverables
- Built for ambitious practitioners, educators, and product teams

## Learning Outcomes & Core Competencies
- Master foundational principles through guided real-world exercises
- Build an end-to-end capstone portfolio project ready for review
- Develop repeatable problem-solving and quality evaluation habits

## Curriculum Architecture (4 Modules)
- Module 1: Core Frameworks, Mental Models & Industry Standards
- Module 2: Hands-On Tooling & Rapid Prototyping Workflows
- Module 3: Case Studies, Failure Analysis & Optimization
- Module 4: Capstone Execution, Peer Critique & Presentation

## Interactive Workshop Labs
- Live 45-minute sprint exercises with downloadable templates
- Small-group breakout critiques and real-time mentor feedback
- Guided troubleshooting clinics on real participant challenges

## Assessment & Accreditation
- Weekly applied lab checkpoints (40% of final grade)
- Live Capstone Demo & Rubric Evaluation (60% of final grade)
- Verifiable completion certificate + personalized growth feedback

## Post-Workshop Resources & Community
- Lifetime access to recorded walkthroughs, checklists & slide kits
- Alumni community channel for ongoing Q&A and career support`,
  },
  {
    id: 'real-estate-portfolio',
    suggestedTheme: 'royal-gold',
    titleAr: 'ملف مشاريع عقارية وتصميم معماري',
    titleEn: 'Real Estate & Architecture Portfolio',
    subtitleAr: 'تصاميم عمرانية فاخرة وعوائد استثمارية مستدامة',
    subtitleEn: 'Signature Developments & High-Yield Spatial Design',
    outlineAr: `# دار العمران للتطوير العقاري والهندسة المعمارية
- صياغة وجهات سكنية وتجارية تجمع بين الفخامة والاستدامة
- خبرة تمتد لأكثر من 15 عاماً في تطوير المشاريع النوعية

## الرؤية المعمارية وفلسفة التصميم
- توظيف الإضاءة الطبيعية والواجهات الحجرية المعاصرة
- مساحات مرنة توازن بين الخصوصية والانفتاح على الحدائق
- كفاءة طاقة عالية ومعايير بناء صديقة للبيئة

## أبرز المشاريع المكتملة وقيد التطوير
- أبراج الأفق السكنية: 140 وحدة ذكية بإطلالة بانورامية
- مجمع الواحة التجاري: مكاتب ومنافذ ضيافة بمساحة 45,000 م²
- فلل المرجان: مجتمع مسوّر بتصاميم مستوحاة من التراث الحديث

## العائد الاستثماري والمؤشرات المالية
- عائد إيجاري سنوي مستهدف بين 8.5% و11.2%
- نسبة إشغال تاريخية تتجاوز 96% في مشاريعنا المسلمة
- ارتفاع سنوي مستمر في القيمة الرأسمالية للأصول

## المواصفات والتشطيبات الذكية
- أنظمة تحكم ذكية بالإضاءة والتكييف والأمن عن بُعد
- خامات أوروبية فاخرة وضمان هيكلي لمدة 10 سنوات

## فرص الاستثمار والتواصل
- خطط سداد مرنة وشراكات تطوير للمستثمرين الاستراتيجيين
- مكتب المبيعات الخاصة: invest@omran-arch.example`,
    outlineEn: `# Aurelia Architectural Developments & Portfolio
- Crafting landmark residential and mixed-use destinations
- 15+ years delivering sustainable luxury with measurable asset value

## Architectural Philosophy & Materiality
- Passive daylighting, double-skin facades, and natural stone textures
- Biophilic courtyards balancing urban vibrancy with residential serenity
- LEED-aligned thermal insulation and smart water-recycling systems

## Flagship Developments
- Skyline Residences: 140 smart luxury apartments with panoramic terraces
- Oasis Business Park: 45,000 sqm Grade-A offices & culinary promenade
- Coral Sanctuary Villas: Gated master-planned waterfront community

## Investment Performance & ROI Highlights
- Projected Net Rental Yield: 8.5% – 11.2% per annum
- 96.5% Historical Occupancy across delivered commercial & residential assets
- Consistent capital appreciation driven by prime transit adjacency

## Smart Living & Turnkey Specifications
- Integrated KNX home automation, climate zoning & biometric access
- Custom Italian marble, acoustic glazing & 10-year structural warranty

## Private Viewings & Investor Inquiries
- Tailored milestone payment schedules and co-development partnerships
- Private Client Desk: invest@aurelia-estates.example`,
  },
  {
    id: 'saas-roadmap-2027',
    suggestedTheme: 'cyber-neon',
    titleAr: 'خارطة طريق منتج برمجي SaaS لعام 2027',
    titleEn: 'SaaS Product Roadmap 2027',
    subtitleAr: 'ابتكار الذكاء الاصطناعي وتوسع البنية السحابية للمؤسسات',
    subtitleEn: 'AI-Native Workflows & Enterprise Scale Milestones',
    outlineAr: `# خارطة طريق المنتج التقني 2027
- الانتقال من أدوات الأتمتة الفردية إلى منصة عمل موحدة للمؤسسات
- تسريع إنتاجية الفرق بمقدار 5x مع أمان صفري الثقة

## أين نقف اليوم (2026 Baseline)
- 48,000 فريق نشط شهرياً بمعدل احتفاظ صافي 128% (NRR)
- زمن استجابة API أقل من 65 مللي ثانية عالمياً
- توافق كامل مع معايير SOC 2 Type II وISO 27001

## الربع الأول والثاني 2027: الذكاء المدمج والأتمتة
- إطلاق المساعد التحليلي الفوري داخل مساحة العمل
- محرك تدفقات عمل مرئي يدعم أكثر من 120 تكاملاً أصلياً
- دعم معالجة البيانات الحساسة محلياً داخل متصفح العميل

## الربع الثالث 2027: جاهزية المؤسسات الكبرى
- إدارة صلاحيات دقيقة (RBAC) وتسجيل دخول موحد SSO/SAML
- تقارير تدقيق لحظية واختيار منطقة استضافة البيانات إقليمياً
- بوابة مطورين جديدة مع Webhooks منخفضة الكمون

## الربع الرابع 2027: التوسع العالمي والتخصيص
- دعم 18 لغة مع واجهة RTL أصلية للمنطقة العربية
- متجر قوالب وإضافات للشركاء المعتمدين

## مؤشرات النجاح المستهدفة لعام 2027
- الوصول إلى 120,000 عميل مدفوع ومضاعفة عقود Enterprise
- تقليل وقت تفعيل العميل الجديد (TTV) من 4 أيام إلى 20 دقيقة`,
    outlineEn: `# SaaS Product Roadmap 2027
- Evolving from point productivity tools into an enterprise operating layer
- Delivering 5x faster team workflows with zero-trust data isolation

## 2026 Foundation & Baseline Metrics
- 48,000+ Active Organizations · 128% Net Revenue Retention
- Sub-65ms global edge API latency across 14 regions
- SOC 2 Type II & ISO 27001 certified security posture

## Q1–Q2 2027: Embedded AI & Workflow Automation
- Context-aware workspace copilot with auditable action logs
- Visual automation builder with 120+ native SaaS connectors
- Client-side zero-upload compute mode for regulated workloads

## Q3 2027: Enterprise Scale & Governance
- Fine-grained RBAC, SCIM directory sync & SAML 2.0 SSO
- Regional data residency controls (EU, GCC, US)
- Next-gen developer SDK with real-time streaming webhooks

## Q4 2027: Global Ecosystem & Marketplace
- Full 18-language localization including native RTL experiences
- Partner App Marketplace & certified solution templates

## 2027 North Star Outcomes
- 120,000+ paid teams and 2.4x growth in Enterprise ARR
- Cut Time-to-Value (TTV) for new accounts from 4 days to 20 minutes`,
  },
  {
    id: 'gov-ngo-proposal',
    suggestedTheme: 'emerald-gulf',
    titleAr: 'مقترح مشروع حكومي / غير ربحي (NGO)',
    titleEn: 'Government / NGO Project Proposal',
    subtitleAr: 'حوكمة شفافة وأثر مجتمعي مستدام وقابل للقياس',
    subtitleEn: 'Public Impact, Governance & Measurable Outcomes',
    outlineAr: `# مبادرة التمكين الرقمي والتنمية المجتمعية المستدامة
- مقترح مشروع وطني مشترك بالشراكة بين القطاع العام والمنظمات غير الربحية
- يخدم 50,000 مستفيد مباشر خلال 18 شهراً بأعلى معايير الشفافية

## الملخص التنفيذي والمواءمة الاستراتيجية
- مواءمة مباشرة مع مستهدفات التحول الرقمي وبناء القدرات
- نموذج تشغيلي مرن يقلص الهدر ويركز على النتائج الميدانية
- شراكة متعددة الأطراف تضمن استمرارية الأثر بعد انتهاء التمويل

## تقييم الاحتياج الميداني والفئات المستهدفة
- سد الفجوة المهارية للشباب والباحثين عن عمل في المناطق النامية
- توفير بنية تحتية تدريبية ميسرة الوصول لذوي الإعاقة
- قياس خط الأساس عبر مسح ميداني شمل 2,400 أسرة

## مراحل التنفيذ والجدول الزمني (18 شهراً)
- المرحلة 1 (أشهر 1–4): تجهيز المراكز واعتماد المناهج والشركاء
- المرحلة 2 (أشهر 5–14): التشغيل الفعلي وتدريب الدفعات المتتابعة
- المرحلة 3 (أشهر 15–18): التقييم الختامي وتسليم المنصة للجهات المحلية

## الحوكمة وإدارة المخاطر والشفافية
- لجنة توجيهية عليا وتقارير أداء ربع سنوية مفتوحة للمانحين
- تدقيق مالي مستقل ومؤشرات أمان وحماية لبيانات المستفيدين

## الميزانية التقديرية ومؤشرات الأثر (KPIs)
- توظيف أو تمكين 70% من الخريجين خلال 6 أشهر من إتمام البرنامج
- تخصيص 84% من الميزانية مباشرة للبرامج الميدانية والمستفيدين`,
    outlineEn: `# Community Digital Empowerment & Resilience Initiative
- Public–NGO partnership proposal serving 50,000 beneficiaries over 18 months
- Transparent governance framework built for measurable civic impact

## Executive Mandate & Strategic Alignment
- Directly advances national digital literacy and workforce readiness goals
- Lean execution model maximizing field delivery per funded dollar
- Built-in local capacity transfer ensuring long-term self-sustainability

## Needs Assessment & Target Communities
- Bridging regional skills gaps for youth, women, and career switchers
- Fully accessible learning hubs designed for neurodiverse and disabled learners
- Baseline demand validated via 2,400-household field survey

## 18-Month Phased Delivery Plan
- Phase 1 (Months 1–4): Hub setup, curriculum localization & partner MoUs
- Phase 2 (Months 5–14): Cohort operations, mentorship & community outreach
- Phase 3 (Months 15–18): Independent impact audit & local stewardship handover

## Governance, Accountability & Risk Mitigation
- Multi-stakeholder steering committee with quarterly public scorecards
- Independent financial audit and strict beneficiary data privacy safeguards

## Budget Allocation & Impact KPIs
- 84% of total grant allocated directly to frontline programs and stipends
- Target outcome: 70% employment or enterprise launch rate within 6 months`,
  },
  {
    id: 'startup-pitch',
    suggestedTheme: 'modern-dark',
    titleAr: 'عرض استثماري للشركات الناشئة (Startup Pitch)',
    titleEn: 'Startup Investor Pitch Deck',
    subtitleAr: 'المشكلة، الحل، السوق، النمو، وجولة التمويل',
    subtitleEn: 'Problem, Solution, Market Traction & Seed/Series A Ask',
    outlineAr: `# Functivo AI Cloud
- منصة الذكاء المؤسسي المحلية الأولى من نوعها في المتصفح
- سرعة فائقة وخصوصية 100% دون رفع البيانات الحساسة

## المشكلة الحالية في السوق
- أدوات SaaS التقليدية ترسل بيانات الشركات الحساسة إلى خوادم خارجية
- بطء الاستجابة عبر الشبكة يعيق الإنتاجية اللحظية
- ارتفاع تكاليف الامتثال والأمان السيبراني

## الحل والابتكار التقني
- معالجة فورية محلياً باستخدام WebGPU وWebAssembly
- صفر تسريب للبيانات الحساسة خارج جهاز العميل
- تكامل سلس مع المستندات والعروض والبيانات

## حجم السوق والنمو المتسارع
- $4.2M عوائد متكررة سنوية (+310% نمو سنوي)
- 1.2M مستخدم نشط شهرياً عبر 45 دولة
- 99.98% موثوقية تشغيل دون أعطال سحابية

## جولة التمويل والاستخدام
- نطلب تمويلاً بقيمة 5 ملايين دولار (Series A)
- 50% لتوسيع فريق الهندسة و30% للنمو المؤسسي و20% للشراكات`,
    outlineEn: `# Functivo AI Cloud
- Next-Generation Browser-Native Enterprise Intelligence
- Zero-latency local processing with strict data sovereignty

## The Problem
- Legacy SaaS tools leak sensitive enterprise IP to third-party servers
- Cloud roundtrips introduce unacceptable latency for real-time workflows
- Compliance costs are skyrocketing across regulated industries

## Our Solution
- Hardware-accelerated WebGPU & WASM execution directly on-device
- Zero server uploads for confidential documents and media
- Instant export to industry-standard PPTX, PDF, and Excel formats

## Market Traction
- $4.2M ARR (+310% Year-over-Year organic growth)
- 1.2M Monthly Active Users across 45+ countries
- 99.98% local runtime reliability

## The Ask (Series A)
- Raising $5M to accelerate enterprise adoption and R&D
- 50% Engineering & AI Models · 30% Go-To-Market · 20% Strategic Partnerships`,
  },
  {
    id: 'sales-deck',
    suggestedTheme: 'sapphire-sovereign',
    titleAr: 'عرض مبيعات للشركات (B2B Sales Deck)',
    titleEn: 'Enterprise B2B Sales Deck',
    subtitleAr: 'القيمة المضافة، العائد على الاستثمار، وخطة التفعيل',
    subtitleEn: 'Value Proposition, ROI Proof & Fast Onboarding',
    outlineAr: `# تسريع كفاءة العمليات المؤسسية بنسبة 40%
- عرض مبيعات مخصص لفرق العمليات وتقنية المعلومات
- تقليص التكاليف التشغيلية وتوحيد أدوات العمل

## التحديات التي تواجه فرقكم اليوم
- تشتت المستندات والبيانات عبر عشرات الاشتراكات المكلفة
- بطء إنجاز التقارير والعروض الأسبوعية يدوياً
- مخاطر أمنية عند مشاركة الملفات عبر منصات غير موثوقة

## كيف تصنع منصتنا الفارق فوراً
- حزمة أدوات متكاملة تعمل داخل المتصفح دون تثبيت معقد
- أتمتة إنشاء العروض والتقارير في دقائق معدودة
- امتثال كامل لسياسات أمن المعلومات الداخلية

## نتائج مثبتة مع عملائنا
- توفير 14 ساعة عمل أسبوعياً لكل موظف
- خفض تكاليف البرمجيات بنسبة 55% خلال أول ربع سنة

## خطة التفعيل خلال 14 يوماً
- الأسبوع 1: ورشة الإعداد وتخصيص القوالب لهوية شركتكم
- الأسبوع 2: تدريب الفرق وإطلاق الاستخدام الكامل`,
    outlineEn: `# Accelerate Enterprise Operations by 40%
- Tailored B2B solution for Operations, Finance & IT Leadership
- Consolidate fragmented subscriptions into one unified workspace

## Challenges Slowing Down Your Teams
- Scattered files across dozens of disconnected SaaS tools
- Hours lost formatting recurring decks, PDFs, and spreadsheets manually
- Data governance risks from external third-party file uploads

## Why Leaders Choose Our Suite
- Zero-install browser workspace ready in under 60 seconds
- Automated document, spreadsheet & pitch deck workflows
- Full compliance with strict internal InfoSec policies

## Proven Customer ROI
- 14 hours saved per employee every week on document workflows
- 55% reduction in annual software licensing overhead

## 14-Day Guided Rollout Plan
- Week 1: Custom brand theme & template setup with IT sign-off
- Week 2: Team onboarding workshops & full production launch`,
  },
];

export const SAMPLE_STARTUP_DECK: DeckModel = {
  id: 'sample-startup-1',
  title: 'Functivo Cloud AI Platform Pitch',
  theme: 'modern-dark',
  aspectRatio: '16:9',
  updatedAt: Date.now(),
  slides: [
    {
      id: 'slide-1',
      layout: 'title',
      title: 'Functivo AI Cloud',
      subtitle: 'Next-Generation Browser-Native Enterprise Intelligence',
      notes: 'Introduce team and the core vision in under 60 seconds.',
      elements: [
        { id: 'el-1', type: 'title', content: 'Functivo AI Cloud' },
        { id: 'el-2', type: 'subtitle', content: 'Next-Generation Browser-Native Enterprise Intelligence' },
      ],
    },
    {
      id: 'slide-2',
      layout: 'bullets',
      title: 'The Problem',
      subtitle: 'Why legacy tools fail modern teams',
      notes: 'Highlight security risks and slow cloud latencies.',
      elements: [
        { id: 'el-3', type: 'bullet', content: 'SaaS tools leak sensitive enterprise IP to third-party servers.' },
        { id: 'el-4', type: 'bullet', content: 'Cloud roundtrips introduce unacceptable latency for real-time workflows.' },
        { id: 'el-5', type: 'bullet', content: 'Compliance costs are skyrocketing across regulated industries.' },
      ],
    },
    {
      id: 'slide-3',
      layout: 'kpi-grid',
      title: 'Market Traction',
      subtitle: 'Rapid growth in our first 12 months',
      notes: 'Emphasize high retention and organic adoption.',
      elements: [
        { id: 'el-6', type: 'kpi', content: '$4.2M ARR (+310% YoY)' },
        { id: 'el-7', type: 'kpi', content: '1.2M Active Users' },
        { id: 'el-8', type: 'kpi', content: '99.98% Local Uptime' },
      ],
    },
    {
      id: 'slide-4',
      layout: 'closing',
      title: 'Join Our Journey',
      subtitle: 'Contact us at founders@functivo.com',
      notes: 'Open floor for Q&A and investor terms.',
      elements: [
        { id: 'el-9', type: 'title', content: 'Let’s Build the Future Together' },
        { id: 'el-10', type: 'subtitle', content: 'Raising $5M Series A · Terms available upon request' },
      ],
    },
  ],
};

export function parseMarkdownOutlineToDeck(
  rawText: string,
  title = 'New Presentation',
  theme: DeckThemeId = 'modern-dark'
): DeckModel {
  const lines = rawText.split(/\r?\n/);
  const slides: SlideModel[] = [];
  let currentSlide: SlideModel | null = null;
  let derivedDeckTitle = title;

  const pushCurrent = () => {
    if (currentSlide && (currentSlide.title.trim() || currentSlide.elements.length > 0)) {
      slides.push(currentSlide);
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith('# ')) {
      pushCurrent();
      const slideTitle = trimmed.replace(/^#\s+/, '');
      if (slides.length === 0) {
        derivedDeckTitle = slideTitle;
      }
      currentSlide = {
        id: `slide-${Math.random().toString(36).substring(2, 8)}`,
        layout: 'title',
        title: slideTitle,
        elements: [],
      };
    } else if (trimmed.startsWith('## ')) {
      pushCurrent();
      const slideTitle = trimmed.replace(/^##\s+/, '');
      currentSlide = {
        id: `slide-${Math.random().toString(36).substring(2, 8)}`,
        layout: 'bullets',
        title: slideTitle,
        elements: [],
      };
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      if (!currentSlide) {
        currentSlide = {
          id: `slide-${Math.random().toString(36).substring(2, 8)}`,
          layout: 'bullets',
          title,
          elements: [],
        };
      }
      const bulletText = trimmed.replace(/^[-*]\s+/, '');
      currentSlide.elements.push({
        id: `e-${Math.random().toString(36).substring(2, 9)}`,
        type: 'bullet',
        content: bulletText,
      });
    } else {
      if (!currentSlide) {
        currentSlide = {
          id: `slide-${Math.random().toString(36).substring(2, 8)}`,
          layout: 'bullets',
          title,
          elements: [],
        };
      }
      currentSlide.elements.push({
        id: `e-${Math.random().toString(36).substring(2, 9)}`,
        type: 'text',
        content: trimmed,
      });
    }
  }
  pushCurrent();

  if (slides.length === 0) {
    return { ...SAMPLE_STARTUP_DECK, theme };
  }

  return {
    id: `deck-${Date.now()}`,
    title: derivedDeckTitle,
    theme,
    aspectRatio: '16:9',
    slides,
    updatedAt: Date.now(),
  };
}
