import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BadgeCheck,
  Check,
  Copy,
  Download,
  ImagePlus,
  Layers,
  Palette,
  Quote,
  RefreshCw,
  Sparkles,
  Trash2,
  Type,
  User,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  LUXURY_GRADIENTS,
  QUOTE_ASPECT_PRESETS,
  QUOTE_FONT_OPTIONS,
  exportCanvasToBlob,
  renderSocialQuoteCanvas,
  type QuoteAlign,
  type QuoteAspectPresetId,
  type QuoteBgMode,
  type QuoteDirection,
  type QuoteMarkStyle,
  type QuoteRenderState,
} from '../../lib/socialQuoteEngine.ts';

const SAMPLE_QUOTES_AR = [
  'البساطة هي أرقى درجات الإتقان في التصميم والحياة.',
  'النجاح لا يأتي من الخطوات العملاقة فقط، بل من الاستمرار اليومي الهادئ.',
  'اصنع قيمة حقيقية يبحث عنها الناس، وسيصل صوتك أبعد مما تتخيل.',
];

const SAMPLE_QUOTES_EN = [
  'Simplicity is the ultimate sophistication in both design and craft.',
  'Great work is built through calm, consistent steps repeated every day.',
  'Create something genuinely useful, and your audience will find you.',
];

export function SocialQuoteMakerWorkbench() {
  const { lang, t } = useApp();
  const isAr = lang === 'ar';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const [state, setState] = useState<QuoteRenderState>(() => ({
    presetId: 'square',
    bgMode: 'glass',
    gradientId: 'midnight-violet',
    customOverlayOpacity: 0.45,
    customBgBlur: 0,
    glassBlurAlpha: 0.14,
    quoteText: isAr ? SAMPLE_QUOTES_AR[0] : SAMPLE_QUOTES_EN[0],
    fontId: isAr ? 'cairo' : 'jakarta',
    fontSize: isAr ? 54 : 52,
    lineHeight: isAr ? 1.62 : 1.44,
    align: 'center',
    direction: 'auto',
    textColor: '#ffffff',
    accentColor: '#e879f9',
    quoteMarkStyle: 'classic',
    showFrame: true,
    showVerified: true,
    authorName: isAr ? 'حلول الصور' : 'Image Solutions',
    authorHandle: '@imagesolutions',
    footerNote: 'imagesolutions.app',
    paddingScale: 1,
  }));

  const [bgImage, setBgImage] = useState<HTMLImageElement | null>(null);
  const [bgImageName, setBgImageName] = useState('');
  const [avatarImage, setAvatarImage] = useState<HTMLImageElement | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState('');
  const [fontsLoadedTick, setFontsLoadedTick] = useState(0);
  const [copiedImg, setCopiedImg] = useState(false);
  const [downloading, setDownloading] = useState<'png' | 'webp' | null>(null);
  const [activeTab, setActiveTab] = useState<'content' | 'bg' | 'style' | 'author'>('content');

  const activePreset = useMemo(
    () => QUOTE_ASPECT_PRESETS.find((p) => p.id === state.presetId) ?? QUOTE_ASPECT_PRESETS[0],
    [state.presetId]
  );

  // Trigger re-render after web fonts finish loading
  useEffect(() => {
    let active = true;
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (active) setFontsLoadedTick((v) => v + 1);
      });
    }
    return () => {
      active = false;
    };
  }, [state.fontId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderSocialQuoteCanvas(canvas, state, bgImage, avatarImage);
  }, [state, bgImage, avatarImage, fontsLoadedTick]);

  const updateState = <K extends keyof QuoteRenderState>(key: K, value: QuoteRenderState[K]) => {
    setState((prev) => ({ ...prev, [key]: value }));
  };

  const applyGradientPreset = (gradId: string) => {
    const preset = LUXURY_GRADIENTS.find((g) => g.id === gradId);
    if (!preset) return;
    setState((prev) => ({
      ...prev,
      gradientId: gradId,
      textColor: preset.defaultText,
      accentColor: preset.accent,
      bgMode: prev.bgMode === 'image' ? 'gradient' : prev.bgMode,
    }));
  };

  const loadImageFile = (file: File, onReady: (img: HTMLImageElement, url: string) => void) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => onReady(img, url);
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  const handleBgUpload = (file?: File) => {
    if (!file || !file.type.startsWith('image/')) return;
    setBgImageName(file.name);
    loadImageFile(file, (img) => {
      setBgImage(img);
      updateState('bgMode', 'image');
    });
  };

  const handleAvatarUpload = (file?: File) => {
    if (!file || !file.type.startsWith('image/')) return;
    if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
    loadImageFile(file, (img, url) => {
      setAvatarImage(img);
      setAvatarPreviewUrl(url);
    });
  };

  const handleRandomSample = () => {
    const pool = isAr ? SAMPLE_QUOTES_AR : SAMPLE_QUOTES_EN;
    const currentIdx = pool.indexOf(state.quoteText);
    const next = pool[(currentIdx + 1) % pool.length];
    updateState('quoteText', next);
  };

  const handleExport = async (format: 'png' | 'webp') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setDownloading(format);
    try {
      if (document.fonts?.ready) await document.fonts.ready;
      renderSocialQuoteCanvas(canvas, state, bgImage, avatarImage);
      const blob = await exportCanvasToBlob(canvas, format, 0.95);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `quote-card-${activePreset.width}x${activePreset.height}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } finally {
      setDownloading(null);
    }
  };

  const handleCopyImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ClipboardItem === 'undefined') return;
    try {
      const blob = await exportCanvasToBlob(canvas, 'png');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopiedImg(true);
      setTimeout(() => setCopiedImg(false), 2000);
    } catch {
      // Clipboard image permission denied in some contexts
    }
  };

  const tabs = [
    { id: 'content' as const, label: t('النص والمقاس', 'Text & Size'), icon: Type },
    { id: 'bg' as const, label: t('الخلفية', 'Background'), icon: Palette },
    { id: 'style' as const, label: t('التصميم والخط', 'Typography'), icon: Sparkles },
    { id: 'author' as const, label: t('الحساب والشعار', 'Author'), icon: User },
  ];

  return (
    <div className="space-y-6">
      {/* Top Aspect Preset Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <div className="flex flex-wrap items-center gap-2">
          {QUOTE_ASPECT_PRESETS.map((preset) => {
            const active = state.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => updateState('presetId', preset.id as QuoteAspectPresetId)}
                className={`flex flex-col items-start rounded-xl border px-3.5 py-2 text-start transition-all cursor-pointer ${
                  active
                    ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/70 text-[var(--accent-text)] shadow-sm'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:border-[var(--btn-primary)]/40'
                }`}
              >
                <span className="text-xs font-bold">{isAr ? preset.labelAr : preset.labelEn}</span>
                <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                  {preset.sublabel}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyImage}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            {copiedImg ? (
              <>
                <Check className="h-4 w-4 text-emerald-500" />
                <span>{t('تم نسخ الصورة', 'Copied!')}</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 text-[var(--accent-text)]" />
                <span>{t('نسخ كصورة', 'Copy Image')}</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => handleExport('webp')}
            disabled={downloading !== null}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer disabled:opacity-60"
          >
            <Download className="h-4 w-4 text-[var(--accent-text)]" />
            <span>{downloading === 'webp' ? '...' : 'WebP'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('png')}
            disabled={downloading !== null}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl brand-gradient px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            <span>{downloading === 'png' ? t('جارٍ التصدير...', 'Exporting...') : t('تحميل PNG عالي الدقة', 'Download HD PNG')}</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Studio Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Controls Panel */}
        <div className="lg:col-span-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-[11px] font-bold transition-colors cursor-pointer ${
                    active
                      ? 'brand-gradient text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            {activeTab === 'content' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="quote-text-input" className="text-sm font-bold text-[var(--text-primary)]">
                    {t('نص الاقتباس أو المنشور', 'Quote / Post Text')}
                  </label>
                  <button
                    type="button"
                    onClick={handleRandomSample}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{t('اقتباس جاهز', 'Sample')}</span>
                  </button>
                </div>
                <textarea
                  id="quote-text-input"
                  rows={5}
                  value={state.quoteText}
                  onChange={(e) => updateState('quoteText', e.target.value)}
                  placeholder={t('اكتب نص الاقتباس أو الحكمة هنا...', 'Write your quote or post text here...')}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-3 text-sm leading-relaxed text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
                />

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                      {t('محاذاة النص', 'Alignment')}
                    </span>
                    <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
                      {([
                        { id: 'right', icon: AlignRight },
                        { id: 'center', icon: AlignCenter },
                        { id: 'left', icon: AlignLeft },
                      ] as const).map(({ id, icon: Icon }) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => updateState('align', id as QuoteAlign)}
                          className={`flex items-center justify-center rounded-lg py-2 cursor-pointer ${
                            state.align === id
                              ? 'bg-[var(--purple-panel)] text-[var(--accent-text)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                      {t('اتجاه الكتابة', 'Direction')}
                    </span>
                    <select
                      value={state.direction}
                      onChange={(e) => updateState('direction', e.target.value as QuoteDirection)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <option value="auto">{t('تلقائي', 'Auto Detect')}</option>
                      <option value="rtl">{t('عربي (RTL)', 'RTL')}</option>
                      <option value="ltr">{t('إنجليزي (LTR)', 'LTR')}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                    {t('شكل علامة الاقتباس', 'Quote Mark Style')}
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {([
                      { id: 'classic', label: t('كلاسيكي', 'Classic') },
                      { id: 'bar', label: t('شريط جانبي', 'Accent Bar') },
                      { id: 'minimal', label: t('خط علوي', 'Minimal') },
                      { id: 'none', label: t('بدون', 'None') },
                    ] as const).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => updateState('quoteMarkStyle', item.id as QuoteMarkStyle)}
                        className={`rounded-xl border px-2 py-2 text-xs font-semibold cursor-pointer ${
                          state.quoteMarkStyle === item.id
                            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/70 text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {activeTab === 'bg' && (
              <>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'gradient', label: t('تدرج فاخر', 'Gradient') },
                    { id: 'glass', label: t('زجاجي Glass', 'Glassmorphism') },
                    { id: 'image', label: t('صورة مخصصة', 'Custom Image') },
                  ] as const).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => updateState('bgMode', mode.id as QuoteBgMode)}
                      className={`rounded-xl border px-2.5 py-2.5 text-xs font-bold cursor-pointer ${
                        state.bgMode === mode.id
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/70 text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                <div>
                  <span className="mb-2 block text-xs font-semibold text-[var(--text-secondary)]">
                    {t('لوحات التدرج اللوني الفاخرة', 'Luxury Gradient Themes')}
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {LUXURY_GRADIENTS.map((grad) => {
                      const active = state.gradientId === grad.id;
                      return (
                        <button
                          key={grad.id}
                          type="button"
                          onClick={() => applyGradientPreset(grad.id)}
                          className={`group flex flex-col items-center gap-1 rounded-xl border p-1.5 transition-all cursor-pointer ${
                            active
                              ? 'border-[var(--btn-primary)] ring-2 ring-[var(--btn-primary)]/30'
                              : 'border-[var(--border-subtle)] hover:border-[var(--btn-primary)]/40'
                          }`}
                        >
                          <span
                            className="h-10 w-full rounded-lg shadow-inner"
                            style={{
                              background: `linear-gradient(${grad.angleDeg}deg, ${grad.stops[0]}, ${grad.stops[1]}, ${grad.stops[2]})`,
                            }}
                          />
                          <span className="text-[10px] font-semibold text-[var(--text-secondary)] truncate w-full text-center">
                            {isAr ? grad.nameAr : grad.nameEn}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {state.bgMode === 'glass' && (
                  <label className="block space-y-1">
                    <div className="flex justify-between text-xs font-semibold text-[var(--text-secondary)]">
                      <span>{t('شفافية البطاقة الزجاجية', 'Glass Card Frost Opacity')}</span>
                      <span className="font-mono-tabular">{Math.round(state.glassBlurAlpha * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.06}
                      max={0.42}
                      step={0.02}
                      value={state.glassBlurAlpha}
                      onChange={(e) => updateState('glassBlurAlpha', Number(e.target.value))}
                      className="w-full accent-[var(--btn-primary)]"
                    />
                  </label>
                )}

                <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
                  <input
                    ref={bgInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleBgUpload(e.target.files?.[0])}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => bgInputRef.current?.click()}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--btn-primary)]/50 bg-[var(--purple-panel)]/30 px-4 py-3 text-xs font-bold text-[var(--accent-text)] hover:bg-[var(--purple-panel)]/55 cursor-pointer"
                    >
                      <ImagePlus className="h-4 w-4" />
                      <span>{bgImageName || t('رفع صورة خلفية من جهازك', 'Upload Background Image')}</span>
                    </button>
                    {bgImage && (
                      <button
                        type="button"
                        onClick={() => {
                          setBgImage(null);
                          setBgImageName('');
                          updateState('bgMode', 'gradient');
                        }}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        title={t('إزالة الصورة', 'Remove image')}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {state.bgMode === 'image' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <div className="flex justify-between text-xs font-semibold text-[var(--text-secondary)]">
                          <span>{t('تعتيم الخلفية', 'Dark Scrim')}</span>
                          <span className="font-mono-tabular">{Math.round(state.customOverlayOpacity * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={0.85}
                          step={0.05}
                          value={state.customOverlayOpacity}
                          onChange={(e) => updateState('customOverlayOpacity', Number(e.target.value))}
                          className="w-full accent-[var(--btn-primary)]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <div className="flex justify-between text-xs font-semibold text-[var(--text-secondary)]">
                          <span>{t('ضبابية الخلفية', 'Backdrop Blur')}</span>
                          <span className="font-mono-tabular">{state.customBgBlur}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={18}
                          step={1}
                          value={state.customBgBlur}
                          onChange={(e) => updateState('customBgBlur', Number(e.target.value))}
                          className="w-full accent-[var(--btn-primary)]"
                        />
                      </label>
                    </div>
                  )}
                </div>

                <label className="flex items-center justify-between gap-3 pt-1 text-xs font-semibold text-[var(--text-primary)] cursor-pointer">
                  <span className="inline-flex items-center gap-2">
                    <Layers className="h-4 w-4 text-[var(--accent-text)]" />
                    {t('إظهار الإطار الخارجي الزخرفي', 'Show Decorative Outer Frame')}
                  </span>
                  <input
                    type="checkbox"
                    checked={state.showFrame}
                    onChange={(e) => updateState('showFrame', e.target.checked)}
                    className="h-4 w-4 accent-[var(--btn-primary)]"
                  />
                </label>
              </>
            )}

            {activeTab === 'style' && (
              <>
                <div>
                  <label htmlFor="quote-font-select" className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                    {t('الخط العربي والإنجليزي', 'Arabic & English Font')}
                  </label>
                  <select
                    id="quote-font-select"
                    value={state.fontId}
                    onChange={(e) => updateState('fontId', e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5 text-sm font-semibold text-[var(--text-primary)]"
                  >
                    <optgroup label={t('خطوط عربية احترافية', 'Arabic Fonts')}>
                      {QUOTE_FONT_OPTIONS.filter((f) => f.group === 'ar').map((font) => (
                        <option key={font.id} value={font.id}>
                          {font.label}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label={t('خطوط إنجليزية احترافية', 'English Fonts')}>
                      {QUOTE_FONT_OPTIONS.filter((f) => f.group === 'en').map((font) => (
                        <option key={font.id} value={font.id}>
                          {font.label}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs font-semibold text-[var(--text-secondary)]">
                    <span>{t('حجم الخط', 'Font Size')}</span>
                    <span className="font-mono-tabular">{state.fontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={30}
                    max={92}
                    step={2}
                    value={state.fontSize}
                    onChange={(e) => updateState('fontSize', Number(e.target.value))}
                    className="w-full accent-[var(--btn-primary)]"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs font-semibold text-[var(--text-secondary)]">
                    <span>{t('تباعد الأسطر', 'Line Height')}</span>
                    <span className="font-mono-tabular">{state.lineHeight.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={1.2}
                    max={2.1}
                    step={0.04}
                    value={state.lineHeight}
                    onChange={(e) => updateState('lineHeight', Number(e.target.value))}
                    className="w-full accent-[var(--btn-primary)]"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs font-semibold text-[var(--text-secondary)]">
                    <span>{t('الهوامش الداخلية', 'Canvas Padding')}</span>
                    <span className="font-mono-tabular">{Math.round(state.paddingScale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.7}
                    max={1.35}
                    step={0.05}
                    value={state.paddingScale}
                    onChange={(e) => updateState('paddingScale', Number(e.target.value))}
                    className="w-full accent-[var(--btn-primary)]"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <label className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]">
                    <span>{t('لون النص', 'Text Color')}</span>
                    <input
                      type="color"
                      value={state.textColor}
                      onChange={(e) => updateState('textColor', e.target.value)}
                      className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]">
                    <span>{t('لون التمييز', 'Accent Color')}</span>
                    <input
                      type="color"
                      value={state.accentColor}
                      onChange={(e) => updateState('accentColor', e.target.value)}
                      className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent"
                    />
                  </label>
                </div>
              </>
            )}

            {activeTab === 'author' && (
              <>
                <div className="flex items-center gap-3">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
                  />
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[var(--btn-primary)]/40 bg-[var(--bg-page)]">
                    {avatarPreviewUrl ? (
                      <img src={avatarPreviewUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <User className="h-6 w-6 text-[var(--text-secondary)]" />
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                    >
                      <ImagePlus className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                      <span>{t('رفع صورة رمزية (Avatar)', 'Upload Avatar')}</span>
                    </button>
                    {avatarImage && (
                      <button
                        type="button"
                        onClick={() => {
                          if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
                          setAvatarImage(null);
                          setAvatarPreviewUrl('');
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 px-2.5 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t('حذف', 'Remove')}</span>
                      </button>
                    )}
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t('الاسم أو اسم الحساب', 'Author / Account Name')}
                  </span>
                  <input
                    type="text"
                    value={state.authorName}
                    onChange={(e) => updateState('authorName', e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t('المعرّف (@Handle)', 'Handle (@username)')}
                  </span>
                  <input
                    type="text"
                    dir="ltr"
                    value={state.authorHandle}
                    onChange={(e) => updateState('authorHandle', e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t('سطر سفلي اختياري (رابط أو تاريخ)', 'Footer Note / Domain')}
                  </span>
                  <input
                    type="text"
                    value={state.footerNote}
                    onChange={(e) => updateState('footerNote', e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  />
                </label>

                <label className="flex items-center justify-between text-xs font-semibold text-[var(--text-primary)] cursor-pointer">
                  <span className="inline-flex items-center gap-1.5">
                    <BadgeCheck className="h-4 w-4 text-sky-400" />
                    {t('عرض علامة التوثيق بجانب الاسم', 'Show Verified Badge')}
                  </span>
                  <input
                    type="checkbox"
                    checked={state.showVerified}
                    onChange={(e) => updateState('showVerified', e.target.checked)}
                    className="h-4 w-4 accent-[var(--btn-primary)]"
                  />
                </label>
              </>
            )}
          </div>
        </div>

        {/* Live Canvas Preview */}
        <div className="lg:col-span-7">
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6">
            <div className="mb-3 flex w-full items-center justify-between text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <Quote className="h-4 w-4 text-[var(--accent-text)]" />
                {t('المعاينة المباشرة بدقة التصدير الأصلية', 'Live Pixel-Exact Preview')}
              </span>
              <span className="font-mono-tabular">
                {activePreset.width} × {activePreset.height} px
              </span>
            </div>

            <div className="flex w-full items-center justify-center overflow-hidden rounded-xl bg-[var(--bg-page)] p-3 sm:p-5">
              <canvas
                ref={canvasRef}
                className="max-h-[600px] w-auto max-w-full rounded-xl shadow-2xl"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
