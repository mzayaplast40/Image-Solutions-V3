import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Brush,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Crosshair,
  Download,
  Eraser,
  Lasso,
  Layers,
  Loader2,
  Minus,
  MousePointerClick,
  Plus,
  Redo2,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  SplitSquareHorizontal,
  Square,
  Stamp,
  Trash2,
  Undo2,
  Upload,
  Users,
  Wand2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { isRtlLanguage } from '../../i18n/languages.ts';
import { ZoomPanViewport } from './ZoomPanViewport.tsx';
import { OBJECT_REMOVER_PRO_UI, OBJECT_REMOVER_UI } from '../../i18n/stageI9Strings.ts';
import {
  findMaskBounds,
  generateObjectRemoverDemoDataUrl,
  runLocalInpainting,
  type InpaintQualityMode,
  type InpaintResultStats,
} from '../../lib/objectRemoverEngine.ts';
import { detectFacesHeuristic } from '../../lib/facePlateAnonymizer/anonymizerDetectCore.ts';
import { detectFacesViaNativeApi } from '../../lib/facePlateAnonymizer/anonymizerRenderer.ts';
import {
  LAMA_MODEL_SPEC,
  QUEUE_COLORS,
  type ClickPromptPoint,
  type ExecutionProvider,
  type HistoryEntry,
  type InpaintEngineTier,
  type ObjectExportFormat,
  type ProToolMode,
  type QueuedMaskObject,
  type SuggestedPersonBox,
} from '../../lib/objectRemoverPro/types.ts';
import {
  applyCloneStampDab,
  blendPatchWithGrainMatch,
  buildPersonMaskFromFaceBox,
  computeContextCropBounds,
  countMaskPixels,
  createCanvasThumbDataUrl,
  createMaskThumbDataUrl,
  findMaskBoundsStrict,
} from '../../lib/objectRemoverPro/patchMath.ts';
import {
  clearLamaModelCache,
  loadAndCacheLamaModel,
  probeLamaModel,
  type DownloadLamaProgress,
  type LamaModelProbe,
} from '../../lib/objectRemoverPro/modelLoader.ts';
import { LamaWorkerClient, SegmentWorkerClient } from '../../lib/objectRemoverPro/workerClients.ts';
import { LamaConsentModal } from './objectRemoverPro/LamaConsentModal.tsx';
import { ObjectQueuePanel } from './objectRemoverPro/ObjectQueuePanel.tsx';
import { HistoryStrip } from './objectRemoverPro/HistoryStrip.tsx';
import { PeopleSuggestBar } from './objectRemoverPro/PeopleSuggestBar.tsx';

const MAX_WORK_DIM = 1800;

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

interface RtlCompareOverlayProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  percent: number;
  onChange: (next: number) => void;
  isRtl: boolean;
  originalLabel: string;
  editedLabel: string;
  loupeEnabled: boolean;
  origSrc: string;
  afterSrc: string;
}

function RtlCompareOverlay({
  containerRef,
  percent,
  onChange,
  isRtl,
  originalLabel,
  editedLabel,
  loupeEnabled,
  origSrc,
  afterSrc,
}: RtlCompareOverlayProps) {
  const draggingRef = useRef(false);
  const [loupePos, setLoupePos] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const ratio = isRtl ? (rect.right - clientX) / rect.width : (clientX - rect.left) / rect.width;
      onChange(Math.max(0, Math.min(100, ratio * 100)));
    },
    [containerRef, isRtl, onChange]
  );

  const updateLoupe = useCallback(
    (clientX: number, clientY: number) => {
      if (!loupeEnabled) return;
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      setLoupePos({
        x: Math.max(0, Math.min(rect.width, clientX - rect.left)),
        y: Math.max(0, Math.min(rect.height, clientY - rect.top)),
        w: rect.width,
        h: rect.height,
      });
    },
    [containerRef, loupeEnabled]
  );

  const loupeRadius = 74;
  const loupeZoom = 3;

  return (
    <div
      className="absolute inset-0 z-20 cursor-ew-resize touch-none select-none"
      onPointerDown={(e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.stopPropagation();
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromClientX(e.clientX);
        updateLoupe(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) {
          e.stopPropagation();
          updateFromClientX(e.clientX);
        }
        if (loupeEnabled) updateLoupe(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
      onPointerLeave={() => {
        draggingRef.current = false;
        setLoupePos(null);
      }}
      role="slider"
      tabIndex={0}
      aria-label={`${originalLabel} / ${editedLabel}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 10 : 2;
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          onChange(Math.max(0, Math.min(100, percent + (isRtl ? -step : step))));
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onChange(Math.max(0, Math.min(100, percent + (isRtl ? step : -step))));
        }
      }}
    >
      <span className="pointer-events-none absolute top-2.5 start-2.5 rounded-md bg-black/65 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur-xs">
        {originalLabel}
      </span>
      <span className="pointer-events-none absolute top-2.5 end-2.5 rounded-md bg-pink-600/85 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur-xs">
        {editedLabel}
      </span>

      <div
        className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.65)]"
        style={
          isRtl
            ? { right: `${percent}%`, transform: 'translateX(50%)' }
            : { left: `${percent}%`, transform: 'translateX(-50%)' }
        }
      >
        <div className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#0f172a]/85 text-xs font-bold text-white shadow-lg">
          ↔
        </div>
      </div>

      {loupeEnabled && loupePos && (
        <div
          className="pointer-events-none absolute overflow-hidden rounded-full border-2 border-white shadow-2xl"
          style={{
            width: `${loupeRadius * 2}px`,
            height: `${loupeRadius * 2}px`,
            left: `${loupePos.x - loupeRadius}px`,
            top: `${loupePos.y - loupeRadius}px`,
          }}
        >
          <div
            className="absolute inset-0 bg-no-repeat"
            style={{
              backgroundImage: `url(${afterSrc})`,
              backgroundSize: `${loupePos.w * loupeZoom}px ${loupePos.h * loupeZoom}px`,
              backgroundPosition: `${loupeRadius - loupePos.x * loupeZoom}px ${loupeRadius - loupePos.y * loupeZoom}px`,
            }}
          />
          <div
            className="absolute inset-0 bg-no-repeat"
            style={{
              backgroundImage: `url(${origSrc})`,
              backgroundSize: `${loupePos.w * loupeZoom}px ${loupePos.h * loupeZoom}px`,
              backgroundPosition: `${loupeRadius - loupePos.x * loupeZoom}px ${loupeRadius - loupePos.y * loupeZoom}px`,
              clipPath: isRtl ? 'inset(0 0 0 50%)' : 'inset(0 50% 0 0)',
            }}
          />
          <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-white/90" />
        </div>
      )}
    </div>
  );
}

export function ObjectRemoverWorkbench() {
  const { lang, pendingDroppedFile, consumePendingDroppedFile } = useApp();
  const isRtl = isRtlLanguage(lang);
  const ui = OBJECT_REMOVER_UI[lang] ?? OBJECT_REMOVER_UI.en;
  const pro = OBJECT_REMOVER_PRO_UI[lang] ?? OBJECT_REMOVER_PRO_UI.en;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const origCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fullOrigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskRef = useRef<Uint8Array | null>(null);
  const maskHistoryRef = useRef<Uint8Array[]>([]);
  const maskHistoryIdxRef = useRef<number>(-1);
  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const rectStartRef = useRef<{ x: number; y: number } | null>(null);
  const lassoPtsRef = useRef<Array<{ x: number; y: number }>>([]);
  const cloneAnchorRef = useRef<{ x: number; y: number } | null>(null);
  const cloneStartDstRef = useRef<{ x: number; y: number } | null>(null);
  const cloneBufRef = useRef<ImageData | null>(null);
  const ownedUrlsRef = useRef<string[]>([]);
  const lamaClientRef = useRef<LamaWorkerClient | null>(null);
  const segClientRef = useRef<SegmentWorkerClient | null>(null);
  const activeReqIdRef = useRef<number>(-1);
  const downloadAbortRef = useRef<AbortController | null>(null);

  const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);
  const [origNaturalDims, setOrigNaturalDims] = useState<{ w: number; h: number } | null>(null);
  const [fileName, setFileName] = useState('cleaned-image');
  const [engineTier, setEngineTier] = useState<InpaintEngineTier>('quick');
  const [toolMode, setToolMode] = useState<ProToolMode>('brush');
  const [brushSize, setBrushSize] = useState(34);
  const [expandPx, setExpandPx] = useState(3);
  const [featherPx, setFeatherPx] = useState(5);
  const [qualityMode, setQualityMode] = useState<InpaintQualityMode>('balanced');
  const [grainMatch, setGrainMatch] = useState(true);
  const [exportFormat, setExportFormat] = useState<ObjectExportFormat>('png');
  const [exportQuality, setExportQuality] = useState(92);

  // Smart click-to-select state
  const [promptPolarity, setPromptPolarity] = useState<1 | 0>(1);
  const [promptPoints, setPromptPoints] = useState<ClickPromptPoint[]>([]);
  const [segTolerance, setSegTolerance] = useState(36);
  const [isSegmenting, setIsSegmenting] = useState(false);

  // Clone/heal brush state
  const [pickingCloneSrc, setPickingCloneSrc] = useState(false);
  const [cloneHealMode, setCloneHealMode] = useState(true);
  const [cloneHardness, setCloneHardness] = useState(45);
  const [cloneAnchorUi, setCloneAnchorUi] = useState<{ x: number; y: number } | null>(null);

  // Multi-object queue & people suggest state
  const [queue, setQueue] = useState<QueuedMaskObject[]>([]);
  const [suggestedPeople, setSuggestedPeople] = useState<SuggestedPersonBox[]>([]);
  const [suggestNoneFound, setSuggestNoneFound] = useState(false);
  const [isSuggesting, setIsSuggesting] = useState(false);

  // Unlimited visual image history strip
  const [imageHistory, setImageHistory] = useState<HistoryEntry[]>([]);
  const [imageHistoryIdx, setImageHistoryIdx] = useState(-1);

  const [hasMask, setHasMask] = useState(false);
  const [canUndoMask, setCanUndoMask] = useState(false);
  const [canRedoMask, setCanRedoMask] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [copiedOk, setCopiedOk] = useState(false);
  const [sampleHintActive, setSampleHintActive] = useState(false);
  const [lastStats, setLastStats] = useState<InpaintResultStats | null>(null);
  const [hasResult, setHasResult] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [comparePercent, setComparePercent] = useState(50);
  const [loupeEnabled, setLoupeEnabled] = useState(false);
  const [origDataUrl, setOrigDataUrl] = useState<string | null>(null);
  const [resultDataUrl, setResultDataUrl] = useState<string | null>(null);
  const [cursorInfo, setCursorInfo] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  });
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // LaMa model & consent state
  const [lamaProbe, setLamaProbe] = useState<LamaModelProbe | null>(null);
  const [provider, setProvider] = useState<ExecutionProvider>('cpu');
  const [consentOpen, setConsentOpen] = useState(false);
  const [consentStatus, setConsentStatus] = useState<'idle' | 'downloading' | 'initializing' | 'missing' | 'error'>(
    'idle'
  );
  const [consentProgress, setConsentProgress] = useState<DownloadLamaProgress | null>(null);
  const [consentError, setConsentError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void probeLamaModel().then((p) => {
      if (active) setLamaProbe(p);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      downloadAbortRef.current?.abort();
      lamaClientRef.current?.dispose();
      lamaClientRef.current = null;
      segClientRef.current?.dispose();
      segClientRef.current = null;
      for (const u of ownedUrlsRef.current) URL.revokeObjectURL(u);
      ownedUrlsRef.current = [];
    };
  }, []);

  const syncMaskFlags = useCallback(() => {
    setCanUndoMask(maskHistoryIdxRef.current > 0);
    setCanRedoMask(maskHistoryIdxRef.current < maskHistoryRef.current.length - 1);
    const mask = maskRef.current;
    if (!mask) {
      setHasMask(false);
      return;
    }
    let found = false;
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] > 127) {
        found = true;
        break;
      }
    }
    setHasMask(found);
  }, []);

  const renderOverlay = useCallback(
    (
      previewRect?: { x0: number; y0: number; x1: number; y1: number } | null,
      lassoPts?: Array<{ x: number; y: number }>
    ) => {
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

      if (!compareMode) {
        const imgData = ctx.createImageData(imgDims.w, imgDims.h);
        const px = imgData.data;

        // Paint queued masks in distinct colors
        for (const item of queue) {
          const hex = item.color;
          const r = parseInt(hex.slice(1, 3), 16);
          const g = parseInt(hex.slice(3, 5), 16);
          const b = parseInt(hex.slice(5, 7), 16);
          const m = item.mask;
          for (let i = 0; i < m.length; i++) {
            if (m[i] > 127) {
              const p = i * 4;
              px[p] = r;
              px[p + 1] = g;
              px[p + 2] = b;
              px[p + 3] = 110;
            }
          }
        }

        // Paint active mask in signature pink
        if (mask) {
          for (let i = 0; i < mask.length; i++) {
            if (mask[i] > 127) {
              const p = i * 4;
              px[p] = 236;
              px[p + 1] = 72;
              px[p + 2] = 153;
              px[p + 3] = 135;
            }
          }
        }
        ctx.putImageData(imgData, 0, 0);

        // Suggested people preview boxes
        for (const s of suggestedPeople) {
          ctx.save();
          ctx.strokeStyle = s.selected ? '#8b5cf6' : 'rgba(255,255,255,0.75)';
          ctx.lineWidth = Math.max(2, Math.round(Math.max(imgDims.w, imgDims.h) / 380));
          ctx.setLineDash([7, 5]);
          ctx.strokeRect(s.x, s.y, s.width, s.height);
          ctx.restore();
        }

        // Smart-select +/- prompt dots
        const pinR = Math.max(6, Math.round(Math.max(imgDims.w, imgDims.h) / 140));
        for (const pt of promptPoints) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pinR, 0, Math.PI * 2);
          ctx.fillStyle = pt.label === 1 ? '#10b981' : '#ef4444';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.font = `bold ${Math.max(10, Math.round(pinR * 1.4))}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(pt.label === 1 ? '+' : '−', pt.x, pt.y + 0.5);
          ctx.restore();
        }

        // Clone source anchor crosshair
        if (toolMode === 'clone' && cloneAnchorUi) {
          const cr = Math.max(8, Math.round(Math.max(imgDims.w, imgDims.h) / 110));
          ctx.save();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cloneAnchorUi.x, cloneAnchorUi.y, cr, 0, Math.PI * 2);
          ctx.moveTo(cloneAnchorUi.x - cr * 1.5, cloneAnchorUi.y);
          ctx.lineTo(cloneAnchorUi.x + cr * 1.5, cloneAnchorUi.y);
          ctx.moveTo(cloneAnchorUi.x, cloneAnchorUi.y - cr * 1.5);
          ctx.lineTo(cloneAnchorUi.x, cloneAnchorUi.y + cr * 1.5);
          ctx.stroke();
          ctx.restore();
        }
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
    [imgDims, compareMode, queue, suggestedPeople, promptPoints, toolMode, cloneAnchorUi]
  );

  const pushMaskSnapshot = useCallback(() => {
    const mask = maskRef.current;
    if (!mask) return;
    const next = maskHistoryRef.current.slice(0, maskHistoryIdxRef.current + 1);
    next.push(mask.slice());
    maskHistoryRef.current = next;
    maskHistoryIdxRef.current = next.length - 1;
    syncMaskFlags();
  }, [syncMaskFlags]);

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

  const pushImageHistory = useCallback(
    (label: string, kind: HistoryEntry['kind']) => {
      const base = baseCanvasRef.current;
      if (!base) return;
      const bctx = base.getContext('2d')!;
      const snap = bctx.getImageData(0, 0, base.width, base.height);
      const entry: HistoryEntry = {
        id: makeId('hist'),
        label,
        imageData: snap,
        thumbUrl: createCanvasThumbDataUrl(base, 72),
        kind,
        timestamp: Date.now(),
      };
      setImageHistory((prev) => {
        const sliced = prev.slice(0, imageHistoryIdx + 1);
        const updated = [...sliced, entry];
        setImageHistoryIdx(updated.length - 1);
        return updated;
      });
    },
    [imageHistoryIdx]
  );

  const loadImageSrc = useCallback(
    (src: string, name: string, initialRect?: { x: number; y: number; w: number; h: number }) => {
      const img = new Image();
      img.onload = () => {
        const natW = img.naturalWidth || 1;
        const natH = img.naturalHeight || 1;
        const fullOrig = document.createElement('canvas');
        fullOrig.width = natW;
        fullOrig.height = natH;
        fullOrig.getContext('2d')!.drawImage(img, 0, 0, natW, natH);
        fullOrigCanvasRef.current = fullOrig;
        setOrigNaturalDims({ w: natW, h: natH });

        const scale = Math.min(1, MAX_WORK_DIM / Math.max(natW, natH));
        const w = Math.max(1, Math.round(natW * scale));
        const h = Math.max(1, Math.round(natH * scale));

        const base = document.createElement('canvas');
        base.width = w;
        base.height = h;
        base.getContext('2d')!.drawImage(img, 0, 0, w, h);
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
        maskHistoryRef.current = [mask.slice()];
        maskHistoryIdxRef.current = 0;

        const initialSnap = base.getContext('2d')!.getImageData(0, 0, w, h);
        const initialEntry: HistoryEntry = {
          id: makeId('hist'),
          label: pro.historyInitial,
          imageData: initialSnap,
          thumbUrl: createCanvasThumbDataUrl(base, 72),
          kind: 'initial',
          timestamp: Date.now(),
        };

        setImgDims({ w, h });
        setFileName(name.replace(/\.[^.]+$/, '') || 'cleaned-image');
        setOrigDataUrl(orig.toDataURL('image/png'));
        setResultDataUrl(null);
        setHasResult(false);
        setCompareMode(false);
        setLastStats(null);
        setErrorMsg(null);
        setInfoNotice(null);
        setPromptPoints([]);
        setQueue([]);
        setSuggestedPeople([]);
        setSuggestNoneFound(false);
        setCloneAnchorUi(null);
        cloneAnchorRef.current = null;
        setImageHistory([initialEntry]);
        setImageHistoryIdx(0);
        setSampleHintActive(Boolean(initialRect));
        syncMaskFlags();
      };
      img.onerror = () => setErrorMsg(ui.uploadSub);
      img.src = src;
    },
    [pro.historyInitial, syncMaskFlags, ui.uploadSub]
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

  const runSmartSegmentation = useCallback(
    async (points: ClickPromptPoint[], tol = segTolerance) => {
      const base = baseCanvasRef.current;
      if (!base || !imgDims) return;
      if (points.length === 0) return;

      if (!segClientRef.current) segClientRef.current = new SegmentWorkerClient();
      setIsSegmenting(true);
      setErrorMsg(null);
      try {
        const rgba = base.getContext('2d')!.getImageData(0, 0, imgDims.w, imgDims.h).data;
        const res = await segClientRef.current.segment(rgba, imgDims.w, imgDims.h, points, tol);
        maskRef.current = res.mask;
        pushMaskSnapshot();
        renderOverlay();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Segmentation failed.');
      } finally {
        setIsSegmenting(false);
      }
    },
    [imgDims, segTolerance, pushMaskSnapshot, renderOverlay]
  );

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
          if (dx * dx + dy * dy <= r2) mask[row + x] = value;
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
    off.width = 0;
    off.height = 0;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!imgDims || compareMode || isProcessing) return;
    const pt = getCanvasPoint(e);
    setErrorMsg(null);
    setInfoNotice(null);
    setSampleHintActive(false);

    // Smart Click-to-Select (+/- refinement)
    if (toolMode === 'smart-select') {
      const label: 1 | 0 = e.shiftKey ? 0 : promptPolarity;
      const nextPts = [...promptPoints, { x: pt.x, y: pt.y, label }];
      setPromptPoints(nextPts);
      void runSmartSegmentation(nextPts);
      return;
    }

    // Clone / Heal brush source picking
    if (toolMode === 'clone' && (e.altKey || pickingCloneSrc || !cloneAnchorRef.current)) {
      cloneAnchorRef.current = pt;
      setCloneAnchorUi(pt);
      setPickingCloneSrc(false);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;

    if (toolMode === 'clone' && cloneAnchorRef.current) {
      const base = baseCanvasRef.current;
      if (!base) return;
      cloneStartDstRef.current = pt;
      const bctx = base.getContext('2d')!;
      const imgData = bctx.getImageData(0, 0, imgDims.w, imgDims.h);
      applyCloneStampDab(
        imgData.data,
        imgDims.w,
        imgDims.h,
        pt.x,
        pt.y,
        cloneAnchorRef.current.x,
        cloneAnchorRef.current.y,
        brushSize / 2,
        cloneHardness / 100,
        cloneHealMode
      );
      cloneBufRef.current = imgData;
      bctx.putImageData(imgData, 0, 0);
      paintBaseToDisplay();
      return;
    }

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
      setCursorInfo({ x: e.clientX - rect.left, y: e.clientY - rect.top, visible: true });
    }
    if (!isDrawingRef.current || !imgDims || compareMode) return;
    const pt = getCanvasPoint(e);

    if (toolMode === 'clone' && cloneAnchorRef.current && cloneStartDstRef.current && cloneBufRef.current) {
      const dx = pt.x - cloneStartDstRef.current.x;
      const dy = pt.y - cloneStartDstRef.current.y;
      applyCloneStampDab(
        cloneBufRef.current.data,
        imgDims.w,
        imgDims.h,
        pt.x,
        pt.y,
        cloneAnchorRef.current.x + dx,
        cloneAnchorRef.current.y + dy,
        brushSize / 2,
        cloneHardness / 100,
        cloneHealMode
      );
      const base = baseCanvasRef.current;
      if (base) {
        base.getContext('2d')!.putImageData(cloneBufRef.current, 0, 0);
        paintBaseToDisplay();
      }
      return;
    }

    if ((toolMode === 'brush' || toolMode === 'erase') && lastPtRef.current) {
      stampBrushLine(lastPtRef.current.x, lastPtRef.current.y, pt.x, pt.y, toolMode === 'erase' ? 0 : 255);
      lastPtRef.current = pt;
      renderOverlay();
    } else if (toolMode === 'rect' && rectStartRef.current) {
      renderOverlay({ x0: rectStartRef.current.x, y0: rectStartRef.current.y, x1: pt.x, y1: pt.y });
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

    if (toolMode === 'clone') {
      cloneStartDstRef.current = null;
      cloneBufRef.current = null;
      const base = baseCanvasRef.current;
      if (base) {
        setResultDataUrl(base.toDataURL('image/png'));
        setHasResult(true);
        pushImageHistory(pro.historyClone, 'clone');
      }
      return;
    }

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
    if (canUndoMask) {
      maskHistoryIdxRef.current -= 1;
      maskRef.current = maskHistoryRef.current[maskHistoryIdxRef.current].slice();
      syncMaskFlags();
      renderOverlay();
    } else if (imageHistoryIdx > 0) {
      jumpToImageHistory(imageHistoryIdx - 1);
    }
  };

  const handleRedo = () => {
    if (canRedoMask) {
      maskHistoryIdxRef.current += 1;
      maskRef.current = maskHistoryRef.current[maskHistoryIdxRef.current].slice();
      syncMaskFlags();
      renderOverlay();
    } else if (imageHistoryIdx < imageHistory.length - 1) {
      jumpToImageHistory(imageHistoryIdx + 1);
    }
  };

  const jumpToImageHistory = (index: number) => {
    const entry = imageHistory[index];
    const base = baseCanvasRef.current;
    if (!entry || !base || !imgDims) return;
    base.getContext('2d')!.putImageData(entry.imageData, 0, 0);
    paintBaseToDisplay();
    setImageHistoryIdx(index);
    setResultDataUrl(index === 0 ? null : base.toDataURL('image/png'));
    setHasResult(index > 0);
    if (index === 0) setCompareMode(false);
    renderOverlay();
  };

  const handleClearMask = () => {
    if (!imgDims) return;
    maskRef.current = new Uint8Array(imgDims.w * imgDims.h);
    setPromptPoints([]);
    pushMaskSnapshot();
    renderOverlay();
  };

  const handleRestoreOriginal = () => {
    if (imageHistory.length > 0) {
      jumpToImageHistory(0);
    }
    if (!imgDims) return;
    maskRef.current = new Uint8Array(imgDims.w * imgDims.h);
    maskHistoryRef.current = [maskRef.current.slice()];
    maskHistoryIdxRef.current = 0;
    setPromptPoints([]);
    setQueue([]);
    setSuggestedPeople([]);
    setSuggestNoneFound(false);
    setLastStats(null);
    setErrorMsg(null);
    syncMaskFlags();
    renderOverlay();
  };

  // Engine switcher & LaMa consent
  const handleSelectEngine = async (tier: InpaintEngineTier) => {
    setErrorMsg(null);
    setInfoNotice(null);
    if (tier === 'quick') {
      setEngineTier('quick');
      setProvider('cpu');
      return;
    }

    if (lamaClientRef.current?.isReady) {
      setEngineTier('lama');
      setProvider(lamaClientRef.current.executionProvider);
      return;
    }

    const probe = await probeLamaModel();
    setLamaProbe(probe);
    setConsentError(null);
    setConsentProgress(null);

    if (probe.state === 'cached') {
      setConsentOpen(true);
      setConsentStatus('initializing');
      try {
        const buf = await loadAndCacheLamaModel((p) => setConsentProgress(p));
        if (!lamaClientRef.current) lamaClientRef.current = new LamaWorkerClient();
        const used = await lamaClientRef.current.init(buf, true);
        setProvider(used);
        setEngineTier('lama');
        setConsentOpen(false);
        setConsentStatus('idle');
      } catch (err) {
        setConsentStatus('error');
        setConsentError(err instanceof Error ? err.message : 'Failed to initialize LaMa worker.');
      }
      return;
    }

    setConsentStatus(probe.state === 'missing' ? 'missing' : 'idle');
    setConsentOpen(true);
  };

  const handleConfirmLamaDownload = async () => {
    const controller = new AbortController();
    downloadAbortRef.current = controller;
    setConsentStatus('downloading');
    setConsentError(null);
    setConsentProgress({ loadedBytes: 0, totalBytes: null, percent: 2 });

    try {
      const buf = await loadAndCacheLamaModel((p) => setConsentProgress(p), controller.signal);
      setConsentStatus('initializing');
      if (!lamaClientRef.current) lamaClientRef.current = new LamaWorkerClient();
      const used = await lamaClientRef.current.init(buf, true);
      setProvider(used);
      setEngineTier('lama');
      const p = await probeLamaModel();
      setLamaProbe(p);
      setConsentOpen(false);
      setConsentStatus('idle');
    } catch (err) {
      if (controller.signal.aborted) {
        setConsentStatus('idle');
        return;
      }
      const msg = err instanceof Error ? err.message : 'Download failed.';
      if (msg.startsWith('MODEL_MISSING:')) {
        setConsentStatus('missing');
      } else {
        setConsentStatus('error');
        setConsentError(msg);
      }
    } finally {
      downloadAbortRef.current = null;
    }
  };

  const handleClearLamaCache = async () => {
    await clearLamaModelCache();
    lamaClientRef.current?.dispose();
    lamaClientRef.current = null;
    setEngineTier('quick');
    setProvider('cpu');
    setLamaProbe(await probeLamaModel());
  };

  // Run either LaMa (context crop + feathered grain blend) or Quick fallback on any binary mask
  const runInpaintOnMask = useCallback(
    async (
      targetMask: Uint8Array,
      historyLabel: string,
      historyKind: HistoryEntry['kind']
    ): Promise<boolean> => {
      const base = baseCanvasRef.current;
      if (!base || !imgDims) return false;
      const bbox = findMaskBoundsStrict(targetMask, imgDims.w, imgDims.h);
      if (!bbox) {
        setErrorMsg(ui.noMaskError);
        return false;
      }

      setIsProcessing(true);
      setProgressPct(6);
      setErrorMsg(null);
      setInfoNotice(null);
      setSampleHintActive(false);

      try {
        const bctx = base.getContext('2d')!;
        const fullSrc = bctx.getImageData(0, 0, imgDims.w, imgDims.h);

        if (engineTier === 'lama' && lamaClientRef.current?.isReady) {
          const roi = computeContextCropBounds(bbox, imgDims.w, imgDims.h, 0.75, 256);

          // Extract ROI RGBA & mask
          const cropCanvas = document.createElement('canvas');
          cropCanvas.width = roi.w;
          cropCanvas.height = roi.h;
          const cctx = cropCanvas.getContext('2d')!;
          cctx.drawImage(base, roi.x, roi.y, roi.w, roi.h, 0, 0, roi.w, roi.h);
          const cropRgba = cctx.getImageData(0, 0, roi.w, roi.h).data;
          cropCanvas.width = 0;
          cropCanvas.height = 0;

          const cropMask = new Uint8Array(roi.w * roi.h);
          for (let y = 0; y < roi.h; y++) {
            const sRow = (roi.y + y) * imgDims.w + roi.x;
            const dRow = y * roi.w;
            for (let x = 0; x < roi.w; x++) cropMask[dRow + x] = targetMask[sRow + x];
          }

          const job = lamaClientRef.current.inpaintPatch(cropRgba, cropMask, roi.w, roi.h, (p) =>
            setProgressPct(p)
          );
          activeReqIdRef.current = job.requestId;
          const res = await job.promise;
          activeReqIdRef.current = -1;

          // Composite ROI patch back with feathered seam + grain match (untouched pixels identical)
          const blendedCrop = blendPatchWithGrainMatch(
            cropRgba,
            res.rgba,
            cropMask,
            roi.w,
            roi.h,
            expandPx,
            featherPx,
            grainMatch
          );
          bctx.putImageData(new ImageData(blendedCrop, roi.w, roi.h), roi.x, roi.y);
          paintBaseToDisplay();

          const maskedPixels = countMaskPixels(targetMask);
          const totalPixels = imgDims.w * imgDims.h;
          setLastStats({
            maskedPixels,
            totalPixels,
            coveragePct: Math.round((maskedPixels / totalPixels) * 1000) / 10,
            elapsedMs: res.durationMs,
            bbox,
          });
        } else {
          await new Promise<void>((r) => window.setTimeout(r, 20));
          const result = runLocalInpainting(fullSrc, targetMask, {
            mode: qualityMode,
            expandPx,
            featherPx,
            onProgress: (p) => setProgressPct(p),
          });
          bctx.putImageData(result.imageData, 0, 0);
          paintBaseToDisplay();
          setLastStats(result.stats);
        }

        const dataUrl = base.toDataURL('image/png');
        setResultDataUrl(dataUrl);
        setHasResult(true);
        pushImageHistory(historyLabel, historyKind);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Processing failed';
        if (msg === 'CANCELLED') {
          setInfoNotice(pro.cancelledNotice);
        } else {
          setErrorMsg(msg);
        }
        return false;
      } finally {
        setIsProcessing(false);
        setProgressPct(0);
      }
    },
    [
      imgDims,
      engineTier,
      expandPx,
      featherPx,
      grainMatch,
      qualityMode,
      paintBaseToDisplay,
      pushImageHistory,
      pro.cancelledNotice,
      ui.noMaskError,
    ]
  );

  const handleRunCurrentMask = async () => {
    const mask = maskRef.current;
    if (!mask || !imgDims || !findMaskBounds(mask, imgDims.w, imgDims.h)) {
      setErrorMsg(ui.noMaskError);
      return;
    }
    const ok = await runInpaintOnMask(mask, pro.historyRemoved, 'remove');
    if (ok) {
      maskRef.current = new Uint8Array(imgDims.w * imgDims.h);
      maskHistoryRef.current = [maskRef.current.slice()];
      maskHistoryIdxRef.current = 0;
      setPromptPoints([]);
      syncMaskFlags();
      setCompareMode(true);
      renderOverlay();
    }
  };

  // Queue handlers
  const handleAddMaskToQueue = () => {
    const mask = maskRef.current;
    const base = baseCanvasRef.current;
    if (!mask || !base || !imgDims) return;
    const bbox = findMaskBoundsStrict(mask, imgDims.w, imgDims.h);
    if (!bbox) return;
    const color = QUEUE_COLORS[queue.length % QUEUE_COLORS.length];
    const item: QueuedMaskObject = {
      id: makeId('obj'),
      label: `#${queue.length + 1}`,
      mask: mask.slice(),
      pixelCount: countMaskPixels(mask),
      bbox,
      color,
      thumbUrl: createMaskThumbDataUrl(base, bbox, 52),
    };
    setQueue((prev) => [...prev, item]);
    maskRef.current = new Uint8Array(imgDims.w * imgDims.h);
    maskHistoryRef.current = [maskRef.current.slice()];
    maskHistoryIdxRef.current = 0;
    setPromptPoints([]);
    syncMaskFlags();
    renderOverlay();
  };

  const handleRemoveAllQueued = async () => {
    if (!imgDims || queue.length === 0) return;
    const merged = new Uint8Array(imgDims.w * imgDims.h);
    for (const item of queue) {
      for (let i = 0; i < merged.length; i++) {
        if (item.mask[i] > 127) merged[i] = 255;
      }
    }
    const ok = await runInpaintOnMask(merged, pro.historyQueue, 'queue');
    if (ok) {
      setQueue([]);
      setCompareMode(true);
      renderOverlay();
    }
  };

  // "Remove people in background" auto-suggest reusing existing read-only detectors
  const handleSuggestPeople = async () => {
    const base = baseCanvasRef.current;
    if (!base || !imgDims) return;
    setIsSuggesting(true);
    setSuggestNoneFound(false);
    setErrorMsg(null);
    try {
      let boxes = await detectFacesViaNativeApi(base);
      if (!boxes || boxes.length === 0) {
        const rgba = base.getContext('2d')!.getImageData(0, 0, imgDims.w, imgDims.h).data;
        boxes = detectFacesHeuristic(rgba, imgDims.w, imgDims.h);
      }
      if (!boxes || boxes.length === 0) {
        setSuggestedPeople([]);
        setSuggestNoneFound(true);
      } else {
        setSuggestedPeople(
          boxes.map((b, idx) => ({
            id: b.id || `person-${idx}`,
            x: b.x,
            y: b.y,
            width: b.width,
            height: b.height,
            confidence: b.confidence,
            selected: true,
          }))
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'People detection failed.');
    } finally {
      setIsSuggesting(false);
    }
  };

  const handleQueueSelectedPeople = () => {
    const base = baseCanvasRef.current;
    if (!base || !imgDims) return;
    const picked = suggestedPeople.filter((p) => p.selected);
    if (picked.length === 0) return;
    const added: QueuedMaskObject[] = [];
    picked.forEach((p, idx) => {
      const m = buildPersonMaskFromFaceBox(p, imgDims.w, imgDims.h);
      const bbox = findMaskBoundsStrict(m, imgDims.w, imgDims.h);
      if (!bbox) return;
      added.push({
        id: makeId('ppl'),
        label: `P${idx + 1}`,
        mask: m,
        pixelCount: countMaskPixels(m),
        bbox,
        color: QUEUE_COLORS[(queue.length + idx) % QUEUE_COLORS.length],
        thumbUrl: createMaskThumbDataUrl(base, bbox, 52),
      });
    });
    setQueue((prev) => [...prev, ...added]);
    setSuggestedPeople([]);
    setSuggestNoneFound(false);
  };

  const buildFullResolutionExportCanvas = useCallback((): HTMLCanvasElement | null => {
    const base = baseCanvasRef.current;
    const origWork = origCanvasRef.current;
    const fullOrig = fullOrigCanvasRef.current;
    if (!base) return null;
    if (!fullOrig || !origWork || (fullOrig.width === base.width && fullOrig.height === base.height)) {
      return base;
    }

    // Apply only the edited delta onto the full original-resolution canvas
    const out = document.createElement('canvas');
    out.width = fullOrig.width;
    out.height = fullOrig.height;
    const octx = out.getContext('2d')!;
    octx.drawImage(fullOrig, 0, 0);

    const diffScaled = document.createElement('canvas');
    diffScaled.width = fullOrig.width;
    diffScaled.height = fullOrig.height;
    const dctx = diffScaled.getContext('2d')!;
    dctx.imageSmoothingEnabled = true;
    dctx.imageSmoothingQuality = 'high';
    dctx.drawImage(base, 0, 0, fullOrig.width, fullOrig.height);

    // Mask out pixels identical in work space so untouched high-res pixels stay original
    const workA = origWork.getContext('2d')!.getImageData(0, 0, base.width, base.height).data;
    const workB = base.getContext('2d')!.getImageData(0, 0, base.width, base.height).data;
    const changeMaskCanvas = document.createElement('canvas');
    changeMaskCanvas.width = base.width;
    changeMaskCanvas.height = base.height;
    const mctx = changeMaskCanvas.getContext('2d')!;
    const mImg = mctx.createImageData(base.width, base.height);
    for (let i = 0; i < base.width * base.height; i++) {
      const p = i * 4;
      const changed =
        workA[p] !== workB[p] || workA[p + 1] !== workB[p + 1] || workA[p + 2] !== workB[p + 2];
      mImg.data[p] = 255;
      mImg.data[p + 1] = 255;
      mImg.data[p + 2] = 255;
      mImg.data[p + 3] = changed ? 255 : 0;
    }
    mctx.putImageData(mImg, 0, 0);

    dctx.globalCompositeOperation = 'destination-in';
    dctx.drawImage(changeMaskCanvas, 0, 0, fullOrig.width, fullOrig.height);
    dctx.globalCompositeOperation = 'source-over';
    octx.drawImage(diffScaled, 0, 0);

    diffScaled.width = 0;
    diffScaled.height = 0;
    changeMaskCanvas.width = 0;
    changeMaskCanvas.height = 0;
    return out;
  }, []);

  const handleDownload = () => {
    const srcCanvas = buildFullResolutionExportCanvas();
    if (!srcCanvas) return;
    const mime =
      exportFormat === 'jpeg' ? 'image/jpeg' : exportFormat === 'webp' ? 'image/webp' : 'image/png';
    const ext = exportFormat === 'jpeg' ? 'jpg' : exportFormat;
    const q = exportFormat === 'png' ? undefined : exportQuality / 100;

    let canvasToExport = srcCanvas;
    let tempJpeg: HTMLCanvasElement | null = null;
    if (exportFormat === 'jpeg') {
      tempJpeg = document.createElement('canvas');
      tempJpeg.width = srcCanvas.width;
      tempJpeg.height = srcCanvas.height;
      const tctx = tempJpeg.getContext('2d')!;
      tctx.fillStyle = '#ffffff';
      tctx.fillRect(0, 0, tempJpeg.width, tempJpeg.height);
      tctx.drawImage(srcCanvas, 0, 0);
      canvasToExport = tempJpeg;
    }

    canvasToExport.toBlob(
      (blob) => {
        if (tempJpeg) {
          tempJpeg.width = 0;
          tempJpeg.height = 0;
        }
        if (srcCanvas !== baseCanvasRef.current) {
          srcCanvas.width = 0;
          srcCanvas.height = 0;
        }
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

  const handleCopyClipboard = async () => {
    const srcCanvas = buildFullResolutionExportCanvas();
    if (!srcCanvas) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        srcCanvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (srcCanvas !== baseCanvasRef.current) {
        srcCanvas.width = 0;
        srcCanvas.height = 0;
      }
      if (!blob || typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        throw new Error(pro.copyFailedNotice);
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopiedOk(true);
      setInfoNotice(pro.copiedNotice);
      window.setTimeout(() => setCopiedOk(false), 2000);
    } catch {
      setErrorMsg(pro.copyFailedNotice);
    }
  };

  const scaledCursorSize = useMemo(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas || !imgDims) return brushSize;
    const rect = canvas.getBoundingClientRect();
    return Math.max(8, brushSize * (rect.width / Math.max(1, imgDims.w)));
  }, [brushSize, imgDims]);

  if (!imgDims) {
    return (
      <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-5">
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
    <div dir={isRtl ? 'rtl' : 'ltr'} className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_350px]">
      {/* Main Canvas Stage */}
      <div className="space-y-3.5">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'smart-select', icon: MousePointerClick, label: pro.toolSmartSelect },
                { id: 'brush', icon: Brush, label: ui.toolBrush },
                { id: 'rect', icon: Square, label: ui.toolRect },
                { id: 'lasso', icon: Lasso, label: ui.toolLasso },
                { id: 'erase', icon: Eraser, label: ui.toolErase },
                { id: 'clone', icon: Stamp, label: pro.toolClone },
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
                    if (item.id === 'clone' && !cloneAnchorRef.current) setPickingCloneSrc(true);
                  }}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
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
              disabled={!canUndoMask && imageHistoryIdx <= 0}
              className="inline-flex min-h-[34px] items-center rounded-lg border border-[var(--border-subtle)] px-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40"
              title={ui.undoBtn}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedoMask && imageHistoryIdx >= imageHistory.length - 1}
              className="inline-flex min-h-[34px] items-center rounded-lg border border-[var(--border-subtle)] px-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40"
              title={ui.redoBtn}
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleClearMask}
              disabled={!hasMask}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {ui.clearMaskBtn}
            </button>
            <button
              type="button"
              onClick={() => void handleSuggestPeople()}
              disabled={isSuggesting || isProcessing}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-violet-500/40 bg-violet-500/10 px-2.5 text-xs font-bold text-violet-700 transition hover:bg-violet-500/20 disabled:opacity-45 dark:text-violet-200"
            >
              {isSuggesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Users className="h-3.5 w-3.5" />}
              {pro.suggestPeopleBtn}
            </button>
            {hasResult && (
              <>
                <button
                  type="button"
                  onClick={() => setCompareMode((v) => !v)}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition ${
                    compareMode
                      ? 'bg-[var(--btn-primary)] text-white'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                  }`}
                >
                  <SplitSquareHorizontal className="h-3.5 w-3.5" />
                  {ui.compareToggle}
                </button>
                {compareMode && (
                  <button
                    type="button"
                    onClick={() => setLoupeEnabled((v) => !v)}
                    className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-xs font-bold transition ${
                      loupeEnabled
                        ? 'bg-[var(--btn-primary)] text-white'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                    }`}
                  >
                    <Search className="h-3.5 w-3.5" />
                    {pro.loupeToggle}
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* People Auto-Suggest Bar */}
        <PeopleSuggestBar
          isRtl={isRtl}
          ui={pro}
          suggestions={suggestedPeople}
          noneFound={suggestNoneFound}
          isProcessing={isProcessing}
          onToggle={(id) =>
            setSuggestedPeople((prev) =>
              prev.map((p) => (p.id === id ? { ...p, selected: !p.selected } : p))
            )
          }
          onQueueSelected={handleQueueSelectedPeople}
          onDismiss={() => {
            setSuggestedPeople([]);
            setSuggestNoneFound(false);
          }}
        />

        {sampleHintActive && (
          <div className="flex items-center gap-2 rounded-xl border border-pink-500/30 bg-pink-500/10 px-4 py-2 text-xs font-semibold text-pink-700 dark:text-pink-200">
            <Sparkles className="h-4 w-4 shrink-0" />
            {ui.sampleHint}
          </div>
        )}

        {infoNotice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {infoNotice}
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Canvas Stage */}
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
                  style={{
                    clipPath: isRtl
                      ? `inset(0 0 0 ${100 - comparePercent}%)`
                      : `inset(0 ${100 - comparePercent}% 0 0)`,
                  }}
                >
                  <img
                    src={origDataUrl}
                    alt={ui.beforeLabel}
                    className="block h-full w-full object-contain"
                  />
                </div>
                <RtlCompareOverlay
                  containerRef={stageRef}
                  percent={comparePercent}
                  onChange={setComparePercent}
                  isRtl={isRtl}
                  originalLabel={ui.beforeLabel}
                  editedLabel={ui.afterLabel}
                  loupeEnabled={loupeEnabled}
                  origSrc={origDataUrl}
                  afterSrc={resultDataUrl}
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
                  style={{
                    cursor:
                      toolMode === 'brush' || toolMode === 'erase' || (toolMode === 'clone' && !pickingCloneSrc)
                        ? 'none'
                        : 'crosshair',
                  }}
                />
                {(toolMode === 'brush' || toolMode === 'erase' || (toolMode === 'clone' && !pickingCloneSrc)) &&
                  cursorInfo.visible &&
                  !compareMode && (
                    <div
                      className={`pointer-events-none absolute z-20 rounded-full border-2 ${
                        toolMode === 'clone'
                          ? 'border-sky-300 shadow-[0_0_0_1px_rgba(14,165,233,0.9)]'
                          : 'border-white shadow-[0_0_0_1px_rgba(236,72,153,0.95)]'
                      }`}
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

            {(isProcessing || isSegmenting) && (
              <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-2.5 bg-black/65 px-6 text-white backdrop-blur-xs">
                <Loader2 className="h-8 w-8 animate-spin text-pink-400" />
                <span className="text-sm font-bold">
                  {ui.processing} {progressPct > 0 ? `${progressPct}%` : ''}
                </span>
                {isProcessing && progressPct > 0 && (
                  <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-white/20">
                    <div
                      className="h-full rounded-full bg-pink-400 transition-all duration-150"
                      style={{ width: `${Math.max(5, progressPct)}%` }}
                    />
                  </div>
                )}
                {isProcessing && engineTier === 'lama' && activeReqIdRef.current >= 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      lamaClientRef.current?.cancel(activeReqIdRef.current);
                      activeReqIdRef.current = -1;
                    }}
                    className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white hover:bg-rose-700"
                  >
                    {pro.cancelBtn}
                  </button>
                )}
              </div>
            )}
          </div>
        </ZoomPanViewport>

        {/* Unlimited Visual History Strip */}
        <HistoryStrip
          isRtl={isRtl}
          ui={pro}
          entries={imageHistory}
          activeIndex={imageHistoryIdx}
          disabled={isProcessing}
          onJump={jumpToImageHistory}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <span>
            {origNaturalDims ? `${origNaturalDims.w}×${origNaturalDims.h} px` : `${imgDims.w}×${imgDims.h} px`}
            {lastStats ? ` · ${ui.statsRemoved(lastStats.coveragePct, lastStats.elapsedMs)}` : ''}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRestoreOriginal}
              disabled={!hasResult && imageHistoryIdx <= 0}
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

      {/* Right Control Sidebar */}
      <aside className="flex flex-col gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              {ui.badgeLocal}
            </span>
            <h3 className="mt-1 text-lg font-bold text-[var(--text-primary)]">{ui.heading}</h3>
          </div>
          <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--text-secondary)]">
            <Cpu className="h-3 w-3 text-[var(--accent-text)]" />
            {engineTier === 'lama' ? provider : 'CPU'}
          </span>
        </div>

        {/* Engine Switcher */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
            <span>{pro.engineLabel}</span>
            {lamaProbe?.state === 'cached' && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                {pro.cachedBadge}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            <button
              type="button"
              onClick={() => void handleSelectEngine('quick')}
              className={`flex flex-col items-start rounded-xl border px-3 py-2 text-start transition ${
                engineTier === 'quick'
                  ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)]/10 text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              <span className="text-xs font-bold">{pro.engineQuick}</span>
              <span className="mt-0.5 text-[10px] leading-snug opacity-80">{pro.engineQuickHint}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSelectEngine('lama')}
              className={`flex flex-col items-start rounded-xl border px-3 py-2 text-start transition ${
                engineTier === 'lama'
                  ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)]/10 text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              <span className="flex w-full items-center justify-between text-xs font-bold">
                <span>{pro.engineLama}</span>
                <Layers className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              </span>
              <span className="mt-0.5 text-[10px] leading-snug opacity-80">{pro.engineLamaHint}</span>
            </button>
          </div>
        </div>

        {/* Smart Click-to-Select controls */}
        {toolMode === 'smart-select' && (
          <div className="space-y-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
            <p className="text-[11px] leading-snug text-[var(--text-secondary)]">{pro.smartHint}</p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setPromptPolarity(1)}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-bold ${
                  promptPolarity === 1
                    ? 'bg-emerald-600 text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                {pro.smartAddMode}
              </button>
              <button
                type="button"
                onClick={() => setPromptPolarity(0)}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-bold ${
                  promptPolarity === 0
                    ? 'bg-rose-600 text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                }`}
              >
                <Minus className="h-3.5 w-3.5" />
                {pro.smartSubMode}
              </button>
            </div>
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                <span>{pro.smartTolerance}</span>
                <span>{segTolerance}</span>
              </div>
              <input
                type="range"
                min={14}
                max={80}
                value={segTolerance}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setSegTolerance(v);
                  if (promptPoints.length > 0) void runSmartSegmentation(promptPoints, v);
                }}
                className="w-full accent-emerald-600"
              />
            </label>
            {promptPoints.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPromptPoints([]);
                  handleClearMask();
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 text-[11px] font-semibold text-[var(--text-primary)]"
              >
                {pro.smartClearPrompts} ({promptPoints.length})
              </button>
            )}
          </div>
        )}

        {/* Clone / Heal brush controls */}
        {toolMode === 'clone' && (
          <div className="space-y-2.5 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3">
            <p className="text-[11px] leading-snug text-[var(--text-secondary)]">{pro.cloneHint}</p>
            <button
              type="button"
              onClick={() => setPickingCloneSrc((v) => !v)}
              className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold ${
                pickingCloneSrc
                  ? 'bg-sky-600 text-white'
                  : 'border border-sky-500/40 bg-[var(--bg-surface)] text-sky-700 dark:text-sky-200'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              {pro.clonePickBtn}
            </button>
            <label className="flex items-center justify-between text-xs font-semibold text-[var(--text-primary)]">
              <span>{pro.cloneHealToggle}</span>
              <input
                type="checkbox"
                checked={cloneHealMode}
                onChange={(e) => setCloneHealMode(e.target.checked)}
                className="h-4 w-4 accent-sky-600"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                <span>{pro.cloneHardness}</span>
                <span>{cloneHardness}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={95}
                value={cloneHardness}
                onChange={(e) => setCloneHardness(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
            </label>
          </div>
        )}

        {(toolMode === 'brush' || toolMode === 'erase' || toolMode === 'clone') && (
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

        {/* Seam & Quality Settings */}
        <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
          {engineTier === 'quick' ? (
            <>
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
                    className={`rounded-lg px-3 py-1.5 text-start text-xs font-semibold transition ${
                      qualityMode === m.id
                        ? 'bg-[var(--btn-primary)] text-white'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <label className="flex items-center justify-between text-xs font-semibold text-[var(--text-primary)]">
              <span>{pro.grainMatchToggle}</span>
              <input
                type="checkbox"
                checked={grainMatch}
                onChange={(e) => setGrainMatch(e.target.checked)}
                className="h-4 w-4 accent-[var(--btn-primary)]"
              />
            </label>
          )}

          <label className="block space-y-1">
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
          onClick={() => void handleRunCurrentMask()}
          disabled={isProcessing || !hasMask}
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl brand-gradient px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-45"
        >
          <Wand2 className="h-4 w-4" />
          {ui.runLocalBtn}
        </button>

        {/* Multi-object Queue */}
        <ObjectQueuePanel
          isRtl={isRtl}
          ui={pro}
          queue={queue}
          hasCurrentMask={hasMask}
          isProcessing={isProcessing}
          onAddCurrent={handleAddMaskToQueue}
          onRemoveItem={(id) => setQueue((prev) => prev.filter((q) => q.id !== id))}
          onClear={() => setQueue([])}
          onRemoveAll={() => void handleRemoveAllQueued()}
        />

        {/* Export Controls */}
        <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
          <div className="text-[11px] font-medium text-[var(--text-secondary)]">
            {pro.originalResLabel}
            {origNaturalDims ? `: ${origNaturalDims.w}×${origNaturalDims.h} px` : ''}
          </div>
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

          <div className="grid grid-cols-[1fr_auto] gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-emerald-700"
            >
              <Download className="h-4 w-4" />
              {ui.downloadBtn}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyClipboard()}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
              title={pro.copyBtn}
            >
              {copiedOk ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
              {pro.copyBtn}
            </button>
          </div>
        </div>

        <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">{ui.privacyNote}</p>
      </aside>

      {/* LaMa Consent Modal */}
      <LamaConsentModal
        open={consentOpen}
        isRtl={isRtl}
        ui={pro}
        spec={LAMA_MODEL_SPEC}
        probe={lamaProbe}
        status={consentStatus}
        progress={consentProgress}
        errorMsg={consentError}
        onConfirm={() => void handleConfirmLamaDownload()}
        onCancel={() => {
          downloadAbortRef.current?.abort();
          setConsentOpen(false);
          setConsentStatus('idle');
        }}
        onUseQuick={() => {
          setConsentOpen(false);
          setEngineTier('quick');
          setProvider('cpu');
        }}
        onClearCache={() => void handleClearLamaCache()}
      />
    </div>
  );
}
