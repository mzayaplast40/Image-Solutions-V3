import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  FolderArchive,
  ImagePlus,
  Layers,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
  ZoomIn,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { LONG_SCREENSHOT_STITCHER_STRINGS } from '../../i18n/longScreenshotStitcherStrings.ts';
import {
  buildStitchLayoutPlan,
  computeOutputParts,
} from '../../lib/longScreenshotStitcher/stitchMath.ts';
import {
  DEFAULT_STITCH_SETTINGS,
  type LoadedFrameItem,
  canvasToStitchBlob,
  exportPartsToPdf,
  exportPartsToZip,
  generateSyntheticScrollSampleFrames,
  renderSeamPreviewCanvas,
  renderStitchPartCanvas,
  runStitchAnalysisWorker,
  scrubStitchExifBlob,
} from '../../lib/longScreenshotStitcher/stitchRenderer.ts';
import type {
  DeviceFrameStyle,
  FixedBandDetection,
  MaxWidthPreset,
  PageSplitPreset,
  PrivacyBlurBox,
  SeamMatchResult,
  StitchExportFormat,
  StitchOrientation,
  StitchSettings,
} from '../../lib/longScreenshotStitcher/stitchTypes.ts';

type SideTab = 'stitch' | 'style' | 'privacy' | 'export';

const MAX_FRAMES = 50;

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function decodeImageFileToFrame(file: Blob, name: string, index: number): Promise<LoadedFrameItem> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxEdge = 2600;
      const longest = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
      const scale = longest > maxEdge ? maxEdge / longest : 1;
      const w = Math.max(16, Math.round((img.naturalWidth || img.width) * scale));
      const h = Math.max(16, Math.round((img.naturalHeight || img.height) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.drawImage(img, 0, 0, w, h);

      const thumbCanvas = document.createElement('canvas');
      const tw = 120;
      const th = Math.max(40, Math.round((h / w) * tw));
      thumbCanvas.width = tw;
      thumbCanvas.height = th;
      const tCtx = thumbCanvas.getContext('2d');
      if (tCtx) tCtx.drawImage(canvas, 0, 0, tw, th);

      resolve({
        id: `frame-${Date.now().toString(36)}-${index}-${Math.random().toString(36).slice(2, 6)}`,
        name: name || `screenshot-${index + 1}.png`,
        canvas,
        width: w,
        height: h,
        thumbUrl: thumbCanvas.toDataURL('image/jpeg', 0.72),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode screenshot'));
    };
    img.src = url;
  });
}

export const LongScreenshotStitcherWorkbench: React.FC = () => {
  const { lang } = useApp();
  const isRTL = lang === 'ar' || lang === 'ur';
  const t = LONG_SCREENSHOT_STITCHER_STRINGS[lang] ?? LONG_SCREENSHOT_STITCHER_STRINGS.en;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewWrapRef = useRef<HTMLDivElement | null>(null);
  const seamCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const seamDragRef = useRef<{ startCoord: number; startOverlap: number } | null>(null);
  const blurDragRef = useRef<{ startX: number; startY: number } | null>(null);

  const [frames, setFrames] = useState<LoadedFrameItem[]>([]);
  const [settings, setSettings] = useState<StitchSettings>(DEFAULT_STITCH_SETTINGS);
  const [fixedBands, setFixedBands] = useState<FixedBandDetection>({
    topRatio: 0,
    bottomRatio: 0,
    topConfidence: 0,
    bottomConfidence: 0,
  });
  const [seams, setSeams] = useState<SeamMatchResult[]>([]);
  const [selectedSeamIdx, setSelectedSeamIdx] = useState(0);
  const [activeTab, setActiveTab] = useState<SideTab>('stitch');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [zoomPercent, setZoomPercent] = useState(65);
  const [activePartIdx, setActivePartIdx] = useState(0);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [drawPrivacyMode, setDrawPrivacyMode] = useState(false);
  const [privacyBoxes, setPrivacyBoxes] = useState<PrivacyBlurBox[]>([]);
  const [draftBlurRect, setDraftBlurRect] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  const runAnalysis = useCallback(
    async (
      targetFrames: readonly LoadedFrameItem[],
      orientation: StitchOrientation,
      chatReceiptMode: boolean
    ) => {
      if (targetFrames.length < 2) {
        setSeams([]);
        setFixedBands({ topRatio: 0, bottomRatio: 0, topConfidence: 0, bottomConfidence: 0 });
        return;
      }
      setIsAnalyzing(true);
      try {
        const res = await runStitchAnalysisWorker(targetFrames, orientation, chatReceiptMode);
        setFixedBands(res.fixedBands);
        setSeams(res.seams);
        setSelectedSeamIdx(0);
      } finally {
        setIsAnalyzing(false);
      }
    },
    []
  );

  // Load 3 synthetic scrolling chat/receipt frames and auto-stitch on first mount
  useEffect(() => {
    const sample = generateSyntheticScrollSampleFrames();
    setFrames(sample);
    void runAnalysis(sample, DEFAULT_STITCH_SETTINGS.orientation, DEFAULT_STITCH_SETTINGS.chatReceiptMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const layout = useMemo(
    () =>
      buildStitchLayoutPlan(
        frames.map((f) => ({ id: f.id, width: f.width, height: f.height, name: f.name })),
        seams,
        fixedBands,
        {
          orientation: settings.orientation,
          trimHeaders: settings.trimHeaders,
          trimFooters: settings.trimFooters,
        }
      ),
    [fixedBands, frames, seams, settings.orientation, settings.trimFooters, settings.trimHeaders]
  );

  const outputParts = useMemo(() => {
    if (layout.totalWidth <= 0 || layout.totalHeight <= 0) return [];
    return computeOutputParts(
      layout.totalWidth,
      layout.totalHeight,
      settings.orientation,
      settings.pageSplit,
      settings.maxCanvasEdge
    );
  }, [layout.totalHeight, layout.totalWidth, settings.maxCanvasEdge, settings.orientation, settings.pageSplit]);

  const activePart = outputParts[Math.min(activePartIdx, Math.max(0, outputParts.length - 1))];
  const lowConfidenceCount = useMemo(() => seams.filter((s) => s.lowConfidence).length, [seams]);

  // Keep preview canvas synced with active part, privacy boxes & frame styling
  useEffect(() => {
    const dst = previewCanvasRef.current;
    if (!dst || !activePart || frames.length === 0) return;
    const rendered = renderStitchPartCanvas(
      frames,
      layout,
      activePart,
      privacyBoxes,
      settings,
      1100
    );
    dst.width = rendered.width;
    dst.height = rendered.height;
    const ctx = dst.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, dst.width, dst.height);
      ctx.drawImage(rendered, 0, 0);
    }
  }, [activePart, frames, layout, privacyBoxes, settings]);

  // Keep zoomed seam preview canvas updated
  useEffect(() => {
    const sc = seamCanvasRef.current;
    const seam = seams[selectedSeamIdx];
    const prev = frames[selectedSeamIdx];
    const next = frames[selectedSeamIdx + 1];
    if (!sc || !seam || !prev || !next) return;
    const rendered = renderSeamPreviewCanvas(prev, next, seam, fixedBands, settings);
    sc.width = rendered.width;
    sc.height = rendered.height;
    const ctx = sc.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, sc.width, sc.height);
      ctx.drawImage(rendered, 0, 0);
    }
  }, [fixedBands, frames, seams, selectedSeamIdx, settings]);

  const appendImageFiles = useCallback(
    async (fileList: readonly File[]) => {
      const valid = fileList.filter((f) => f.type.startsWith('image/'));
      if (valid.length === 0) return;
      const room = Math.max(0, MAX_FRAMES - frames.length);
      if (room === 0) return;
      const decoded = await Promise.all(
        valid.slice(0, room).map((f, i) => decodeImageFileToFrame(f, f.name, frames.length + i))
      );
      const nextFrames = [...frames, ...decoded].slice(0, MAX_FRAMES);
      setFrames(nextFrames);
      setActivePartIdx(0);
      await runAnalysis(nextFrames, settings.orientation, settings.chatReceiptMode);
    },
    [frames, runAnalysis, settings.chatReceiptMode, settings.orientation]
  );

  // Clipboard paste support
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        void appendImageFiles(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [appendImageFiles]);

  const handleLoadSample = () => {
    const sample = generateSyntheticScrollSampleFrames();
    setFrames(sample);
    setPrivacyBoxes([]);
    setActivePartIdx(0);
    void runAnalysis(sample, settings.orientation, settings.chatReceiptMode);
  };

  const handleMoveFrame = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= frames.length) return;
    const copy = [...frames];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    setFrames(copy);
    void runAnalysis(copy, settings.orientation, settings.chatReceiptMode);
  };

  const handleRemoveFrame = (idx: number) => {
    const next = frames.filter((_, i) => i !== idx);
    setFrames(next);
    setActivePartIdx(0);
    void runAnalysis(next, settings.orientation, settings.chatReceiptMode);
  };

  const updateSeamOverlap = (idx: number, nextOverlap: number) => {
    setSeams((prev) =>
      prev.map((s, i) => {
        if (i !== idx) return s;
        const clamped = Math.max(0, Math.round(nextOverlap));
        return {
          ...s,
          overlapPx: clamped,
          manualOverride: true,
        };
      })
    );
  };

  const handleSeamPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const seam = seams[selectedSeamIdx];
    if (!seam) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    seamDragRef.current = {
      startCoord: settings.orientation === 'vertical' ? e.clientY : e.clientX,
      startOverlap: seam.overlapPx,
    };
  };

  const handleSeamPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = seamDragRef.current;
    if (!drag) return;
    const cur = settings.orientation === 'vertical' ? e.clientY : e.clientX;
    const delta = (drag.startCoord - cur) * 2.2;
    const maxAllowed = Math.max(
      120,
      Math.round(
        (settings.orientation === 'vertical'
          ? frames[selectedSeamIdx + 1]?.height ?? 800
          : frames[selectedSeamIdx + 1]?.width ?? 800) * 0.8
      )
    );
    updateSeamOverlap(selectedSeamIdx, clamp(drag.startOverlap + delta, 0, maxAllowed));
  };

  const handleSeamPointerUp = () => {
    seamDragRef.current = null;
  };

  const getPreviewLayoutPoint = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = previewWrapRef.current;
    if (!el || !activePart) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const rx = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const ry = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    return {
      x: activePart.startX + rx * activePart.width,
      y: activePart.startY + ry * activePart.height,
      rx,
      ry,
    };
  };

  const handlePreviewPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawPrivacyMode || !activePart) return;
    const pt = getPreviewLayoutPoint(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    blurDragRef.current = { startX: pt.x, startY: pt.y };
    setDraftBlurRect({ x: pt.rx * 100, y: pt.ry * 100, w: 0, h: 0 });
  };

  const handlePreviewPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!blurDragRef.current || !activePart) return;
    const pt = getPreviewLayoutPoint(e);
    if (!pt) return;
    const minX = Math.min(blurDragRef.current.startX, pt.x);
    const minY = Math.min(blurDragRef.current.startY, pt.y);
    const w = Math.abs(pt.x - blurDragRef.current.startX);
    const h = Math.abs(pt.y - blurDragRef.current.startY);
    setDraftBlurRect({
      x: ((minX - activePart.startX) / activePart.width) * 100,
      y: ((minY - activePart.startY) / activePart.height) * 100,
      w: (w / activePart.width) * 100,
      h: (h / activePart.height) * 100,
    });
  };

  const handlePreviewPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!blurDragRef.current || !activePart) return;
    const pt = getPreviewLayoutPoint(e);
    const start = blurDragRef.current;
    blurDragRef.current = null;
    setDraftBlurRect(null);
    if (!pt) return;

    const x = Math.min(start.startX, pt.x);
    const y = Math.min(start.startY, pt.y);
    const w = Math.abs(pt.x - start.startX);
    const h = Math.abs(pt.y - start.startY);
    if (w < 12 || h < 12) return;

    setPrivacyBoxes((prev) => [
      ...prev,
      {
        id: `blur-${Date.now().toString(36)}-${prev.length}`,
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(w),
        height: Math.round(h),
        strength: 18,
      },
    ]);
  };

  const renderAllFullParts = () =>
    outputParts.map((part) => renderStitchPartCanvas(frames, layout, part, privacyBoxes, settings));

  const handleExportImages = async () => {
    if (frames.length === 0 || outputParts.length === 0 || isExporting) return;
    setIsExporting(true);
    try {
      const canvases = renderAllFullParts();
      const ext = settings.exportFormat === 'jpeg' ? 'jpg' : settings.exportFormat;
      if (canvases.length === 1) {
        let blob = await canvasToStitchBlob(canvases[0], settings.exportFormat, settings.exportQuality);
        if (settings.stripExif) blob = await scrubStitchExifBlob(blob);
        downloadBlob(blob, `long-screenshot.${ext}`);
      } else {
        const files: Array<{ name: string; blob: Blob }> = [];
        for (let i = 0; i < canvases.length; i++) {
          let blob = await canvasToStitchBlob(
            canvases[i],
            settings.exportFormat,
            settings.exportQuality
          );
          if (settings.stripExif) blob = await scrubStitchExifBlob(blob);
          files.push({
            name: `${String(i + 1).padStart(2, '0')}-${outputParts[i].label}.${ext}`,
            blob,
          });
        }
        const zip = await exportPartsToZip(files);
        downloadBlob(zip, `long-screenshot-${files.length}-parts.zip`);
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPdf = async () => {
    if (frames.length === 0 || outputParts.length === 0 || isExporting) return;
    setIsExporting(true);
    try {
      const canvases = renderAllFullParts();
      const pdfBlob = await exportPartsToPdf(canvases, settings.stripExif);
      downloadBlob(pdfBlob, 'long-screenshot.pdf');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportZip = async () => {
    if (frames.length === 0 || outputParts.length === 0 || isExporting) return;
    setIsExporting(true);
    try {
      const canvases = renderAllFullParts();
      const ext = settings.exportFormat === 'jpeg' ? 'jpg' : settings.exportFormat;
      const files: Array<{ name: string; blob: Blob }> = [];
      for (let i = 0; i < canvases.length; i++) {
        let blob = await canvasToStitchBlob(
          canvases[i],
          settings.exportFormat,
          settings.exportQuality
        );
        if (settings.stripExif) blob = await scrubStitchExifBlob(blob);
        files.push({
          name: `${String(i + 1).padStart(2, '0')}-${outputParts[i].label}.${ext}`,
          blob,
        });
      }
      const zip = await exportPartsToZip(files);
      downloadBlob(zip, `long-screenshot-parts.zip`);
    } finally {
      setIsExporting(false);
    }
  };

  const activeSeam = seams[selectedSeamIdx];
  const maxSliderOverlap = activeSeam
    ? Math.max(
        180,
        Math.round(
          (settings.orientation === 'vertical'
            ? frames[selectedSeamIdx + 1]?.height ?? 900
            : frames[selectedSeamIdx + 1]?.width ?? 900) * 0.8
        )
      )
    : 200;

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="w-full space-y-5 text-slate-900 dark:text-slate-100">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/85 px-5 py-4 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/75">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2.5">
            <Layers className="h-5 w-5 shrink-0 text-teal-600 dark:text-teal-400" />
            <h2 className="truncate text-lg font-semibold tracking-tight">{t.title}</h2>
          </div>
          <p className="text-xs text-slate-600 tabular-nums dark:text-slate-400">
            {t.privacyLine} · {layout.totalWidth} × {layout.totalHeight} px ·{' '}
            {t.partsSummary(outputParts.length)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={frames.length >= MAX_FRAMES}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <ImagePlus className="h-4 w-4 shrink-0" />
            <span>{t.addScreenshots}</span>
          </button>
          <button
            type="button"
            onClick={handleLoadSample}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>{t.loadSample}</span>
          </button>
          <button
            type="button"
            onClick={() => void runAnalysis(frames, settings.orientation, settings.chatReceiptMode)}
            disabled={isAnalyzing || frames.length < 2}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-55 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
          >
            <Wand2 className="h-4 w-4 shrink-0" />
            <span>{isAnalyzing ? t.stitching : t.autoStitchBtn}</span>
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => {
            const list = Array.from(e.target.files ?? []);
            if (list.length > 0) void appendImageFiles(list);
            e.target.value = '';
          }}
          className="hidden"
        />
      </div>

      {/* Low-Confidence Warning Banner */}
      {lowConfidenceCount > 0 && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-400/70 bg-amber-50 px-4 py-3 text-xs text-amber-950 dark:border-amber-500/50 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>{t.lowConfidenceAlert(lowConfidenceCount)}</span>
        </div>
      )}

      {/* RTL-Aware Ordered Thumbnail Strip */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingFiles(true);
        }}
        onDragLeave={() => setIsDraggingFiles(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingFiles(false);
          const list = Array.from(e.dataTransfer.files ?? []);
          if (list.length > 0) void appendImageFiles(list);
        }}
        className={`rounded-2xl border bg-white/85 p-3.5 transition dark:bg-slate-900/75 ${
          isDraggingFiles
            ? 'border-teal-500 ring-2 ring-teal-500/30'
            : 'border-slate-200/80 dark:border-slate-800'
        }`}
      >
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold tabular-nums">{t.framesHeading(frames.length)}</span>
          <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            <span>{t.dropHint}</span>
            {frames.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setFrames([]);
                  setSeams([]);
                  setPrivacyBoxes([]);
                }}
                className="cursor-pointer font-medium text-rose-600 hover:underline dark:text-rose-400"
              >
                {t.clearAll}
              </button>
            )}
          </div>
        </div>

        {frames.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {t.emptyState}
          </p>
        ) : (
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {frames.map((frame, idx) => (
              <div
                key={frame.id}
                className="flex w-28 shrink-0 flex-col gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1.5 dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div className="relative h-20 w-full overflow-hidden rounded-lg bg-slate-200 dark:bg-slate-800">
                  <img
                    src={frame.thumbUrl}
                    alt={frame.name}
                    className="h-full w-full object-cover object-top"
                  />
                  <span className="absolute start-1 top-1 rounded bg-slate-900/85 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                    {idx + 1}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    aria-label={t.movePrev}
                    disabled={idx === 0}
                    onClick={() => handleMoveFrame(idx, -1)}
                    className="cursor-pointer rounded p-1 text-slate-600 hover:bg-slate-200 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {isRTL ? (
                      <ChevronRight className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronLeft className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={t.removeFrame}
                    onClick={() => handleRemoveFrame(idx)}
                    className="cursor-pointer rounded p-1 text-rose-600 hover:bg-rose-100 dark:text-rose-400 dark:hover:bg-rose-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={t.moveNext}
                    disabled={idx === frames.length - 1}
                    onClick={() => handleMoveFrame(idx, 1)}
                    className="cursor-pointer rounded p-1 text-slate-600 hover:bg-slate-200 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {isRTL ? (
                      <ChevronLeft className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Main Split Workspace */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_370px]">
        {/* Scrollable Zoom Live Preview */}
        <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white/85 p-4 dark:border-slate-800 dark:bg-slate-900/75">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs">
              <ZoomIn className="h-4 w-4 text-slate-500" />
              <span>{t.zoomLabel}</span>
              <input
                type="range"
                min={25}
                max={140}
                value={zoomPercent}
                onChange={(e) => setZoomPercent(Number(e.target.value))}
                className="w-28 accent-slate-900 dark:accent-teal-400"
              />
              <span className="w-9 text-[11px] tabular-nums">{zoomPercent}%</span>
            </div>

            {outputParts.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {outputParts.map((part, idx) => (
                  <button
                    key={part.label}
                    type="button"
                    onClick={() => setActivePartIdx(idx)}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium tabular-nums transition ${
                      idx === activePartIdx
                        ? 'bg-slate-900 text-white dark:bg-teal-500 dark:text-slate-950'
                        : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-400'
                    }`}
                  >
                    #{idx + 1}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="max-h-[68vh] overflow-auto rounded-xl border border-slate-200 bg-slate-100/90 p-4 dark:border-slate-800 dark:bg-slate-950/70">
            {frames.length === 0 ? (
              <div className="flex h-64 items-center justify-center text-xs text-slate-500">
                {t.emptyState}
              </div>
            ) : (
              <div className="flex justify-center">
                <div
                  ref={previewWrapRef}
                  onPointerDown={handlePreviewPointerDown}
                  onPointerMove={handlePreviewPointerMove}
                  onPointerUp={handlePreviewPointerUp}
                  onPointerCancel={handlePreviewPointerUp}
                  style={{ width: `${zoomPercent}%`, minWidth: '220px' }}
                  className={`relative select-none touch-none ${
                    drawPrivacyMode ? 'cursor-crosshair' : ''
                  }`}
                >
                  <canvas
                    ref={previewCanvasRef}
                    className="block h-auto w-full rounded-lg border border-slate-300/70 bg-white dark:border-slate-700"
                  />
                  {draftBlurRect && draftBlurRect.w > 0.5 && draftBlurRect.h > 0.5 && (
                    <div
                      style={{
                        left: `${draftBlurRect.x}%`,
                        top: `${draftBlurRect.y}%`,
                        width: `${draftBlurRect.w}%`,
                        height: `${draftBlurRect.h}%`,
                      }}
                      className="pointer-events-none absolute border-2 border-dashed border-rose-500 bg-rose-500/20"
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Side Control Panel */}
        <aside className="flex flex-col rounded-2xl border border-slate-200/80 bg-white/85 dark:border-slate-800 dark:bg-slate-900/75">
          <div className="grid grid-cols-4 border-b border-slate-200 dark:border-slate-800">
            {(['stitch', 'style', 'privacy', 'export'] as SideTab[]).map((tabKey) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => {
                  setActiveTab(tabKey);
                  if (tabKey !== 'privacy') setDrawPrivacyMode(false);
                }}
                className={`cursor-pointer border-b-2 px-1 py-3 text-[11px] font-semibold whitespace-nowrap transition ${
                  activeTab === tabKey
                    ? 'border-slate-900 text-slate-900 dark:border-teal-400 dark:text-teal-300'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {t.tabs[tabKey]}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-4 p-4">
            {activeTab === 'stitch' && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-1.5">
                  {(['vertical', 'horizontal', 'panorama'] as StitchOrientation[]).map((ori) => (
                    <button
                      key={ori}
                      type="button"
                      onClick={() => {
                        setSettings((s) => ({ ...s, orientation: ori }));
                        setActivePartIdx(0);
                        void runAnalysis(frames, ori, settings.chatReceiptMode);
                      }}
                      className={`cursor-pointer rounded-lg border px-2 py-2 text-[11px] font-medium transition ${
                        settings.orientation === ori
                          ? 'border-slate-900 bg-slate-900 text-white dark:border-teal-400 dark:bg-teal-500/20 dark:text-teal-200'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {t.orientations[ori]}
                    </button>
                  ))}
                </div>

                {settings.orientation === 'vertical' && (
                  <div className="space-y-2.5 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <label className="flex cursor-pointer items-start gap-2">
                      <input
                        type="checkbox"
                        checked={settings.chatReceiptMode}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setSettings((s) => ({ ...s, chatReceiptMode: next }));
                          void runAnalysis(frames, settings.orientation, next);
                        }}
                        className="mt-0.5 accent-slate-900 dark:accent-teal-400"
                      />
                      <div className="space-y-0.5">
                        <span className="block text-xs font-semibold">{t.chatReceiptToggle}</span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          {t.chatReceiptHint}
                        </span>
                      </div>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={settings.trimHeaders}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, trimHeaders: e.target.checked }))
                        }
                        className="accent-slate-900 dark:accent-teal-400"
                      />
                      <span>{t.trimHeaders}</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={settings.trimFooters}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, trimFooters: e.target.checked }))
                        }
                        className="accent-slate-900 dark:accent-teal-400"
                      />
                      <span>{t.trimFooters}</span>
                    </label>
                    <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      {t.detectedBands(
                        Math.round(fixedBands.topRatio * 100),
                        Math.round(fixedBands.bottomRatio * 100)
                      )}
                    </p>
                  </div>
                )}

                {seams.length > 0 && activeSeam && (
                  <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                    <h3 className="text-xs font-semibold">{t.seamHeading}</h3>
                    <div className="max-h-36 space-y-1.5 overflow-y-auto pe-1">
                      {seams.map((s, idx) => {
                        const pct = Math.round(s.confidence * 100);
                        return (
                          <button
                            key={`${s.fromId}-${s.toId}`}
                            type="button"
                            onClick={() => setSelectedSeamIdx(idx)}
                            className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-xs transition ${
                              idx === selectedSeamIdx
                                ? 'border-slate-900 bg-slate-50 dark:border-teal-400 dark:bg-slate-800/80'
                                : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <span className="font-medium tabular-nums">
                              {t.seamLabel(idx + 1, idx + 2)}
                            </span>
                            <span
                              className={`text-[11px] font-semibold tabular-nums ${
                                s.lowConfidence
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {s.lowConfidence ? t.confidenceLow(pct) : t.confidenceHigh(pct)}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Draggable Seam Zoom Inspector */}
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                      <canvas
                        ref={seamCanvasRef}
                        onPointerDown={handleSeamPointerDown}
                        onPointerMove={handleSeamPointerMove}
                        onPointerUp={handleSeamPointerUp}
                        onPointerCancel={handleSeamPointerUp}
                        className={`block h-auto w-full touch-none rounded-lg border border-slate-300 dark:border-slate-700 ${
                          settings.orientation === 'vertical'
                            ? 'cursor-ns-resize'
                            : 'cursor-ew-resize'
                        }`}
                      />
                      <div className="flex items-center justify-between text-[11px] tabular-nums">
                        <span>{t.overlapPxLabel(activeSeam.overlapPx)}</span>
                        <button
                          type="button"
                          onClick={() => updateSeamOverlap(selectedSeamIdx, activeSeam.autoOverlapPx)}
                          className="inline-flex cursor-pointer items-center gap-1 font-medium text-teal-700 hover:underline dark:text-teal-400"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>{t.resetSeam}</span>
                        </button>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={maxSliderOverlap}
                        value={activeSeam.overlapPx}
                        onChange={(e) => updateSeamOverlap(selectedSeamIdx, Number(e.target.value))}
                        className="w-full accent-slate-900 dark:accent-teal-400"
                      />
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        {t.dragSeamHint}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'style' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold">{t.styleHeading}</h3>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['none', 'phone', 'browser', 'card'] as DeviceFrameStyle[]).map((style) => (
                      <button
                        key={style}
                        type="button"
                        onClick={() => setSettings((s) => ({ ...s, deviceFrame: style }))}
                        className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-medium transition ${
                          settings.deviceFrame === style
                            ? 'border-slate-900 bg-slate-900 text-white dark:border-teal-400 dark:bg-teal-500/20 dark:text-teal-200'
                            : 'border-slate-200 text-slate-700 dark:border-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {t.deviceFrames[style]}
                      </button>
                    ))}
                  </div>
                </div>

                {settings.deviceFrame !== 'none' && (
                  <>
                    <label className="flex items-center justify-between text-xs">
                      <span>{t.backgroundLabel}</span>
                      <input
                        type="color"
                        value={settings.backgroundColor}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, backgroundColor: e.target.value }))
                        }
                        className="h-8 w-14 cursor-pointer rounded border border-slate-300 bg-transparent dark:border-slate-700"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>{t.paddingLabel}</span>
                        <span className="tabular-nums">{settings.paddingPx}px</span>
                      </div>
                      <input
                        type="range"
                        min={12}
                        max={84}
                        value={settings.paddingPx}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, paddingPx: Number(e.target.value) }))
                        }
                        className="w-full accent-slate-900 dark:accent-teal-400"
                      />
                    </label>
                  </>
                )}

                <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                  <span className="block text-xs font-semibold">{t.maxWidthLabel}</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['original', '1080', '1280', '1600'] as MaxWidthPreset[]).map((mw) => (
                      <button
                        key={mw}
                        type="button"
                        onClick={() => setSettings((s) => ({ ...s, maxWidthPreset: mw }))}
                        className={`cursor-pointer rounded-lg border py-1.5 text-xs font-medium tabular-nums ${
                          settings.maxWidthPreset === mw
                            ? 'border-slate-900 bg-slate-900 text-white dark:border-teal-400 dark:bg-teal-500/20 dark:text-teal-200'
                            : 'border-slate-200 text-slate-700 dark:border-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {mw === 'original' ? t.originalWidth : `${mw} px`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                  <span className="block text-xs font-semibold">{t.pageSplitLabel}</span>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(['none', 'a4', 'story-1080x1920', 'auto-limit'] as PageSplitPreset[]).map(
                      (ps) => (
                        <button
                          key={ps}
                          type="button"
                          onClick={() => {
                            setSettings((s) => ({ ...s, pageSplit: ps }));
                            setActivePartIdx(0);
                          }}
                          className={`cursor-pointer rounded-lg border px-3 py-2 text-start text-xs font-medium ${
                            settings.pageSplit === ps
                              ? 'border-slate-900 bg-slate-900 text-white dark:border-teal-400 dark:bg-teal-500/20 dark:text-teal-200'
                              : 'border-slate-200 text-slate-700 dark:border-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {t.pageSplits[ps]}
                        </button>
                      )
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t.canvasLimitNote}
                  </p>
                </div>
              </div>
            )}

            {activeTab === 'privacy' && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => setDrawPrivacyMode((v) => !v)}
                  className={`inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition ${
                    drawPrivacyMode
                      ? 'border-rose-500 bg-rose-600 text-white'
                      : 'border-slate-300 text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>{t.privacyModeBtn}</span>
                </button>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {t.privacyModeHint}
                </p>
                <div className="flex items-center justify-between border-y border-slate-200 py-3 text-xs tabular-nums dark:border-slate-800">
                  <span>{t.privacyCount(privacyBoxes.length)}</span>
                  <button
                    type="button"
                    disabled={privacyBoxes.length === 0}
                    onClick={() => setPrivacyBoxes([])}
                    className="cursor-pointer font-medium text-rose-600 disabled:opacity-40 dark:text-rose-400"
                  >
                    {t.privacyClear}
                  </button>
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={settings.stripExif}
                    onChange={(e) => setSettings((s) => ({ ...s, stripExif: e.target.checked }))}
                    className="accent-slate-900 dark:accent-teal-400"
                  />
                  <span>{t.stripExifLabel}</span>
                </label>
              </div>
            )}

            {activeTab === 'export' && (
              <div className="space-y-4">
                <h3 className="text-xs font-semibold">{t.exportHeading}</h3>

                <div className="grid grid-cols-3 gap-1.5">
                  {(['png', 'jpeg', 'webp'] as StitchExportFormat[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setSettings((s) => ({ ...s, exportFormat: fmt }))}
                      className={`cursor-pointer rounded-lg border py-2 text-xs font-semibold uppercase ${
                        settings.exportFormat === fmt
                          ? 'border-slate-900 bg-slate-900 text-white dark:border-teal-400 dark:bg-teal-500/20 dark:text-teal-200'
                          : 'border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {fmt === 'jpeg' ? 'JPG' : fmt}
                    </button>
                  ))}
                </div>

                {settings.exportFormat !== 'png' && (
                  <label className="block space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>{t.qualityLabel}</span>
                      <span className="tabular-nums">
                        {Math.round(settings.exportQuality * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.6}
                      max={1}
                      step={0.02}
                      value={settings.exportQuality}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, exportQuality: Number(e.target.value) }))
                      }
                      className="w-full accent-slate-900 dark:accent-teal-400"
                    />
                  </label>
                )}

                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={settings.stripExif}
                    onChange={(e) => setSettings((s) => ({ ...s, stripExif: e.target.checked }))}
                    className="accent-slate-900 dark:accent-teal-400"
                  />
                  <span>{t.stripExifLabel}</span>
                </label>

                <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  {t.partsSummary(outputParts.length)} · {layout.totalWidth} × {layout.totalHeight}{' '}
                  px
                </p>

                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={frames.length === 0 || isExporting}
                    onClick={() => void handleExportImages()}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                  >
                    <Download className="h-4 w-4" />
                    <span>{t.downloadMerged}</span>
                  </button>
                  <button
                    type="button"
                    disabled={frames.length === 0 || isExporting}
                    onClick={() => void handleExportPdf()}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-xs font-medium hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <FileText className="h-4 w-4" />
                    <span>{t.downloadPdf}</span>
                  </button>
                  <button
                    type="button"
                    disabled={frames.length === 0 || isExporting}
                    onClick={() => void handleExportZip()}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-xs font-medium hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <FolderArchive className="h-4 w-4" />
                    <span>{t.downloadZip}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};

export default LongScreenshotStitcherWorkbench;
