import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FileText,
  Film,
  ImagePlus,
  Layers,
  MousePointer2,
  PlusSquare,
  ScanEye,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { FACE_PLATE_ANONYMIZER_STRINGS } from '../../i18n/facePlateAnonymizerStrings.ts';
import {
  buildRedactionReportHtml,
  buildRedactionReportJson,
  buildRedactionReportPayload,
  makeBoxId,
  mergeAndDedupeBoxes,
  summarizeRedactionBoxes,
} from '../../lib/facePlateAnonymizer/anonymizerDetectCore.ts';
import {
  DEFAULT_ANONYMIZER_SETTINGS,
  canvasToExportBlob,
  detectFacesViaNativeApi,
  generateSyntheticAnonymizerSample,
  renderComparisonCanvas,
  renderRedactedCanvas,
  runLocalOcrSweep,
  runWorkerDetection,
  stripExifFromBlob,
} from '../../lib/facePlateAnonymizer/anonymizerRenderer.ts';
import type {
  AnonymizerExportFormat,
  AnonymizerSettings,
  BatchAuditItem,
  RedactionBox,
  RedactionKind,
  RedactionStyle,
} from '../../lib/facePlateAnonymizer/anonymizerTypes.ts';

type SideTab = 'detect' | 'style' | 'batch' | 'export';
type PointerMode = 'select' | 'draw';
type CompareMode = 'split' | 'side-by-side';

interface DragState {
  kind: 'draw' | 'move' | 'resize';
  boxId?: string;
  startX: number;
  startY: number;
  origX?: number;
  origY?: number;
  origW?: number;
  origH?: number;
  moved?: boolean;
}

const EMOJI_PRESETS = ['🙈', '😶', '🛡️', '🔒', '⬛', '😊', '🕶️', '🚫'] as const;
const MAX_BATCH_FILES = 50;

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

function loadImageElementFromFile(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode image'));
    };
    img.src = url;
  });
}

function kindColorClass(kind: RedactionKind, isProtected: boolean): string {
  if (isProtected) return 'border-emerald-500 bg-emerald-500/15';
  if (kind === 'face') return 'border-sky-500 bg-sky-500/10';
  if (kind === 'plate') return 'border-amber-500 bg-amber-500/10';
  if (kind === 'phone' || kind === 'email') return 'border-rose-500 bg-rose-500/10';
  return 'border-indigo-500 bg-indigo-500/10';
}

export const FacePlateAnonymizerWorkbench: React.FC = () => {
  const { lang } = useApp();
  const isRTL = lang === 'ar' || lang === 'ur';
  const t = FACE_PLATE_ANONYMIZER_STRINGS[lang] ?? FACE_PLATE_ANONYMIZER_STRINGS.en;

  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const batchInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [sourceSize, setSourceSize] = useState({ width: 1280, height: 760 });
  const [sourceFileName, setSourceFileName] = useState('privacy-demo');
  const [boxes, setBoxes] = useState<RedactionBox[]>([]);
  const [selectedBoxId, setSelectedBoxId] = useState<string | null>(null);
  const [settings, setSettings] = useState<AnonymizerSettings>(DEFAULT_ANONYMIZER_SETTINGS);
  const [activeTab, setActiveTab] = useState<SideTab>('detect');
  const [pointerMode, setPointerMode] = useState<PointerMode>('select');
  const [showCompare, setShowCompare] = useState(false);
  const [splitPercent, setSplitPercent] = useState(50);
  const [compareMode, setCompareMode] = useState<CompareMode>('split');
  const [includeOcr, setIncludeOcr] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [ocrStatusMsg, setOcrStatusMsg] = useState<string | null>(null);
  const [engineUsed, setEngineUsed] = useState<'native' | 'local'>('local');
  const [usedOcr, setUsedOcr] = useState(false);
  const [lastExifRemoved, setLastExifRemoved] = useState<number | null>(null);
  const [sourceVersion, setSourceVersion] = useState(0);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Video-frame grabber state
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState(0);
  const [videoTime, setVideoTime] = useState(0);

  // Interactive canvas drag state
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [draftRect, setDraftRect] = useState<{ x: number; y: number; w: number; h: number } | null>(
    null
  );

  // Batch queue state
  const [batchFiles, setBatchFiles] = useState<File[]>([]);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const [batchDoneCount, setBatchDoneCount] = useState<number | null>(null);

  const summary = useMemo(
    () =>
      summarizeRedactionBoxes(
        boxes,
        engineUsed === 'native' ? t.engineNative : t.engineLocal,
        usedOcr
      ),
    [boxes, engineUsed, t.engineLocal, t.engineNative, usedOcr]
  );

  const isWeakStyle = settings.style === 'blur' || settings.style === 'pixelate';

  // Ensure offscreen source canvas exists and load demo scene once on mount
  useEffect(() => {
    const off = document.createElement('canvas');
    generateSyntheticAnonymizerSample(off);
    sourceCanvasRef.current = off;
    setSourceSize({ width: off.width, height: off.height });
    setSourceFileName('privacy-demo');
    setSourceVersion((v) => v + 1);

    return () => {
      if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-render preview canvas whenever source, boxes, settings, or compare mode change
  useEffect(() => {
    const src = sourceCanvasRef.current;
    const dst = previewCanvasRef.current;
    if (!src || !dst) return;

    if (!showCompare) {
      renderRedactedCanvas(src, dst, boxes, settings);
      return;
    }

    const tempRedacted = document.createElement('canvas');
    renderRedactedCanvas(src, tempRedacted, boxes, settings);
    const comp = renderComparisonCanvas(src, tempRedacted, splitPercent, compareMode);
    dst.width = comp.width;
    dst.height = comp.height;
    const ctx = dst.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, dst.width, dst.height);
      ctx.drawImage(comp, 0, 0);
    }
  }, [boxes, compareMode, settings, showCompare, sourceVersion, splitPercent]);

  // Keyboard delete support for selected redaction box
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedBoxId) {
        e.preventDefault();
        setBoxes((prev) => prev.filter((b) => b.id !== selectedBoxId));
        setSelectedBoxId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedBoxId]);

  const loadImageBlob = useCallback(async (blob: Blob, name: string) => {
    const img = await loadImageElementFromFile(blob);
    const off = document.createElement('canvas');
    const maxDim = 2400;
    const longest = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const scale = longest > maxDim ? maxDim / longest : 1;
    off.width = Math.max(16, Math.round((img.naturalWidth || img.width) * scale));
    off.height = Math.max(16, Math.round((img.naturalHeight || img.height) * scale));
    const ctx = off.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, off.width, off.height);

    sourceCanvasRef.current = off;
    setSourceSize({ width: off.width, height: off.height });
    setSourceFileName(name.replace(/\.[^/.]+$/, '') || 'image');
    setBoxes([]);
    setSelectedBoxId(null);
    setOcrStatusMsg(null);
    setLastExifRemoved(null);
    setSourceVersion((v) => v + 1);
  }, []);

  // Global clipboard Ctrl+V paste support
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void loadImageBlob(file, 'pasted-image');
          }
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loadImageBlob]);

  const handleLoadSample = useCallback(() => {
    const off = document.createElement('canvas');
    generateSyntheticAnonymizerSample(off);
    sourceCanvasRef.current = off;
    setSourceSize({ width: off.width, height: off.height });
    setSourceFileName('privacy-demo');
    setBoxes([]);
    setSelectedBoxId(null);
    setOcrStatusMsg(null);
    setLastExifRemoved(null);
    setSourceVersion((v) => v + 1);
  }, []);

  const handleImageInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void loadImageBlob(file, file.name);
    }
    e.target.value = '';
  };

  const handleVideoInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    setVideoTime(0);
    setVideoDuration(0);
    setSourceFileName(file.name.replace(/\.[^/.]+$/, '') || 'video-frame');
    e.target.value = '';
  };

  const handleGrabVideoFrame = () => {
    const v = videoRef.current;
    if (!v || v.videoWidth === 0 || v.videoHeight === 0) return;
    const off = document.createElement('canvas');
    off.width = v.videoWidth;
    off.height = v.videoHeight;
    const ctx = off.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, off.width, off.height);
    sourceCanvasRef.current = off;
    setSourceSize({ width: off.width, height: off.height });
    setBoxes([]);
    setSelectedBoxId(null);
    setOcrStatusMsg(null);
    setLastExifRemoved(null);
    setSourceVersion((ver) => ver + 1);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (file.type.startsWith('video/')) {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      const url = URL.createObjectURL(file);
      setVideoUrl(url);
      setSourceFileName(file.name.replace(/\.[^/.]+$/, '') || 'video-frame');
      return;
    }
    if (file.type.startsWith('image/')) {
      void loadImageBlob(file, file.name);
    }
  };

  const handleSmartSweep = async () => {
    const src = sourceCanvasRef.current;
    if (!src || isScanning) return;
    setIsScanning(true);
    setOcrStatusMsg(null);

    try {
      const nativeFaces = await detectFacesViaNativeApi(src);
      const useNative = nativeFaces !== null;
      setEngineUsed(useNative ? 'native' : 'local');

      const workerBoxes = await runWorkerDetection(src, {
        detectFaces: !useNative,
        detectPlates: true,
      });

      const combined: RedactionBox[] = [...(nativeFaces ?? []), ...workerBoxes];
      let ocrRan = false;

      if (includeOcr) {
        const ocrRes = await runLocalOcrSweep(src);
        if (ocrRes.ok) {
          combined.push(...ocrRes.boxes);
          ocrRan = true;
        } else {
          setOcrStatusMsg(t.ocrUnavailable);
        }
      }
      setUsedOcr(ocrRan);

      setBoxes((prev) => {
        const manuals = prev.filter((b) => b.source === 'manual');
        return mergeAndDedupeBoxes([...manuals, ...combined], 0.32);
      });
      setSelectedBoxId(null);
      setShowCompare(false);
    } finally {
      setIsScanning(false);
    }
  };

  const getPointerCanvasCoords = (e: React.PointerEvent<HTMLElement>): { x: number; y: number } | null => {
    const stage = stageContainerRef.current;
    if (!stage) return null;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = clamp(((e.clientX - rect.left) / rect.width) * sourceSize.width, 0, sourceSize.width);
    const y = clamp(((e.clientY - rect.top) / rect.height) * sourceSize.height, 0, sourceSize.height);
    return { x, y };
  };

  const handleOverlayPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (showCompare || pointerMode !== 'draw') return;
    const pt = getPointerCanvasCoords(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragState({ kind: 'draw', startX: pt.x, startY: pt.y });
    setDraftRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
  };

  const handleBoxPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    box: RedactionBox,
    action: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    const pt = getPointerCanvasCoords(e);
    if (!pt) return;
    setSelectedBoxId(box.id);
    stageContainerRef.current?.setPointerCapture(e.pointerId);
    setDragState({
      kind: action,
      boxId: box.id,
      startX: pt.x,
      startY: pt.y,
      origX: box.x,
      origY: box.y,
      origW: box.width,
      origH: box.height,
      moved: false,
    });
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const pt = getPointerCanvasCoords(e);
    if (!pt) return;

    if (dragState.kind === 'draw') {
      const x = Math.min(dragState.startX, pt.x);
      const y = Math.min(dragState.startY, pt.y);
      const w = Math.abs(pt.x - dragState.startX);
      const h = Math.abs(pt.y - dragState.startY);
      setDraftRect({ x, y, w, h });
      return;
    }

    const dx = pt.x - dragState.startX;
    const dy = pt.y - dragState.startY;
    const movedEnough = Math.abs(dx) > 4 || Math.abs(dy) > 4;

    if (dragState.kind === 'move' && dragState.boxId && dragState.origX !== undefined && dragState.origY !== undefined) {
      setDragState((prev) => (prev ? { ...prev, moved: prev.moved || movedEnough } : null));
      setBoxes((prev) =>
        prev.map((b) => {
          if (b.id !== dragState.boxId) return b;
          return {
            ...b,
            x: Math.round(clamp(dragState.origX! + dx, 0, Math.max(0, sourceSize.width - b.width))),
            y: Math.round(clamp(dragState.origY! + dy, 0, Math.max(0, sourceSize.height - b.height))),
          };
        })
      );
    } else if (
      dragState.kind === 'resize' &&
      dragState.boxId &&
      dragState.origW !== undefined &&
      dragState.origH !== undefined
    ) {
      setDragState((prev) => (prev ? { ...prev, moved: true } : null));
      setBoxes((prev) =>
        prev.map((b) => {
          if (b.id !== dragState.boxId) return b;
          return {
            ...b,
            width: Math.round(clamp(dragState.origW! + dx, 18, sourceSize.width - b.x)),
            height: Math.round(clamp(dragState.origH! + dy, 18, sourceSize.height - b.y)),
          };
        })
      );
    }
  };

  const handleStagePointerUp = () => {
    if (!dragState) return;
    if (dragState.kind === 'draw' && draftRect && draftRect.w >= 14 && draftRect.h >= 14) {
      const next: RedactionBox = {
        id: makeBoxId('manual'),
        kind: 'manual',
        x: Math.round(draftRect.x),
        y: Math.round(draftRect.y),
        width: Math.round(draftRect.w),
        height: Math.round(draftRect.h),
        confidence: 1,
        protected: false,
        label: t.kinds.manual,
        source: 'manual',
      };
      setBoxes((prev) => [...prev, next]);
      setSelectedBoxId(next.id);
    } else if (dragState.kind === 'move' && dragState.boxId && !dragState.moved) {
      // Single click on a box toggles Protect ("keep visible") vs Redact
      setBoxes((prev) =>
        prev.map((b) => (b.id === dragState.boxId ? { ...b, protected: !b.protected } : b))
      );
    }

    setDragState(null);
    setDraftRect(null);
  };

  const handleDownloadRedacted = async () => {
    const src = sourceCanvasRef.current;
    if (!src) return;
    const out = document.createElement('canvas');
    renderRedactedCanvas(src, out, boxes, settings);
    let blob = await canvasToExportBlob(out, settings.exportFormat, settings.exportQuality);
    if (settings.stripExifGps) {
      const cleaned = await stripExifFromBlob(blob, 'gps-only');
      blob = cleaned.blob;
      setLastExifRemoved(cleaned.removedFieldsCount);
    }
    const ext = settings.exportFormat === 'jpeg' ? 'jpg' : settings.exportFormat;
    downloadBlob(blob, `${sourceFileName}-anonymized.${ext}`);
  };

  const handleDownloadComparison = async () => {
    const src = sourceCanvasRef.current;
    if (!src) return;
    const red = document.createElement('canvas');
    renderRedactedCanvas(src, red, boxes, settings);
    const comp = renderComparisonCanvas(src, red, splitPercent, compareMode);
    const blob = await canvasToExportBlob(comp, 'png', 1);
    downloadBlob(blob, `${sourceFileName}-before-after.png`);
  };

  const makeCurrentReport = () =>
    buildRedactionReportPayload({
      boxes,
      width: sourceSize.width,
      height: sourceSize.height,
      exportFormat: settings.exportFormat,
      redactionStyle: settings.style,
      exifMetadataStripped: settings.stripExifGps,
      exifFieldsRemovedCount: lastExifRemoved ?? 0,
    });

  const handleDownloadReportJson = () => {
    const json = buildRedactionReportJson(makeCurrentReport());
    downloadBlob(new Blob([json], { type: 'application/json' }), `${sourceFileName}-redaction-report.json`);
  };

  const handleDownloadReportHtml = () => {
    const html = buildRedactionReportHtml(makeCurrentReport(), {
      title: t.reportTitle,
      privacyNote: t.reportPrivacyNote,
      summaryHeading: t.reportSummaryHeading,
      kindHeading: t.reportKindHeading,
      dir: isRTL ? 'rtl' : 'ltr',
      generatedLabel: t.reportGeneratedLabel,
      dimensionsLabel: t.reportDimensionsLabel,
      styleLabel: t.reportStyleLabel,
      exifLabel: t.reportExifLabel,
      totalRedactedLabel: t.reportTotalRedacted,
      totalProtectedLabel: t.reportTotalProtected,
      kindLabels: t.kinds,
      blurWarning: t.weakBlurWarning,
    });
    downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), `${sourceFileName}-redaction-report.html`);
  };

  const handleBatchPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith('image/'));
    if (picked.length === 0) return;
    setBatchFiles((prev) => [...prev, ...picked].slice(0, MAX_BATCH_FILES));
    setBatchDoneCount(null);
    e.target.value = '';
  };

  const handleRunBatchZip = async () => {
    if (batchFiles.length === 0 || batchProgress) return;
    setBatchProgress({ done: 0, total: batchFiles.length });
    setBatchDoneCount(null);

    try {
      const JSZipMod = await import('jszip');
      const JSZipCtor = JSZipMod.default ?? JSZipMod;
      const zip = new JSZipCtor();
      const auditItems: BatchAuditItem[] = [];
      const ext = settings.exportFormat === 'jpeg' ? 'jpg' : settings.exportFormat;

      for (let i = 0; i < batchFiles.length; i++) {
        const file = batchFiles[i];
        const img = await loadImageElementFromFile(file);
        const work = document.createElement('canvas');
        const maxDim = 2000;
        const longest = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
        const scale = longest > maxDim ? maxDim / longest : 1;
        work.width = Math.max(16, Math.round((img.naturalWidth || img.width) * scale));
        work.height = Math.max(16, Math.round((img.naturalHeight || img.height) * scale));
        const wCtx = work.getContext('2d');
        if (!wCtx) continue;
        wCtx.drawImage(img, 0, 0, work.width, work.height);

        const nativeFaces = await detectFacesViaNativeApi(work);
        const workerFound = await runWorkerDetection(work, {
          detectFaces: nativeFaces === null,
          detectPlates: true,
        });
        const detected = mergeAndDedupeBoxes([...(nativeFaces ?? []), ...workerFound], 0.32);

        const out = document.createElement('canvas');
        renderRedactedCanvas(work, out, detected, settings);
        let blob = await canvasToExportBlob(out, settings.exportFormat, settings.exportQuality);
        let removedFields = 0;
        if (settings.stripExifGps) {
          const clean = await stripExifFromBlob(blob, 'gps-only');
          blob = clean.blob;
          removedFields = clean.removedFieldsCount;
        }

        const baseName = file.name.replace(/\.[^/.]+$/, '') || `image-${i + 1}`;
        const safeOutName = `${String(i + 1).padStart(2, '0')}-${baseName}-anonymized.${ext}`;
        zip.file(safeOutName, blob);

        auditItems.push({
          fileName: safeOutName,
          width: work.width,
          height: work.height,
          detectedCount: detected.length,
          redactedCount: detected.filter((b) => !b.protected).length,
          exifFieldsRemoved: removedFields,
        });

        setBatchProgress({ done: i + 1, total: batchFiles.length });
      }

      // Counts-only batch audit summary inside the ZIP (zero PII, zero original pixels)
      zip.file(
        'redaction-counts-report.json',
        JSON.stringify(
          {
            generatedAt: new Date().toISOString(),
            totalFiles: auditItems.length,
            style: settings.style,
            exifGpsScrubbed: settings.stripExifGps,
            items: auditItems,
          },
          null,
          2
        )
      );

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(zipBlob, `anonymized-batch-${auditItems.length}.zip`);
      setBatchDoneCount(auditItems.length);
    } finally {
      setBatchProgress(null);
    }
  };

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="w-full space-y-5 text-slate-900 dark:text-slate-100">
      {/* Compact Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/85 px-5 py-4 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/75">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <h2 className="truncate text-lg font-semibold tracking-tight">{t.title}</h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {t.privacyLine} · {sourceSize.width} × {sourceSize.height} px ·{' '}
            <span className="tabular-nums">{t.riskSummary(summary.totalDetected)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <ImagePlus className="h-4 w-4 shrink-0" />
            <span>{t.uploadImage}</span>
          </button>
          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Film className="h-4 w-4 shrink-0" />
            <span>{t.uploadVideo}</span>
          </button>
          <button
            type="button"
            onClick={handleLoadSample}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <span>{t.loadSample}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSmartSweep()}
            disabled={isScanning}
            className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
          >
            <ScanEye className="h-4 w-4 shrink-0" />
            <span>{isScanning ? t.sweeping : t.sweepBtn}</span>
          </button>
        </div>

        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageInput}
          className="hidden"
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/*"
          onChange={handleVideoInput}
          className="hidden"
        />
        <input
          ref={batchInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleBatchPick}
          className="hidden"
        />
      </div>

      {/* Explicit security notice when blur or pixelate is chosen */}
      {isWeakStyle && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-400/70 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-950 dark:border-amber-500/50 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>{t.weakBlurWarning}</span>
        </div>
      )}

      {/* Optional Video-Frame Still Grabber Strip */}
      {videoUrl && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white/90 p-4 dark:border-slate-800 dark:bg-slate-900/75">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t.videoHint}
            </span>
            <button
              type="button"
              onClick={handleGrabVideoFrame}
              className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-emerald-500 dark:text-slate-950"
            >
              <Film className="h-3.5 w-3.5" />
              <span>{t.grabFrame}</span>
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-[240px_1fr] md:items-center">
            <video
              ref={videoRef}
              src={videoUrl}
              muted
              playsInline
              onLoadedMetadata={(e) => setVideoDuration(e.currentTarget.duration || 0)}
              onTimeUpdate={(e) => setVideoTime(e.currentTarget.currentTime || 0)}
              className="max-h-36 w-full rounded-lg border border-slate-200 bg-black object-contain dark:border-slate-700"
            />
            <div className="space-y-1.5">
              <input
                type="range"
                min={0}
                max={Math.max(0.1, videoDuration)}
                step={0.05}
                value={videoTime}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setVideoTime(next);
                  if (videoRef.current) videoRef.current.currentTime = next;
                }}
                className="w-full accent-slate-900 dark:accent-emerald-400"
              />
              <div className="flex justify-between text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                <span>{videoTime.toFixed(2)}s</span>
                <span>{videoDuration.toFixed(2)}s</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Interactive Canvas Stage */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={handleDrop}
          className={`space-y-3 rounded-2xl border bg-white/85 p-4 transition dark:bg-slate-900/75 ${
            isDraggingFile
              ? 'border-emerald-500 ring-2 ring-emerald-500/30'
              : 'border-slate-200/80 dark:border-slate-800'
          }`}
        >
          {/* Canvas Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPointerMode('select');
                  setShowCompare(false);
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  pointerMode === 'select' && !showCompare
                    ? 'bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950'
                    : 'border border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <MousePointer2 className="h-3.5 w-3.5" />
                <span>{t.modeSelect}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPointerMode('draw');
                  setShowCompare(false);
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  pointerMode === 'draw' && !showCompare
                    ? 'bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950'
                    : 'border border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <PlusSquare className="h-3.5 w-3.5" />
                <span>{t.modeDraw}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCompare((v) => !v)}
                className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  showCompare
                    ? 'bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950'
                    : 'border border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>{t.beforeAfterLabel}</span>
              </button>
            </div>
          </div>

          {/* Preview Canvas + Direct Box Manipulation Overlay */}
          <div className="flex justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100/90 p-2 dark:border-slate-800 dark:bg-slate-950/70">
            <div
              ref={stageContainerRef}
              onPointerDown={handleOverlayPointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              onPointerCancel={handleStagePointerUp}
              className={`relative inline-block max-w-full touch-none select-none ${
                pointerMode === 'draw' && !showCompare ? 'cursor-crosshair' : 'cursor-default'
              }`}
              style={{
                aspectRatio: `${
                  showCompare && compareMode === 'side-by-side'
                    ? sourceSize.width * 2 + 8
                    : sourceSize.width
                } / ${sourceSize.height}`,
              }}
            >
              <canvas
                ref={previewCanvasRef}
                className="block max-h-[62vh] w-auto max-w-full rounded-lg"
              />

              {/* Box overlay only when editing (hidden during comparison view) */}
              {!showCompare &&
                boxes.map((box) => {
                  const isSelected = box.id === selectedBoxId;
                  const leftPct = (box.x / sourceSize.width) * 100;
                  const topPct = (box.y / sourceSize.height) * 100;
                  const widthPct = (box.width / sourceSize.width) * 100;
                  const heightPct = (box.height / sourceSize.height) * 100;
                  return (
                    <div
                      key={box.id}
                      onPointerDown={(e) => handleBoxPointerDown(e, box, 'move')}
                      style={{
                        left: `${leftPct}%`,
                        top: `${topPct}%`,
                        width: `${widthPct}%`,
                        height: `${heightPct}%`,
                      }}
                      className={`group absolute rounded border-2 transition-colors ${kindColorClass(
                        box.kind,
                        box.protected
                      )} ${isSelected ? 'ring-2 ring-white/90 dark:ring-slate-950' : ''}`}
                    >
                      <span
                        className={`pointer-events-none absolute -top-5 start-0 inline-flex items-center whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold text-white ${
                          box.protected ? 'bg-emerald-600' : 'bg-slate-900/90'
                        }`}
                      >
                        {t.kinds[box.kind]} · {box.protected ? t.boxProtected : t.boxRedacted}
                      </span>

                      {/* Bottom-right resize handle (LTR logical anchor) */}
                      <div
                        onPointerDown={(e) => handleBoxPointerDown(e, box, 'resize')}
                        className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-white bg-slate-900 dark:bg-emerald-400"
                      />
                    </div>
                  );
                })}

              {draftRect && draftRect.w > 4 && draftRect.h > 4 && (
                <div
                  style={{
                    left: `${(draftRect.x / sourceSize.width) * 100}%`,
                    top: `${(draftRect.y / sourceSize.height) * 100}%`,
                    width: `${(draftRect.w / sourceSize.width) * 100}%`,
                    height: `${(draftRect.h / sourceSize.height) * 100}%`,
                  }}
                  className="pointer-events-none absolute border-2 border-dashed border-emerald-400 bg-emerald-400/15"
                />
              )}
            </div>
          </div>

          {showCompare && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCompareMode('split')}
                  className={`cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium ${
                    compareMode === 'split'
                      ? 'bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.splitMode}
                </button>
                <button
                  type="button"
                  onClick={() => setCompareMode('side-by-side')}
                  className={`cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium ${
                    compareMode === 'side-by-side'
                      ? 'bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.sideBySideMode}
                </button>
              </div>
              {compareMode === 'split' && (
                <div className="flex flex-1 items-center gap-2">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">
                    {t.beforeLabel}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={splitPercent}
                    onChange={(e) => setSplitPercent(Number(e.target.value))}
                    className="w-full accent-slate-900 dark:accent-emerald-400"
                  />
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">
                    {t.afterLabel}
                  </span>
                </div>
              )}
            </div>
          )}

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {pointerMode === 'draw' ? t.drawHint : t.protectHint} · {t.dropHint}
          </p>
        </div>

        {/* Right/End Inspector Panel */}
        <aside className="flex flex-col rounded-2xl border border-slate-200/80 bg-white/85 dark:border-slate-800 dark:bg-slate-900/75">
          {/* Underline Tabs */}
          <div className="grid grid-cols-4 border-b border-slate-200 dark:border-slate-800">
            {(['detect', 'style', 'batch', 'export'] as SideTab[]).map((tabKey) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`cursor-pointer border-b-2 px-1 py-3 text-[11px] font-semibold whitespace-nowrap transition ${
                  activeTab === tabKey
                    ? 'border-slate-900 text-slate-900 dark:border-emerald-400 dark:text-emerald-300'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {t.tabs[tabKey]}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-4 p-4">
            {activeTab === 'detect' && (
              <>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <input
                    type="checkbox"
                    checked={includeOcr}
                    onChange={(e) => setIncludeOcr(e.target.checked)}
                    className="mt-0.5 accent-slate-900 dark:accent-emerald-400"
                  />
                  <div className="space-y-0.5">
                    <span className="block text-xs font-medium">{t.includeOcr}</span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      {t.ocrNote}
                    </span>
                  </div>
                </label>

                {ocrStatusMsg && (
                  <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200">
                    {ocrStatusMsg}
                  </p>
                )}

                {/* Counts Breakdown Line */}
                <div className="space-y-1.5 border-y border-slate-200 py-3 dark:border-slate-800">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>{t.riskSummary(summary.totalDetected)}</span>
                    <span className="text-[11px] font-normal text-slate-500 tabular-nums dark:text-slate-400">
                      {summary.activeRedactions} / {summary.protectedCount}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 tabular-nums dark:text-slate-400">
                    {t.kinds.face}: {summary.byKind.face} · {t.kinds.plate}: {summary.byKind.plate}{' '}
                    · {t.kinds.phone}: {summary.byKind.phone} · {t.kinds.email}:{' '}
                    {summary.byKind.email} · {t.kinds.manual}: {summary.byKind.manual}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {summary.engineUsed}
                  </p>
                </div>

                {/* Quick Mass Actions */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={boxes.length === 0}
                    onClick={() => setBoxes((prev) => prev.map((b) => ({ ...b, protected: false })))}
                    className="cursor-pointer rounded-lg border border-slate-300 px-2 py-1.5 text-[11px] font-medium hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    {t.redactAll}
                  </button>
                  <button
                    type="button"
                    disabled={boxes.length === 0}
                    onClick={() => setBoxes((prev) => prev.map((b) => ({ ...b, protected: true })))}
                    className="cursor-pointer rounded-lg border border-slate-300 px-2 py-1.5 text-[11px] font-medium hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    {t.protectAll}
                  </button>
                  <button
                    type="button"
                    disabled={boxes.length === 0}
                    onClick={() => {
                      setBoxes([]);
                      setSelectedBoxId(null);
                    }}
                    className="cursor-pointer rounded-lg border border-rose-300 px-2 py-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-40 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                  >
                    {t.clearBoxes}
                  </button>
                </div>

                {/* Detected Regions List */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t.itemsHeading}
                  </h3>
                  {boxes.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      {t.emptyItems}
                    </p>
                  ) : (
                    <ul className="max-h-72 space-y-1.5 overflow-y-auto pe-1">
                      {boxes.map((box, idx) => (
                        <li
                          key={box.id}
                          onClick={() => setSelectedBoxId(box.id)}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                            selectedBoxId === box.id
                              ? 'border-slate-900 bg-slate-50 dark:border-emerald-400 dark:bg-slate-800/80'
                              : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium">
                              {t.kinds[box.kind]} #{idx + 1}
                            </div>
                            <div className="text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                              {box.width} × {box.height} ·{' '}
                              {box.protected ? t.boxProtected : t.boxRedacted}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              aria-label={box.protected ? t.boxRedacted : t.boxProtected}
                              onClick={(e) => {
                                e.stopPropagation();
                                setBoxes((prev) =>
                                  prev.map((b) =>
                                    b.id === box.id ? { ...b, protected: !b.protected } : b
                                  )
                                );
                              }}
                              className="cursor-pointer rounded-md p-1.5 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700"
                            >
                              {box.protected ? (
                                <Eye className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <EyeOff className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              aria-label={t.deleteBox}
                              onClick={(e) => {
                                e.stopPropagation();
                                setBoxes((prev) => prev.filter((b) => b.id !== box.id));
                                if (selectedBoxId === box.id) setSelectedBoxId(null);
                              }}
                              className="cursor-pointer rounded-md p-1.5 text-rose-600 hover:bg-rose-100 dark:text-rose-400 dark:hover:bg-rose-950/60"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}

            {activeTab === 'style' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold">{t.styleHeading}</h3>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(['black-bar', 'solid', 'blur', 'pixelate', 'emoji'] as RedactionStyle[]).map(
                      (styleKey) => (
                        <button
                          key={styleKey}
                          type="button"
                          onClick={() => setSettings((s) => ({ ...s, style: styleKey }))}
                          className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2.5 text-start text-xs font-medium transition ${
                            settings.style === styleKey
                              ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-400 dark:bg-emerald-500/20 dark:text-emerald-200'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <span>{t.styles[styleKey]}</span>
                        </button>
                      )
                    )}
                  </div>
                </div>

                {settings.style === 'blur' && (
                  <label className="block space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span>{t.blurRadius}</span>
                      <span className="tabular-nums">{settings.blurRadius}px</span>
                    </div>
                    <input
                      type="range"
                      min={6}
                      max={48}
                      value={settings.blurRadius}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, blurRadius: Number(e.target.value) }))
                      }
                      className="w-full accent-slate-900 dark:accent-emerald-400"
                    />
                  </label>
                )}

                {settings.style === 'pixelate' && (
                  <label className="block space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span>{t.pixelSize}</span>
                      <span className="tabular-nums">{settings.pixelSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={6}
                      max={42}
                      value={settings.pixelSize}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, pixelSize: Number(e.target.value) }))
                      }
                      className="w-full accent-slate-900 dark:accent-emerald-400"
                    />
                  </label>
                )}

                {settings.style === 'solid' && (
                  <label className="flex items-center justify-between text-xs">
                    <span>{t.solidColor}</span>
                    <input
                      type="color"
                      value={settings.solidColor}
                      onChange={(e) => setSettings((s) => ({ ...s, solidColor: e.target.value }))}
                      className="h-8 w-14 cursor-pointer rounded border border-slate-300 bg-transparent dark:border-slate-700"
                    />
                  </label>
                )}

                {settings.style === 'emoji' && (
                  <div className="space-y-2">
                    <span className="block text-xs">{t.emojiLabel}</span>
                    <div className="grid grid-cols-4 gap-2">
                      {EMOJI_PRESETS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => setSettings((s) => ({ ...s, emoji: em }))}
                          className={`cursor-pointer rounded-xl border py-2 text-lg transition ${
                            settings.emoji === em
                              ? 'border-slate-900 bg-slate-100 dark:border-emerald-400 dark:bg-slate-800'
                              : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <label className="block space-y-1.5 border-t border-slate-200 pt-4 text-xs dark:border-slate-800">
                  <div className="flex justify-between">
                    <span>{t.paddingLabel}</span>
                    <span className="tabular-nums">{settings.padPercent}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={25}
                    value={settings.padPercent}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, padPercent: Number(e.target.value) }))
                    }
                    className="w-full accent-slate-900 dark:accent-emerald-400"
                  />
                </label>
              </div>
            )}

            {activeTab === 'batch' && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Layers className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>{t.batchHeading}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t.batchLimitHint}
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => batchInputRef.current?.click()}
                    className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{t.batchPick}</span>
                  </button>
                  {batchFiles.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setBatchFiles([]);
                        setBatchDoneCount(null);
                      }}
                      className="cursor-pointer rounded-xl border border-rose-300 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900 dark:text-rose-300"
                    >
                      {t.batchClear}
                    </button>
                  )}
                </div>

                {batchFiles.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    {t.batchEmpty}
                  </p>
                ) : (
                  <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <p className="text-xs font-medium tabular-nums">
                      {t.batchReady(batchFiles.length)}
                    </p>
                    <ul className="max-h-40 space-y-1 overflow-y-auto text-[11px] text-slate-600 dark:text-slate-400">
                      {batchFiles.slice(0, 12).map((f, i) => (
                        <li key={`${f.name}-${i}`} className="truncate">
                          {i + 1}. {f.name}
                        </li>
                      ))}
                      {batchFiles.length > 12 && (
                        <li className="text-slate-500">+{batchFiles.length - 12}</li>
                      )}
                    </ul>
                  </div>
                )}

                {batchProgress && (
                  <div className="space-y-1.5">
                    <div className="text-xs tabular-nums">
                      {t.batchProcessing(batchProgress.done, batchProgress.total)}
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{
                          width: `${Math.round(
                            (batchProgress.done / Math.max(1, batchProgress.total)) * 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {batchDoneCount !== null && !batchProgress && (
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    ZIP ({batchDoneCount})
                  </p>
                )}

                <button
                  type="button"
                  disabled={batchFiles.length === 0 || Boolean(batchProgress)}
                  onClick={() => void handleRunBatchZip()}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                >
                  <Download className="h-4 w-4" />
                  <span>{t.batchRunZip}</span>
                </button>
              </div>
            )}

            {activeTab === 'export' && (
              <div className="space-y-4">
                <h3 className="text-xs font-semibold">{t.exportHeading}</h3>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <input
                    type="checkbox"
                    checked={settings.stripExifGps}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, stripExifGps: e.target.checked }))
                    }
                    className="mt-0.5 accent-slate-900 dark:accent-emerald-400"
                  />
                  <div className="space-y-0.5">
                    <span className="block text-xs font-medium">{t.stripExifLabel}</span>
                    {lastExifRemoved !== null && (
                      <span className="block text-[11px] text-emerald-700 dark:text-emerald-400">
                        {t.exifRemovedNote(lastExifRemoved)}
                      </span>
                    )}
                  </div>
                </label>

                <div className="grid grid-cols-3 gap-1.5">
                  {(['png', 'jpeg', 'webp'] as AnonymizerExportFormat[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setSettings((s) => ({ ...s, exportFormat: fmt }))}
                      className={`cursor-pointer rounded-lg border py-2 text-xs font-semibold uppercase transition ${
                        settings.exportFormat === fmt
                          ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-400 dark:bg-emerald-500/20 dark:text-emerald-200'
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
                      <span className="tabular-nums">{Math.round(settings.exportQuality * 100)}%</span>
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
                      className="w-full accent-slate-900 dark:accent-emerald-400"
                    />
                  </label>
                )}

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleDownloadRedacted()}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                  >
                    <Download className="h-4 w-4" />
                    <span>{t.downloadImage}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadComparison()}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                    <span>{t.downloadCompare}</span>
                  </button>
                </div>

                <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                  <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {t.reportPrivacyNote}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadReportJson}
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <FileJson className="h-3.5 w-3.5" />
                      <span>{t.downloadReportJson}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadReportHtml}
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>{t.downloadReportHtml}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};

export default FacePlateAnonymizerWorkbench;
