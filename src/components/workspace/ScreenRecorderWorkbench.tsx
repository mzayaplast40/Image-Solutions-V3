import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AppWindow,
  ArrowUpRight,
  Camera,
  CameraOff,
  Circle,
  Download,
  FileAudio,
  Film,
  Globe,
  Image as ImageIcon,
  Keyboard,
  Loader2,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  Move,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Share2,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { SCREEN_RECORDER_UI } from '../../i18n/screenRecorderStrings.ts';
import { SCREEN_RECORDER_PRO_UI } from '../../i18n/screenRecorderProStrings.ts';
import { extractLangPrefix } from '../../i18n/languages.ts';
import { TOOLS } from '../../registry/tools.ts';
import { getToolSeoHref } from '../../config/seo-tools-config.ts';
import { setWorkflowHandoff } from '../../lib/workflowHandoff.ts';
import { extractAudioFromMediaFile } from '../../lib/videoToAudioEngine.ts';
import {
  buildDisplayMediaConstraints,
  buildRecordingFilename,
  buildScreenshotFilename,
  captureCanvasScreenshotBlob,
  captureVideoScreenshotBlob,
  computeCanvasDimensions,
  computePipRect,
  formatClockHms,
  formatDuration,
  formatFileSize,
  formatMegabytes,
  getExportMp3Bitrate,
  getExportWavSampleRate,
  getNextPipPosition,
  getRecommendedBitrateBps,
  isScreenCaptureSupported,
  pickSupportedMimeType,
  resolveAudioMixMode,
  sanitizeCustomFilename,
  transcodeBlobWithQuality,
  type CaptureSurface,
  type CountdownOption,
  type ExportHubFormat,
  type ExportHubQuality,
  type FrameRateOption,
  type OutputFormat,
  type PipPosition,
  type PipShape,
  type PipSize,
  type RecorderStatus,
  type RecordingClip,
  type VideoQuality,
} from '../../lib/screenRecorderEngine.ts';

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  if (radius === 0) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

export function ScreenRecorderWorkbench() {
  const { lang } = useApp();
  const ui = SCREEN_RECORDER_UI[lang];
  const pro = SCREEN_RECORDER_PRO_UI[lang] || SCREEN_RECORDER_PRO_UI.en;
  const navigate = useNavigate();
  const location = useLocation();
  const langPrefix = extractLangPrefix(location.pathname);
  const toolById = useMemo(() => new Map(TOOLS.map((t) => [t.id, t])), []);

  const [supported] = useState<boolean>(() => isScreenCaptureSupported());
  const [status, setStatus] = useState<RecorderStatus>('idle');
  const [surface, setSurface] = useState<CaptureSurface>('monitor');
  const [includeMic, setIncludeMic] = useState<boolean>(true);
  const [includeSystemAudio, setIncludeSystemAudio] = useState<boolean>(true);
  const [includeWebcam, setIncludeWebcam] = useState<boolean>(false);
  const [mirrorWebcam, setMirrorWebcam] = useState<boolean>(true);
  const [pipPosition, setPipPosition] = useState<PipPosition>('bottom-right');
  const [pipSize, setPipSize] = useState<PipSize>('md');
  const [pipShape, setPipShape] = useState<PipShape>('rounded');
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('webm');
  const [quality, setQuality] = useState<VideoQuality>('1080p');
  const [fps, setFps] = useState<FrameRateOption>(30);
  const [countdownSec, setCountdownSec] = useState<CountdownOption>(3);

  const [countdownValue, setCountdownValue] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [estimatedBytes, setEstimatedBytes] = useState<number>(0);
  const [micMuted, setMicMuted] = useState<boolean>(false);
  const [systemMuted, setSystemMuted] = useState<boolean>(false);
  const [hasLiveMic, setHasLiveMic] = useState<boolean>(false);
  const [hasLiveSystemAudio, setHasLiveSystemAudio] = useState<boolean>(false);
  const [hasLiveCam, setHasLiveCam] = useState<boolean>(false);
  const [liveCamVisible, setLiveCamVisible] = useState<boolean>(false);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [notice, setNotice] = useState<{ tone: 'info' | 'warn' | 'ok'; text: string } | null>(null);
  const [clips, setClips] = useState<RecordingClip[]>([]);
  const [activeClipId, setActiveClipId] = useState<string | null>(null);

  // New Pro UX states
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState<boolean>(false);
  const [flashActive, setFlashActive] = useState<boolean>(false);
  const [exportFormat, setExportFormat] = useState<ExportHubFormat>('webm');
  const [exportQuality, setExportQuality] = useState<ExportHubQuality>('high');
  const [customFilename, setCustomFilename] = useState<string>('');
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [isSharing, setIsSharing] = useState<boolean>(false);
  const [shortcutFeedback, setShortcutFeedback] = useState<{ keys: string; label: string } | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const playbackVideoRef = useRef<HTMLVideoElement | null>(null);
  const idleWebcamVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const camVideoRef = useRef<HTMLVideoElement | null>(null);
  const shortcutsRef = useRef<HTMLDivElement | null>(null);

  const screenStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const idleCamStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const chunkBytesRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const bgIntervalRef = useRef<number | null>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef<number>(0);
  const segmentStartMsRef = useRef<number>(0);
  const activeMimeInfoRef = useRef<ReturnType<typeof pickSupportedMimeType> | null>(null);
  const activeCanvasSizeRef = useRef<{ width: number; height: number }>({ width: 1280, height: 720 });
  const discardAndRestartRef = useRef<boolean>(false);
  const shortcutToastTimerRef = useRef<number | null>(null);
  const startRecordingRef = useRef<(() => Promise<void>) | null>(null);
  const clipsRef = useRef<RecordingClip[]>([]);

  // Live refs so compositing loop always reads latest PiP settings without restarting
  const pipRef = useRef({
    pipPosition,
    pipSize,
    pipShape,
    mirrorWebcam,
    showWebcam: false,
  });
  pipRef.current = {
    pipPosition,
    pipSize,
    pipShape,
    mirrorWebcam,
    showWebcam: status === 'recording' || status === 'paused' || status === 'countdown'
      ? liveCamVisible
      : includeWebcam,
  };
  clipsRef.current = clips;

  const activeClip = clips.find((c) => c.id === activeClipId) ?? clips[0] ?? null;

  // Sync custom filename & default export format whenever active clip switches
  useEffect(() => {
    if (activeClip) {
      setCustomFilename(activeClip.filename.replace(/\.(webm|mp4)$/i, ''));
      setExportFormat(activeClip.extension);
    }
  }, [activeClip?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Close shortcuts popover on outside click
  useEffect(() => {
    if (!showShortcuts) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (shortcutsRef.current && !shortcutsRef.current.contains(ev.target as Node)) {
        setShowShortcuts(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [showShortcuts]);

  const stopTracks = (stream: MediaStream | null) => {
    if (!stream) return;
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // Ignore already-stopped track errors
      }
    });
  };

  const stopIdleWebcam = useCallback(() => {
    stopTracks(idleCamStreamRef.current);
    idleCamStreamRef.current = null;
    if (idleWebcamVideoRef.current) {
      idleWebcamVideoRef.current.srcObject = null;
    }
  }, []);

  const clearTimers = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (bgIntervalRef.current !== null) {
      window.clearInterval(bgIntervalRef.current);
      bgIntervalRef.current = null;
    }
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  const releaseCaptureResources = useCallback(() => {
    clearTimers();
    stopTracks(screenStreamRef.current);
    stopTracks(micStreamRef.current);
    stopTracks(camStreamRef.current);
    screenStreamRef.current = null;
    micStreamRef.current = null;
    camStreamRef.current = null;
    micAnalyserRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (screenVideoRef.current) screenVideoRef.current.srcObject = null;
    if (camVideoRef.current) camVideoRef.current.srcObject = null;
    setMicLevel(0);
    setMicMuted(false);
    setSystemMuted(false);
    setHasLiveMic(false);
    setHasLiveSystemAudio(false);
    setHasLiveCam(false);
    setLiveCamVisible(false);
  }, [clearTimers]);

  // Toggle live webcam preview in idle state when user enables Webcam PiP
  useEffect(() => {
    let cancelled = false;
    if (
      !includeWebcam ||
      status === 'recording' ||
      status === 'paused' ||
      status === 'countdown' ||
      status === 'preparing'
    ) {
      stopIdleWebcam();
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;

    navigator.mediaDevices
      .getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stopTracks(stream);
          return;
        }
        stopIdleWebcam();
        idleCamStreamRef.current = stream;
        if (idleWebcamVideoRef.current) {
          idleWebcamVideoRef.current.srcObject = stream;
          idleWebcamVideoRef.current.play().catch(() => undefined);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setNotice({ tone: 'warn', text: ui.webcamUnavailableNotice });
          setIncludeWebcam(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [includeWebcam, status, stopIdleWebcam, ui.webcamUnavailableNotice]);

  // Clean up all streams, timers, and object URLs on unmount
  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore teardown error
        }
      }
      if (shortcutToastTimerRef.current !== null) {
        window.clearTimeout(shortcutToastTimerRef.current);
        shortcutToastTimerRef.current = null;
      }
      releaseCaptureResources();
      stopIdleWebcam();
      clipsRef.current.forEach((clip) => URL.revokeObjectURL(clip.url));
    };
  }, [releaseCaptureResources, stopIdleWebcam]);

  const drawFrame = useCallback(() => {
    const canvas = previewCanvasRef.current;
    const screenVideo = screenVideoRef.current;
    if (!canvas || !screenVideo) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cw = canvas.width;
    const ch = canvas.height;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, cw, ch);

    if (screenVideo.readyState >= 2 && screenVideo.videoWidth > 0) {
      const svW = screenVideo.videoWidth;
      const svH = screenVideo.videoHeight;
      const scale = Math.min(cw / svW, ch / svH);
      const dw = svW * scale;
      const dh = svH * scale;
      const dx = (cw - dw) / 2;
      const dy = (ch - dh) / 2;
      ctx.drawImage(screenVideo, dx, dy, dw, dh);
    }

    const { showWebcam: showCam, pipPosition: pos, pipSize: sz, pipShape: shp, mirrorWebcam: mir } =
      pipRef.current;
    const camVideo = camVideoRef.current;
    if (showCam && camVideo && camVideo.readyState >= 2 && camVideo.videoWidth > 0) {
      const rect = computePipRect(cw, ch, camVideo.videoWidth, camVideo.videoHeight, pos, sz, shp);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = Math.max(10, Math.round(cw * 0.015));
      ctx.shadowOffsetY = 4;
      drawRoundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, rect.radius);
      ctx.fillStyle = '#111827';
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, rect.radius);
      ctx.clip();

      const vidAspect = camVideo.videoWidth / camVideo.videoHeight;
      const boxAspect = rect.w / rect.h;
      let sx = 0;
      let sy = 0;
      let sw = camVideo.videoWidth;
      let sh = camVideo.videoHeight;
      if (vidAspect > boxAspect) {
        sw = camVideo.videoHeight * boxAspect;
        sx = (camVideo.videoWidth - sw) / 2;
      } else {
        sh = camVideo.videoWidth / boxAspect;
        sy = (camVideo.videoHeight - sh) / 2;
      }

      if (mir) {
        ctx.translate(rect.x + rect.w, rect.y);
        ctx.scale(-1, 1);
        ctx.drawImage(camVideo, sx, sy, sw, sh, 0, 0, rect.w, rect.h);
      } else {
        ctx.drawImage(camVideo, sx, sy, sw, sh, rect.x, rect.y, rect.w, rect.h);
      }
      ctx.restore();

      ctx.save();
      drawRoundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, rect.radius);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = Math.max(2, Math.round(cw * 0.0025));
      ctx.stroke();
      ctx.restore();
    }
  }, []);

  const stopRecording = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
      discardAndRestartRef.current = false;
      releaseCaptureResources();
      setStatus(clipsRef.current.length > 0 ? 'stopped' : 'idle');
      return;
    }

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      if (recorder.state === 'recording') {
        accumulatedMsRef.current += Date.now() - segmentStartMsRef.current;
      }
      try {
        recorder.stop();
      } catch {
        releaseCaptureResources();
        setStatus(clipsRef.current.length > 0 ? 'stopped' : 'idle');
      }
    } else {
      releaseCaptureResources();
      setStatus(clipsRef.current.length > 0 ? 'stopped' : 'idle');
    }
  }, [releaseCaptureResources]);

  const togglePause = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    if (recorder.state === 'recording') {
      recorder.pause();
      accumulatedMsRef.current += Date.now() - segmentStartMsRef.current;
      setElapsedSec(Math.floor(accumulatedMsRef.current / 1000));
      setStatus('paused');
    } else if (recorder.state === 'paused') {
      segmentStartMsRef.current = Date.now();
      recorder.resume();
      setStatus('recording');
    }
  }, []);

  const toggleMicMute = useCallback(() => {
    const stream = micStreamRef.current;
    if (!stream || stream.getAudioTracks().length === 0) {
      if (status === 'idle' || status === 'stopped') {
        setIncludeMic((v) => !v);
      } else {
        setNotice({ tone: 'warn', text: ui.micUnavailableNotice });
      }
      return;
    }
    const nextMuted = !micMuted;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);
    if (nextMuted) setMicLevel(0);
  }, [micMuted, status, ui.micUnavailableNotice]);

  const toggleSystemAudioMute = useCallback(() => {
    const stream = screenStreamRef.current;
    const tracks = stream?.getAudioTracks() ?? [];
    if (tracks.length === 0) {
      if (status === 'idle' || status === 'stopped') {
        setIncludeSystemAudio((v) => !v);
      } else {
        setNotice({ tone: 'warn', text: pro.noSystemAudioNotice });
      }
      return;
    }
    const nextMuted = !systemMuted;
    tracks.forEach((track) => {
      track.enabled = !nextMuted;
    });
    setSystemMuted(nextMuted);
  }, [pro.noSystemAudioNotice, status, systemMuted]);

  const toggleWebcamLive = useCallback(async () => {
    // Before/after recording: toggle setup switch
    if (status !== 'recording' && status !== 'paused' && status !== 'countdown') {
      setIncludeWebcam((v) => !v);
      return;
    }

    // During recording: toggle overlay visibility instantaneously
    if (camStreamRef.current) {
      setLiveCamVisible((prev) => !prev);
      return;
    }

    // If user didn't enable webcam initially, attach it live!
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        camStreamRef.current = camStream;
        const camVideo = camVideoRef.current ?? document.createElement('video');
        camVideo.muted = true;
        camVideo.playsInline = true;
        camVideo.srcObject = camStream;
        camVideoRef.current = camVideo;
        await camVideo.play();
        setHasLiveCam(true);
        setLiveCamVisible(true);
      } catch {
        setNotice({ tone: 'warn', text: pro.noActiveCamNotice });
      }
    }
  }, [pro.noActiveCamNotice, status]);

  const handleCyclePipPosition = useCallback(() => {
    setPipPosition((prev) => getNextPipPosition(prev));
  }, []);

  const triggerFlash = useCallback(() => {
    setFlashActive(true);
    window.setTimeout(() => setFlashActive(false), 180);
  }, []);

  const handleTakeScreenshot = useCallback(async () => {
    try {
      let blob: Blob | null = null;
      if (
        (status === 'recording' || status === 'paused' || status === 'countdown') &&
        previewCanvasRef.current
      ) {
        drawFrame();
        blob = await captureCanvasScreenshotBlob(previewCanvasRef.current);
      } else if (status === 'stopped' && playbackVideoRef.current) {
        blob = await captureVideoScreenshotBlob(playbackVideoRef.current);
      } else if (idleWebcamVideoRef.current && includeWebcam) {
        blob = await captureVideoScreenshotBlob(idleWebcamVideoRef.current);
      }

      if (!blob) {
        setNotice({ tone: 'warn', text: pro.screenshotFailed });
        return;
      }

      triggerFlash();
      triggerBlobDownload(blob, buildScreenshotFilename());
      setNotice({ tone: 'ok', text: pro.screenshotSaved });
    } catch {
      setNotice({ tone: 'warn', text: pro.screenshotFailed });
    }
  }, [drawFrame, includeWebcam, pro.screenshotFailed, pro.screenshotSaved, status, triggerFlash]);

  const startCompositingAndRecorder = useCallback(() => {
    const canvas = previewCanvasRef.current;
    const screenStream = screenStreamRef.current;
    if (!canvas || !screenStream) return;

    const canvasStream = canvas.captureStream(fps);
    const composedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    const systemAudioTracks = screenStream.getAudioTracks();
    const micAudioTracks = micStreamRef.current?.getAudioTracks() ?? [];
    const mixMode = resolveAudioMixMode(systemAudioTracks.length > 0, micAudioTracks.length > 0);
    setHasLiveSystemAudio(systemAudioTracks.length > 0);
    setHasLiveMic(micAudioTracks.length > 0);

    if (mixMode === 'direct-system') {
      composedTracks.push(systemAudioTracks[0]);
    } else if (mixMode === 'direct-mic') {
      composedTracks.push(micAudioTracks[0]);
    } else if (mixMode === 'mix-both') {
      const ctx = audioCtxRef.current ?? new AudioContext();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => undefined);
      }
      const dest = ctx.createMediaStreamDestination();
      const sysSrc = ctx.createMediaStreamSource(new MediaStream([systemAudioTracks[0]]));
      const micSrc = ctx.createMediaStreamSource(new MediaStream([micAudioTracks[0]]));
      sysSrc.connect(dest);
      micSrc.connect(dest);
      dest.stream.getAudioTracks().forEach((t) => composedTracks.push(t));
    }

    const finalStream = new MediaStream(composedTracks);
    const mimeInfo = pickSupportedMimeType(outputFormat);
    activeMimeInfoRef.current = mimeInfo;
    const bitrateBps = getRecommendedBitrateBps(quality, fps);

    const recorderOptions: MediaRecorderOptions = {
      videoBitsPerSecond: bitrateBps,
    };
    if (mimeInfo.mimeType) {
      recorderOptions.mimeType = mimeInfo.mimeType;
    }

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(finalStream, recorderOptions);
    } catch {
      recorder = new MediaRecorder(finalStream);
    }

    chunksRef.current = [];
    chunkBytesRef.current = 0;
    setEstimatedBytes(0);

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
        chunkBytesRef.current += event.data.size;
      }
    };

    recorder.onstop = () => {
      const wasDiscarded = discardAndRestartRef.current;
      discardAndRestartRef.current = false;

      if (wasDiscarded) {
        chunksRef.current = [];
        chunkBytesRef.current = 0;
        setEstimatedBytes(0);
        setElapsedSec(0);
        releaseCaptureResources();
        setStatus('idle');
        if (startRecordingRef.current) {
          void startRecordingRef.current();
        }
        return;
      }

      const info = activeMimeInfoRef.current ?? {
        mimeType: 'video/webm',
        extension: 'webm' as const,
        actualFormat: 'webm' as const,
        isFallback: false,
      };
      const blobType = chunksRef.current[0]?.type || info.mimeType || 'video/webm';
      const blob = new Blob(chunksRef.current, { type: blobType });
      const actualExt: 'webm' | 'mp4' = blobType.includes('mp4') ? 'mp4' : 'webm';
      const durationSec = Math.max(1, Math.round(accumulatedMsRef.current / 1000));
      const clipId = `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const url = URL.createObjectURL(blob);

      const newClip: RecordingClip = {
        id: clipId,
        url,
        blob,
        filename: buildRecordingFilename(actualExt),
        mimeType: blobType,
        extension: actualExt,
        actualFormat: actualExt,
        durationSec,
        sizeBytes: blob.size,
        width: activeCanvasSizeRef.current.width,
        height: activeCanvasSizeRef.current.height,
        createdAt: Date.now(),
      };

      setClips((prev) => [newClip, ...prev].slice(0, 6));
      setActiveClipId(clipId);
      setEstimatedBytes(blob.size);

      if (outputFormat === 'mp4' && actualExt !== 'mp4') {
        setNotice({ tone: 'info', text: ui.mp4FallbackNotice });
      }

      releaseCaptureResources();
      setStatus('stopped');
    };

    mediaRecorderRef.current = recorder;
    accumulatedMsRef.current = 0;
    segmentStartMsRef.current = Date.now();
    setElapsedSec(0);
    recorder.start(250);
    setStatus('recording');

    const levelBuffer = new Uint8Array(64);
    timerIntervalRef.current = window.setInterval(() => {
      const r = mediaRecorderRef.current;
      if (r && r.state === 'recording') {
        const ms = accumulatedMsRef.current + (Date.now() - segmentStartMsRef.current);
        setElapsedSec(Math.floor(ms / 1000));
        const liveBytes =
          chunkBytesRef.current > 0
            ? chunkBytesRef.current
            : Math.round(((ms / 1000) * bitrateBps) / 8);
        setEstimatedBytes(liveBytes);
      } else if (r && r.state === 'paused' && chunkBytesRef.current > 0) {
        setEstimatedBytes(chunkBytesRef.current);
      }
      const analyser = micAnalyserRef.current;
      if (analyser && micStreamRef.current?.getAudioTracks().some((t) => t.enabled)) {
        analyser.getByteFrequencyData(levelBuffer);
        let sum = 0;
        for (let i = 0; i < levelBuffer.length; i++) sum += levelBuffer[i];
        setMicLevel(Math.min(100, Math.round((sum / levelBuffer.length) * 1.4)));
      } else {
        setMicLevel(0);
      }
    }, 150);
  }, [fps, outputFormat, quality, releaseCaptureResources, ui.mp4FallbackNotice]);

  const startRecording = useCallback(async () => {
    if (!supported) return;
    setNotice(null);
    setConfirmDiscardOpen(false);
    discardAndRestartRef.current = false;
    stopIdleWebcam();
    setStatus('preparing');

    try {
      const displayConstraints = buildDisplayMediaConstraints(surface, includeSystemAudio, quality, fps);
      const screenStream = await navigator.mediaDevices.getDisplayMedia(displayConstraints);
      screenStreamRef.current = screenStream;
      setHasLiveSystemAudio(screenStream.getAudioTracks().length > 0);
      setSystemMuted(false);

      const screenVideo = screenVideoRef.current ?? document.createElement('video');
      screenVideo.muted = true;
      screenVideo.playsInline = true;
      screenVideo.srcObject = screenStream;
      screenVideoRef.current = screenVideo;
      await screenVideo.play();

      const dims = computeCanvasDimensions(
        screenVideo.videoWidth || 1280,
        screenVideo.videoHeight || 720,
        quality
      );
      activeCanvasSizeRef.current = dims;
      if (previewCanvasRef.current) {
        previewCanvasRef.current.width = dims.width;
        previewCanvasRef.current.height = dims.height;
      }

      if (includeMic && navigator.mediaDevices?.getUserMedia) {
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            video: false,
          });
          micStreamRef.current = micStream;
          setHasLiveMic(true);
          setMicMuted(false);
          const ctx = new AudioContext();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(micStream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;
          source.connect(analyser);
          micAnalyserRef.current = analyser;
        } catch {
          setNotice({ tone: 'warn', text: ui.micUnavailableNotice });
        }
      }

      if (includeWebcam && navigator.mediaDevices?.getUserMedia) {
        try {
          const camStream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 640 }, height: { ideal: 480 } },
            audio: false,
          });
          camStreamRef.current = camStream;
          const camVideo = camVideoRef.current ?? document.createElement('video');
          camVideo.muted = true;
          camVideo.playsInline = true;
          camVideo.srcObject = camStream;
          camVideoRef.current = camVideo;
          await camVideo.play();
          setHasLiveCam(true);
          setLiveCamVisible(true);
        } catch {
          setNotice({ tone: 'warn', text: ui.webcamUnavailableNotice });
        }
      }

      const primaryTrack = screenStream.getVideoTracks()[0];
      if (primaryTrack) {
        primaryTrack.addEventListener('ended', () => {
          stopRecording();
        });
      }

      const loop = () => {
        drawFrame();
        rafRef.current = requestAnimationFrame(loop);
      };
      drawFrame();
      rafRef.current = requestAnimationFrame(loop);
      bgIntervalRef.current = window.setInterval(() => {
        if (document.hidden) drawFrame();
      }, Math.max(16, Math.round(1000 / Math.min(fps, 30))));

      if (countdownSec > 0) {
        let remaining = countdownSec;
        setCountdownValue(remaining);
        setStatus('countdown');
        countdownTimerRef.current = window.setInterval(() => {
          remaining -= 1;
          if (remaining <= 0) {
            if (countdownTimerRef.current !== null) {
              window.clearInterval(countdownTimerRef.current);
              countdownTimerRef.current = null;
            }
            setCountdownValue(0);
            startCompositingAndRecorder();
          } else {
            setCountdownValue(remaining);
          }
        }, 1000);
      } else {
        startCompositingAndRecorder();
      }
    } catch {
      releaseCaptureResources();
      setNotice({ tone: 'warn', text: ui.permissionCancelled });
      setStatus(clipsRef.current.length > 0 ? 'stopped' : 'idle');
    }
  }, [
    supported,
    stopIdleWebcam,
    surface,
    includeSystemAudio,
    quality,
    fps,
    includeMic,
    includeWebcam,
    countdownSec,
    drawFrame,
    startCompositingAndRecorder,
    stopRecording,
    releaseCaptureResources,
    ui.micUnavailableNotice,
    ui.webcamUnavailableNotice,
    ui.permissionCancelled,
  ]);

  startRecordingRef.current = startRecording;

  const flashShortcutBadge = useCallback((keys: string, label: string) => {
    setShortcutFeedback({ keys, label });
    if (shortcutToastTimerRef.current !== null) {
      window.clearTimeout(shortcutToastTimerRef.current);
    }
    shortcutToastTimerRef.current = window.setTimeout(() => {
      setShortcutFeedback(null);
      shortcutToastTimerRef.current = null;
    }, 1400);
  }, []);

  const handleConfirmDiscardAndRerecord = useCallback(() => {
    setConfirmDiscardOpen(false);
    if (status === 'recording' || status === 'paused') {
      discardAndRestartRef.current = true;
      stopRecording();
      return;
    }
    if (status === 'countdown') {
      stopRecording();
      void startRecording();
      return;
    }

    if (activeClip) {
      setClips((prev) => {
        const target = prev.find((c) => c.id === activeClip.id);
        if (target) URL.revokeObjectURL(target.url);
        const next = prev.filter((c) => c.id !== activeClip.id);
        setActiveClipId(next[0]?.id ?? null);
        return next;
      });
    }
    setEstimatedBytes(0);
    setElapsedSec(0);
    setStatus('idle');
    void startRecording();
  }, [activeClip, startRecording, status, stopRecording]);

  const handleDiscardClip = (clipId: string) => {
    setClips((prev) => {
      const target = prev.find((c) => c.id === clipId);
      if (target) URL.revokeObjectURL(target.url);
      const next = prev.filter((c) => c.id !== clipId);
      if (next.length === 0) {
        setActiveClipId(null);
        setStatus('idle');
      } else if (activeClipId === clipId) {
        setActiveClipId(next[0].id);
      }
      return next;
    });
  };

  // Global keyboard shortcuts (Alt+R / P / M / C / S) using physical e.code for 15-lang keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (isEditableTarget(e.target)) return;

      switch (e.code) {
        case 'KeyR':
          e.preventDefault();
          if (status === 'recording' || status === 'paused' || status === 'countdown') {
            flashShortcutBadge('Alt + R', pro.shortcutRecord);
            stopRecording();
          } else if (status === 'idle' || status === 'stopped') {
            flashShortcutBadge('Alt + R', pro.shortcutRecord);
            void startRecording();
          }
          break;
        case 'KeyP':
          e.preventDefault();
          if (status === 'recording' || status === 'paused') {
            flashShortcutBadge('Alt + P', pro.shortcutPause);
            togglePause();
          }
          break;
        case 'KeyM':
          e.preventDefault();
          flashShortcutBadge('Alt + M', pro.shortcutMic);
          toggleMicMute();
          break;
        case 'KeyC':
          e.preventDefault();
          flashShortcutBadge('Alt + C', pro.shortcutCam);
          void toggleWebcamLive();
          break;
        case 'KeyS':
          e.preventDefault();
          flashShortcutBadge('Alt + S', pro.shortcutScreenshot);
          void handleTakeScreenshot();
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    flashShortcutBadge,
    handleTakeScreenshot,
    pro.shortcutCam,
    pro.shortcutMic,
    pro.shortcutPause,
    pro.shortcutRecord,
    pro.shortcutScreenshot,
    startRecording,
    status,
    stopRecording,
    toggleMicMute,
    togglePause,
    toggleWebcamLive,
  ]);

  const handleExportActiveClip = async () => {
    if (!activeClip || isExporting) return;
    setNotice(null);
    setIsExporting(true);
    setExportProgress(5);

    try {
      const baseName = customFilename.trim() || activeClip.filename;
      if (exportFormat === 'mp3' || exportFormat === 'wav') {
        const videoFile = new File([activeClip.blob], activeClip.filename, {
          type: activeClip.mimeType || 'video/webm',
        });
        const extracted = await extractAudioFromMediaFile(videoFile, {
          format: exportFormat,
          sampleRate: getExportWavSampleRate(exportQuality),
          mp3BitrateKbps: getExportMp3Bitrate(exportQuality),
          mono: false,
          normalize: true,
          onProgress: (pct) => setExportProgress(pct),
        });
        const safeBytes = new Uint8Array(extracted.bytes);
        const audioBlob = new Blob([safeBytes.buffer], { type: extracted.mimeType });
        triggerBlobDownload(audioBlob, sanitizeCustomFilename(baseName, exportFormat));
        setNotice({ tone: 'ok', text: pro.audioExtractSuccess });
      } else {
        const result = await transcodeBlobWithQuality(
          activeClip,
          exportFormat,
          exportQuality,
          (pct) => setExportProgress(pct)
        );
        triggerBlobDownload(result.blob, sanitizeCustomFilename(baseName, result.extension));
        if (exportFormat === 'mp4' && result.isFallback) {
          setNotice({ tone: 'info', text: pro.mp4ConvertUnsupported });
        } else if (exportFormat === 'mp4') {
          setNotice({ tone: 'ok', text: pro.mp4ReadyNotice });
        }
      }
    } catch {
      setNotice({ tone: 'warn', text: pro.audioExtractEmptyError });
    } finally {
      setIsExporting(false);
      setExportProgress(0);
    }
  };

  const handleDirectShare = async () => {
    if (!activeClip || isSharing) return;
    const shareName = sanitizeCustomFilename(customFilename.trim() || activeClip.filename, activeClip.extension);
    const shareFile = new File([activeClip.blob], shareName, {
      type: activeClip.mimeType || (activeClip.extension === 'mp4' ? 'video/mp4' : 'video/webm'),
    });

    const nav = navigator as Navigator & {
      share?: (data?: ShareData) => Promise<void>;
      canShare?: (data?: ShareData) => boolean;
    };

    if (typeof nav.share !== 'function' || (typeof nav.canShare === 'function' && !nav.canShare({ files: [shareFile] }))) {
      setNotice({ tone: 'info', text: pro.shareUnsupported });
      return;
    }

    setIsSharing(true);
    try {
      await nav.share({
        title: shareName,
        files: [shareFile],
      });
      setNotice({ tone: 'ok', text: pro.shareSuccess });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setNotice({ tone: 'info', text: pro.shareUnsupported });
      }
    } finally {
      setIsSharing(false);
    }
  };

  const handleWorkflowHandoff = (targetId: 'video-trimmer-aspect-resizer' | 'video-to-audio') => {
    if (!activeClip) return;
    const targetName = sanitizeCustomFilename(customFilename.trim() || activeClip.filename, activeClip.extension);
    const videoFile = new File([activeClip.blob], targetName, {
      type: activeClip.mimeType || (activeClip.extension === 'mp4' ? 'video/mp4' : 'video/webm'),
    });
    setWorkflowHandoff(targetId, 'video', [videoFile], 'screen-audio-webcam-recorder');
    const targetTool = toolById.get(targetId);
    const href = targetTool
      ? getToolSeoHref(targetTool, langPrefix)
      : `${langPrefix ? `/${langPrefix}` : ''}/${targetId}`;
    navigate(href);
  };

  const handleDownloadClipQuick = (clip: RecordingClip) => {
    triggerBlobDownload(clip.blob, clip.filename);
  };

  const isActive = status === 'recording' || status === 'paused';
  const isBusy = isActive || status === 'countdown' || status === 'preparing';

  const statusLabel =
    status === 'recording'
      ? ui.statusRecording
      : status === 'paused'
      ? ui.statusPaused
      : status === 'countdown'
      ? `${ui.statusCountdown} ${countdownValue}…`
      : status === 'preparing'
      ? ui.statusPreparing
      : status === 'stopped'
      ? ui.statusStopped
      : ui.statusIdle;

  const camEffectiveVisible = isActive || status === 'countdown' ? liveCamVisible : includeWebcam;

  const pipPreviewCornerClass =
    pipPosition === 'top-left'
      ? 'top-3 start-3'
      : pipPosition === 'top-right'
      ? 'top-3 end-3'
      : pipPosition === 'bottom-left'
      ? 'bottom-3 start-3'
      : 'bottom-3 end-3';

  const pipPreviewSizeClass =
    pipSize === 'sm' ? 'w-24 sm:w-28' : pipSize === 'lg' ? 'w-40 sm:w-48' : 'w-32 sm:w-36';

  const pipPreviewShapeClass =
    pipShape === 'circle'
      ? 'aspect-square rounded-full'
      : pipShape === 'rounded'
      ? 'aspect-video rounded-xl'
      : 'aspect-video rounded-none';

  const shortcutsList = [
    { keys: 'Alt + R', label: pro.shortcutRecord },
    { keys: 'Alt + P', label: pro.shortcutPause },
    { keys: 'Alt + M', label: pro.shortcutMic },
    { keys: 'Alt + C', label: pro.shortcutCam },
    { keys: 'Alt + S', label: pro.shortcutScreenshot },
  ];

  const liveSizeDisplay = formatMegabytes(
    status === 'stopped' && activeClip ? activeClip.sizeBytes : estimatedBytes
  );
  const liveClockDisplay = formatClockHms(
    status === 'stopped' && activeClip ? activeClip.durationSec : elapsedSec
  );

  return (
    <div className="space-y-4">
      {/* Hidden video elements for Screen & Webcam canvas compositing */}
      <video ref={screenVideoRef} className="hidden" muted playsInline />
      <video ref={camVideoRef} className="hidden" muted playsInline />

      {/* Top Sticky Docked Control Bar */}
      <div className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3.5 py-2.5 shadow-sm backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2">
          {/* Live status pill */}
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${
              status === 'recording'
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-500'
                : status === 'paused'
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-500'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {status === 'recording' ? (
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-rose-500" />
              </span>
            ) : (
              <ShieldCheck className="h-3.5 w-3.5" />
            )}
            <span>{isBusy || status === 'stopped' ? statusLabel : ui.badgeLocal}</span>
          </span>

          {/* Exact HH:MM:SS Timer & Live MB Size */}
          {(isActive || status === 'countdown' || (status === 'stopped' && activeClip)) && (
            <div className="flex items-center gap-1.5">
              <span
                className="font-mono-tabular rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)]"
                title={ui.durationLabel}
              >
                {liveClockDisplay}
              </span>
              <span
                className="font-mono-tabular rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 text-xs font-semibold text-[var(--text-secondary)]"
                title={pro.estimatedSizeLabel}
              >
                {liveSizeDisplay}
              </span>
            </div>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Shortcuts Popover Badge */}
          <div className="relative" ref={shortcutsRef}>
            <button
              type="button"
              onClick={() => setShowShortcuts((v) => !v)}
              aria-expanded={showShortcuts}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[var(--btn-primary)] hover:text-[var(--text-primary)]"
              title={pro.shortcutsTitle}
            >
              <Keyboard className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{pro.shortcutsBtn}</span>
            </button>

            {showShortcuts && (
              <div className="absolute end-0 top-full z-40 mt-2 w-72 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-xl">
                <div className="flex items-center justify-between gap-2 pb-2">
                  <h4 className="text-xs font-bold text-[var(--text-primary)]">{pro.shortcutsTitle}</h4>
                  <button
                    type="button"
                    onClick={() => setShowShortcuts(false)}
                    className="rounded-md p-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                    aria-label="Close"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <ul className="space-y-1.5">
                  {shortcutsList.map((item) => (
                    <li
                      key={item.keys}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-page)] px-2.5 py-1.5 text-xs"
                    >
                      <span className="text-[var(--text-secondary)]">{item.label}</span>
                      <kbd
                        dir="ltr"
                        className="shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--text-primary)]"
                      >
                        {item.keys}
                      </kbd>
                    </li>
                  ))}
                </ul>
                <p className="mt-2.5 text-[11px] leading-snug text-[var(--text-secondary)]">
                  {pro.shortcutsHint}
                </p>
              </div>
            )}
          </div>

          {!isBusy ? (
            <>
              <button
                type="button"
                disabled={!supported}
                onClick={() => void startRecording()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
              >
                <Circle className="h-3 w-3 fill-current" />
                <span>{status === 'stopped' ? ui.newRecording : ui.startRecording}</span>
              </button>
              {activeClip && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleTakeScreenshot()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--btn-primary)]"
                    title="Alt + S"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">{pro.takeScreenshot}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDiscardOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-rose-500/40 hover:text-rose-500"
                    title={pro.discardRerecord}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span className="hidden lg:inline">{pro.discardRerecord}</span>
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              {isActive && (
                <>
                  <button
                    type="button"
                    onClick={toggleMicMute}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                      micMuted || !hasLiveMic
                        ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                        : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    }`}
                    title="Alt + M"
                  >
                    {micMuted || !hasLiveMic ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    <span className="hidden xl:inline">{micMuted ? ui.unmuteMic : ui.muteMic}</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleSystemAudioMute}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                      systemMuted || !hasLiveSystemAudio
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    }`}
                    title={systemMuted ? pro.unmuteSystemAudio : pro.muteSystemAudio}
                  >
                    {systemMuted || !hasLiveSystemAudio ? (
                      <VolumeX className="h-3.5 w-3.5" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                    <span className="hidden xl:inline">
                      {systemMuted ? pro.unmuteSystemAudio : pro.muteSystemAudio}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleWebcamLive()}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                      camEffectiveVisible && hasLiveCam
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                    title="Alt + C"
                  >
                    {camEffectiveVisible && hasLiveCam ? (
                      <Camera className="h-3.5 w-3.5" />
                    ) : (
                      <CameraOff className="h-3.5 w-3.5" />
                    )}
                    <span className="hidden xl:inline">
                      {camEffectiveVisible && hasLiveCam ? pro.hideWebcam : pro.showWebcam}
                    </span>
                  </button>

                  {camEffectiveVisible && hasLiveCam && (
                    <button
                      type="button"
                      onClick={handleCyclePipPosition}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--btn-primary)]"
                      title={pro.cyclePipPos}
                    >
                      <Move className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleTakeScreenshot()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--btn-primary)]"
                    title="Alt + S"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={togglePause}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                      status === 'paused'
                        ? 'border-amber-500/50 bg-amber-500 text-white hover:bg-amber-600'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--btn-primary)]'
                    }`}
                    title="Alt + P"
                  >
                    {status === 'paused' ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    <span className="hidden sm:inline">{status === 'paused' ? ui.resume : ui.pause}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmDiscardOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-rose-500/40 hover:text-rose-500"
                    title={pro.discardRerecord}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-rose-700"
                title="Alt + R"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>{ui.stopAndPreview}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Inline Discard & Re-record Confirmation Banner (zero window.confirm) */}
      {confirmDiscardOpen && (
        <div
          role="alertdialog"
          aria-modal="false"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm"
        >
          <div>
            <p className="font-bold text-rose-600 dark:text-rose-400">{pro.confirmDiscardTitle}</p>
            <p className="text-xs text-[var(--text-secondary)]">{pro.confirmDiscardDesc}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDiscardOpen(false)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              {pro.confirmDiscardCancel}
            </button>
            <button
              type="button"
              onClick={handleConfirmDiscardAndRerecord}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{pro.confirmDiscardYes}</span>
            </button>
          </div>
        </div>
      )}

      {/* Inline Notice */}
      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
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
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Unsupported browser fallback */}
      {!supported && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-5 text-sm text-rose-700 dark:text-rose-300">
          <p className="font-bold">{ui.unsupportedTitle}</p>
          <p className="mt-1 opacity-90">{ui.unsupportedDesc}</p>
        </div>
      )}

      {/* Desktop Split View Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Controls Column */}
        <aside className="space-y-4 lg:col-span-4">
          {/* Capture Source Card */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">{ui.sourceHeading}</h3>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[
                { id: 'monitor' as const, label: ui.surfaceMonitor, Icon: Monitor },
                { id: 'window' as const, label: ui.surfaceWindow, Icon: AppWindow },
                { id: 'browser' as const, label: ui.surfaceBrowser, Icon: Globe },
              ].map(({ id, label, Icon }) => {
                const selected = surface === id;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={isBusy}
                    onClick={() => setSurface(id)}
                    className={`flex flex-col items-center gap-1.5 rounded-lg border px-2 py-2.5 text-center text-xs font-semibold transition disabled:opacity-50 ${
                      selected
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="leading-tight">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Audio & Webcam PiP Card */}
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">{ui.audioWebcamHeading}</h3>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => setIncludeMic((v) => !v)}
              className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${
                includeMic
                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                {includeMic ? (
                  <Mic className="h-4 w-4 text-[var(--accent-text)]" />
                ) : (
                  <MicOff className="h-4 w-4" />
                )}
                <span>{ui.micLabel}</span>
              </span>
              <span className="text-xs font-bold">{includeMic ? 'ON' : 'OFF'}</span>
            </button>

            {includeMic && isActive && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                  <span>{ui.micLevelLabel}</span>
                  <span className="font-mono-tabular">{micMuted ? '0%' : `${micLevel}%`}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-100"
                    style={{ width: `${micMuted ? 0 : micLevel}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={() => setIncludeSystemAudio((v) => !v)}
              className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${
                includeSystemAudio
                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                {includeSystemAudio ? (
                  <Volume2 className="h-4 w-4 text-[var(--accent-text)]" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
                <span>{ui.systemAudioLabel}</span>
              </span>
              <span className="text-xs font-bold">{includeSystemAudio ? 'ON' : 'OFF'}</span>
            </button>

            {includeSystemAudio && (
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{ui.tabAudioTip}</p>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={() => setIncludeWebcam((v) => !v)}
              className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${
                includeWebcam
                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                {includeWebcam ? (
                  <Camera className="h-4 w-4 text-[var(--accent-text)]" />
                ) : (
                  <CameraOff className="h-4 w-4" />
                )}
                <span>{ui.webcamPipLabel}</span>
              </span>
              <span className="text-xs font-bold">{includeWebcam ? 'ON' : 'OFF'}</span>
            </button>

            {(includeWebcam || hasLiveCam) && (
              <div className="space-y-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                <div>
                  <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {ui.pipPositionLabel}
                  </span>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    {(
                      [
                        ['top-left', ui.posTopLeft],
                        ['top-right', ui.posTopRight],
                        ['bottom-left', ui.posBottomLeft],
                        ['bottom-right', ui.posBottomRight],
                      ] as const
                    ).map(([posId, label]) => (
                      <button
                        key={posId}
                        type="button"
                        onClick={() => setPipPosition(posId)}
                        className={`rounded-md border px-2 py-1.5 text-[11px] font-semibold transition ${
                          pipPosition === posId
                            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {ui.pipSizeLabel}
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['sm', ui.sizeSm],
                        ['md', ui.sizeMd],
                        ['lg', ui.sizeLg],
                      ] as const
                    ).map(([sId, label]) => (
                      <button
                        key={sId}
                        type="button"
                        onClick={() => setPipSize(sId)}
                        className={`rounded-md border px-2 py-1.5 text-[11px] font-semibold transition ${
                          pipSize === sId
                            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {ui.pipShapeLabel}
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['circle', ui.shapeCircle],
                        ['rounded', ui.shapeRounded],
                        ['rect', ui.shapeRect],
                      ] as const
                    ).map(([shId, label]) => (
                      <button
                        key={shId}
                        type="button"
                        onClick={() => setPipShape(shId)}
                        className={`rounded-md border px-2 py-1.5 text-[11px] font-semibold transition ${
                          pipShape === shId
                            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between pt-1 text-xs font-semibold text-[var(--text-primary)]">
                  <span>{ui.mirrorWebcamLabel}</span>
                  <input
                    type="checkbox"
                    checked={mirrorWebcam}
                    onChange={(e) => setMirrorWebcam(e.target.checked)}
                    className="h-4 w-4 accent-[var(--btn-primary)]"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Quality & Export Settings */}
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">{ui.exportSettingsHeading}</h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                  {ui.formatLabel}
                </span>
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  {(['webm', 'mp4'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      disabled={isBusy}
                      onClick={() => setOutputFormat(fmt)}
                      className={`rounded-md border px-2 py-1.5 text-xs font-bold uppercase transition disabled:opacity-50 ${
                        outputFormat === fmt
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
                <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                  {ui.fpsLabel}
                </span>
                <div className="mt-1 grid grid-cols-3 gap-1">
                  {([24, 30, 60] as const).map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      disabled={isBusy}
                      onClick={() => setFps(rate)}
                      className={`rounded-md border px-1 py-1.5 font-mono-tabular text-xs font-bold transition disabled:opacity-50 ${
                        fps === rate
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {rate}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                {ui.qualityLabel}
              </span>
              <div className="mt-1 grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['720p', '720p HD'],
                    ['1080p', '1080p FHD'],
                    ['source', pro.qualitySource],
                  ] as const
                ).map(([qId, label]) => (
                  <button
                    key={qId}
                    type="button"
                    disabled={isBusy}
                    onClick={() => setQuality(qId)}
                    className={`rounded-md border px-2 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                      quality === qId
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                {ui.countdownLabel}
              </span>
              <div className="mt-1 grid grid-cols-3 gap-1.5">
                {(
                  [
                    [0, ui.countdownOff],
                    [3, '3s'],
                    [5, '5s'],
                  ] as const
                ).map(([sec, label]) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={isBusy}
                    onClick={() => setCountdownSec(sec)}
                    className={`rounded-md border px-2 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                      countdownSec === sec
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Privacy Guarantee */}
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            <span>{ui.privacyNote}</span>
          </div>
        </aside>

        {/* Preview & Playback Stage Column */}
        <section className="space-y-4 lg:col-span-8">
          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {/* Stage Canvas / Playback */}
            <div className="relative aspect-video w-full overflow-hidden bg-zinc-950">
              {/* Screenshot camera flash effect */}
              {flashActive && (
                <div className="pointer-events-none absolute inset-0 z-30 bg-white/80 transition-opacity duration-150" />
              )}

              {/* Live keyboard shortcut feedback badge */}
              {shortcutFeedback && (
                <div
                  aria-live="polite"
                  className="pointer-events-none absolute start-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-white/20 bg-zinc-950/85 px-3 py-1.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md rtl:translate-x-1/2"
                >
                  <kbd
                    dir="ltr"
                    className="rounded border border-white/25 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold"
                  >
                    {shortcutFeedback.keys}
                  </kbd>
                  <span>{shortcutFeedback.label}</span>
                </div>
              )}

              {/* Live Compositing Canvas */}
              <canvas
                ref={previewCanvasRef}
                width={1280}
                height={720}
                className={`h-full w-full object-contain ${
                  status === 'countdown' || status === 'recording' || status === 'paused'
                    ? 'block'
                    : 'hidden'
                }`}
              />

              {/* Countdown Overlay */}
              {status === 'countdown' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 text-white backdrop-blur-sm">
                  <span className="text-sm font-semibold opacity-90">{ui.statusCountdown}</span>
                  <span className="mt-2 font-mono-tabular text-7xl font-black tracking-tight">
                    {countdownValue}
                  </span>
                </div>
              )}

              {/* Idle / Preparing Live Readiness Stage */}
              {(status === 'idle' || status === 'preparing') && (
                <div className="relative flex h-full w-full flex-col items-center justify-center p-6 text-center text-zinc-200">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/15 bg-white/5">
                    <Film className="h-8 w-8 text-rose-400" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-white">{ui.stageIdleTitle}</h3>
                  <p className="mt-2 max-w-md text-xs leading-relaxed text-zinc-400 sm:text-sm">
                    {ui.stageIdleDesc}
                  </p>
                  {includeWebcam && (
                    <p className="mt-3 text-[11px] text-zinc-400">{ui.previewHint}</p>
                  )}

                  {includeWebcam && (
                    <div
                      className={`pointer-events-none absolute overflow-hidden border-2 border-white/80 bg-zinc-900 shadow-2xl ${pipPreviewCornerClass} ${pipPreviewSizeClass} ${pipPreviewShapeClass}`}
                    >
                      <video
                        ref={idleWebcamVideoRef}
                        muted
                        playsInline
                        autoPlay
                        className={`h-full w-full object-cover ${mirrorWebcam ? '-scale-x-100' : ''}`}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Instant Playback Stage */}
              {status === 'stopped' && activeClip && (
                <video
                  ref={playbackVideoRef}
                  key={activeClip.id}
                  src={activeClip.url}
                  controls
                  playsInline
                  className="h-full w-full bg-black object-contain"
                />
              )}
            </div>

            {/* Bottom Floating / Docked Control Bar beneath the stage */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/95 px-3.5 py-2.5 backdrop-blur-sm">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex h-2.5 w-2.5 rounded-full ${
                    status === 'recording'
                      ? 'animate-pulse bg-rose-500'
                      : status === 'paused'
                      ? 'bg-amber-500'
                      : status === 'stopped'
                      ? 'bg-emerald-500'
                      : 'bg-zinc-400'
                  }`}
                />
                <span className="font-mono-tabular text-xs font-bold text-[var(--text-primary)]">
                  {liveClockDisplay}
                </span>
                <span className="text-[11px] text-[var(--text-secondary)]">·</span>
                <span className="font-mono-tabular text-xs font-semibold text-[var(--text-secondary)]">
                  {liveSizeDisplay}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {!isBusy ? (
                  <>
                    <button
                      type="button"
                      disabled={!supported}
                      onClick={() => void startRecording()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-rose-700 disabled:opacity-50"
                    >
                      <Circle className="h-2.5 w-2.5 fill-current" />
                      <span>{status === 'stopped' ? ui.newRecording : ui.startRecording}</span>
                    </button>
                    {activeClip && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleTakeScreenshot()}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--btn-primary)]"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          <span>{pro.takeScreenshot}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDiscardOpen(true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-rose-500/40 hover:text-rose-500"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>{pro.discardRerecord}</span>
                        </button>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={toggleMicMute}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                        micMuted || !hasLiveMic
                          ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                          : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      }`}
                      title="Alt + M"
                    >
                      {micMuted || !hasLiveMic ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    </button>

                    <button
                      type="button"
                      onClick={toggleSystemAudioMute}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                        systemMuted || !hasLiveSystemAudio
                          ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                      }`}
                      title={systemMuted ? pro.unmuteSystemAudio : pro.muteSystemAudio}
                    >
                      {systemMuted || !hasLiveSystemAudio ? (
                        <VolumeX className="h-3.5 w-3.5" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => void toggleWebcamLive()}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                        camEffectiveVisible && hasLiveCam
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                      }`}
                      title="Alt + C"
                    >
                      {camEffectiveVisible && hasLiveCam ? (
                        <Camera className="h-3.5 w-3.5" />
                      ) : (
                        <CameraOff className="h-3.5 w-3.5" />
                      )}
                    </button>

                    {camEffectiveVisible && hasLiveCam && (
                      <button
                        type="button"
                        onClick={handleCyclePipPosition}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--btn-primary)]"
                        title={pro.cyclePipPos}
                      >
                        <Move className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleTakeScreenshot()}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--btn-primary)]"
                      title="Alt + S"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{pro.takeScreenshot}</span>
                    </button>

                    {isActive && (
                      <>
                        <button
                          type="button"
                          onClick={togglePause}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                            status === 'paused'
                              ? 'border-amber-500/50 bg-amber-500 text-white hover:bg-amber-600'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                          }`}
                          title="Alt + P"
                        >
                          {status === 'paused' ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                          <span className="hidden sm:inline">{status === 'paused' ? ui.resume : ui.pause}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDiscardOpen(true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-rose-500/40 hover:text-rose-500"
                          title={pro.discardRerecord}
                          aria-label={pro.discardRerecord}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={stopRecording}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-rose-700"
                      title="Alt + R"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" />
                      <span>{ui.stopAndPreview}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Smart Export, Save & Share Hub (after stopping & previewing) */}
            {status === 'stopped' && activeClip && (
              <div className="space-y-4 border-t border-[var(--border-subtle)] p-4">
                {/* Clip Metadata Summary */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                      <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
                      <span>{pro.exportHubTitle}</span>
                    </h4>
                    <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-[var(--text-secondary)]">
                      <span>
                        {ui.durationLabel}:{' '}
                        <strong className="font-mono-tabular text-[var(--text-primary)]">
                          {formatClockHms(activeClip.durationSec)}
                        </strong>
                      </span>
                      <span>
                        {ui.sizeLabel}:{' '}
                        <strong className="font-mono-tabular text-[var(--text-primary)]">
                          {formatFileSize(activeClip.sizeBytes)}
                        </strong>
                      </span>
                      <span>
                        {ui.resolutionLabel}:{' '}
                        <strong className="font-mono-tabular text-[var(--text-primary)]">
                          {activeClip.width}×{activeClip.height}
                        </strong>
                      </span>
                      <span>
                        {ui.formatStatLabel}:{' '}
                        <strong className="uppercase text-[var(--text-primary)]">
                          {activeClip.extension}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setConfirmDiscardOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-rose-500/40 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{pro.discardRerecord}</span>
                  </button>
                </div>

                {/* Format + Quality + Filename Grid */}
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 md:grid-cols-12">
                  {/* Export Format Selector */}
                  <div className="md:col-span-5">
                    <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                      {pro.exportFormatLabel}
                    </span>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'webm' as const, label: pro.exportWebmOpt, Icon: Film },
                          { id: 'mp4' as const, label: pro.exportMp4Opt, Icon: Film },
                          { id: 'mp3' as const, label: pro.exportMp3Opt, Icon: FileAudio },
                          { id: 'wav' as const, label: pro.exportWavOpt, Icon: FileAudio },
                        ]
                      ).map(({ id, label, Icon }) => {
                        const selected = exportFormat === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            disabled={isExporting}
                            onClick={() => setExportFormat(id)}
                            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-start text-[11px] font-bold transition disabled:opacity-50 ${
                              selected
                                ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quality Selector */}
                  <div className="md:col-span-3">
                    <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                      {pro.exportQualityLabel}
                    </span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1 md:grid-cols-1 md:gap-1.5">
                      {(
                        [
                          [
                            'high',
                            pro.qualityHigh,
                            exportFormat === 'mp3'
                              ? '256k'
                              : exportFormat === 'wav'
                              ? '48kHz'
                              : '100%',
                          ],
                          [
                            'balanced',
                            pro.qualityBalanced,
                            exportFormat === 'mp3'
                              ? '128k'
                              : exportFormat === 'wav'
                              ? '44.1kHz'
                              : '3.2M',
                          ],
                          [
                            'compact',
                            pro.qualityCompact,
                            exportFormat === 'mp3'
                              ? '96k'
                              : exportFormat === 'wav'
                              ? '22kHz'
                              : '1.8M',
                          ],
                        ] as const
                      ).map(([qId, label, spec]) => (
                        <button
                          key={qId}
                          type="button"
                          disabled={isExporting}
                          onClick={() => setExportQuality(qId)}
                          className={`flex items-center justify-between gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition disabled:opacity-50 ${
                            exportQuality === qId
                              ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                          }`}
                        >
                          <span className="truncate">{label}</span>
                          <span dir="ltr" className="hidden font-mono text-[10px] opacity-75 md:inline">
                            {spec}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Custom Filename Input + Primary Buttons */}
                  <div className="flex flex-col justify-between gap-2.5 md:col-span-4">
                    <label className="block">
                      <span className="block text-[11px] font-bold text-[var(--text-secondary)]">
                        {pro.customNameLabel}
                      </span>
                      <div className="mt-1.5 flex items-center overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] focus-within:border-[var(--btn-primary)]">
                        <input
                          type="text"
                          value={customFilename}
                          onChange={(e) => setCustomFilename(e.target.value)}
                          placeholder={pro.customNamePlaceholder}
                          className="min-w-0 flex-1 bg-transparent px-2.5 py-2 text-xs text-[var(--text-primary)] outline-none"
                        />
                        <span className="border-s border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-2 font-mono text-[11px] font-bold uppercase text-[var(--text-secondary)]">
                          .{exportFormat}
                        </span>
                      </div>
                    </label>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isExporting}
                        onClick={() => void handleExportActiveClip()}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--btn-primary)] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--btn-primary-hover)] disabled:opacity-60"
                      >
                        {isExporting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        <span>{isExporting ? `${exportProgress}%` : pro.exportActionBtn}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isSharing || isExporting}
                        onClick={() => void handleDirectShare()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] transition hover:border-[var(--btn-primary)] disabled:opacity-60"
                        title={pro.shareBtn}
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{pro.shareBtn}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Progress Bar during MP4 transcode / MP3-WAV extraction */}
                {isExporting && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                      <span>{pro.exportingProgress}</span>
                      <span className="font-mono-tabular">{exportProgress}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                      <div
                        className="h-full rounded-full bg-[var(--btn-primary)] transition-all duration-150"
                        style={{ width: `${exportProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Continue Editing Workflow Handoff Bar */}
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/80 px-3.5 py-2.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--accent-text)]">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{pro.continueEditingLabel}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleWorkflowHandoff('video-trimmer-aspect-resizer')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--btn-primary)] hover:bg-[var(--purple-panel)]"
                  >
                    <Scissors className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>{pro.handoffTrimmer}</span>
                    <ArrowUpRight className="h-3 w-3 opacity-70" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleWorkflowHandoff('video-to-audio')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--btn-primary)] hover:bg-[var(--purple-panel)]"
                  >
                    <Minimize2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>{pro.handoffCompressor}</span>
                    <ArrowUpRight className="h-3 w-3 opacity-70" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Multi-Take Session Recordings */}
          {clips.length > 1 && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <h4 className="text-sm font-bold text-[var(--text-primary)]">{ui.takesHeading}</h4>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {clips.map((clip, idx) => {
                  const isCurrent = activeClip?.id === clip.id;
                  return (
                    <div
                      key={clip.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition ${
                        isCurrent
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveClipId(clip.id);
                          setStatus('stopped');
                        }}
                        className="min-w-0 flex-1 text-start"
                      >
                        <p className="truncate font-bold text-[var(--text-primary)]">
                          {ui.takeLabel(clips.length - idx)} · {clip.extension.toUpperCase()}
                        </p>
                        <p className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                          {formatDuration(clip.durationSec)} · {formatFileSize(clip.sizeBytes)}
                        </p>
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDownloadClipQuick(clip)}
                          aria-label={ui.download}
                          className="rounded-md p-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDiscardClip(clip.id)}
                          aria-label={ui.discardClip}
                          className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
