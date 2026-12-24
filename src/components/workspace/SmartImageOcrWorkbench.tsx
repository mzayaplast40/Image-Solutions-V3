import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createWorker } from 'tesseract.js';
import {
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  ScanText,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { SMART_OCR_UI } from '../../i18n/stage3ToolsStrings.ts';
import { buildDocxBlobFromText } from '../../lib/docxWriter.ts';
import {
  OCR_CORE_PATH,
  OCR_LOCAL_LANG_PATH,
  OCR_WORKER_PATH,
} from '../../lib/ocrLanguages.ts';
import { consumeWorkflowHandoff } from '../../lib/workflowHandoff.ts';
import { UploadSourceMenu } from '../upload/UploadSourceMenu.tsx';
import { WorkflowHandoffBar } from './WorkflowHandoffBar.tsx';

type LocalOcrMode = 'ara+eng' | 'ara' | 'eng';

function buildSampleOcrSvgDataUrl(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="520" viewBox="0 0 1200 520">
    <rect width="1200" height="520" fill="#ffffff"/>
    <rect x="40" y="40" width="1120" height="440" rx="18" fill="#f8fafc" stroke="#cbd5e1" stroke-width="3"/>
    <text x="600" y="145" text-anchor="middle" font-family="Arial, sans-serif" font-size="44" font-weight="700" fill="#0f172a">Smart Local OCR Document</text>
    <text x="600" y="220" text-anchor="middle" font-family="Arial, sans-serif" font-size="34" fill="#1e293b">Invoice #2026-0842 — Total: $149.50</text>
    <text x="600" y="310" text-anchor="middle" font-family="Cairo, Arial, sans-serif" font-size="42" font-weight="700" fill="#0f172a" direction="rtl">استخراج النصوص من الصور محليا بدقة عالية</text>
    <text x="600" y="385" text-anchor="middle" font-family="Arial, sans-serif" font-size="28" fill="#334155">100% Private Browser Processing (TXT &amp; DOCX)</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

async function preprocessImageForOcr(
  srcUrl: string,
  options: { contrast: number; binarize: boolean; upscale2x: boolean }
): Promise<HTMLCanvasElement> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image'));
    el.src = srcUrl;
  });

  const maxDim = options.upscale2x ? 2600 : 1800;
  const baseScale = options.upscale2x ? 2 : 1;
  const rawW = (img.naturalWidth || 800) * baseScale;
  const rawH = (img.naturalHeight || 600) * baseScale;
  const clampScale = Math.max(rawW, rawH) > maxDim ? maxDim / Math.max(rawW, rawH) : 1;
  const w = Math.max(1, Math.round(rawW * clampScale));
  const h = Math.max(1, Math.round(rawH * clampScale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  if (options.contrast > 0 || options.binarize) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const factor = (259 * (options.contrast + 255)) / (255 * (259 - options.contrast));

    let lumSum = 0;
    const step = Math.max(4, Math.floor(data.length / 4000) * 4);
    let count = 0;
    for (let i = 0; i < data.length; i += step) {
      lumSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      count += 1;
    }
    const threshold = Math.max(110, Math.min(195, (count ? lumSum / count : 160) * 0.88));

    for (let i = 0; i < data.length; i += 4) {
      let r = Math.min(255, Math.max(0, factor * (data[i] - 128) + 128));
      let g = Math.min(255, Math.max(0, factor * (data[i + 1] - 128) + 128));
      let b = Math.min(255, Math.max(0, factor * (data[i + 2] - 128) + 128));
      if (options.binarize) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        r = g = b = lum >= threshold ? 255 : 0;
      }
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
    ctx.putImageData(imgData, 0, 0);
  }
  return canvas;
}

export function SmartImageOcrWorkbench() {
  const { lang } = useApp();
  const s = SMART_OCR_UI[lang] ?? SMART_OCR_UI.en;

  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [sourceName, setSourceName] = useState('ocr-document');
  const [ocrLang, setOcrLang] = useState<LocalOcrMode>('ara+eng');
  const [contrast, setContrast] = useState(25);
  const [binarize, setBinarize] = useState(false);
  const [upscale2x, setUpscale2x] = useState(true);

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusLabel, setStatusLabel] = useState('');
  const [extractedText, setExtractedText] = useState('');
  const [confidence, setConfidence] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warnMsg, setWarnMsg] = useState<string | null>(null);

  const objectUrlRef = useRef<string | null>(null);

  const handleFilesSelected = useCallback((files: File[]) => {
    const file = files[0];
    if (!file) return;
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setImageFile(file);
    setImageUrl(url);
    setSourceName(file.name.replace(/\.[^.]+$/, '') || 'ocr-document');
    setErrorMsg(null);
    setWarnMsg(null);
  }, []);

  useEffect(() => {
    const handoff = consumeWorkflowHandoff('image', 'smart-image-ocr-docx');
    if (handoff && handoff.files.length > 0) {
      handleFilesSelected(handoff.files);
    }
  }, [handleFilesSelected]);

  // Clipboard paste support (Ctrl+V)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) {
            handleFilesSelected([f]);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFilesSelected]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const handleLoadSample = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setImageFile(null);
    setImageUrl(buildSampleOcrSvgDataUrl());
    setSourceName('sample-ocr');
    setErrorMsg(null);
    setWarnMsg(null);
  };

  const handleRunOcr = async () => {
    if (!imageUrl || running) return;
    setRunning(true);
    setProgress(0);
    setStatusLabel('');
    setErrorMsg(null);
    setWarnMsg(null);

    let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
    try {
      const preprocessed = await preprocessImageForOcr(imageUrl, {
        contrast,
        binarize,
        upscale2x,
      });
      const langs = ocrLang === 'ara+eng' ? ['ara', 'eng'] : [ocrLang];
      worker = await createWorker(langs, 1, {
        workerPath: OCR_WORKER_PATH,
        corePath: OCR_CORE_PATH,
        langPath: OCR_LOCAL_LANG_PATH,
        gzip: true,
        cacheMethod: 'write',
        logger: (m) => {
          if (typeof m.progress === 'number') {
            setProgress(Math.round(m.progress * 100));
          }
          if (m.status) setStatusLabel(m.status);
        },
      });
      const result = await worker.recognize(preprocessed);
      const text = (result.data.text || '').trim();
      setExtractedText(text);
      setConfidence(Math.round(result.data.confidence || 0));
      if (!text) {
        setWarnMsg(s.emptyTextWarn);
      }
    } catch (err) {
      setErrorMsg(`${s.errorPrefix}${err instanceof Error ? err.message : String(err)}`);
    } finally {
      if (worker) {
        await worker.terminate().catch(() => {});
      }
      setRunning(false);
    }
  };

  const handleCopy = async () => {
    if (!extractedText) return;
    await navigator.clipboard.writeText(extractedText).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadTxt = () => {
    if (!extractedText) return;
    const blob = new Blob([extractedText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sourceName}-ocr.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadDocx = async () => {
    if (!extractedText) return;
    const blob = await buildDocxBlobFromText(extractedText, { title: sourceName });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sourceName}-ocr.docx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const stats = useMemo(() => {
    const trimmed = extractedText.trim();
    return {
      words: trimmed ? trimmed.split(/\s+/).length : 0,
      chars: extractedText.length,
      lines: trimmed ? trimmed.split(/\r?\n/).length : 0,
    };
  }, [extractedText]);

  const textDir = useMemo<'rtl' | 'ltr'>(() => {
    if (ocrLang === 'eng') return 'ltr';
    if (ocrLang === 'ara') return 'rtl';
    return /[\u0600-\u06FF]/.test(extractedText) ? 'rtl' : 'ltr';
  }, [ocrLang, extractedText]);

  const getHandoffFiles = async (): Promise<File[]> => {
    if (imageFile) return [imageFile];
    if (!imageUrl) return [];
    const canvas = await preprocessImageForOcr(imageUrl, {
      contrast: 0,
      binarize: false,
      upscale2x: false,
    });
    return new Promise<File[]>((resolve) => {
      canvas.toBlob(
        (blob) => {
          resolve(blob ? [new File([blob], `${sourceName}.png`, { type: 'image/png' })] : []);
        },
        'image/png',
        1
      );
    });
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-[var(--text-primary)]">{s.heading}</h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{s.subheading}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <UploadSourceMenu
            onFilesSelected={handleFilesSelected}
            onError={setErrorMsg}
            primaryLabelAr={s.uploadBtn}
            primaryLabelEn={s.uploadBtn}
          />
          <button
            type="button"
            onClick={handleLoadSample}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{s.loadSample}</span>
          </button>
        </div>
      </div>

      {/* Controls & Dual Pane */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Image Preview + Preprocessing */}
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:col-span-5">
          <div className="flex min-h-[240px] items-center justify-center overflow-hidden rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={sourceName}
                className="max-h-[300px] w-auto max-w-full rounded-lg object-contain"
                style={{
                  filter: `contrast(${100 + contrast}%) ${binarize ? 'grayscale(100%)' : ''}`,
                }}
              />
            ) : (
              <div className="space-y-2 text-center">
                <ScanText className="mx-auto h-10 w-10 text-[var(--accent-text)] opacity-70" />
                <p className="text-xs text-[var(--text-secondary)]">{s.noImageHint}</p>
              </div>
            )}
          </div>

          {/* Language Selector */}
          <div>
            <p className="mb-2 text-xs font-bold text-[var(--text-primary)]">{s.languageLabel}</p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['ara+eng', s.langBoth],
                  ['ara', s.langAr],
                  ['eng', s.langEn],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setOcrLang(mode)}
                  className={`rounded-lg border px-2 py-2 text-[11px] font-semibold cursor-pointer ${
                    ocrLang === mode
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/70 text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Preprocessing Options */}
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
            <p className="text-xs font-bold text-[var(--text-primary)]">{s.preprocessing}</p>
            <div>
              <div className="mb-1 flex justify-between text-[11px]">
                <span className="text-[var(--text-secondary)]">{s.contrastBoost}</span>
                <span className="font-mono font-bold text-[var(--text-primary)]">+{contrast}</span>
              </div>
              <input
                type="range"
                min={0}
                max={80}
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-full accent-[var(--btn-primary)]"
              />
            </div>
            <label className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)] cursor-pointer">
              <span>{s.grayscaleBinarize}</span>
              <input
                type="checkbox"
                checked={binarize}
                onChange={(e) => setBinarize(e.target.checked)}
                className="h-4 w-4 accent-[var(--btn-primary)]"
              />
            </label>
            <label className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)] cursor-pointer">
              <span>{s.upscale2x}</span>
              <input
                type="checkbox"
                checked={upscale2x}
                onChange={(e) => setUpscale2x(e.target.checked)}
                className="h-4 w-4 accent-[var(--btn-primary)]"
              />
            </label>
          </div>

          <button
            type="button"
            disabled={!imageUrl || running}
            onClick={() => void handleRunOcr()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl brand-gradient px-4 text-sm font-bold text-white shadow-sm hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanText className="h-4 w-4" />}
            <span>{running ? `${s.extracting} ${progress}%` : s.extractBtn}</span>
          </button>

          {running && (
            <div className="space-y-1">
              <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-page)]">
                <div
                  className="h-full brand-gradient transition-all"
                  style={{ width: `${Math.max(4, progress)}%` }}
                />
              </div>
              {statusLabel && (
                <p className="text-center text-[11px] text-[var(--text-secondary)]">{statusLabel}</p>
              )}
            </div>
          )}
        </div>

        {/* Right: Editable Text Output + Export */}
        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-[var(--text-primary)]">{s.resultLabel}</label>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              {confidence !== null && (
                <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-500">
                  {s.statsConfidence}: {confidence}%
                </span>
              )}
              <span className="rounded-md bg-[var(--bg-page)] px-2 py-0.5 text-[var(--text-secondary)]">
                {stats.words} {s.statsWords}
              </span>
              <span className="rounded-md bg-[var(--bg-page)] px-2 py-0.5 text-[var(--text-secondary)]">
                {stats.chars} {s.statsChars}
              </span>
              <span className="rounded-md bg-[var(--bg-page)] px-2 py-0.5 text-[var(--text-secondary)]">
                {stats.lines} {s.statsLines}
              </span>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
              {errorMsg}
            </div>
          )}
          {warnMsg && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-500">
              {warnMsg}
            </div>
          )}

          <textarea
            dir={textDir}
            value={extractedText}
            onChange={(e) => setExtractedText(e.target.value)}
            placeholder={s.resultPlaceholder}
            className="min-h-[340px] w-full flex-1 resize-y rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 text-sm leading-relaxed text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!extractedText}
                onClick={() => void handleCopy()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? s.copied : s.copyBtn}</span>
              </button>
              <button
                type="button"
                disabled={!extractedText}
                onClick={handleDownloadTxt}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-40 cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>{s.downloadTxt}</span>
              </button>
              <button
                type="button"
                disabled={!extractedText}
                onClick={() => void handleDownloadDocx()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg brand-gradient px-4 text-xs font-bold text-white shadow-sm hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{s.downloadDocx}</span>
              </button>
            </div>
            <button
              type="button"
              disabled={!extractedText}
              onClick={() => {
                setExtractedText('');
                setConfidence(null);
              }}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-3 text-xs font-semibold text-rose-500 hover:bg-rose-500/10 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{s.clearBtn}</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
            <span>{s.localNote}</span>
          </div>
        </div>
      </div>

      {imageUrl && (
        <WorkflowHandoffBar kind="image" getFiles={getHandoffFiles} sourceLabel={s.heading} />
      )}
    </div>
  );
}
