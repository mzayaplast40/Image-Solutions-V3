import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  Code2,
  Copy,
  Download,
  Globe,
  ImagePlus,
  Moon,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  OG_GRADIENT_THEMES,
  buildOgMetaHtml,
  extractHostname,
  renderOgCardCanvas,
  type OgCardType,
  type OgImageMode,
  type OgMetaState,
  type OgPlatformId,
  type OgPreviewTheme,
} from '../../lib/ogPreviewEngine.ts';

function isRtlText(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text);
}

export function OgPreviewGeneratorWorkbench() {
  const { lang, t } = useApp();
  const isAr = lang === 'ar';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const customImgInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [state, setState] = useState<OgMetaState>(() => ({
    url: 'https://imagesolutions.app/social-quote-maker',
    siteName: isAr ? 'حلول الصور' : 'Image Solutions',
    title: isAr
      ? 'صانع بطاقات الاقتباس ومنشورات السوشيال ميديا مجاناً'
      : 'Free Social Quote & Post Card Maker — 100% Local',
    description: isAr
      ? 'حوّل أفكارك واقتباساتك إلى بطاقات احترافية جاهزة لإنستجرام وستوري وإكس ولينكدإن بجودة فائقة بدون رفع أي ملف.'
      : 'Design crisp Instagram Square, Story 9:16, and X/LinkedIn quote cards locally in your browser with PNG & WebP export.',
    imageUrl: 'https://imagesolutions.app/og-image.png',
    twitterHandle: '@imagesolutions',
    cardType: 'summary_large_image',
    locale: isAr ? 'ar_AR' : 'en_US',
    badgeText: isAr ? 'أداة مجانية · محلية 100%' : 'Free · 100% Local',
    themeId: 'obsidian-violet',
  }));

  const [imageMode, setImageMode] = useState<OgImageMode>('generate');
  const [platform, setPlatform] = useState<OgPlatformId>('all');
  const [previewTheme, setPreviewTheme] = useState<OgPreviewTheme>('dark');
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState('');
  const [uploadedDims, setUploadedDims] = useState<{ w: number; h: number } | null>(null);
  const [generatedDataUrl, setGeneratedDataUrl] = useState('');
  const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [fontsReadyTick, setFontsReadyTick] = useState(0);

  const domain = useMemo(() => extractHostname(state.url), [state.url]);
  const metaHtml = useMemo(() => buildOgMetaHtml(state), [state]);
  const rtlContent = isRtlText(`${state.title} ${state.description}`);
  const activePreviewImage = imageMode === 'upload' && uploadedPreviewUrl ? uploadedPreviewUrl : generatedDataUrl;

  useEffect(() => {
    let active = true;
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (active) setFontsReadyTick((n) => n + 1);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderOgCardCanvas(canvas, state, logoImg);
    try {
      setGeneratedDataUrl(canvas.toDataURL('image/png'));
    } catch {
      // ignore
    }
  }, [state, logoImg, fontsReadyTick]);

  const update = <K extends keyof OgMetaState>(key: K, value: OgMetaState[K]) => {
    setState((prev) => ({ ...prev, [key]: value }));
  };

  const handleUploadPreview = (file?: File) => {
    if (!file || !file.type.startsWith('image/')) return;
    if (uploadedPreviewUrl) URL.revokeObjectURL(uploadedPreviewUrl);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setUploadedDims({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.src = url;
    setUploadedPreviewUrl(url);
    setImageMode('upload');
  };

  const handleUploadLogo = (file?: File) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => setLogoImg(img);
    img.src = url;
  };

  const handleDownloadOg = (format: 'png' | 'webp') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderOgCardCanvas(canvas, state, logoImg);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `og-card-1200x630.${format}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      },
      format === 'webp' ? 'image/webp' : 'image/png',
      0.94
    );
  };

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(metaHtml);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleDownloadHtml = () => {
    const blob = new Blob([metaHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'meta-og-tags.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const isDark = previewTheme === 'dark';
  const showPlatform = (id: OgPlatformId) => platform === 'all' || platform === id;
  const titleLen = state.title.trim().length;
  const descLen = state.description.trim().length;

  const platformTabs: Array<{ id: OgPlatformId; label: string }> = [
    { id: 'all', label: t('الكل (5 منصات)', 'All 5') },
    { id: 'whatsapp', label: 'WhatsApp' },
    { id: 'facebook', label: 'Facebook' },
    { id: 'x', label: 'X / Twitter' },
    { id: 'linkedin', label: 'LinkedIn' },
    { id: 'telegram', label: 'Telegram' },
  ];

  return (
    <div className="space-y-6">
      {/* Offscreen/live generator canvas */}
      <canvas ref={canvasRef} className="hidden" width={1200} height={630} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Metadata & OG Card Builder */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <Globe className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{t('بيانات الرابط وبطاقة Open Graph', 'Link Metadata & Open Graph')}</span>
            </h3>

            <label className="block space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[var(--text-secondary)]">{t('عنوان الصفحة (og:title)', 'Title (og:title)')}</span>
                <span className={`font-mono-tabular ${titleLen > 65 ? 'text-amber-500' : 'text-emerald-500'}`}>
                  {titleLen}/60
                </span>
              </div>
              <input
                type="text"
                value={state.title}
                onChange={(e) => update('title', e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[var(--text-secondary)]">{t('الوصف المختصر (og:description)', 'Description (og:description)')}</span>
                <span className={`font-mono-tabular ${descLen > 165 ? 'text-amber-500' : 'text-emerald-500'}`}>
                  {descLen}/160
                </span>
              </div>
              <textarea
                rows={3}
                value={state.description}
                onChange={(e) => update('description', e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm leading-relaxed text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  {t('رابط الصفحة (og:url)', 'Page URL (og:url)')}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  value={state.url}
                  onChange={(e) => update('url', e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  {t('اسم الموقع (og:site_name)', 'Site Name')}
                </span>
                <input
                  type="text"
                  value={state.siteName}
                  onChange={(e) => update('siteName', e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  {t('حساب X / Twitter', 'X Handle')}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  value={state.twitterHandle}
                  onChange={(e) => update('twitterHandle', e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  {t('نوع بطاقة X', 'Twitter Card Type')}
                </span>
                <select
                  value={state.cardType}
                  onChange={(e) => update('cardType', e.target.value as OgCardType)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
                >
                  <option value="summary_large_image">summary_large_image</option>
                  <option value="summary">summary (Compact)</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                {t('رابط صورة OG داخل الكود (og:image URL)', 'og:image URL (for generated meta tags)')}
              </span>
              <input
                type="text"
                dir="ltr"
                value={state.imageUrl}
                onChange={(e) => update('imageUrl', e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-mono-tabular text-[var(--text-primary)]"
              />
            </label>
          </div>

          {/* Image Source Builder: Generate 1200x630 or Upload */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
              <button
                type="button"
                onClick={() => setImageMode('generate')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold cursor-pointer ${
                  imageMode === 'generate'
                    ? 'brand-gradient text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{t('توليد بطاقة 1200×630', 'Generate 1200×630')}</span>
              </button>
              <button
                type="button"
                onClick={() => setImageMode('upload')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold cursor-pointer ${
                  imageMode === 'upload'
                    ? 'brand-gradient text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{t('رفع صورة معاينة', 'Upload Image')}</span>
              </button>
            </div>

            {imageMode === 'generate' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  {OG_GRADIENT_THEMES.map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => update('themeId', theme.id)}
                      className={`flex flex-col items-center gap-1 rounded-xl border p-1.5 cursor-pointer ${
                        state.themeId === theme.id
                          ? 'border-[var(--btn-primary)] ring-2 ring-[var(--btn-primary)]/30'
                          : 'border-[var(--border-subtle)]'
                      }`}
                    >
                      <span
                        className="h-8 w-full rounded-lg border border-black/10"
                        style={{
                          background: `linear-gradient(135deg, ${theme.stops[0]}, ${theme.stops[1]}, ${theme.stops[2]})`,
                        }}
                      />
                      <span className="text-[10px] font-semibold text-[var(--text-secondary)] truncate w-full text-center">
                        {isAr ? theme.labelAr : theme.labelEn}
                      </span>
                    </button>
                  ))}
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t('شارة علوية داخل البطاقة', 'Top Pill Badge Text')}
                  </span>
                  <input
                    type="text"
                    value={state.badgeText}
                    onChange={(e) => update('badgeText', e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUploadLogo(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--btn-primary)]/50 px-3 py-2 text-xs font-semibold text-[var(--accent-text)] hover:bg-[var(--purple-panel)]/40 cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>{logoImg ? t('تغيير الشعار', 'Change Logo') : t('إضافة شعار داخل البطاقة', 'Add Logo Badge')}</span>
                  </button>
                  {logoImg && (
                    <button
                      type="button"
                      onClick={() => setLogoImg(null)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleDownloadOg('png')}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl brand-gradient px-3 py-2.5 text-xs font-bold text-white cursor-pointer hover:opacity-95"
                  >
                    <Download className="h-4 w-4" />
                    <span>{t('تنزيل PNG (1200×630)', 'Download PNG')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadOg('webp')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5 text-xs font-bold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
                  >
                    <Download className="h-4 w-4 text-[var(--accent-text)]" />
                    <span>WebP</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <input
                  ref={customImgInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadPreview(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => customImgInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--btn-primary)]/40 bg-[var(--bg-page)] px-4 py-6 text-center cursor-pointer hover:border-[var(--btn-primary)]"
                >
                  <Upload className="h-6 w-6 text-[var(--accent-text)]" />
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {t('اختر صورة معاينة (يفضل 1200×630)', 'Upload Preview Image (1200×630 recommended)')}
                  </span>
                  {uploadedDims && (
                    <span
                      className={`font-mono-tabular text-[11px] font-semibold ${
                        uploadedDims.w >= 1200 ? 'text-emerald-500' : 'text-amber-500'
                      }`}
                    >
                      {uploadedDims.w} × {uploadedDims.h} px
                      {uploadedDims.w < 1200
                        ? ` · ${t('يُنصح بعرض ≥ 1200px', 'Recommend ≥ 1200px wide')}`
                        : ` · ${t('مقاس مثالي', 'Ideal resolution')}`}
                    </span>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: 5-Platform Live Previews + Meta Tags Code */}
        <div className="lg:col-span-7 space-y-5">
          {/* Preview Filter & Light/Dark Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {platformTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPlatform(tab.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    platform === tab.id
                      ? 'brand-gradient text-white'
                      : 'bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setPreviewTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
            >
              {isDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-indigo-500" />}
              <span>{isDark ? t('معاينة نهارية', 'Light Preview') : t('معاينة ليلية', 'Dark Preview')}</span>
            </button>
          </div>

          {/* Realistic Previews Surface */}
          <div
            className={`rounded-2xl border p-4 sm:p-5 space-y-5 transition-colors ${
              isDark ? 'border-slate-800 bg-[#0b1016] text-slate-100' : 'border-slate-200 bg-[#f1f5f9] text-slate-900'
            }`}
          >
            {/* 1. WhatsApp */}
            {showPlatform('whatsapp') && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-500">WhatsApp</span>
                <div
                  className={`max-w-[440px] rounded-xl p-1.5 shadow-sm ${
                    isDark ? 'bg-[#005c4b] text-white' : 'bg-[#d9fdd3] text-[#111b21]'
                  }`}
                >
                  <div
                    className={`overflow-hidden rounded-lg ${isDark ? 'bg-[#025144]' : 'bg-[#cbf2c5]'}`}
                    dir={rtlContent ? 'rtl' : 'ltr'}
                  >
                    {activePreviewImage && (
                      <img src={activePreviewImage} alt="" className="aspect-[1200/630] w-full object-cover" />
                    )}
                    <div className="p-2.5 space-y-0.5">
                      <p className="text-[13px] font-bold leading-snug line-clamp-2">{state.title}</p>
                      <p className="text-[11px] opacity-80 line-clamp-2">{state.description}</p>
                      <p className="text-[11px] opacity-65" dir="ltr">{domain}</p>
                    </div>
                  </div>
                  <div className="mt-1 flex items-center justify-between px-1 text-[11px]">
                    <span className="underline opacity-90 truncate" dir="ltr">{state.url}</span>
                    <span className="ms-2 inline-flex shrink-0 items-center gap-0.5 opacity-75">
                      12:48 <CheckCheck className="h-3.5 w-3.5 text-sky-400" />
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* 2. Facebook */}
            {showPlatform('facebook') && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-500">Facebook</span>
                <div
                  className={`overflow-hidden rounded-lg border max-w-[520px] ${
                    isDark ? 'border-[#3e4042] bg-[#242526]' : 'border-[#dadde1] bg-white'
                  }`}
                  dir={rtlContent ? 'rtl' : 'ltr'}
                >
                  {activePreviewImage && (
                    <img src={activePreviewImage} alt="" className="aspect-[1200/630] w-full object-cover" />
                  )}
                  <div className={`px-3.5 py-2.5 border-t ${isDark ? 'border-[#3e4042] bg-[#3a3b3c]' : 'border-[#dadde1] bg-[#f2f3f5]'}`}>
                    <p className="text-[11px] uppercase tracking-wide opacity-70" dir="ltr">{domain}</p>
                    <p className="mt-0.5 text-[15px] font-bold leading-snug line-clamp-1">{state.title}</p>
                    <p className="mt-0.5 text-[12px] opacity-75 line-clamp-1">{state.description}</p>
                  </div>
                </div>
              </div>
            )}

            {/* 3. X / Twitter */}
            {showPlatform('x') && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">X / Twitter</span>
                {state.cardType === 'summary' ? (
                  <div
                    className={`flex max-w-[500px] overflow-hidden rounded-2xl border ${
                      isDark ? 'border-[#2f3336] bg-black' : 'border-[#cfd9de] bg-white'
                    }`}
                    dir={rtlContent ? 'rtl' : 'ltr'}
                  >
                    {activePreviewImage && (
                      <img src={activePreviewImage} alt="" className="h-[120px] w-[120px] shrink-0 object-cover" />
                    )}
                    <div className="flex flex-col justify-center p-3 min-w-0">
                      <p className="text-[11px] opacity-60 truncate" dir="ltr">{domain}</p>
                      <p className="text-[14px] font-bold line-clamp-1">{state.title}</p>
                      <p className="text-[12px] opacity-70 line-clamp-2">{state.description}</p>
                    </div>
                  </div>
                ) : (
                  <div
                    className={`relative max-w-[500px] overflow-hidden rounded-2xl border ${
                      isDark ? 'border-[#2f3336] bg-black' : 'border-[#cfd9de] bg-white'
                    }`}
                  >
                    <div className="relative">
                      {activePreviewImage && (
                        <img src={activePreviewImage} alt="" className="aspect-[1200/630] w-full object-cover" />
                      )}
                      <span className="absolute bottom-2.5 start-2.5 rounded bg-black/75 px-2 py-0.5 text-[11px] font-medium text-white">
                        {domain}
                      </span>
                    </div>
                    <div className="px-3 py-2 text-[12px] opacity-70" dir={rtlContent ? 'rtl' : 'ltr'}>
                      <span className="font-semibold opacity-100">{state.title}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 4. LinkedIn */}
            {showPlatform('linkedin') && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-500">LinkedIn</span>
                <div
                  className={`max-w-[520px] overflow-hidden rounded-xl border ${
                    isDark ? 'border-[#38434f] bg-[#1b1f23]' : 'border-[#dce6f1] bg-[#eef3f8]'
                  }`}
                  dir={rtlContent ? 'rtl' : 'ltr'}
                >
                  {activePreviewImage && (
                    <img src={activePreviewImage} alt="" className="aspect-[1200/630] w-full object-cover" />
                  )}
                  <div className="px-3.5 py-2.5">
                    <p className="text-[14px] font-bold leading-snug line-clamp-2">{state.title}</p>
                    <p className="mt-1 text-[11px] opacity-70" dir="ltr">{domain}</p>
                  </div>
                </div>
              </div>
            )}

            {/* 5. Telegram */}
            {showPlatform('telegram') && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-400">Telegram</span>
                <div
                  className={`max-w-[440px] rounded-2xl p-3 shadow-sm ${
                    isDark ? 'bg-[#182533] text-white' : 'bg-white text-slate-900'
                  }`}
                >
                  <p className="mb-1.5 text-[12px] text-sky-400 underline truncate" dir="ltr">{state.url}</p>
                  <div
                    className={`rounded-md border-s-[3px] border-sky-400 ps-2.5 space-y-1 ${
                      isDark ? 'bg-sky-500/10 py-2 pe-2' : 'bg-sky-50 py-2 pe-2'
                    }`}
                    dir={rtlContent ? 'rtl' : 'ltr'}
                  >
                    <p className="text-[12px] font-bold text-sky-400">{state.siteName || domain}</p>
                    <p className="text-[13px] font-bold leading-snug">{state.title}</p>
                    <p className="text-[12px] opacity-80 line-clamp-2">{state.description}</p>
                    {activePreviewImage && (
                      <img src={activePreviewImage} alt="" className="mt-2 aspect-[1200/630] w-full rounded-md object-cover" />
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Ready HTML Meta Tags Code Block */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="inline-flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                <Code2 className="h-4 w-4 text-[var(--accent-text)]" />
                <span>{t('أكواد HTML Meta & Open Graph الجاهزة للنسخ', 'Ready-to-Paste HTML Meta & OG Tags')}</span>
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadHtml}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  <span>.html</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1.5 rounded-lg brand-gradient px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer hover:opacity-95"
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>{t('تم النسخ!', 'Copied!')}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>{t('نسخ جميع الوسوم', 'Copy All Tags')}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <pre
              dir="ltr"
              className="max-h-[300px] overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[#0b0d14] p-4 font-mono-tabular text-[12px] leading-relaxed text-slate-200"
            >
              <code>{metaHtml}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
