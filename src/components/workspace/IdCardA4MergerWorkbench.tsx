import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CreditCard,
  Download,
  FileText,
  Printer,
  RotateCcw,
  RotateCw,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  CARD_SIZE_PRESETS,
  DEFAULT_SIDE_TRANSFORM,
  createDemoIdCardImage,
  exportA4ToPdfBlob,
  exportA4ToPngBlob,
  getMaxCopiesThatFit,
  renderA4SheetCanvas,
  type A4LayoutSettings,
  type CardFilterMode,
  type CardSideTransform,
  type CardSizePreset,
  type PairArrangement,
  type SheetOrientation,
} from '../../lib/idCardA4Engine.ts';

export function IdCardA4MergerWorkbench() {
  const { lang, t } = useApp();
  const isAr = lang === 'ar';
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frontInputRef = useRef<HTMLInputElement | null>(null);
  const backInputRef = useRef<HTMLInputElement | null>(null);

  const [frontImg, setFrontImg] = useState<HTMLImageElement | null>(null);
  const [backImg, setBackImg] = useState<HTMLImageElement | null>(null);
  const [frontName, setFrontName] = useState('');
  const [backName, setBackName] = useState('');
  const [frontTransform, setFrontTransform] = useState<CardSideTransform>({ ...DEFAULT_SIDE_TRANSFORM });
  const [backTransform, setBackTransform] = useState<CardSideTransform>({ ...DEFAULT_SIDE_TRANSFORM });
  const [activeSide, setActiveSide] = useState<'front' | 'back'>('front');
  const [exporting, setExporting] = useState<'pdf' | 'png' | null>(null);

  const [settings, setSettings] = useState<A4LayoutSettings>(() => ({
    sizePreset: 'id1',
    orientation: 'portrait',
    arrangement: 'vertical',
    copies: 1,
    gapMm: 10,
    pairGapMm: 14,
    showCutGuides: true,
    showLabels: true,
    roundedCorners: true,
    pureWhiteBg: true,
    isArabicLabels: isAr,
  }));

  useEffect(() => {
    setSettings((prev) => ({ ...prev, isArabicLabels: isAr }));
  }, [isAr]);

  const maxCopies = useMemo(() => getMaxCopiesThatFit(settings), [settings]);

  useEffect(() => {
    if (settings.copies > maxCopies) {
      setSettings((prev) => ({ ...prev, copies: maxCopies }));
    }
  }, [maxCopies, settings.copies]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    renderA4SheetCanvas(canvas, frontImg, backImg, frontTransform, backTransform, settings, 4.5);
  }, [frontImg, backImg, frontTransform, backTransform, settings]);

  const activeTransform = activeSide === 'front' ? frontTransform : backTransform;
  const setActiveTransform = (patch: Partial<CardSideTransform>) => {
    if (activeSide === 'front') {
      setFrontTransform((prev) => ({ ...prev, ...patch }));
    } else {
      setBackTransform((prev) => ({ ...prev, ...patch }));
    }
  };

  const applyFilterBoth = (filter: CardFilterMode) => {
    setFrontTransform((prev) => ({ ...prev, filter }));
    setBackTransform((prev) => ({ ...prev, filter }));
  };

  const loadFile = (file: File | undefined, side: 'front' | 'back') => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (side === 'front') {
        setFrontImg(img);
        setFrontName(file.name);
      } else {
        setBackImg(img);
        setBackName(file.name);
      }
      setActiveSide(side);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  const handleLoadDemo = async () => {
    const [demoFront, demoBack] = await Promise.all([
      createDemoIdCardImage('front'),
      createDemoIdCardImage('back'),
    ]);
    setFrontImg(demoFront);
    setBackImg(demoBack);
    setFrontName(t('عينة_الوجه.png', 'demo-front.png'));
    setBackName(t('عينة_الظهر.png', 'demo-back.png'));
  };

  const handleExportPdf = async () => {
    setExporting('pdf');
    try {
      const blob = await exportA4ToPdfBlob(frontImg, backImg, frontTransform, backTransform, settings);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `id-card-a4-${settings.copies}x.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } finally {
      setExporting(null);
    }
  };

  const handleExportPng = async () => {
    setExporting('png');
    try {
      const blob = await exportA4ToPngBlob(frontImg, backImg, frontTransform, backTransform, settings);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `id-card-a4-300dpi-${settings.copies}x.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } finally {
      setExporting(null);
    }
  };

  const handlePrintNow = async () => {
    const blob = await exportA4ToPngBlob(frontImg, backImg, frontTransform, backTransform, settings);
    const url = URL.createObjectURL(blob);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(`<html><head><style>@page{size:A4 ${settings.orientation};margin:0}body{margin:0;display:flex;justify-content:center;align-items:center}img{width:100%;height:auto}</style></head><body><img src="${url}" onload="window.print()" /></body></html>`);
      doc.close();
    }
    setTimeout(() => {
      iframe.remove();
      URL.revokeObjectURL(url);
    }, 60000);
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleLoadDemo}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--btn-primary)]/40 bg-[var(--purple-panel)]/50 px-3.5 py-2 text-xs font-bold text-[var(--accent-text)] hover:bg-[var(--purple-panel)] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t('تجربة ببطاقة نموذجية', 'Try Demo ID Card')}</span>
          </button>
          <span className="text-xs font-semibold text-[var(--text-secondary)]">
            {t('الحجم الحقيقي للطباعة:', 'True Print Size:')}{' '}
            <strong className="font-mono-tabular text-[var(--text-primary)]">
              {CARD_SIZE_PRESETS[settings.sizePreset].spec}
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrintNow}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <Printer className="h-4 w-4 text-[var(--accent-text)]" />
            <span>{t('طباعة مباشرة', 'Print A4')}</span>
          </button>
          <button
            type="button"
            onClick={handleExportPng}
            disabled={exporting !== null}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer disabled:opacity-60"
          >
            <Download className="h-4 w-4 text-[var(--accent-text)]" />
            <span>{exporting === 'png' ? '...' : 'PNG 300 DPI'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exporting !== null}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl brand-gradient px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer disabled:opacity-60"
          >
            <FileText className="h-4 w-4" />
            <span>{exporting === 'pdf' ? t('جارٍ التصدير...', 'Building PDF...') : t('تحميل PDF جاهز للطباعة', 'Download Print PDF')}</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Studio */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Controls Column */}
        <div className="lg:col-span-5 space-y-4">
          {/* Upload Front & Back */}
          <div className="grid grid-cols-2 gap-3">
            <input
              ref={frontInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => loadFile(e.target.files?.[0], 'front')}
            />
            <input
              ref={backInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => loadFile(e.target.files?.[0], 'back')}
            />

            {([
              { side: 'front' as const, img: frontImg, name: frontName, ref: frontInputRef, label: t('صورة الوجه الأمامي', 'Front Side') },
              { side: 'back' as const, img: backImg, name: backName, ref: backInputRef, label: t('صورة الوجه الخلفي', 'Back Side') },
            ]).map((slot) => (
              <div
                key={slot.side}
                className={`rounded-2xl border p-3 transition-colors ${
                  activeSide === slot.side
                    ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/25'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-2">
                  <button
                    type="button"
                    onClick={() => setActiveSide(slot.side)}
                    className="text-xs font-bold text-[var(--text-primary)] cursor-pointer"
                  >
                    {slot.label}
                  </button>
                  {slot.img && (
                    <button
                      type="button"
                      onClick={() => {
                        if (slot.side === 'front') {
                          setFrontImg(null);
                          setFrontName('');
                        } else {
                          setBackImg(null);
                          setBackName('');
                        }
                      }}
                      className="text-rose-500 hover:opacity-80 cursor-pointer"
                      aria-label={t('حذف', 'Remove')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => slot.ref.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--btn-primary)]/40 bg-[var(--bg-page)] px-2 py-4 text-center cursor-pointer hover:border-[var(--btn-primary)]"
                >
                  <Upload className="h-5 w-5 text-[var(--accent-text)]" />
                  <span className="truncate w-full text-[11px] font-semibold text-[var(--text-secondary)]">
                    {slot.name || t('رفع صورة', 'Upload Image')}
                  </span>
                </button>
              </div>
            ))}
          </div>

          {/* Crop, Rotate, Tilt & Filter Controls for Active Side */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
                <button
                  type="button"
                  onClick={() => setActiveSide('front')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    activeSide === 'front' ? 'brand-gradient text-white' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {t('تعديل الوجه', 'Edit Front')}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSide('back')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    activeSide === 'back' ? 'brand-gradient text-white' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {t('تعديل الظهر', 'Edit Back')}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setActiveTransform({ ...DEFAULT_SIDE_TRANSFORM })}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t('إعادة ضبط', 'Reset')}</span>
              </button>
            </div>

            {/* Rotate 90° + Fine Tilt */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setActiveTransform({
                    rotation90: (((activeTransform.rotation90 + 270) % 360) as 0 | 90 | 180 | 270),
                  })
                }
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] py-2 text-xs font-bold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>-90°</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveTransform({
                    rotation90: (((activeTransform.rotation90 + 90) % 360) as 0 | 90 | 180 | 270),
                  })
                }
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] py-2 text-xs font-bold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span>+90°</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
                  <span>{t('تعديل الميلان', 'Tilt / Deskew')}</span>
                  <span className="font-mono-tabular">{activeTransform.tiltDeg.toFixed(1)}°</span>
                </div>
                <input
                  type="range"
                  min={-15}
                  max={15}
                  step={0.5}
                  value={activeTransform.tiltDeg}
                  onChange={(e) => setActiveTransform({ tiltDeg: Number(e.target.value) })}
                  className="w-full accent-[var(--btn-primary)]"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
                  <span>{t('تكبير / قص', 'Crop Zoom')}</span>
                  <span className="font-mono-tabular">{Math.round(activeTransform.zoom * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={2.2}
                  step={0.05}
                  value={activeTransform.zoom}
                  onChange={(e) => setActiveTransform({ zoom: Number(e.target.value) })}
                  className="w-full accent-[var(--btn-primary)]"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
                  <span>{t('إزاحة أفقية', 'Pan X')}</span>
                  <span className="font-mono-tabular">{activeTransform.offsetX}%</span>
                </div>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  step={1}
                  value={activeTransform.offsetX}
                  onChange={(e) => setActiveTransform({ offsetX: Number(e.target.value) })}
                  className="w-full accent-[var(--btn-primary)]"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
                  <span>{t('إزاحة رأسية', 'Pan Y')}</span>
                  <span className="font-mono-tabular">{activeTransform.offsetY}%</span>
                </div>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  step={1}
                  value={activeTransform.offsetY}
                  onChange={(e) => setActiveTransform({ offsetY: Number(e.target.value) })}
                  className="w-full accent-[var(--btn-primary)]"
                />
              </label>
            </div>

            {/* Print Cleanup Filter */}
            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">
                  {t('تصفية الخلفية للطباعة', 'Print Cleanup Filter')}
                </span>
                <button
                  type="button"
                  onClick={() => applyFilterBoth(activeTransform.filter)}
                  className="text-[11px] font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  {t('تطبيق على الوجهين', 'Apply to Both')}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {([
                  { id: 'original', label: t('أصلي', 'Original') },
                  { id: 'enhanced', label: t('تباين تلقائي', 'Auto Clean') },
                  { id: 'grayscale', label: t('رمادي', 'Grayscale') },
                  { id: 'bw-print', label: t('أبيض/أسود', 'Crisp B&W') },
                ] as const).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setActiveTransform({ filter: f.id as CardFilterMode })}
                    className={`rounded-lg border px-2 py-2 text-[11px] font-bold cursor-pointer ${
                      activeTransform.filter === f.id
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/70 text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {activeTransform.filter === 'bw-print' && (
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
                    <span>{t('حد السواد والبياض', 'B&W Threshold')}</span>
                    <span className="font-mono-tabular">{activeTransform.bwThreshold}</span>
                  </div>
                  <input
                    type="range"
                    min={90}
                    max={210}
                    step={2}
                    value={activeTransform.bwThreshold}
                    onChange={(e) => setActiveTransform({ bwThreshold: Number(e.target.value) })}
                    className="w-full accent-[var(--btn-primary)]"
                  />
                </label>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
                    <span>{t('السطوع', 'Brightness')}</span>
                    <span className="font-mono-tabular">{Math.round(activeTransform.brightness * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.7}
                    max={1.4}
                    step={0.05}
                    value={activeTransform.brightness}
                    onChange={(e) => setActiveTransform({ brightness: Number(e.target.value) })}
                    className="w-full accent-[var(--btn-primary)]"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
                    <span>{t('التباين', 'Contrast')}</span>
                    <span className="font-mono-tabular">{Math.round(activeTransform.contrast * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.7}
                    max={1.9}
                    step={0.05}
                    value={activeTransform.contrast}
                    onChange={(e) => setActiveTransform({ contrast: Number(e.target.value) })}
                    className="w-full accent-[var(--btn-primary)]"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* A4 Layout Settings */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <h3 className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <CreditCard className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{t('إعدادات ورقة A4 والتكرار', 'A4 Sheet Layout & Copies')}</span>
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[var(--text-secondary)]">{t('مقاس البطاقة', 'Card Size')}</span>
                <select
                  value={settings.sizePreset}
                  onChange={(e) => setSettings((p) => ({ ...p, sizePreset: e.target.value as CardSizePreset }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)]"
                >
                  {Object.entries(CARD_SIZE_PRESETS).map(([key, info]) => (
                    <option key={key} value={key}>
                      {isAr ? info.labelAr : info.labelEn} ({info.spec})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[var(--text-secondary)]">{t('اتجاه A4', 'Orientation')}</span>
                <select
                  value={settings.orientation}
                  onChange={(e) => setSettings((p) => ({ ...p, orientation: e.target.value as SheetOrientation }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)]"
                >
                  <option value="portrait">{t('طولي (Portrait)', 'Portrait')}</option>
                  <option value="landscape">{t('عرضي (Landscape)', 'Landscape')}</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">{t('ترتيب الوجه والظهر', 'Arrangement')}</span>
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
                  {([
                    { id: 'vertical', label: t('عمودي', 'Stacked') },
                    { id: 'horizontal', label: t('متجاور', 'Side-by-Side') },
                  ] as const).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setSettings((p) => ({ ...p, arrangement: a.id as PairArrangement }))}
                      className={`rounded-lg py-1.5 text-[11px] font-bold cursor-pointer ${
                        settings.arrangement === a.id ? 'bg-[var(--purple-panel)] text-[var(--accent-text)]' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                  {t('تكرار النسخة بالورقة', 'Copies per Sheet')}
                </span>
                <div className="grid grid-cols-4 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
                  {[1, 2, 3, 4].map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={n > maxCopies}
                      onClick={() => setSettings((p) => ({ ...p, copies: n }))}
                      className={`rounded-lg py-1.5 font-mono-tabular text-xs font-bold cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                        settings.copies === n ? 'brand-gradient text-white' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {n}×
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-xs font-semibold text-[var(--text-primary)]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.showCutGuides}
                  onChange={(e) => setSettings((p) => ({ ...p, showCutGuides: e.target.checked }))}
                  className="h-4 w-4 accent-[var(--btn-primary)]"
                />
                <span className="inline-flex items-center gap-1">
                  <Scissors className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  {t('خطوط القص', 'Cut Guides')}
                </span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.showLabels}
                  onChange={(e) => setSettings((p) => ({ ...p, showLabels: e.target.checked }))}
                  className="h-4 w-4 accent-[var(--btn-primary)]"
                />
                <span>{t('تسمية الوجه/الظهر', 'Labels')}</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.roundedCorners}
                  onChange={(e) => setSettings((p) => ({ ...p, roundedCorners: e.target.checked }))}
                  className="h-4 w-4 accent-[var(--btn-primary)]"
                />
                <span>{t('زوايا دائرية', 'Rounded Corners')}</span>
              </label>
            </div>
          </div>
        </div>

        {/* Live A4 Sheet Preview */}
        <div className="lg:col-span-7">
          <div className="flex flex-col items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6">
            <div className="mb-3 flex w-full items-center justify-between text-xs text-[var(--text-secondary)]">
              <span className="font-bold text-[var(--text-primary)]">
                {t('معاينة ورقة A4 الحقيقية قبل الطباعة', 'True-Scale A4 Print Sheet Preview')}
              </span>
              <span className="font-mono-tabular">
                {settings.orientation === 'portrait' ? '210 × 297 mm' : '297 × 210 mm'} · {settings.copies}×
              </span>
            </div>

            <div className="flex w-full items-center justify-center overflow-hidden rounded-xl bg-[var(--bg-page)] p-4 sm:p-6">
              <canvas
                ref={previewCanvasRef}
                className="max-h-[650px] w-auto max-w-full rounded-sm bg-white shadow-2xl ring-1 ring-black/10"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
