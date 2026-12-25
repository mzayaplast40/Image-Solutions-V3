import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Download,
  Film,
  GripVertical,
  Layers,
  Loader2,
  Minimize2,
  Play,
  Plus,
  Scissors,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { VIDEO_MERGER_UI } from '../../i18n/videoMergerStrings.ts';
import { extractLangPrefix } from '../../i18n/languages.ts';
import { TOOLS } from '../../registry/tools.ts';
import { getToolSeoHref } from '../../config/seo-tools-config.ts';
import { consumeWorkflowHandoff, setWorkflowHandoff } from '../../lib/workflowHandoff.ts';
import { formatFileSize } from '../../lib/screenRecorderEngine.ts';
import {
  clampClipTrim,
  computeFadeAlpha,
  computeMergeCanvasSize,
  estimateMergedSizeBytes,
  formatMergeClock,
  generateDemoMergeClip,
  mergeVideoClipsInBrowser,
  paintVideoFrameToCanvas,
  probeVideoClip,
  reorderClips,
  totalMergedDuration,
  type MergeAspectMode,
  type MergeBgMode,
  type MergeClipItem,
  type MergeOutputFormat,
  type MergeQuality,
  type MergeResult,
} from '../../lib/videoMergerEngine.ts';

const ASPECT_OPTIONS: readonly MergeAspectMode[] = ['first', '16:9', '9:16', '1:1', '4:5'];
const FADE_OPTIONS: readonly number[] = [0, 0.3, 0.6, 1];

export function VideoMergerWorkbench() {
  const { lang } = useApp();
  const ui = VIDEO_MERGER_UI[lang] || VIDEO_MERGER_UI.en;
  const navigate = useNavigate();
  const location = useLocation();
  const langPrefix = extractLangPrefix(location.pathname);
  const toolById = useMemo(() => new Map(TOOLS.map((t) => [t.id, t])), []);

  const [clips, setClips] = useState<MergeClipItem[]>([]);
  const [aspect, setAspect] = useState<MergeAspectMode>('16:9');
  const [bgMode, setBgMode] = useState<MergeBgMode>('blur');
  const [fadeSec, setFadeSec] = useState<number>(0.3);
  const [quality, setQuality] = useState<MergeQuality>('720p');
  const [format, setFormat] = useState<MergeOutputFormat>('webm');
  const [keepAudio, setKeepAudio] = useState<boolean>(true);

  const [isDraggingFiles, setIsDraggingFiles] = useState<boolean>(false);
  const [dragClipIdx, setDragClipIdx] = useState<number | null>(null);
  const [isLoadingDemo, setIsLoadingDemo] = useState<boolean>(false);
  const [isPreviewing, setIsPreviewing] = useState<boolean>(false);
  const [previewClipIdx, setPreviewClipIdx] = useState<number>(0);
  const [isMerging, setIsMerging] = useState<boolean>(false);
  const [mergePct, setMergePct] = useState<number>(0);
  const [mergingIdx, setMergingIdx] = useState<number>(0);
  const [result, setResult] = useState<MergeResult | null>(null);
  const [notice, setNotice] = useState<{ tone: 'info' | 'warn' | 'ok'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewCancelRef = useRef<boolean>(false);
  const mergeCancelRef = useRef<boolean>(false);
  const clipsRef = useRef<MergeClipItem[]>([]);
  const resultUrlRef = useRef<string | null>(null);

  clipsRef.current = clips;
  resultUrlRef.current = result?.url ?? null;

  const totalDur = useMemo(() => totalMergedDuration(clips), [clips]);
  const estBytes = useMemo(() => estimateMergedSizeBytes(totalDur, quality), [quality, totalDur]);
  const targetDims = useMemo(
    () =>
      computeMergeCanvasSize(
        aspect,
        clips[0]?.width ?? 1280,
        clips[0]?.height ?? 720,
        quality
      ),
    [aspect, clips, quality]
  );

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      previewCancelRef.current = true;
      mergeCancelRef.current = true;
      clipsRef.current.forEach((c) => URL.revokeObjectURL(c.url));
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    };
  }, []);

  const addVideoFiles = useCallback(
    async (fileList: File[]) => {
      const videoFiles = fileList.filter(
        (f) => f.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v)$/i.test(f.name)
      );
      if (!videoFiles.length) {
        setNotice({ tone: 'warn', text: ui.unsupportedClipNotice });
        return;
      }

      setNotice(null);
      const added: MergeClipItem[] = [];
      let failed = 0;
      for (const file of videoFiles) {
        try {
          const item = await probeVideoClip(file);
          added.push(item);
        } catch {
          failed += 1;
        }
      }

      if (added.length > 0) {
        setClips((prev) => [...prev, ...added]);
        setResult((prev) => {
          if (prev) URL.revokeObjectURL(prev.url);
          return null;
        });
      }
      if (failed > 0) {
        setNotice({ tone: 'warn', text: ui.unsupportedClipNotice });
      }
    },
    [ui.unsupportedClipNotice]
  );

  // Accept incoming video handoff from other tools (e.g., Screen Recorder)
  const handoffConsumedRef = useRef(false);
  useEffect(() => {
    if (handoffConsumedRef.current) return;
    handoffConsumedRef.current = true;
    const handoff = consumeWorkflowHandoff('video', 'video-merger-joiner');
    if (handoff?.files?.length) {
      void addVideoFiles(handoff.files);
    }
  }, [addVideoFiles]);

  const handleLoadDemo = async () => {
    if (isLoadingDemo || isMerging) return;
    setIsLoadingDemo(true);
    setNotice(null);
    try {
      const [clipA, clipB] = await Promise.all([
        generateDemoMergeClip('landscape'),
        generateDemoMergeClip('portrait'),
      ]);
      await addVideoFiles([clipA, clipB]);
    } catch {
      setNotice({ tone: 'warn', text: ui.unsupportedClipNotice });
    } finally {
      setIsLoadingDemo(false);
    }
  };

  const stopSequentialPreview = useCallback(() => {
    previewCancelRef.current = true;
    setIsPreviewing(false);
    if (previewVideoRef.current) {
      previewVideoRef.current.pause();
      previewVideoRef.current.src = '';
    }
  }, []);

  const startSequentialPreview = async () => {
    if (!clips.length) {
      setNotice({ tone: 'info', text: ui.needMoreNotice });
      return;
    }
    setNotice(null);
    setResult((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
    previewCancelRef.current = false;
    setIsPreviewing(true);

    const canvas = previewCanvasRef.current;
    const video = previewVideoRef.current;
    if (!canvas || !video) {
      setIsPreviewing(false);
      return;
    }
    canvas.width = targetDims.width;
    canvas.height = targetDims.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setIsPreviewing(false);
      return;
    }

    try {
      for (let i = 0; i < clips.length; i++) {
        if (previewCancelRef.current) break;
        const clip = clips[i];
        setPreviewClipIdx(i);
        const clipDur = Math.max(0.1, clip.trimEnd - clip.trimStart);
        video.muted = clip.muted || !keepAudio;
        video.src = clip.url;

        await new Promise<void>((resolve) => {
          video.onloadedmetadata = () => resolve();
          video.onerror = () => resolve();
          window.setTimeout(resolve, 6000);
        });
        if (previewCancelRef.current) break;

        video.currentTime = Math.max(0, clip.trimStart);
        await new Promise<void>((resolve) => {
          video.onseeked = () => resolve();
          window.setTimeout(resolve, 500);
        });
        await video.play().catch(() => undefined);

        await new Promise<void>((resolve) => {
          let rafId = 0;
          const tick = () => {
            if (previewCancelRef.current) {
              video.pause();
              cancelAnimationFrame(rafId);
              resolve();
              return;
            }
            const rel = Math.max(0, video.currentTime - clip.trimStart);
            const alpha = computeFadeAlpha(rel, clipDur, fadeSec, i === 0, i === clips.length - 1);
            paintVideoFrameToCanvas(
              ctx,
              video,
              video.videoWidth || clip.width,
              video.videoHeight || clip.height,
              canvas.width,
              canvas.height,
              bgMode,
              alpha
            );
            if (video.ended || video.currentTime >= clip.trimEnd - 0.04) {
              video.pause();
              cancelAnimationFrame(rafId);
              resolve();
              return;
            }
            rafId = requestAnimationFrame(tick);
          };
          rafId = requestAnimationFrame(tick);
        });
      }
    } finally {
      video.pause();
      setIsPreviewing(false);
    }
  };

  const handleStartMerge = async () => {
    if (!clips.length) {
      setNotice({ tone: 'info', text: ui.needMoreNotice });
      return;
    }
    stopSequentialPreview();
    setNotice(null);
    setResult((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
    mergeCancelRef.current = false;
    setIsMerging(true);
    setMergePct(0);
    setMergingIdx(0);

    try {
      const merged = await mergeVideoClipsInBrowser(
        clips,
        { aspect, bgMode, fadeSec, quality, format, keepAudio },
        {
          onProgress: (pct, idx) => {
            setMergePct(pct);
            setMergingIdx(idx);
          },
          shouldCancel: () => mergeCancelRef.current,
        }
      );
      setResult(merged);
      if (merged.isFallback) {
        setNotice({ tone: 'info', text: ui.mp4FallbackNotice });
      } else {
        setNotice({ tone: 'ok', text: ui.mergedReadyHeading });
      }
    } catch (err) {
      if (!(err instanceof Error && err.message === 'CANCELLED')) {
        setNotice({ tone: 'warn', text: ui.unsupportedClipNotice });
      }
    } finally {
      setIsMerging(false);
    }
  };

  const handleDownloadResult = () => {
    if (!result) return;
    const a = document.createElement('a');
    a.href = result.url;
    a.download = result.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleHandoff = (targetId: 'video-trimmer-aspect-resizer' | 'video-to-audio') => {
    if (!result) return;
    const file = new File([result.blob], result.filename, { type: result.mimeType });
    setWorkflowHandoff(targetId, 'video', [file], 'video-merger-joiner');
    const targetTool = toolById.get(targetId);
    const href = targetTool
      ? getToolSeoHref(targetTool, langPrefix)
      : `${langPrefix ? `/${langPrefix}` : ''}/${targetId}`;
    navigate(href);
  };

  const handleUpdateClipTrim = (id: string, field: 'trimStart' | 'trimEnd', rawVal: number) => {
    setClips((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const nextStart = field === 'trimStart' ? rawVal : c.trimStart;
        const nextEnd = field === 'trimEnd' ? rawVal : c.trimEnd;
        const clamped = clampClipTrim(nextStart, nextEnd, c.durationSec);
        return { ...c, ...clamped };
      })
    );
  };

  const handleToggleMuteClip = (id: string) => {
    setClips((prev) => prev.map((c) => (c.id === id ? { ...c, muted: !c.muted } : c)));
  };

  const handleRemoveClip = (id: string) => {
    setClips((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((c) => c.id !== id);
    });
  };

  const handleMoveClip = (fromIdx: number, toIdx: number) => {
    setClips((prev) => reorderClips(prev, fromIdx, toIdx));
  };

  const handleClearAll = () => {
    stopSequentialPreview();
    mergeCancelRef.current = true;
    clips.forEach((c) => URL.revokeObjectURL(c.url));
    if (result) URL.revokeObjectURL(result.url);
    setClips([]);
    setResult(null);
    setNotice(null);
  };

  return (
    <div className="space-y-4">
      {/* Hidden video element for sequential canvas preview */}
      <video ref={previewVideoRef} className="hidden" playsInline />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) void addVideoFiles(files);
          e.target.value = '';
        }}
      />

      {/* Sticky Top Action Toolbar */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 py-3 shadow-sm backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{ui.badgeLocal}</span>
          </span>
          {clips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 font-semibold text-[var(--text-primary)]">
                {ui.clipsCountLabel}: <strong className="font-mono-tabular">{clips.length}</strong>
              </span>
              <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 font-mono-tabular font-semibold text-[var(--text-primary)]">
                {formatMergeClock(totalDur)}
              </span>
              <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 font-mono-tabular text-[var(--text-secondary)]">
                ~{formatFileSize(estBytes)}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {clips.length > 0 && !isMerging && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-rose-500/40 hover:text-rose-500"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{ui.clearAllBtn}</span>
            </button>
          )}

          {isMerging ? (
            <button
              type="button"
              onClick={() => {
                mergeCancelRef.current = true;
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700"
            >
              <Square className="h-3 w-3 fill-current" />
              <span>{ui.cancelBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={clips.length === 0}
              onClick={() => void handleStartMerge()}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--btn-primary)] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--btn-primary-hover)] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
            >
              <Layers className="h-4 w-4" />
              <span>{ui.mergeBtn}</span>
            </button>
          )}

          {result && !isMerging && (
            <button
              type="button"
              onClick={handleDownloadResult}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 sm:text-sm"
            >
              <Download className="h-4 w-4" />
              <span>{ui.downloadBtn}</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Notice */}
      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${
            notice.tone === 'warn'
              ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
              : notice.tone === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded p-0.5 opacity-70 hover:opacity-100"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Split View Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Settings Sidebar */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">{ui.settingsHeading}</h3>

            {/* Aspect Ratio */}
            <div>
              <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                {ui.aspectLabel}
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {ASPECT_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    disabled={isMerging}
                    onClick={() => setAspect(opt)}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
                      aspect === opt
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {opt === 'first' ? ui.aspectFirst : opt}
                  </button>
                ))}
              </div>
              <p className="mt-1 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                {targetDims.width} × {targetDims.height} px
              </p>
            </div>

            {/* Background Mode */}
            <div>
              <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                {ui.bgLabel}
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {(['blur', 'black'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    disabled={isMerging}
                    onClick={() => setBgMode(mode)}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-bold transition disabled:opacity-50 ${
                      bgMode === mode
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {mode === 'blur' ? ui.bgBlur : ui.bgBlack}
                  </button>
                ))}
              </div>
            </div>

            {/* Fade Transition */}
            <div>
              <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                {ui.fadeLabel}
              </span>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {FADE_OPTIONS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    disabled={isMerging}
                    onClick={() => setFadeSec(val)}
                    className={`rounded-lg border px-2 py-1.5 font-mono-tabular text-xs font-bold transition disabled:opacity-50 ${
                      fadeSec === val
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {val === 0 ? ui.fadeOff : `${val}s`}
                  </button>
                ))}
              </div>
            </div>

            {/* Output Format & Quality */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                  {ui.formatLabel}
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {(['webm', 'mp4'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      disabled={isMerging}
                      onClick={() => setFormat(fmt)}
                      className={`rounded-lg border px-2 py-1.5 text-xs font-bold uppercase transition disabled:opacity-50 ${
                        format === fmt
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                  {ui.qualityLabel}
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {(['720p', '1080p'] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={isMerging}
                      onClick={() => setQuality(q)}
                      className={`rounded-lg border px-2 py-1.5 font-mono-tabular text-xs font-bold transition disabled:opacity-50 ${
                        quality === q
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Keep Audio Toggle */}
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5 text-xs font-bold text-[var(--text-primary)]">
              <span>{ui.keepAudioLabel}</span>
              <input
                type="checkbox"
                checked={keepAudio}
                onChange={(e) => setKeepAudio(e.target.checked)}
                disabled={isMerging}
                className="h-4 w-4 accent-[var(--btn-primary)]"
              />
            </label>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            <span>{ui.privacyNote}</span>
          </div>
        </aside>

        {/* Right Stage & Clip Queue Column */}
        <section className="space-y-4 lg:col-span-8">
          {/* Upload Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFiles(true);
            }}
            onDragLeave={() => setIsDraggingFiles(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFiles(false);
              const files = Array.from(e.dataTransfer.files ?? []);
              if (files.length) void addVideoFiles(files);
            }}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed p-4 transition ${
              isDraggingFiles
                ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/40'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--purple-panel)] text-[var(--accent-text)]">
                <Upload className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-[var(--text-primary)]">{ui.uploadTitle}</p>
                <p className="text-xs text-[var(--text-secondary)]">{ui.uploadHint}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isMerging || isLoadingDemo}
                onClick={() => void handleLoadDemo()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--btn-primary)] disabled:opacity-50"
              >
                {isLoadingDemo ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                )}
                <span>{ui.loadDemoBtn}</span>
              </button>
              <button
                type="button"
                disabled={isMerging}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--btn-primary)] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[var(--btn-primary-hover)] disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{ui.addClipsBtn}</span>
              </button>
            </div>
          </div>

          {/* Live Preview / Result Stage */}
          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="relative aspect-video w-full overflow-hidden bg-zinc-950">
              <canvas
                ref={previewCanvasRef}
                width={1280}
                height={720}
                className={`h-full w-full object-contain ${isPreviewing ? 'block' : 'hidden'}`}
              />

              {result && !isPreviewing && !isMerging && (
                <video
                  key={result.url}
                  src={result.url}
                  controls
                  playsInline
                  className="h-full w-full bg-black object-contain"
                />
              )}

              {isMerging && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 p-6 text-center text-white backdrop-blur-sm">
                  <Loader2 className="h-10 w-10 animate-spin text-[var(--accent-text)]" />
                  <p className="mt-3 text-sm font-bold">
                    {ui.mergingClipNotice(Math.min(clips.length, mergingIdx + 1), clips.length)}
                  </p>
                  <div className="mt-3 h-2 w-64 max-w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-[var(--btn-primary)] transition-all duration-150"
                      style={{ width: `${mergePct}%` }}
                    />
                  </div>
                  <span className="mt-2 font-mono-tabular text-xs opacity-80">{mergePct}%</span>
                </div>
              )}

              {!isPreviewing && !result && !isMerging && (
                <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center text-zinc-200">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/5">
                    <Film className="h-7 w-7 text-[var(--accent-text)]" />
                  </div>
                  <h3 className="mt-3 text-base font-bold text-white">{ui.emptyStageTitle}</h3>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400">
                    {ui.emptyStageDesc}
                  </p>
                  {clips.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void startSequentialPreview()}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-4 py-2 text-xs font-bold text-white backdrop-blur transition hover:bg-white/25"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>{ui.previewSequenceBtn}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Stage Footer Bar */}
            {clips.length > 0 && !isMerging && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/80 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  {isPreviewing ? (
                    <button
                      type="button"
                      onClick={stopSequentialPreview}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <Square className="h-3 w-3 fill-current" />
                      <span>{ui.stopPreviewBtn}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startSequentialPreview()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>{ui.previewSequenceBtn}</span>
                    </button>
                  )}
                  {isPreviewing && (
                    <span className="font-mono-tabular text-xs font-semibold text-[var(--text-secondary)]">
                      #{previewClipIdx + 1} / {clips.length}
                    </span>
                  )}
                </div>

                {result && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono-tabular text-[var(--text-secondary)]">
                      {result.width}×{result.height} · {formatMergeClock(result.durationSec)} ·{' '}
                      {formatFileSize(result.sizeBytes)} · {result.extension.toUpperCase()}
                    </span>
                    <button
                      type="button"
                      onClick={handleDownloadResult}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{ui.downloadBtn}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Workflow Handoff Bar after Merge */}
            {result && !isMerging && (
              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--accent-text)]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{ui.handoffLabel}</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleHandoff('video-trimmer-aspect-resizer')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                >
                  <Scissors className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  <span>{ui.handoffTrimmer}</span>
                  <ArrowUpRight className="h-3 w-3 opacity-70" />
                </button>
                <button
                  type="button"
                  onClick={() => handleHandoff('video-to-audio')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                >
                  <Minimize2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  <span>{ui.handoffCompressor}</span>
                  <ArrowUpRight className="h-3 w-3 opacity-70" />
                </button>
              </div>
            )}
          </div>

          {/* Reorderable Clips Queue */}
          {clips.length > 0 && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="mb-3">
                <h4 className="text-sm font-bold text-[var(--text-primary)]">{ui.queueHeading}</h4>
                <p className="text-xs text-[var(--text-secondary)]">{ui.queueHint}</p>
              </div>

              <ul className="space-y-2.5">
                {clips.map((clip, idx) => (
                  <li
                    key={clip.id}
                    draggable={!isMerging}
                    onDragStart={() => setDragClipIdx(idx)}
                    onDragOver={(e) => {
                      e.preventDefault();
                    }}
                    onDrop={() => {
                      if (dragClipIdx !== null && dragClipIdx !== idx) {
                        handleMoveClip(dragClipIdx, idx);
                      }
                      setDragClipIdx(null);
                    }}
                    onDragEnd={() => setDragClipIdx(null)}
                    className={`flex flex-col gap-3 rounded-xl border p-3 transition sm:flex-row sm:items-center ${
                      dragClipIdx === idx
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/40 opacity-80'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-[var(--text-secondary)]" />
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--purple-panel)] font-mono-tabular text-xs font-bold text-[var(--accent-text)]">
                        {idx + 1}
                      </span>
                      {clip.thumbnailUrl ? (
                        <img
                          src={clip.thumbnailUrl}
                          alt={clip.name}
                          className="h-12 w-20 shrink-0 rounded-lg border border-[var(--border-subtle)] object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-20 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-zinc-500">
                          <Film className="h-5 w-5" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold text-[var(--text-primary)]">{clip.name}</p>
                        <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                          {clip.width}×{clip.height} · {formatMergeClock(clip.durationSec)} ·{' '}
                          {formatFileSize(clip.sizeBytes)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <label className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                          <span>{ui.trimStartLabel}</span>
                          <input
                            type="number"
                            min={0}
                            max={Math.max(0, clip.trimEnd - 0.1)}
                            step={0.1}
                            value={clip.trimStart}
                            disabled={isMerging}
                            onChange={(e) =>
                              handleUpdateClipTrim(clip.id, 'trimStart', parseFloat(e.target.value))
                            }
                            className="w-16 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 font-mono-tabular text-[var(--text-primary)] outline-none focus:border-[var(--btn-primary)]"
                          />
                        </label>
                        <label className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                          <span>{ui.trimEndLabel}</span>
                          <input
                            type="number"
                            min={Math.min(clip.durationSec, clip.trimStart + 0.1)}
                            max={clip.durationSec}
                            step={0.1}
                            value={clip.trimEnd}
                            disabled={isMerging}
                            onChange={(e) =>
                              handleUpdateClipTrim(clip.id, 'trimEnd', parseFloat(e.target.value))
                            }
                            className="w-16 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 font-mono-tabular text-[var(--text-primary)] outline-none focus:border-[var(--btn-primary)]"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={isMerging}
                          onClick={() => handleToggleMuteClip(clip.id)}
                          className={`inline-flex items-center gap-1 rounded border px-2 py-1 font-semibold transition ${
                            clip.muted
                              ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                          }`}
                        >
                          {clip.muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                          <span>{clip.muted ? ui.muteClip : ui.unmuteClip}</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 self-end sm:self-center">
                      <button
                        type="button"
                        disabled={idx === 0 || isMerging}
                        onClick={() => handleMoveClip(idx, idx - 1)}
                        aria-label={ui.moveUp}
                        title={ui.moveUp}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-primary)] hover:border-[var(--btn-primary)] disabled:opacity-40"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === clips.length - 1 || isMerging}
                        onClick={() => handleMoveClip(idx, idx + 1)}
                        aria-label={ui.moveDown}
                        title={ui.moveDown}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-primary)] hover:border-[var(--btn-primary)] disabled:opacity-40"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isMerging}
                        onClick={() => handleRemoveClip(clip.id)}
                        aria-label={ui.removeClip}
                        title={ui.removeClip}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:border-rose-500/40 hover:text-rose-500 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
