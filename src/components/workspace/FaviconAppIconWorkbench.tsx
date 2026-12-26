import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileArchive,
  Globe,
  Loader2,
  Smartphone,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  buildFaviconPackZipBlob,
  createSampleLogoCanvas,
  DEFAULT_FAVICON_CONFIG,
  drawIconToCanvas,
  generateFullFaviconPack,
  type FaviconDesignConfig,
  type GeneratedFaviconPack,
  type IconBgType,
  type IconShapeMask,
} from '../../lib/faviconAppIconEngine.ts';

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1800);
}

export function FaviconAppIconWorkbench() {
  const { lang, t } = useApp();
  const isAr = lang === 'ar';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [source, setSource] = useState<HTMLImageElement | HTMLCanvasElement | null>(null);
  const [sourceName, setSourceName] = useState<string>('sample-logo.png');
  const [config, setConfig] = useState<FaviconDesignConfig>(DEFAULT_FAVICON_CONFIG);
  const [showSafeZone, setShowSafeZone] = useState<boolean>(false);
  const [pack, setPack] = useState<GeneratedFaviconPack | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [zipping, setZipping] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Initialize built-in crisp sample emblem
  useEffect(() => {
    setSource(createSampleLogoCanvas('B'));
  }, []);

  // Redraw large interactive preview canvas
  useEffect(() => {
    if (!source || !previewCanvasRef.current) return;
    drawIconToCanvas(previewCanvasRef.current, source, 256, config, { showSafeZone });
  }, [source, config, showSafeZone]);

  // Regenerate complete multi-size pack (debounced slightly for smooth slider drag)
  useEffect(() => {
    if (!source) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      setBusy(true);
      try {
        const nextPack = await generateFullFaviconPack(source, config);
        if (active) setPack(nextPack);
      } finally {
        if (active) setBusy(false);
      }
    }, 120);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [source, config]);

  const handleFile = (file?: File) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      setSource(img);
      setSourceName(file.name);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  const handleCopy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
  };

  const handleDownloadZip = async () => {
    if (!pack) return;
    setZipping(true);
    try {
      const zipBlob = await buildFaviconPackZipBlob(pack);
      downloadBlob(zipBlob, 'favicon-app-icons-pack.zip');
    } finally {
      setZipping(false);
    }
  };

  const icon16 = pack?.icons.find((i) => i.size === 16)?.dataUrl;
  const icon32 = pack?.icons.find((i) => i.size === 32)?.dataUrl;
  const icon180 = pack?.icons.find((i) => i.size === 180)?.dataUrl;

  return (
    <div className="space-y-5">
      {/* Top Upload & Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="brand-gradient inline-flex min-h-[38px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            <span>{t('رفع صورة الشعار', 'Upload Logo Image')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSource(createSampleLogoCanvas('B'));
              setSourceName('sample-logo.png');
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{t('شعار تجريبي', 'Sample Logo')}</span>
          </button>
          <span className="max-w-[180px] truncate text-[11px] text-[var(--text-secondary)]">
            {sourceName}
          </span>
        </div>

        <button
          type="button"
          disabled={!pack || zipping}
          onClick={handleDownloadZip}
          className="brand-gradient inline-flex min-h-[38px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
        >
          {zipping ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileArchive className="h-4 w-4" />}
          <span>{t('تحميل الحزمة الكاملة (ZIP)', 'Download Full Pack (ZIP)')}</span>
        </button>
      </div>

      {/* Main Split: Controls + Live Previews */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Controls Column */}
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:col-span-5">
          {/* Shape & Background */}
          <div className="space-y-2">
            <p className="text-xs font-extrabold text-[var(--text-primary)]">
              {t('شكل الأيقونة', 'Icon Shape Mask')}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['square', t('مربع كامل', 'Square')],
                  ['rounded', t('دائري الحواف', 'Rounded')],
                  ['circle', t('دائري كامل', 'Circle')],
                ] as Array<[IconShapeMask, string]>
              ).map(([s, label]) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, shape: s }))}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                    config.shape === s
                      ? 'border-[var(--accent-text)] bg-[var(--accent-text)]/15 text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {config.shape === 'rounded' && (
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-[var(--text-secondary)]">{t('انحناء الحواف', 'Corner Radius')}</span>
                <span className="font-mono-tabular font-bold text-[var(--accent-text)]">{config.cornerRadiusPct}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={45}
                value={config.cornerRadiusPct}
                onChange={(e) => setConfig((c) => ({ ...c, cornerRadiusPct: Number(e.target.value) }))}
                className="w-full accent-indigo-500 cursor-pointer"
              />
            </div>
          )}

          {/* Background Type */}
          <div className="space-y-2">
            <p className="text-xs font-extrabold text-[var(--text-primary)]">
              {t('خلفية الأيقونة', 'Background Fill')}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['transparent', t('شفافة', 'Transparent')],
                  ['solid', t('لون ثابت', 'Solid')],
                  ['gradient', t('تدرج لوني', 'Gradient')],
                ] as Array<[IconBgType, string]>
              ).map(([b, label]) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, bgType: b }))}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                    config.bgType === b
                      ? 'border-[var(--accent-text)] bg-[var(--accent-text)]/15 text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {config.bgType !== 'transparent' && (
              <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                <label className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2">
                  <span className="text-[var(--text-secondary)]">{t('اللون الأساسي', 'Start')}</span>
                  <input
                    type="color"
                    value={config.bgColor}
                    onChange={(e) => setConfig((c) => ({ ...c, bgColor: e.target.value }))}
                    className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
                  />
                </label>
                {config.bgType === 'gradient' && (
                  <label className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2">
                    <span className="text-[var(--text-secondary)]">{t('لون النهاية', 'End')}</span>
                    <input
                      type="color"
                      value={config.gradientEnd}
                      onChange={(e) => setConfig((c) => ({ ...c, gradientEnd: e.target.value }))}
                      className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
                    />
                  </label>
                )}
              </div>
            )}

            {config.bgType === 'gradient' && (
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">{t('زاوية التدرج', 'Gradient Angle')}</span>
                  <span className="font-mono-tabular font-bold text-[var(--accent-text)]">{config.gradientAngle}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={config.gradientAngle}
                  onChange={(e) => setConfig((c) => ({ ...c, gradientAngle: Number(e.target.value) }))}
                  className="w-full accent-indigo-500 cursor-pointer"
                />
              </div>
            )}
          </div>

          {/* Safe Zone Padding */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex justify-between text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">{t('هوامش الأمان الداخلية (Padding)', 'Safe-Zone Padding')}</span>
              <span className="font-mono-tabular font-bold text-[var(--accent-text)]">{config.paddingPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={35}
              value={config.paddingPct}
              onChange={(e) => setConfig((c) => ({ ...c, paddingPct: Number(e.target.value) }))}
              className="w-full accent-indigo-500 cursor-pointer"
            />
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={showSafeZone}
                onChange={(e) => setShowSafeZone(e.target.checked)}
              />
              <span>{t('إظهار دليل المنطقة الآمنة (80% Maskable)', 'Show 80% Maskable Safe-Zone Guide')}</span>
            </label>
          </div>

          {/* Manifest Settings */}
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3 text-xs">
            <p className="font-extrabold text-[var(--text-primary)]">
              {t('بيانات ملف site.webmanifest', 'Manifest Metadata')}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">{t('اسم التطبيق', 'App Name')}</span>
                <input
                  type="text"
                  value={config.appName}
                  onChange={(e) => setConfig((c) => ({ ...c, appName: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">{t('الاسم المختصر', 'Short Name')}</span>
                <input
                  type="text"
                  value={config.shortName}
                  onChange={(e) => setConfig((c) => ({ ...c, shortName: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-[var(--text-primary)]"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">{t('مسار الملفات', 'Base Path')}</span>
                <input
                  type="text"
                  value={config.basePath}
                  dir="ltr"
                  onChange={(e) => setConfig((c) => ({ ...c, basePath: e.target.value || '/' }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 font-mono text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">{t('لون السمة', 'Theme Color')}</span>
                <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1">
                  <input
                    type="color"
                    value={config.themeColor}
                    onChange={(e) => setConfig((c) => ({ ...c, themeColor: e.target.value }))}
                    className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent"
                  />
                  <span className="font-mono text-[11px]">{config.themeColor}</span>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Live Previews Column */}
        <div className="space-y-4 lg:col-span-7">
          {/* Master Preview + Mockups */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex flex-col items-center justify-center rounded-xl bg-[repeating-conic-gradient(rgba(148,163,184,0.14)_0%_25%,transparent_0%_50%)] bg-[length:16px_16px] p-5">
              <canvas ref={previewCanvasRef} className="h-40 w-40 drop-shadow-md" />
              <p className="mt-2 text-[11px] font-semibold text-[var(--text-secondary)]">
                {busy ? t('جارٍ التحديث...', 'Updating...') : t('معاينة حية بدقة عالية', 'Live High-DPI Preview')}
              </p>
            </div>

            <div className="space-y-3">
              {/* Browser Tab Mockup */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold text-[var(--text-secondary)]">
                  <Globe className="h-3.5 w-3.5" />
                  <span>{t('تبويب المتصفح', 'Browser Tab')}</span>
                </p>
                <div className="flex items-center gap-2 rounded-lg bg-[var(--bg-surface)] px-3 py-2 border border-[var(--border-subtle)]">
                  {icon16 && <img src={icon16} alt="16px tab" className="h-4 w-4 shrink-0" />}
                  <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {config.appName || 'My Web App'}
                  </span>
                </div>
              </div>

              {/* Google Search Mockup */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                <p className="mb-1.5 text-[10px] font-bold text-[var(--text-secondary)]">
                  {t('نتائج بحث Google', 'Google Search Result')}
                </p>
                <div className="flex items-center gap-2">
                  {icon32 && <img src={icon32} alt="32px serp" className="h-6 w-6 rounded-full" />}
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-bold text-[var(--text-primary)]">{config.appName}</p>
                    <p className="truncate text-[10px] text-sky-500" dir="ltr">https://example.com</p>
                  </div>
                </div>
              </div>

              {/* Mobile Home Screen Mockup */}
              <div className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                {icon180 && <img src={icon180} alt="180px iOS" className="h-12 w-12 rounded-xl shadow" />}
                <div className="min-w-0">
                  <p className="flex items-center gap-1 text-[10px] font-bold text-[var(--text-secondary)]">
                    <Smartphone className="h-3 w-3" />
                    <span>{t('شاشة iPhone / Android', 'Mobile Home Screen')}</span>
                  </p>
                  <p className="truncate text-xs font-bold text-[var(--text-primary)]">{config.shortName}</p>
                </div>
              </div>
            </div>
          </div>

          {/* All Generated Sizes Grid */}
          {pack && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold text-[var(--text-primary)]">
                  {t('المقاسات القياسية المولّدة (PNG + ICO)', 'Generated Standard Sizes (PNG + ICO)')}
                </h3>
                <button
                  type="button"
                  onClick={() => downloadBlob(pack.icoBlob, 'favicon.ico')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
                >
                  <Download className="h-3 w-3 text-[var(--accent-text)]" />
                  <span>favicon.ico (16/32/48)</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {pack.icons.map((icon) => (
                  <div
                    key={icon.fileName}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[repeating-conic-gradient(rgba(148,163,184,0.14)_0%_25%,transparent_0%_50%)] bg-[length:10px_10px]">
                        <img
                          src={icon.dataUrl}
                          alt={icon.fileName}
                          style={{ width: Math.min(36, Math.max(16, icon.size)), height: Math.min(36, Math.max(16, icon.size)) }}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-mono text-[11px] font-bold text-[var(--text-primary)]">
                          {icon.size}×{icon.size}
                        </p>
                        <p className="truncate text-[10px] text-[var(--text-secondary)]">
                          {isAr ? icon.labelAr : icon.labelEn}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadBlob(icon.blob, icon.fileName)}
                      className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 text-[10px] font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
                    >
                      <Download className="h-3 w-3" />
                      <span>{icon.fileName}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* HTML Snippet & site.webmanifest */}
      {pack && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-primary)]">
                <Code2 className="h-4 w-4 text-[var(--accent-text)]" />
                <span>{t('كود الربط الجاهز (<head> HTML)', 'Ready-to-Copy HTML Snippet')}</span>
              </h3>
              <button
                type="button"
                onClick={() => handleCopy('html', pack.htmlSnippet)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer"
              >
                {copiedKey === 'html' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                <span>{copiedKey === 'html' ? t('تم النسخ', 'Copied') : t('نسخ', 'Copy')}</span>
              </button>
            </div>
            <pre
              dir="ltr"
              className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 font-mono text-[11px] text-[var(--text-primary)]"
            >
              {pack.htmlSnippet}
            </pre>
          </div>

          <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold text-[var(--text-primary)]">site.webmanifest</h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCopy('manifest', pack.manifestJson)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer"
                >
                  {copiedKey === 'manifest' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedKey === 'manifest' ? t('تم النسخ', 'Copied') : t('نسخ', 'Copy')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      new Blob([pack.manifestJson], { type: 'application/manifest+json;charset=utf-8' }),
                      'site.webmanifest'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer"
                >
                  <Download className="h-3 w-3" />
                  <span>{t('تحميل', 'Save')}</span>
                </button>
              </div>
            </div>
            <pre
              dir="ltr"
              className="max-h-48 overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 font-mono text-[11px] text-[var(--text-primary)]"
            >
              {pack.manifestJson}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
