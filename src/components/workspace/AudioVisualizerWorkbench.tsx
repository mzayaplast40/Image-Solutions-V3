import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import {
  Download,
  FileText,
  Image as ImageIcon,
  Mic,
  Pause,
  Play,
  Shield,
  Sliders,
  Sparkles,
  Square,
  Timer,
  Trash2,
  Upload,
  Video,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { AUDIOGRAM_STUDIO_STRINGS } from '../../i18n/audiogramStudioStrings.ts';
import {
  AUDIOGRAM_STYLE_PRESETS,
  DEFAULT_AUDIOGRAM_SETTINGS,
  applyAudiogramPreset,
  buildDemoSynthSamples,
  buildSrtFromTapTimestamps,
  computeDeterministicSpectrumFrame,
  extractWaveformPeaks,
  parseCaptionsInput,
  resolveAudiogramDimensions,
} from '../../lib/audiogramStudio/audiogramDspAndCaptions.ts';
import { exportAudiogramVideo } from '../../lib/audiogramStudio/audiogramExport.ts';
import { renderAudiogramFrame } from '../../lib/audiogramStudio/audiogramRenderer.ts';
import type {
  AudiogramAspect,
  AudiogramExportFormat,
  AudiogramExportProgress,
  AudiogramResolution,
  AudiogramExportResult,
  AudiogramFps,
  AudiogramSettings,
  DeterministicFftFrame,
  VisualizerStyle,
} from '../../lib/audiogramStudio/audiogramTypes.ts';

interface LoadedAudioState {
  name: string;
  monoPcm: Float32Array;
  sampleRate: number;
  durationSec: number;
  sourceBuffer: AudioBuffer | null;
}

function mixAudioBufferToMono(buf: AudioBuffer): Float32Array {
  const len = buf.length;
  const chCount = Math.max(1, buf.numberOfChannels);
  const out = new Float32Array(len);
  for (let c = 0; c < chCount; c++) {
    const ch = buf.getChannelData(c);
    for (let i = 0; i < len; i++) {
      out[i] += ch[i] / chCount;
    }
  }
  return out;
}

function formatClock(sec: number): string {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped - Math.floor(clamped)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function buildAnalyserSpectrumFrame(
  analyser: AnalyserNode,
  freqData: Uint8Array<ArrayBuffer>,
  timeData: Uint8Array<ArrayBuffer>
): DeterministicFftFrame {
  analyser.getByteFrequencyData(freqData);
  analyser.getByteTimeDomainData(timeData);

  const bands = 64;
  const bins = new Float32Array(bands);
  const maxIdx = freqData.length - 1;
  for (let b = 0; b < bands; b++) {
    const lo = Math.floor(Math.pow(b / bands, 1.45) * maxIdx);
    const hi = Math.max(lo + 1, Math.floor(Math.pow((b + 1) / bands, 1.45) * maxIdx));
    let peak = 0;
    for (let k = lo; k < hi && k < freqData.length; k++) {
      if (freqData[k] > peak) peak = freqData[k];
    }
    bins[b] = peak / 255;
  }

  const waveLen = 128;
  const waveform = new Float32Array(waveLen);
  for (let i = 0; i < waveLen; i++) {
    const idx = Math.min(timeData.length - 1, Math.floor((i / waveLen) * timeData.length));
    waveform[i] = (timeData[idx] - 128) / 128;
  }

  let bassSum = 0;
  for (let i = 0; i < 6; i++) bassSum += bins[i];
  const bassEnergy = Math.min(1, bassSum / 4.2);

  return { bins, waveform, bassEnergy };
}

async function decodeImageFile(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = url;
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function AudioVisualizerWorkbench() {
  const { lang } = useApp();
  const isRTL = lang === 'ar' || lang === 'ur';
  const str = AUDIOGRAM_STUDIO_STRINGS[lang] ?? AUDIOGRAM_STUDIO_STRINGS.en;

  const initialDemo = useMemo(() => {
    const sr = 48000;
    const dur = 20;
    const pcm = buildDemoSynthSamples(dur, sr);
    return {
      name: str.demoTrackName,
      monoPcm: pcm,
      sampleRate: sr,
      durationSec: dur,
      sourceBuffer: null,
    } satisfies LoadedAudioState;
  }, [str.demoTrackName]);

  const [audio, setAudio] = useState<LoadedAudioState>(initialDemo);
  const [settings, setSettings] = useState<AudiogramSettings>(() => ({
    ...DEFAULT_AUDIOGRAM_SETTINGS,
    episodeTitle: lang === 'ar' ? 'ملخص الحلقة الأسبوعية' : DEFAULT_AUDIOGRAM_SETTINGS.episodeTitle,
    showName: lang === 'ar' ? 'استوديو البودكاست' : DEFAULT_AUDIOGRAM_SETTINGS.showName,
    captionsRaw:
      lang === 'ar'
        ? 'مرحباً بكم في هذا المقطع الصوتي\nصُمم بالكامل داخل متصفحك\nبأعلى جودة ودعم كامل للعربية'
        : 'Welcome to this audiogram highlight\nRendered 100% locally in your browser\nWord-synced captions ready for Reels',
  }));

  const [coverImage, setCoverImage] = useState<HTMLImageElement | null>(null);
  const [logoImage, setLogoImage] = useState<HTMLImageElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadLocalSec, setPlayheadLocalSec] = useState(0);
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [tapSyncActive, setTapSyncActive] = useState(false);
  const [tapLines, setTapLines] = useState<string[]>([]);
  const [tapTimestamps, setTapTimestamps] = useState<number[]>([]);
  const [exportProgress, setExportProgress] = useState<AudiogramExportProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportResult, setExportResult] = useState<AudiogramExportResult | null>(null);
  const [exportVideoUrl, setExportVideoUrl] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const freqBufRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const timeBufRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const playStartCtxTimeRef = useRef<number>(0);
  const playOffsetLocalRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const micRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);

  const clipDurationSec = Math.max(1, settings.trimEndSec - settings.trimStartSec);
  const waveformPeaks = useMemo(() => extractWaveformPeaks(audio.monoPcm, 120), [audio.monoPcm]);
  const parsedCues = useMemo(
    () => parseCaptionsInput(settings.captionsRaw, clipDurationSec),
    [settings.captionsRaw, clipDurationSec]
  );

  // Clean up ObjectURL when video result changes
  useEffect(() => {
    return () => {
      if (exportVideoUrl) URL.revokeObjectURL(exportVideoUrl);
    };
  }, [exportVideoUrl]);

  const stopPlayback = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop();
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore stop error
      }
      sourceNodeRef.current = null;
    }
    if (analyserRef.current) {
      try {
        analyserRef.current.disconnect();
      } catch {
        // ignore
      }
      analyserRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  const stopMicrophoneCapture = useCallback(() => {
    if (micRecorderRef.current && micRecorderRef.current.state !== 'inactive') {
      try {
        micRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    micRecorderRef.current = null;
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((tr) => tr.stop());
      micStreamRef.current = null;
    }
    setIsRecordingMic(false);
  }, []);

  useEffect(() => {
    return () => {
      stopPlayback();
      stopMicrophoneCapture();
      if (exportAbortRef.current) {
        exportAbortRef.current.abort();
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [stopPlayback, stopMicrophoneCapture]);

  const getOrCreateAudioContext = useCallback((): AudioContext => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioContext({ sampleRate: audio.sampleRate });
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  }, [audio.sampleRate]);

  const ensureAudioBuffer = useCallback(
    (ctx: AudioContext): AudioBuffer => {
      if (audio.sourceBuffer) return audio.sourceBuffer;
      const buf = ctx.createBuffer(1, audio.monoPcm.length, audio.sampleRate);
      buf.getChannelData(0).set(audio.monoPcm);
      return buf;
    },
    [audio.monoPcm, audio.sampleRate, audio.sourceBuffer]
  );

  const drawPreviewFrame = useCallback(
    (localSec: number, fftOverride?: DeterministicFftFrame) => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dims = resolveAudiogramDimensions(settings.aspect, '720p');
      if (canvas.width !== dims.width || canvas.height !== dims.height) {
        canvas.width = dims.width;
        canvas.height = dims.height;
      }

      const absTimeSec = settings.trimStartSec + localSec;
      const frame =
        fftOverride ??
        computeDeterministicSpectrumFrame(
          audio.monoPcm,
          audio.sampleRate,
          absTimeSec,
          null,
          settings.smoothing
        );

      renderAudiogramFrame(
        ctx,
        dims.width,
        dims.height,
        frame,
        settings,
        {
          coverImage,
          logoImage,
          cues: parsedCues,
        },
        localSec,
        clipDurationSec,
        false
      );
    },
    [
      audio.monoPcm,
      audio.sampleRate,
      clipDurationSec,
      coverImage,
      logoImage,
      parsedCues,
      settings,
    ]
  );

  // Redraw static preview when stopped or settings change
  useEffect(() => {
    if (!isPlaying) {
      drawPreviewFrame(Math.min(clipDurationSec, playheadLocalSec));
    }
  }, [drawPreviewFrame, isPlaying, playheadLocalSec, clipDurationSec]);

  const startPlayback = useCallback(
    (fromLocalSec = 0) => {
      stopPlayback();
      const ctx = getOrCreateAudioContext();
      const buffer = ensureAudioBuffer(ctx);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = settings.smoothing;

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(analyser);
      analyser.connect(ctx.destination);

      const safeLocal = Math.max(0, Math.min(clipDurationSec - 0.05, fromLocalSec));
      const offsetAbs = settings.trimStartSec + safeLocal;
      const remainingDur = Math.max(0.1, clipDurationSec - safeLocal);

      freqBufRef.current = new Uint8Array(analyser.frequencyBinCount);
      timeBufRef.current = new Uint8Array(analyser.fftSize);
      analyserRef.current = analyser;
      sourceNodeRef.current = src;
      playStartCtxTimeRef.current = ctx.currentTime;
      playOffsetLocalRef.current = safeLocal;

      src.onended = () => {
        if (sourceNodeRef.current === src) {
          stopPlayback();
          setPlayheadLocalSec(0);
        }
      };

      src.start(0, offsetAbs, remainingDur);
      setIsPlaying(true);

      const tick = () => {
        if (!analyserRef.current || !freqBufRef.current || !timeBufRef.current || !audioCtxRef.current) {
          return;
        }
        const elapsed =
          playOffsetLocalRef.current + (audioCtxRef.current.currentTime - playStartCtxTimeRef.current);
        const clamped = Math.min(clipDurationSec, elapsed);
        setPlayheadLocalSec(clamped);

        const fft = buildAnalyserSpectrumFrame(
          analyserRef.current,
          freqBufRef.current,
          timeBufRef.current
        );
        drawPreviewFrame(clamped, fft);

        if (elapsed < clipDurationSec) {
          rafRef.current = requestAnimationFrame(tick);
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [
      clipDurationSec,
      drawPreviewFrame,
      ensureAudioBuffer,
      getOrCreateAudioContext,
      settings.smoothing,
      settings.trimStartSec,
      stopPlayback,
    ]
  );

  // Sync live smoothing slider to active AnalyserNode
  useEffect(() => {
    if (analyserRef.current) {
      analyserRef.current.smoothingTimeConstant = settings.smoothing;
    }
  }, [settings.smoothing]);

  const decodeUploadedAudio = useCallback(
    async (file: File) => {
      stopPlayback();
      setMicError(null);
      const ctx = getOrCreateAudioContext();
      const ab = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(ab);
      const mono = mixAudioBufferToMono(decoded);
      const dur = decoded.duration;
      setAudio({
        name: file.name,
        monoPcm: mono,
        sampleRate: decoded.sampleRate,
        durationSec: dur,
        sourceBuffer: decoded,
      });
      setSettings((prev) => ({
        ...prev,
        trimStartSec: 0,
        trimEndSec: Math.min(dur, 30),
      }));
      setPlayheadLocalSec(0);
    },
    [getOrCreateAudioContext, stopPlayback]
  );

  const handleAudioFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await decodeUploadedAudio(file);
    } catch {
      setMicError('Could not decode this audio file.');
    }
    e.target.value = '';
  };

  const handleAudioDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (file.type.startsWith('audio/')) {
      try {
        await decodeUploadedAudio(file);
      } catch {
        setMicError('Could not decode dropped audio file.');
      }
    } else if (file.type.startsWith('image/')) {
      const img = await decodeImageFile(file);
      setCoverImage(img);
    }
  };

  const handleToggleMic = async () => {
    if (isRecordingMic) {
      stopMicrophoneCapture();
      return;
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setMicError(str.micUnsupported);
      return;
    }

    stopPlayback();
    setMicError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(stream);
      micRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async () => {
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          const ab = await blob.arrayBuffer();
          const ctx = getOrCreateAudioContext();
          const decoded = await ctx.decodeAudioData(ab);
          const mono = mixAudioBufferToMono(decoded);
          setAudio({
            name: str.micTrackName,
            monoPcm: mono,
            sampleRate: decoded.sampleRate,
            durationSec: decoded.duration,
            sourceBuffer: decoded,
          });
          setSettings((prev) => ({
            ...prev,
            trimStartSec: 0,
            trimEndSec: Math.max(1, decoded.duration),
          }));
          setPlayheadLocalSec(0);
        } catch {
          setMicError(str.micUnsupported);
        } finally {
          stopMicrophoneCapture();
        }
      };

      recorder.start(150);
      setIsRecordingMic(true);
    } catch {
      setMicError(str.micDenied);
      stopMicrophoneCapture();
    }
  };

  const handleLoadDemo = () => {
    stopPlayback();
    setAudio(initialDemo);
    setSettings((prev) => ({
      ...prev,
      trimStartSec: 0,
      trimEndSec: 15,
    }));
    setPlayheadLocalSec(0);
  };

  const handleCoverUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = await decodeImageFile(file);
    setCoverImage(img);
    e.target.value = '';
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = await decodeImageFile(file);
    setLogoImage(img);
    e.target.value = '';
  };

  const handleImportCaptionsFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const txt = await file.text();
    setSettings((prev) => ({ ...prev, captionsRaw: txt }));
    e.target.value = '';
  };

  const applyClipLength = (sec: 15 | 30 | 60) => {
    const start = Math.min(settings.trimStartSec, Math.max(0, audio.durationSec - 1));
    const end = Math.min(audio.durationSec, start + sec);
    setSettings((prev) => ({
      ...prev,
      trimStartSec: start,
      trimEndSec: Math.max(start + 1, end),
    }));
    setPlayheadLocalSec(0);
  };

  const handleStartTapSync = () => {
    const rawLines = settings.captionsRaw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !/^\d+$/.test(l) && !l.includes('-->'));
    if (rawLines.length === 0) return;
    setTapLines(rawLines);
    setTapTimestamps([0]);
    setTapSyncActive(true);
    startPlayback(0);
  };

  const handleTapNextLine = () => {
    if (!tapSyncActive) return;
    const nextIdx = tapTimestamps.length;
    if (nextIdx >= tapLines.length) {
      const srt = buildSrtFromTapTimestamps(tapLines, tapTimestamps, clipDurationSec);
      setSettings((prev) => ({ ...prev, captionsRaw: srt }));
      setTapSyncActive(false);
      stopPlayback();
      return;
    }
    const stamp = Math.max(
      tapTimestamps[tapTimestamps.length - 1] + 0.25,
      playheadLocalSec
    );
    const updated = [...tapTimestamps, stamp];
    setTapTimestamps(updated);
    if (updated.length >= tapLines.length) {
      const srt = buildSrtFromTapTimestamps(tapLines, updated, clipDurationSec);
      setSettings((prev) => ({ ...prev, captionsRaw: srt }));
      setTapSyncActive(false);
      stopPlayback();
    }
  };

  const handleExportPoster = () => {
    const { width, height } = resolveAudiogramDimensions(settings.aspect, settings.exportResolution);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const absSec = settings.trimStartSec + playheadLocalSec;
    const fft = computeDeterministicSpectrumFrame(
      audio.monoPcm,
      audio.sampleRate,
      absSec,
      null,
      settings.smoothing
    );

    renderAudiogramFrame(
      ctx,
      width,
      height,
      fft,
      settings,
      {
        coverImage,
        logoImage,
        cues: parsedCues,
      },
      playheadLocalSec,
      clipDurationSec,
      true
    );

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `audiogram-poster-${settings.exportResolution}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }, 'image/png');
  };

  const handleExportVideo = async () => {
    stopPlayback();
    setExportError(null);
    setExportResult(null);
    if (exportVideoUrl) {
      URL.revokeObjectURL(exportVideoUrl);
      setExportVideoUrl(null);
    }

    const ac = new AbortController();
    exportAbortRef.current = ac;

    try {
      const res = await exportAudiogramVideo({
        monoPcm: audio.monoPcm,
        sourceSampleRate: audio.sampleRate,
        sourceBuffer: audio.sourceBuffer,
        coverImage,
        logoImage,
        settings,
        signal: ac.signal,
        onProgress: setExportProgress,
      });
      const url = URL.createObjectURL(res.blob);
      setExportResult(res);
      setExportVideoUrl(url);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setExportError(err instanceof Error ? err.message : 'Export failed');
      }
    } finally {
      setExportProgress(null);
      exportAbortRef.current = null;
    }
  };

  const handleCancelExport = () => {
    if (exportAbortRef.current) {
      exportAbortRef.current.abort();
    }
  };

  const exportResolutionOptions: AudiogramResolution[] = ['720p', '1080p'];
  const exportFpsOptions: AudiogramFps[] = [30, 60];
  const aspectOptions: AudiogramAspect[] = ['9:16', '1:1', '4:5', '16:9'];
  const vizOptions: Array<{ id: VisualizerStyle; label: string }> = [
    { id: 'bars', label: str.vizBars },
    { id: 'mirrored-bars', label: str.vizMirrored },
    { id: 'circular', label: str.vizCircular },
    { id: 'waveform', label: str.vizWaveform },
    { id: 'particles', label: str.vizParticles },
  ];

  const startPct = (settings.trimStartSec / Math.max(0.1, audio.durationSec)) * 100;
  const endPct = (settings.trimEndSec / Math.max(0.1, audio.durationSec)) * 100;
  const playheadAbsPct =
    ((settings.trimStartSec + playheadLocalSec) / Math.max(0.1, audio.durationSec)) * 100;

  return (
    <div
      dir={isRTL ? 'rtl' : 'ltr'}
      className="mx-auto w-full max-w-7xl space-y-6 text-slate-900 dark:text-slate-100"
    >
      {/* Hero Input Strip */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleAudioDrop}
        className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/75"
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              {str.badge}
            </span>
            <p className="text-sm text-slate-600 dark:text-slate-300">{str.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700">
              <Upload className="h-4 w-4" />
              <span>{str.uploadAudioBtn}</span>
              <input
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg"
                onChange={handleAudioFileChange}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={handleToggleMic}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold shadow-sm transition ${
                isRecordingMic
                  ? 'bg-rose-600 text-white hover:bg-rose-700'
                  : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
              }`}
            >
              {isRecordingMic ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              <span>{isRecordingMic ? str.stopMicBtn : str.recordMicBtn}</span>
            </button>

            <button
              type="button"
              onClick={handleLoadDemo}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{str.loadDemoBtn}</span>
            </button>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <ImageIcon className="h-3.5 w-3.5" />
              <span>{str.uploadCoverBtn}</span>
              <input type="file" accept="image/*" onChange={handleCoverUpload} className="hidden" />
            </label>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
          <span>
            {str.audioLoadedLabel}: <strong className="font-semibold">{audio.name}</strong>
          </span>
          <span dir="ltr" className="tabular-nums font-medium">
            {formatClock(audio.durationSec)} · {(audio.sampleRate / 1000).toFixed(1)} kHz
          </span>
        </div>
        {micError && (
          <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
            {micError}
          </p>
        )}
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Live Canvas Preview & Waveform Clip Picker */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/75">
            <div className="flex items-center justify-center rounded-xl bg-slate-950/90 p-3">
              <canvas
                ref={previewCanvasRef}
                className="max-h-[540px] w-auto max-w-full rounded-lg shadow-lg"
              />
            </div>

            {/* Playback & Quick Scrubber Controls */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => (isPlaying ? stopPlayback() : startPlayback(playheadLocalSec))}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                <span>{isPlaying ? str.pauseBtn : str.playBtn}</span>
              </button>

              <div dir="ltr" className="tabular-nums text-xs font-semibold text-slate-600 dark:text-slate-300">
                {formatClock(playheadLocalSec)} / {formatClock(clipDurationSec)}
              </div>

              <button
                type="button"
                onClick={handleExportPoster}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>{str.exportPosterBtn}</span>
              </button>
            </div>

            {/* Waveform Scrubber + 15s/30s/60s Highlight Picker */}
            <div className="mt-4 space-y-3 rounded-xl border border-slate-200/70 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <Timer className="h-3.5 w-3.5 text-indigo-500" />
                  {str.trimSection}
                </span>
                <div className="flex items-center gap-1.5">
                  {([15, 30, 60] as const).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => applyClipLength(sec)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-800"
                    >
                      {sec === 15 ? str.clip15 : sec === 30 ? str.clip30 : str.clip60}
                    </button>
                  ))}
                </div>
              </div>

              {/* Waveform visual bar strip */}
              <div
                dir="ltr"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  const clickedSec = ratio * audio.durationSec;
                  if (clickedSec >= settings.trimStartSec && clickedSec <= settings.trimEndSec) {
                    const local = clickedSec - settings.trimStartSec;
                    setPlayheadLocalSec(local);
                    if (isPlaying) startPlayback(local);
                  }
                }}
                className="relative flex h-14 cursor-pointer items-center gap-[2px] overflow-hidden rounded-lg bg-slate-900/90 px-1.5"
              >
                <div
                  className="pointer-events-none absolute inset-y-0 bg-indigo-500/20 border-x-2 border-indigo-400"
                  style={{ left: `${startPct}%`, width: `${Math.max(2, endPct - startPct)}%` }}
                />
                <div
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-amber-400"
                  style={{ left: `${playheadAbsPct}%` }}
                />
                {Array.from(waveformPeaks).map((pk, idx) => (
                  <div
                    key={idx}
                    className="flex-1 rounded-full bg-indigo-300/75"
                    style={{ height: `${Math.max(12, Math.round(pk * 88))}%` }}
                  />
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <div className="flex justify-between">
                    <span>{str.trimStartLabel}</span>
                    <span dir="ltr" className="tabular-nums font-semibold">
                      {formatClock(settings.trimStartSec)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, audio.durationSec - 1)}
                    step={0.1}
                    value={settings.trimStartSec}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setSettings((prev) => ({
                        ...prev,
                        trimStartSec: v,
                        trimEndSec: Math.max(v + 1, prev.trimEndSec),
                      }));
                      setPlayheadLocalSec(0);
                    }}
                    className="w-full accent-indigo-600"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between">
                    <span>{str.trimEndLabel}</span>
                    <span dir="ltr" className="tabular-nums font-semibold">
                      {formatClock(settings.trimEndSec)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={Math.min(audio.durationSec, settings.trimStartSec + 1)}
                    max={audio.durationSec}
                    step={0.1}
                    value={settings.trimEndSec}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setSettings((prev) => ({
                        ...prev,
                        trimEndSec: Math.max(prev.trimStartSec + 1, v),
                      }));
                    }}
                    className="w-full accent-indigo-600"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Captions & Manual Tap-to-Sync Card */}
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/75">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                <FileText className="h-4 w-4 text-indigo-500" />
                {str.captionsSection}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{str.importSrtBtn}</span>
                  <input
                    type="file"
                    accept=".srt,.vtt,.txt"
                    onChange={handleImportCaptionsFile}
                    className="hidden"
                  />
                </label>

                {!tapSyncActive ? (
                  <button
                    type="button"
                    onClick={handleStartTapSync}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-700 transition hover:bg-amber-500/25 dark:text-amber-300"
                  >
                    <Timer className="h-3.5 w-3.5" />
                    <span>{str.tapSyncBtn}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleTapNextLine}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
                  >
                    <span>
                      {tapTimestamps.length >= tapLines.length
                        ? str.tapFinishBtn
                        : `${str.tapNextBtn} (${tapTimestamps.length}/${tapLines.length})`}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {tapSyncActive && tapLines[tapTimestamps.length] && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">
                {str.tapProgressHint}: &ldquo;{tapLines[tapTimestamps.length]}&rdquo;
              </div>
            )}

            <textarea
              rows={4}
              value={settings.captionsRaw}
              onChange={(e) => setSettings((prev) => ({ ...prev, captionsRaw: e.target.value }))}
              placeholder={str.captionsPlaceholder}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
        </div>

        {/* Right Control Column: Presets, Visualizers, Aspects, Brand Pack, Export */}
        <div className="space-y-4 lg:col-span-5">
          {/* Style Presets */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/75">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {str.presetsSection}
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {AUDIOGRAM_STYLE_PRESETS.map((preset) => {
                const label =
                  preset.id === 'quran'
                    ? str.presetQuran
                    : preset.id === 'nasheed'
                    ? str.presetNasheed
                    : preset.id === 'podcast'
                    ? str.presetPodcast
                    : str.presetLofi;
                const active = settings.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSettings((prev) => applyAudiogramPreset(preset.id, prev))}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      active
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Aspect Ratio & Safe Zones */}
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/75">
            <h3 className="text-xs font-semibold">{str.aspectSection}</h3>
            <div className="grid grid-cols-4 gap-2">
              {aspectOptions.map((asp) => (
                <button
                  key={asp}
                  type="button"
                  dir="ltr"
                  onClick={() => setSettings((prev) => ({ ...prev, aspect: asp }))}
                  className={`rounded-xl border py-2 text-xs font-semibold transition ${
                    settings.aspect === asp
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200'
                      : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  {asp}
                </button>
              ))}
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={settings.showSafeZones}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, showSafeZones: e.target.checked }))
                }
                className="rounded accent-indigo-600"
              />
              <Shield className="h-3.5 w-3.5 text-sky-500" />
              <span>{str.safeZonesToggle}</span>
            </label>
          </div>

          {/* Visualizer & Sliders */}
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/75">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold">
              <Sliders className="h-3.5 w-3.5 text-indigo-500" />
              {str.visualizerSection}
            </h3>
            <div className="grid grid-cols-3 gap-1.5">
              {vizOptions.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() =>
                    setSettings((prev) => ({ ...prev, visualizer: v.id, presetId: 'custom' }))
                  }
                  className={`rounded-xl border px-2 py-1.5 text-xs font-semibold transition ${
                    settings.visualizer === v.id
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200'
                      : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>{str.smoothingLabel}</span>
                  <span dir="ltr" className="tabular-nums">
                    {Math.round(settings.smoothing * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.92}
                  step={0.02}
                  value={settings.smoothing}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, smoothing: Number(e.target.value) }))
                  }
                  className="w-full accent-indigo-600"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>{str.beatPulseLabel}</span>
                  <span dir="ltr" className="tabular-nums">
                    {Math.round(settings.beatPulseStrength * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.beatPulseStrength}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, beatPulseStrength: Number(e.target.value) }))
                  }
                  className="w-full accent-indigo-600"
                />
              </label>
            </div>

            {/* Color Palette */}
            <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
              {(
                [
                  ['bgHex', str.bgColorLabel],
                  ['bgSecondaryHex', str.bgSecondaryLabel],
                  ['paletteStartHex', str.paletteStartLabel],
                  ['paletteEndHex', str.paletteEndLabel],
                  ['accentHex', str.accentLabel],
                  ['textHex', str.textLabel],
                ] as const
              ).map(([field, label]) => (
                <label
                  key={field}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-2 py-1 dark:border-slate-700"
                >
                  <span className="truncate">{label}</span>
                  <input
                    type="color"
                    value={settings[field]}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        [field]: e.target.value,
                        presetId: 'custom',
                      }))
                    }
                    className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Brand Pack */}
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/75">
            <h3 className="text-xs font-semibold">{str.brandingSection}</h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span>{str.episodeTitleLabel}</span>
                <input
                  type="text"
                  value={settings.episodeTitle}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, episodeTitle: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span>{str.showNameLabel}</span>
                <input
                  type="text"
                  value={settings.showName}
                  onChange={(e) => setSettings((prev) => ({ ...prev, showName: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{str.uploadLogoBtn}</span>
                  <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                </label>
                {logoImage && (
                  <button
                    type="button"
                    onClick={() => setLogoImage(null)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-2 py-1.5 text-xs font-semibold text-rose-600 dark:border-rose-700 dark:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{str.clearLogoBtn}</span>
                  </button>
                )}
              </div>

              <label className="flex cursor-pointer items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={settings.showProgressBar}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, showProgressBar: e.target.checked }))
                  }
                  className="rounded accent-indigo-600"
                />
                <span>{str.progressBarToggle}</span>
              </label>
            </div>
          </div>

          {/* Export Panel */}
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/75">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold">
              <Video className="h-4 w-4 text-indigo-500" />
              {str.exportSection}
            </h3>

            <div className="grid grid-cols-3 gap-2 text-xs">
              {(['mp4', 'webm'] as AudiogramExportFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setSettings((prev) => ({ ...prev, exportFormat: fmt }))}
                  className={`rounded-xl border py-1.5 font-semibold transition ${
                    settings.exportFormat === fmt
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200'
                      : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  {fmt === 'mp4' ? str.formatMp4 : str.formatWebm}
                </button>
              ))}
              <select
                dir="ltr"
                value={`${settings.exportResolution}-${settings.exportFps}`}
                onChange={(e) => {
                  const [res, fps] = e.target.value.split('-');
                  setSettings((prev) => ({
                    ...prev,
                    exportResolution: res as AudiogramResolution,
                    exportFps: Number(fps) as AudiogramFps,
                  }));
                }}
                className="rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
              >
                {exportResolutionOptions.map((res) =>
                  exportFpsOptions.map((fps) => (
                    <option key={`${res}-${fps}`} value={`${res}-${fps}`}>
                      {res} · {fps}fps
                    </option>
                  ))
                )}
              </select>
            </div>

            {exportProgress ? (
              <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 dark:border-indigo-500/30 dark:bg-indigo-500/10">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>
                    {exportProgress.stage === 'audio'
                      ? str.stageAudio
                      : exportProgress.stage === 'mux'
                      ? str.stageMux
                      : str.stageFrames}
                  </span>
                  <span dir="ltr" className="tabular-nums">
                    {Math.round(exportProgress.fraction * 100)}% ({exportProgress.currentFrame}/
                    {exportProgress.totalFrames})
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full bg-indigo-600 transition-all"
                    style={{ width: `${Math.round(exportProgress.fraction * 100)}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleCancelExport}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  <XCircle className="h-4 w-4" />
                  <span>{str.cancelExportBtn}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleExportVideo}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                <Video className="h-4 w-4" />
                <span>{str.exportVideoBtn}</span>
              </button>
            )}

            {exportError && (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                {exportError}
              </p>
            )}

            {exportResult && exportVideoUrl && (
              <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                  <span>{str.exportReadyLabel}</span>
                  <span dir="ltr" className="tabular-nums">
                    {exportResult.width}×{exportResult.height} ·{' '}
                    {(exportResult.blob.size / (1024 * 1024)).toFixed(2)} MB
                  </span>
                </div>
                <video src={exportVideoUrl} controls className="max-h-52 w-full rounded-lg bg-black" />
                <a
                  href={exportVideoUrl}
                  download={`audiogram-${exportResult.width}x${exportResult.height}.${exportResult.extension}`}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                >
                  <Download className="h-4 w-4" />
                  <span>{str.downloadVideoBtn}</span>
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
