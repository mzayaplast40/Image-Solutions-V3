import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Link2,
  Loader2,
  Play,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { formatBytes } from '../../lib/imageEngine.ts';
import { consumeWorkflowHandoff } from '../../lib/workflowHandoff.ts';
import { WorkflowHandoffBar } from './WorkflowHandoffBar.tsx';
import {
  VIDEO_DATA_URI_MAX_BYTES,
  buildHtml5VideoEmbed,
  buildSelfContainedVideoHtmlPage,
  captureVideoPosterFrame,
  createDemoSampleVideoFile,
  formatVideoDuration,
  normalizeVideoMimeType,
  readBlobAsDataUri,
  type CapturedPosterResult,
  type VideoEmbedWidthMode,
} from '../../lib/videoToUrlEngine.ts';

type VideoSnippetTab = 'html5' | 'blobUrl' | 'dataUri' | 'htmlPage';
type EmbedSourceKind = 'blob' | 'dataUri';

export function VideoToUrlWorkbench() {
  const { t, pendingDroppedFile, setPendingDroppedFile } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [videoMime, setVideoMime] = useState<string>('video/mp4');
  const [durationSec, setDurationSec] = useState<number>(0);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  // Data URI (< 5 MB)
  const [videoDataUri, setVideoDataUri] = useState<string | null>(null);
  const [isEncodingDataUri, setIsEncodingDataUri] = useState(false);

  // Poster frame capture
  const [posterFormat, setPosterFormat] = useState<'webp' | 'jpeg'>('webp');
  const [posterQuality, setPosterQuality] = useState<number>(82);
  const [capturedPoster, setCapturedPoster] = useState<CapturedPosterResult | null>(null);
  const [includePosterInEmbed, setIncludePosterInEmbed] = useState(true);
  const [isCapturingPoster, setIsCapturingPoster] = useState(false);

  // Embed HTML5 options
  const [embedSourceKind, setEmbedSourceKind] = useState<EmbedSourceKind>('blob');
  const [widthMode, setWidthMode] = useState<VideoEmbedWidthMode>('responsive');
  const [controls, setControls] = useState(true);
  const [autoplay, setAutoplay] = useState(false);
  const [loop, setLoop] = useState(false);
  const [muted, setMuted] = useState(false);
  const [playsinline, setPlaysinline] = useState(true);
  const [preload, setPreload] = useState<'metadata' | 'auto' | 'none'>('metadata');

  // Output UI state
  const [snippetTab, setSnippetTab] = useState<VideoSnippetTab>('html5');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isGeneratingSample, setIsGeneratingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, []);

  const copyText = useCallback((value: string, key: string) => {
    navigator.clipboard.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
  }, []);

  const loadVideoFile = useCallback(
    async (file: File) => {
      setErrorMsg(null);
      const isVideo =
        file.type.startsWith('video/') ||
        /\.(mp4|webm|mov|m4v|ogv|ogg)$/i.test(file.name);
      if (!isVideo) {
        setErrorMsg(
          t(
            'يرجى اختيار ملف فيديو صالح بصيغة MP4 أو WebM أو MOV أو OGV.',
            'Please choose a valid video file (MP4, WebM, MOV, M4V, or OGV).'
          )
        );
        return;
      }

      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }

      const nextUrl = URL.createObjectURL(file);
      blobUrlRef.current = nextUrl;

      const resolvedMime = normalizeVideoMimeType(file.type, file.name);
      setVideoFile(file);
      setBlobUrl(nextUrl);
      setVideoMime(resolvedMime);
      setDurationSec(0);
      setCurrentTimeSec(0);
      setNaturalSize({ w: 0, h: 0 });
      setCapturedPoster(null);
      setVideoDataUri(null);
      setEmbedSourceKind('blob');
    },
    [t]
  );

  // Consume workflow handoff or pending drop
  useEffect(() => {
    const handoff = consumeWorkflowHandoff('video', 'video-to-url');
    if (handoff?.files[0]) {
      void loadVideoFile(handoff.files[0]);
      return;
    }
    if (pendingDroppedFile && pendingDroppedFile.type.startsWith('video/')) {
      const incoming = pendingDroppedFile;
      setPendingDroppedFile(null);
      void loadVideoFile(incoming);
    }
  }, [loadVideoFile, pendingDroppedFile, setPendingDroppedFile]);

  const isUnderDataUriLimit = Boolean(
    videoFile && videoFile.size < VIDEO_DATA_URI_MAX_BYTES
  );

  const handleGenerateDataUri = useCallback(async () => {
    if (!videoFile) return;
    if (videoFile.size >= VIDEO_DATA_URI_MAX_BYTES) {
      setErrorMsg(
        t(
          'حجم الفيديو يبلغ 5 ميجابايت أو أكثر — رابط Data URI متاح فقط للمقاطع الأصغر من 5 MB لحماية أداء المتصفح.',
          'Video is 5 MB or larger — Data URI encoding is enabled only for clips under 5 MB to keep your browser responsive.'
        )
      );
      return;
    }
    setErrorMsg(null);
    setIsEncodingDataUri(true);
    try {
      const uri = await readBlobAsDataUri(videoFile);
      setVideoDataUri(uri);
    } catch {
      setErrorMsg(
        t('تعذر ترميز الفيديو إلى Data URI.', 'Failed to encode video as Data URI.')
      );
    } finally {
      setIsEncodingDataUri(false);
    }
  }, [t, videoFile]);

  const handleLoadSampleVideo = useCallback(async () => {
    setErrorMsg(null);
    setIsGeneratingSample(true);
    try {
      const sampleFile = await createDemoSampleVideoFile();
      await loadVideoFile(sampleFile);
    } catch {
      setErrorMsg(
        t(
          'تعذر إنشاء فيديو العينة التفاعلي في هذا المتصفح. يمكنك رفع أي ملف MP4/WebM مباشرة.',
          'Could not generate the interactive demo video in this browser. Upload any MP4/WebM file instead.'
        )
      );
    } finally {
      setIsGeneratingSample(false);
    }
  }, [loadVideoFile, t]);

  const handleCapturePoster = useCallback(async () => {
    const vid = videoRef.current;
    if (!vid) return;
    setErrorMsg(null);
    setIsCapturingPoster(true);
    try {
      const res = await captureVideoPosterFrame(vid, posterFormat, posterQuality);
      setCapturedPoster(res);
      setIncludePosterInEmbed(true);
    } catch {
      setErrorMsg(
        t(
          'تعذر التقاط إطار الغلاف. شغّل الفيديو أو حرّك شريط التقدم أولاً ثم أعد المحاولة.',
          'Failed to capture poster frame. Seek or play the video briefly and try again.'
        )
      );
    } finally {
      setIsCapturingPoster(false);
    }
  }, [posterFormat, posterQuality, t]);

  const downloadPosterFile = useCallback(() => {
    if (!capturedPoster) return;
    const url = URL.createObjectURL(capturedPoster.blob);
    const a = document.createElement('a');
    const base = (videoFile?.name || 'video').replace(/\.[^.]+$/, '');
    a.href = url;
    a.download = `${base}-poster.${capturedPoster.fileExtension}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [capturedPoster, videoFile]);

  const handleSeek = useCallback((nextTime: number) => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.currentTime = nextTime;
    setCurrentTimeSec(nextTime);
  }, []);

  const effectiveEmbedSrc =
    embedSourceKind === 'dataUri' && videoDataUri ? videoDataUri : blobUrl ?? '';

  const html5EmbedCode = useMemo(
    () =>
      buildHtml5VideoEmbed({
        src: effectiveEmbedSrc,
        mimeType: videoMime,
        posterDataUri: capturedPoster?.dataUri,
        includePoster: includePosterInEmbed,
        widthMode,
        naturalWidth: naturalSize.w || undefined,
        naturalHeight: naturalSize.h || undefined,
        controls,
        autoplay,
        loop,
        muted,
        playsinline,
        preload,
        fallbackText: t(
          'متصفحك لا يدعم تشغيل فيديو HTML5.',
          'Your browser does not support HTML5 video playback.'
        ),
      }),
    [
      autoplay,
      capturedPoster?.dataUri,
      controls,
      effectiveEmbedSrc,
      includePosterInEmbed,
      loop,
      muted,
      naturalSize.h,
      naturalSize.w,
      playsinline,
      preload,
      t,
      videoMime,
      widthMode,
    ]
  );

  const fullHtmlPageCode = useMemo(
    () =>
      buildSelfContainedVideoHtmlPage(
        html5EmbedCode,
        videoFile?.name.replace(/\.[^.]+$/, '') || 'Video Embed'
      ),
    [html5EmbedCode, videoFile?.name]
  );

  const activeOutputText = useMemo(() => {
    if (!videoFile || !blobUrl) return '';
    if (snippetTab === 'blobUrl') return blobUrl;
    if (snippetTab === 'dataUri') return videoDataUri ?? '';
    if (snippetTab === 'htmlPage') return fullHtmlPageCode;
    return html5EmbedCode;
  }, [blobUrl, fullHtmlPageCode, html5EmbedCode, snippetTab, videoDataUri, videoFile]);

  const downloadActiveSnippet = useCallback(() => {
    if (!activeOutputText) return;
    const isHtml = snippetTab === 'html5' || snippetTab === 'htmlPage';
    const ext = isHtml ? 'html' : 'txt';
    const mime = isHtml ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8';
    const blob = new Blob([activeOutputText], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const base = (videoFile?.name || 'video').replace(/\.[^.]+$/, '');
    a.href = url;
    a.download = `${base}-${snippetTab}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [activeOutputText, snippetTab, videoFile?.name]);

  return (
    <div className="space-y-6">
      {/* Hidden input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/ogg,.mp4,.webm,.mov,.m4v,.ogv"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) void loadVideoFile(picked);
          e.target.value = '';
        }}
      />

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const dropped = e.dataTransfer.files?.[0];
          if (dropped) void loadVideoFile(dropped);
        }}
        className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
          isDragging
            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/40'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
        }`}
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--purple-panel)] text-[var(--accent-text)]">
          <Film className="h-6 w-6" />
        </div>
        <h2 className="mt-3 text-lg font-bold text-[var(--text-primary)]">
          {t(
            'محوّل الفيديو إلى رابط مباشر وكود تضمين HTML5 (100% محلياً)',
            'Video to URL & HTML5 Embed Code Generator (100% Local)'
          )}
        </h2>
        <p className="mx-auto mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
          {t(
            'ولّد فوراً رابط Blob محلي للمعاينة، وكود تضمين <video> جاهز لموقعك، والتقط صورة الغلاف (Poster Data URI)، أو حوّل المقاطع أقل من 5 MB إلى Data URI مضمّن بدون رفع أي ملف لسيرفر.',
            'Generate an instant local Blob URL, clean HTML5 <video> embed code, capture any frame as a WebP/JPG Poster URI, or encode clips under 5 MB to self-contained Data URI without uploading files.'
          )}
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl brand-gradient px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95"
          >
            <Upload className="h-4 w-4" />
            <span>{t('اختر ملف فيديو (MP4 / WebM / MOV)', 'Select Video File (MP4 / WebM / MOV)')}</span>
          </button>

          <button
            type="button"
            disabled={isGeneratingSample}
            onClick={() => void handleLoadSampleVideo()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-60"
          >
            {isGeneratingSample ? (
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-text)]" />
            ) : (
              <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
            )}
            <span>
              {isGeneratingSample
                ? t('جارٍ إنشاء فيديو تجريبي...', 'Generating Demo Clip...')
                : t('تجربة بفيديو عينة فوري', 'Try Instant Demo Video')}
            </span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-400">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {videoFile && blobUrl && (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* Left Column: Interactive Video Player & Poster Capture */}
            <div className="space-y-4 lg:sticky lg:top-[72px] lg:col-span-5 lg:self-start">
              {/* Live HTML5 Video Player */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-black">
                  <video
                    ref={videoRef}
                    src={blobUrl}
                    controls={controls}
                    autoPlay={autoplay}
                    loop={loop}
                    muted={muted || autoplay}
                    playsInline={playsinline}
                    preload={preload}
                    poster={includePosterInEmbed && capturedPoster ? capturedPoster.dataUri : undefined}
                    onLoadedMetadata={(e) => {
                      const v = e.currentTarget;
                      setDurationSec(v.duration || 0);
                      setNaturalSize({
                        w: v.videoWidth || 0,
                        h: v.videoHeight || 0,
                      });
                    }}
                    onTimeUpdate={(e) => {
                      setCurrentTimeSec(e.currentTarget.currentTime || 0);
                    }}
                    className="aspect-video w-full object-contain"
                  />
                </div>

                {/* Video Metadata Strip */}
                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1.5">
                    <span className="block text-[10px] text-[var(--text-secondary)]">
                      {t('الدقة', 'Resolution')}
                    </span>
                    <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                      {naturalSize.w && naturalSize.h ? `${naturalSize.w}×${naturalSize.h}` : '—'}
                    </span>
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1.5">
                    <span className="block text-[10px] text-[var(--text-secondary)]">
                      {t('المدة', 'Duration')}
                    </span>
                    <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                      {formatVideoDuration(durationSec)}
                    </span>
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1.5">
                    <span className="block text-[10px] text-[var(--text-secondary)]">
                      {t('الحجم والصيغة', 'Size & MIME')}
                    </span>
                    <span className="font-mono-tabular font-bold text-[var(--accent-text)]">
                      {formatBytes(videoFile.size)}
                    </span>
                  </div>
                </div>

                {/* Interactive Poster Frame Capture */}
                <div className="mt-4 space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                      <Camera className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                      <span>{t('التقاط صورة غلاف الفيديو (Poster Frame)', 'Capture Video Poster Frame')}</span>
                    </div>
                    <span className="font-mono-tabular text-[11px] font-semibold text-[var(--text-secondary)]">
                      {formatVideoDuration(currentTimeSec)} / {formatVideoDuration(durationSec)}
                    </span>
                  </div>

                  {durationSec > 0 && (
                    <input
                      type="range"
                      min={0}
                      max={durationSec}
                      step={0.05}
                      value={Math.min(currentTimeSec, durationSec)}
                      onChange={(e) => handleSeek(Number(e.target.value))}
                      className="h-1.5 w-full cursor-pointer accent-[var(--btn-primary)]"
                    />
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {(['webp', 'jpeg'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setPosterFormat(fmt)}
                          className={`min-h-[30px] rounded-lg px-2.5 text-[11px] font-bold uppercase ${
                            posterFormat === fmt
                              ? 'bg-[var(--btn-primary)] text-white'
                              : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                          }`}
                        >
                          {fmt === 'jpeg' ? 'JPG' : 'WebP'}
                        </button>
                      ))}
                      <span className="ms-1 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                        {posterQuality}%
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={isCapturingPoster}
                      onClick={() => void handleCapturePoster()}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg brand-gradient px-3 text-xs font-bold text-white disabled:opacity-60"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>{t('التقاط الإطار الحالي', 'Capture Frame')}</span>
                    </button>
                  </div>

                  <input
                    type="range"
                    min={40}
                    max={95}
                    step={5}
                    value={posterQuality}
                    onChange={(e) => setPosterQuality(Number(e.target.value))}
                    className="h-1 w-full cursor-pointer accent-[var(--btn-primary)]"
                  />

                  {capturedPoster && (
                    <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                      <div className="flex items-center gap-3">
                        <img
                          src={capturedPoster.dataUri}
                          alt="Captured Video Poster"
                          className="h-14 w-24 shrink-0 rounded-md border border-[var(--border-subtle)] object-cover"
                        />
                        <div className="min-w-0 flex-1 text-[11px]">
                          <div className="font-bold text-[var(--text-primary)]">
                            {capturedPoster.width}×{capturedPoster.height} ·{' '}
                            {capturedPoster.fileExtension.toUpperCase()} ({formatBytes(capturedPoster.bytes)})
                          </div>
                          <label className="mt-1 flex cursor-pointer items-center gap-1.5 text-[var(--text-secondary)]">
                            <input
                              type="checkbox"
                              checked={includePosterInEmbed}
                              onChange={(e) => setIncludePosterInEmbed(e.target.checked)}
                              className="accent-[var(--btn-primary)]"
                            />
                            <span>{t('تضمين poster تلقائياً في كود HTML5', 'Embed poster in HTML5 code')}</span>
                          </label>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => copyText(capturedPoster.dataUri, 'copy-poster')}
                          className="inline-flex min-h-[30px] flex-1 items-center justify-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 text-[11px] font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                        >
                          {copiedKey === 'copy-poster' ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-500" />
                              <span>{t('تم نسخ رابط الغلاف', 'Poster URI Copied')}</span>
                            </>
                          ) : (
                            <>
                              <ImageIcon className="h-3 w-3 text-[var(--accent-text)]" />
                              <span>{t('نسخ Poster Data URI', 'Copy Poster URI')}</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={downloadPosterFile}
                          className="inline-flex min-h-[30px] items-center justify-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                        >
                          <Download className="h-3 w-3" />
                          <span>{t('تنزيل', 'Save')}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column: Blob URL, Data URI (<5MB) & HTML5 Embed Code Builder */}
            <div className="space-y-4 lg:col-span-7">
              {/* Instant Local Blob URL Bar */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                    <Link2 className="h-4 w-4 text-[var(--accent-text)]" />
                    <span>{t('رابط الفيديو المحلي الفوري (Blob URL)', 'Instant Local Video URL (Blob URL)')}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={blobUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>{t('تشغيل في تبويب مستقل', 'Open in Tab')}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => copyText(blobUrl, 'copy-video-blob')}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg brand-gradient px-3.5 text-xs font-bold text-white"
                    >
                      {copiedKey === 'copy-video-blob' ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>{t('تم النسخ!', 'Copied!')}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>{t('نسخ رابط Blob URL', 'Copy Blob URL')}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <div
                  dir="ltr"
                  className="mt-2 truncate rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 font-mono-tabular text-xs text-[var(--text-secondary)]"
                >
                  {blobUrl}
                </div>
              </div>

              {/* Data URI Generator (< 5 MB) */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                      <Code2 className="h-4 w-4 text-[var(--accent-text)]" />
                      <span>
                        {t(
                          'توليد Data URI كامل (Base64) للمقاطع أقل من 5 MB',
                          'Self-Contained Video Data URI (Base64 · Clips < 5 MB)'
                        )}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      {isUnderDataUriLimit
                        ? t(
                            'المقطع مناسب (< 5 MB) — يمكنك تحويله إلى رابط Data URI يعمل داخل ملفات HTML دون أي ملفات خارجية.',
                            'Clip qualifies (< 5 MB) — encode into a self-contained Data URI for zero-dependency HTML embeds.'
                          )
                        : t(
                            `حجم الفيديو (${formatBytes(videoFile.size)}) يتجاوز حد 5 MB الموصى به لترميز Base64. استخدم Blob URL أو اضغط الفيديو أولاً عبر شريط المتابعة بالأسفل.`,
                            `Video size (${formatBytes(videoFile.size)}) exceeds the 5 MB Data URI cap. Use Blob URL above or trim/compress it via the bar below.`
                          )}
                    </p>
                  </div>

                  {isUnderDataUriLimit && (
                    <button
                      type="button"
                      disabled={isEncodingDataUri}
                      onClick={() => void handleGenerateDataUri()}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--btn-primary)]/40 bg-[var(--purple-panel)] px-3.5 text-xs font-bold text-[var(--accent-text)] hover:bg-[var(--btn-primary)] hover:text-white disabled:opacity-60"
                    >
                      {isEncodingDataUri ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>{t('جارٍ الترميز...', 'Encoding...')}</span>
                        </>
                      ) : videoDataUri ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          <span>
                            {t(
                              `جاهز (${videoDataUri.length.toLocaleString('en-US')} حرف)`,
                              `Ready (${videoDataUri.length.toLocaleString('en-US')} chars)`
                            )}
                          </span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          <span>{t('توليد Video Data URI', 'Generate Video Data URI')}</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {videoDataUri && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs">
                    <span className="font-semibold text-emerald-500">
                      {t('تم توليد رابط Data URI بنجاح!', 'Video Data URI generated!')}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setEmbedSourceKind((prev) => (prev === 'dataUri' ? 'blob' : 'dataUri'))
                        }
                        className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
                          embedSourceKind === 'dataUri'
                            ? 'bg-emerald-600 text-white'
                            : 'border border-emerald-500/40 bg-[var(--bg-surface)] text-[var(--text-primary)]'
                        }`}
                      >
                        {embedSourceKind === 'dataUri'
                          ? t('مُفعّل في كود HTML5 ✓', 'Used in HTML5 <video> ✓')
                          : t('استخدام Data URI داخل كود <video>', 'Use Data URI inside <video>')}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(videoDataUri, 'copy-video-datauri')}
                        className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                      >
                        {copiedKey === 'copy-video-datauri' ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{t('نسخ Data URI', 'Copy Data URI')}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* HTML5 <video> Attributes Configurator */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {t('خيارات مشغل التضمين HTML5 <video>', 'HTML5 <video> Player Options')}
                  </span>

                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-[var(--text-secondary)]">{t('العرض:', 'Width:')}</span>
                    <select
                      value={widthMode}
                      onChange={(e) => setWidthMode(e.target.value as VideoEmbedWidthMode)}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)] focus:outline-none"
                    >
                      <option value="responsive">{t('متجاوب 100%', 'Responsive 100%')}</option>
                      <option value="1280">1280px</option>
                      <option value="720">720px</option>
                      <option value="640">640px</option>
                      <option value="original">{t('الأبعاد الأصلية', 'Original Size')}</option>
                    </select>

                    <span className="text-[var(--text-secondary)]">Preload:</span>
                    <select
                      value={preload}
                      onChange={(e) => setPreload(e.target.value as 'metadata' | 'auto' | 'none')}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)] focus:outline-none"
                    >
                      <option value="metadata">metadata</option>
                      <option value="auto">auto</option>
                      <option value="none">none</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { key: 'controls', label: 'controls', val: controls, set: setControls },
                      { key: 'autoplay', label: 'autoplay', val: autoplay, set: setAutoplay },
                      { key: 'loop', label: 'loop', val: loop, set: setLoop },
                      { key: 'muted', label: 'muted', val: muted || autoplay, set: setMuted },
                      { key: 'playsinline', label: 'playsinline', val: playsinline, set: setPlaysinline },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => opt.set(!opt.val)}
                      className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-3 font-mono-tabular text-xs font-bold transition-colors ${
                        opt.val
                          ? 'border border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <span>{opt.val ? '✓' : '○'}</span>
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Code Tabs & Output Box */}
              <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'html5', labelAr: 'كود HTML5 <video>', labelEn: 'HTML5 <video>', disabled: false },
                        { id: 'blobUrl', labelAr: 'رابط Blob URL', labelEn: 'Blob URL', disabled: false },
                        {
                          id: 'dataUri',
                          labelAr: 'Video Data URI',
                          labelEn: 'Video Data URI',
                          disabled: !videoDataUri,
                        },
                        { id: 'htmlPage', labelAr: 'صفحة HTML كاملة', labelEn: 'Full HTML Page', disabled: false },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        disabled={tab.disabled}
                        onClick={() => setSnippetTab(tab.id)}
                        className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition-colors disabled:opacity-40 ${
                          snippetTab === tab.id
                            ? 'bg-[var(--btn-primary)] text-white'
                            : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        {t(tab.labelAr, tab.labelEn)}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={downloadActiveSnippet}
                      disabled={!activeOutputText}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{t('تنزيل ملف', 'Download')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!activeOutputText}
                      onClick={() => copyText(activeOutputText, `copy-${snippetTab}`)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg brand-gradient px-4 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {copiedKey === `copy-${snippetTab}` ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>{t('تم النسخ!', 'Copied!')}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>{t('نسخ الكود', 'Copy Code')}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <textarea
                  readOnly
                  dir="ltr"
                  value={activeOutputText}
                  rows={10}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 font-mono-tabular text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <WorkflowHandoffBar
            kind="video"
            getFiles={() => (videoFile ? [videoFile] : [])}
            sourceLabel={videoFile.name}
          />
        </>
      )}
    </div>
  );
}
