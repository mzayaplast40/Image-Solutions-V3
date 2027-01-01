import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Captions,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileArchive,
  Film,
  Languages,
  Layers,
  Mic,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { formatBytes } from '../../lib/imageEngine.ts';
import { isRtlLanguage } from '../../i18n/languages.ts';
import { getSubtitleProStrings } from '../../i18n/subtitleProStrings.ts';
import { buildSampleArabicSubtitleSrt, type SubtitleFormat } from '../../lib/fileStage4Engine.ts';
import {
  BURN_IN_STYLE_PRESETS,
  analyzeCuesDiagnostics,
  applyTwoAnchorDriftCorrection,
  autoWrapAndSplitCues,
  decodeMediaFileTo16kPcm,
  exportProSubtitles,
  exportSubtitlesBundleZip,
  findAndReplaceInCues,
  fixCuesOverlapsAndGaps,
  formatTimeSrt,
  mergeBilingualCues,
  mergeCueWithNext,
  normalizeArabicCuesText,
  parseToProCues,
  reindexCues,
  renderCaptionPreviewOnCanvas,
  splitCueById,
} from '../../lib/subtitleProEngine.ts';
import {
  WHISPER_LANGUAGES,
  WHISPER_MODEL_SPECS,
  WHISPER_REQUIRED_REL_FILES,
  type BurnInStyleConfig,
  type BurnInStylePresetId,
  type ProSubtitleCue,
  type ProSubtitleExportFormat,
  type WhisperLanguageCode,
  type WhisperModelId,
  type WhisperWorkerRequest,
  type WhisperWorkerResponse,
} from '../../lib/subtitleProTypes.ts';

type StudioTab = 'auto-captions' | 'timeline' | 'bilingual' | 'export';

const WHISPER_CACHE_NAME = 'whisper-asr-models-v1';

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1400);
}

function downloadText(content: string, mimeType: string, fileName: string): void {
  downloadBlob(new Blob([content], { type: mimeType }), fileName);
}

function parseFlexibleTimeInputToMs(raw: string): number {
  const s = raw.trim().replace(',', '.');
  if (!s) return 0;
  if (/^\d+(\.\d+)?$/.test(s)) {
    return Math.max(0, Math.round(Number(s) * 1000));
  }
  const parts = s.split(':');
  let h = 0;
  let m = 0;
  let sec = 0;
  if (parts.length === 3) {
    h = Number(parts[0]) || 0;
    m = Number(parts[1]) || 0;
    sec = Number(parts[2]) || 0;
  } else if (parts.length === 2) {
    m = Number(parts[0]) || 0;
    sec = Number(parts[1]) || 0;
  } else {
    sec = Number(parts[0]) || 0;
  }
  return Math.max(0, Math.round((h * 3600 + m * 60 + sec) * 1000));
}

function getLanguageOptionLabel(code: WhisperLanguageCode, isArabicUi: boolean): string {
  const map: Record<WhisperLanguageCode, { en: string; ar: string }> = {
    auto: { en: 'Auto-Detect', ar: 'كشف تلقائي (Auto)' },
    arabic: { en: 'Arabic (العربية)', ar: 'العربية (Arabic)' },
    english: { en: 'English', ar: 'الإنجليزية (English)' },
    urdu: { en: 'Urdu (اردو)', ar: 'الأردية (Urdu)' },
    spanish: { en: 'Spanish', ar: 'الإسبانية (Spanish)' },
    french: { en: 'French', ar: 'الفرنسية (French)' },
    german: { en: 'German', ar: 'الألمانية (German)' },
    turkish: { en: 'Turkish', ar: 'التركية (Turkish)' },
    hindi: { en: 'Hindi', ar: 'الهندية (Hindi)' },
    chinese: { en: 'Chinese', ar: 'الصينية (Chinese)' },
    japanese: { en: 'Japanese', ar: 'اليابانية (Japanese)' },
    korean: { en: 'Korean', ar: 'الكورية (Korean)' },
    indonesian: { en: 'Indonesian', ar: 'الإندونيسية (Indonesian)' },
    russian: { en: 'Russian', ar: 'الروسية (Russian)' },
    portuguese: { en: 'Portuguese', ar: 'البرتغالية (Portuguese)' },
    italian: { en: 'Italian', ar: 'الإيطالية (Italian)' },
    bengali: { en: 'Bengali', ar: 'البنغالية (Bengali)' },
  };
  return isArabicUi ? map[code].ar : map[code].en;
}

export function SubtitleStudioWorkbench() {
  const { lang } = useApp();
  const isRtl = isRtlLanguage(lang);
  const t = useMemo(() => getSubtitleProStrings(lang), [lang]);

  const [activeTab, setActiveTab] = useState<StudioTab>('timeline');
  const [cues, setCues] = useState<ProSubtitleCue[]>(() =>
    parseToProCues(buildSampleArabicSubtitleSrt(), 'srt').cues
  );
  const [rawPasteText, setRawPasteText] = useState<string>(() => buildSampleArabicSubtitleSrt());
  const [sourceFormat, setSourceFormat] = useState<'auto' | SubtitleFormat>('auto');
  const [detectedEncoding, setDetectedEncoding] = useState<string>('UTF-8');
  const [projectTitle, setProjectTitle] = useState<string>('subtitles-studio');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  // Media Player + Waveform + Live Canvas Burn-in Preview State
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [isVideoMedia, setIsVideoMedia] = useState<boolean>(false);
  const [pcm16k, setPcm16k] = useState<Float32Array | null>(null);
  const [mediaDurationSec, setMediaDurationSec] = useState<number>(0);
  const [waveformPeaks, setWaveformPeaks] = useState<number[]>([]);
  const [decodingMedia, setDecodingMedia] = useState<boolean>(false);
  const [playheadMs, setPlayheadMs] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [burnInStyle, setBurnInStyle] = useState<BurnInStyleConfig>(BURN_IN_STYLE_PRESETS['tiktok-pop']);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Whisper Auto-Captions & Cache State
  const [whisperModel, setWhisperModel] = useState<WhisperModelId>('whisper-base');
  const [whisperLang, setWhisperLang] = useState<WhisperLanguageCode>('auto');
  const [cachedModelsMap, setCachedModelsMap] = useState<Record<WhisperModelId, boolean>>({
    'whisper-tiny': false,
    'whisper-base': false,
    'whisper-small': false,
  });
  const [consentOpen, setConsentOpen] = useState<boolean>(false);
  const [whisperRunning, setWhisperRunning] = useState<boolean>(false);
  const [whisperStageText, setWhisperStageText] = useState<string>('');
  const [whisperPercent, setWhisperPercent] = useState<number>(0);
  const [whisperBackendUsed, setWhisperBackendUsed] = useState<'webgpu' | 'wasm' | null>(null);
  const [missingModelFiles, setMissingModelFiles] = useState<string[] | null>(null);

  const whisperWorkerRef = useRef<Worker | null>(null);
  const whisperReqIdRef = useRef<number>(0);

  // Sync, Drift & Cleanup Tool States
  const [shiftSecondsInput, setShiftSecondsInput] = useState<string>('0');
  const [driftAnchor1Old, setDriftAnchor1Old] = useState<string>('00:00:05.000');
  const [driftAnchor1New, setDriftAnchor1New] = useState<string>('00:00:05.000');
  const [driftAnchor2Old, setDriftAnchor2Old] = useState<string>('00:01:00.000');
  const [driftAnchor2New, setDriftAnchor2New] = useState<string>('00:01:00.500');
  const [maxCharsPerLine, setMaxCharsPerLine] = useState<number>(42);
  const [maxCueDurationSec, setMaxCueDurationSec] = useState<number>(6);
  const [findQuery, setFindQuery] = useState<string>('');
  const [replaceQuery, setReplaceQuery] = useState<string>('');
  const [findMatchCase, setFindMatchCase] = useState<boolean>(false);
  const [findRegex, setFindRegex] = useState<boolean>(false);
  const [stripTashkeel, setStripTashkeel] = useState<boolean>(true);
  const [stripTatweel, setStripTatweel] = useState<boolean>(true);
  const [normalizePunct, setNormalizePunct] = useState<boolean>(true);

  // Export Options
  const [exportFormat, setExportFormat] = useState<ProSubtitleExportFormat>('srt');
  const [stripTagsOnExport, setStripTagsOnExport] = useState<boolean>(false);
  const [wrapRtlUnicode, setWrapRtlUnicode] = useState<boolean>(true);
  const [includeUtf8Bom, setIncludeUtf8Bom] = useState<boolean>(true);
  const [secondaryTextPaste, setSecondaryTextPaste] = useState<string>('');

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(null), 2600);
  }, []);

  // Inspect Cache API on mount so cached model badge renders accurately
  const refreshCachedModelsStatus = useCallback(async () => {
    if (typeof caches === 'undefined') return;
    try {
      const cache = await caches.open(WHISPER_CACHE_NAME);
      const next: Record<WhisperModelId, boolean> = {
        'whisper-tiny': false,
        'whisper-base': false,
        'whisper-small': false,
      };
      const modelIds: WhisperModelId[] = ['whisper-tiny', 'whisper-base', 'whisper-small'];
      for (const mId of modelIds) {
        const spec = WHISPER_MODEL_SPECS[mId];
        let allHit = true;
        for (const rel of WHISPER_REQUIRED_REL_FILES) {
          const hit = await cache.match(`${spec.baseUrl}${rel}`);
          if (!hit || !hit.ok) {
            allHit = false;
            break;
          }
        }
        next[mId] = allHit;
      }
      setCachedModelsMap(next);
    } catch {
      // Cache API inspection skipped
    }
  }, []);

  useEffect(() => {
    void refreshCachedModelsStatus();
  }, [refreshCachedModelsStatus]);

  // Revoke object URL and terminate worker cleanly on unmount
  useEffect(() => {
    return () => {
      if (mediaUrl) {
        URL.revokeObjectURL(mediaUrl);
      }
      if (whisperWorkerRef.current) {
        whisperWorkerRef.current.postMessage({ type: 'dispose' } satisfies WhisperWorkerRequest);
        whisperWorkerRef.current.terminate();
        whisperWorkerRef.current = null;
      }
    };
  }, [mediaUrl]);

  // Diagnostics for every cue (CPS + overlaps)
  const diagnosticsBundle = useMemo(() => analyzeCuesDiagnostics(cues), [cues]);
  const diagnosticsById = useMemo(() => {
    const map = new Map<string, (typeof diagnosticsBundle.items)[number]>();
    for (const d of diagnosticsBundle.items) map.set(d.id, d);
    return map;
  }, [diagnosticsBundle]);

  const warningCount = diagnosticsBundle.overlapCount + diagnosticsBundle.highCpsCount;

  // Active cue matching playheadMs
  const activeCue = useMemo(
    () => cues.find((c) => playheadMs >= c.startMs && playheadMs <= c.endMs) ?? null,
    [cues, playheadMs]
  );

  // Redraw Canvas caption burn-in preview whenever playhead, cues, or style changes
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderCaptionPreviewOnCanvas(ctx, canvas.width, canvas.height, activeCue, playheadMs, burnInStyle);
  }, [activeCue, playheadMs, burnInStyle]);

  // Prepared cues (optionally stripped tags) for export
  const exportReadyCues = useMemo(() => {
    if (!stripTagsOnExport) return cues;
    return cues.map((c) => ({
      ...c,
      text: c.text.replace(/<[^>]+>/g, '').replace(/\{\\[^}]+\}/g, '').trim(),
      secondaryText: c.secondaryText
        ? c.secondaryText.replace(/<[^>]+>/g, '').replace(/\{\\[^}]+\}/g, '').trim()
        : undefined,
    }));
  }, [cues, stripTagsOnExport]);

  const exportedPreview = useMemo(
    () =>
      exportProSubtitles(exportReadyCues, exportFormat, {
        includeBom: includeUtf8Bom,
        wrapRtlEmbedding: wrapRtlUnicode,
        title: projectTitle,
      }),
    [exportReadyCues, exportFormat, includeUtf8Bom, wrapRtlUnicode, projectTitle]
  );

  // Upload Subtitle Handler
  const handleSubtitleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const parsed = parseToProCues(buf, sourceFormat);
      if (parsed.cues.length === 0) {
        setErrorMsg(isRtl ? 'لم يتم العثور على أسطر ترجمة صالحة في الملف.' : 'No valid subtitle cues found in file.');
        return;
      }
      setCues(parsed.cues);
      setDetectedEncoding(parsed.sourceDecoding?.encodingLabel ?? 'UTF-8');
      const stem = file.name.replace(/\.[^.]+$/, '');
      if (stem) setProjectTitle(stem);
      const preview = exportProSubtitles(parsed.cues, 'srt', { includeBom: false });
      setRawPasteText(preview.text);
      setActiveTab('timeline');
      showToast(
        isRtl
          ? `تم استيراد ${parsed.cues.length} سطرًا (${parsed.sourceDecoding?.encodingLabel ?? parsed.detectedFormat}).`
          : `Loaded ${parsed.cues.length} cues (${parsed.sourceDecoding?.encodingLabel ?? parsed.detectedFormat}).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse subtitle file.');
    }
  };

  // Upload Media (Audio / Video) Handler
  const handleMediaUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setDecodingMedia(true);
    try {
      if (mediaUrl) URL.revokeObjectURL(mediaUrl);
      const nextUrl = URL.createObjectURL(file);
      const isVid =
        file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v|ogv)$/i.test(file.name);
      setMediaFile(file);
      setMediaUrl(nextUrl);
      setIsVideoMedia(isVid);
      setPlayheadMs(0);
      setIsPlaying(false);
      const stem = file.name.replace(/\.[^.]+$/, '');
      if (stem) setProjectTitle(stem);

      const decoded = await decodeMediaFileTo16kPcm(file);
      setPcm16k(decoded.pcm16k);
      setMediaDurationSec(decoded.durationSec);
      setWaveformPeaks(decoded.waveformPeaks);
      if (decoded.durationSec > 10) {
        setDriftAnchor2Old(formatTimeSrt(Math.round(decoded.durationSec * 850)).replace(',', '.'));
        setDriftAnchor2New(formatTimeSrt(Math.round(decoded.durationSec * 850)).replace(',', '.'));
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isRtl
            ? 'تعذر فك ترميز مسار الصوت من هذا الملف.'
            : 'Failed to decode audio stream from media file.'
      );
    } finally {
      setDecodingMedia(false);
    }
  };

  const clearMedia = () => {
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    setMediaFile(null);
    setMediaUrl(null);
    setPcm16k(null);
    setWaveformPeaks([]);
    setMediaDurationSec(0);
    setPlayheadMs(0);
    setIsPlaying(false);
  };

  // Playback Controls synced across audio/video & waveform
  const seekMediaToMs = (ms: number) => {
    const sec = Math.max(0, ms / 1000);
    setPlayheadMs(ms);
    const el = isVideoMedia ? videoRef.current : audioRef.current;
    if (el) {
      el.currentTime = sec;
    }
  };

  const togglePlayPause = () => {
    const el = isVideoMedia ? videoRef.current : audioRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  // Ensure persistent Whisper Web Worker
  const getOrCreateWhisperWorker = (): Worker => {
    if (!whisperWorkerRef.current) {
      whisperWorkerRef.current = new Worker(
        new URL('../../workers/whisperCaptionWorker.ts', import.meta.url),
        { type: 'module' }
      );
    }
    return whisperWorkerRef.current;
  };

  const startWhisperWorkerJob = () => {
    if (!pcm16k) return;
    setConsentOpen(false);
    setMissingModelFiles(null);
    setErrorMsg(null);
    setWhisperRunning(true);
    setWhisperPercent(2);
    setWhisperStageText(t.whisperLoadingModel);

    const worker = getOrCreateWhisperWorker();
    const requestId = ++whisperReqIdRef.current;

    worker.onmessage = (ev: MessageEvent<WhisperWorkerResponse>) => {
      const msg = ev.data;
      if (msg.type === 'cache-cleared') {
        void refreshCachedModelsStatus();
        showToast(isRtl ? 'تم مسح النماذج المخزنة بنجاح.' : 'Cached Whisper models cleared.');
        return;
      }
      if ('requestId' in msg && msg.requestId !== requestId) return;

      if (msg.type === 'progress') {
        setWhisperPercent(msg.percent);
        if (msg.backend) setWhisperBackendUsed(msg.backend);
        if (msg.stage === 'checking-cache' || msg.stage === 'downloading-model') {
          setWhisperStageText(t.whisperLoadingModel);
        } else if (msg.stage === 'initializing') {
          setWhisperStageText(t.whisperPreparingAudio);
        } else {
          setWhisperStageText(
            msg.totalChunks && msg.totalChunks > 1
              ? `${t.whisperTranscribing} (${(msg.chunkIndex ?? 0) + 1}/${msg.totalChunks})`
              : t.whisperTranscribing
          );
        }
      } else if (msg.type === 'missing-model') {
        setWhisperRunning(false);
        setMissingModelFiles(msg.missingFiles);
      } else if (msg.type === 'result') {
        setWhisperRunning(false);
        setWhisperPercent(100);
        setWhisperBackendUsed(msg.backend);
        setCues(msg.cues);
        setDetectedEncoding('UTF-8 (Whisper ASR)');
        setRawPasteText(exportProSubtitles(msg.cues, 'srt', { includeBom: false }).text);
        setActiveTab('timeline');
        void refreshCachedModelsStatus();
        showToast(`${t.whisperDone} (${msg.backend.toUpperCase()} · ${(msg.elapsedMs / 1000).toFixed(1)}s)`);
      } else if (msg.type === 'cancelled') {
        setWhisperRunning(false);
        setWhisperStageText('');
        setWhisperPercent(0);
      } else if (msg.type === 'error') {
        setWhisperRunning(false);
        setErrorMsg(msg.message);
      }
    };

    const bufferCopy = pcm16k.slice().buffer;
    const req: WhisperWorkerRequest = {
      type: 'transcribe',
      requestId,
      modelId: whisperModel,
      language: whisperLang,
      preferWebGpu: true,
      maxCharsPerLine,
      maxCueDurationMs: Math.max(1500, Math.round(maxCueDurationSec * 1000)),
      audioPcmBuffer: bufferCopy,
      sampleRate: 16000,
    };
    worker.postMessage(req, [bufferCopy]);
  };

  const handleRequestWhisperStart = async () => {
    if (!pcm16k) {
      setErrorMsg(t.waveformEmptyHint);
      return;
    }
    setErrorMsg(null);
    setMissingModelFiles(null);
    if (cachedModelsMap[whisperModel]) {
      startWhisperWorkerJob();
    } else {
      setConsentOpen(true);
    }
  };

  const handleCancelWhisper = () => {
    if (whisperWorkerRef.current) {
      whisperWorkerRef.current.postMessage({
        type: 'cancel',
        requestId: whisperReqIdRef.current,
      } satisfies WhisperWorkerRequest);
    }
  };

  const handleClearWhisperCache = async () => {
    if (whisperWorkerRef.current) {
      whisperWorkerRef.current.postMessage({ type: 'clear-cache' } satisfies WhisperWorkerRequest);
    } else if (typeof caches !== 'undefined') {
      await caches.delete(WHISPER_CACHE_NAME);
      await refreshCachedModelsStatus();
      showToast(isRtl ? 'تم مسح النماذج المخزنة.' : 'Cached Whisper models cleared.');
    }
  };

  // Parse pasted text
  const handleParseRawText = () => {
    if (!rawPasteText.trim()) return;
    setErrorMsg(null);
    const parsed = parseToProCues(rawPasteText, sourceFormat);
    if (parsed.cues.length === 0) {
      setErrorMsg(isRtl ? 'تعذر استخراج سطور صالحة من النص.' : 'No cues could be parsed from input text.');
      return;
    }
    setCues(parsed.cues);
    setDetectedEncoding(parsed.sourceDecoding?.encodingLabel ?? parsed.detectedFormat.toUpperCase());
    setActiveTab('timeline');
    showToast(`${parsed.cues.length} ${t.cuesCountLabel}`);
  };

  // Sync & Timeline Actions
  const handleShiftCues = (deltaSecOverride?: number) => {
    const sec = deltaSecOverride ?? (Number(shiftSecondsInput) || 0);
    const deltaMs = Math.round(sec * 1000);
    if (deltaMs === 0) return;
    if (deltaSecOverride !== undefined) {
      const nextSum = Math.round(((Number(shiftSecondsInput) || 0) + deltaSecOverride) * 100) / 100;
      setShiftSecondsInput(String(nextSum));
    }
    setCues((prev) =>
      reindexCues(
        prev.map((c) => {
          const nextStart = Math.max(0, c.startMs + deltaMs);
          const nextEnd = Math.max(nextStart + 250, c.endMs + deltaMs);
          return {
            ...c,
            startMs: nextStart,
            endMs: nextEnd,
            words: c.words?.map((w) => ({
              ...w,
              startMs: Math.max(0, w.startMs + deltaMs),
              endMs: Math.max(Math.max(0, w.startMs + deltaMs) + 40, w.endMs + deltaMs),
            })),
          };
        })
      )
    );
  };

  const handleApplyDriftCorrection = () => {
    const a1o = parseFlexibleTimeInputToMs(driftAnchor1Old);
    const a1n = parseFlexibleTimeInputToMs(driftAnchor1New);
    const a2o = parseFlexibleTimeInputToMs(driftAnchor2Old);
    const a2n = parseFlexibleTimeInputToMs(driftAnchor2New);
    if (Math.abs(a2o - a1o) < 500) {
      setErrorMsg(
        isRtl
          ? 'يجب أن يختلف توقيت المرساة الثانية عن الأولى بنصف ثانية على الأقل.'
          : 'Anchor 2 timestamp must differ from Anchor 1 by at least 0.5s.'
      );
      return;
    }
    setErrorMsg(null);
    setCues((prev) =>
      applyTwoAnchorDriftCorrection(
        prev,
        { oldMs: a1o, newMs: a1n },
        { oldMs: a2o, newMs: a2n }
      )
    );
    showToast(t.applyDriftBtn);
  };

  const handleFindReplace = () => {
    if (!findQuery) return;
    const { cues: updated, matchCount } = findAndReplaceInCues(cues, findQuery, replaceQuery, {
      matchCase: findMatchCase,
      useRegex: findRegex,
    });
    setCues(updated);
    showToast(
      isRtl ? `تم استبدال ${matchCount} موضع.` : `Replaced ${matchCount} match(es).`
    );
  };

  const handleMergeSecondaryTrack = (fileBytesOrText?: Uint8Array | string) => {
    const src = fileBytesOrText ?? secondaryTextPaste;
    if (!src || (typeof src === 'string' && !src.trim())) return;
    const parsed = parseToProCues(src, 'auto');
    if (parsed.cues.length === 0) {
      setErrorMsg(isRtl ? 'ملف الترجمة الثانية لا يحتوي سطورًا صالحة.' : 'Secondary subtitle file contains no valid cues.');
      return;
    }
    setCues((prev) => mergeBilingualCues(prev, parsed.cues));
    setActiveTab('timeline');
    showToast(
      isRtl
        ? `تم دمج ${parsed.cues.length} سطرًا ثانويًا.`
        : `Merged ${parsed.cues.length} secondary cues.`
    );
  };

  const handleSecondaryFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const buf = new Uint8Array(await file.arrayBuffer());
    handleMergeSecondaryTrack(buf);
  };

  const handleAddEmptyCue = () => {
    const lastEnd = cues.length > 0 ? cues[cues.length - 1].endMs : 0;
    const nextStart = lastEnd + 200;
    const nextEnd = nextStart + 2500;
    setCues((prev) =>
      reindexCues([
        ...prev,
        {
          id: `cue-new-${Date.now()}`,
          index: prev.length + 1,
          startMs: nextStart,
          endMs: nextEnd,
          text: isRtl ? 'سطر ترجمة جديد' : 'New subtitle cue',
          isRtl,
        },
      ])
    );
  };

  const handleDownloadZip = async () => {
    try {
      const blob = await exportSubtitlesBundleZip(exportReadyCues, {
        includeBom: includeUtf8Bom,
        wrapRtlEmbedding: wrapRtlUnicode,
        title: projectTitle,
      });
      downloadBlob(blob, `${projectTitle || 'subtitles'}-all-formats.zip`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ZIP export failed.');
    }
  };

  const playheadFraction =
    mediaDurationSec > 0 ? Math.min(1, Math.max(0, playheadMs / (mediaDurationSec * 1000))) : 0;

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-5">
      {/* Top Studio Header & Upload Actions */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
              {t.studioTitle}
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">{t.studioSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1">
              {t.detectedEncodingLabel}: <strong className="text-[var(--text-primary)]">{detectedEncoding}</strong>
            </span>
            <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1">
              {t.cuesCountLabel}: <strong className="font-mono tabular-nums text-[var(--text-primary)]">{cues.length}</strong>
            </span>
            <span
              className={`rounded-lg border px-2.5 py-1 ${
                warningCount > 0
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
              }`}
            >
              {t.warningsCountLabel}: <strong className="font-mono tabular-nums">{warningCount}</strong>
            </span>
          </div>
        </div>

        {/* Upload / Quick Actions */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]">
            <Upload className="h-4 w-4 text-[var(--accent-text)]" />
            <span>{t.uploadSubtitleBtn}</span>
            <input
              type="file"
              accept=".srt,.vtt,.ass,.ssa,.lrc,.txt,.json"
              className="hidden"
              onChange={(e) => void handleSubtitleFileUpload(e)}
            />
          </label>

          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl bg-[var(--btn-primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90">
            <Film className="h-4 w-4" />
            <span>{mediaFile ? `${mediaFile.name} (${formatBytes(mediaFile.size)})` : t.uploadMediaBtn}</span>
            <input
              type="file"
              accept="video/*,audio/*,.mp4,.webm,.mp3,.wav,.ogg,.m4a"
              className="hidden"
              onChange={(e) => void handleMediaUpload(e)}
            />
          </label>

          {mediaFile && (
            <button
              type="button"
              onClick={clearMedia}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-secondary)] hover:border-rose-500/40"
            >
              <X className="h-3.5 w-3.5" />
              <span>{t.clearMediaBtn}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const sample = buildSampleArabicSubtitleSrt();
              setRawPasteText(sample);
              setCues(parseToProCues(sample, 'srt').cues);
              setDetectedEncoding('UTF-8');
              setActiveTab('timeline');
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs text-[var(--text-secondary)] hover:border-[var(--btn-primary)]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{t.loadArabicSampleBtn}</span>
          </button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {(errorMsg || statusToast) && (
        <div className="space-y-2">
          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-700 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {statusToast && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{statusToast}</span>
            </div>
          )}
        </div>
      )}

      {/* Video / Audio Player + Interactive Waveform + Live Canvas Caption Preview */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Film className="h-4 w-4 text-[var(--accent-text)]" />
            <span>{t.waveformTitle}</span>
          </div>

          {mediaUrl && (
            <div className="flex items-center gap-2.5">
              <span dir="ltr" className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                {formatTimeSrt(playheadMs).replace(',', '.')} / {formatTimeSrt(Math.round(mediaDurationSec * 1000)).replace(',', '.')}
              </span>
              <button
                type="button"
                onClick={togglePlayPause}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--btn-primary)] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{t.playPauseBtn}</span>
              </button>
            </div>
          )}
        </div>

        {decodingMedia && (
          <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 text-sm text-[var(--text-secondary)]">
            <RefreshCw className="h-4 w-4 animate-spin text-[var(--accent-text)]" />
            <span>{t.whisperPreparingAudio}</span>
          </div>
        )}

        {!mediaUrl && !decodingMedia && (
          <p className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 text-center text-xs text-[var(--text-secondary)]">
            {t.waveformEmptyHint}
          </p>
        )}

        {mediaUrl && !decodingMedia && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Video + Canvas Overlay OR Audio Bar */}
            <div className="lg:col-span-7 space-y-3">
              {isVideoMedia ? (
                <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-black">
                  <video
                    ref={videoRef}
                    src={mediaUrl}
                    controls
                    onTimeUpdate={(e) => setPlayheadMs(Math.round(e.currentTarget.currentTime * 1000))}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    className="h-full w-full object-contain"
                  />
                  <canvas
                    ref={previewCanvasRef}
                    width={640}
                    height={360}
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <audio
                    ref={audioRef}
                    src={mediaUrl}
                    controls
                    onTimeUpdate={(e) => setPlayheadMs(Math.round(e.currentTarget.currentTime * 1000))}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    className="w-full"
                  />
                  <div className="relative aspect-[16/5] w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-slate-950">
                    <canvas
                      ref={previewCanvasRef}
                      width={640}
                      height={200}
                      className="h-full w-full"
                    />
                  </div>
                </div>
              )}

              {/* Interactive Click-to-Seek Waveform */}
              {waveformPeaks.length > 0 && (
                <div
                  dir="ltr"
                  role="slider"
                  aria-label="Waveform Scrubber"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(mediaDurationSec * 1000)}
                  aria-valuenow={playheadMs}
                  tabIndex={0}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                    seekMediaToMs(Math.round(ratio * mediaDurationSec * 1000));
                  }}
                  className="relative flex h-16 cursor-pointer items-center gap-[2px] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-2"
                >
                  {waveformPeaks.map((peak, i) => {
                    const barRatio = i / waveformPeaks.length;
                    const isPassed = barRatio <= playheadFraction;
                    return (
                      <div
                        key={i}
                        style={{ height: `${Math.round(peak * 100)}%` }}
                        className={`flex-1 rounded-full transition-colors ${
                          isPassed ? 'bg-[var(--btn-primary)]' : 'bg-[var(--text-secondary)]/30'
                        }`}
                      />
                    );
                  })}
                  <div
                    style={{ left: `${playheadFraction * 100}%` }}
                    className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-rose-500"
                  />
                </div>
              )}
            </div>

            {/* Live Canvas Caption Burn-In Style Customizer */}
            <div className="lg:col-span-5 space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
              <div className="text-xs font-semibold text-[var(--text-primary)]">{t.burnInPreviewLabel}</div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['tiktok-pop', t.burnInPresetTikTok],
                    ['reels-clean', t.burnInPresetReels],
                    ['classic-cinema', t.burnInPresetCinema],
                    ['arabic-broadcast', t.burnInPresetArabic],
                  ] as ReadonlyArray<[BurnInStylePresetId, string]>
                ).map(([presetId, label]) => (
                  <button
                    key={presetId}
                    type="button"
                    onClick={() => setBurnInStyle(BURN_IN_STYLE_PRESETS[presetId])}
                    className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-start text-xs font-medium transition ${
                      burnInStyle.presetId === presetId
                        ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)]/10 text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">{t.burnInPositionLabel}</label>
                  <select
                    value={burnInStyle.position}
                    onChange={(e) =>
                      setBurnInStyle((s) => ({ ...s, position: e.target.value as BurnInStyleConfig['position'] }))
                    }
                    className="min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
                  >
                    <option value="bottom">{t.burnInPosBottom}</option>
                    <option value="center">{t.burnInPosCenter}</option>
                    <option value="top">{t.burnInPosTop}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                    {t.burnInFontSizeLabel}: <span className="font-mono">{burnInStyle.fontSizePx}px</span>
                  </label>
                  <input
                    type="range"
                    min={18}
                    max={48}
                    value={burnInStyle.fontSizePx}
                    onChange={(e) =>
                      setBurnInStyle((s) => ({ ...s, fontSizePx: Number(e.target.value) || 28 }))
                    }
                    className="mt-2 w-full accent-[var(--btn-primary)]"
                  />
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {t.burnInDisabledMsg}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {(
          [
            ['auto-captions', t.tabAutoCaptions, Mic],
            ['timeline', t.tabTimelineEditor, Clock],
            ['bilingual', t.tabBilingualMerge, Languages],
            ['export', t.tabExportFormats, FileArchive],
          ] as const
        ).map(([tabKey, label, IconComp]) => (
          <button
            key={tabKey}
            type="button"
            onClick={() => setActiveTab(tabKey)}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
              activeTab === tabKey
                ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)] text-white shadow-sm'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--btn-primary)]/60'
            }`}
          >
            <IconComp className="h-4 w-4 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: WHISPER ON-DEVICE AUTO-CAPTIONS */}
      {activeTab === 'auto-captions' && (
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">{t.whisperSectionTitle}</h3>
            <div className="flex items-center gap-2">
              {cachedModelsMap[whisperModel] && (
                <span className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  {t.whisperCachedBadge}
                </span>
              )}
              <button
                type="button"
                onClick={() => void handleClearWhisperCache()}
                className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1 text-xs text-[var(--text-secondary)] hover:border-rose-500/40"
              >
                {t.whisperClearCacheBtn}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                {t.whisperModelLabel}
              </label>
              <select
                value={whisperModel}
                onChange={(e) => setWhisperModel(e.target.value as WhisperModelId)}
                disabled={whisperRunning}
                className="min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-sm text-[var(--text-primary)]"
              >
                <option value="whisper-tiny">
                  {t.whisperModelTiny} {cachedModelsMap['whisper-tiny'] ? '✓' : ''}
                </option>
                <option value="whisper-base">
                  {t.whisperModelBase} {cachedModelsMap['whisper-base'] ? '✓' : ''}
                </option>
                <option value="whisper-small">
                  {t.whisperModelSmall} {cachedModelsMap['whisper-small'] ? '✓' : ''}
                </option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                {t.whisperLanguageLabel}
              </label>
              <select
                value={whisperLang}
                onChange={(e) => setWhisperLang(e.target.value as WhisperLanguageCode)}
                disabled={whisperRunning}
                className="min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-sm text-[var(--text-primary)]"
              >
                {WHISPER_LANGUAGES.map((code) => (
                  <option key={code} value={code}>
                    {getLanguageOptionLabel(code, isRtl)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
            {t.whisperAccuracyDisclaimer}
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!pcm16k || whisperRunning}
              onClick={() => void handleRequestWhisperStart()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--btn-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {whisperRunning ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
              <span>{t.whisperStartBtn}</span>
            </button>

            {whisperRunning && (
              <button
                type="button"
                onClick={handleCancelWhisper}
                className="min-h-[44px] rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-sm font-medium text-rose-700 dark:text-rose-300"
              >
                {t.whisperCancelBtn}
              </button>
            )}

            <span className="text-xs text-[var(--text-secondary)]">
              {whisperBackendUsed ? whisperBackendUsed.toUpperCase() : t.whisperBackendAuto}
            </span>
          </div>

          {whisperRunning && (
            <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
              <div className="flex items-center justify-between text-xs text-[var(--text-primary)]">
                <span>{whisperStageText}</span>
                <span dir="ltr" className="font-mono tabular-nums">{whisperPercent}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                <div
                  style={{ width: `${whisperPercent}%` }}
                  className="h-full bg-[var(--btn-primary)] transition-all"
                />
              </div>
            </div>
          )}

          {missingModelFiles && (
            <div className="space-y-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-800 dark:text-rose-200">
              <div className="font-semibold">{t.missingModelTitle}</div>
              <p>{t.missingModelDesc}</p>
              <div className="text-[11px] font-medium">
                {t.missingModelFolderLabel}:{' '}
                <code dir="ltr" className="font-mono">
                  {WHISPER_MODEL_SPECS[whisperModel].baseUrl}
                </code>
              </div>
              <ul dir="ltr" className="list-disc space-y-1 pl-5 font-mono text-[11px]">
                {missingModelFiles.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: TIMELINE EDITOR & PRO SYNC UTILITIES */}
      {activeTab === 'timeline' && (
        <div className="space-y-5">
          {/* Quick Paste Source Loader */}
          <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  {isRtl ? 'صيغة المصدر عند اللصق' : 'Input Format'}
                </label>
                <select
                  value={sourceFormat}
                  onChange={(e) => setSourceFormat(e.target.value as 'auto' | SubtitleFormat)}
                  className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs text-[var(--text-primary)]"
                >
                  <option value="auto">{isRtl ? 'كشف تلقائي (Auto)' : 'Auto-detect'}</option>
                  <option value="srt">SRT</option>
                  <option value="vtt">WebVTT</option>
                  <option value="ass">ASS / SSA</option>
                  <option value="lrc">LRC</option>
                  <option value="txt">Plain Text</option>
                </select>
              </div>
              <div className="sm:col-span-3 flex items-end justify-end gap-2">
                <button
                  type="button"
                  onClick={handleParseRawText}
                  className="min-h-[40px] rounded-xl bg-[var(--btn-primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                >
                  {t.parseTextBtn}
                </button>
              </div>
            </div>
            <textarea
              dir="auto"
              rows={3}
              value={rawPasteText}
              onChange={(e) => setRawPasteText(e.target.value)}
              placeholder={t.pasteSubtitlePlaceholder}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
            />
          </div>

          {/* Pro Sync, Two-Anchor Drift, Overlap, Auto-Wrap, Find/Replace & Arabic Normalization */}
          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:grid-cols-2">
            {/* Left column: Time-Shift & Two-Anchor Drift */}
            <div className="space-y-4">
              <div className="text-sm font-semibold text-[var(--text-primary)]">{t.toolsSyncTitle}</div>

              <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  {t.shiftSecondsLabel}
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    dir="ltr"
                    type="number"
                    step="0.25"
                    value={shiftSecondsInput}
                    onChange={(e) => setShiftSecondsInput(e.target.value)}
                    className="min-h-[38px] w-24 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 font-mono text-xs text-[var(--text-primary)]"
                  />
                  {[-2, -0.5, 0.5, 2].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() => handleShiftCues(delta)}
                      dir="ltr"
                      className="min-h-[38px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 font-mono text-xs text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                    >
                      {delta > 0 ? `+${delta}s` : `${delta}s`}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => handleShiftCues()}
                    className="min-h-[38px] rounded-lg bg-[var(--btn-primary)] px-3 text-xs font-semibold text-white"
                  >
                    {t.applyShiftBtn}
                  </button>
                </div>
              </div>

              {/* Two-anchor drift fix */}
              <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
                <div className="text-xs font-semibold text-[var(--text-primary)]">{t.driftTitle}</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">{t.driftAnchor1Old}</label>
                    <input
                      dir="ltr"
                      type="text"
                      value={driftAnchor1Old}
                      onChange={(e) => setDriftAnchor1Old(e.target.value)}
                      className="min-h-[34px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 font-mono text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">{t.driftAnchor1New}</label>
                    <input
                      dir="ltr"
                      type="text"
                      value={driftAnchor1New}
                      onChange={(e) => setDriftAnchor1New(e.target.value)}
                      className="min-h-[34px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 font-mono text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">{t.driftAnchor2Old}</label>
                    <input
                      dir="ltr"
                      type="text"
                      value={driftAnchor2Old}
                      onChange={(e) => setDriftAnchor2Old(e.target.value)}
                      className="min-h-[34px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 font-mono text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">{t.driftAnchor2New}</label>
                    <input
                      dir="ltr"
                      type="text"
                      value={driftAnchor2New}
                      onChange={(e) => setDriftAnchor2New(e.target.value)}
                      className="min-h-[34px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 font-mono text-xs text-[var(--text-primary)]"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleApplyDriftCorrection}
                  className="min-h-[36px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                >
                  {t.applyDriftBtn}
                </button>
              </div>
            </div>

            {/* Right column: Auto-Wrap, Overlap Fix, Find/Replace, Arabic Normalization */}
            <div className="space-y-4">
              {/* Auto-wrap + Fix overlaps */}
              <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
                <div className="flex flex-wrap items-end gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">{t.maxCharsLabel}</label>
                    <input
                      dir="ltr"
                      type="number"
                      min={18}
                      max={80}
                      value={maxCharsPerLine}
                      onChange={(e) => setMaxCharsPerLine(Number(e.target.value) || 42)}
                      className="min-h-[36px] w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 font-mono text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">{t.maxDurSecLabel}</label>
                    <input
                      dir="ltr"
                      type="number"
                      min={2}
                      max={15}
                      value={maxCueDurationSec}
                      onChange={(e) => setMaxCueDurationSec(Number(e.target.value) || 6)}
                      className="min-h-[36px] w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 font-mono text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setCues((prev) =>
                        autoWrapAndSplitCues(prev, maxCharsPerLine, maxCueDurationSec * 1000)
                      )
                    }
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                  >
                    <Layers className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>{t.autoWrapBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCues((prev) => fixCuesOverlapsAndGaps(prev, 60, 450))}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                  >
                    <Wand2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>{t.fixOverlapsBtn}</span>
                  </button>
                </div>
              </div>

              {/* Find & Replace */}
              <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    dir="auto"
                    type="text"
                    value={findQuery}
                    onChange={(e) => setFindQuery(e.target.value)}
                    placeholder={t.findLabel}
                    className="min-h-[36px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
                  />
                  <input
                    dir="auto"
                    type="text"
                    value={replaceQuery}
                    onChange={(e) => setReplaceQuery(e.target.value)}
                    placeholder={t.replaceLabel}
                    className="min-h-[36px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-4 text-xs text-[var(--text-secondary)]">
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={findMatchCase}
                        onChange={(e) => setFindMatchCase(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[var(--btn-primary)]"
                      />
                      <span>{t.matchCaseLabel}</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={findRegex}
                        onChange={(e) => setFindRegex(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[var(--btn-primary)]"
                      />
                      <span>{t.regexModeLabel}</span>
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={handleFindReplace}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                  >
                    <Search className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>{t.findReplaceBtn}</span>
                  </button>
                </div>
              </div>

              {/* Arabic Normalization */}
              <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
                <div className="text-xs font-semibold text-[var(--text-primary)]">{t.arabicToolsTitle}</div>
                <div className="flex flex-wrap gap-3 text-xs text-[var(--text-secondary)]">
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={stripTashkeel}
                      onChange={(e) => setStripTashkeel(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[var(--btn-primary)]"
                    />
                    <span>{t.stripTashkeelLabel}</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={stripTatweel}
                      onChange={(e) => setStripTatweel(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[var(--btn-primary)]"
                    />
                    <span>{t.stripTatweelLabel}</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={normalizePunct}
                      onChange={(e) => setNormalizePunct(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[var(--btn-primary)]"
                    />
                    <span>{t.normalizePunctLabel}</span>
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setCues((prev) =>
                      normalizeArabicCuesText(prev, {
                        stripDiacritics: stripTashkeel,
                        stripTatweel,
                        normalizePunctuation: normalizePunct,
                      })
                    )
                  }
                  className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                >
                  {t.applyArabicNormBtn}
                </button>
              </div>
            </div>
          </div>

          {/* Inline Editable Cue Timeline Table */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Captions className="h-4 w-4 text-[var(--accent-text)]" />
                <span>{t.tabTimelineEditor}</span>
              </div>
              <button
                type="button"
                onClick={handleAddEmptyCue}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
              >
                <Plus className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>{t.addCueBtn}</span>
              </button>
            </div>

            <div className="max-h-[480px] overflow-auto">
              <table className="w-full text-start text-xs">
                <thead className="sticky top-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]">
                  <tr>
                    <th className="w-10 px-3 py-2.5 text-start">{t.colIndex}</th>
                    <th className="w-32 px-2 py-2.5 text-start">{t.colStart}</th>
                    <th className="w-32 px-2 py-2.5 text-start">{t.colEnd}</th>
                    <th className="w-24 px-2 py-2.5 text-start">{t.colCps}</th>
                    <th className="px-3 py-2.5 text-start">{t.colText}</th>
                    <th className="w-32 px-3 py-2.5 text-start">{t.colActions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {cues.map((cue, rowIdx) => {
                    const diag = diagnosticsById.get(cue.id);
                    const isActive = activeCue?.id === cue.id;
                    return (
                      <tr
                        key={cue.id}
                        className={
                          isActive
                            ? 'bg-[var(--btn-primary)]/10'
                            : 'hover:bg-[var(--bg-page)]/60'
                        }
                      >
                        <td className="px-3 py-2.5 align-top font-mono tabular-nums text-[var(--text-secondary)]">
                          <button
                            type="button"
                            onClick={() => seekMediaToMs(cue.startMs)}
                            title={t.seekCueBtn}
                            className="hover:text-[var(--accent-text)] hover:underline"
                          >
                            {cue.index}
                          </button>
                        </td>

                        <td className="px-2 py-2 align-top">
                          <input
                            dir="ltr"
                            type="text"
                            defaultValue={formatTimeSrt(cue.startMs)}
                            key={`st-${cue.id}-${cue.startMs}`}
                            onBlur={(e) => {
                              const parsedMs = parseFlexibleTimeInputToMs(e.target.value);
                              setCues((prev) =>
                                reindexCues(
                                  prev.map((item) =>
                                    item.id === cue.id
                                      ? {
                                          ...item,
                                          startMs: parsedMs,
                                          endMs: Math.max(parsedMs + 250, item.endMs),
                                        }
                                      : item
                                  )
                                )
                              );
                            }}
                            className="w-28 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 font-mono text-[11px] tabular-nums text-[var(--text-primary)]"
                          />
                        </td>

                        <td className="px-2 py-2 align-top">
                          <input
                            dir="ltr"
                            type="text"
                            defaultValue={formatTimeSrt(cue.endMs)}
                            key={`en-${cue.id}-${cue.endMs}`}
                            onBlur={(e) => {
                              const parsedMs = parseFlexibleTimeInputToMs(e.target.value);
                              setCues((prev) =>
                                reindexCues(
                                  prev.map((item) =>
                                    item.id === cue.id
                                      ? {
                                          ...item,
                                          endMs: Math.max(item.startMs + 250, parsedMs),
                                        }
                                      : item
                                  )
                                )
                              );
                            }}
                            className="w-28 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 font-mono text-[11px] tabular-nums text-[var(--text-primary)]"
                          />
                        </td>

                        <td className="px-2 py-2 align-top">
                          <div className="space-y-1">
                            <span
                              dir="ltr"
                              className={`inline-block rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                                diag?.cpsStatus === 'critical'
                                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                  : diag?.cpsStatus === 'high'
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    : 'bg-[var(--bg-page)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {diag ? `${diag.cps}` : '—'} cps
                            </span>
                            {diag?.hasOverlapWithNext && (
                              <div className="text-[10px] font-medium text-rose-600 dark:text-rose-400">
                                {t.overlapBadge}
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="px-3 py-2 align-top space-y-1.5">
                          <textarea
                            dir="auto"
                            rows={cue.text.includes('\n') ? 2 : 1}
                            value={cue.text}
                            onChange={(e) => {
                              const val = e.target.value;
                              setCues((prev) =>
                                prev.map((item) =>
                                  item.id === cue.id
                                    ? {
                                        ...item,
                                        text: val,
                                        isRtl: /[\u0600-\u06FF]/.test(val),
                                      }
                                    : item
                                )
                              );
                            }}
                            className="w-full min-w-[200px] resize-y rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
                          />
                          {cue.secondaryText !== undefined && (
                            <input
                              dir="auto"
                              type="text"
                              value={cue.secondaryText}
                              placeholder={t.bilingualLinePlaceholder}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCues((prev) =>
                                  prev.map((item) =>
                                    item.id === cue.id ? { ...item, secondaryText: val } : item
                                  )
                                );
                              }}
                              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)]/70 px-2.5 py-1 text-[11px] text-[var(--text-secondary)]"
                            />
                          )}
                        </td>

                        <td className="px-3 py-2 align-top">
                          <div className="flex flex-wrap gap-1">
                            <button
                              type="button"
                              onClick={() => setCues((prev) => splitCueById(prev, cue.id))}
                              title={t.splitCueBtn}
                              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1.5 text-[var(--text-secondary)] hover:border-[var(--btn-primary)] hover:text-[var(--text-primary)]"
                            >
                              <Scissors className="h-3.5 w-3.5" />
                            </button>
                            {rowIdx < cues.length - 1 && (
                              <button
                                type="button"
                                onClick={() => setCues((prev) => mergeCueWithNext(prev, cue.id))}
                                title={t.mergeNextBtn}
                                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--btn-primary)] hover:text-[var(--text-primary)]"
                              >
                                {t.mergeNextBtn}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setCues((prev) => reindexCues(prev.filter((item) => item.id !== cue.id)))
                              }
                              title={t.deleteCueBtn}
                              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1.5 text-rose-500 hover:border-rose-500/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: BILINGUAL DUAL-LINE MERGE */}
      {activeTab === 'bilingual' && (
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">{t.bilingualTitle}</h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{t.bilingualDesc}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]">
              <Upload className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{t.uploadSecondarySubBtn}</span>
              <input
                type="file"
                accept=".srt,.vtt,.ass,.ssa,.lrc,.txt,.json"
                className="hidden"
                onChange={(e) => void handleSecondaryFileUpload(e)}
              />
            </label>

            <button
              type="button"
              onClick={() =>
                setCues((prev) =>
                  prev.map((c) => {
                    const next = { ...c };
                    delete next.secondaryText;
                    return next;
                  })
                )
              }
              className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs text-[var(--text-secondary)] hover:border-rose-500/40"
            >
              {t.clearSecondaryBtn}
            </button>
          </div>

          <textarea
            dir="auto"
            rows={6}
            value={secondaryTextPaste}
            onChange={(e) => setSecondaryTextPaste(e.target.value)}
            placeholder={t.pasteSecondaryPlaceholder}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
          />

          <button
            type="button"
            disabled={!secondaryTextPaste.trim()}
            onClick={() => handleMergeSecondaryTrack()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[var(--btn-primary)] px-5 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            <Languages className="h-4 w-4" />
            <span>{t.mergeBilingualBtn}</span>
          </button>
        </div>
      )}

      {/* TAB 4: EXPORT FORMATS & ZIP BUNDLE */}
      {activeTab === 'export' && (
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                {t.exportTargetFormatLabel}
              </label>
              <select
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value as ProSubtitleExportFormat)}
                className="min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-sm text-[var(--text-primary)]"
              >
                <option value="srt">SubRip (.srt)</option>
                <option value="vtt">WebVTT (.vtt)</option>
                <option value="ass">Advanced SubStation (.ass)</option>
                <option value="ass-karaoke">ASS Word Karaoke (&#123;\k&#125; .ass)</option>
                <option value="lrc">Timed Lyrics (.lrc)</option>
                <option value="lrc-enhanced">Enhanced LRC (&lt;mm:ss.xx&gt;word .lrc)</option>
                <option value="txt">Clean Plain Transcript (.txt)</option>
                <option value="json">Structured Word-Timed JSON (.json)</option>
              </select>
            </div>

            <div className="flex flex-col justify-end gap-2 text-xs text-[var(--text-secondary)]">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={stripTagsOnExport}
                  onChange={(e) => setStripTagsOnExport(e.target.checked)}
                  className="h-4 w-4 accent-[var(--btn-primary)]"
                />
                <span>{t.stripHtmlTagsLabel}</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={wrapRtlUnicode}
                  onChange={(e) => setWrapRtlUnicode(e.target.checked)}
                  className="h-4 w-4 accent-[var(--btn-primary)]"
                />
                <span>{t.wrapRtlUnicodeLabel}</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeUtf8Bom}
                  onChange={(e) => setIncludeUtf8Bom(e.target.checked)}
                  className="h-4 w-4 accent-[var(--btn-primary)]"
                />
                <span>{t.includeUtf8BomLabel}</span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(exportedPreview.text);
                showToast(t.copiedToast);
              }}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
            >
              <Copy className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{t.copyOutputBtn}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                downloadText(
                  exportedPreview.text,
                  exportedPreview.mimeType,
                  `${projectTitle || 'subtitles'}.${exportedPreview.extension}`
                )
              }
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[var(--btn-primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
            >
              <Download className="h-4 w-4" />
              <span>
                {t.downloadSingleBtn} (.{exportedPreview.extension})
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadZip()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
            >
              <FileArchive className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{t.downloadAllZipBtn}</span>
            </button>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">
              {t.previewOutputLabel}
            </div>
            <pre
              dir="auto"
              className="max-h-80 overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 font-mono text-xs leading-relaxed text-[var(--text-primary)]"
            >
              {exportedPreview.text}
            </pre>
          </div>
        </div>
      )}

      {/* LOCALIZED CONSENT DIALOG FOR WHISPER MODEL CACHE DOWNLOAD */}
      {consentOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xl">
            <h3 className="text-base font-bold text-[var(--text-primary)]">{t.consentTitle}</h3>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{t.consentBody}</p>

            <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">{t.consentSizeLabel}:</span>
                <strong dir="ltr" className="font-mono text-[var(--text-primary)]">
                  {whisperModel} (~{WHISPER_MODEL_SPECS[whisperModel].approxSizeMB} MB)
                </strong>
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">{t.consentFilesHint}</div>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConsentOpen(false)}
                className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-xs font-medium text-[var(--text-primary)]"
              >
                {t.consentCancelBtn}
              </button>
              <button
                type="button"
                onClick={startWhisperWorkerJob}
                className="min-h-[40px] rounded-xl bg-[var(--btn-primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                {t.consentConfirmBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
