import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '@fontsource/cairo/700.css';
import '@fontsource/cairo/800.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/noto-naskh-arabic/700.css';
import '@fontsource/noto-nastaliq-urdu/700.css';
import {
  AudioWaveform,
  BookmarkCheck,
  Check,
  ChevronRight,
  Copy,
  Download,
  FileAudio,
  FileText,
  Film,
  FolderOpen,
  Layers,
  Mic,
  MicOff,
  Palette,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Scissors,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Upload,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { getAiCaptionUiStrings } from '../../i18n/aiCaptionStudioStrings.ts';
import type { Language } from '../../types/tools.ts';
import {
  buildSampleDemoWavFile,
  detectSilenceRanges,
  extractAudioFromMediaFile,
  resampleTo16kMono,
} from './audioPipeline.ts';
import { renderAnimatedCaptionFrame } from './captionCanvasRenderer.ts';
import { loadBrandKit, saveBrandKit } from './captionDb.ts';
import { CAPTION_STYLE_PRESETS, getPresetById } from './captionStylesCatalog.ts';
import {
  clearAllCachedWhisperModels,
  detectWebGpuSupport,
  inspectCachedWhisperModels,
  runChunkedLocalWhisper,
} from './captionWhisperClient.ts';
import {
  applyAutoEmoji,
  applyGlossaryTerms,
  applyNumeralsToSegments,
  assignSpeakersByPauses,
  buildCutList,
  buildSampleDemoSegments,
  computeKeptIntervals,
  computeTimelineDurationWithCuts,
  containsRtlScript,
  detectViralMoments,
  exportCutListToEdl,
  exportProjectToJson,
  exportTranscriptToAss,
  exportTranscriptToCsv,
  exportTranscriptToDocxBlob,
  exportTranscriptToLrc,
  exportTranscriptToMarkdown,
  exportTranscriptToSrt,
  exportTranscriptToTxt,
  exportTranscriptToVtt,
  extractHashtagsAndKeywords,
  generateAutoChapters,
  generateExtractiveSummary,
  getExportSegments,
  markFillerWordsAsDeleted,
  mergeBilingualSegments,
  mergeWithNextSegment,
  parseProjectJson,
  parseSubtitleTextToCues,
  renameSpeaker,
  splitSegmentAtWord,
} from './transcriptEngine.ts';
import {
  EXTENDED_WHISPER_MODELS,
  WHISPER_LANGUAGES,
  type BatchQueueItem,
  type BrandKitConfig,
  type CaptionFontFamily,
  type CaptionProjectDocument,
  type CaptionStyleConfig,
  type CaptionStylePreset,
  type CutRange,
  type ExtendedWhisperModelId,
  type SafeZonePlatform,
  type TranscriptExportFormat,
  type TranscriptSegment,
  type VideoAspectRatio,
  type VideoExportFormat,
  type VideoResolutionPreset,
  type WhisperLanguageCode,
} from './types.ts';
import {
  exportCaptionedVideo,
  renderThumbnailPngBlob,
  resolveExportDimensions,
  type CaptionVideoExportProgress,
} from './videoExporter.ts';

interface AiCaptionStudioWorkbenchProps {
  lang: Language;
  isRtl: boolean;
}

type StudioTab = 'transcript' | 'style' | 'insights' | 'export' | 'batch';

const DEFAULT_BRAND_KIT: BrandKitConfig = {
  name: 'Creator Studio Kit',
  primaryColor: '#09090B',
  accentColor: '#7C3AED',
  fontFamily: "'Cairo', 'IBM Plex Sans Arabic', sans-serif",
  defaultPresetId: 'ar-gulf-royal-gold',
  introText: '',
  introDurationSec: 2,
  outroText: '',
  outroDurationSec: 2,
};

function formatClock(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenths}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export const AiCaptionStudioWorkbench: React.FC<AiCaptionStudioWorkbenchProps> = ({
  lang,
  isRtl,
}) => {
  const ui = useMemo(() => getAiCaptionUiStrings(lang), [lang]);
  const [activeTab, setActiveTab] = useState<StudioTab>('transcript');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Media & Playback State
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string>('');
  const [isVideoMedia, setIsVideoMedia] = useState<boolean>(false);
  const [pcm16k, setPcm16k] = useState<Float32Array>(new Float32Array(0));
  const [waveformPeaks, setWaveformPeaks] = useState<number[]>([]);
  const [durationSec, setDurationSec] = useState<number>(0);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [longFileWarning, setLongFileWarning] = useState<boolean>(false);
  const [mediaLoadingPct, setMediaLoadingPct] = useState<number | null>(null);

  // Mic recording
  const [isRecordingMic, setIsRecordingMic] = useState<boolean>(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micChunksRef = useRef<Blob[]>([]);

  // Whisper / AI Local Transcription State
  const [selectedModel, setSelectedModel] = useState<ExtendedWhisperModelId>('whisper-small');
  const [selectedLanguage, setSelectedLanguage] = useState<WhisperLanguageCode>(
    lang === 'ar' ? 'arabic' : lang === 'ur' ? 'urdu' : 'auto'
  );
  const [whisperTask, setWhisperTask] = useState<'transcribe' | 'translate'>('transcribe');
  const [webGpuAvailable, setWebGpuAvailable] = useState<boolean>(false);
  const [preferWebGpu, setPreferWebGpu] = useState<boolean>(true);
  const [activeBackend, setActiveBackend] = useState<'webgpu' | 'wasm' | 'sample'>('wasm');
  const [realtimeFactor, setRealtimeFactor] = useState<number | null>(null);
  const [modelCacheMap, setModelCacheMap] = useState<
    Record<ExtendedWhisperModelId, { cached: boolean; cachedFileCount: number; totalFileCount: number }>
  >({
    'whisper-tiny': { cached: false, cachedFileCount: 0, totalFileCount: 7 },
    'whisper-base': { cached: false, cachedFileCount: 0, totalFileCount: 7 },
    'whisper-small': { cached: false, cachedFileCount: 0, totalFileCount: 7 },
    'whisper-medium': { cached: false, cachedFileCount: 0, totalFileCount: 7 },
  });
  const [showConsentModal, setShowConsentModal] = useState<boolean>(false);
  const [missingModelFiles, setMissingModelFiles] = useState<string[] | null>(null);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [asrProgress, setAsrProgress] = useState<{
    percent: number;
    stage: string;
    chunkIndex: number;
    totalChunks: number;
    etaSec: number | null;
  } | null>(null);
  const [resumableChunkIdx, setResumableChunkIdx] = useState<number | null>(null);
  const asrAbortRef = useRef<AbortController | null>(null);

  // Transcript, Cuts, Undo/Redo
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [explicitCuts, setExplicitCuts] = useState<CutRange[]>([]);
  const [undoStack, setUndoStack] = useState<
    Array<{ segments: TranscriptSegment[]; explicitCuts: CutRange[] }>
  >([]);
  const [redoStack, setRedoStack] = useState<
    Array<{ segments: TranscriptSegment[]; explicitCuts: CutRange[] }>
  >([]);

  const [glossaryInput, setGlossaryInput] = useState<string>('Functivo, WebCodecs, Riyadh');
  const [findText, setFindText] = useState<string>('');
  const [replaceText, setReplaceText] = useState<string>('');
  const [arabicNumeralsMode, setArabicNumeralsMode] = useState<boolean>(false);
  const [autoEmojiEnabled, setAutoEmojiEnabled] = useState<boolean>(false);
  const [editingWordRef, setEditingWordRef] = useState<{ segId: string; wordId: string } | null>(null);
  const [editingWordDraft, setEditingWordDraft] = useState<string>('');
  const [silenceThresholdDb, setSilenceThresholdDb] = useState<number>(-36);
  const [silenceMinMs, setSilenceMinMs] = useState<number>(650);
  const [speakerRenameFrom, setSpeakerRenameFrom] = useState<string>('');
  const [speakerRenameTo, setSpeakerRenameTo] = useState<string>('');

  // Style, Brand Kit, Reduced Motion
  const [presetCategoryFilter, setPresetCategoryFilter] = useState<
    'all' | CaptionStylePreset['category']
  >('all');
  const [styleConfig, setStyleConfig] = useState<CaptionStyleConfig>(() =>
    getPresetById(lang === 'ar' ? 'ar-gulf-royal-gold' : 'hormozi-gold').config
  );
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('9:16');
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
  const [brandKit, setBrandKit] = useState<BrandKitConfig>(DEFAULT_BRAND_KIT);
  const [showBrandModal, setShowBrandModal] = useState<boolean>(false);
  const [brandLogoImg, setBrandLogoImg] = useState<HTMLImageElement | null>(null);

  // Export State
  const [videoExportFormat, setVideoExportFormat] = useState<VideoExportFormat>('mp4');
  const [videoExportRes, setVideoExportRes] = useState<VideoResolutionPreset>('1080p');
  const [videoExportFps, setVideoExportFps] = useState<30 | 60>(30);
  const [smartFaceCrop, setSmartFaceCrop] = useState<boolean>(true);
  const [burnCaptionsExport, setBurnCaptionsExport] = useState<boolean>(true);
  const [includeBrandExport, setIncludeBrandExport] = useState<boolean>(true);
  const [videoExportProgress, setVideoExportProgress] =
    useState<CaptionVideoExportProgress | null>(null);
  const videoExportAbortRef = useRef<AbortController | null>(null);

  const [subtitleExportFormat, setSubtitleExportFormat] = useState<TranscriptExportFormat>('srt');
  const [includeSpeakersExport, setIncludeSpeakersExport] = useState<boolean>(false);
  const [remapCutsExport, setRemapCutsExport] = useState<boolean>(true);

  // Batch Queue
  const [batchQueue, setBatchQueue] = useState<BatchQueueItem[]>([]);
  const [isBatchRunning, setIsBatchRunning] = useState<boolean>(false);

  // Status / Copy Toast
  const [statusNote, setStatusNote] = useState<string>('');
  const [copiedInsights, setCopiedInsights] = useState<boolean>(false);

  // DOM Refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const secondarySrtInputRef = useRef<HTMLInputElement | null>(null);
  const loadJsonInputRef = useRef<HTMLInputElement | null>(null);
  const batchInputRef = useRef<HTMLInputElement | null>(null);
  const brandLogoInputRef = useRef<HTMLInputElement | null>(null);

  // Derived cuts & insights
  const cutRanges = useMemo(
    () => buildCutList(segments, explicitCuts),
    [segments, explicitCuts]
  );
  const keptIntervals = useMemo(
    () => computeKeptIntervals(durationSec, cutRanges),
    [durationSec, cutRanges]
  );
  const editedDurationSec = useMemo(
    () => computeTimelineDurationWithCuts(durationSec, cutRanges),
    [durationSec, cutRanges]
  );
  const chapters = useMemo(
    () => generateAutoChapters(segments, durationSec),
    [segments, durationSec]
  );
  const summaryBullets = useMemo(() => generateExtractiveSummary(segments, 4), [segments]);
  const hashtags = useMemo(() => extractHashtagsAndKeywords(segments, 8), [segments]);
  const viralMoments = useMemo(
    () => detectViralMoments(segments, pcm16k, 16000),
    [segments, pcm16k]
  );
  const uniqueSpeakers = useMemo(() => {
    const s = new Set<string>();
    segments.forEach((seg) => {
      if (seg.speaker) s.add(seg.speaker);
    });
    return [...s];
  }, [segments]);

  const glossaryTerms = useMemo(
    () =>
      glossaryInput
        .split(/[,،\n]+/)
        .map((t) => t.trim())
        .filter(Boolean),
    [glossaryInput]
  );

  // Init capabilities + BrandKit from IndexedDB
  useEffect(() => {
    void detectWebGpuSupport().then(setWebGpuAvailable);
    void inspectCachedWhisperModels().then(setModelCacheMap);
    void loadBrandKit().then((kit) => {
      if (kit) {
        setBrandKit(kit);
      }
    });
  }, []);

  // Load Brand Logo Image when dataURL changes
  useEffect(() => {
    if (!brandKit.logoDataUrl) {
      setBrandLogoImg(null);
      return;
    }
    const img = new Image();
    img.onload = () => setBrandLogoImg(img);
    img.src = brandKit.logoDataUrl;
  }, [brandKit.logoDataUrl]);

  // Cleanup URLs and active workers on unmount
  useEffect(() => {
    return () => {
      if (mediaUrl) URL.revokeObjectURL(mediaUrl);
      asrAbortRef.current?.abort();
      videoExportAbortRef.current?.abort();
    };
  }, [mediaUrl]);

  const commitHistory = useCallback(
    (nextSegments: TranscriptSegment[], nextCuts: CutRange[] = explicitCuts) => {
      setUndoStack((prev) => [
        ...prev.slice(-29),
        { segments, explicitCuts },
      ]);
      setRedoStack([]);
      setSegments(nextSegments);
      setExplicitCuts(nextCuts);
    },
    [segments, explicitCuts]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [...r, { segments, explicitCuts }]);
      setSegments(last.segments);
      setExplicitCuts(last.explicitCuts);
      return prev.slice(0, -1);
    });
  }, [segments, explicitCuts]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setUndoStack((u) => [...u, { segments, explicitCuts }]);
      setSegments(next.segments);
      setExplicitCuts(next.explicitCuts);
      return prev.slice(0, -1);
    });
  }, [segments, explicitCuts]);

  const loadMediaFile = useCallback(
    async (file: File, presetDemoSegments?: TranscriptSegment[]) => {
      if (mediaUrl) URL.revokeObjectURL(mediaUrl);
      const nextUrl = URL.createObjectURL(file);
      const isVid =
        file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name);

      setMediaFile(file);
      setMediaUrl(nextUrl);
      setIsVideoMedia(isVid);
      setIsPlaying(false);
      setCurrentTimeSec(0);
      setMissingModelFiles(null);
      setResumableChunkIdx(null);
      setMediaLoadingPct(5);

      try {
        const decoded = await extractAudioFromMediaFile(file, undefined, (pct) => {
          setMediaLoadingPct(pct);
        });
        setPcm16k(decoded.pcm16k);
        setWaveformPeaks(decoded.peaks);
        setDurationSec(decoded.durationSec);
        setLongFileWarning(decoded.isLongFileWarning);
        if (presetDemoSegments) {
          setSegments(presetDemoSegments);
          setExplicitCuts([]);
          setActiveBackend('sample');
        } else {
          setSegments([]);
          setExplicitCuts([]);
        }
        setUndoStack([]);
        setRedoStack([]);
      } catch (err) {
        setStatusNote(err instanceof Error ? err.message : 'Failed to decode media file.');
      } finally {
        setMediaLoadingPct(null);
      }
    },
    [mediaUrl]
  );

  const handleLoadSampleDemo = useCallback(async () => {
    const wavFile = buildSampleDemoWavFile(14);
    const demoSegs = buildSampleDemoSegments();
    await loadMediaFile(wavFile, demoSegs);
    setStatusNote(
      lang === 'ar'
        ? 'تم تحميل المقطع التجريبي ثنائي اللغة بنجاح.'
        : 'Sample bilingual clip & transcript loaded locally.'
    );
  }, [loadMediaFile, lang]);

  const handleToggleMicRecording = useCallback(async () => {
    if (isRecordingMic) {
      mediaRecorderRef.current?.stop();
      setIsRecordingMic(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      micChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) micChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(micChunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const file = new File([blob], `mic-recording-${Date.now()}.webm`, {
          type: blob.type,
        });
        await loadMediaFile(file);
      };
      mediaRecorderRef.current = rec;
      rec.start(250);
      setIsRecordingMic(true);
    } catch {
      setStatusNote('Microphone permission denied or unavailable.');
    }
  }, [isRecordingMic, loadMediaFile]);

  const activeMediaEl = isVideoMedia ? videoRef.current : audioRef.current;

  const seekMediaTo = useCallback(
    (timeSec: number) => {
      const clamped = Math.max(0, Math.min(durationSec || 0, timeSec));
      setCurrentTimeSec(clamped);
      if (videoRef.current) videoRef.current.currentTime = clamped;
      if (audioRef.current) audioRef.current.currentTime = clamped;
    },
    [durationSec]
  );

  const togglePlayPause = useCallback(() => {
    const el = activeMediaEl;
    if (!el) return;
    if (el.paused) {
      el.playbackRate = playbackRate;
      void el.play();
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  }, [activeMediaEl, playbackRate]);

  // Sync canvas preview frame & non-destructive cut-skipping during playback
  useEffect(() => {
    let rafId = 0;
    const drawTick = () => {
      const el = isVideoMedia ? videoRef.current : audioRef.current;
      let t = currentTimeSec;
      if (el) {
        t = el.currentTime;
        // Auto-skip over deleted cut ranges while playing
        if (!el.paused && cutRanges.length > 0) {
          const hitCut = cutRanges.find((c) => t >= c.start + 0.02 && t < c.end - 0.02);
          if (hitCut) {
            const nextKeep = keptIntervals.find((k) => k.sourceStart >= hitCut.end - 0.03);
            if (nextKeep) {
              el.currentTime = nextKeep.sourceStart;
              t = nextKeep.sourceStart;
            } else {
              el.pause();
              setIsPlaying(false);
            }
          }
        }
        if (Math.abs(t - currentTimeSec) > 0.03) {
          setCurrentTimeSec(t);
        }
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const { width, height } = resolveExportDimensions(
            aspectRatio,
            '720p',
            videoRef.current?.videoWidth || 1080,
            videoRef.current?.videoHeight || 1920
          );
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }

          ctx.fillStyle = '#09090B';
          ctx.fillRect(0, 0, width, height);

          if (isVideoMedia && videoRef.current && videoRef.current.videoWidth > 0) {
            const vw = videoRef.current.videoWidth;
            const vh = videoRef.current.videoHeight;
            const targetRatio = width / height;
            const srcRatio = vw / vh;
            if (srcRatio > targetRatio) {
              const cropW = vh * targetRatio;
              const sx = Math.max(0, (vw - cropW) / 2);
              ctx.drawImage(videoRef.current, sx, 0, cropW, vh, 0, 0, width, height);
            } else {
              const cropH = vw / targetRatio;
              const sy = Math.max(0, (vh - cropH) / 2);
              ctx.drawImage(videoRef.current, 0, sy, vw, cropH, 0, 0, width, height);
            }
          } else {
            const grad = ctx.createRadialGradient(
              width * 0.5,
              height * 0.35,
              30,
              width * 0.5,
              height * 0.5,
              Math.max(width, height) * 0.72
            );
            grad.addColorStop(0, '#1E1B4B');
            grad.addColorStop(1, '#09090B');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, width, height);
          }

          renderAnimatedCaptionFrame(ctx, {
            width,
            height,
            currentTimeSec: t,
            totalDurationSec: durationSec,
            segments,
            style: styleConfig,
            brandKit,
            logoImage: brandLogoImg,
            reducedMotion,
            showSafeZones: true,
          });
        }
      }

      if (isPlaying) {
        rafId = requestAnimationFrame(drawTick);
      }
    };

    drawTick();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    aspectRatio,
    brandKit,
    brandLogoImg,
    currentTimeSec,
    cutRanges,
    durationSec,
    isPlaying,
    isVideoMedia,
    keptIntervals,
    reducedMotion,
    segments,
    styleConfig,
  ]);

  // Keyboard shortcuts (Space, J/K/L, Ctrl+Z, Ctrl+F)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (isInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key.toLowerCase() === 'j') {
        seekMediaTo(currentTimeSec - 5);
      } else if (e.key.toLowerCase() === 'l') {
        seekMediaTo(currentTimeSec + 5);
      } else if (e.key.toLowerCase() === 'k') {
        togglePlayPause();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTimeSec, handleUndo, seekMediaTo, togglePlayPause]);

  // Run Whisper transcription
  const executeTranscription = useCallback(
    async (resumeChunk?: number) => {
      if (!mediaFile || pcm16k.length === 0) return;
      setShowConsentModal(false);
      setMissingModelFiles(null);
      setIsTranscribing(true);

      const ctrl = new AbortController();
      asrAbortRef.current = ctrl;
      const jobKey = `${mediaFile.name}:${mediaFile.size}:${selectedModel}`;

      try {
        const outcome = await runChunkedLocalWhisper({
          jobKey,
          fileName: mediaFile.name,
          pcm16k,
          modelId: selectedModel,
          language: selectedLanguage,
          task: whisperTask,
          preferWebGpu,
          wordsPerCaption: styleConfig.wordsPerLine,
          glossaryTerms,
          resumeFromChunkIndex: resumeChunk,
          signal: ctrl.signal,
          onProgress: (p) => {
            setAsrProgress({
              percent: p.percent,
              stage: p.stage,
              chunkIndex: p.chunkIndex,
              totalChunks: p.totalChunks,
              etaSec: p.etaSec,
            });
            setActiveBackend(p.backend);
            if (p.realtimeFactor) setRealtimeFactor(p.realtimeFactor);
            if (p.partialSegments.length > 0) {
              setSegments(p.partialSegments);
            }
          },
        });

        if (outcome.status === 'missing-model') {
          setMissingModelFiles(outcome.missingFiles ?? []);
          setResumableChunkIdx(null);
        } else if (outcome.status === 'cancelled') {
          setSegments(outcome.segments);
          setResumableChunkIdx(asrProgress?.chunkIndex ?? 1);
          setStatusNote('Transcription paused/cancelled. Partial results kept & resumable.');
        } else {
          commitHistory(outcome.segments, []);
          setActiveBackend(outcome.backend);
          setResumableChunkIdx(null);
          void inspectCachedWhisperModels().then(setModelCacheMap);
        }
      } catch (err) {
        setStatusNote(err instanceof Error ? err.message : 'Local Whisper run failed.');
      } finally {
        setIsTranscribing(false);
        setAsrProgress(null);
        asrAbortRef.current = null;
      }
    },
    [
      asrProgress?.chunkIndex,
      commitHistory,
      glossaryTerms,
      mediaFile,
      pcm16k,
      preferWebGpu,
      selectedLanguage,
      selectedModel,
      styleConfig.wordsPerLine,
      whisperTask,
    ]
  );

  const handleRequestTranscribe = useCallback(() => {
    if (!mediaFile || pcm16k.length === 0) return;
    if (modelCacheMap[selectedModel]?.cached) {
      void executeTranscription();
    } else {
      setShowConsentModal(true);
    }
  }, [executeTranscription, mediaFile, modelCacheMap, pcm16k.length, selectedModel]);

  // Transcript Editing Tools
  const handleToggleWordDelete = useCallback(
    (segId: string, wordId: string) => {
      const next = segments.map((s) =>
        s.id !== segId
          ? s
          : {
              ...s,
              words: s.words.map((w) => (w.id === wordId ? { ...w, deleted: !w.deleted } : w)),
            }
      );
      commitHistory(next);
    },
    [commitHistory, segments]
  );

  const handleSaveWordEdit = useCallback(() => {
    if (!editingWordRef) return;
    const clean = editingWordDraft.trim();
    if (!clean) {
      setEditingWordRef(null);
      return;
    }
    const next = segments.map((s) =>
      s.id !== editingWordRef.segId
        ? s
        : {
            ...s,
            words: s.words.map((w) =>
              w.id === editingWordRef.wordId ? { ...w, text: clean } : w
            ),
          }
    );
    commitHistory(next);
    setEditingWordRef(null);
  }, [commitHistory, editingWordDraft, editingWordRef, segments]);

  const handleRemoveFillers = useCallback(() => {
    const res = markFillerWordsAsDeleted(segments, selectedLanguage);
    commitHistory(res.segments);
    setStatusNote(`Removed ${res.removedCount} filler word(s) non-destructively.`);
  }, [commitHistory, segments, selectedLanguage]);

  const handleRemoveSilence = useCallback(() => {
    if (pcm16k.length === 0) return;
    const silences = detectSilenceRanges(pcm16k, 16000, silenceThresholdDb, silenceMinMs);
    commitHistory(segments, silences);
    setStatusNote(`Marked ${silences.length} silent gap(s) for cut.`);
  }, [commitHistory, pcm16k, segments, silenceMinMs, silenceThresholdDb]);

  const handleAutoSpeakers = useCallback(() => {
    const next = assignSpeakersByPauses(segments, 1.35);
    commitHistory(next);
  }, [commitHistory, segments]);

  const handleToggleAutoEmoji = useCallback(() => {
    const nextFlag = !autoEmojiEnabled;
    setAutoEmojiEnabled(nextFlag);
    setStyleConfig((prev) => ({ ...prev, autoEmoji: nextFlag }));
    if (nextFlag) {
      commitHistory(applyAutoEmoji(segments));
    } else {
      commitHistory(
        segments.map((s) => ({
          ...s,
          words: s.words.map((w) => ({ ...w, emoji: undefined })),
        }))
      );
    }
  }, [autoEmojiEnabled, commitHistory, segments]);

  const handleToggleArabicNumerals = useCallback(() => {
    const next = !arabicNumeralsMode;
    setArabicNumeralsMode(next);
    commitHistory(applyNumeralsToSegments(segments, next ? 'arabic-indic' : 'western'));
  }, [arabicNumeralsMode, commitHistory, segments]);

  const handleFindReplaceAll = useCallback(() => {
    if (!findText.trim()) return;
    const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'gi');
    const next = segments.map((s) => ({
      ...s,
      words: s.words.map((w) => ({ ...w, text: w.text.replace(regex, replaceText) })),
    }));
    commitHistory(next);
  }, [commitHistory, findText, replaceText, segments]);

  // Export subtitle/document
  const handleDownloadSubtitleOrDoc = useCallback(async () => {
    const exportSegs = getExportSegments(
      segments,
      cutRanges,
      durationSec,
      remapCutsExport
    );
    const baseName = (mediaFile?.name.replace(/\.[^.]+$/, '') || 'captions-studio').trim();

    if (subtitleExportFormat === 'docx') {
      const blob = await exportTranscriptToDocxBlob(
        exportSegs,
        chapters,
        baseName,
        containsRtlScript(exportSegs.map((s) => s.words.map((w) => w.text).join(' ')).join(' '))
      );
      triggerBlobDownload(blob, `${baseName}.docx`);
      return;
    }

    let content = '';
    let mime = 'text/plain;charset=utf-8';
    switch (subtitleExportFormat) {
      case 'srt':
        content = exportTranscriptToSrt(exportSegs, includeSpeakersExport);
        break;
      case 'vtt':
        content = exportTranscriptToVtt(exportSegs, includeSpeakersExport);
        mime = 'text/vtt;charset=utf-8';
        break;
      case 'ass':
        content = exportTranscriptToAss(exportSegs, styleConfig, baseName);
        break;
      case 'lrc':
        content = exportTranscriptToLrc(exportSegs, true);
        break;
      case 'txt':
        content = exportTranscriptToTxt(exportSegs, true);
        break;
      case 'md':
        content = exportTranscriptToMarkdown(exportSegs, chapters, summaryBullets, baseName);
        mime = 'text/markdown;charset=utf-8';
        break;
      case 'csv':
        content = exportTranscriptToCsv(exportSegs);
        mime = 'text/csv;charset=utf-8';
        break;
      case 'edl':
        content = exportCutListToEdl(durationSec, cutRanges, baseName, 30);
        break;
      case 'json': {
        const doc: CaptionProjectDocument = {
          schemaVersion: 1,
          id: `proj-${Date.now()}`,
          title: baseName,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          language: selectedLanguage,
          task: whisperTask,
          durationSec,
          segments,
          cutRanges,
          glossaryTerms,
          brandKit,
          style: styleConfig,
          aspectRatio,
          detectedBackend: activeBackend,
          modelUsed: selectedModel,
        };
        content = exportProjectToJson(doc);
        mime = 'application/json;charset=utf-8';
        break;
      }
    }

    triggerBlobDownload(new Blob([content], { type: mime }), `${baseName}.${subtitleExportFormat}`);
  }, [
    activeBackend,
    aspectRatio,
    brandKit,
    chapters,
    cutRanges,
    durationSec,
    glossaryTerms,
    includeSpeakersExport,
    mediaFile?.name,
    remapCutsExport,
    segments,
    selectedLanguage,
    selectedModel,
    styleConfig,
    subtitleExportFormat,
    summaryBullets,
    whisperTask,
  ]);

  // Export Captioned Video
  const handleExportVideo = useCallback(
    async (clipRangeSec?: { start: number; end: number }) => {
      if (pcm16k.length === 0) return;
      const ctrl = new AbortController();
      videoExportAbortRef.current = ctrl;
      const baseName = (mediaFile?.name.replace(/\.[^.]+$/, '') || 'captioned-video').trim();

      try {
        const res = await exportCaptionedVideo({
          videoElement: isVideoMedia ? videoRef.current : null,
          pcm16k,
          sourceDurationSec: durationSec,
          segments,
          cutRanges,
          style: styleConfig,
          brandKit,
          logoImage: brandLogoImg,
          options: {
            format: videoExportFormat,
            resolution: videoExportRes,
            fps: videoExportFps,
            aspectRatio,
            clipRangeSec,
            smartFaceCrop,
            burnCaptions: burnCaptionsExport,
            includeBrandOverlay: includeBrandExport,
          },
          signal: ctrl.signal,
          onProgress: (p) => setVideoExportProgress(p),
        });
        triggerBlobDownload(
          res.blob,
          `${baseName}${clipRangeSec ? '-clip' : ''}.${res.extension}`
        );
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          setStatusNote(err instanceof Error ? err.message : 'Video export failed.');
        }
      } finally {
        setVideoExportProgress(null);
        videoExportAbortRef.current = null;
      }
    },
    [
      aspectRatio,
      brandKit,
      brandLogoImg,
      burnCaptionsExport,
      cutRanges,
      durationSec,
      includeBrandExport,
      isVideoMedia,
      mediaFile?.name,
      pcm16k,
      segments,
      smartFaceCrop,
      styleConfig,
      videoExportFormat,
      videoExportFps,
      videoExportRes,
    ]
  );

  // Batch Queue
  const handleAddBatchFiles = useCallback((files: FileList | null) => {
    if (!files) return;
    const incoming: BatchQueueItem[] = [...files].slice(0, 20).map((f, i) => ({
      id: `batch-${Date.now()}-${i}`,
      file: f,
      fileName: f.name,
      sizeBytes: f.size,
      durationSec: 0,
      status: 'queued',
      progress: 0,
    }));
    setBatchQueue((prev) => [...prev, ...incoming].slice(0, 20));
  }, []);

  const handleRunBatchQueue = useCallback(async () => {
    if (isBatchRunning || batchQueue.length === 0) return;
    setIsBatchRunning(true);
    try {
      for (const item of batchQueue) {
        if (item.status === 'done') continue;
        setBatchQueue((q) =>
          q.map((x) => (x.id === item.id ? { ...x, status: 'decoding', progress: 15 } : x))
        );
        try {
          const decoded = await extractAudioFromMediaFile(item.file);
          setBatchQueue((q) =>
            q.map((x) =>
              x.id === item.id
                ? { ...x, durationSec: decoded.durationSec, status: 'transcribing', progress: 35 }
                : x
            )
          );
          const ctrl = new AbortController();
          const out = await runChunkedLocalWhisper({
            jobKey: `batch:${item.fileName}:${item.sizeBytes}`,
            fileName: item.fileName,
            pcm16k: decoded.pcm16k,
            modelId: selectedModel,
            language: selectedLanguage,
            task: whisperTask,
            preferWebGpu,
            wordsPerCaption: styleConfig.wordsPerLine,
            glossaryTerms,
            signal: ctrl.signal,
            onProgress: (p) => {
              setBatchQueue((q) =>
                q.map((x) => (x.id === item.id ? { ...x, progress: p.percent } : x))
              );
            },
          });
          if (out.status === 'missing-model') {
            setMissingModelFiles(out.missingFiles ?? []);
            setBatchQueue((q) =>
              q.map((x) => (x.id === item.id ? { ...x, status: 'error', error: 'Missing local model' } : x))
            );
            break;
          }
          const doc: CaptionProjectDocument = {
            schemaVersion: 1,
            id: item.id,
            title: item.fileName,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            language: selectedLanguage,
            task: whisperTask,
            durationSec: decoded.durationSec,
            segments: out.segments,
            cutRanges: [],
            glossaryTerms,
            brandKit,
            style: styleConfig,
            aspectRatio,
            detectedBackend: out.backend,
            modelUsed: selectedModel,
          };
          setBatchQueue((q) =>
            q.map((x) =>
              x.id === item.id ? { ...x, status: 'done', progress: 100, document: doc } : x
            )
          );
        } catch (err) {
          setBatchQueue((q) =>
            q.map((x) =>
              x.id === item.id
                ? {
                    ...x,
                    status: 'error',
                    error: err instanceof Error ? err.message : 'Batch error',
                  }
                : x
            )
          );
        }
      }
    } finally {
      setIsBatchRunning(false);
    }
  }, [
    aspectRatio,
    batchQueue,
    brandKit,
    glossaryTerms,
    isBatchRunning,
    preferWebGpu,
    selectedLanguage,
    selectedModel,
    styleConfig,
    whisperTask,
  ]);

  const handleDownloadBatchZip = useCallback(async () => {
    const completed = batchQueue.filter((b) => b.status === 'done' && b.document);
    if (completed.length === 0) return;
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    for (const item of completed) {
      if (!item.document) continue;
      const base = item.fileName.replace(/\.[^.]+$/, '');
      zip.file(`${base}.srt`, exportTranscriptToSrt(item.document.segments));
      zip.file(`${base}.vtt`, exportTranscriptToVtt(item.document.segments));
      zip.file(`${base}.txt`, exportTranscriptToTxt(item.document.segments, true));
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    triggerBlobDownload(blob, 'ai-caption-studio-batch.zip');
  }, [batchQueue]);

  const filteredPresets = useMemo(
    () =>
      presetCategoryFilter === 'all'
        ? CAPTION_STYLE_PRESETS
        : CAPTION_STYLE_PRESETS.filter((p) => p.category === presetCategoryFilter),
    [presetCategoryFilter]
  );

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#07080D] text-slate-100 flex flex-col font-sans"
    >
      {/* Hidden native inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,audio/*,.mp4,.webm,.mov,.mp3,.wav,.m4a,.ogg"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadMediaFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={secondarySrtInputRef}
        type="file"
        accept=".srt,.vtt,.txt"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const raw = await f.text();
          const cues = parseSubtitleTextToCues(raw);
          commitHistory(mergeBilingualSegments(segments, cues));
          setStatusNote(`Attached ${cues.length} bilingual subtitle line(s).`);
          e.target.value = '';
        }}
      />
      <input
        ref={loadJsonInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            const proj = parseProjectJson(await f.text());
            setSegments(proj.segments);
            setExplicitCuts(proj.cutRanges);
            setStyleConfig(proj.style);
            setBrandKit(proj.brandKit);
            setAspectRatio(proj.aspectRatio);
            setGlossaryInput(proj.glossaryTerms.join(', '));
            setStatusNote(`Loaded project "${proj.title}".`);
          } catch (err) {
            setStatusNote(err instanceof Error ? err.message : 'Invalid project JSON.');
          }
          e.target.value = '';
        }}
      />
      <input
        ref={batchInputRef}
        type="file"
        multiple
        accept="video/*,audio/*,.mp4,.webm,.mov,.mp3,.wav,.m4a,.ogg"
        className="hidden"
        onChange={(e) => {
          handleAddBatchFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={brandLogoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              setBrandKit((prev) => ({ ...prev, logoDataUrl: reader.result as string }));
            }
          };
          reader.readAsDataURL(f);
          e.target.value = '';
        }}
      />

      {/* Top Studio Bar */}
      <header className="border-b border-white/10 bg-[#0B0D14]/90 backdrop-blur-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-2 text-[11px] font-medium text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-0.5 rounded-md">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{ui.badgePrivacy}</span>
            {activeBackend !== 'sample' && (
              <span className="text-slate-300">
                · {activeBackend.toUpperCase()}
                {realtimeFactor ? ` (${realtimeFactor}× RT)` : ''}
              </span>
            )}
          </div>
          <h1 className="text-lg md:text-xl font-extrabold tracking-tight text-white">
            {ui.title}
          </h1>
          <p className="text-xs text-slate-400 max-w-2xl line-clamp-1">{ui.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleLoadSampleDemo()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {ui.sampleDemoBtn}
          </button>

          <button
            type="button"
            onClick={() => void handleToggleMicRecording()}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
              isRecordingMic
                ? 'bg-rose-600 border-rose-400 text-white animate-pulse'
                : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200'
            }`}
          >
            {isRecordingMic ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            {isRecordingMic ? ui.stopMicBtn : ui.recordMicBtn}
          </button>

          <button
            type="button"
            onClick={() => setShowBrandModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200"
          >
            <BookmarkCheck className="w-3.5 h-3.5 text-amber-400" />
            {ui.brandKitBtn}
          </button>

          <button
            type="button"
            onClick={() => {
              setSubtitleExportFormat('json');
              setTimeout(() => void handleDownloadSubtitleOrDoc(), 0);
            }}
            disabled={segments.length === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-40 border border-white/10 text-xs text-slate-200"
          >
            <Save className="w-3.5 h-3.5" />
            {ui.saveProjectBtn}
          </button>

          <button
            type="button"
            onClick={() => loadJsonInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            {ui.loadProjectBtn}
          </button>

          <div className="inline-flex items-center rounded-lg border border-white/10 bg-white/5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              title="Undo (Ctrl+Z)"
              className="p-1.5 hover:bg-white/10 disabled:opacity-30"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="Redo"
              className="p-1.5 hover:bg-white/10 disabled:opacity-30 border-s border-white/10"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Two-Column Studio Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* Stage & Timeline Column */}
        <section className="lg:col-span-7 xl:col-span-7 p-4 flex flex-col gap-3 border-b lg:border-b-0 lg:border-e border-white/10">
          {/* AI Model & Language Control Strip */}
          <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
            >
              <Upload className="w-3.5 h-3.5" />
              {mediaFile ? mediaFile.name.slice(0, 22) : 'Open Media'}
            </button>

            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value as ExtendedWhisperModelId)}
              aria-label="Whisper Model"
              className="bg-[#121521] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
            >
              <option value="whisper-tiny">Tiny (~75 MB · Fastest)</option>
              <option value="whisper-base">Base (~145 MB · Balanced)</option>
              <option value="whisper-small">Small (~480 MB · Best Arabic/Mix)</option>
              <option value="whisper-medium">Medium (~1.5 GB · Max WebGPU)</option>
            </select>

            <select
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value as WhisperLanguageCode)}
              aria-label="Spoken Language"
              className="bg-[#121521] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
            >
              {WHISPER_LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {l === 'auto' ? 'Auto-Detect (99+ Langs)' : l}
                </option>
              ))}
            </select>

            <select
              value={whisperTask}
              onChange={(e) => setWhisperTask(e.target.value as 'transcribe' | 'translate')}
              aria-label="Task"
              className="bg-[#121521] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-slate-100"
            >
              <option value="transcribe">Transcribe (Original)</option>
              <option value="translate">Translate → English</option>
            </select>

            <span
              className={`text-[11px] px-2 py-1 rounded border ${
                modelCacheMap[selectedModel]?.cached
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-slate-800/70 border-white/10 text-slate-400'
              }`}
            >
              {modelCacheMap[selectedModel]?.cached ? ui.localCacheReady : ui.localCacheMissing}
            </span>

            <div className="ms-auto flex items-center gap-2">
              {!isTranscribing ? (
                <>
                  <button
                    type="button"
                    disabled={!mediaFile || pcm16k.length === 0}
                    onClick={handleRequestTranscribe}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-40 text-xs font-bold text-white shadow-lg shadow-indigo-950/50"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    {ui.transcribeBtn}
                  </button>
                  {resumableChunkIdx && (
                    <button
                      type="button"
                      onClick={() => void executeTranscription(resumableChunkIdx)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-xs text-amber-200"
                    >
                      <RotateCcw className="w-3 h-3" />
                      {ui.resumeBtn}
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => asrAbortRef.current?.abort()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white"
                >
                  <Square className="w-3 h-3" />
                  {ui.pauseCancelBtn}
                </button>
              )}
            </div>
          </div>

          {/* Warnings / Progress / Missing Model Diagnostics */}
          {longFileWarning && (
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-xs text-amber-200">
              Long media detected (&gt;2 hours). Audio is streamed in 30s VAD chunks to protect browser RAM.
            </div>
          )}

          {mediaLoadingPct !== null && (
            <div className="rounded-lg bg-white/5 border border-white/10 p-2.5 text-xs">
              <div className="flex justify-between mb-1">
                <span>Demuxing & extracting 16 kHz audio locally...</span>
                <span dir="ltr">{mediaLoadingPct}%</span>
              </div>
              <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-violet-500 transition-all"
                  style={{ width: `${mediaLoadingPct}%` }}
                />
              </div>
            </div>
          )}

          {asrProgress && (
            <div className="rounded-lg bg-indigo-950/50 border border-indigo-500/30 p-2.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between text-indigo-200">
                <span>
                  {asrProgress.stage} · Chunk {asrProgress.chunkIndex}/{asrProgress.totalChunks} (
                  {activeBackend.toUpperCase()})
                </span>
                <span dir="ltr">
                  {asrProgress.percent}%
                  {asrProgress.etaSec !== null ? ` · ETA ~${asrProgress.etaSec}s` : ''}
                </span>
              </div>
              <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all"
                  style={{ width: `${asrProgress.percent}%` }}
                />
              </div>
            </div>
          )}

          {missingModelFiles && (
            <div className="rounded-xl bg-amber-950/40 border border-amber-500/40 p-3 text-xs space-y-2">
              <div className="flex items-start justify-between gap-2 text-amber-200 font-semibold">
                <span>{ui.missingModelBanner}</span>
                <button
                  type="button"
                  onClick={() => setMissingModelFiles(null)}
                  className="text-amber-300 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <pre
                dir="ltr"
                className="bg-black/50 rounded-lg p-2 text-[11px] text-amber-100 overflow-x-auto max-h-28"
              >
                {missingModelFiles.join('\n')}
              </pre>
            </div>
          )}

          {statusNote && (
            <div className="rounded-lg bg-slate-900/90 border border-white/10 px-3 py-1.5 text-xs text-slate-300 flex items-center justify-between">
              <span>{statusNote}</span>
              <button
                type="button"
                onClick={() => setStatusNote('')}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Video / Caption Canvas Stage */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) void loadMediaFile(f);
            }}
            className="relative flex-1 min-h-[300px] max-h-[500px] rounded-2xl bg-[#040508] border border-white/10 flex items-center justify-center overflow-hidden p-3"
          >
            {mediaUrl && isVideoMedia && (
              <video
                ref={videoRef}
                src={mediaUrl}
                playsInline
                onEnded={() => setIsPlaying(false)}
                className="hidden"
              />
            )}
            {mediaUrl && !isVideoMedia && (
              <audio
                ref={audioRef}
                src={mediaUrl}
                onEnded={() => setIsPlaying(false)}
                className="hidden"
              />
            )}

            {!mediaUrl ? (
              <div className="text-center max-w-md space-y-3 p-6">
                <div className="w-12 h-12 rounded-2xl bg-violet-500/15 border border-violet-500/30 mx-auto flex items-center justify-center text-violet-300">
                  <Film className="w-6 h-6" />
                </div>
                <p className="text-sm font-medium text-slate-200">{ui.uploadDropPrompt}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 rounded-lg bg-white text-slate-950 text-xs font-bold hover:bg-slate-200"
                  >
                    Choose Video / Audio
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLoadSampleDemo()}
                    className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white border border-white/15"
                  >
                    {ui.sampleDemoBtn}
                  </button>
                </div>
              </div>
            ) : (
              <canvas
                ref={canvasRef}
                className="max-h-full max-w-full rounded-xl shadow-2xl border border-white/10 object-contain"
              />
            )}

            {/* Aspect Ratio & Safe Zone Floating Pill */}
            <div className="absolute top-3 start-3 flex flex-wrap items-center gap-1.5 bg-black/70 backdrop-blur-md border border-white/10 rounded-lg p-1">
              {(['9:16', '1:1', '4:5', '16:9', 'original'] as VideoAspectRatio[]).map((ar) => (
                <button
                  key={ar}
                  type="button"
                  onClick={() => setAspectRatio(ar)}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold transition ${
                    aspectRatio === ar
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {ar}
                </button>
              ))}
              <select
                value={styleConfig.safeZone}
                onChange={(e) =>
                  setStyleConfig((prev) => ({
                    ...prev,
                    safeZone: e.target.value as SafeZonePlatform,
                  }))
                }
                aria-label="Safe Zone Overlay"
                className="bg-transparent text-[11px] text-amber-300 px-1.5 py-0.5 outline-none border-s border-white/15"
              >
                <option value="none" className="bg-slate-900">
                  Safe Zone: Off
                </option>
                <option value="tiktok" className="bg-slate-900">
                  TikTok Guide
                </option>
                <option value="reels" className="bg-slate-900">
                  Reels Guide
                </option>
                <option value="shorts" className="bg-slate-900">
                  Shorts Guide
                </option>
              </select>
            </div>
          </div>

          {/* Transport + Waveform Timeline with Cut-List Visualization */}
          <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!mediaUrl}
                  onClick={togglePlayPause}
                  className="w-8 h-8 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 flex items-center justify-center text-white"
                  title="Play / Pause (Space)"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
                <span dir="ltr" className="text-xs font-mono text-slate-300">
                  {formatClock(currentTimeSec)} / {formatClock(durationSec)}
                </span>
                {cutRanges.length > 0 && (
                  <span dir="ltr" className="text-[11px] px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300">
                    Edited: {formatClock(editedDurationSec)} ({cutRanges.length} cuts)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={playbackRate}
                  onChange={(e) => {
                    const r = Number(e.target.value);
                    setPlaybackRate(r);
                    if (activeMediaEl) activeMediaEl.playbackRate = r;
                  }}
                  aria-label="Playback speed"
                  className="bg-[#121521] border border-white/15 rounded-md px-2 py-1 text-xs text-slate-200"
                >
                  {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                    <option key={r} value={r}>
                      {r}x
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(true)}
                  className="lg:hidden px-3 py-1 rounded-lg bg-violet-600 text-xs font-semibold text-white"
                >
                  Open Studio Tools
                </button>
              </div>
            </div>

            {/* Interactive Waveform Scrubber */}
            <div
              dir="ltr"
              role="slider"
              aria-label="Audio Waveform Timeline"
              aria-valuemin={0}
              aria-valuemax={durationSec || 100}
              aria-valuenow={currentTimeSec}
              tabIndex={0}
              onClick={(e) => {
                if (!durationSec) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                seekMediaTo(ratio * durationSec);
              }}
              className="relative h-12 rounded-lg bg-black/50 border border-white/10 overflow-hidden cursor-pointer flex items-center gap-[1px] px-1"
            >
              {/* Cut Range Red Overlays */}
              {durationSec > 0 &&
                cutRanges.map((c) => (
                  <div
                    key={c.id}
                    style={{
                      left: `${(c.start / durationSec) * 100}%`,
                      width: `${Math.max(0.5, ((c.end - c.start) / durationSec) * 100)}%`,
                    }}
                    className="absolute inset-y-0 bg-rose-500/30 border-x border-rose-400/50 pointer-events-none"
                  />
                ))}

              {/* Waveform Bars */}
              {(waveformPeaks.length > 0 ? waveformPeaks : new Array(100).fill(0.12)).map(
                (peak, idx, arr) => {
                  const pct = idx / arr.length;
                  const played = durationSec > 0 && pct <= currentTimeSec / durationSec;
                  return (
                    <div
                      key={idx}
                      style={{ height: `${Math.max(12, Math.round(peak * 92))}%` }}
                      className={`flex-1 rounded-full transition-colors ${
                        played ? 'bg-violet-400' : 'bg-slate-600/70'
                      }`}
                    />
                  );
                }
              )}

              {/* Playhead Needle */}
              {durationSec > 0 && (
                <div
                  style={{ left: `${(currentTimeSec / durationSec) * 100}%` }}
                  className="absolute inset-y-0 w-0.5 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)] pointer-events-none"
                />
              )}
            </div>
          </div>
        </section>

        {/* Right / Docked Inspector Column (Desktop always visible; Mobile via sheet toggle) */}
        <aside
          className={`${
            mobileDrawerOpen
              ? 'fixed inset-0 z-50 bg-[#0B0D14] flex flex-col'
              : 'hidden lg:flex lg:col-span-5 xl:col-span-5 flex-col bg-[#0B0D14]'
          } min-h-0`}
        >
          {/* Tab Strip */}
          <div className="border-b border-white/10 px-3 pt-2 flex items-center justify-between gap-2 overflow-x-auto">
            <div className="flex items-center gap-1">
              {(
                [
                  ['transcript', ui.tabTranscript, FileText],
                  ['style', ui.tabStyle, Palette],
                  ['insights', ui.tabInsights, Sparkles],
                  ['export', ui.tabExport, Download],
                  ['batch', ui.tabBatch, Layers],
                ] as const
              ).map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 whitespace-nowrap transition ${
                    activeTab === key
                      ? 'border-violet-500 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>
            {mobileDrawerOpen && (
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="lg:hidden p-1.5 rounded-lg bg-white/10 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Tab Panel Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* TAB 1: TRANSCRIPT & NON-DESTRUCTIVE CUTS */}
            {activeTab === 'transcript' && (
              <div className="space-y-3">
                {/* Action Toolbar */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={segments.length === 0}
                    onClick={handleRemoveFillers}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs disabled:opacity-40"
                  >
                    <Scissors className="w-3 h-3 text-rose-400" />
                    {ui.removeFillersBtn}
                  </button>
                  <button
                    type="button"
                    disabled={pcm16k.length === 0}
                    onClick={handleRemoveSilence}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs disabled:opacity-40"
                  >
                    <AudioWaveform className="w-3 h-3 text-amber-400" />
                    {ui.removeSilenceBtn}
                  </button>
                  <button
                    type="button"
                    disabled={segments.length === 0}
                    onClick={handleAutoSpeakers}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs disabled:opacity-40"
                  >
                    <Users className="w-3 h-3 text-sky-400" />
                    {ui.autoSpeakersBtn}
                  </button>
                  <button
                    type="button"
                    disabled={segments.length === 0}
                    onClick={handleToggleAutoEmoji}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs disabled:opacity-40 ${
                      autoEmojiEnabled
                        ? 'bg-violet-600/25 border-violet-400 text-violet-200'
                        : 'bg-white/5 hover:bg-white/10 border-white/10'
                    }`}
                  >
                    <span>🔥</span>
                    {ui.autoEmojiBtn}
                  </button>
                  <button
                    type="button"
                    disabled={segments.length === 0}
                    onClick={handleToggleArabicNumerals}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs disabled:opacity-40 ${
                      arabicNumeralsMode
                        ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
                        : 'bg-white/5 hover:bg-white/10 border-white/10'
                    }`}
                  >
                    {ui.arabicNumeralsBtn}
                  </button>
                  <button
                    type="button"
                    disabled={segments.length === 0}
                    onClick={() => secondarySrtInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs disabled:opacity-40"
                  >
                    <Plus className="w-3 h-3 text-emerald-400" />
                    {ui.bilingualBtn}
                  </button>
                </div>

                {/* Silence Detection Controls & Glossary */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-white/[0.02] border border-white/10 rounded-xl p-2.5">
                  <label className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Silence dB: {silenceThresholdDb}dB</span>
                    <input
                      type="range"
                      min={-50}
                      max={-20}
                      value={silenceThresholdDb}
                      onChange={(e) => setSilenceThresholdDb(Number(e.target.value))}
                      className="w-24 accent-violet-500"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Min Pause: {silenceMinMs}ms</span>
                    <input
                      type="range"
                      min={250}
                      max={2000}
                      step={50}
                      value={silenceMinMs}
                      onChange={(e) => setSilenceMinMs(Number(e.target.value))}
                      className="w-24 accent-violet-500"
                    />
                  </label>
                </div>

                {/* Find / Replace & Custom Glossary */}
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    <div className="relative flex-1 min-w-[120px]">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute top-2.5 start-2.5" />
                      <input
                        type="text"
                        value={findText}
                        onChange={(e) => setFindText(e.target.value)}
                        placeholder={ui.searchPlaceholder}
                        className="w-full bg-white/5 border border-white/10 rounded-lg ps-8 pe-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <input
                      type="text"
                      value={replaceText}
                      onChange={(e) => setReplaceText(e.target.value)}
                      placeholder={ui.replacePlaceholder}
                      className="flex-1 min-w-[110px] bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={handleFindReplaceAll}
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold"
                    >
                      {ui.replaceAllBtn}
                    </button>
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={glossaryInput}
                      onChange={(e) => setGlossaryInput(e.target.value)}
                      placeholder={ui.glossaryPlaceholder}
                      className="flex-1 bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                    />
                    <button
                      type="button"
                      disabled={segments.length === 0}
                      onClick={() => commitHistory(applyGlossaryTerms(segments, glossaryTerms))}
                      className="px-2.5 py-1.5 rounded-lg bg-violet-600/25 border border-violet-500/40 text-xs text-violet-200 disabled:opacity-40"
                    >
                      Apply Glossary
                    </button>
                  </div>
                </div>

                {/* Speaker Rename Strip */}
                {uniqueSpeakers.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 bg-white/[0.02] border border-white/10 rounded-lg p-2 text-xs">
                    <select
                      value={speakerRenameFrom || uniqueSpeakers[0]}
                      onChange={(e) => setSpeakerRenameFrom(e.target.value)}
                      className="bg-[#121521] border border-white/15 rounded px-2 py-1 text-xs"
                    >
                      {uniqueSpeakers.map((sp) => (
                        <option key={sp} value={sp}>
                          {sp}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={speakerRenameTo}
                      onChange={(e) => setSpeakerRenameTo(e.target.value)}
                      placeholder="New speaker name..."
                      className="flex-1 min-w-[120px] bg-white/5 border border-white/10 rounded px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const target = speakerRenameFrom || uniqueSpeakers[0];
                        if (!target || !speakerRenameTo.trim()) return;
                        commitHistory(renameSpeaker(segments, target, speakerRenameTo));
                        setSpeakerRenameTo('');
                      }}
                      className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-xs font-medium"
                    >
                      Rename
                    </button>
                  </div>
                )}

                {/* Word-by-Word Interactive Transcript Editor */}
                <div className="space-y-2.5">
                  {segments.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-xs text-slate-400">
                      Load a video/audio file (or click <strong>{ui.sampleDemoBtn}</strong>) to edit words, cut pauses, and animate captions.
                    </div>
                  ) : (
                    segments.map((seg, sIdx) => {
                      const activeSeg =
                        currentTimeSec >= seg.start && currentTimeSec <= seg.end;
                      return (
                        <div
                          key={seg.id}
                          className={`rounded-xl border p-3 transition ${
                            activeSeg
                              ? 'bg-violet-950/35 border-violet-500/50'
                              : 'bg-white/[0.02] border-white/10'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                dir="ltr"
                                onClick={() => seekMediaTo(seg.start)}
                                className="font-mono text-violet-300 hover:underline"
                              >
                                {formatClock(seg.start)}
                              </button>
                              {seg.speaker && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300">
                                  {seg.speaker}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              {sIdx < segments.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    commitHistory(mergeWithNextSegment(segments, seg.id))
                                  }
                                  className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/10 text-[10px]"
                                >
                                  Merge Next
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Mixed RTL/LTR auto direction block */}
                          <div dir="auto" className="flex flex-wrap gap-1.5 leading-relaxed">
                            {seg.words.map((w, wIdx) => {
                              const isCurrentWord =
                                currentTimeSec >= w.start && currentTimeSec <= w.end;
                              const isEditing =
                                editingWordRef?.segId === seg.id &&
                                editingWordRef?.wordId === w.id;

                              if (isEditing) {
                                return (
                                  <input
                                    key={w.id}
                                    autoFocus
                                    value={editingWordDraft}
                                    onChange={(e) => setEditingWordDraft(e.target.value)}
                                    onBlur={handleSaveWordEdit}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') handleSaveWordEdit();
                                      if (e.key === 'Escape') setEditingWordRef(null);
                                    }}
                                    className="bg-slate-900 border border-violet-400 rounded px-1.5 py-0.5 text-sm text-white w-28"
                                  />
                                );
                              }

                              return (
                                <span
                                  key={w.id}
                                  className={`group inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-sm cursor-pointer transition ${
                                    w.deleted
                                      ? 'line-through text-rose-400/70 bg-rose-500/10'
                                      : isCurrentWord
                                      ? 'bg-amber-400 text-slate-950 font-bold'
                                      : w.glossaryMatched
                                      ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/30'
                                      : 'hover:bg-white/10 text-slate-100'
                                  }`}
                                  onClick={() => seekMediaTo(w.start)}
                                  onDoubleClick={() => {
                                    setEditingWordRef({ segId: seg.id, wordId: w.id });
                                    setEditingWordDraft(w.text);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && wIdx > 0) {
                                      commitHistory(
                                        splitSegmentAtWord(segments, seg.id, wIdx)
                                      );
                                    }
                                  }}
                                  title="Click to seek · Double-click to edit · Trash to cut from video"
                                >
                                  <span>
                                    {w.emoji ? `${w.emoji} ` : ''}
                                    {w.text}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label={w.deleted ? 'Restore word' : 'Cut word'}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleToggleWordDelete(seg.id, w.id);
                                    }}
                                    className="opacity-50 group-hover:opacity-100 text-[10px] hover:text-rose-400"
                                  >
                                    {w.deleted ? '↺' : '×'}
                                  </button>
                                </span>
                              );
                            })}
                          </div>

                          {seg.secondaryText && (
                            <p
                              dir="auto"
                              className="mt-2 text-xs text-cyan-200/90 border-t border-white/10 pt-1.5"
                            >
                              {seg.secondaryText}
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: 36 ANIMATED CAPTION STYLES */}
            {activeTab === 'style' && (
              <div className="space-y-4">
                {/* Category Filter */}
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', 'All (36)'],
                      ['arabic-rtl', 'Arabic & Urdu RTL'],
                      ['viral', 'Viral'],
                      ['karaoke', 'Karaoke'],
                      ['neon', 'Neon'],
                      ['editorial', 'Editorial'],
                      ['broadcast', 'Broadcast'],
                    ] as const
                  ).map(([cat, label]) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setPresetCategoryFilter(cat)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                        presetCategoryFilter === cat
                          ? 'bg-violet-600 text-white'
                          : 'bg-white/5 hover:bg-white/10 text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Preset Grid */}
                <div className="grid grid-cols-2 gap-2 max-h-72 overflow-y-auto pe-1">
                  {filteredPresets.map((preset) => {
                    const selected = styleConfig.presetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          setStyleConfig({
                            ...preset.config,
                            safeZone: styleConfig.safeZone,
                            autoEmoji: styleConfig.autoEmoji,
                          })
                        }
                        className={`text-start rounded-xl border p-2.5 transition ${
                          selected
                            ? 'bg-violet-600/20 border-violet-400'
                            : 'bg-white/[0.03] hover:bg-white/[0.06] border-white/10'
                        }`}
                      >
                        <div
                          className="text-sm font-extrabold truncate mb-1"
                          style={{
                            fontFamily: preset.config.fontFamily,
                            color: preset.config.highlightColor,
                          }}
                        >
                          {lang === 'ar' ? preset.nameAr : preset.nameEn}
                        </div>
                        <div className="text-[10px] text-slate-400 flex items-center justify-between">
                          <span>{preset.config.animationKind}</span>
                          <span>{preset.category}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Fine-Grain Style Controls */}
                <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-slate-400 block">Font Family</span>
                      <select
                        value={styleConfig.fontFamily}
                        onChange={(e) =>
                          setStyleConfig((p) => ({
                            ...p,
                            fontFamily: e.target.value as CaptionFontFamily,
                          }))
                        }
                        className="w-full bg-[#121521] border border-white/15 rounded-lg px-2 py-1.5 text-xs"
                      >
                        <option value="'Cairo', 'IBM Plex Sans Arabic', sans-serif">Cairo (Arabic + Latin)</option>
                        <option value="'Tajawal', 'Cairo', sans-serif">Tajawal (Modern Arabic)</option>
                        <option value="'Noto Naskh Arabic', 'Cairo', serif">Noto Naskh Arabic</option>
                        <option value="'Noto Nastaliq Urdu', 'Noto Naskh Arabic', serif">Noto Nastaliq Urdu</option>
                        <option value="'IBM Plex Sans Arabic', system-ui, sans-serif">IBM Plex Sans Arabic</option>
                        <option value="system-ui, -apple-system, 'Segoe UI', sans-serif">System UI Sans</option>
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-slate-400 block">
                        Font Size: {styleConfig.fontSizePx}px
                      </span>
                      <input
                        type="range"
                        min={28}
                        max={84}
                        value={styleConfig.fontSizePx}
                        onChange={(e) =>
                          setStyleConfig((p) => ({ ...p, fontSizePx: Number(e.target.value) }))
                        }
                        className="w-full accent-violet-500"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-slate-400 block">
                        Vertical Position: {styleConfig.positionYPercent}%
                      </span>
                      <input
                        type="range"
                        min={15}
                        max={90}
                        value={styleConfig.positionYPercent}
                        onChange={(e) =>
                          setStyleConfig((p) => ({
                            ...p,
                            positionYPercent: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-violet-500"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-slate-400 block">
                        Words / Line: {styleConfig.wordsPerLine}
                      </span>
                      <input
                        type="range"
                        min={1}
                        max={8}
                        value={styleConfig.wordsPerLine}
                        onChange={(e) =>
                          setStyleConfig((p) => ({ ...p, wordsPerLine: Number(e.target.value) }))
                        }
                        className="w-full accent-violet-500"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <label className="inline-flex items-center gap-1.5">
                      <span>Text</span>
                      <input
                        type="color"
                        value={styleConfig.textColor}
                        onChange={(e) =>
                          setStyleConfig((p) => ({ ...p, textColor: e.target.value }))
                        }
                        className="w-6 h-6 rounded bg-transparent border-0"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <span>Highlight</span>
                      <input
                        type="color"
                        value={styleConfig.highlightColor}
                        onChange={(e) =>
                          setStyleConfig((p) => ({ ...p, highlightColor: e.target.value }))
                        }
                        className="w-6 h-6 rounded bg-transparent border-0"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <span>Outline</span>
                      <input
                        type="color"
                        value={styleConfig.strokeColor}
                        onChange={(e) =>
                          setStyleConfig((p) => ({ ...p, strokeColor: e.target.value }))
                        }
                        className="w-6 h-6 rounded bg-transparent border-0"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5 ms-auto cursor-pointer">
                      <input
                        type="checkbox"
                        checked={reducedMotion}
                        onChange={(e) => setReducedMotion(e.target.checked)}
                        className="accent-violet-500"
                      />
                      <span>{ui.reducedMotionLabel}</span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: AUTO CHAPTERS, SUMMARY & SUGGESTED VIRAL MOMENTS */}
            {activeTab === 'insights' && (
              <div className="space-y-4">
                {/* Auto Chapters */}
                <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-2">
                  <h2 className="text-xs font-bold text-white uppercase tracking-wider">
                    {ui.chaptersHeading}
                  </h2>
                  {chapters.length === 0 ? (
                    <p className="text-xs text-slate-400">No transcript yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {chapters.map((ch) => (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => seekMediaTo(ch.start)}
                          className="w-full text-start flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs"
                        >
                          <span dir="auto" className="truncate font-medium text-slate-100">
                            {ch.title}
                          </span>
                          <span dir="ltr" className="font-mono text-violet-300 shrink-0">
                            {formatClock(ch.start)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Summary & Hashtags */}
                <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold text-white uppercase tracking-wider">
                      {ui.summaryHeading}
                    </h2>
                    <button
                      type="button"
                      disabled={summaryBullets.length === 0}
                      onClick={() => {
                        const txt = `${summaryBullets.map((b) => `• ${b}`).join('\n')}\n\n${hashtags.join(' ')}`;
                        void navigator.clipboard?.writeText(txt);
                        setCopiedInsights(true);
                        setTimeout(() => setCopiedInsights(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 text-[11px] disabled:opacity-40"
                    >
                      {copiedInsights ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      Copy
                    </button>
                  </div>
                  <ul dir="auto" className="space-y-1 text-xs text-slate-300 list-disc ps-4">
                    {summaryBullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                  {hashtags.length > 0 && (
                    <div dir="auto" className="flex flex-wrap gap-1.5 pt-1">
                      {hashtags.map((tag) => (
                        <span
                          key={tag}
                          className="text-[11px] px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-200 border border-cyan-500/25"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Suggested Viral Moments */}
                <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-2">
                  <div>
                    <h2 className="text-xs font-bold text-white uppercase tracking-wider">
                      {ui.viralMomentsHeading}
                    </h2>
                    <p className="text-[11px] text-slate-400 mt-0.5">{ui.viralDisclaimer}</p>
                  </div>
                  <div className="space-y-2">
                    {viralMoments.map((vm) => (
                      <div
                        key={vm.id}
                        className="rounded-lg bg-white/5 border border-white/10 p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span dir="auto" className="text-xs font-bold text-white truncate">
                            {vm.title}
                          </span>
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 shrink-0">
                            Score {vm.score}
                          </span>
                        </div>
                        <p dir="auto" className="text-[11px] text-slate-300 line-clamp-2">
                          {vm.transcriptExcerpt}
                        </p>
                        <div className="flex items-center justify-between pt-1">
                          <span dir="ltr" className="text-[11px] font-mono text-slate-400">
                            {formatClock(vm.start)} – {formatClock(vm.end)}
                          </span>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => seekMediaTo(vm.start)}
                              className="px-2 py-1 rounded bg-white/10 hover:bg-white/15 text-[11px]"
                            >
                              Preview
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleExportVideo({ start: vm.start, end: vm.end })
                              }
                              className="px-2 py-1 rounded bg-violet-600 hover:bg-violet-500 text-[11px] font-semibold text-white"
                            >
                              {ui.exportClipBtn}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: VIDEO & SUBTITLE EXPORT */}
            {activeTab === 'export' && (
              <div className="space-y-4">
                {/* Burned-in Video Export */}
                <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3.5 space-y-3">
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <Film className="w-4 h-4 text-violet-400" />
                    {ui.exportVideoBtn}
                  </h2>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <label className="space-y-1">
                      <span className="text-slate-400 block">Format</span>
                      <select
                        value={videoExportFormat}
                        onChange={(e) => setVideoExportFormat(e.target.value as VideoExportFormat)}
                        className="w-full bg-[#121521] border border-white/15 rounded-lg px-2 py-1.5"
                      >
                        <option value="mp4">MP4 (H.264+AAC)</option>
                        <option value="webm">WebM (VP9+Opus)</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400 block">Resolution</span>
                      <select
                        value={videoExportRes}
                        onChange={(e) =>
                          setVideoExportRes(e.target.value as VideoResolutionPreset)
                        }
                        className="w-full bg-[#121521] border border-white/15 rounded-lg px-2 py-1.5"
                      >
                        <option value="1080p">1080p HD</option>
                        <option value="720p">720p Fast</option>
                        <option value="source">Source</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400 block">FPS</span>
                      <select
                        value={videoExportFps}
                        onChange={(e) => setVideoExportFps(Number(e.target.value) as 30 | 60)}
                        className="w-full bg-[#121521] border border-white/15 rounded-lg px-2 py-1.5"
                      >
                        <option value={30}>30 fps</option>
                        <option value={60}>60 fps</option>
                      </select>
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-3 text-xs text-slate-300">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={burnCaptionsExport}
                        onChange={(e) => setBurnCaptionsExport(e.target.checked)}
                        className="accent-violet-500"
                      />
                      Burn Animated Captions
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={smartFaceCrop}
                        onChange={(e) => setSmartFaceCrop(e.target.checked)}
                        className="accent-violet-500"
                      />
                      Smart Face Crop
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeBrandExport}
                        onChange={(e) => setIncludeBrandExport(e.target.checked)}
                        className="accent-violet-500"
                      />
                      Brand Kit Overlay
                    </label>
                  </div>

                  {videoExportProgress ? (
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs text-violet-200">
                        <span>
                          {videoExportProgress.stage} ({videoExportProgress.mode})
                        </span>
                        <span dir="ltr">
                          {videoExportProgress.percent}% ({videoExportProgress.frameIndex}/
                          {videoExportProgress.totalFrames})
                        </span>
                      </div>
                      <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-violet-500 transition-all"
                          style={{ width: `${videoExportProgress.percent}%` }}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => videoExportAbortRef.current?.abort()}
                        className="w-full py-1.5 rounded-lg bg-rose-600/80 text-xs font-semibold text-white"
                      >
                        Cancel Export
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={pcm16k.length === 0}
                        onClick={() => void handleExportVideo()}
                        className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-40 text-xs font-bold text-white"
                      >
                        {ui.exportVideoBtn}
                      </button>
                      <button
                        type="button"
                        disabled={!mediaUrl}
                        onClick={async () => {
                          const png = await renderThumbnailPngBlob({
                            videoElement: isVideoMedia ? videoRef.current : null,
                            aspectRatio,
                            currentTimeSec,
                            totalDurationSec: durationSec,
                            segments,
                            style: styleConfig,
                            brandKit,
                            logoImage: brandLogoImg,
                          });
                          triggerBlobDownload(png, 'caption-thumbnail.png');
                        }}
                        className="px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 text-xs font-semibold"
                      >
                        {ui.thumbnailBtn}
                      </button>
                    </div>
                  )}
                </div>

                {/* Subtitle & Document Formats */}
                <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3.5 space-y-3">
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <FileText className="w-4 h-4 text-emerald-400" />
                    {ui.exportSubtitlesBtn}
                  </h2>

                  <div className="grid grid-cols-5 gap-1.5 text-xs">
                    {(
                      ['srt', 'vtt', 'ass', 'lrc', 'txt', 'md', 'docx', 'csv', 'json', 'edl'] as TranscriptExportFormat[]
                    ).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setSubtitleExportFormat(fmt)}
                        className={`py-1.5 rounded-lg font-bold uppercase border transition ${
                          subtitleExportFormat === fmt
                            ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
                            : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
                        }`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-3 text-xs text-slate-300">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeSpeakersExport}
                        onChange={(e) => setIncludeSpeakersExport(e.target.checked)}
                        className="accent-emerald-500"
                      />
                      Include Speaker Names
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={remapCutsExport}
                        onChange={(e) => setRemapCutsExport(e.target.checked)}
                        className="accent-emerald-500"
                      />
                      Remap Timestamps to Cuts
                    </label>
                  </div>

                  <button
                    type="button"
                    disabled={segments.length === 0 && subtitleExportFormat !== 'edl'}
                    onClick={() => void handleDownloadSubtitleOrDoc()}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-bold text-white"
                  >
                    Download .{subtitleExportFormat.toUpperCase()}
                  </button>
                </div>

                {/* Cache Management */}
                <div className="rounded-xl bg-white/[0.02] border border-white/10 p-3 flex items-center justify-between text-xs">
                  <span className="text-slate-400">
                    Manage cached Whisper ONNX weights in Cache Storage
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await clearAllCachedWhisperModels();
                      setModelCacheMap(await inspectCachedWhisperModels());
                      setStatusNote('Cleared locally cached Whisper models.');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25"
                  >
                    <Trash2 className="w-3 h-3" />
                    {ui.clearCacheBtn}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 5: BATCH TRANSCRIPTION QUEUE */}
            {activeTab === 'batch' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => batchInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Up to 20 Media Files
                  </button>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={isBatchRunning || batchQueue.length === 0}
                      onClick={() => void handleRunBatchQueue()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-xs font-bold text-white"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                      {isBatchRunning ? 'Processing...' : 'Transcribe All'}
                    </button>
                    <button
                      type="button"
                      disabled={!batchQueue.some((b) => b.status === 'done')}
                      onClick={() => void handleDownloadBatchZip()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-bold text-white"
                    >
                      <Download className="w-3.5 h-3.5" />
                      ZIP (.SRT/.VTT/.TXT)
                    </button>
                  </div>
                </div>

                {batchQueue.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-xs text-slate-400">
                    Queue multiple clips, lectures, or podcast episodes to batch transcribe locally and export one ZIP bundle.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {batchQueue.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl bg-white/[0.03] border border-white/10 p-2.5 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-medium truncate">
                            <FileAudio className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                            {item.fileName}
                          </span>
                          <span className="text-[11px] text-slate-400 uppercase">{item.status}</span>
                        </div>
                        <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-violet-500 transition-all"
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                        {item.error && <p className="text-[11px] text-rose-400">{item.error}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Explicit Consent & Model Recommendation Modal */}
      {showConsentModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-[#111420] border border-white/15 p-5 space-y-4 shadow-2xl">
            <h2 className="text-base font-bold text-white">{ui.consentTitle}</h2>
            <p className="text-xs text-slate-300 leading-relaxed">{ui.consentBody}</p>
            <div className="rounded-xl bg-white/5 border border-white/10 p-3 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-400">Selected Model:</span>
                <span className="font-bold text-white">
                  {selectedModel} (~{EXTENDED_WHISPER_MODELS[selectedModel].approxSizeMB} MB)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Hardware Acceleration:</span>
                <span className="font-semibold text-emerald-300">
                  {webGpuAvailable && preferWebGpu ? 'WebGPU GPU' : 'WASM CPU'}
                </span>
              </div>
              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={preferWebGpu}
                  onChange={(e) => setPreferWebGpu(e.target.checked)}
                  className="accent-violet-500"
                />
                <span>Use WebGPU when available (recommended for Small/Medium)</span>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConsentModal(false)}
                className="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium"
              >
                {ui.consentCancelBtn}
              </button>
              <button
                type="button"
                onClick={() => void executeTranscription()}
                className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-bold text-white"
              >
                {ui.consentAcceptBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Brand Kit Modal */}
      {showBrandModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-[#111420] border border-white/15 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">{ui.brandKitBtn}</h2>
              <button
                type="button"
                onClick={() => setShowBrandModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-slate-400">Brand Name</span>
                <input
                  type="text"
                  value={brandKit.name}
                  onChange={(e) => setBrandKit((p) => ({ ...p, name: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-slate-400 block">Primary Color</span>
                  <input
                    type="color"
                    value={brandKit.primaryColor}
                    onChange={(e) => setBrandKit((p) => ({ ...p, primaryColor: e.target.value }))}
                    className="w-full h-8 rounded bg-transparent"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 block">Accent Color</span>
                  <input
                    type="color"
                    value={brandKit.accentColor}
                    onChange={(e) => setBrandKit((p) => ({ ...p, accentColor: e.target.value }))}
                    className="w-full h-8 rounded bg-transparent"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-slate-400">Optional Intro Title Slate</span>
                <input
                  type="text"
                  value={brandKit.introText ?? ''}
                  onChange={(e) => setBrandKit((p) => ({ ...p, introText: e.target.value }))}
                  placeholder="e.g. Functivo Podcast Episode 12"
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400">Optional Outro Title Slate</span>
                <input
                  type="text"
                  value={brandKit.outroText ?? ''}
                  onChange={(e) => setBrandKit((p) => ({ ...p, outroText: e.target.value }))}
                  placeholder="e.g. Follow for daily clips"
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                />
              </label>
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => brandLogoInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15"
                >
                  Upload Logo Watermark
                </button>
                {brandKit.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setBrandKit((p) => ({ ...p, logoDataUrl: undefined }))}
                    className="text-rose-400 hover:underline"
                  >
                    Remove Logo
                  </button>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={async () => {
                  await saveBrandKit(brandKit);
                  setShowBrandModal(false);
                  setStatusNote('Brand Kit saved locally to IndexedDB.');
                }}
                className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-bold text-white"
              >
                Save Brand Kit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AiCaptionStudioWorkbench;
