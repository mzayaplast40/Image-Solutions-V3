import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Copy,
  Download,
  Film,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Loader2,
  Minimize2,
  Music,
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
import { VIDEO_MERGER_PRO_UI } from '../../i18n/videoMergerProStrings.ts';
import { extractLangPrefix } from '../../i18n/languages.ts';
import { TOOLS } from '../../registry/tools.ts';
import { getToolSeoHref } from '../../config/seo-tools-config.ts';
import { consumeWorkflowHandoff, setWorkflowHandoff } from '../../lib/workflowHandoff.ts';
import { formatFileSize } from '../../lib/screenRecorderEngine.ts';
import {
  clampClipTrim,
  clampSlideDuration,
  clampVolume,
  computeFadeAlpha,
  computeMergeCanvasSize,
  computeTransitionProgress,
  duplicateClipItem,
  estimateMergedSizeBytes,
  formatMergeClock,
  generateDemoMergeClip,
  loadImageElement,
  mergeVideoClipsInBrowser,
  paintTransitionFrame,
  paintVideoFrameToCanvas,
  probeBackgroundAudio,
  probeImageSlide,
  probeVideoClip,
  reorderClips,
  totalMergedDuration,
  type MergeAspectMode,
  type MergeBgAudioTrack,
  type MergeBgMode,
  type MergeClipItem,
  type MergeFps,
  type MergeOutputFormat,
  type MergeQuality,
  type MergeResult,
  type MergeTransitionType,
} from '../../lib/videoMergerEngine.ts';

const ASPECT_OPTIONS: readonly MergeAspectMode[] = ['first', '16:9', '9:16', '1:1', '4:5'];
const FPS_OPTIONS: readonly MergeFps[] = [24, 30, 60];
const TRANSITION_DUR_PRESETS: readonly number[] = [0.5, 1.0, 1.5, 2.0];

function revokeUrlIfUnused(url: string, remaining: MergeClipItem[]) {
  if (!remaining.some((c) => c.url === url)) {
    URL.revokeObjectURL(url);
  }
}

export function VideoMergerWorkbench() {
  const { lang } = useApp();
  const ui = VIDEO_MERGER_UI[lang] || VIDEO_MERGER_UI.en;
  const pro = VIDEO_MERGER_PRO_UI[lang] || VIDEO_MERGER_PRO_UI.en;
  const navigate = useNavigate();
  const location = useLocation();
  const langPrefix = extractLangPrefix(location.pathname);
  const toolById = useMemo(() => new Map(TOOLS.map((t) => [t.id, t])), []);

  const [clips, setClips] = useState<MergeClipItem[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [aspect, setAspect] = useState<MergeAspectMode>('16:9');
  const [bgMode, setBgMode] = useState<MergeBgMode>('blur');
  const [transitionType, setTransitionType] = useState<MergeTransitionType>('crossfade');
  const [transitionSec, setTransitionSec] = useState<number>(0.5);
  const [quality, setQuality] = useState<MergeQuality>('720p');
  const [fps, setFps] = useState<MergeFps>(30);
  const [format, setFormat] = useState<MergeOutputFormat>('webm');
  const [keepAudio, setKeepAudio] = useState<boolean>(true);
  const [bgAudio, setBgAudio] = useState<MergeBgAudioTrack | null>(null);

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
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewBgAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewCancelRef = useRef<boolean>(false);
  const mergeCancelRef = useRef<boolean>(false);
  const clipsRef = useRef<MergeClipItem[]>([]);
  const bgAudioUrlRef = useRef<string | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const clipCardRefs = useRef<Record<string, HTMLLIElement | null>>({});

  clipsRef.current = clips;
  bgAudioUrlRef.current = bgAudio?.url ?? null;
  resultUrlRef.current = result?.url ?? null;

  const totalDur = useMemo(() => totalMergedDuration(clips), [clips]);
  const estBytes = useMemo(() => estimateMergedSizeBytes(totalDur, quality, fps), [fps, quality, totalDur]);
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

  // Clean up unique object URLs on unmount
  useEffect(() => {
    return () => {
      previewCancelRef.current = true;
      mergeCancelRef.current = true;
      const seen = new Set<string>();
      clipsRef.current.forEach((c) => {
        if (!seen.has(c.url)) {
          seen.add(c.url);
          URL.revokeObjectURL(c.url);
        }
      });
      if (bgAudioUrlRef.current) URL.revokeObjectURL(bgAudioUrlRef.current);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    };
  }, []);

  const addMediaFiles = useCallback(
    async (fileList: File[]) => {
      const videoFiles = fileList.filter(
        (f) => f.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v)$/i.test(f.name)
      );
      const imageFiles = fileList.filter(
        (f) => f.type.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(f.name)
      );

      if (!videoFiles.length && !imageFiles.length) {
        setNotice({ tone: 'warn', text: ui.unsupportedClipNotice });
        return;
      }

      setNotice(null);
      const added: MergeClipItem[] = [];
      let failedVideo = 0;
      let failedImage = 0;

      for (const file of fileList) {
        const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v)$/i.test(file.name);
        const isImage = file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(file.name);
        if (isVideo) {
          try {
            added.push(await probeVideoClip(file));
          } catch {
            failedVideo += 1;
          }
        } else if (isImage) {
          try {
            added.push(await probeImageSlide(file, 3));
          } catch {
            failedImage += 1;
          }
        }
      }

      if (added.length > 0) {
        setClips((prev) => [...prev, ...added]);
        setSelectedClipId((prev) => prev ?? added[0].id);
        setResult((prev) => {
          if (prev) URL.revokeObjectURL(prev.url);
          return null;
        });
      }
      if (failedVideo > 0) {
        setNotice({ tone: 'warn', text: ui.unsupportedClipNotice });
      } else if (failedImage > 0) {
        setNotice({ tone: 'warn', text: pro.unsupportedImageNotice });
      }
    },
    [pro.unsupportedImageNotice, ui.unsupportedClipNotice]
  );

  const handleUploadBgAudio = async (file: File) => {
    setNotice(null);
    try {
      const track = await probeBackgroundAudio(file);
      setBgAudio((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return track;
      });
    } catch {
      setNotice({ tone: 'warn', text: pro.bgAudioError });
    }
  };

  const handleRemoveBgAudio = () => {
    if (previewBgAudioRef.current) {
      previewBgAudioRef.current.pause();
    }
    setBgAudio((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
  };

  // Accept incoming video handoff from other tools (e.g., Screen Recorder)
  const handoffConsumedRef = useRef(false);
  useEffect(() => {
    if (handoffConsumedRef.current) return;
    handoffConsumedRef.current = true;
    const handoff = consumeWorkflowHandoff('video', 'video-merger-joiner');
    if (handoff?.files?.length) {
      void addMediaFiles(handoff.files);
    }
  }, [addMediaFiles]);

  const handleLoadDemo = async () => {
    if (isLoadingDemo || isMerging) return;
    setIsLoadingDemo(true);
    setNotice(null);
    try {
      const [clipA, clipB] = await Promise.all([
        generateDemoMergeClip('landscape'),
        generateDemoMergeClip('portrait'),
      ]);
      await addMediaFiles([clipA, clipB]);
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
    if (previewBgAudioRef.current) {
      previewBgAudioRef.current.pause();
      previewBgAudioRef.current.currentTime = 0;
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

    const frameCanvas = document.createElement('canvas');
    frameCanvas.width = canvas.width;
    frameCanvas.height = canvas.height;
    const frameCtx = frameCanvas.getContext('2d');

    const prevCanvas = document.createElement('canvas');
    prevCanvas.width = canvas.width;
    prevCanvas.height = canvas.height;
    const prevCtx = prevCanvas.getContext('2d');
    let hasPrevFrame = false;

    const bgEl = previewBgAudioRef.current;
    if (bgEl && bgAudio) {
      bgEl.src = bgAudio.url;
      bgEl.volume = clampVolume(bgAudio.volume);
      bgEl.loop = true;
      bgEl.currentTime = 0;
      void bgEl.play().catch(() => undefined);
    }

    try {
      for (let i = 0; i < clips.length; i++) {
        if (previewCancelRef.current) break;
        const clip = clips[i];
        setPreviewClipIdx(i);
        setSelectedClipId(clip.id);
        const clipDur = Math.max(0.1, clip.trimEnd - clip.trimStart);
        const isFirst = i === 0;
        const isLast = i === clips.length - 1;
        const activeTransType = isFirst ? 'cut' : transitionType;
        const effectiveTransSec = transitionType === 'cut' ? 0 : transitionSec;

        if (clip.kind === 'image') {
          const img = await loadImageElement(clip.url).catch(() => null);
          if (!img || previewCancelRef.current) continue;
          const startMs = performance.now();
          await new Promise<void>((resolve) => {
            let rafId = 0;
            const tick = () => {
              if (previewCancelRef.current) {
                cancelAnimationFrame(rafId);
                resolve();
                return;
              }
              const rel = (performance.now() - startMs) / 1000;
              const targetCtx = frameCtx ?? ctx;
              paintVideoFrameToCanvas(
                targetCtx,
                img,
                clip.width,
                clip.height,
                canvas.width,
                canvas.height,
                bgMode,
                1
              );
              if (frameCtx) {
                const transProg = computeTransitionProgress(rel, clipDur, effectiveTransSec);
                const fadeAlpha = computeFadeAlpha(rel, clipDur, effectiveTransSec, isFirst, isLast);
                paintTransitionFrame(
                  ctx,
                  hasPrevFrame ? prevCanvas : null,
                  frameCanvas,
                  canvas.width,
                  canvas.height,
                  transitionType === 'fade-black' ? 'fade-black' : activeTransType,
                  transProg,
                  fadeAlpha
                );
              }
              if (rel >= clipDur) {
                cancelAnimationFrame(rafId);
                resolve();
                return;
              }
              rafId = requestAnimationFrame(tick);
            };
            rafId = requestAnimationFrame(tick);
          });
        } else {
          video.muted = clip.muted || !keepAudio;
          video.volume = clampVolume(clip.volume);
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
              const transProg = computeTransitionProgress(rel, clipDur, effectiveTransSec);
              const fadeAlpha = computeFadeAlpha(rel, clipDur, effectiveTransSec, isFirst, isLast);
              const targetCtx = frameCtx ?? ctx;
              paintVideoFrameToCanvas(
                targetCtx,
                video,
                video.videoWidth || clip.width,
                video.videoHeight || clip.height,
                canvas.width,
                canvas.height,
                bgMode,
                1
              );
              if (frameCtx) {
                paintTransitionFrame(
                  ctx,
                  hasPrevFrame ? prevCanvas : null,
                  frameCanvas,
                  canvas.width,
                  canvas.height,
                  transitionType === 'fade-black' ? 'fade-black' : activeTransType,
                  transProg,
                  fadeAlpha
                );
              }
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

        if (prevCtx) {
          prevCtx.drawImage(frameCanvas, 0, 0, canvas.width, canvas.height);
          hasPrevFrame = true;
        }
      }
    } finally {
      video.pause();
      if (bgEl) {
        bgEl.pause();
        bgEl.currentTime = 0;
      }
      setIsPreviewing(false);
    }
  };

  // Sync live preview background music volume when slider changes
  useEffect(() => {
    if (previewBgAudioRef.current && bgAudio) {
      previewBgAudioRef.current.volume = clampVolume(bgAudio.volume);
    }
  }, [bgAudio]);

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
        {
          aspect,
          bgMode,
          transitionType,
          transitionSec,
          quality,
          fps,
          format,
          keepAudio,
          bgAudio,
        },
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

  const handleUpdateSlideDuration = (id: string, rawVal: number) => {
    const dur = clampSlideDuration(rawVal);
    setClips((prev) =>
      prev.map((c) =>
        c.id === id && c.kind === 'image'
          ? { ...c, durationSec: dur, trimStart: 0, trimEnd: dur }
          : c
      )
    );
  };

  const handleToggleMuteClip = (id: string) => {
    setClips((prev) => prev.map((c) => (c.id === id ? { ...c, muted: !c.muted } : c)));
  };

  const handleUpdateClipVolume = (id: string, rawVal: number) => {
    const vol = clampVolume(rawVal);
    setClips((prev) =>
      prev.map((c) => (c.id === id ? { ...c, volume: vol, muted: vol === 0 ? true : false } : c))
    );
  };

  const handleDuplicateClip = (idx: number) => {
    setClips((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      const copy = duplicateClipItem(target);
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      setSelectedClipId(copy.id);
      return next;
    });
  };

  const handleRemoveClip = (id: string) => {
    setClips((prev) => {
      const target = prev.find((c) => c.id === id);
      const next = prev.filter((c) => c.id !== id);
      if (target) revokeUrlIfUnused(target.url, next);
      if (selectedClipId === id) {
        setSelectedClipId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleMoveClip = (fromIdx: number, toIdx: number) => {
    setClips((prev) => reorderClips(prev, fromIdx, toIdx));
  };

  const handleClearAll = () => {
    stopSequentialPreview();
    mergeCancelRef.current = true;
    const seen = new Set<string>();
    clips.forEach((c) => {
      if (!seen.has(c.url)) {
        seen.add(c.url);
        URL.revokeObjectURL(c.url);
      }
    });
    if (bgAudio) URL.revokeObjectURL(bgAudio.url);
    if (result) URL.revokeObjectURL(result.url);
    setClips([]);
    setSelectedClipId(null);
    setBgAudio(null);
    setResult(null);
    setNotice(null);
  };

  const handleSelectFromTimeline = (clipId: string) => {
    setSelectedClipId(clipId);
    const cardEl = clipCardRefs.current[clipId];
    if (cardEl) {
      cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const aspectHint = (opt: MergeAspectMode) => {
    if (opt === '16:9') return pro.aspectYoutubeHint;
    if (opt === '9:16') return pro.aspectTiktokHint;
    if (opt === '1:1') return pro.aspectInstaHint;
    return '';
  };

  const transitionOptions: readonly { id: MergeTransitionType; label: string }[] = [
    { id: 'cut', label: pro.transitionCut },
    { id: 'crossfade', label: pro.transitionCrossfade },
    { id: 'fade-black', label: pro.transitionFadeBlack },
    { id: 'wipe', label: pro.transitionWipe },
  ];

  const transitionShortTag =
    transitionType === 'cut'
      ? 'Cut'
      : transitionType === 'crossfade'
      ? 'Fade'
      : transitionType === 'fade-black'
      ? 'Black'
      : 'Wipe';

  return (
    <div className="space-y-4">
      {/* Hidden media elements for preview & file picking */}
      <video ref={previewVideoRef} className="hidden" playsInline />
      <audio ref={previewBgAudioRef} className="hidden" />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="video/*,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) void addMediaFiles(files);
          e.target.value = '';
        }}
      />
      <input
        ref={imageInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) void addMediaFiles(files);
          e.target.value = '';
        }}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.m4a"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleUploadBgAudio(file);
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

      {/* Split View Studio Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Settings Sidebar */}
        <aside className="space-y-4 lg:col-span-4">
          {/* Output & Transitions Settings */}
          <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">{ui.settingsHeading}</h3>

            {/* Aspect Ratio Unification */}
            <div>
              <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                {ui.aspectLabel}
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {ASPECT_OPTIONS.map((opt) => {
                  const hint = aspectHint(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={isMerging}
                      onClick={() => setAspect(opt)}
                      className={`flex flex-col items-center justify-center rounded-lg border px-2 py-1.5 text-center transition disabled:opacity-50 ${
                        aspect === opt
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <span className="text-xs font-bold">
                        {opt === 'first' ? ui.aspectFirst : opt}
                      </span>
                      {hint && (
                        <span className="mt-0.5 truncate text-[10px] opacity-80">{hint}</span>
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                {targetDims.width} × {targetDims.height} px · {fps} FPS
              </p>
            </div>

            {/* Background / Fit Mode */}
            <div>
              <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                {ui.bgLabel}
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['blur', ui.bgBlur],
                    ['cover', pro.bgCover],
                    ['black', ui.bgBlack],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    disabled={isMerging}
                    onClick={() => setBgMode(mode)}
                    className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition disabled:opacity-50 ${
                      bgMode === mode
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Transition Type & Duration */}
            <div className="space-y-2.5">
              <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                {pro.transitionTypeLabel}
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {transitionOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isMerging}
                    onClick={() => setTransitionType(opt.id)}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition disabled:opacity-50 ${
                      transitionType === opt.id
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {transitionType !== 'cut' && (
                <div className="space-y-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[var(--text-secondary)]">
                      {pro.transitionDurationLabel}
                    </span>
                    <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                      {transitionSec.toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2.0}
                    step={0.1}
                    value={transitionSec}
                    disabled={isMerging}
                    onChange={(e) => setTransitionSec(parseFloat(e.target.value))}
                    className="h-1.5 w-full cursor-pointer accent-[var(--btn-primary)]"
                  />
                  <div className="grid grid-cols-4 gap-1">
                    {TRANSITION_DUR_PRESETS.map((v) => (
                      <button
                        key={v}
                        type="button"
                        disabled={isMerging}
                        onClick={() => setTransitionSec(v)}
                        className={`rounded border py-0.5 font-mono-tabular text-[10px] font-bold transition ${
                          Math.abs(transitionSec - v) < 0.05
                            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {v}s
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Output Format, Resolution & FPS */}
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

            {/* Frame Rate (FPS) */}
            <div>
              <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                {pro.fpsLabel}
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {FPS_OPTIONS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    disabled={isMerging}
                    onClick={() => setFps(rate)}
                    className={`rounded-lg border px-2 py-1.5 font-mono-tabular text-xs font-bold transition disabled:opacity-50 ${
                      fps === rate
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {rate} FPS
                  </button>
                ))}
              </div>
            </div>

            {/* Keep Original Clip Audio Toggle */}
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

          {/* Background Music Track Card */}
          <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
                <Music className="h-4 w-4 text-[var(--accent-text)]" />
                <span>{pro.bgAudioHeading}</span>
              </h3>
              {bgAudio && (
                <span className="rounded bg-[var(--purple-panel)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-text)]">
                  {pro.bgAudioLoopBadge}
                </span>
              )}
            </div>

            {!bgAudio ? (
              <>
                <button
                  type="button"
                  disabled={isMerging}
                  onClick={() => audioInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5 text-xs font-bold text-[var(--text-primary)] transition hover:border-[var(--btn-primary)] disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  <span>{pro.bgAudioUploadBtn}</span>
                </button>
                <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {pro.bgAudioHint}
                </p>
              </>
            ) : (
              <div className="space-y-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                      {bgAudio.name}
                    </p>
                    <p className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                      {formatMergeClock(bgAudio.durationSec)} · {formatFileSize(bgAudio.sizeBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isMerging}
                    onClick={handleRemoveBgAudio}
                    title={pro.bgAudioRemoveBtn}
                    aria-label={pro.bgAudioRemoveBtn}
                    className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-rose-500/10 hover:text-rose-500 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[var(--text-secondary)]">
                      {pro.bgAudioVolumeLabel}
                    </span>
                    <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                      {Math.round(bgAudio.volume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={bgAudio.volume}
                    disabled={isMerging}
                    onChange={(e) => {
                      const vol = clampVolume(parseFloat(e.target.value));
                      setBgAudio((prev) => (prev ? { ...prev, volume: vol } : null));
                    }}
                    className="h-1.5 w-full cursor-pointer accent-[var(--btn-primary)]"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            <span>{ui.privacyNote}</span>
          </div>
        </aside>

        {/* Right Stage, Timeline & Clip Manager Column */}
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
              if (files.length) void addMediaFiles(files);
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
                <p className="text-xs text-[var(--text-secondary)]">{pro.uploadHintWithImages}</p>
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
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--btn-primary)] disabled:opacity-50"
              >
                <ImageIcon className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>{pro.addImageSlideBtn}</span>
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
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 p-6 text-center text-white backdrop-blur-sm">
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
                  <span className="mt-2 font-mono-tabular text-xs opacity-85">
                    {mergePct}% · ~{formatFileSize(estBytes)}
                  </span>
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
                      {result.width}×{result.height} · {fps} FPS · {formatMergeClock(result.durationSec)} ·{' '}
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
                  onClick={() => handleHandoff('video-to-audio')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--btn-primary)]/40 bg-[var(--purple-panel)] px-3 py-1.5 text-xs font-bold text-[var(--accent-text)] hover:border-[var(--btn-primary)]"
                >
                  <Minimize2 className="h-3.5 w-3.5" />
                  <span>{ui.handoffCompressor}</span>
                  <ArrowUpRight className="h-3 w-3 opacity-80" />
                </button>
                <button
                  type="button"
                  onClick={() => handleHandoff('video-trimmer-aspect-resizer')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                >
                  <Scissors className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  <span>{ui.handoffTrimmer}</span>
                  <ArrowUpRight className="h-3 w-3 opacity-70" />
                </button>
              </div>
            )}
          </div>

          {/* Interactive Proportional Visual Timeline Strip */}
          {clips.length > 0 && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-[var(--text-primary)]">{pro.timelineHeading}</h4>
                <span className="font-mono-tabular text-[11px] font-semibold text-[var(--text-secondary)]">
                  {formatMergeClock(totalDur)} · {transitionShortTag}
                  {transitionType !== 'cut' ? ` ${transitionSec.toFixed(1)}s` : ''}
                </span>
              </div>
              <div className="flex items-stretch gap-1 overflow-x-auto pb-1">
                {clips.map((clip, idx) => {
                  const activeDur = Math.max(0.2, clip.trimEnd - clip.trimStart);
                  const pct = totalDur > 0 ? Math.max(12, Math.round((activeDur / totalDur) * 100)) : 20;
                  const isSelected = selectedClipId === clip.id || (isPreviewing && previewClipIdx === idx);
                  return (
                    <div key={clip.id} className="flex shrink-0 items-center gap-1" style={{ flexBasis: `${pct}%`, minWidth: '88px' }}>
                      <button
                        type="button"
                        onClick={() => handleSelectFromTimeline(clip.id)}
                        className={`relative flex h-14 w-full flex-col justify-between overflow-hidden rounded-lg border p-1.5 text-start transition ${
                          isSelected
                            ? 'border-[var(--btn-primary)] ring-2 ring-[var(--btn-primary)]/30'
                            : 'border-[var(--border-subtle)] hover:border-[var(--btn-primary)]/60'
                        }`}
                      >
                        {clip.thumbnailUrl && (
                          <img
                            src={clip.thumbnailUrl}
                            alt=""
                            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
                          />
                        )}
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/40" />
                        <div className="relative z-10 flex items-center justify-between gap-1 text-[10px] font-bold text-white">
                          <span className="rounded bg-black/60 px-1 py-0.5 font-mono">#{idx + 1}</span>
                          {clip.kind === 'image' && (
                            <span className="rounded bg-indigo-600/90 px-1 py-0.5 text-[9px]">
                              {pro.slideBadge}
                            </span>
                          )}
                        </div>
                        <span className="relative z-10 font-mono text-[10px] font-bold text-white">
                          {activeDur.toFixed(1)}s
                        </span>
                      </button>

                      {idx < clips.length - 1 && (
                        <span
                          title={`${pro.transitionTypeLabel}: ${transitionShortTag}`}
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[9px] font-bold ${
                            transitionType === 'cut'
                              ? 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                              : 'border-[var(--btn-primary)]/40 bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          }`}
                        >
                          {transitionType === 'cut' ? '|' : '⇄'}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">{pro.timelineEmptyHint}</p>
            </div>
          )}

          {/* Reorderable Clip Manager Queue */}
          {clips.length > 0 && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="mb-3">
                <h4 className="text-sm font-bold text-[var(--text-primary)]">{ui.queueHeading}</h4>
                <p className="text-xs text-[var(--text-secondary)]">{ui.queueHint}</p>
              </div>

              <ul className="space-y-2.5">
                {clips.map((clip, idx) => {
                  const isSelected = selectedClipId === clip.id;
                  const activeStartPct = clip.durationSec > 0 ? (clip.trimStart / clip.durationSec) * 100 : 0;
                  const activeWidthPct =
                    clip.durationSec > 0
                      ? Math.max(4, ((clip.trimEnd - clip.trimStart) / clip.durationSec) * 100)
                      : 100;

                  return (
                    <li
                      key={clip.id}
                      ref={(el) => {
                        clipCardRefs.current[clip.id] = el;
                      }}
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
                      onClick={() => setSelectedClipId(clip.id)}
                      className={`flex flex-col gap-3 rounded-xl border p-3 transition sm:flex-row sm:items-center ${
                        dragClipIdx === idx
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/40 opacity-80'
                          : isSelected
                          ? 'border-[var(--btn-primary)]/60 bg-[var(--bg-page)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-[var(--text-secondary)]" />
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--purple-panel)] font-mono-tabular text-xs font-bold text-[var(--accent-text)]">
                          {idx + 1}
                        </span>
                        <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-zinc-900">
                          {clip.thumbnailUrl ? (
                            <img
                              src={clip.thumbnailUrl}
                              alt={clip.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-zinc-500">
                              {clip.kind === 'image' ? (
                                <ImageIcon className="h-5 w-5" />
                              ) : (
                                <Film className="h-5 w-5" />
                              )}
                            </div>
                          )}
                          {clip.kind === 'image' && (
                            <span className="absolute bottom-0.5 start-0.5 rounded bg-indigo-600/95 px-1 py-0.5 text-[9px] font-bold text-white">
                              {pro.slideBadge}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="truncate text-xs font-bold text-[var(--text-primary)]">{clip.name}</p>
                          <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                            {clip.width}×{clip.height} ·{' '}
                            {formatMergeClock(clip.trimEnd - clip.trimStart)} /{' '}
                            {formatMergeClock(clip.durationSec)} · {formatFileSize(clip.sizeBytes)}
                          </span>
                        </div>

                        {clip.kind === 'video' ? (
                          <>
                            {/* Visual Trim Range Bar */}
                            <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                              <div
                                className="absolute top-0 bottom-0 rounded-full bg-[var(--btn-primary)]"
                                style={{
                                  left: `${activeStartPct}%`,
                                  width: `${activeWidthPct}%`,
                                }}
                              />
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
                              <label className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                                <span>{pro.clipVolumeLabel}</span>
                                <input
                                  type="range"
                                  min={0}
                                  max={1}
                                  step={0.05}
                                  value={clip.muted ? 0 : clip.volume}
                                  disabled={isMerging}
                                  onChange={(e) => handleUpdateClipVolume(clip.id, parseFloat(e.target.value))}
                                  className="h-1.5 w-16 cursor-pointer accent-[var(--btn-primary)]"
                                />
                                <span className="w-8 font-mono-tabular font-bold text-[var(--text-primary)]">
                                  {clip.muted ? '0%' : `${Math.round(clip.volume * 100)}%`}
                                </span>
                              </label>
                            </div>
                          </>
                        ) : (
                          <div className="flex flex-wrap items-center gap-3 text-[11px]">
                            <label className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                              <span>{pro.slideDurationLabel}</span>
                              <input
                                type="number"
                                min={0.5}
                                max={30}
                                step={0.5}
                                value={clip.durationSec}
                                disabled={isMerging}
                                onChange={(e) => handleUpdateSlideDuration(clip.id, parseFloat(e.target.value))}
                                className="w-16 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 font-mono-tabular text-[var(--text-primary)] outline-none focus:border-[var(--btn-primary)]"
                              />
                            </label>
                            <span className="text-[var(--text-secondary)]">{pro.noAudioSlideHint}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 self-end sm:self-center">
                        <button
                          type="button"
                          disabled={isMerging}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDuplicateClip(idx);
                          }}
                          aria-label={pro.duplicateClip}
                          title={pro.duplicateClip}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-primary)] hover:border-[var(--btn-primary)] disabled:opacity-40"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0 || isMerging}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveClip(idx, idx - 1);
                          }}
                          aria-label={ui.moveUp}
                          title={ui.moveUp}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-primary)] hover:border-[var(--btn-primary)] disabled:opacity-40"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === clips.length - 1 || isMerging}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveClip(idx, idx + 1);
                          }}
                          aria-label={ui.moveDown}
                          title={ui.moveDown}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-primary)] hover:border-[var(--btn-primary)] disabled:opacity-40"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isMerging}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveClip(clip.id);
                          }}
                          aria-label={ui.removeClip}
                          title={ui.removeClip}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:border-rose-500/40 hover:text-rose-500 disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
