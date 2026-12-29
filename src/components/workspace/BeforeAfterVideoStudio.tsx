import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AlignCenter,
  CheckCircle2,
  Code2,
  Download,
  Eye,
  Film,
  Image as ImageIcon,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { isRtlLanguage } from '../../i18n/languages.ts';
import { BEFORE_AFTER_REVEAL_UI } from '../../i18n/beforeAfterRevealStrings.ts';
import {
  buildEmbeddableHtmlSlider,
  clamp01,
  computePhaseCorrelationAlignment,
  createDefaultRevealState,
  DEFAULT_ARABIC_FONT,
  getOutputDimensions,
  renderFrame,
  renderSideBySideBlob,
  VIRAL_TEMPLATES,
  type AlignmentResult,
  type AspectPreset,
  type EasingMode,
  type FitMode,
  type LabelPosition,
  type ResolutionPreset,
  type RevealOrientation,
  type RevealRenderState,
  type TransitionStyle,
  type ViralTemplateId,
} from '../../lib/beforeAfterRevealEngine.ts';
import {
  extractAudioWaveformPeaks,
  RevealPreviewAudioController,
  type AudioHookEvent,
  type HookSoundKind,
} from '../../lib/beforeAfterAudioEngine.ts';
import {
  detectExportCapabilities,
  exportRevealVideo,
  type ExportCapabilities,
  type ExportContainerFormat,
  type VideoExportProgress,
  type VideoExportResult,
} from '../../lib/beforeAfterVideoExporter.ts';

interface BeforeAfterVideoStudioProps {
  imgBefore: HTMLImageElement;
  imgAfter: HTMLImageElement;
  nameBefore: string;
  nameAfter: string;
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function BeforeAfterVideoStudio({
  imgBefore,
  imgAfter,
}: BeforeAfterVideoStudioProps) {
  const { lang } = useApp();
  const isRtl = isRtlLanguage(lang);
  const ui = BEFORE_AFTER_REVEAL_UI[lang];

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const audioCtrlRef = useRef<RevealPreviewAudioController | null>(null);
  const audioDecodeCtxRef = useRef<AudioContext | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const rafRef = useRef<number | null>(null);
  const playStartWallRef = useRef<number>(0);
  const playStartTimelineRef = useRef<number>(0);
  const lastExportUrlRef = useRef<string | null>(null);

  const [state, setState] = useState<RevealRenderState>(() => {
    const base = createDefaultRevealState();
    return {
      ...base,
      labels: {
        ...base.labels,
        beforeText: isRtl ? 'قبل' : 'BEFORE',
        afterText: isRtl ? 'بعد' : 'AFTER',
        hookText: isRtl ? 'انتظر النهاية...' : 'Wait for it...',
        fontFamily: DEFAULT_ARABIC_FONT,
        rtl: isRtl,
      },
      watermarkText: isRtl ? 'حلول الصور' : 'Image Solutions',
    };
  });

  // Sync RTL flag when user switches language
  useEffect(() => {
    setState((prev) => ({
      ...prev,
      labels: {
        ...prev.labels,
        rtl: isRtl,
      },
    }));
  }, [isRtl]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [alignment, setAlignment] = useState<AlignmentResult | null>(null);
  const [controlsOpenMobile, setControlsOpenMobile] = useState(false);
  const [activeControlTab, setActiveControlTab] = useState<'motion' | 'labels' | 'audio' | 'align'>('motion');

  // Audio state
  const [includeAudio, setIncludeAudio] = useState(true);
  const [audioHooks, setAudioHooks] = useState<AudioHookEvent[]>([
    { id: 'h-riser', kind: 'riser', timeSec: 0.4, volume: 0.5 },
    { id: 'h-drop', kind: 'bass-drop', timeSec: 1.8, volume: 0.85 },
    { id: 'h-sparkle', kind: 'sparkle', timeSec: 1.85, volume: 0.45 },
  ]);
  const [uploadedAudioName, setUploadedAudioName] = useState<string | null>(null);
  const [uploadedAudioBuffer, setUploadedAudioBuffer] = useState<AudioBuffer | null>(null);
  const [uploadedAudioPeaks, setUploadedAudioPeaks] = useState<Float32Array | null>(null);
  const [uploadedAudioGain, setUploadedAudioGain] = useState(0.75);
  const [uploadedAudioOffsetSec, setUploadedAudioOffsetSec] = useState(0);

  // Export state
  const [exportFormat, setExportFormat] = useState<ExportContainerFormat>('mp4');
  const [capabilities, setCapabilities] = useState<ExportCapabilities | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<VideoExportProgress | null>(null);
  const [lastExport, setLastExport] = useState<VideoExportResult | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const totalCycleSec = state.pingPong ? state.durationSec * 2 : state.durationSec;

  // Initialize & dispose audio controller + object URLs
  useEffect(() => {
    audioCtrlRef.current = new RevealPreviewAudioController();
    return () => {
      audioCtrlRef.current?.dispose();
      audioCtrlRef.current = null;
      if (audioDecodeCtxRef.current && audioDecodeCtxRef.current.state !== 'closed') {
        void audioDecodeCtxRef.current.close().catch(() => undefined);
      }
      if (lastExportUrlRef.current) {
        URL.revokeObjectURL(lastExportUrlRef.current);
      }
      abortRef.current?.abort();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Probe WebCodecs capabilities whenever resolution/aspect/fps change
  useEffect(() => {
    let cancelled = false;
    const { width, height } = getOutputDimensions(state.aspect, state.resolution);
    void detectExportCapabilities(width, height, state.fps).then((caps) => {
      if (!cancelled) setCapabilities(caps);
    });
    return () => {
      cancelled = true;
    };
  }, [state.aspect, state.resolution, state.fps]);

  const previewDims = useMemo(() => {
    const out = getOutputDimensions(state.aspect, state.resolution);
    const maxPreviewEdge = 720;
    const scale = Math.min(1, maxPreviewEdge / Math.max(out.width, out.height));
    return {
      width: Math.max(320, Math.round(out.width * scale)),
      height: Math.max(320, Math.round(out.height * scale)),
    };
  }, [state.aspect, state.resolution]);

  // Render single preview frame whenever state or timeline changes
  const drawCurrentPreview = useCallback(
    (tSec: number) => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      if (canvas.width !== previewDims.width || canvas.height !== previewDims.height) {
        canvas.width = previewDims.width;
        canvas.height = previewDims.height;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      renderFrame(ctx, canvas.width, canvas.height, imgBefore, imgAfter, tSec, state);
    },
    [imgAfter, imgBefore, previewDims.height, previewDims.width, state]
  );

  useEffect(() => {
    drawCurrentPreview(currentTimeSec);
  }, [currentTimeSec, drawCurrentPreview]);

  // Animation loop driven by fixed internal timeline
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      audioCtrlRef.current?.stop();
      return;
    }

    playStartWallRef.current = performance.now();
    playStartTimelineRef.current = currentTimeSec >= totalCycleSec - 0.05 ? 0 : currentTimeSec;

    if (includeAudio) {
      audioCtrlRef.current?.playTimeline({
        startOffsetSec: playStartTimelineRef.current,
        durationSec: state.durationSec,
        hooks: audioHooks,
        uploadedBuffer: uploadedAudioBuffer,
        uploadedGain: uploadedAudioGain,
        uploadedOffsetSec: uploadedAudioOffsetSec,
      });
    }

    const step = () => {
      const elapsed = (performance.now() - playStartWallRef.current) / 1000;
      const nextRaw = playStartTimelineRef.current + elapsed;
      if (nextRaw >= totalCycleSec) {
        if (state.loop) {
          playStartWallRef.current = performance.now();
          playStartTimelineRef.current = 0;
          setCurrentTimeSec(0);
          if (includeAudio) {
            audioCtrlRef.current?.playTimeline({
              startOffsetSec: 0,
              durationSec: state.durationSec,
              hooks: audioHooks,
              uploadedBuffer: uploadedAudioBuffer,
              uploadedGain: uploadedAudioGain,
              uploadedOffsetSec: uploadedAudioOffsetSec,
            });
          }
        } else {
          setCurrentTimeSec(totalCycleSec);
          setIsPlaying(false);
          return;
        }
      } else {
        setCurrentTimeSec(nextRaw);
      }
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, totalCycleSec, state.loop, state.durationSec, includeAudio, audioHooks, uploadedAudioBuffer, uploadedAudioGain, uploadedAudioOffsetSec]);

  // Draw waveform Canvas whenever uploaded audio peaks or beat marker change
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas || !uploadedAudioPeaks) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fillRect(0, 0, w, h);

    const barW = w / uploadedAudioPeaks.length;
    ctx.fillStyle = '#A855F7';
    for (let i = 0; i < uploadedAudioPeaks.length; i++) {
      const amp = Math.max(0.06, uploadedAudioPeaks[i]);
      const bh = amp * (h * 0.82);
      ctx.fillRect(i * barW, (h - bh) / 2, Math.max(1.5, barW - 1), bh);
    }

    if (uploadedAudioBuffer && uploadedAudioBuffer.duration > 0) {
      const dropFrac = clamp01(uploadedAudioOffsetSec / uploadedAudioBuffer.duration);
      const x = dropFrac * w;
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(x - 1, 0, 2, h);
    }
  }, [uploadedAudioBuffer, uploadedAudioOffsetSec, uploadedAudioPeaks]);

  const handleApplyTemplate = useCallback(
    (tplId: ViralTemplateId) => {
      const tpl = VIRAL_TEMPLATES.find((item) => item.id === tplId);
      if (!tpl) return;
      setIsPlaying(false);
      setCurrentTimeSec(0);
      setState((prev) => ({
        ...prev,
        style: tpl.style,
        aspect: tpl.aspect,
        durationSec: tpl.durationSec,
        beatTimeSec: tpl.beatTimeSec,
        holdBeforeSec: tpl.holdBeforeSec,
        holdAfterSec: tpl.holdAfterSec,
        orientation: tpl.orientation,
        laserColor: tpl.laserColor,
        alternateCount: tpl.alternateCount,
        manualSplitOverride: null,
        labels: {
          ...prev.labels,
          beforeText: isRtl ? tpl.labelBeforeAr : tpl.labelBeforeEn,
          afterText: isRtl ? tpl.labelAfterAr : tpl.labelAfterEn,
          hookText: isRtl ? tpl.hookAr : tpl.hookEn,
          showHook: true,
        },
      }));
      setAudioHooks(
        tpl.recommendedSounds.map((s, idx) => ({
          id: `${tpl.id}-${idx}-${Date.now()}`,
          kind: s.kind,
          timeSec: s.timeSec,
          volume: s.volume,
        }))
      );
    },
    [isRtl]
  );

  const handleAutoAlign = useCallback(() => {
    const res = computePhaseCorrelationAlignment(imgBefore, imgAfter);
    setAlignment(res);
    setState((prev) => ({
      ...prev,
      transformB: {
        ...prev.transformB,
        offsetX: res.aligned ? res.dxNorm : prev.transformB.offsetX,
        offsetY: res.aligned ? res.dyNorm : prev.transformB.offsetY,
      },
    }));
  }, [imgAfter, imgBefore]);

  const handleCanvasPointer = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const nx = clamp01((e.clientX - rect.left) / rect.width);
      const ny = clamp01((e.clientY - rect.top) / rect.height);

      if (state.style === 'split-zoom' && !isPlaying) {
        setState((prev) => ({ ...prev, focalX: nx, focalY: ny }));
        return;
      }

      if (state.manualSplitOverride !== null || state.style === 'wipe' || state.style === 'laser-scan' || state.style === 'spring-bounce') {
        const rawPos =
          state.orientation === 'horizontal'
            ? isRtl
              ? 1 - nx
              : nx
            : state.orientation === 'vertical'
            ? ny
            : clamp01((nx + ny) / 2);
        setState((prev) => ({ ...prev, manualSplitOverride: rawPos }));
      }
    },
    [isPlaying, isRtl, state.manualSplitOverride, state.orientation, state.style]
  );

  const handleUploadAudio = useCallback(async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    try {
      const arr = await file.arrayBuffer();
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) throw new Error('WebAudio unavailable');
      if (!audioDecodeCtxRef.current || audioDecodeCtxRef.current.state === 'closed') {
        audioDecodeCtxRef.current = new AudioCtor();
      }
      const decoded = await audioDecodeCtxRef.current.decodeAudioData(arr);
      setUploadedAudioName(file.name);
      setUploadedAudioBuffer(decoded);
      setUploadedAudioPeaks(extractAudioWaveformPeaks(decoded, 160));
      setUploadedAudioOffsetSec(0);
    } catch {
      setErrorMsg('Failed to decode audio file.');
    }
  }, []);

  const handleAddHookSound = useCallback(
    (kind: HookSoundKind) => {
      audioCtrlRef.current?.playOneShot(kind, 0.7);
      const next: AudioHookEvent = {
        id: `hook-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind,
        timeSec: Math.min(state.durationSec, Math.max(0, Number(currentTimeSec.toFixed(2)))),
        volume: 0.75,
      };
      setAudioHooks((prev) => [...prev, next]);
    },
    [currentTimeSec, state.durationSec]
  );

  const handleExportVideo = useCallback(async () => {
    if (exporting) return;
    setIsPlaying(false);
    setErrorMsg(null);
    setStatusMsg(null);
    setExporting(true);
    setExportProgress(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await exportRevealVideo({
        imgBefore,
        imgAfter,
        state,
        preferredContainer: exportFormat,
        audioHooks,
        uploadedAudioBuffer,
        uploadedAudioGain,
        uploadedAudioOffsetSec,
        includeAudio,
        signal: controller.signal,
        onProgress: (p) => setExportProgress(p),
      });

      if (lastExportUrlRef.current) URL.revokeObjectURL(lastExportUrlRef.current);
      lastExportUrlRef.current = URL.createObjectURL(res.blob);
      setLastExport(res);
      setStatusMsg(ui.exportSuccessMsg);
      downloadBlob(res.blob, `before-after-reveal.${res.extension}`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStatusMsg(ui.exportCancelledMsg);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
      }
    } finally {
      setExporting(false);
      abortRef.current = null;
    }
  }, [
    audioHooks,
    exportFormat,
    exporting,
    imgAfter,
    imgBefore,
    includeAudio,
    state,
    ui.exportCancelledMsg,
    ui.exportSuccessMsg,
    uploadedAudioBuffer,
    uploadedAudioGain,
    uploadedAudioOffsetSec,
  ]);

  const handleShareLastExport = useCallback(async () => {
    if (!lastExport) return;
    const file = new File([lastExport.blob], `before-after-reveal.${lastExport.extension}`, {
      type: lastExport.mimeType,
    });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.share && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: ui.tabVideo });
        return;
      } catch {
        // Fallback to direct download
      }
    }
    downloadBlob(lastExport.blob, `before-after-reveal.${lastExport.extension}`);
  }, [lastExport, ui.tabVideo]);

  const handleExportSideBySide = useCallback(
    async (mime: 'image/png' | 'image/jpeg') => {
      try {
        const blob = await renderSideBySideBlob(
          imgBefore,
          imgAfter,
          state.labels.beforeText,
          state.labels.afterText,
          isRtl,
          mime
        );
        downloadBlob(blob, mime === 'image/png' ? 'before-after.png' : 'before-after.jpg');
      } catch {
        setErrorMsg('Failed to render side-by-side image.');
      }
    },
    [imgAfter, imgBefore, isRtl, state.labels.afterText, state.labels.beforeText]
  );

  const handleExportHtmlSlider = useCallback(() => {
    const html = buildEmbeddableHtmlSlider({
      imgBefore,
      imgAfter,
      beforeLabel: state.labels.beforeText,
      afterLabel: state.labels.afterText,
      title: ui.tabVideo,
      rtl: isRtl,
    });
    downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), 'before-after-slider.html');
  }, [imgAfter, imgBefore, isRtl, state.labels.afterText, state.labels.beforeText, ui.tabVideo]);

  const soundLabel = (kind: HookSoundKind): string => {
    switch (kind) {
      case 'whoosh':
        return ui.soundWhoosh;
      case 'riser':
        return ui.soundRiser;
      case 'bass-drop':
        return ui.soundBassDrop;
      case 'camera-click':
        return ui.soundClick;
      case 'sparkle':
        return ui.soundSparkle;
    }
  };

  const templateButtons: Array<{ id: ViralTemplateId; label: string }> = [
    { id: 'glow-up', label: ui.tplGlowUp },
    { id: 'room-makeover', label: ui.tplRoom },
    { id: 'car-detail', label: ui.tplCar },
    { id: 'edit-reveal', label: ui.tplEdit },
    { id: 'restoration', label: ui.tplRestore },
    { id: 'garden-makeover', label: ui.tplGarden },
  ];

  const styleButtons: Array<{ id: TransitionStyle; label: string }> = [
    { id: 'beat-drop', label: ui.styleBeatDrop },
    { id: 'laser-scan', label: ui.styleLaser },
    { id: 'spring-bounce', label: ui.styleSpring },
    { id: 'split-zoom', label: ui.styleSplitZoom },
    { id: 'alternating', label: ui.styleAlternating },
    { id: 'fade', label: ui.styleFade },
    { id: 'wipe', label: ui.styleWipe },
  ];

  const controlsBody = (
    <div className="space-y-4">
      {/* Sub-tabs inside Controls Panel */}
      <div className="grid grid-cols-4 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1 text-[11px] font-bold">
        {(
          [
            { id: 'motion', label: ui.stylesTitle.split(' ')[0] },
            { id: 'labels', label: ui.labelsTitle.split(' ')[0] },
            { id: 'audio', label: ui.audioTitle.split(' ')[0] },
            { id: 'align', label: ui.autoAlignBtn.split(' ')[0] },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveControlTab(tab.id)}
            className={`rounded-lg px-2 py-1.5 transition-colors ${
              activeControlTab === tab.id
                ? 'bg-[var(--btn-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeControlTab === 'motion' && (
        <div className="space-y-4 text-xs">
          {/* Transition Styles */}
          <div>
            <p className="mb-2 font-bold text-[var(--text-primary)]">{ui.stylesTitle}</p>
            <div className="grid grid-cols-2 gap-1.5">
              {styleButtons.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      style: st.id,
                      manualSplitOverride: null,
                    }))
                  }
                  className={`rounded-lg border px-2.5 py-2 text-start font-semibold transition-colors ${
                    state.style === st.id
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* Orientation */}
          <div>
            <p className="mb-1.5 font-bold text-[var(--text-primary)]">{ui.orientationTitle}</p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'horizontal', label: ui.orientHorizontal },
                  { id: 'vertical', label: ui.orientVertical },
                  { id: 'diagonal', label: ui.orientDiagonal },
                ] as Array<{ id: RevealOrientation; label: string }>
              ).map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, orientation: o.id }))}
                  className={`rounded-lg border px-2 py-1.5 font-semibold ${
                    state.orientation === o.id
                      ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)] text-white'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          {/* Timing sliders */}
          <div className="space-y-3">
            <label className="block">
              <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
                <span>{ui.durationLabel}</span>
                <span dir="ltr" className="font-mono-tabular font-bold text-[var(--text-primary)]">
                  {state.durationSec.toFixed(1)}s
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={state.durationSec}
                onChange={(e) => {
                  const nextDur = Number(e.target.value);
                  setState((prev) => ({
                    ...prev,
                    durationSec: nextDur,
                    beatTimeSec: Math.min(nextDur - 0.2, prev.beatTimeSec),
                  }));
                }}
                className="w-full accent-[var(--btn-primary)]"
              />
            </label>

            <label className="block">
              <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
                <span>{ui.beatTimeLabel}</span>
                <span dir="ltr" className="font-mono-tabular font-bold text-[var(--text-primary)]">
                  {state.beatTimeSec.toFixed(2)}s
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={Math.max(0.5, state.durationSec - 0.2)}
                step={0.05}
                value={state.beatTimeSec}
                onChange={(e) =>
                  setState((prev) => ({ ...prev, beatTimeSec: Number(e.target.value) }))
                }
                className="w-full accent-[var(--btn-primary)]"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
                  <span>{ui.holdBeforeLabel}</span>
                  <span dir="ltr" className="font-mono-tabular font-bold">
                    {state.holdBeforeSec.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={4}
                  step={0.1}
                  value={state.holdBeforeSec}
                  onChange={(e) =>
                    setState((prev) => ({ ...prev, holdBeforeSec: Number(e.target.value) }))
                  }
                  className="w-full accent-[var(--btn-primary)]"
                />
              </label>
              <label className="block">
                <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
                  <span>{ui.holdAfterLabel}</span>
                  <span dir="ltr" className="font-mono-tabular font-bold">
                    {state.holdAfterSec.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={4}
                  step={0.1}
                  value={state.holdAfterSec}
                  onChange={(e) =>
                    setState((prev) => ({ ...prev, holdAfterSec: Number(e.target.value) }))
                  }
                  className="w-full accent-[var(--btn-primary)]"
                />
              </label>
            </div>
          </div>

          {/* Style-specific controls */}
          {state.style === 'beat-drop' && (
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
                  <span>{ui.shakeLabel}</span>
                  <span dir="ltr" className="font-mono-tabular">
                    {Math.round(state.shakeIntensity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={state.shakeIntensity}
                  onChange={(e) =>
                    setState((prev) => ({ ...prev, shakeIntensity: Number(e.target.value) }))
                  }
                  className="w-full accent-[var(--btn-primary)]"
                />
              </label>
              <label className="block">
                <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
                  <span>{ui.flashLabel}</span>
                  <span dir="ltr" className="font-mono-tabular">
                    {state.flashFrames}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={6}
                  step={1}
                  value={state.flashFrames}
                  onChange={(e) =>
                    setState((prev) => ({ ...prev, flashFrames: Number(e.target.value) }))
                  }
                  className="w-full accent-[var(--btn-primary)]"
                />
              </label>
            </div>
          )}

          {state.style === 'spring-bounce' && (
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
                  <span>{ui.stiffnessLabel}</span>
                  <span dir="ltr" className="font-mono-tabular">{state.springStiffness}</span>
                </div>
                <input
                  type="range"
                  min={80}
                  max={420}
                  step={10}
                  value={state.springStiffness}
                  onChange={(e) =>
                    setState((prev) => ({ ...prev, springStiffness: Number(e.target.value) }))
                  }
                  className="w-full accent-[var(--btn-primary)]"
                />
              </label>
              <label className="block">
                <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
                  <span>{ui.dampingLabel}</span>
                  <span dir="ltr" className="font-mono-tabular">{state.springDamping}</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={36}
                  step={1}
                  value={state.springDamping}
                  onChange={(e) =>
                    setState((prev) => ({ ...prev, springDamping: Number(e.target.value) }))
                  }
                  className="w-full accent-[var(--btn-primary)]"
                />
              </label>
            </div>
          )}

          {state.style === 'alternating' && (
            <label className="block">
              <div className="mb-1 flex justify-between text-[var(--text-secondary)]">
                <span>{ui.altCountLabel}</span>
                <span dir="ltr" className="font-mono-tabular">{state.alternateCount}</span>
              </div>
              <input
                type="range"
                min={2}
                max={12}
                step={1}
                value={state.alternateCount}
                onChange={(e) =>
                  setState((prev) => ({ ...prev, alternateCount: Number(e.target.value) }))
                }
                className="w-full accent-[var(--btn-primary)]"
              />
            </label>
          )}

          {state.style === 'laser-scan' && (
            <label className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">Laser</span>
              <input
                type="color"
                value={state.laserColor}
                onChange={(e) => setState((prev) => ({ ...prev, laserColor: e.target.value }))}
                className="h-7 w-12 cursor-pointer rounded border border-[var(--border-subtle)] bg-transparent"
              />
            </label>
          )}

          {state.style === 'split-zoom' && (
            <p className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-2 text-[11px] text-sky-300">
              {ui.focalHint}
            </p>
          )}

          {/* Easing */}
          <label className="block">
            <span className="mb-1 block text-[var(--text-secondary)]">{ui.easingLabel}</span>
            <select
              value={state.easing}
              onChange={(e) =>
                setState((prev) => ({ ...prev, easing: e.target.value as EasingMode }))
              }
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
            >
              <option value="cubic-out">Cubic Out</option>
              <option value="ease-in-out">Ease In-Out</option>
              <option value="linear">Linear</option>
              <option value="spring">Spring</option>
            </select>
          </label>
        </div>
      )}

      {activeControlTab === 'labels' && (
        <div className="space-y-3 text-xs">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={state.labels.enabled}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  labels: { ...prev.labels, enabled: e.target.checked },
                }))
              }
              className="h-4 w-4 accent-[var(--btn-primary)]"
            />
            <span className="font-semibold text-[var(--text-primary)]">{ui.showLabelsLabel}</span>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-[var(--text-secondary)]">{ui.beforeInputLabel}</span>
              <input
                type="text"
                value={state.labels.beforeText}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    labels: { ...prev.labels, beforeText: e.target.value },
                  }))
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-[var(--text-primary)]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[var(--text-secondary)]">{ui.afterInputLabel}</span>
              <input
                type="text"
                value={state.labels.afterText}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    labels: { ...prev.labels, afterText: e.target.value },
                  }))
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-[var(--text-primary)]"
              />
            </label>
          </div>

          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={state.labels.showHook}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  labels: { ...prev.labels, showHook: e.target.checked },
                }))
              }
              className="h-4 w-4 accent-[var(--btn-primary)]"
            />
            <span className="font-semibold text-[var(--text-primary)]">{ui.showHookLabel}</span>
          </label>

          <input
            type="text"
            placeholder={ui.hookInputLabel}
            value={state.labels.hookText}
            onChange={(e) =>
              setState((prev) => ({
                ...prev,
                labels: { ...prev.labels, hookText: e.target.value },
              }))
            }
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-[var(--text-primary)]"
          />

          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'top', label: ui.labelPosTop },
                { id: 'bottom', label: ui.labelPosBottom },
                { id: 'corners', label: ui.labelPosCorners },
              ] as Array<{ id: LabelPosition; label: string }>
            ).map((pos) => (
              <button
                key={pos.id}
                type="button"
                onClick={() =>
                  setState((prev) => ({
                    ...prev,
                    labels: { ...prev.labels, position: pos.id },
                  }))
                }
                className={`rounded-lg border px-2 py-1.5 font-semibold ${
                  state.labels.position === pos.id
                    ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)] text-white'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                }`}
              >
                {pos.label}
              </button>
            ))}
          </div>

          <label className="flex cursor-pointer items-center gap-2 pt-1">
            <input
              type="checkbox"
              checked={state.showWatermark}
              onChange={(e) =>
                setState((prev) => ({ ...prev, showWatermark: e.target.checked }))
              }
              className="h-4 w-4 accent-[var(--btn-primary)]"
            />
            <span className="text-[var(--text-secondary)]">{ui.watermarkLabel}</span>
          </label>
        </div>
      )}

      {activeControlTab === 'audio' && (
        <div className="space-y-3 text-xs">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={includeAudio}
              onChange={(e) => setIncludeAudio(e.target.checked)}
              className="h-4 w-4 accent-[var(--btn-primary)]"
            />
            <Volume2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span className="font-semibold text-[var(--text-primary)]">{ui.includeAudioLabel}</span>
          </label>

          {/* Add synthesized hook buttons */}
          <div>
            <p className="mb-1.5 text-[var(--text-secondary)]">{ui.addSoundLabel}</p>
            <div className="flex flex-wrap gap-1.5">
              {(['whoosh', 'riser', 'bass-drop', 'camera-click', 'sparkle'] as HookSoundKind[]).map(
                (kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => handleAddHookSound(kind)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    <Plus className="h-3 w-3 text-[var(--accent-text)]" />
                    <span>{soundLabel(kind)}</span>
                  </button>
                )
              )}
            </div>
          </div>

          {/* Active hook list */}
          {audioHooks.length > 0 && (
            <div className="max-h-36 space-y-1.5 overflow-y-auto pe-1">
              {audioHooks.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5"
                >
                  <button
                    type="button"
                    onClick={() => audioCtrlRef.current?.playOneShot(h.kind, h.volume)}
                    className="shrink-0 font-bold text-[var(--accent-text)] hover:underline"
                  >
                    {soundLabel(h.kind)}
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={state.durationSec}
                    step={0.1}
                    dir="ltr"
                    value={h.timeSec}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setAudioHooks((prev) =>
                        prev.map((item) =>
                          item.id === h.id ? { ...item, timeSec: Math.max(0, val) } : item
                        )
                      );
                    }}
                    className="w-14 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1 py-0.5 text-center font-mono-tabular"
                  />
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={h.volume}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setAudioHooks((prev) =>
                        prev.map((item) => (item.id === h.id ? { ...item, volume: val } : item))
                      );
                    }}
                    className="flex-1 accent-[var(--btn-primary)]"
                  />
                  <button
                    type="button"
                    onClick={() => setAudioHooks((prev) => prev.filter((item) => item.id !== h.id))}
                    className="text-[var(--text-secondary)] hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Optional Uploaded Audio Track */}
          <div className="border-t border-[var(--border-subtle)] pt-3">
            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => void handleUploadAudio(e.target.files?.[0])}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => audioInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <Upload className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>{ui.uploadAudioBtn}</span>
              </button>
              {uploadedAudioName && (
                <button
                  type="button"
                  onClick={() => {
                    setUploadedAudioName(null);
                    setUploadedAudioBuffer(null);
                    setUploadedAudioPeaks(null);
                  }}
                  className="text-rose-400 hover:underline"
                >
                  {ui.removeAudioBtn}
                </button>
              )}
            </div>
            {uploadedAudioName && uploadedAudioBuffer && (
              <div className="mt-2 space-y-2">
                <p className="truncate text-[11px] text-[var(--text-secondary)]">
                  {uploadedAudioName}
                </p>
                <canvas
                  ref={waveformCanvasRef}
                  width={320}
                  height={56}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const frac = clamp01((e.clientX - rect.left) / rect.width);
                    setUploadedAudioOffsetSec(
                      Number((frac * uploadedAudioBuffer.duration).toFixed(2))
                    );
                  }}
                  className="h-14 w-full cursor-pointer rounded-lg border border-[var(--border-subtle)]"
                />
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-[11px] text-[var(--text-secondary)]">
                    {ui.audioOffsetLabel}: <strong dir="ltr">{uploadedAudioOffsetSec}s</strong>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={uploadedAudioGain}
                    onChange={(e) => setUploadedAudioGain(Number(e.target.value))}
                    className="flex-1 accent-[var(--btn-primary)]"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeControlTab === 'align' && (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAutoAlign}
              className="inline-flex items-center gap-1.5 rounded-lg brand-gradient px-3 py-2 font-bold text-white"
            >
              <AlignCenter className="h-3.5 w-3.5" />
              <span>{ui.autoAlignBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAlignment(null);
                setState((prev) => ({
                  ...prev,
                  transformA: { fit: 'cover', zoom: 1, offsetX: 0, offsetY: 0 },
                  transformB: { fit: 'cover', zoom: 1, offsetX: 0, offsetY: 0 },
                }));
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 font-semibold text-[var(--text-secondary)]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{ui.resetTransformsBtn}</span>
            </button>
          </div>

          {alignment && (
            <div
              className={`flex items-center gap-2 rounded-lg border p-2.5 ${
                alignment.aligned
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                {alignment.aligned ? ui.alignedBadge : ui.alignLowBadge}{' '}
                <span dir="ltr" className="font-mono-tabular">
                  ({alignment.dxPx}px, {alignment.dyPx}px)
                </span>
              </span>
            </div>
          )}

          {(['A', 'B'] as const).map((slot) => {
            const tr = slot === 'A' ? state.transformA : state.transformB;
            const update = (patch: Partial<typeof tr>) =>
              setState((prev) =>
                slot === 'A'
                  ? { ...prev, transformA: { ...prev.transformA, ...patch } }
                  : { ...prev, transformB: { ...prev.transformB, ...patch } }
              );
            return (
              <div
                key={slot}
                className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[var(--text-primary)]">
                    {slot === 'A' ? ui.imageALabel : ui.imageBLabel}
                  </span>
                  <div className="flex gap-1">
                    {(['cover', 'contain'] as FitMode[]).map((fit) => (
                      <button
                        key={fit}
                        type="button"
                        onClick={() => update({ fit })}
                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                          tr.fit === fit
                            ? 'bg-[var(--btn-primary)] text-white'
                            : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {fit === 'cover' ? ui.fitCover : ui.fitContain}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block">
                  <span className="text-[10px] text-[var(--text-secondary)]">
                    Zoom: <strong dir="ltr">{tr.zoom.toFixed(2)}×</strong>
                  </span>
                  <input
                    type="range"
                    min={0.5}
                    max={2.5}
                    step={0.05}
                    value={tr.zoom}
                    onChange={(e) => update({ zoom: Number(e.target.value) })}
                    className="w-full accent-[var(--btn-primary)]"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[10px] text-[var(--text-secondary)]">X</span>
                    <input
                      type="range"
                      min={-0.35}
                      max={0.35}
                      step={0.005}
                      value={tr.offsetX}
                      onChange={(e) => update({ offsetX: Number(e.target.value) })}
                      className="w-full accent-[var(--btn-primary)]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-[var(--text-secondary)]">Y</span>
                    <input
                      type="range"
                      min={-0.35}
                      max={0.35}
                      step={0.005}
                      value={tr.offsetY}
                      onChange={(e) => update({ offsetY: Number(e.target.value) })}
                      className="w-full accent-[var(--btn-primary)]"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5" dir={isRtl ? 'rtl' : 'ltr'}>
      {/* Viral One-Click Format Templates */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="mb-2.5 flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
          <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
          <span>{ui.templatesTitle}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {templateButtons.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => handleApplyTemplate(tpl.id)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--btn-primary)] hover:text-[var(--accent-text)]"
            >
              {tpl.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 xl:items-start">
        {/* Live Preview & Timeline */}
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 md:p-5 xl:col-span-8">
          {/* Preview Canvas Stage */}
          <div className="flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-black/90 p-3">
            <canvas
              ref={previewCanvasRef}
              width={previewDims.width}
              height={previewDims.height}
              onPointerDown={handleCanvasPointer}
              className="max-h-[480px] w-auto max-w-full cursor-pointer rounded-lg shadow-2xl"
            />
          </div>

          {/* Playback & Timeline Bar */}
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setState((prev) => ({ ...prev, manualSplitOverride: null }));
                    setIsPlaying((p) => !p);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg brand-gradient px-4 py-2 text-xs font-bold text-white"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{isPlaying ? ui.pauseBtn : ui.playBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setState((prev) => ({
                      ...prev,
                      beatTimeSec: Math.max(
                        0.2,
                        Math.min(prev.durationSec - 0.2, Number(currentTimeSec.toFixed(2)))
                      ),
                    }));
                    audioCtrlRef.current?.playOneShot('bass-drop', 0.6);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/20"
                >
                  <Zap className="h-3.5 w-3.5" />
                  <span>{ui.tapBeatBtn}</span>
                </button>
                <span dir="ltr" className="font-mono-tabular text-xs font-bold text-[var(--text-secondary)]">
                  {currentTimeSec.toFixed(2)}s / {totalCycleSec.toFixed(2)}s
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, loop: !prev.loop }))}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-semibold ${
                    state.loop
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Repeat className="h-3 w-3" />
                  <span>{ui.loopLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, pingPong: !prev.pingPong }))}
                  className={`rounded-lg border px-2.5 py-1.5 font-semibold ${
                    state.pingPong
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {ui.pingPongLabel}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setState((prev) => ({ ...prev, showSafeZones: !prev.showSafeZones }))
                  }
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-semibold ${
                    state.showSafeZones
                      ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Eye className="h-3 w-3" />
                  <span>{ui.safeZoneLabel}</span>
                </button>
              </div>
            </div>

            {/* Scrubber with Beat Marker */}
            <div className="relative pt-2" dir="ltr">
              <div
                className="pointer-events-none absolute top-0 h-3 w-0.5 bg-amber-400"
                style={{ left: `${clamp01(state.beatTimeSec / Math.max(0.5, totalCycleSec)) * 100}%` }}
                title="Beat drop"
              />
              {audioHooks.map((h) => (
                <div
                  key={h.id}
                  className="pointer-events-none absolute top-0 h-2 w-1 rounded-full bg-purple-400"
                  style={{ left: `${clamp01(h.timeSec / Math.max(0.5, totalCycleSec)) * 100}%` }}
                />
              ))}
              <input
                type="range"
                min={0}
                max={totalCycleSec}
                step={0.02}
                value={currentTimeSec}
                onChange={(e) => {
                  setIsPlaying(false);
                  setState((prev) => ({ ...prev, manualSplitOverride: null }));
                  setCurrentTimeSec(Number(e.target.value));
                }}
                className="w-full accent-[var(--btn-primary)]"
              />
            </div>
          </div>

          {/* Export Settings & Action Bar */}
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                <Film className="h-4 w-4 text-[var(--accent-text)]" />
                <span>{ui.exportTitle}</span>
              </h3>
              <button
                type="button"
                onClick={() => setControlsOpenMobile(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] xl:hidden"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>{ui.controlsToggleMobile}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
              <label className="block">
                <span className="mb-1 block text-[var(--text-secondary)]">{ui.aspectLabel}</span>
                <select
                  value={state.aspect}
                  onChange={(e) =>
                    setState((prev) => ({ ...prev, aspect: e.target.value as AspectPreset }))
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono-tabular text-[var(--text-primary)]"
                >
                  <option value="9:16">9:16 (Reels/TikTok)</option>
                  <option value="4:5">4:5 (Feed)</option>
                  <option value="1:1">1:1 (Square)</option>
                  <option value="16:9">16:9 (YouTube)</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[var(--text-secondary)]">{ui.resolutionLabel}</span>
                <select
                  value={state.resolution}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      resolution: e.target.value as ResolutionPreset,
                    }))
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono-tabular text-[var(--text-primary)]"
                >
                  <option value="1080p">1080p</option>
                  <option value="720p">720p</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[var(--text-secondary)]">{ui.fpsLabel}</span>
                <select
                  value={state.fps}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      fps: Number(e.target.value) === 30 ? 30 : 60,
                    }))
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono-tabular text-[var(--text-primary)]"
                >
                  <option value={60}>60 fps</option>
                  <option value={30}>30 fps</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[var(--text-secondary)]">{ui.formatLabel}</span>
                <select
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value as ExportContainerFormat)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono-tabular text-[var(--text-primary)]"
                >
                  <option value="mp4">MP4 (H.264)</option>
                  <option value="webm">WebM (VP9)</option>
                </select>
              </label>
            </div>

            {capabilities && !capabilities.hasWebCodecsVideo && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>{ui.realtimeFallbackNotice}</span>
              </div>
            )}

            {exporting && exportProgress && (
              <div className="space-y-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
                <div className="flex justify-between font-semibold">
                  <span>{ui.exportingLabel}</span>
                  <span dir="ltr" className="font-mono-tabular">
                    {Math.round(exportProgress.fraction * 100)}% · {ui.etaLabel(exportProgress.etaSec)}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-page)]">
                  <div
                    className="h-full rounded-full brand-gradient transition-all"
                    style={{ width: `${Math.round(exportProgress.fraction * 100)}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {exporting ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-rose-500/50 bg-rose-500/15 px-5 py-2 text-xs font-bold text-rose-300"
                >
                  <X className="h-4 w-4" />
                  <span>{ui.cancelExportBtn}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleExportVideo()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg brand-gradient px-5 py-2 text-sm font-bold text-white hover:opacity-90"
                >
                  <Download className="h-4 w-4" />
                  <span>{ui.exportVideoBtn}</span>
                </button>
              )}

              {lastExport && !exporting && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      downloadBlob(lastExport.blob, `before-after-reveal.${lastExport.extension}`)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{ui.downloadVideoBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareLastExport()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)]"
                  >
                    <Share2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>{ui.shareVideoBtn}</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => void handleExportSideBySide('image/png')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <ImageIcon className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>{ui.exportSideBySidePng}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleExportSideBySide('image/jpeg')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <ImageIcon className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>{ui.exportSideBySideJpg}</span>
              </button>
              <button
                type="button"
                onClick={handleExportHtmlSlider}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <Code2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>{ui.exportHtmlSlider}</span>
              </button>
            </div>

            {statusMsg && (
              <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                <span>{statusMsg}</span>
              </p>
            )}
            {errorMsg && (
              <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-400">
                <AlertTriangle className="h-4 w-4" />
                <span>{errorMsg}</span>
              </p>
            )}
          </div>
        </div>

        {/* Desktop Controls Sidebar */}
        <div className="hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 xl:sticky xl:top-[72px] xl:col-span-4 xl:block">
          {controlsBody}
        </div>
      </div>

      {/* Mobile Bottom Sheet Controls */}
      {controlsOpenMobile && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-sm xl:hidden"
          onClick={() => setControlsOpenMobile(false)}
        >
          <div
            className="max-h-[82vh] w-full overflow-y-auto rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                {ui.controlsToggleMobile}
              </h3>
              <button
                type="button"
                onClick={() => setControlsOpenMobile(false)}
                className="rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {controlsBody}
          </div>
        </div>
      )}
    </div>
  );
}
