import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Download,
  Eye,
  EyeOff,
  Grid2x2,
  Link2,
  RotateCcw,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { useHistory } from '../../hooks/useHistory.ts';
import { formatBytes } from '../../lib/imageEngine.ts';
import { isRtlLanguage } from '../../i18n/languages.ts';
import { PASSPORT_REGIONAL_UI } from '../../i18n/targetSizeAndPassportStrings.ts';
import { PHASE3_STRINGS } from '../../i18n/phase3ViralAndSeoStrings.ts';
import {
  PRESET_ID_TO_COUNTRY_SLUG,
  buildPresetShareUrl,
  parsePassportRecipeFromUrl,
  setUrlQueryParams,
} from '../../lib/presetRecipes.ts';
import { HistoryControls } from './HistoryControls.tsx';
import { ZoomPanViewport } from './ZoomPanViewport.tsx';
import {
  PASSPORT_BG_SWATCHES,
  PASSPORT_PRESETS,
  PRINT_SHEET_PRESETS,
  computeBiometricGuides,
  computeFramingDrawRect,
  computePrintSheetLayout,
  mmToPx,
  renderPassportSheetToCanvas,
  replaceSolidBorderBackgroundRgba,
  type PassportPresetId,
  type PrintSheetId,
} from '../../lib/passportPhotoEngine.ts';

function buildSamplePortraitDataUrl(): string {
  const c = document.createElement('canvas');
  c.width = 600;
  c.height = 760;
  const ctx = c.getContext('2d');
  if (!ctx) return '';

  // Plain light-gray studio wall backdrop
  ctx.fillStyle = '#E6E9EE';
  ctx.fillRect(0, 0, 600, 760);

  // Shoulders / jacket
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.ellipse(300, 740, 240, 220, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Collar / shirt
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.moveTo(240, 520);
  ctx.lineTo(300, 635);
  ctx.lineTo(360, 520);
  ctx.closePath();
  ctx.fill();

  // Tie
  ctx.fillStyle = '#4C1D95';
  ctx.beginPath();
  ctx.moveTo(286, 540);
  ctx.lineTo(314, 540);
  ctx.lineTo(324, 650);
  ctx.lineTo(300, 680);
  ctx.lineTo(276, 650);
  ctx.closePath();
  ctx.fill();

  // Neck
  ctx.fillStyle = '#E0B490';
  ctx.fillRect(256, 445, 88, 95);

  // Head
  ctx.fillStyle = '#E9BE9B';
  ctx.beginPath();
  ctx.ellipse(300, 325, 118, 150, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ears
  ctx.beginPath();
  ctx.ellipse(182, 330, 20, 36, 0, 0, Math.PI * 2);
  ctx.ellipse(418, 330, 20, 36, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair
  ctx.fillStyle = '#261C18';
  ctx.beginPath();
  ctx.ellipse(300, 228, 124, 86, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(215, 250, 32, 72, -0.2, 0, Math.PI * 2);
  ctx.ellipse(385, 250, 32, 72, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Eyes & eyebrows
  ctx.fillStyle = '#1F2937';
  ctx.beginPath();
  ctx.ellipse(255, 320, 12, 8, 0, 0, Math.PI * 2);
  ctx.ellipse(345, 320, 12, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#261C18';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(234, 296);
  ctx.quadraticCurveTo(255, 286, 276, 296);
  ctx.moveTo(324, 296);
  ctx.quadraticCurveTo(345, 286, 366, 296);
  ctx.stroke();

  // Nose
  ctx.strokeStyle = '#C99672';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(300, 328);
  ctx.lineTo(294, 378);
  ctx.lineTo(310, 382);
  ctx.stroke();

  // Gentle neutral smile
  ctx.strokeStyle = '#B87464';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(268, 416);
  ctx.quadraticCurveTo(300, 428, 332, 416);
  ctx.stroke();

  return c.toDataURL('image/png');
}

export function PassportPhotoWorkbench() {
  const { lang } = useApp();
  const isRtl = isRtlLanguage(lang);
  const ui = PASSPORT_REGIONAL_UI[lang];
  const p3 = PHASE3_STRINGS[lang] ?? PHASE3_STRINGS.en;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const singleCanvasRef = useRef<HTMLCanvasElement>(null);
  const sheetCanvasRef = useRef<HTMLCanvasElement>(null);

  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [sourceName, setSourceName] = useState('passport-photo');
  const [copiedPresetLink, setCopiedPresetLink] = useState(false);
  const urlRecipe = useMemo(() => parsePassportRecipeFromUrl(), []);
  const initialPresetId: PassportPresetId = urlRecipe.presetId ?? 'egypt-4x6';
  const initialPresetObj = PASSPORT_PRESETS.find((p) => p.id === initialPresetId);
  const initialPassportState = {
    presetId: initialPresetId,
    sheetId: '4x6' as PrintSheetId,
    drawCutGuides: true,
    zoom: 1.0,
    offsetX: 0,
    offsetY: 0,
    replaceBg: urlRecipe.whiteBg,
    bgHex: urlRecipe.whiteBg ? '#FFFFFF' : (initialPresetObj?.recommendedBgHex ?? '#FFFFFF'),
    bgTolerance: 34,
    brightness: 0,
    contrast: 0,
    exportFormat: 'jpg' as 'jpg' | 'png',
  };
  const {
    state: pState,
    set: setPState,
    undo: undoP,
    redo: redoP,
    canUndo,
    canRedo,
    historyCount,
    futureCount,
  } = useHistory(initialPassportState, { maxSteps: 20, debounceMs: 220 });
  const { presetId, sheetId, drawCutGuides, zoom, offsetX, offsetY, replaceBg, bgHex, bgTolerance, brightness, contrast, exportFormat } = pState;

  const setPresetId = (v: PassportPresetId) => setPState((p) => ({ ...p, presetId: v }), { immediate: true });
  const setSheetId = (v: PrintSheetId) => setPState((p) => ({ ...p, sheetId: v }), { immediate: true });
  const setDrawCutGuides = (v: boolean) => setPState((p) => ({ ...p, drawCutGuides: v }), { immediate: true });
  const setZoom = (v: number) => setPState((p) => ({ ...p, zoom: v }));
  const setOffsetX = (v: number) => setPState((p) => ({ ...p, offsetX: v }));
  const setOffsetY = (v: number) => setPState((p) => ({ ...p, offsetY: v }));
  const setReplaceBg = (v: boolean) => setPState((p) => ({ ...p, replaceBg: v }), { immediate: true });
  const setBgHex = (v: string) => setPState((p) => ({ ...p, bgHex: v }), { immediate: true });
  const setBgTolerance = (v: number) => setPState((p) => ({ ...p, bgTolerance: v }));
  const setBrightness = (v: number) => setPState((p) => ({ ...p, brightness: v }));
  const setContrast = (v: number) => setPState((p) => ({ ...p, contrast: v }));
  const setExportFormat = (v: 'jpg' | 'png') => setPState((p) => ({ ...p, exportFormat: v }), { immediate: true });

  const [viewMode, setViewMode] = useState<'single' | 'sheet'>('single');
  const [showGuides, setShowGuides] = useState(true);
  const [estimatedBytes, setEstimatedBytes] = useState<number>(0);

  const preset = useMemo(
    () => PASSPORT_PRESETS.find((p) => p.id === presetId) ?? PASSPORT_PRESETS[0],
    [presetId]
  );
  const sheetPreset = useMemo(
    () => PRINT_SHEET_PRESETS.find((s) => s.id === sheetId) ?? PRINT_SHEET_PRESETS[0],
    [sheetId]
  );

  const singleW = useMemo(
    () => preset.exactWidthPx ?? mmToPx(preset.widthMm, 300),
    [preset.exactWidthPx, preset.widthMm]
  );
  const singleH = useMemo(
    () => preset.exactHeightPx ?? mmToPx(preset.heightMm, 300),
    [preset.exactHeightPx, preset.heightMm]
  );

  const sheetLayout = useMemo(
    () => computePrintSheetLayout(preset.widthMm, preset.heightMm, sheetPreset.widthMm, sheetPreset.heightMm, 300, 3, 4),
    [preset.widthMm, preset.heightMm, sheetPreset.widthMm, sheetPreset.heightMm]
  );

  const guides = useMemo(
    () => computeBiometricGuides(singleH, preset.eyeRatioFromTop),
    [singleH, preset.eyeRatioFromTop]
  );

  const loadImageUrl = (url: string, name: string) => {
    const img = new Image();
    img.onload = () => {
      setSourceImg(img);
      setSourceName(name.replace(/\.[^.]+$/, '') || 'passport-photo');
      setZoom(1.0);
      setOffsetX(0);
      setOffsetY(0);
    };
    img.src = url;
  };

  const handleFile = (file?: File | null) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        loadImageUrl(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const loadSample = () => {
    const dataUrl = buildSamplePortraitDataUrl();
    if (dataUrl) loadImageUrl(dataUrl, 'sample-portrait');
  };

  useEffect(() => {
    loadSample();
  }, []);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          handleFile(item.getAsFile());
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  useEffect(() => {
    if (!sourceImg || !singleCanvasRef.current) return;
    const single = singleCanvasRef.current;
    single.width = singleW;
    single.height = singleH;
    const ctx = single.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, singleW, singleH);

    const rect = computeFramingDrawRect(
      sourceImg.naturalWidth || sourceImg.width,
      sourceImg.naturalHeight || sourceImg.height,
      singleW,
      singleH,
      zoom,
      offsetX,
      offsetY
    );

    ctx.save();
    ctx.filter = `brightness(${100 + brightness}%) contrast(${100 + contrast}%)`;
    ctx.drawImage(sourceImg, rect.dx, rect.dy, rect.dw, rect.dh);
    ctx.restore();

    if (replaceBg) {
      const imgData = ctx.getImageData(0, 0, singleW, singleH);
      const replaced = replaceSolidBorderBackgroundRgba(imgData.data, singleW, singleH, bgHex, bgTolerance);
      ctx.putImageData(new ImageData(new Uint8ClampedArray(replaced), singleW, singleH), 0, 0);
    }

    if (sheetCanvasRef.current) {
      renderPassportSheetToCanvas(sheetCanvasRef.current, single, sheetLayout, drawCutGuides);
    }

    const activeCanvas = viewMode === 'sheet' ? sheetCanvasRef.current : single;
    if (activeCanvas) {
      const mime = exportFormat === 'jpg' ? 'image/jpeg' : 'image/png';
      activeCanvas.toBlob(
        (blob) => {
          if (blob) setEstimatedBytes(blob.size);
        },
        mime,
        exportFormat === 'jpg' ? 0.94 : undefined
      );
    }
  }, [
    sourceImg,
    singleW,
    singleH,
    zoom,
    offsetX,
    offsetY,
    replaceBg,
    bgHex,
    bgTolerance,
    brightness,
    contrast,
    drawCutGuides,
    sheetLayout,
    viewMode,
    exportFormat,
  ]);

  const handleDownload = (mode: 'single' | 'sheet') => {
    const canvas = mode === 'sheet' ? sheetCanvasRef.current : singleCanvasRef.current;
    if (!canvas) return;
    const mime = exportFormat === 'jpg' ? 'image/jpeg' : 'image/png';
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download =
          mode === 'sheet'
            ? `${sourceName}-${presetId}-sheet-${sheetId}-300dpi.${exportFormat}`
            : preset.exactWidthPx && preset.exactHeightPx
              ? `${sourceName}-${presetId}-${preset.exactWidthPx}x${preset.exactHeightPx}px.${exportFormat}`
              : `${sourceName}-${presetId}-300dpi.${exportFormat}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      mime,
      exportFormat === 'jpg' ? 0.95 : undefined
    );
  };

  const resetFraming = () => {
    setPState((p) => ({ ...p, zoom: 1, offsetX: 0, offsetY: 0, brightness: 0, contrast: 0 }), { immediate: true });
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
      {/* Top Upload & Preset Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg brand-gradient px-4 py-2 text-sm font-semibold text-white cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            <span>{ui.uploadBtn}</span>
          </button>
          <button
            type="button"
            onClick={loadSample}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
            <span>{ui.sampleBtn}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
          <button
            type="button"
            onClick={() => setViewMode('single')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              viewMode === 'single'
                ? 'bg-[var(--btn-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            <span>{ui.singleTab}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('sheet')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              viewMode === 'sheet'
                ? 'bg-[var(--btn-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Grid2x2 className="h-3.5 w-3.5" />
            <span>
              {ui.sheetTab} ({sheetLayout.totalCopies})
            </span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Live Canvas Preview */}
        <div className="flex flex-col items-center gap-4 lg:sticky lg:top-[72px] lg:col-span-7 lg:self-start">
          <ZoomPanViewport
            requireHandForSinglePointer={false}
            resetKey={`${viewMode}-${preset.id}-${singleW}x${singleH}`}
            viewportClassName="flex min-h-[340px] w-full items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]"
            contentClassName="flex items-center justify-center p-6"
          >
            {/* Single photo preview + biometric guide overlay */}
            <div className={`relative ${viewMode === 'single' ? 'block' : 'hidden'}`}>
              <canvas
                ref={singleCanvasRef}
                className="max-h-[420px] w-auto rounded-md border border-[var(--border-subtle)] shadow-sm"
                style={{ maxWidth: '100%' }}
              />
              {showGuides && (
                <svg
                  viewBox={`0 0 ${singleW} ${singleH}`}
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  aria-hidden="true"
                >
                  {/* Head oval */}
                  <ellipse
                    cx={singleW / 2}
                    cy={(guides.crownLineY + guides.chinLineY) / 2}
                    rx={singleW * 0.27}
                    ry={guides.headHeightPx * 0.46}
                    fill="none"
                    stroke="#7C3AED"
                    strokeWidth={Math.max(2, Math.round(singleW / 160))}
                    strokeDasharray="10 8"
                    opacity="0.85"
                  />
                  {/* Crown line */}
                  <line
                    x1="0"
                    y1={guides.crownLineY}
                    x2={singleW}
                    y2={guides.crownLineY}
                    stroke="#10B981"
                    strokeWidth={Math.max(2, Math.round(singleW / 200))}
                    strokeDasharray="8 6"
                  />
                  {/* Eye line */}
                  <line
                    x1="0"
                    y1={guides.eyeLineY}
                    x2={singleW}
                    y2={guides.eyeLineY}
                    stroke="#0EA5E9"
                    strokeWidth={Math.max(2, Math.round(singleW / 200))}
                    strokeDasharray="6 6"
                  />
                  {/* Chin line */}
                  <line
                    x1="0"
                    y1={guides.chinLineY}
                    x2={singleW}
                    y2={guides.chinLineY}
                    stroke="#F59E0B"
                    strokeWidth={Math.max(2, Math.round(singleW / 200))}
                    strokeDasharray="8 6"
                  />
                  {/* Center axis */}
                  <line
                    x1={singleW / 2}
                    y1="0"
                    x2={singleW / 2}
                    y2={singleH}
                    stroke="#7C3AED"
                    strokeWidth={Math.max(1, Math.round(singleW / 260))}
                    strokeDasharray="6 8"
                    opacity="0.6"
                  />
                </svg>
              )}
            </div>

            {/* Print sheet preview */}
            <canvas
              ref={sheetCanvasRef}
              className={`max-h-[420px] w-auto rounded-md border border-[var(--border-subtle)] bg-white shadow-sm ${
                viewMode === 'sheet' ? 'block' : 'hidden'
              }`}
              style={{ maxWidth: '100%' }}
            />
          </ZoomPanViewport>

          <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <span className="font-mono-tabular">
              {viewMode === 'single'
                ? preset.exactWidthPx && preset.exactHeightPx
                  ? `${singleW} × ${singleH} px (Digital · 1:1)`
                  : `${singleW} × ${singleH} px (300 DPI · ${preset.widthMm / 10}×${preset.heightMm / 10} cm)`
                : `${sheetLayout.sheetWidthPx} × ${sheetLayout.sheetHeightPx} px (${sheetLayout.cols}×${sheetLayout.rows} = ${sheetLayout.totalCopies} ${ui.copiesLabel})`}
            </span>
            <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
              {estimatedBytes > 0 ? formatBytes(estimatedBytes) : '—'}
            </span>
          </div>

          {viewMode === 'single' && (
            <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-emerald-500">● {ui.crownLabel}</span>
                <span className="text-sky-500">● {ui.eyesLabel}</span>
                <span className="text-amber-500">● {ui.chinLabel}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowGuides((v) => !v)}
                className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
              >
                {showGuides ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                <span>{showGuides ? ui.hideGuides : ui.showGuides}</span>
              </button>
            </div>
          )}

          {/* History Controls bar directly below preview */}
          <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
            <HistoryControls
              canUndo={canUndo}
              canRedo={canRedo}
              onUndo={undoP}
              onRedo={redoP}
              historyCount={historyCount}
              futureCount={futureCount}
              onReset={resetFraming}
              resetLabelAr={PASSPORT_REGIONAL_UI.ar.resetLabel}
              resetLabelEn={ui.resetLabel}
            />
          </div>

          {/* Export Buttons */}
          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => handleDownload('single')}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg brand-gradient px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{preset.isDigitalOnly ? ui.downloadSingleDigital : ui.downloadSingle}</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownload('sheet')}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--btn-primary)] bg-[var(--bg-page)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--bg-elevated)] cursor-pointer"
            >
              <Grid2x2 className="h-4 w-4" />
              <span>
                {ui.downloadSheet} ({sheetLayout.totalCopies})
              </span>
            </button>
          </div>
        </div>

        {/* Controls Panel */}
        <div className="space-y-4 lg:col-span-5">
          {/* Official Size Preset */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-[var(--text-primary)]">
                {ui.quickPresetsLabel}
              </label>
              <button
                type="button"
                onClick={async () => {
                  const slug = PRESET_ID_TO_COUNTRY_SLUG[presetId] ?? presetId;
                  const params: Record<string, string | null> = {
                    country: slug,
                    preset: null,
                    bg: replaceBg && bgHex.toUpperCase() === '#FFFFFF' ? 'white' : null,
                  };
                  setUrlQueryParams(params);
                  const url = buildPresetShareUrl(params);
                  if (!url) return;
                  try {
                    await navigator.clipboard?.writeText(url);
                    setCopiedPresetLink(true);
                    window.setTimeout(() => setCopiedPresetLink(false), 1800);
                  } catch {
                    // Ignore clipboard errors in restricted frames
                  }
                }}
                title={p3.recipe.copyLink}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[10px] font-bold text-[var(--text-secondary)] hover:border-[var(--btn-primary)] hover:text-[var(--accent-text)] cursor-pointer"
              >
                {copiedPresetLink ? <Check className="h-3 w-3 text-emerald-500" /> : <Link2 className="h-3 w-3" />}
                <span>{copiedPresetLink ? p3.recipe.linkCopied : p3.recipe.copyLink}</span>
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PASSPORT_PRESETS.filter((p) => p.isQuickPreset).map((p) => {
                const active = presetId === p.id;
                const qKey = p.id as keyof typeof ui.quickLabels;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPState(
                        (prev) => ({ ...prev, presetId: p.id, bgHex: p.recommendedBgHex }),
                        { immediate: true }
                      );
                      setUrlQueryParams({
                        country: PRESET_ID_TO_COUNTRY_SLUG[p.id] ?? p.id,
                        preset: null,
                      });
                    }}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? 'border-transparent brand-gradient text-white shadow-sm'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--btn-primary)]'
                    }`}
                  >
                    {ui.quickLabels[qKey]}
                  </button>
                );
              })}
            </div>

            <label className="mt-3 block text-xs font-bold text-[var(--text-primary)]">
              {ui.standardHeading}
            </label>
            <select
              value={presetId}
              onChange={(e) => {
                const next = e.target.value as PassportPresetId;
                const found = PASSPORT_PRESETS.find((p) => p.id === next);
                setPState((p) => ({ ...p, presetId: next, bgHex: found ? found.recommendedBgHex : p.bgHex }), { immediate: true });
                setUrlQueryParams({
                  country: PRESET_ID_TO_COUNTRY_SLUG[next] ?? next,
                  preset: null,
                });
              }}
              className="mt-2 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              {PASSPORT_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {ui.presetLabels[p.id]}
                </option>
              ))}
            </select>

            {preset.isDigitalOnly && (
              <p className="mt-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-[11px] text-sky-700 dark:text-sky-300">
                {ui.digitalNote}
              </p>
            )}

            <label className="mt-3 block text-xs font-bold text-[var(--text-primary)]">
              {ui.sheetSizeLabel}
            </label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {PRINT_SHEET_PRESETS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSheetId(s.id)}
                  className={`rounded-lg border px-2 py-2 text-xs font-semibold cursor-pointer ${
                    sheetId === s.id
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  {s.id.toUpperCase()}
                </button>
              ))}
            </div>
            <label className="mt-3 flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={drawCutGuides}
                onChange={(e) => setDrawCutGuides(e.target.checked)}
                className="accent-[var(--btn-primary)]"
              />
              <span>{ui.cutGuidesLabel}</span>
            </label>
          </div>

          {/* Framing Sliders */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                {ui.framingHeading}
              </span>
              <button
                type="button"
                onClick={resetFraming}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{ui.resetLabel}</span>
              </button>
            </div>

            <div>
              <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                <span>{ui.zoomLabel}</span>
                <span className="font-mono-tabular">{zoom.toFixed(2)}×</span>
              </div>
              <input type="range" min={0.7} max={2.4} step={0.02} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="mt-1 w-full accent-[var(--btn-primary)]" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                  <span>{ui.horizontalLabel}</span>
                  <span className="font-mono-tabular">{Math.round(offsetX * 100)}%</span>
                </div>
                <input type="range" min={-1} max={1} step={0.02} value={offsetX} onChange={(e) => setOffsetX(Number(e.target.value))} className="mt-1 w-full accent-[var(--btn-primary)]" />
              </div>
              <div>
                <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                  <span>{ui.verticalLabel}</span>
                  <span className="font-mono-tabular">{Math.round(offsetY * 100)}%</span>
                </div>
                <input type="range" min={-1} max={1} step={0.02} value={offsetY} onChange={(e) => setOffsetY(Number(e.target.value))} className="mt-1 w-full accent-[var(--btn-primary)]" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                  <span>{ui.brightnessLabel}</span>
                  <span className="font-mono-tabular">{brightness}%</span>
                </div>
                <input type="range" min={-30} max={35} step={1} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="mt-1 w-full accent-[var(--btn-primary)]" />
              </div>
              <div>
                <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                  <span>{ui.contrastLabel}</span>
                  <span className="font-mono-tabular">{contrast}%</span>
                </div>
                <input type="range" min={-25} max={40} step={1} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="mt-1 w-full accent-[var(--btn-primary)]" />
              </div>
            </div>
          </div>

          {/* Solid Background Replacement */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={replaceBg}
                  onChange={(e) => setReplaceBg(e.target.checked)}
                  className="accent-[var(--btn-primary)]"
                />
                <span>{ui.replaceBgLabel}</span>
              </label>
              <button
                type="button"
                onClick={() =>
                  setPState((prev) => ({ ...prev, replaceBg: true, bgHex: '#FFFFFF' }), { immediate: true })
                }
                className="inline-flex items-center gap-1 rounded-md border border-[var(--btn-primary)] bg-[var(--purple-panel)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent-text)] hover:opacity-90 cursor-pointer"
              >
                <Wand2 className="h-3 w-3" />
                <span>{ui.quickWhiteBgBtn}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {PASSPORT_BG_SWATCHES.map((sw) => (
                <button
                  key={sw.id}
                  type="button"
                  onClick={() =>
                    setPState((prev) => ({ ...prev, bgHex: sw.hex, replaceBg: true }), { immediate: true })
                  }
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold cursor-pointer ${
                    bgHex.toLowerCase() === sw.hex.toLowerCase()
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border border-slate-300"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <span className="truncate">{ui.bgLabels[sw.id as keyof typeof ui.bgLabels]}</span>
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
              <span className="font-semibold">{ui.customBgLabel}</span>
              <div className="flex items-center gap-2">
                <span className="font-mono-tabular uppercase">{bgHex}</span>
                <input
                  type="color"
                  value={bgHex}
                  onChange={(e) =>
                    setPState((prev) => ({ ...prev, bgHex: e.target.value, replaceBg: true }), { immediate: true })
                  }
                  className="h-7 w-9 cursor-pointer rounded border border-[var(--border-subtle)] bg-transparent p-0.5"
                />
              </div>
            </div>
            {replaceBg && (
              <div>
                <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                  <span>{ui.toleranceLabel}</span>
                  <span className="font-mono-tabular">{bgTolerance}</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={90}
                  step={1}
                  value={bgTolerance}
                  onChange={(e) => setBgTolerance(Number(e.target.value))}
                  className="mt-1 w-full accent-[var(--btn-primary)]"
                />
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
              <span className="text-xs font-bold text-[var(--text-primary)]">{ui.exportFormatLabel}</span>
              <div className="flex gap-2">
                {(['jpg', 'png'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setExportFormat(fmt)}
                    className={`rounded-md border px-3 py-1 text-xs font-bold uppercase cursor-pointer ${
                      exportFormat === fmt
                        ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)] text-white'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
