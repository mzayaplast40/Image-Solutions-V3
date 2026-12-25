import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  ClipboardPaste,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Image as ImageIcon,
  Link2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { formatBytes, loadImageFromSrc } from '../../lib/imageEngine.ts';
import {
  buildEncodedBase64Outputs,
  bytesToBase64,
  parseBase64ImageInput,
  reencodeImageForBase64,
  type Base64OptimizeFormat,
  type EncodedBase64Outputs,
} from '../../lib/base64ImageEngine.ts';
import { UploadSourceMenu } from '../upload/UploadSourceMenu.tsx';
import { ZoomPanViewport } from './ZoomPanViewport.tsx';

type ConverterTab = 'encode' | 'decode';
type OutputSnippetKind = 'dataUri' | 'blobUrl' | 'rawBase64' | 'css' | 'html' | 'markdown';

const SAMPLE_SVG_BASE64 =
  'data:image/svg+xml;base64,' +
  btoa(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#8b5cf6"/><stop offset="100%" stop-color="#ec4899"/></linearGradient></defs><rect width="320" height="180" rx="20" fill="url(#g)"/><circle cx="160" cy="78" r="34" fill="#ffffff" fill-opacity="0.92"/><rect x="88" y="128" width="144" height="18" rx="9" fill="#ffffff" fill-opacity="0.88"/></svg>'
  );

export function Base64ImageWorkbench() {
  const { t } = useApp();
  const decodedImgRef = useRef<HTMLImageElement | null>(null);
  const sourceImageElRef = useRef<HTMLImageElement | null>(null);
  const sourceBlobRef = useRef<Blob | null>(null);
  const sourceBlobUrlRef = useRef<string | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  const [activeTab, setActiveTab] = useState<ConverterTab>('encode');

  // Encode state (Image -> Base64)
  const [sourceName, setSourceName] = useState('');
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string | null>(null);
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number } | null>(null);
  const [originalStats, setOriginalStats] = useState<{
    binaryBytes: number;
    dataUriLength: number;
  } | null>(null);
  const [encoded, setEncoded] = useState<EncodedBase64Outputs | null>(null);
  const [blobPreviewUrl, setBlobPreviewUrl] = useState<string | null>(null);
  const [snippetKind, setSnippetKind] = useState<OutputSnippetKind>('dataUri');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  // Compression & Format controls to shrink Data URI length
  const [optimizeFormat, setOptimizeFormat] = useState<Base64OptimizeFormat>('original');
  const [qualityPercent, setQualityPercent] = useState<number>(82);
  const [maxWidth, setMaxWidth] = useState<number>(0);
  const [isReencoding, setIsReencoding] = useState(false);

  // Decode state (Base64 -> Image)
  const [base64Input, setBase64Input] = useState('');
  const [decodedDims, setDecodedDims] = useState<{ w: number; h: number } | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Revoke generated temporary Blob URL cleanly on unmount
  useEffect(() => {
    return () => {
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
      if (sourceBlobUrlRef.current) URL.revokeObjectURL(sourceBlobUrlRef.current);
    };
  }, []);

  const replaceActiveBlobUrl = useCallback((blob: Blob | null) => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    if (!blob) {
      setBlobPreviewUrl(null);
      return null;
    }
    const nextUrl = URL.createObjectURL(blob);
    blobUrlRef.current = nextUrl;
    setBlobPreviewUrl(nextUrl);
    return nextUrl;
  }, []);

  const copyText = useCallback((value: string, key: string) => {
    navigator.clipboard.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
  }, []);

  const applyOptimizedEncoding = useCallback(
    async (
      img: HTMLImageElement,
      rawBlob: Blob,
      filename: string,
      fmt: Base64OptimizeFormat,
      quality: number,
      capWidth: number
    ) => {
      setIsReencoding(true);
      try {
        const asset = await reencodeImageForBase64({
          sourceImage: img,
          sourceBlob: rawBlob,
          format: fmt,
          qualityPercent: quality,
          maxWidth: capWidth,
        });
        const dataUri = `data:${asset.mimeType};base64,${asset.rawBase64}`;
        replaceActiveBlobUrl(asset.blob);
        setSourceDims({ w: asset.width, h: asset.height });
        setSourcePreviewUrl(dataUri);
        setEncoded(
          buildEncodedBase64Outputs({
            rawBase64: asset.rawBase64,
            mimeType: asset.mimeType,
            binaryBytes: asset.bytes.length,
            width: asset.width || undefined,
            height: asset.height || undefined,
            altText: filename.replace(/\.[^.]+$/, '') || 'image',
          })
        );
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : t('تعذر إعادة ضغط الصورة لتقليص رابط Base64.', 'Failed to re-encode image with selected format/quality.')
        );
      } finally {
        setIsReencoding(false);
      }
    },
    [replaceActiveBlobUrl, t]
  );

  const encodeBlob = useCallback(
    async (blob: Blob, filename: string, notice?: string) => {
      setErrorMsg(null);
      try {
        const buffer = await blob.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const rawBase64 = bytesToBase64(bytes);
        const mimeType = blob.type || 'image/png';
        const dataUri = `data:${mimeType};base64,${rawBase64}`;

        if (sourceBlobUrlRef.current) {
          URL.revokeObjectURL(sourceBlobUrlRef.current);
          sourceBlobUrlRef.current = null;
        }
        const tempSrcUrl = URL.createObjectURL(blob);
        sourceBlobUrlRef.current = tempSrcUrl;
        const img = await loadImageFromSrc(tempSrcUrl);

        sourceImageElRef.current = img;
        sourceBlobRef.current = blob;
        setSourceName(filename);
        setOriginalStats({
          binaryBytes: bytes.length,
          dataUriLength: dataUri.length,
        });

        await applyOptimizedEncoding(img, blob, filename, optimizeFormat, qualityPercent, maxWidth);

        if (notice) {
          setPasteNotice(notice);
          setTimeout(() => setPasteNotice(null), 2600);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : t('تعذر قراءة الصورة وتحويلها إلى Base64.', 'Failed to encode selected image into Base64.')
        );
      }
    },
    [applyOptimizedEncoding, maxWidth, optimizeFormat, qualityPercent, t]
  );

  // Re-run optimization when format, quality, or maxWidth changes while an image is loaded
  useEffect(() => {
    const img = sourceImageElRef.current;
    const blob = sourceBlobRef.current;
    if (!img || !blob || !sourceName) return;
    const timer = window.setTimeout(() => {
      void applyOptimizedEncoding(img, blob, sourceName, optimizeFormat, qualityPercent, maxWidth);
    }, 90);
    return () => window.clearTimeout(timer);
  }, [applyOptimizedEncoding, maxWidth, optimizeFormat, qualityPercent, sourceName]);

  const handleFilesSelected = useCallback(
    async (files: File[]) => {
      const file = files[0];
      if (!file) return;
      await encodeBlob(file, file.name);
    },
    [encodeBlob]
  );

  // Global Ctrl+V clipboard image paste support in Encode mode
  useEffect(() => {
    if (activeTab !== 'encode') return;

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      let imageBlob: File | null = null;
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          imageBlob = item.getAsFile();
          if (imageBlob) break;
        }
      }

      if (!imageBlob) return;

      const activeEl = document.activeElement;
      const isEditable =
        activeEl instanceof HTMLElement &&
        ((activeEl.tagName === 'INPUT' && !(activeEl as HTMLInputElement).readOnly) ||
          (activeEl.tagName === 'TEXTAREA' && !(activeEl as HTMLTextAreaElement).readOnly) ||
          activeEl.isContentEditable);
      if (isEditable) return;

      e.preventDefault();
      const ext = imageBlob.type.split('/')[1]?.replace('jpeg', 'jpg').replace('svg+xml', 'svg') || 'png';
      const pastedName = imageBlob.name && imageBlob.name !== 'image.png' ? imageBlob.name : `pasted-image.${ext}`;
      void encodeBlob(
        imageBlob,
        pastedName,
        t('تم لصق الصورة من الحافظة وتوليد الروابط فوراً (Ctrl+V).', 'Image pasted from clipboard (Ctrl+V)!')
      );
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [activeTab, encodeBlob, t]);

  const handlePasteButtonClick = useCallback(async () => {
    setErrorMsg(null);
    if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
      setErrorMsg(
        t(
          'متصفحك لا يدعم زر اللصق البرمجي المباشر — اضغط Ctrl+V (أو Cmd+V على ماك) للصق الصورة فوراً.',
          'Your browser requires pressing Ctrl+V (or Cmd+V on Mac) directly to paste clipboard images.'
        )
      );
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((type) => type.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          const ext = imageType.split('/')[1]?.replace('jpeg', 'jpg').replace('svg+xml', 'svg') || 'png';
          await encodeBlob(
            blob,
            `clipboard-image.${ext}`,
            t('تم لصق الصورة من الحافظة فوراً!', 'Image pasted from clipboard!')
          );
          return;
        }
      }
      setErrorMsg(
        t(
          'لا توجد صورة منسوخة في الحافظة حالياً. انسخ صورة أو التقط لقطة شاشة ثم أعد المحاولة.',
          'No image found in your clipboard. Copy an image or screenshot first, then try again.'
        )
      );
    } catch {
      setErrorMsg(
        t(
          'لم يُمنح إذن قراءة الحافظة بالزر — اضغط Ctrl+V (أو Cmd+V) مباشرة داخل الصفحة.',
          'Clipboard permission was denied — press Ctrl+V (or Cmd+V) directly on the page to paste.'
        )
      );
    }
  }, [encodeBlob, t]);

  const loadSampleImage = useCallback(
    async (kind: 'studio' | 'svg') => {
      setErrorMsg(null);
      try {
        if (kind === 'svg') {
          const resp = await fetch(SAMPLE_SVG_BASE64);
          const blob = await resp.blob();
          await encodeBlob(blob, 'brand-badge.svg');
        } else {
          const resp = await fetch('/src/assets/images/sample_product_studio_1797357890560.jpg');
          const blob = await resp.blob();
          await encodeBlob(blob, 'product-studio.jpg');
        }
      } catch {
        setErrorMsg(t('تعذر تحميل صورة العينة.', 'Failed to load sample image.'));
      }
    },
    [encodeBlob, t]
  );

  const currentSnippet = useMemo(() => {
    if (!encoded) return '';
    if (snippetKind === 'blobUrl') return blobPreviewUrl ?? '';
    if (snippetKind === 'rawBase64') return encoded.rawBase64;
    if (snippetKind === 'css') return encoded.cssBackgroundSnippet;
    if (snippetKind === 'html') return encoded.htmlImgTag;
    if (snippetKind === 'markdown') return encoded.markdownSnippet;
    return encoded.dataUri;
  }, [blobPreviewUrl, encoded, snippetKind]);

  const savingsStats = useMemo(() => {
    if (!encoded || !originalStats || originalStats.dataUriLength <= 0) return null;
    const diffChars = originalStats.dataUriLength - encoded.base64Length;
    const pct = Math.round((diffChars / originalStats.dataUriLength) * 100);
    return {
      diffChars,
      pct,
    };
  }, [encoded, originalStats]);

  const decodedResult = useMemo(() => parseBase64ImageInput(base64Input), [base64Input]);

  const downloadSnippetFile = useCallback(() => {
    if (!encoded || !currentSnippet) return;
    const ext = snippetKind === 'css' ? 'css' : snippetKind === 'html' ? 'html' : 'txt';
    const blob = new Blob([currentSnippet], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(sourceName || 'image').replace(/\.[^.]+$/, '')}-${snippetKind}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [currentSnippet, encoded, snippetKind, sourceName]);

  const downloadDecodedOriginal = useCallback(() => {
    if (!decodedResult.ok) return;
    const copy = new Uint8Array(decodedResult.bytes.length);
    copy.set(decodedResult.bytes);
    const blob = new Blob([copy.buffer], { type: decodedResult.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `decoded-image.${decodedResult.fileExtension}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [decodedResult]);

  const downloadDecodedConverted = useCallback(
    (targetMime: 'image/png' | 'image/jpeg' | 'image/webp') => {
      const img = decodedImgRef.current;
      if (!img || !decodedResult.ok) return;
      const w = img.naturalWidth || 512;
      const h = img.naturalHeight || 512;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      if (targetMime === 'image/jpeg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          const ext = targetMime === 'image/png' ? 'png' : targetMime === 'image/jpeg' ? 'jpg' : 'webp';
          a.href = url;
          a.download = `decoded-image.${ext}`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        targetMime,
        0.94
      );
    },
    [decodedResult.ok]
  );

  return (
    <div className="space-y-6">
      {/* Header & Mode Switcher */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--purple-panel)] text-[var(--accent-text)]">
          <Code2 className="h-6 w-6" />
        </div>
        <h2 className="mt-3 text-lg font-bold text-[var(--text-primary)]">
          {t('محول الصور إلى Base64 ورابط مباشر والعكس', 'Image ↔ Base64, Data URI & Blob URL Converter')}
        </h2>
        <p className="mx-auto mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
          {t(
            'الصق من الحافظة (Ctrl+V) أو اسحب أي صورة لتوليد رابط Data URI مضغوط بصيغة WebP/JPG ورابط معاينة محلي Blob URL وأكواد CSS/HTML — أو فك تشفير أي كود Base64 إلى صورة.',
            'Paste from clipboard (Ctrl+V) or drop any image to generate compressed WebP/JPG Data URIs, temporary local Blob URLs, and CSS/HTML snippets — or decode Base64 back to an image.'
          )}
        </p>

        <div className="mt-4 inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('encode')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 text-xs font-bold transition-colors ${
              activeTab === 'encode'
                ? 'brand-gradient text-white'
                : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>{t('صورة ← Base64 ورابط', 'Image → Base64 & URL')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('decode')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 text-xs font-bold transition-colors ${
              activeTab === 'decode'
                ? 'brand-gradient text-white'
                : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>{t('Base64 ← صورة', 'Base64 → Image')}</span>
          </button>
        </div>
      </div>

      {pasteNotice && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-500">
          <Check className="h-4 w-4 shrink-0" />
          <span>{pasteNotice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-400">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {activeTab === 'encode' ? (
        <div className="space-y-6">
          {/* Upload & Clipboard Paste Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              void handleFilesSelected(Array.from(e.dataTransfer.files || []));
            }}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
              isDragging
                ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/40'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-center gap-3">
              <UploadSourceMenu
                size="lg"
                primaryLabelAr="اختر صورة لتحويلها إلى رابط / Base64"
                primaryLabelEn="Choose Image to Encode"
                onFilesSelected={(files) => void handleFilesSelected(files)}
                onError={(msg) => setErrorMsg(msg)}
              />
              <button
                type="button"
                onClick={() => void handlePasteButtonClick()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--btn-primary)]/40 bg-[var(--purple-panel)]/60 px-4 py-2 text-sm font-bold text-[var(--accent-text)] hover:bg-[var(--purple-panel)]"
              >
                <ClipboardPaste className="h-4 w-4" />
                <span>{t('لصق من الحافظة (Ctrl+V)', 'Paste Image (Ctrl+V)')}</span>
              </button>
              <button
                type="button"
                onClick={() => void loadSampleImage('svg')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
                <span>{t('عينة شعار SVG خفيف', 'Sample SVG Icon')}</span>
              </button>
              <button
                type="button"
                onClick={() => void loadSampleImage('studio')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
                <span>{t('عينة صورة منتج JPG', 'Sample Product JPG')}</span>
              </button>
            </div>
            <p className="mt-2.5 text-xs text-[var(--text-secondary)]">
              {t(
                'تلميح سريع: يمكنك التقاط أي لقطة شاشة أو نسخ صورة والضغط على Ctrl+V في أي مكان هنا للتحويل الفوري.',
                'Quick tip: Capture any screenshot or copy an image and press Ctrl+V anywhere here for instant encoding.'
              )}
            </p>
          </div>

          {encoded && sourcePreviewUrl && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
              {/* Preview, Compression Controls & Metrics */}
              <div className="space-y-4 lg:sticky lg:top-[72px] lg:col-span-4 lg:self-start">
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                  <ZoomPanViewport
                    requireHandForSinglePointer={false}
                    resetKey={sourcePreviewUrl}
                    viewportClassName="h-56 w-full rounded-xl border border-[var(--border-subtle)]"
                    contentClassName="flex items-center justify-center p-3"
                  >
                    <div
                      className="flex h-full w-full items-center justify-center rounded-lg p-2"
                      style={{
                        backgroundImage:
                          'linear-gradient(45deg, rgba(148,163,184,0.12) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.12) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.12) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.12) 75%)',
                        backgroundSize: '20px 20px',
                        backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                      }}
                    >
                      <img
                        src={sourcePreviewUrl}
                        alt={sourceName}
                        className="max-h-48 max-w-full object-contain select-none"
                        draggable={false}
                      />
                    </div>
                  </ZoomPanViewport>

                  {/* Compression & Format Control to shrink Data URI length */}
                  <div className="mt-4 space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                        <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                        <span>{t('تقليص طول الرابط (الصيغة والجودة)', 'Shrink Data URI (Format & Quality)')}</span>
                      </div>
                      {savingsStats && savingsStats.pct > 0 && (
                        <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-emerald-500">
                          -{savingsStats.pct}%
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'original', labelAr: 'الأصلية', labelEn: 'Original' },
                          { id: 'webp', labelAr: 'WebP مضغوط', labelEn: 'WebP Compact' },
                          { id: 'jpeg', labelAr: 'JPG خفيف', labelEn: 'JPG Light' },
                        ] as const
                      ).map((fmt) => (
                        <button
                          key={fmt.id}
                          type="button"
                          onClick={() => setOptimizeFormat(fmt.id)}
                          className={`min-h-[32px] rounded-lg px-2 text-[11px] font-bold transition-colors ${
                            optimizeFormat === fmt.id
                              ? 'bg-[var(--btn-primary)] text-white'
                              : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                          }`}
                        >
                          {t(fmt.labelAr, fmt.labelEn)}
                        </button>
                      ))}
                    </div>

                    {optimizeFormat !== 'original' && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[var(--text-secondary)]">{t('جودة الضغط:', 'Quality:')}</span>
                          <span className="font-mono-tabular font-bold text-[var(--accent-text)]">
                            {qualityPercent}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={20}
                          max={100}
                          step={2}
                          value={qualityPercent}
                          onChange={(e) => setQualityPercent(Number(e.target.value))}
                          className="h-1.5 w-full cursor-pointer accent-[var(--btn-primary)]"
                        />
                      </div>
                    )}

                    <div className="space-y-1">
                      <span className="block text-[11px] text-[var(--text-secondary)]">
                        {t('الحد الأقصى للعرض (اختياري):', 'Max Width Resize (Optional):')}
                      </span>
                      <div className="grid grid-cols-4 gap-1">
                        {(
                          [
                            { val: 0, labelAr: 'الأصلي', labelEn: 'Full' },
                            { val: 1200, labelAr: '1200px', labelEn: '1200px' },
                            { val: 800, labelAr: '800px', labelEn: '800px' },
                            { val: 480, labelAr: '480px', labelEn: '480px' },
                          ] as const
                        ).map((preset) => (
                          <button
                            key={preset.val}
                            type="button"
                            onClick={() => setMaxWidth(preset.val)}
                            className={`min-h-[28px] rounded-md px-1.5 font-mono-tabular text-[11px] font-semibold transition-colors ${
                              maxWidth === preset.val
                                ? 'border border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {t(preset.labelAr, preset.labelEn)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Byte & Character Metrics */}
                  <div className="mt-4 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">{t('الصيغة والأبعاد:', 'Format & Size:')}</span>
                      <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                        {encoded.formatLabel} · {sourceDims ? `${sourceDims.w}×${sourceDims.h}` : '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">{t('حجم الملف الناتج:', 'Encoded Weight:')}</span>
                      <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                        {formatBytes(encoded.binaryBytes)}
                        {originalStats && originalStats.binaryBytes !== encoded.binaryBytes && (
                          <span className="ms-1 text-[11px] text-[var(--text-secondary)] line-through">
                            {formatBytes(originalStats.binaryBytes)}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">{t('طول نص Data URI:', 'Data URI Length:')}</span>
                      <span className="font-mono-tabular font-bold text-[var(--accent-text)]">
                        {isReencoding ? '...' : `${encoded.base64Length.toLocaleString('en-US')} chars`}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Blob URL Quick Card + Code Snippets */}
              <div className="space-y-4 lg:col-span-8">
                {/* Temporary Local Preview Blob URL Strip */}
                {blobPreviewUrl && (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                        <Link2 className="h-4 w-4 text-[var(--accent-text)]" />
                        <span>{t('رابط معاينة محلي مؤقت (Blob URL)', 'Temporary Local Preview Link (Blob URL)')}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={blobPreviewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>{t('فتح في تبويب', 'Open Tab')}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => copyText(blobPreviewUrl, 'copy-blob-quick')}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--btn-primary)]/40 bg-[var(--purple-panel)] px-3 text-xs font-bold text-[var(--accent-text)] hover:bg-[var(--btn-primary)] hover:text-white"
                        >
                          {copiedKey === 'copy-blob-quick' ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>{t('تم النسخ!', 'Copied!')}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>{t('نسخ Blob URL', 'Copy Blob URL')}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    <div
                      dir="ltr"
                      className="mt-2 truncate rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 font-mono-tabular text-xs text-[var(--text-secondary)]"
                    >
                      {blobPreviewUrl}
                    </div>
                    <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                      {t(
                        'رابط Blob فائق القصر وسريع للمعاينة داخل هذه الجلسة فقط، بينما رابط Data URI بالأسفل يعمل بشكل دائم بدون خادم.',
                        'Ultra-short local Blob URL for instant session preview; use Data URI below when you need a permanent self-contained string.'
                      )}
                    </p>
                  </div>
                )}

                {/* Main Snippets Card */}
                <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'dataUri', labelAr: 'Data URI كامل', labelEn: 'Full Data URI' },
                          { id: 'blobUrl', labelAr: 'رابط Blob محلي', labelEn: 'Blob URL' },
                          { id: 'rawBase64', labelAr: 'Base64 فقط', labelEn: 'Raw Base64' },
                          { id: 'css', labelAr: 'كود CSS', labelEn: 'CSS background' },
                          { id: 'html', labelAr: 'وسم HTML <img>', labelEn: 'HTML <img>' },
                          { id: 'markdown', labelAr: 'Markdown', labelEn: 'Markdown' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSnippetKind(tab.id)}
                          className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition-colors ${
                            snippetKind === tab.id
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
                        onClick={downloadSnippetFile}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{t('تنزيل ملف', 'Save File')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(currentSnippet, `copy-${snippetKind}`)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg brand-gradient px-4 text-xs font-bold text-white"
                      >
                        {copiedKey === `copy-${snippetKind}` ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>{t('تم النسخ!', 'Copied!')}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>{t('نسخ سريع', 'Copy Code')}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <textarea
                    readOnly
                    dir="ltr"
                    value={currentSnippet}
                    rows={10}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 font-mono-tabular text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Decode Base64 -> Image */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-6">
            <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                  <FileCode2 className="h-4 w-4 text-[var(--accent-text)]" />
                  <span>{t('الصق نص Base64 أو Data URI أو وسم <img>', 'Paste Base64, Data URI, or <img> Snippet')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBase64Input(SAMPLE_SVG_BASE64);
                      setDecodedDims(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    <Sparkles className="h-3 w-3 text-[var(--accent-text)]" />
                    <span>{t('مثال Base64', 'Sample')}</span>
                  </button>
                  {base64Input && (
                    <button
                      type="button"
                      onClick={() => {
                        setBase64Input('');
                        setDecodedDims(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{t('مسح', 'Clear')}</span>
                    </button>
                  )}
                </div>
              </div>

              <textarea
                dir="ltr"
                value={base64Input}
                onChange={(e) => {
                  setBase64Input(e.target.value);
                  setDecodedDims(null);
                }}
                rows={12}
                placeholder="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 font-mono-tabular text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--btn-primary)] focus:outline-none"
              />

              {base64Input.trim().length > 0 && !decodedResult.ok && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-400">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    {decodedResult.errorCode === 'invalid-base64'
                      ? t('النص المدخل لا يمثل سلسلة Base64 صالحة.', 'The pasted text is not valid Base64 data.')
                      : t('تعذر التعرف على ترويسة صورة صالحة داخل كود Base64.', 'Could not detect a valid image signature inside this Base64 payload.')}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  {t('معاينة وتنزيل الصورة المستخرجة', 'Decoded Image Preview & Export')}
                </h3>
                {decodedResult.ok && (
                  <span className="font-mono-tabular text-xs font-bold text-emerald-500">
                    {decodedResult.formatLabel} · {formatBytes(decodedResult.bytes.length)}
                    {decodedDims ? ` · ${decodedDims.w}×${decodedDims.h} px` : ''}
                  </span>
                )}
              </div>

              {decodedResult.ok ? (
                <ZoomPanViewport
                  requireHandForSinglePointer={false}
                  resetKey={decodedResult.dataUri}
                  viewportClassName="min-h-[280px] w-full rounded-xl border border-[var(--border-subtle)]"
                  contentClassName="flex items-center justify-center p-4"
                >
                  <div
                    className="flex min-h-[240px] w-full items-center justify-center rounded-lg p-3"
                    style={{
                      backgroundImage:
                        'linear-gradient(45deg, rgba(148,163,184,0.12) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.12) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.12) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.12) 75%)',
                      backgroundSize: '20px 20px',
                      backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                    }}
                  >
                    <img
                      ref={decodedImgRef}
                      src={decodedResult.dataUri}
                      alt="Decoded Base64 Preview"
                      onLoad={(e) =>
                        setDecodedDims({
                          w: e.currentTarget.naturalWidth,
                          h: e.currentTarget.naturalHeight,
                        })
                      }
                      className="max-h-[340px] max-w-full rounded-lg object-contain select-none"
                      draggable={false}
                    />
                  </div>
                </ZoomPanViewport>
              ) : (
                <div className="flex min-h-[280px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
                  <p className="text-center text-xs text-[var(--text-secondary)]">
                    {t(
                      'الصق كود Base64 في الصندوق المجاور لتظهر الصورة هنا جاهزة للتنزيل.',
                      'Paste a Base64 string or Data URI on the left to preview and download your image.'
                    )}
                  </p>
                </div>
              )}

              {decodedResult.ok && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={downloadDecodedOriginal}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-xl brand-gradient px-4 text-xs font-bold text-white"
                  >
                    <Download className="h-4 w-4" />
                    <span>
                      {t(`تنزيل بالصيغة الأصلية (${decodedResult.formatLabel})`, `Download Original (${decodedResult.formatLabel})`)}
                    </span>
                  </button>
                  {(
                    [
                      { mime: 'image/png', label: 'PNG' },
                      { mime: 'image/jpeg', label: 'JPG' },
                      { mime: 'image/webp', label: 'WebP' },
                    ] as const
                  ).map((fmt) => (
                    <button
                      key={fmt.mime}
                      type="button"
                      onClick={() => downloadDecodedConverted(fmt.mime)}
                      className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                    >
                      {fmt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
