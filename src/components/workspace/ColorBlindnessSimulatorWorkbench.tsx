import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Columns2,
  Download,
  Eye,
  Grid2x2,
  MoveHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  createSampleUiAccessibilityCanvas,
  exportAll8GridReportPng,
  exportComparisonReportPng,
  simulateImageData,
  VISION_MODES,
  type VisionDeficiencyId,
} from '../../lib/colorBlindnessEngine.ts';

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

const MAX_SIM_DIM = 980;

export function ColorBlindnessSimulatorWorkbench() {
  const { lang, t } = useApp();
  const isAr = lang === 'ar';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const splitBoxRef = useRef<HTMLDivElement | null>(null);

  const [sourceImageData, setSourceImageData] = useState<ImageData | null>(null);
  const [sourceName, setSourceName] = useState<string>('ui-accessibility-sample.png');
  const [mode, setMode] = useState<VisionDeficiencyId>('deuteranopia');
  const [viewMode, setViewMode] = useState<'split' | 'side' | 'grid'>('split');
  const [splitPct, setSplitPct] = useState<number>(50);
  const [isDraggingSplit, setIsDraggingSplit] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);

  const [originalUrl, setOriginalUrl] = useState<string>('');
  const [simulatedUrl, setSimulatedUrl] = useState<string>('');
  const [gridUrls, setGridUrls] = useState<Record<string, { url: string; shift: number }>>({});

  // Load crisp built-in UI accessibility sample on mount
  useEffect(() => {
    const sample = createSampleUiAccessibilityCanvas();
    const ctx = sample.getContext('2d');
    if (ctx) {
      setSourceImageData(ctx.getImageData(0, 0, sample.width, sample.height));
    }
  }, []);

  // Build original preview URL once per uploaded image
  useEffect(() => {
    if (!sourceImageData) return;
    const c = document.createElement('canvas');
    c.width = sourceImageData.width;
    c.height = sourceImageData.height;
    c.getContext('2d')?.putImageData(sourceImageData, 0, 0);
    setOriginalUrl(c.toDataURL('image/png'));
  }, [sourceImageData]);

  // Simulate active mode
  const activeResult = useMemo(() => {
    if (!sourceImageData) return null;
    return simulateImageData(sourceImageData, mode);
  }, [sourceImageData, mode]);

  useEffect(() => {
    if (!activeResult) return;
    const c = document.createElement('canvas');
    c.width = activeResult.imageData.width;
    c.height = activeResult.imageData.height;
    c.getContext('2d')?.putImageData(activeResult.imageData, 0, 0);
    setSimulatedUrl(c.toDataURL('image/png'));
  }, [activeResult]);

  // Pre-render compact thumbnails when switching to All-8 Grid mode
  useEffect(() => {
    if (viewMode !== 'grid' || !sourceImageData) return;
    const thumbW = Math.min(360, sourceImageData.width);
    const thumbH = Math.round((thumbW / sourceImageData.width) * sourceImageData.height);

    const src = document.createElement('canvas');
    src.width = sourceImageData.width;
    src.height = sourceImageData.height;
    src.getContext('2d')?.putImageData(sourceImageData, 0, 0);

    const small = document.createElement('canvas');
    small.width = thumbW;
    small.height = thumbH;
    const sctx = small.getContext('2d')!;
    sctx.drawImage(src, 0, 0, thumbW, thumbH);
    const smallData = sctx.getImageData(0, 0, thumbW, thumbH);

    const out: Record<string, { url: string; shift: number }> = {};
    const tmp = document.createElement('canvas');
    tmp.width = thumbW;
    tmp.height = thumbH;
    const tctx = tmp.getContext('2d')!;

    for (const vm of VISION_MODES) {
      if (vm.id === 'normal') continue;
      const res = simulateImageData(smallData, vm.id);
      tctx.putImageData(res.imageData, 0, 0);
      out[vm.id] = { url: tmp.toDataURL('image/png'), shift: res.stats.avgShiftPct };
    }
    setGridUrls(out);
  }, [viewMode, sourceImageData]);

  // Support Ctrl+V image paste
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) loadImageFile(file);
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const loadImageFile = (file?: File) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, MAX_SIM_DIM / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      setSourceImageData(ctx.getImageData(0, 0, w, h));
      setSourceName(file.name);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  const updateSplitFromClientX = (clientX: number) => {
    if (!splitBoxRef.current) return;
    const rect = splitBoxRef.current.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPct(Math.max(4, Math.min(96, pct)));
  };

  const activeMeta = VISION_MODES.find((m) => m.id === mode) ?? VISION_MODES[0];

  const handleExportComparison = async () => {
    if (!sourceImageData || !activeResult) return;
    setExporting(true);
    try {
      const blob = await exportComparisonReportPng(
        sourceImageData,
        activeResult.imageData,
        'Original (Normal Vision)',
        `${activeMeta.nameEn}`,
        activeResult.stats
      );
      downloadBlob(blob, `color-blindness-${mode}-comparison.png`);
    } finally {
      setExporting(false);
    }
  };

  const handleExportGrid = async () => {
    if (!sourceImageData) return;
    setExporting(true);
    try {
      const blob = await exportAll8GridReportPng(sourceImageData, isAr);
      downloadBlob(blob, 'color-blindness-all-8-report.png');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => loadImageFile(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="brand-gradient inline-flex min-h-[38px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            <span>{t('رفع صورة أو تصميم واجهة', 'Upload Design / Image')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const sample = createSampleUiAccessibilityCanvas();
              const ctx = sample.getContext('2d');
              if (ctx) {
                setSourceImageData(ctx.getImageData(0, 0, sample.width, sample.height));
                setSourceName('ui-accessibility-sample.png');
              }
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{t('نموذج واجهة تجريبي', 'Sample UI')}</span>
          </button>
          <span className="max-w-[180px] truncate text-[11px] text-[var(--text-secondary)]">
            {sourceName}
          </span>
        </div>

        {/* View Mode Switcher */}
        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
          {(
            [
              ['split', MoveHorizontal, t('قبل / بعد', 'Split')],
              ['side', Columns2, t('متجاور', 'Side-by-Side')],
              ['grid', Grid2x2, t('الكل (8)', 'All 8')],
            ] as const
          ).map(([vm, Icon, label]) => (
            <button
              key={vm}
              type="button"
              onClick={() => setViewMode(vm)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                viewMode === vm
                  ? 'brand-gradient text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Vision Mode Selector Strip */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        {VISION_MODES.map((vm) => (
          <button
            key={vm.id}
            type="button"
            onClick={() => {
              setMode(vm.id);
              if (viewMode === 'grid') setViewMode('split');
            }}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
              mode === vm.id && viewMode !== 'grid'
                ? 'border-[var(--accent-text)] bg-[var(--accent-text)]/15 text-[var(--accent-text)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>{isAr ? vm.shortAr : vm.shortEn}</span>
            <span className="ms-1.5 text-[10px] opacity-70">{isAr ? vm.prevalenceAr : vm.prevalenceEn}</span>
          </button>
        ))}
      </div>

      {/* Active Mode Info & Exports */}
      {viewMode !== 'grid' && activeResult && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs">
          <div className="flex items-start gap-2.5">
            <Eye className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-text)]" />
            <div>
              <p className="font-bold text-[var(--text-primary)]">
                {isAr ? activeMeta.nameAr : activeMeta.nameEn}{' '}
                <span className="font-mono-tabular font-normal text-[var(--text-secondary)]">
                  • {t('متوسط تغيّر اللون:', 'Avg Shift:')} {activeResult.stats.avgShiftPct}% •{' '}
                  {t('بكسلات متأثرة:', 'Affected:')} {activeResult.stats.affectedPixelsPct}%
                </span>
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                {isAr ? activeMeta.descAr : activeMeta.descEn}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportComparison}
              className="brand-gradient inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t('تصدير مقارنة قبل/بعد (PNG)', 'Export Comparison PNG')}</span>
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportGrid}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)] disabled:opacity-50"
            >
              <Grid2x2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>{t('تقرير الـ 8 أنواع (PNG)', 'All-8 Report PNG')}</span>
            </button>
          </div>
        </div>
      )}

      {/* VIEW 1: Interactive Split Slider */}
      {viewMode === 'split' && originalUrl && simulatedUrl && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-4">
          <div
            ref={splitBoxRef}
            onPointerDown={(e) => {
              setIsDraggingSplit(true);
              (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
              updateSplitFromClientX(e.clientX);
            }}
            onPointerMove={(e) => {
              if (!isDraggingSplit) return;
              updateSplitFromClientX(e.clientX);
            }}
            onPointerUp={() => setIsDraggingSplit(false)}
            className="relative mx-auto max-w-4xl select-none overflow-hidden rounded-xl border border-[var(--border-subtle)] cursor-ew-resize touch-none"
            dir="ltr"
          >
            {/* Base: Simulated */}
            <img src={simulatedUrl} alt="Simulated vision" className="block w-full h-auto pointer-events-none" />
            {/* Overlay: Original clipped */}
            <div
              className="absolute inset-0 overflow-hidden pointer-events-none"
              style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
            >
              <img src={originalUrl} alt="Original vision" className="block w-full h-auto" />
            </div>
            {/* Handle Line */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.65)] pointer-events-none"
              style={{ left: `${splitPct}%` }}
            >
              <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-indigo-600 text-white shadow-lg">
                <MoveHorizontal className="h-4 w-4" />
              </div>
            </div>
            <span className="absolute top-3 left-3 rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white pointer-events-none">
              {t('الأصل (طبيعي)', 'Original')}
            </span>
            <span className="absolute top-3 right-3 rounded-md bg-indigo-600/90 px-2 py-0.5 text-[10px] font-bold text-white pointer-events-none">
              {isAr ? activeMeta.shortAr : activeMeta.shortEn}
            </span>
          </div>
        </div>
      )}

      {/* VIEW 2: Side-by-Side */}
      {viewMode === 'side' && originalUrl && simulatedUrl && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
            <p className="mb-2 text-xs font-bold text-[var(--text-primary)]">{t('الرؤية الأصلية (طبيعية)', 'Original (Normal Vision)')}</p>
            <img src={originalUrl} alt="Original" className="w-full h-auto rounded-lg border border-[var(--border-subtle)]" />
          </div>
          <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
            <p className="mb-2 text-xs font-bold text-[var(--accent-text)]">
              {isAr ? activeMeta.nameAr : activeMeta.nameEn}
            </p>
            <img src={simulatedUrl} alt="Simulated" className="w-full h-auto rounded-lg border border-[var(--border-subtle)]" />
          </div>
        </div>
      )}

      {/* VIEW 3: All 8 Deficiency Grid */}
      {viewMode === 'grid' && (
        <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-[var(--text-primary)]">
              {t('مقارنة شاملة عبر جميع أنواع عمى الألوان الـ 8', 'Full Matrix Across All 8 Color Vision Deficiencies')}
            </h3>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportGrid}
              className="brand-gradient inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t('تصدير الشبكة كاملة (PNG)', 'Download All-8 PNG Report')}</span>
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {VISION_MODES.filter((vm) => vm.id !== 'normal').map((vm) => {
              const entry = gridUrls[vm.id];
              return (
                <button
                  key={vm.id}
                  type="button"
                  onClick={() => {
                    setMode(vm.id);
                    setViewMode('split');
                  }}
                  className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-start transition-colors hover:border-[var(--accent-text)] cursor-pointer"
                >
                  {entry && <img src={entry.url} alt={vm.nameEn} className="block w-full h-auto" />}
                  <div className="flex items-center justify-between gap-2 p-2.5">
                    <span className="truncate text-[11px] font-bold text-[var(--text-primary)]">
                      {isAr ? vm.shortAr : vm.shortEn}
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[var(--accent-text)]">
                      Δ {entry?.shift ?? 0}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
