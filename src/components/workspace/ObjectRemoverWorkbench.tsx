import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Brush,
  Download,
  Eraser,
  Lasso,
  Loader2,
  Redo2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  SplitSquareHorizontal,
  Trash2,
  Undo2,
  Upload,
  Wand2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { ZoomPanViewport } from './ZoomPanViewport.tsx';
import { OBJECT_REMOVER_UI } from '../../i18n/stageI9Strings.ts';
import {
  findMaskBounds,
  generateObjectRemoverDemoDataUrl,
  runLocalInpainting,
  type InpaintQualityMode,
  type InpaintResultStats,
  type SelectionToolMode,
} from '../../lib/objectRemoverEngine.ts';
import { CompareDividerOverlay } from './BeforeAfterCompare.tsx';

type ExportFormat = 'png' | 'jpeg' | 'webp';

const MAX_WORK_DIM = 1800;

export function ObjectRemoverWorkbench() {
  const { lang, pendingDroppedFile, consumePendingDroppedFile } = useApp();
  const ui = OBJECT_REMOVER_UI[lang] ?? OBJECT_REMOVER_UI.en;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const origCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskRef = useRef<Uint8Array | null>(null);
  const historyRef = useRef<Uint8Array[]>([]);
  const historyIndexRef = useRef<number>(-1);
  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const rectStartRef = useRef<{ x: number; y: number } | null>(null);
  const lassoPtsRef = useRef<Array<{ x: number; y: number }>>([]);
  const ownedUrlsRef = useRef<string[]>([]);

  const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);
  const [fileName, setFileName] = useState('cleaned-image');
  const [toolMode, setToolMode] = useState<SelectionToolMode>('brush');
  const [brushSize, setBrushSize] = useState(34);
  const [expandPx, setExpandPx] = useState(3);
  const [featherPx, setFeatherPx] = useState(4);
  const [qualityMode, setQualityMode] = useState<InpaintQualityMode>('balanced');
  const [aiPrompt, setAiPrompt] = useState('');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('png');
  const [exportQuality, setExportQuality] = useState(92);

  const [hasMask, setHasMask] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sampleHintActive, setSampleHintActive] = useState(false);
  const [lastStats, setLastStats] = useState<InpaintResultStats | null>(null);
  const [hasResult, setHasResult] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [comparePercent, setComparePercent] = useState(50);
  const [origDataUrl, setOrigDataUrl] = useState<string | null>(null);
  const [resultDataUrl, setResultDataUrl] = useState<string | null>(null);
  const [cursorInfo, setCursorInfo] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  });
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  useEffect(() => {
    return () => {
      for (const u of ownedUrlsRef.current) URL.revokeObjectURL(u);
      ownedUrlsRef.current = [];
    };
  }, []);

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(historyIndexRef.current > 0);
    setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
    const mask = maskRef.current;
    if (!mask) {
      setHasMask(false);
      return;
    }
    let any = false;
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] > 127) {
        any = true;
        break;
      }
    }
    setHasMask(any);
  }, []);

  const renderOverlay = useCallback(
    (previewRect?: { x0: number; y0: number; x1: number; y1: number } | null, lassoPts?: Array<{ x: number; y: number }>) => {
      const overlay = overlayCanvasRef.current;
      const mask = maskRef.current;
      if (!overlay || !imgDims) return;
      if (overlay.width !== imgDims.w || overlay.height !== imgDims.h) {
        overlay.width = imgDims.w;
        overlay.height = imgDims.h;
      }
      const ctx = overlay.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, imgDims.w, imgDims.h);

      if (mask && !compareMode) {
        const imgData = ctx.createImageData(imgDims.w, imgDims.h);
        const px = imgData.data;
        for (let i = 0; i < mask.length; i++) {
          if (mask[i] > 127) {
            const p = i * 4;
            px[p] = 236;
            px[p + 1] = 72;
            px[p + 2] = 153;
            px[p + 3] = 128;
          }
        }
        ctx.putImageData(imgData, 0, 0);
      }

      if (previewRect) {
        const rx = Math.min(previewRect.x0, previewRect.x1);
        const ry = Math.min(previewRect.y0, previewRect.y1);
        const rw = Math.abs(previewRect.x1 - previewRect.x0);
        const rh = Math.abs(previewRect.y1 - previewRect.y0);
        ctx.fillStyle = 'rgba(236, 72, 153, 0.32)';
        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = Math.max(2, Math.round(Math.max(imgDims.w, imgDims.h) / 360));
        ctx.setLineDash([8, 6]);
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.setLineDash([]);
      }

      if (lassoPts && lassoPts.length > 1) {
        ctx.beginPath();
        ctx.moveTo(lassoPts[0].x, lassoPts[0].y);
        for (let i = 1; i < lassoPts.length; i++) ctx.lineTo(lassoPts[i].x, lassoPts[i].y);
        ctx.closePath();
        ctx.fillStyle = 'rgba(236, 72, 153, 0.32)';
        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = Math.max(2, Math.round(Math.max(imgDims.w, imgDims.h) / 360));
        ctx.fill();
        ctx.stroke();
      }
    },
    [imgDims, compareMode]
  );

  const pushMaskSnapshot = useCallback(() => {
    const mask = maskRef.current;
    if (!mask) return;
    const next = historyRef.current.slice(0, historyIndexRef.current + 1);
    next.push(mask.slice());
    if (next.length > 20) next.shift();
    historyRef.current = next;
    historyIndexRef.current = next.length - 1;
    syncHistoryFlags();
  }, [syncHistoryFlags]);

  const paintBaseToDisplay = useCallback(() => {
    const base = baseCanvasRef.current;
    const display = displayCanvasRef.current;
    if (!base || !display) return;
    if (display.width !== base.width || display.height !== base.height) {
      display.width = base.width;
      display.height = base.height;
    }
    const ctx = display.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, display.width, display.height);
      ctx.drawImage(base, 0, 0);
    }
  }, []);

  const loadImageSrc = useCallback(
    (src: string, name: string, initialRect?: { x: number; y: number; w: number; h: number }) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, MAX_WORK_DIM / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

        const base = document.createElement('canvas');
        base.width = w;
        base.height = h;
        const bctx = base.getContext('2d')!;
        bctx.drawImage(img, 0, 0, w, h);
        baseCanvasRef.current = base;

        const orig = document.createElement('canvas');
        orig.width = w;
        orig.height = h;
        orig.getContext('2d')!.drawImage(base, 0, 0);
        origCanvasRef.current = orig;

        const mask = new Uint8Array(w * h);
        if (initialRect) {
          const x0 = Math.max(0, Math.round(initialRect.x * scale));
          const y0 = Math.max(0, Math.round(initialRect.y * scale));
          const x1 = Math.min(w - 1, Math.round((initialRect.x + initialRect.w) * scale));
          const y1 = Math.min(h - 1, Math.round((initialRect.y + initialRect.h) * scale));
          for (let y = y0; y <= y1; y++) {
            const row = y * w;
            for (let x = x0; x <= x1; x++) mask[row + x] = 255;
          }
        }
        maskRef.current = mask;
        historyRef.current = [mask.slice()];
        historyIndexRef.current = 0;

        setImgDims({ w, h });
        setFileName(name.replace(/\.[^.]+$/, '') || 'cleaned-image');
        setOrigDataUrl(orig.toDataURL('image/png'));
        setResultDataUrl(null);
        setHasResult(false);
        setCompareMode(false);
        setLastStats(null);
        setErrorMsg(null);
        setSampleHintActive(Boolean(initialRect));
        syncHistoryFlags();
      };
      img.onerror = () => {
        setErrorMsg(ui.uploadSub);
      };
      img.src = src;
    },
    [syncHistoryFlags, ui.uploadSub]
  );

  useEffect(() => {
    if (!imgDims) return;
    paintBaseToDisplay();
    renderOverlay();
  }, [imgDims, paintBaseToDisplay, renderOverlay]);

  useEffect(() => {
    if (pendingDroppedFile && pendingDroppedFile.type.startsWith('image/')) {
      const f = consumePendingDroppedFile();
      if (f) {
        const u = URL.createObjectURL(f);
        ownedUrlsRef.current.push(u);
        loadImageSrc(u, f.name);
      }
    }
  }, [pendingDroppedFile, consumePendingDroppedFile, loadImageSrc]);

  const handleFile = useCallback(
    (file: File | null | undefined) => {
      if (!file || !file.type.startsWith('image/')) return;
      const u = URL.createObjectURL(file);
      ownedUrlsRef.current.push(u);
      loadImageSrc(u, file.name);
    },
    [loadImageSrc]
  );

  const handleLoadDemo = () => {
    const demo = generateObjectRemoverDemoDataUrl();
    loadImageSrc(demo.dataUrl, 'beach-demo', demo.hintRect);
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = overlayCanvasRef.current;
    if (!canvas || !imgDims) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = imgDims.w / Math.max(1, rect.width);
    const scaleY = imgDims.h / Math.max(1, rect.height);
    return {
      x: Math.max(0, Math.min(imgDims.w - 1, (e.clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(imgDims.h - 1, (e.clientY - rect.top) * scaleY)),
    };
  };

  const stampBrushLine = (x0: number, y0: number, x1: number, y1: number, value: number) => {
    const mask = maskRef.current;
    if (!mask || !imgDims) return;
    const radius = Math.max(2, brushSize / 2);
    const r2 = radius * radius;
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.ceil(dist / Math.max(1, radius * 0.35)));

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      const minX = Math.max(0, Math.floor(cx - radius));
      const maxX = Math.min(imgDims.w - 1, Math.ceil(cx + radius));
      const minY = Math.max(0, Math.floor(cy - radius));
      const maxY = Math.min(imgDims.h - 1, Math.ceil(cy + radius));
      for (let y = minY; y <= maxY; y++) {
        const dy = y - cy;
        const row = y * imgDims.w;
        for (let x = minX; x <= maxX; x++) {
          const dx = x - cx;
          if (dx * dx + dy * dy <= r2) {
            mask[row + x] = value;
          }
        }
      }
    }
  };

  const fillPolygonMask = (pts: Array<{ x: number; y: number }>) => {
    const mask = maskRef.current;
    if (!mask || !imgDims || pts.length < 3) return;
    const off = document.createElement('canvas');
    off.width = imgDims.w;
    off.height = imgDims.h;
    const ctx = off.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();
    const px = ctx.getImageData(0, 0, imgDims.w, imgDims.h).data;
    for (let i = 0; i < mask.length; i++) {
      if (px[i * 4 + 3] > 127) mask[i] = 255;
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!imgDims || compareMode || isProcessing) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    isDrawingRef.current = true;
    setErrorMsg(null);
    setSampleHintActive(false);

    if (toolMode === 'brush' || toolMode === 'erase') {
      lastPtRef.current = pt;
      stampBrushLine(pt.x, pt.y, pt.x, pt.y, toolMode === 'erase' ? 0 : 255);
      renderOverlay();
    } else if (toolMode === 'rect') {
      rectStartRef.current = pt;
      renderOverlay({ x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y });
    } else if (toolMode === 'lasso') {
      lassoPtsRef.current = [pt];
      renderOverlay(null, lassoPtsRef.current);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = overlayCanvasRef.current;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      setCursorInfo({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        visible: true,
      });
    }
    if (!isDrawingRef.current || !imgDims || compareMode) return;
    const pt = getCanvasPoint(e);

    if ((toolMode === 'brush' || toolMode === 'erase') && lastPtRef.current) {
      stampBrushLine(lastPtRef.current.x, lastPtRef.current.y, pt.x, pt.y, toolMode === 'erase' ? 0 : 255);
      lastPtRef.current = pt;
      renderOverlay();
    } else if (toolMode === 'rect' && rectStartRef.current) {
      renderOverlay({
        x0: rectStartRef.current.x,
        y0: rectStartRef.current.y,
        x1: pt.x,
        y1: pt.y,
      });
    } else if (toolMode === 'lasso') {
      const last = lassoPtsRef.current[lassoPtsRef.current.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 4) {
        lassoPtsRef.current.push(pt);
        renderOverlay(null, lassoPtsRef.current);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !imgDims) return;
    isDrawingRef.current = false;
    const pt = getCanvasPoint(e);
    const mask = maskRef.current;

    if (toolMode === 'rect' && rectStartRef.current && mask) {
      const x0 = Math.max(0, Math.floor(Math.min(rectStartRef.current.x, pt.x)));
      const y0 = Math.max(0, Math.floor(Math.min(rectStartRef.current.y, pt.y)));
      const x1 = Math.min(imgDims.w - 1, Math.ceil(Math.max(rectStartRef.current.x, pt.x)));
      const y1 = Math.min(imgDims.h - 1, Math.ceil(Math.max(rectStartRef.current.y, pt.y)));
      for (let y = y0; y <= y1; y++) {
        const row = y * imgDims.w;
        for (let x = x0; x <= x1; x++) mask[row + x] = 255;
      }
      rectStartRef.current = null;
      pushMaskSnapshot();
      renderOverlay();
    } else if (toolMode === 'lasso') {
      fillPolygonMask(lassoPtsRef.current);
      lassoPtsRef.current = [];
      pushMaskSnapshot();
      renderOverlay();
    } else if (toolMode === 'brush' || toolMode === 'erase') {
      lastPtRef.current = null;
      pushMaskSnapshot();
      renderOverlay();
    }
  };

  const handleUndo = () => {
    if (historyIndexRef.current <= 0) return;
    historyIndexRef.current -= 1;
    maskRef.current = historyRef.current[historyIndexRef.current].slice();
    syncHistoryFlags();
    renderOverlay();
  };

  const handleRedo = () => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    historyIndexRef.current += 1;
    maskRef.current = historyRef.current[historyIndexRef.current].slice();
    syncHistoryFlags();
    renderOverlay();
  };

  const handleClearMask = () => {
    if (!maskRef.current || !imgDims) return;
    maskRef.current = new Uint8Array(imgDims.w * imgDims.h);
    pushMaskSnapshot();
    renderOverlay();
  };

  const handleRestoreOriginal = () => {
    const orig = origCanvasRef.current;
    const base = baseCanvasRef.current;
    if (!orig || !base || !imgDims) return;
    base.getContext('2d')!.drawImage(orig, 0, 0);
    paintBaseToDisplay();
    maskRef.current = new Uint8Array(imgDims.w * imgDims.h);
    historyRef.current = [maskRef.current.slice()];
    historyIndexRef.current = 0;
    setResultDataUrl(null);
    setHasResult(false);
    setCompareMode(false);
    setLastStats(null);
    setErrorMsg(null);
    syncHistoryFlags();
    renderOverlay();
  };

  const handleRunLocal = () => {
    const base = baseCanvasRef.current;
    const mask = maskRef.current;
    if (!base || !mask || !imgDims) return;
    if (!findMaskBounds(mask, imgDims.w, imgDims.h)) {
      setErrorMsg(ui.noMaskError);
      return;
    }

    setIsProcessing(true);
    setProgressPct(5);
    setErrorMsg(null);
    setSampleHintActive(false);

    window.setTimeout(() => {
      try {
        const bctx = base.getContext('2d')!;
        const srcData = bctx.getImageData(0, 0, imgDims.w, imgDims.h);
        const result = runLocalInpainting(srcData, mask, {
          mode: qualityMode,
          expandPx,
          featherPx,
          onProgress: (p) => setProgressPct(p),
        });
        bctx.putImageData(result.imageData, 0, 0);
        paintBaseToDisplay();

        // Clear mask after applying so user can inspect cleanly or paint another object
        maskRef.current = new Uint8Array(imgDims.w * imgDims.h);
        historyRef.current = [maskRef.current.slice()];
        historyIndexRef.current = 0;
        syncHistoryFlags();
        renderOverlay();

        const dataUrl = base.toDataURL('image/png');
        setResultDataUrl(dataUrl);
        setHasResult(true);
        setLastStats(result.stats);
        setCompareMode(true);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Processing failed');
      } finally {
        setIsProcessing(false);
        setProgressPct(0);
      }
    }, 30);
  };

  const handleRunAi = async () => {
    const base = baseCanvasRef.current;
    const mask = maskRef.current;
    if (!base || !mask || !imgDims) return;
    if (!findMaskBounds(mask, imgDims.w, imgDims.h)) {
      setErrorMsg(ui.noMaskError);
      return;
    }

    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = imgDims.w;
      maskCanvas.height = imgDims.h;
      const mctx = maskCanvas.getContext('2d')!;
      const imgData = mctx.createImageData(imgDims.w, imgDims.h);
      for (let i = 0; i < mask.length; i++) {
        const v = mask[i] > 127 ? 255 : 0;
        const p = i * 4;
        imgData.data[p] = v;
        imgData.data[p + 1] = v;
        imgData.data[p + 2] = v;
        imgData.data[p + 3] = 255;
      }
      mctx.putImageData(imgData, 0, 0);

      const resp = await fetch('/api/images/inpaint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: base.toDataURL('image/png'),
          maskDataUrl: maskCanvas.toDataURL('image/png'),
          prompt: aiPrompt.trim(),
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(`${json.error || 'AI request failed'} — ${ui.aiFallbackHint}`);
      }
      if (json.imageDataUrl) {
        const aiImg = new Image();
        aiImg.onload = () => {
          base.getContext('2d')!.drawImage(aiImg, 0, 0, imgDims.w, imgDims.h);
          paintBaseToDisplay();
          maskRef.current = new Uint8Array(imgDims.w * imgDims.h);
          historyRef.current = [maskRef.current.slice()];
          historyIndexRef.current = 0;
          syncHistoryFlags();
          renderOverlay();
          setResultDataUrl(base.toDataURL('image/png'));
          setHasResult(true);
          setCompareMode(true);
        };
        aiImg.src = json.imageDataUrl;
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : ui.aiFallbackHint);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownload = () => {
    const base = baseCanvasRef.current;
    if (!base) return;
    const mime =
      exportFormat === 'jpeg' ? 'image/jpeg' : exportFormat === 'webp' ? 'image/webp' : 'image/png';
    const ext = exportFormat === 'jpeg' ? 'jpg' : exportFormat;
    const q = exportFormat === 'png' ? undefined : exportQuality / 100;

    let canvasToExport = base;
    if (exportFormat === 'jpeg') {
      const tmp = document.createElement('canvas');
      tmp.width = base.width;
      tmp.height = base.height;
      const tctx = tmp.getContext('2d')!;
      tctx.fillStyle = '#ffffff';
      tctx.fillRect(0, 0, tmp.width, tmp.height);
      tctx.drawImage(base, 0, 0);
      canvasToExport = tmp;
    }

    canvasToExport.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${fileName}-cleaned.${ext}`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      },
      mime,
      q
    );
  };

  const scaledCursorSize = useMemo(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas || !imgDims) return brushSize;
    const rect = canvas.getBoundingClientRect();
    return Math.max(8, brushSize * (rect.width / Math.max(1, imgDims.w)));
  }, [brushSize, imgDims]);

  if (!imgDims) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              {ui.badgeLocal}
            </span>
            <h2 className="mt-2 text-2xl font-bold text-[var(--text-primary)]">{ui.heading}</h2>
            <p className="mt-1 max-w-2xl text-sm text-[var(--text-secondary)]">{ui.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={handleLoadDemo}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--btn-primary)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--accent-text)] transition hover:bg-[var(--bg-elevated)]"
          >
            <Sparkles className="h-4 w-4" />
            {ui.sampleBtn}
          </button>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingFile(false);
            handleFile(e.dataTransfer.files?.[0]);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`flex min-h-[340px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
            isDraggingFile
              ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)]/5'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--btn-primary)]'
          }`}
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--bg-elevated)] text-[var(--accent-text)]">
            <Upload className="h-8 w-8" />
          </div>
          <p className="mt-4 text-lg font-bold text-[var(--text-primary)]">{ui.uploadPrompt}</p>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">{ui.uploadSub}</p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      {/* Left / Main Canvas Stage */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'brush', icon: Brush, label: ui.toolBrush },
                { id: 'rect', icon: Square, label: ui.toolRect },
                { id: 'lasso', icon: Lasso, label: ui.toolLasso },
                { id: 'erase', icon: Eraser, label: ui.toolErase },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = toolMode === item.id && !compareMode;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setCompareMode(false);
                    setToolMode(item.id);
                  }}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[var(--btn-primary)] text-white shadow-sm'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40"
              title={ui.undoBtn}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40"
              title={ui.redoBtn}
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleClearMask}
              disabled={!hasMask}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {ui.clearMaskBtn}
            </button>
            {hasResult && (
              <button
                type="button"
                onClick={() => setCompareMode((v) => !v)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  compareMode
                    ? 'bg-[var(--btn-primary)] text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                }`}
              >
                <SplitSquareHorizontal className="h-3.5 w-3.5" />
                {ui.compareToggle}
              </button>
            )}
          </div>
        </div>

        {sampleHintActive && (
          <div className="flex items-center gap-2 rounded-xl border border-pink-500/30 bg-pink-500/10 px-4 py-2.5 text-xs font-semibold text-pink-700 dark:text-pink-200">
            <Sparkles className="h-4 w-4 shrink-0" />
            {ui.sampleHint}
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Canvas Container with 60fps Pan & Zoom (safe for 1-finger brush/masking) */}
        <ZoomPanViewport
          className="rounded-2xl border border-[var(--border-subtle)] bg-[#0f172a]"
          contentClassName="p-3 pb-12"
          requireHandForSinglePointer={true}
        >
          <div
            ref={stageRef}
            className="relative mx-auto flex w-fit max-w-full items-center justify-center overflow-hidden rounded-xl"
          >
            {compareMode && origDataUrl && resultDataUrl ? (
              <div className="relative max-h-[68vh] select-none overflow-hidden">
                <img
                  src={resultDataUrl}
                  alt={ui.afterLabel}
                  className="block max-h-[68vh] max-w-full object-contain"
                />
                <div
                  className="pointer-events-none absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - comparePercent}% 0 0)` }}
                >
                  <img
                    src={origDataUrl}
                    alt={ui.beforeLabel}
                    className="block h-full w-full object-contain"
                  />
                </div>
                <CompareDividerOverlay
                  containerRef={stageRef}
                  percent={comparePercent}
                  onChange={setComparePercent}
                  originalLabel={ui.beforeLabel}
                  editedLabel={ui.afterLabel}
                />
              </div>
            ) : (
              <div className="relative inline-block max-w-full leading-none">
                <canvas
                  ref={displayCanvasRef}
                  className="block max-h-[68vh] max-w-full object-contain"
                />
                <canvas
                  ref={overlayCanvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={() => setCursorInfo((c) => ({ ...c, visible: false }))}
                  className="absolute inset-0 h-full w-full touch-none"
                  style={{ cursor: toolMode === 'brush' || toolMode === 'erase' ? 'none' : 'crosshair' }}
                />
                {(toolMode === 'brush' || toolMode === 'erase') && cursorInfo.visible && !compareMode && (
                  <div
                    className="pointer-events-none absolute z-20 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(236,72,153,0.95)]"
                    style={{
                      width: `${scaledCursorSize}px`,
                      height: `${scaledCursorSize}px`,
                      left: `${cursorInfo.x - scaledCursorSize / 2}px`,
                      top: `${cursorInfo.y - scaledCursorSize / 2}px`,
                    }}
                  />
                )}
              </div>
            )}

            {isProcessing && (
              <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 bg-black/60 text-white backdrop-blur-xs">
                <Loader2 className="h-8 w-8 animate-spin text-pink-400" />
                <span className="text-sm font-semibold">
                  {ui.processing} {progressPct > 0 ? `${progressPct}%` : ''}
                </span>
              </div>
            )}
          </div>
        </ZoomPanViewport>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <span>
            {imgDims.w}×{imgDims.h} px
            {lastStats ? ` · ${ui.statsRemoved(lastStats.coveragePct, lastStats.elapsedMs)}` : ''}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRestoreOriginal}
              disabled={!hasResult}
              className="inline-flex items-center gap-1 font-semibold hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {ui.resetAllBtn}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 font-semibold text-[var(--accent-text)] hover:underline"
            >
              <Upload className="h-3.5 w-3.5" />
              {ui.changeImage}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </div>
        </div>
      </div>

      {/* Right Control Panel */}
      <aside className="flex flex-col gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            {ui.badgeLocal}
          </span>
          <h3 className="mt-1 text-lg font-bold text-[var(--text-primary)]">{ui.heading}</h3>
        </div>

        {(toolMode === 'brush' || toolMode === 'erase') && (
          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs font-semibold text-[var(--text-primary)]">
              <span>{ui.brushSize}</span>
              <span>{brushSize} px</span>
            </div>
            <input
              type="range"
              min={8}
              max={140}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-full accent-[var(--btn-primary)]"
            />
          </label>
        )}

        <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
          <div className="text-xs font-bold text-[var(--text-primary)]">{ui.qualityLabel}</div>
          <div className="grid grid-cols-1 gap-1.5">
            {(
              [
                { id: 'fast', label: ui.modeFast },
                { id: 'balanced', label: ui.modeBalanced },
                { id: 'texture', label: ui.modeTexture },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setQualityMode(m.id)}
                className={`rounded-lg px-3 py-2 text-start text-xs font-semibold transition ${
                  qualityMode === m.id
                    ? 'bg-[var(--btn-primary)] text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <label className="block space-y-1 pt-1">
            <div className="flex justify-between text-xs text-[var(--text-secondary)]">
              <span>{ui.expandMask}</span>
              <span>{expandPx} px</span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              value={expandPx}
              onChange={(e) => setExpandPx(Number(e.target.value))}
              className="w-full accent-[var(--btn-primary)]"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-xs text-[var(--text-secondary)]">
              <span>{ui.featherEdge}</span>
              <span>{featherPx} px</span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              value={featherPx}
              onChange={(e) => setFeatherPx(Number(e.target.value))}
              className="w-full accent-[var(--btn-primary)]"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={handleRunLocal}
          disabled={isProcessing || !hasMask}
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl brand-gradient px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-45"
        >
          <Wand2 className="h-4 w-4" />
          {ui.runLocalBtn}
        </button>

        {/* Optional AI Enhance */}
        <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
          <input
            type="text"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder={ui.aiPromptPlaceholder}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--btn-primary)] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleRunAi}
            disabled={isProcessing || !hasMask}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--btn-primary)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-bold text-[var(--accent-text)] transition hover:bg-[var(--bg-elevated)] disabled:opacity-45"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {ui.runAiBtn}
          </button>
        </div>

        {/* Export Controls */}
        <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-primary)]">
            <span>{ui.exportFormat}</span>
            <div className="flex gap-1">
              {(['png', 'jpeg', 'webp'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setExportFormat(fmt)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold uppercase ${
                    exportFormat === fmt
                      ? 'bg-[var(--btn-primary)] text-white'
                      : 'border border-[var(--border-subtle)] text-[var(--text-primary)]'
                  }`}
                >
                  {fmt === 'jpeg' ? 'JPG' : fmt}
                </button>
              ))}
            </div>
          </div>

          {exportFormat !== 'png' && (
            <label className="block space-y-1">
              <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                <span>{ui.exportQuality}</span>
                <span>{exportQuality}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={100}
                value={exportQuality}
                onChange={(e) => setExportQuality(Number(e.target.value))}
                className="w-full accent-[var(--btn-primary)]"
              />
            </label>
          )}

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-emerald-700"
          >
            <Download className="h-4 w-4" />
            {ui.downloadBtn}
          </button>
        </div>

        <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">{ui.privacyNote}</p>
      </aside>
    </div>
  );
}
