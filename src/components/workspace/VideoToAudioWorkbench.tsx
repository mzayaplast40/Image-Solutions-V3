import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Download,
  FileArchive,
  FileAudio,
  FileCode2,
  FileText,
  Film,
  Loader2,
  Minimize2,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { VIDEO_COMPRESSOR_UI } from '../../i18n/videoCompressorStrings.ts';
import {
  estimateAudioSizeBytes,
  extractAudioBatchToZip,
  extractProAudioFromMediaFile,
  formatAudioDuration,
  inspectMediaAudioTrack,
  type AudioSampleRate,
  type BatchAudioZipResult,
  type Mp3BitrateKbps,
  type NormalizationMode,
  type ProAudioExportFormat,
  type ProExtractedAudioResult,
} from '../../lib/videoToAudioEngine.ts';
import {
  compressVideoToExactTargetSize,
  computeTargetBitrateBudget,
  DEFAULT_TARGET_SIZE_OPTIONS,
  detectVideoCodecCapabilities,
  TARGET_SIZE_PRESETS,
  type TargetCompressionProgress,
  type TargetCompressionResult,
  type TargetFpsCap,
  type TargetResolutionCap,
  type TargetSizeCompressionOptions,
  type TargetSizePresetId,
  type TargetVideoCodec,
  type TargetAudioMode,
  type VideoCodecCapabilities,
} from '../../lib/videoTargetSizeEngine.ts';
import { formatBytes } from '../../lib/imageEngine.ts';
import { QuickShortcutsStrip, StickyActionToolbar } from './ExcelWorkspaceChrome.tsx';
import { consumeWorkflowHandoff } from '../../lib/workflowHandoff.ts';
import { isRtlLanguage } from '../../i18n/languages.ts';

type WorkspaceMode = 'compress' | 'audio';

interface TrackMeta {
  durationSec: number;
  sampleRate: number;
  channels: number;
  peakDb: number;
  integratedLufs: number;
  waveformPeaks: number[];
}

const DEFAULT_CAPABILITIES: VideoCodecCapabilities = {
  hasWebCodecs: false,
  hasWorker: typeof Worker !== 'undefined',
  h264: { supported: false, hardwareAccelerated: false },
  vp9: { supported: false, hardwareAccelerated: false },
  av1: { supported: false, hardwareAccelerated: false },
  aacAudio: false,
  opusAudio: false,
};

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function VideoToAudioWorkbench() {
  const { lang, t } = useApp();
  const ui = VIDEO_COMPRESSOR_UI[lang] || VIDEO_COMPRESSOR_UI.en;
  const isRtl = isRtlLanguage(lang);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const batchInputRef = useRef<HTMLInputElement | null>(null);
  const compressAbortRef = useRef<AbortController | null>(null);
  const batchAbortRef = useRef<AbortController | null>(null);

  const [mode, setMode] = useState<WorkspaceMode>('compress');
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [trackMeta, setTrackMeta] = useState<TrackMeta | null>(null);
  const [videoMeta, setVideoMeta] = useState<{ w: number; h: number; durationSec: number } | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);

  // Hardware & codec capability state
  const [capabilities, setCapabilities] = useState<VideoCodecCapabilities>(DEFAULT_CAPABILITIES);
  useEffect(() => {
    let active = true;
    void detectVideoCodecCapabilities().then((caps) => {
      if (active) setCapabilities(caps);
    });
    return () => {
      active = false;
    };
  }, []);

  // Audio extraction states
  const [format, setFormat] = useState<ProAudioExportFormat>('mp3');
  const [sampleRate, setSampleRate] = useState<AudioSampleRate>(44100);
  const [bitrateKbps, setBitrateKbps] = useState<Mp3BitrateKbps>(128);
  const [mono, setMono] = useState(false);
  const [normMode, setNormMode] = useState<NormalizationMode>('ebu-r128');
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(0);

  const [isExtracting, setIsExtracting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressStage, setProgressStage] = useState<'decoding' | 'resampling' | 'encoding' | 'done'>('decoding');
  const [result, setResult] = useState<ProExtractedAudioResult | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);

  // Batch audio extraction -> ZIP (up to 20 files)
  const [batchFiles, setBatchFiles] = useState<File[]>([]);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    currentIndex: number;
    totalCount: number;
    currentFileName: string;
    overallPercent: number;
  } | null>(null);
  const [batchResult, setBatchResult] = useState<BatchAudioZipResult | null>(null);

  // Exact Target-Size Video Compression states
  const [compOpts, setCompOpts] = useState<TargetSizeCompressionOptions>(DEFAULT_TARGET_SIZE_OPTIONS);
  const [isCompressing, setIsCompressing] = useState(false);
  const [compProgressInfo, setCompProgressInfo] = useState<TargetCompressionProgress | null>(null);
  const [compResult, setCompResult] = useState<TargetCompressionResult | null>(null);
  const [compUrl, setCompUrl] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
      if (resultUrl) URL.revokeObjectURL(resultUrl);
      if (compUrl) URL.revokeObjectURL(compUrl);
    };
  }, [sourceUrl, resultUrl, compUrl]);

  const handleFile = useCallback(
    async (incoming: File) => {
      setError(null);
      setResult(null);
      setCompResult(null);
      setCompProgressInfo(null);
      if (resultUrl) {
        URL.revokeObjectURL(resultUrl);
        setResultUrl(null);
      }
      if (compUrl) {
        URL.revokeObjectURL(compUrl);
        setCompUrl(null);
      }
      if (sourceUrl) {
        URL.revokeObjectURL(sourceUrl);
      }

      const nextUrl = URL.createObjectURL(incoming);
      setFile(incoming);
      setSourceUrl(nextUrl);
      setTrackMeta(null);
      setVideoMeta(null);
      setIsInspecting(true);

      const isVideo =
        incoming.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v)$/i.test(incoming.name);
      if (isVideo) {
        const probe = document.createElement('video');
        probe.preload = 'metadata';
        probe.src = nextUrl;
        probe.onloadedmetadata = () => {
          setVideoMeta({
            w: probe.videoWidth || 0,
            h: probe.videoHeight || 0,
            durationSec: Number.isFinite(probe.duration) ? probe.duration : 0,
          });
        };
      } else {
        setMode('audio');
      }

      try {
        const meta = await inspectMediaAudioTrack(incoming);
        setTrackMeta(meta);
        setStartSec(0);
        setEndSec(Math.round(meta.durationSec * 10) / 10);
      } catch (err) {
        if (!isVideo) {
          const msg = err instanceof Error ? err.message : '';
          setError(
            msg ||
              t(
                'تعذر قراءة المسار الصوتي من هذا الملف. جرّب ملف MP4 أو WebM يحتوي على صوت مدعوم.',
                'Could not decode an audio track from this file. Try an MP4, WebM, WAV, or MP3 file.'
              )
          );
        } else {
          // Silent video; stay in compression tab cleanly
          setMode('compress');
        }
      } finally {
        setIsInspecting(false);
      }
    },
    [compUrl, resultUrl, sourceUrl, t]
  );

  const handoffConsumedRef = useRef(false);
  useEffect(() => {
    if (handoffConsumedRef.current) return;
    handoffConsumedRef.current = true;
    const handoff = consumeWorkflowHandoff('video', 'video-to-audio');
    const incoming = handoff?.files?.[0];
    if (incoming) {
      setMode('compress');
      void handleFile(incoming);
    }
  }, [handleFile]);

  const onDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const files = Array.from(e.dataTransfer.files || []);
      if (files.length > 1) {
        setBatchFiles(files.slice(0, 20));
        setMode('audio');
      }
      if (files[0]) {
        void handleFile(files[0]);
      }
    },
    [handleFile]
  );

  const selectedDuration = useMemo(() => {
    if (!trackMeta) return 0;
    const end = endSec > startSec ? Math.min(endSec, trackMeta.durationSec) : trackMeta.durationSec;
    return Math.max(0, end - Math.max(0, startSec));
  }, [endSec, startSec, trackMeta]);

  const estimatedAudioBytes = useMemo(() => {
    if (!trackMeta) return 0;
    const ch = mono ? 1 : Math.min(2, trackMeta.channels);
    return estimateAudioSizeBytes(selectedDuration, format, sampleRate, ch, bitrateKbps);
  }, [bitrateKbps, format, mono, sampleRate, selectedDuration, trackMeta]);

  const effectiveDurationSec = videoMeta?.durationSec || trackMeta?.durationSec || 0;

  const targetBudget = useMemo(
    () =>
      computeTargetBitrateBudget({
        targetMB: compOpts.targetMB,
        durationSec: effectiveDurationSec > 0 ? effectiveDurationSec : 30,
        audioMode: compOpts.audioMode,
      }),
    [compOpts.audioMode, compOpts.targetMB, effectiveDurationSec]
  );

  const isHardwareActiveForSelectedCodec = useMemo(() => {
    if (!capabilities.hasWebCodecs || !compOpts.preferHardware) return false;
    if (compOpts.codec === 'h264') return capabilities.h264.hardwareAccelerated;
    if (compOpts.codec === 'vp9') return capabilities.vp9.hardwareAccelerated;
    return capabilities.av1.hardwareAccelerated;
  }, [capabilities, compOpts.codec, compOpts.preferHardware]);

  const isAnyWebCodecsVideoSupported =
    capabilities.h264.supported || capabilities.vp9.supported || capabilities.av1.supported;

  const handleExtract = useCallback(async () => {
    if (!file || !trackMeta) return;
    setError(null);
    setIsExtracting(true);
    setProgress(5);
    setProgressStage('decoding');
    if (resultUrl) {
      URL.revokeObjectURL(resultUrl);
      setResultUrl(null);
    }

    try {
      const extracted = await extractProAudioFromMediaFile(file, {
        format,
        sampleRate,
        bitrateKbps,
        mono,
        normalizationMode: normMode,
        targetLufs: -16,
        startSec,
        endSec: endSec > startSec ? endSec : undefined,
        onProgress: (pct, stage) => {
          setProgress(pct);
          setProgressStage(stage);
        },
      });
      const blob = new Blob([extracted.bytes.buffer as ArrayBuffer], { type: extracted.mimeType });
      const url = URL.createObjectURL(blob);
      setResult(extracted);
      setResultUrl(url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setError(
        msg ||
          t(
            'حدث خطأ أثناء استخراج الصوت. تأكد من سلامة الملف والنطاق الزمني المحدد.',
            'Failed to extract audio. Verify the media file and selected trim range.'
          )
      );
    } finally {
      setIsExtracting(false);
    }
  }, [bitrateKbps, endSec, file, format, mono, normMode, resultUrl, sampleRate, startSec, t, trackMeta]);

  const handleRunBatch = useCallback(async () => {
    if (batchFiles.length === 0) return;
    setError(null);
    setBatchResult(null);
    const ctrl = new AbortController();
    batchAbortRef.current = ctrl;
    setIsBatchRunning(true);
    setBatchProgress({
      currentIndex: 0,
      totalCount: batchFiles.length,
      currentFileName: batchFiles[0].name,
      overallPercent: 0,
    });

    try {
      const zipRes = await extractAudioBatchToZip({
        files: batchFiles,
        options: {
          format,
          sampleRate,
          bitrateKbps,
          mono,
          normalizationMode: normMode,
          targetLufs: -16,
        },
        onProgress: (info) => setBatchProgress(info),
        signal: ctrl.signal,
      });
      setBatchResult(zipRes);
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setIsBatchRunning(false);
      batchAbortRef.current = null;
    }
  }, [batchFiles, bitrateKbps, format, mono, normMode, sampleRate]);

  const handleCompress = useCallback(async () => {
    if (!file) return;
    setError(null);
    setCompResult(null);
    if (compUrl) {
      URL.revokeObjectURL(compUrl);
      setCompUrl(null);
    }
    const ctrl = new AbortController();
    compressAbortRef.current = ctrl;
    setIsCompressing(true);
    setCompProgressInfo({
      passIndex: 1,
      maxPasses: 3,
      passPercent: 0,
      overallPercent: 0,
      etaSeconds: null,
      phase: 'probing',
    });

    try {
      const compressed = await compressVideoToExactTargetSize({
        file,
        durationSec: effectiveDurationSec || 10,
        srcWidth: videoMeta?.w || 1280,
        srcHeight: videoMeta?.h || 720,
        options: compOpts,
        capabilities,
        onProgress: (info) => setCompProgressInfo(info),
        signal: ctrl.signal,
      });
      const url = URL.createObjectURL(compressed.blob);
      setCompResult(compressed);
      setCompUrl(url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!ctrl.signal.aborted) {
        setError(msg || ui.compressError);
      }
    } finally {
      setIsCompressing(false);
      compressAbortRef.current = null;
    }
  }, [capabilities, compOpts, compUrl, effectiveDurationSec, file, ui.compressError, videoMeta?.h, videoMeta?.w]);

  const applyTargetPreset = useCallback((id: TargetSizePresetId, targetMB?: number, defaultShortSide?: TargetResolutionCap) => {
    setMode('compress');
    setCompOpts((prev) => ({
      ...prev,
      presetId: id,
      targetMB: typeof targetMB === 'number' ? targetMB : prev.targetMB,
      resolutionCap: defaultShortSide ?? prev.resolutionCap,
    }));
  }, []);

  const handleReset = useCallback(() => {
    compressAbortRef.current?.abort();
    batchAbortRef.current?.abort();
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    if (compUrl) URL.revokeObjectURL(compUrl);
    setFile(null);
    setSourceUrl(null);
    setTrackMeta(null);
    setVideoMeta(null);
    setResult(null);
    setResultUrl(null);
    setCompResult(null);
    setCompUrl(null);
    setBatchResult(null);
    setError(null);
    setProgress(0);
    setCompProgressInfo(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [compUrl, resultUrl, sourceUrl]);

  const stageLabel =
    progressStage === 'decoding'
      ? t('فك ترميز المسار الصوتي...', 'Decoding audio track...')
      : progressStage === 'resampling'
      ? t('إعادة ضبط معدل العينة...', 'Resampling audio...')
      : progressStage === 'encoding'
      ? t(`تشفير الملف بصيغة ${format.toUpperCase()}...`, `Encoding ${format.toUpperCase()}...`)
      : t('اكتمل الاستخراج بنجاح', 'Extraction complete');

  const isVideoFile =
    Boolean(file) &&
    (file!.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v)$/i.test(file!.name));

  const formatTargetPresetLabel = (id: Exclude<TargetSizePresetId, 'custom'>) => {
    if (id === 'under-8mb') return ui.presetUnder8mb;
    if (id === 'discord-10mb') return ui.presetDiscord10mb;
    if (id === 'whatsapp-16mb') return ui.presetWhatsapp16mb;
    if (id === 'discord-20mb') return ui.presetDiscord20mb;
    if (id === 'email-25mb') return ui.presetEmail25mb;
    return ui.preset50mb;
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,audio/*,.mp4,.webm,.mov,.mkv,.m4v,.m4a,.ogg,.opus,.wav,.mp3"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
        }}
      />

      <input
        ref={batchInputRef}
        type="file"
        multiple
        accept="video/*,audio/*,.mp4,.webm,.mov,.mkv,.m4v,.m4a,.ogg,.opus,.wav,.mp3"
        className="hidden"
        onChange={(e) => {
          const selected = Array.from(e.target.files || []).slice(0, 20);
          if (selected.length > 0) {
            setBatchFiles(selected);
            setBatchResult(null);
            setMode('audio');
            if (!file && selected[0]) {
              void handleFile(selected[0]);
            }
          }
        }}
      />

      <StickyActionToolbar
        title={isRtl ? 'ضغط الفيديو بحجم دقيق واستخراج الصوت Pro' : 'Exact Target-Size Video Compressor & Pro Audio'}
        localBadge={isRtl ? 'محلي 100%' : '100% Local'}
        privacyNote={ui.dropHintCompress}
        secondaryActions={
          <>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <Upload className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>{ui.uploadBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => batchInputRef.current?.click()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <FileArchive className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>{ui.batchSelectBtn}</span>
            </button>
            {file && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{ui.newFile}</span>
              </button>
            )}
          </>
        }
        primaryActions={
          <div className="flex items-center gap-1 rounded-xl bg-[var(--bg-page)] p-1">
            <button
              type="button"
              onClick={() => setMode('compress')}
              className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition-colors ${
                mode === 'compress'
                  ? 'brand-gradient text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{ui.tabCompress}</span>
              <span className="sm:hidden">Target MB</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('audio')}
              className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition-colors ${
                mode === 'audio'
                  ? 'brand-gradient text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <FileAudio className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{ui.tabAudio}</span>
              <span className="sm:hidden">Audio Pro</span>
            </button>
          </div>
        }
      />

      <QuickShortcutsStrip label={ui.quickLabel}>
        {TARGET_SIZE_PRESETS.slice(0, 5).map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => applyTargetPreset(preset.id, preset.targetMB, preset.defaultShortSide)}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              mode === 'compress' && compOpts.presetId === preset.id
                ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
            }`}
          >
            {formatTargetPresetLabel(preset.id)}
          </button>
        ))}
        {(['mp3', 'm4a', 'opus', 'wav'] as ProAudioExportFormat[]).map((fmt) => (
          <button
            key={fmt}
            type="button"
            onClick={() => {
              setMode('audio');
              setFormat(fmt);
            }}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold uppercase transition-colors ${
              mode === 'audio' && format === fmt
                ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
            }`}
          >
            {fmt}
          </button>
        ))}
      </QuickShortcutsStrip>

      {/* Upload Dropzone */}
      {!file && batchFiles.length === 0 && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
          }}
          className="cursor-pointer rounded-2xl border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-6 py-14 text-center backdrop-blur-md transition-colors hover:border-[var(--btn-primary)] hover:bg-[var(--bg-elevated)]"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--purple-panel)] text-[var(--accent-text)]">
            <Film className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[var(--text-primary)]">
            {t('اسحب ملف الفيديو هنا أو اضغط للاختيار', 'Drop a video or audio file here or click to browse')}
          </h2>
          <p className="mx-auto mt-1.5 max-w-xl text-xs text-[var(--text-secondary)]">
            {ui.dropHintCompress}
          </p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-600 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {(file || batchFiles.length > 0) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left Preview + Results Column */}
          <div className="space-y-4 lg:sticky lg:top-[72px] lg:col-span-7 lg:self-start">
            {file && (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-5 backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--text-primary)]">{file.name}</p>
                    <p dir="ltr" className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                      {formatBytes(file.size)}
                      {videoMeta && videoMeta.w > 0 ? ` · ${videoMeta.w}×${videoMeta.h}` : ''}
                      {effectiveDurationSec > 0 ? ` · ${formatAudioDuration(effectiveDurationSec)}` : ''}
                      {trackMeta ? ` · ${trackMeta.sampleRate} Hz` : ''}
                    </p>
                  </div>
                  {trackMeta && (
                    <span dir="ltr" className="font-mono-tabular text-xs font-semibold text-emerald-500">
                      {trackMeta.channels === 1 ? 'Mono' : 'Stereo'} · {trackMeta.peakDb} dB ·{' '}
                      {trackMeta.integratedLufs} LUFS
                    </span>
                  )}
                </div>

                {sourceUrl && isVideoFile && (
                  <video
                    src={sourceUrl}
                    controls
                    playsInline
                    className="mt-4 max-h-[290px] w-full rounded-xl bg-black object-contain"
                  />
                )}

                {sourceUrl && !isVideoFile && (
                  <audio src={sourceUrl} controls className="mt-4 w-full" />
                )}

                {isInspecting && (
                  <div className="mt-4 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-text)]" />
                    <span>{t('جاري تحليل الفيديو والمسار الصوتي ومستوى LUFS...', 'Analyzing video, audio track & LUFS loudness...')}</span>
                  </div>
                )}

                {mode === 'audio' && trackMeta && (
                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span>{t('شكل الموجة الصوتية ونطاق القص', 'Audio Waveform & Trim Selection')}</span>
                      <span dir="ltr" className="font-mono-tabular">
                        {formatAudioDuration(startSec)} – {formatAudioDuration(endSec || trackMeta.durationSec)}
                      </span>
                    </div>
                    <div className="flex h-16 items-center gap-[2px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-2">
                      {trackMeta.waveformPeaks.map((amp, idx) => {
                        const ratio = idx / Math.max(1, trackMeta.waveformPeaks.length - 1);
                        const startRatio = trackMeta.durationSec > 0 ? startSec / trackMeta.durationSec : 0;
                        const endRatio =
                          trackMeta.durationSec > 0
                            ? (endSec > startSec ? endSec : trackMeta.durationSec) / trackMeta.durationSec
                            : 1;
                        const inside = ratio >= startRatio && ratio <= endRatio;
                        return (
                          <div
                            key={idx}
                            className={`flex-1 rounded-full transition-colors ${
                              inside ? 'bg-[var(--btn-primary)]' : 'bg-[var(--border-subtle)]'
                            }`}
                            style={{ height: `${Math.max(10, Math.round(amp * 100))}%` }}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Video Target-Size Result Card */}
            {mode === 'compress' && compResult && compUrl && (
              <div className="space-y-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/5 p-5 backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-[var(--text-primary)]">{ui.compressDone}</p>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                            compResult.withinTarget
                              ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                              : 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                          }`}
                        >
                          {compResult.withinTarget ? ui.targetStatusPass : ui.targetStatusOver}
                        </span>
                      </div>
                      <p dir="ltr" className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                        {compResult.width}×{compResult.height} · {compResult.fps} FPS · {compResult.codec.toUpperCase()} /{' '}
                        {compResult.extension.toUpperCase()} · {ui.passesLabel}: {compResult.passes.length}
                      </p>
                    </div>
                  </div>

                  <a
                    href={compUrl}
                    download={compResult.suggestedFileName}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg brand-gradient px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                  >
                    <Download className="h-4 w-4" />
                    <span>{ui.downloadCompressed}</span>
                  </a>
                </div>

                {/* Before / After / Ceiling Summary */}
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-center text-xs">
                  <div>
                    <p className="text-[11px] text-[var(--text-secondary)]">{ui.originalSize}</p>
                    <p dir="ltr" className="font-mono-tabular font-bold text-[var(--text-primary)]">
                      {formatBytes(compResult.originalBytes)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[var(--text-secondary)]">{ui.newSize}</p>
                    <p dir="ltr" className="font-mono-tabular font-bold text-[var(--accent-text)]">
                      {formatBytes(compResult.compressedBytes)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[var(--text-secondary)]">{ui.savedLabel}</p>
                    <p
                      dir="ltr"
                      className={`font-mono-tabular font-bold ${
                        compResult.savedPercent >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'
                      }`}
                    >
                      {compResult.savedPercent >= 0 ? `-${compResult.savedPercent}%` : `+${Math.abs(compResult.savedPercent)}%`}
                    </p>
                  </div>
                </div>

                {/* Pass Log + Report Exports */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                  <span>
                    {ui.engineLabel}:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {compResult.engineUsed === 'mediarecorder-fallback'
                        ? ui.hardwareBadgeFallback
                        : compResult.hardwareAccelerated
                        ? `WebCodecs (${ui.hardwareBadgeHw})`
                        : `WebCodecs (${ui.hardwareBadgeSw})`}
                    </strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        triggerBlobDownload(
                          new Blob([compResult.reportJson], { type: 'application/json' }),
                          `${compResult.suggestedFileName.replace(/\.[^.]+$/, '')}-report.json`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                    >
                      <FileCode2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                      <span>{ui.downloadReportJson}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerBlobDownload(
                          new Blob([compResult.reportHtml], { type: 'text/html' }),
                          `${compResult.suggestedFileName.replace(/\.[^.]+$/, '')}-report.html`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                    >
                      <FileText className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                      <span>{ui.downloadReportHtml}</span>
                    </button>
                  </div>
                </div>

                {compResult.savedPercent < 0 && (
                  <p className="text-[11px] font-medium text-amber-600 dark:text-amber-300">{ui.largerNote}</p>
                )}

                <video src={compUrl} controls playsInline className="max-h-[260px] w-full rounded-xl bg-black object-contain" />
              </div>
            )}

            {/* Audio Result Card */}
            {mode === 'audio' && result && resultUrl && (
              <div className="space-y-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/5 p-5 backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                    <div>
                      <p className="text-sm font-bold text-[var(--text-primary)]">{result.suggestedFileName}</p>
                      <p dir="ltr" className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                        {formatBytes(result.bytes.length)} · {formatAudioDuration(result.durationSec)} ·{' '}
                        {result.sampleRate} Hz · {result.channels === 1 ? 'Mono' : 'Stereo'}
                        {result.outputLufs !== null ? ` · ${result.outputLufs} LUFS` : ''}
                      </p>
                    </div>
                  </div>
                  <a
                    href={resultUrl}
                    download={result.suggestedFileName}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg brand-gradient px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                  >
                    <Download className="h-4 w-4" />
                    <span>{t(`تحميل ${result.extension.toUpperCase()}`, `Download ${result.extension.toUpperCase()}`)}</span>
                  </a>
                </div>

                {file && (
                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-center text-xs">
                    <div>
                      <p className="text-[11px] text-[var(--text-secondary)]">{ui.originalSize}</p>
                      <p dir="ltr" className="font-mono-tabular font-bold text-[var(--text-primary)]">
                        {formatBytes(file.size)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[var(--text-secondary)]">{ui.newSize}</p>
                      <p dir="ltr" className="font-mono-tabular font-bold text-[var(--accent-text)]">
                        {formatBytes(result.bytes.length)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[var(--text-secondary)]">{ui.lufsReadout}</p>
                      <p dir="ltr" className="font-mono-tabular font-bold text-emerald-600 dark:text-emerald-400">
                        {result.inputLufs ?? '–'} → {result.outputLufs ?? '–'} LUFS
                      </p>
                    </div>
                  </div>
                )}

                <audio src={resultUrl} controls className="w-full" />
              </div>
            )}

            {/* Batch ZIP Queue & Result Card */}
            {mode === 'audio' && batchFiles.length > 0 && (
              <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-5 backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                    <FileArchive className="h-4 w-4 text-[var(--accent-text)]" />
                    <span>{ui.batchTitle}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setBatchFiles([]);
                      setBatchResult(null);
                    }}
                    className="text-xs font-semibold text-[var(--text-secondary)] hover:text-rose-500"
                  >
                    {ui.cancel}
                  </button>
                </div>

                <p className="text-xs text-[var(--text-secondary)]">{ui.batchLimitNote}</p>

                <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5 text-xs">
                  {batchFiles.map((bf, idx) => (
                    <div key={`${bf.name}-${idx}`} className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-[var(--text-primary)]">{bf.name}</span>
                      <span dir="ltr" className="font-mono-tabular shrink-0 text-[11px] text-[var(--text-secondary)]">
                        {formatBytes(bf.size)}
                      </span>
                    </div>
                  ))}
                </div>

                {isBatchRunning && batchProgress && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span className="truncate">
                        {batchProgress.currentIndex + 1}/{batchProgress.totalCount}: {batchProgress.currentFileName}
                      </span>
                      <span dir="ltr" className="font-mono-tabular font-bold">
                        {batchProgress.overallPercent}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[var(--border-subtle)]">
                      <div
                        className="h-full rounded-full brand-gradient transition-all"
                        style={{ width: `${batchProgress.overallPercent}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isBatchRunning}
                    onClick={() => void handleRunBatch()}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-xl brand-gradient px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {isBatchRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileArchive className="h-4 w-4" />}
                    <span>
                      {ui.batchRunBtn} ({batchFiles.length})
                    </span>
                  </button>
                  {isBatchRunning && (
                    <button
                      type="button"
                      onClick={() => batchAbortRef.current?.abort()}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 text-xs font-bold text-rose-500"
                    >
                      <X className="h-4 w-4" />
                      <span>{ui.cancel}</span>
                    </button>
                  )}
                  {batchResult && (
                    <button
                      type="button"
                      onClick={() => triggerBlobDownload(batchResult.zipBlob, batchResult.zipFileName)}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 text-xs font-bold text-emerald-600 dark:text-emerald-300"
                    >
                      <Download className="h-4 w-4" />
                      <span>
                        {ui.batchDownloadZip} ({formatBytes(batchResult.zipBlob.size)})
                      </span>
                    </button>
                  )}
                </div>

                {batchResult && (
                  <p dir="ltr" className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                    {ui.batchSummaryLabel}: {batchResult.succeededCount}/{batchResult.items.length} OK ·{' '}
                    {formatBytes(batchResult.totalInputBytes)} → {formatBytes(batchResult.totalOutputBytes)}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Right Controls Column */}
          <div className="space-y-4 lg:col-span-5">
            {mode === 'compress' ? (
              <div className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-5 backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                    <Minimize2 className="h-4 w-4 text-[var(--accent-text)]" />
                    <span>{ui.outputSettings}</span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 text-[10px] font-bold text-[var(--accent-text)]">
                    <Cpu className="h-3 w-3" />
                    <span>
                      {!isAnyWebCodecsVideoSupported
                        ? ui.hardwareBadgeFallback
                        : isHardwareActiveForSelectedCodec
                        ? ui.hardwareBadgeHw
                        : ui.hardwareBadgeSw}
                    </span>
                  </span>
                </div>

                {/* Exact Target-Size Presets Grid */}
                <div>
                  <label className="mb-2 block text-xs font-semibold text-[var(--text-secondary)]">
                    {ui.targetModeTitle}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {TARGET_SIZE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyTargetPreset(preset.id, preset.targetMB, preset.defaultShortSide)}
                        className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors ${
                          compOpts.presetId === preset.id
                            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        {formatTargetPresetLabel(preset.id)}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => applyTargetPreset('custom')}
                      className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors ${
                        compOpts.presetId === 'custom'
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                      }`}
                    >
                      {ui.presetCustomMb}
                    </button>
                  </div>

                  {compOpts.presetId === 'custom' && (
                    <div className="mt-2.5 flex items-center gap-2">
                      <label className="text-xs font-semibold text-[var(--text-secondary)]">
                        {ui.customTargetMbLabel}:
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={2000}
                        step={0.5}
                        dir="ltr"
                        value={compOpts.targetMB}
                        onChange={(e) =>
                          setCompOpts((prev) => ({
                            ...prev,
                            presetId: 'custom',
                            targetMB: Math.max(0.5, Math.min(2000, Number(e.target.value) || 1)),
                          }))
                        }
                        className="w-28 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 font-mono-tabular text-xs font-bold text-[var(--text-primary)]"
                      />
                    </div>
                  )}
                </div>

                {/* Video Codec Selector */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                    {ui.codecLabel}
                  </label>
                  <select
                    value={compOpts.codec}
                    onChange={(e) =>
                      setCompOpts((prev) => ({ ...prev, codec: e.target.value as TargetVideoCodec }))
                    }
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    <option value="h264">
                      {ui.codecH264}
                      {capabilities.hasWebCodecs && !capabilities.h264.supported ? ` (${ui.codecNotSupported})` : ''}
                    </option>
                    <option value="vp9">
                      {ui.codecVp9}
                      {capabilities.hasWebCodecs && !capabilities.vp9.supported ? ` (${ui.codecNotSupported})` : ''}
                    </option>
                    <option value="av1">
                      {ui.codecAv1}
                      {capabilities.hasWebCodecs && !capabilities.av1.supported ? ` (${ui.codecNotSupported})` : ''}
                    </option>
                  </select>
                </div>

                {/* Resolution Cap & FPS Cap */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                      {ui.resolutionLabel}
                    </label>
                    <select
                      value={compOpts.resolutionCap}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setCompOpts((prev) => ({
                          ...prev,
                          resolutionCap: raw === 'original' ? 'original' : (Number(raw) as TargetResolutionCap),
                        }));
                      }}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <option value="original">{ui.resolutionOriginal}</option>
                      <option value={1080}>1080p</option>
                      <option value={720}>720p</option>
                      <option value={480}>480p</option>
                      <option value={360}>360p</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                      {ui.fpsLabel}
                    </label>
                    <select
                      value={compOpts.fpsCap}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setCompOpts((prev) => ({
                          ...prev,
                          fpsCap: raw === 'original' ? 'original' : (Number(raw) as TargetFpsCap),
                        }));
                      }}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <option value="original">{ui.fpsOriginal}</option>
                      <option value={30}>30 FPS</option>
                      <option value={24}>24 FPS</option>
                    </select>
                  </div>
                </div>

                {/* Audio Mode */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                    {ui.audioModeLabel}
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'keep', label: ui.audioKeep },
                        { id: 'mono-voice', label: ui.audioMonoVoice },
                        { id: 'mute', label: ui.audioMute },
                      ] as Array<{ id: TargetAudioMode; label: string }>
                    ).map((am) => (
                      <button
                        key={am.id}
                        type="button"
                        onClick={() => setCompOpts((prev) => ({ ...prev, audioMode: am.id }))}
                        className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors ${
                          compOpts.audioMode === am.id
                            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        {am.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Quality-vs-Size Pre-Estimate */}
                <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 text-xs">
                  <div className="flex items-center justify-between font-bold text-[var(--text-primary)]">
                    <span>{ui.preEstimateTitle}</span>
                    <span dir="ltr" className="font-mono-tabular text-[var(--accent-text)]">
                      ~{formatBytes(targetBudget.estimatedOutputBytes)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-[var(--text-secondary)]">
                    <div>
                      {ui.estVideoBitrate}:{' '}
                      <strong dir="ltr" className="font-mono-tabular text-[var(--text-primary)]">
                        {Math.round(targetBudget.videoBitrateBps / 1000)} kbps
                      </strong>
                    </div>
                    <div>
                      {ui.estAudioBitrate}:{' '}
                      <strong dir="ltr" className="font-mono-tabular text-[var(--text-primary)]">
                        {Math.round(targetBudget.audioBitrateBps / 1000)} kbps
                      </strong>
                    </div>
                  </div>
                  {effectiveDurationSec > 0 && (
                    <p
                      className={`text-[11px] font-medium ${
                        targetBudget.feasible
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {targetBudget.feasible
                        ? ui.targetFeasibleOk
                        : `${ui.targetTooSmallWarn} ${targetBudget.minFeasibleMB} MB)`}
                    </p>
                  )}
                </div>

                <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">{ui.realtimeNote}</p>

                {isCompressing && compProgressInfo && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span>
                        {compProgressInfo.phase === 'verifying'
                          ? ui.verifyingTarget
                          : compProgressInfo.phase === 're-encoding'
                          ? ui.reencodingPass
                          : `${ui.passProgressLabel} ${compProgressInfo.passIndex}/${compProgressInfo.maxPasses}`}
                      </span>
                      <span dir="ltr" className="font-mono-tabular font-bold text-[var(--text-primary)]">
                        {compProgressInfo.overallPercent}%
                        {compProgressInfo.etaSeconds !== null ? ` · ${ui.etaRemaining} ~${formatAudioDuration(compProgressInfo.etaSeconds)}` : ''}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[var(--border-subtle)]">
                      <div
                        className="h-full rounded-full brand-gradient transition-all"
                        style={{ width: `${compProgressInfo.overallPercent}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!isVideoFile || isCompressing || (effectiveDurationSec > 0 && !targetBudget.feasible)}
                    onClick={() => void handleCompress()}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl brand-gradient px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isCompressing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Minimize2 className="h-4 w-4" />}
                    <span>{isCompressing ? ui.compressing : `${ui.compressAction} (${compOpts.targetMB} MB)`}</span>
                  </button>
                  {isCompressing && (
                    <button
                      type="button"
                      onClick={() => compressAbortRef.current?.abort()}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 text-xs font-bold text-rose-600 dark:text-rose-300"
                    >
                      <X className="h-4 w-4" />
                      <span>{ui.cancel}</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-5 backdrop-blur-md">
                <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                  <SlidersHorizontal className="h-4 w-4 text-[var(--accent-text)]" />
                  <span>{t('استخراج الصوت الاحترافي (Pro)', 'Pro Audio Extraction Settings')}</span>
                </div>

                {/* Format Buttons: MP3 / WAV / M4A / OGG / OPUS */}
                <div>
                  <label className="mb-2 block text-xs font-semibold text-[var(--text-secondary)]">
                    {t('صيغة الملف الناتج', 'Output Format')}
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                    {(['mp3', 'wav', 'm4a', 'ogg', 'opus'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setFormat(fmt)}
                        className={`rounded-lg border px-2 py-2 text-xs font-bold uppercase transition-colors ${
                          format === fmt
                            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sample Rate & Bitrate */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                      {t('معدل العينة (Hz)', 'Sample Rate')}
                    </label>
                    <select
                      value={sampleRate}
                      onChange={(e) => setSampleRate(Number(e.target.value) as AudioSampleRate)}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <option value={48000}>48000 Hz</option>
                      <option value={44100}>44100 Hz (CD)</option>
                      <option value={22050}>22050 Hz</option>
                      <option value={16000}>16000 Hz (Voice)</option>
                    </select>
                  </div>

                  {format !== 'wav' && (
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                        {t('معدل البت (kbps)', 'Audio Bitrate')}
                      </label>
                      <select
                        value={bitrateKbps}
                        onChange={(e) => setBitrateKbps(Number(e.target.value) as Mp3BitrateKbps)}
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
                      >
                        <option value={64}>64 kbps</option>
                        <option value={96}>96 kbps</option>
                        <option value={128}>128 kbps</option>
                        <option value={192}>192 kbps</option>
                        <option value={256}>256 kbps</option>
                        <option value={320}>320 kbps</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* Loudness Normalization Mode */}
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                    <Volume2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>{ui.normLabel}</span>
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'ebu-r128', label: ui.normR128 },
                        { id: 'peak', label: ui.normPeak },
                        { id: 'none', label: ui.normNone },
                      ] as Array<{ id: NormalizationMode; label: string }>
                    ).map((nm) => (
                      <button
                        key={nm.id}
                        type="button"
                        onClick={() => setNormMode(nm.id)}
                        className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors ${
                          normMode === nm.id
                            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        {nm.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mono Downmix Toggle */}
                <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={mono}
                    onChange={(e) => setMono(e.target.checked)}
                    className="h-4 w-4 accent-[var(--btn-primary)]"
                  />
                  <span>{t('تحويل إلى قناة أحادية (Mono) للبودكاست والملفات الصوتية', 'Downmix to Mono (ideal for podcasts & voice)')}</span>
                </label>

                {/* Trim range */}
                {trackMeta && (
                  <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <Scissors className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                      <span>{t('قص اختياري للمقطع (بالثواني)', 'Optional Trim (seconds)')}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                          {t('من ثانية', 'Start (s)')}
                        </label>
                        <input
                          type="number"
                          dir="ltr"
                          min={0}
                          max={Math.max(0, trackMeta.durationSec - 0.1)}
                          step={0.5}
                          value={startSec}
                          onChange={(e) => setStartSec(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono-tabular text-xs text-[var(--text-primary)]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                          {t('إلى ثانية', 'End (s)')}
                        </label>
                        <input
                          type="number"
                          dir="ltr"
                          min={0.1}
                          max={Math.ceil(trackMeta.durationSec * 10) / 10}
                          step={0.5}
                          value={endSec}
                          onChange={(e) => setEndSec(Math.min(trackMeta.durationSec, Number(e.target.value) || 0))}
                          className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono-tabular text-xs text-[var(--text-primary)]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {trackMeta && (
                  <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-secondary)]">
                    <span>{t('الحجم التقديري للناتج:', 'Estimated output size:')}</span>
                    <span dir="ltr" className="font-mono-tabular font-bold text-[var(--text-primary)]">
                      ~{formatBytes(estimatedAudioBytes)}
                    </span>
                  </div>
                )}

                {isExtracting && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span>{stageLabel}</span>
                      <span dir="ltr" className="font-mono-tabular font-bold">
                        {progress}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[var(--border-subtle)]">
                      <div
                        className="h-full rounded-full brand-gradient transition-all"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!trackMeta || isExtracting || isInspecting}
                  onClick={() => void handleExtract()}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl brand-gradient px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isExtracting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileAudio className="h-4 w-4" />}
                  <span>
                    {isExtracting
                      ? t('جاري استخراج الصوت...', 'Extracting audio...')
                      : t(`استخراج الصوت (${format.toUpperCase()})`, `Extract Audio (${format.toUpperCase()})`)}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
