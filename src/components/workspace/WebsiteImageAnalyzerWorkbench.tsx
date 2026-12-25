import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import JSZip from 'jszip';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Code2,
  Download,
  FileSpreadsheet,
  Gauge,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Wifi,
  Zap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { extractLangPrefix } from '../../i18n/languages.ts';
import { WEBSITE_IMAGE_ANALYZER_UI } from '../../i18n/websiteImageAnalyzerStrings.ts';
import {
  benchmarkImageDataUrl,
  buildLocalRowFromInferred,
  buildZipEntryFilename,
  computeAnalyzerSummary,
  convertAuditedItemToRow,
  formatAnalyzerCsvReport,
  formatBytesReadable,
  generateSampleAuditFiles,
  parseHtmlOrUrlList,
  pickTargetFormatForCompression,
  safeDisplayUrl,
  type AnalyzerImageRow,
  type OutputTargetMode,
} from '../../lib/websiteImageAnalyzerEngine.ts';
import type { AuditedImageItem } from '../../lib/siteImageAuditEngine.ts';

type InputTab = 'url' | 'paste' | 'upload';
type FilterMode = 'all' | 'savings' | 'legacy' | 'oversized' | 'no-alt';

interface CachedBlobs {
  webpBlob: Blob | null;
  jpgBlob: Blob | null;
  sourceMime: string;
  originalBytes: number;
}

const EXAMPLE_URLS = ['https://example.com', 'https://www.wikipedia.org'];

const SAMPLE_HTML_SNIPPET = `<meta property="og:image" content="https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/React-icon.svg/512px-React-icon.svg.png" />
<img src="https://upload.wikimedia.org/wikipedia/commons/thumb/6/61/HTML5_logo_and_wordmark.svg/512px-HTML5_logo_and_wordmark.svg.png" alt="HTML5 logo" width="512" height="512" loading="lazy" />
<img src="https://upload.wikimedia.org/wikipedia/commons/thumb/d/d5/CSS3_logo_and_wordmark.svg/363px-CSS3_logo_and_wordmark.svg.png" />
<div style="background-image: url('https://upload.wikimedia.org/wikipedia/commons/thumb/9/99/Unofficial_JavaScript_logo_2.svg/512px-Unofficial_JavaScript_logo_2.svg.png')"></div>`;

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function WebsiteImageAnalyzerWorkbench() {
  const { lang } = useApp();
  const ui = WEBSITE_IMAGE_ANALYZER_UI[lang] || WEBSITE_IMAGE_ANALYZER_UI.en;
  const location = useLocation();
  const langPrefix = extractLangPrefix(location.pathname);

  const [tab, setTab] = useState<InputTab>('url');
  const [urlInput, setUrlInput] = useState<string>('');
  const [pasteBaseUrl, setPasteBaseUrl] = useState<string>('https://example.com');
  const [pasteInput, setPasteInput] = useState<string>('');
  const [targetFormat, setTargetFormat] = useState<OutputTargetMode>('auto');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');

  const [rows, setRows] = useState<AnalyzerImageRow[]>([]);
  const [targetLabel, setTargetLabel] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [benchProgress, setBenchProgress] = useState<{ done: number; total: number } | null>(null);
  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [notice, setNotice] = useState<{ tone: 'info' | 'warn'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const blobCacheRef = useRef<Map<string, CachedBlobs>>(new Map());
  const ownedUrlsRef = useRef<string[]>([]);
  const runTokenRef = useRef<number>(0);

  const revokeOwnedUrls = useCallback(() => {
    for (const u of ownedUrlsRef.current) {
      URL.revokeObjectURL(u);
    }
    ownedUrlsRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      runTokenRef.current += 1;
      revokeOwnedUrls();
      blobCacheRef.current.clear();
    };
  }, [revokeOwnedUrls]);

  // Re-apply cached WebP vs JPG vs Auto choice instantaneously when user switches targetFormat
  useEffect(() => {
    setRows((prev) => {
      if (prev.length === 0) return prev;
      let changed = false;
      const next = prev.map((row) => {
        const cached = blobCacheRef.current.get(row.id);
        if (!cached) return row;
        const chosen = pickTargetFormatForCompression(
          cached.sourceMime,
          cached.webpBlob,
          cached.jpgBlob,
          cached.originalBytes,
          targetFormat
        );
        const optBytes = chosen.blob ? chosen.blob.size : cached.originalBytes;
        const savedBytes = Math.max(0, cached.originalBytes - optBytes);
        const savedPct = cached.originalBytes > 0 ? Math.round((savedBytes / cached.originalBytes) * 100) : 0;
        if (
          row.optimizedFormat === chosen.format &&
          row.optimizedBytes === optBytes &&
          row.optimizedBlob === chosen.blob
        ) {
          return row;
        }
        changed = true;
        return {
          ...row,
          optimizedBlob: chosen.blob,
          optimizedBytes: optBytes,
          optimizedFormat: chosen.format,
          optimizedMime: chosen.mime,
          savedBytes,
          savedPct,
        };
      });
      return changed ? next : prev;
    });
  }, [targetFormat]);

  const summary = useMemo(() => computeAnalyzerSummary(rows), [rows]);

  const filteredRows = useMemo(() => {
    switch (filterMode) {
      case 'savings':
        return rows.filter((r) => r.savedPct >= 20 || r.savedBytes >= 30 * 1024);
      case 'legacy':
        return rows.filter((r) => r.issues.includes('legacy-format'));
      case 'oversized':
        return rows.filter((r) => r.issues.includes('oversized'));
      case 'no-alt':
        return rows.filter((r) => r.issues.includes('missing-alt'));
      default:
        return rows;
    }
  }, [rows, filterMode]);

  const benchmarkRemoteRows = useCallback(
    async (initialRows: AnalyzerImageRow[], token: number) => {
      const candidates = initialRows.filter(
        (r) => !r.url.toLowerCase().endsWith('.svg') && r.mimeType !== 'image/svg+xml'
      );
      if (candidates.length === 0) {
        setBenchProgress(null);
        return;
      }

      let done = 0;
      const total = candidates.length;
      setBenchProgress({ done: 0, total });

      const concurrency = 3;
      let cursor = 0;

      const worker = async () => {
        while (runTokenRef.current === token) {
          const idx = cursor;
          cursor += 1;
          if (idx >= candidates.length) break;
          const row = candidates[idx];

          try {
            const resp = await fetch('/api/images/fetch-remote', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url: row.url }),
            });
            if (resp.ok) {
              const payload = await resp.json();
              const dataUrl = typeof payload?.dataUrl === 'string' ? payload.dataUrl : '';
              const mime = typeof payload?.mimeType === 'string' ? payload.mimeType : row.mimeType;
              const origBytes =
                typeof payload?.bytes === 'number' && payload.bytes > 0
                  ? payload.bytes
                  : row.originalBytes ?? 0;

              if (dataUrl && origBytes > 0) {
                const bench = await benchmarkImageDataUrl(dataUrl, origBytes, mime, targetFormat);
                if (bench && runTokenRef.current === token) {
                  blobCacheRef.current.set(row.id, {
                    webpBlob: bench.webpBlob,
                    jpgBlob: bench.jpgBlob,
                    sourceMime: mime,
                    originalBytes: origBytes,
                  });
                  const optBytes = bench.chosen.blob ? bench.chosen.blob.size : origBytes;
                  const savedBytes = Math.max(0, origBytes - optBytes);
                  const savedPct = origBytes > 0 ? Math.round((savedBytes / origBytes) * 100) : 0;

                  setRows((prev) =>
                    prev.map((item) => {
                      if (item.id !== row.id) return item;
                      const nextIssues = [...item.issues];
                      if (origBytes > 180 * 1024 && !nextIssues.includes('oversized')) {
                        nextIssues.push('oversized');
                      }
                      return {
                        ...item,
                        width: bench.width,
                        height: bench.height,
                        originalBytes: origBytes,
                        optimizedBytes: optBytes,
                        optimizedFormat: bench.chosen.format,
                        optimizedMime: bench.chosen.mime,
                        savedBytes,
                        savedPct,
                        isRealBenchmark: true,
                        previewUrl: safeDisplayUrl(dataUrl) || item.previewUrl,
                        optimizedBlob: bench.chosen.blob,
                        issues: nextIssues,
                        fetchState: 'measured',
                      };
                    })
                  );
                }
              }
            } else {
              // Keep honest heuristic estimate if proxy fetch rejected this single image
              if (runTokenRef.current === token) {
                setRows((prev) =>
                  prev.map((item) =>
                    item.id === row.id
                      ? { ...item, fetchState: item.originalBytes ? 'estimated' : 'error' }
                      : item
                  )
                );
              }
            }
          } catch {
            if (runTokenRef.current === token) {
              setRows((prev) =>
                prev.map((item) =>
                  item.id === row.id
                    ? { ...item, fetchState: item.originalBytes ? 'estimated' : 'error' }
                    : item
                )
              );
            }
          } finally {
            done += 1;
            if (runTokenRef.current === token) {
              setBenchProgress({ done, total });
            }
          }
        }
      };

      await Promise.all(Array.from({ length: Math.min(concurrency, candidates.length) }, () => worker()));
      if (runTokenRef.current === token) {
        setBenchProgress(null);
      }
    },
    [targetFormat]
  );

  const runUrlAudit = useCallback(
    async (explicitUrl?: string) => {
      const target = (explicitUrl ?? urlInput).trim();
      if (!target) {
        setNotice({ tone: 'warn', text: ui.errorEmptyUrl });
        return;
      }
      if (explicitUrl) setUrlInput(explicitUrl);
      setNotice(null);
      setFilterMode('all');
      setIsAnalyzing(true);
      const token = ++runTokenRef.current;
      revokeOwnedUrls();
      blobCacheRef.current.clear();

      try {
        const res = await fetch('/api/images/audit-site', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: target }),
        });
        const data = await res.json();
        if (!res.ok || !Array.isArray(data?.images)) {
          throw new Error(data?.error || ui.errorFetchFallback);
        }

        const audited: AuditedImageItem[] = data.images;
        if (audited.length === 0) {
          setRows([]);
          setNotice({ tone: 'info', text: ui.errorNoImagesFound });
          setIsAnalyzing(false);
          return;
        }

        const initialRows = audited.map((item, idx) => convertAuditedItemToRow(item, idx));
        setTargetLabel(data.finalUrl || target);
        setRows(initialRows);
        setIsAnalyzing(false);

        await benchmarkRemoteRows(initialRows, token);
      } catch {
        setNotice({ tone: 'warn', text: ui.errorFetchFallback });
        setTab('paste');
        setIsAnalyzing(false);
      }
    },
    [urlInput, ui.errorEmptyUrl, ui.errorFetchFallback, ui.errorNoImagesFound, revokeOwnedUrls, benchmarkRemoteRows]
  );

  const runPasteAudit = useCallback(
    async (explicitMarkup?: string) => {
      const raw = (explicitMarkup ?? pasteInput).trim();
      if (!raw) {
        setNotice({ tone: 'warn', text: ui.errorEmptyPaste });
        return;
      }
      if (explicitMarkup) setPasteInput(explicitMarkup);
      setNotice(null);
      setFilterMode('all');
      const token = ++runTokenRef.current;
      revokeOwnedUrls();
      blobCacheRef.current.clear();

      const refs = parseHtmlOrUrlList(raw, pasteBaseUrl, 30);
      if (refs.length === 0) {
        setNotice({ tone: 'info', text: ui.errorNoImagesFound });
        return;
      }

      const initialRows = refs.map((ref, idx) => buildLocalRowFromInferred(ref, idx));
      setTargetLabel(pasteBaseUrl || 'HTML / URL List');
      setRows(initialRows);

      await benchmarkRemoteRows(initialRows, token);
    },
    [pasteInput, pasteBaseUrl, ui.errorEmptyPaste, ui.errorNoImagesFound, revokeOwnedUrls, benchmarkRemoteRows]
  );

  const runLocalFilesAudit = useCallback(
    async (
      entries: Array<{
        file: File;
        hasAlt?: boolean;
        hasLazy?: boolean;
        hasDims?: boolean;
        sourceKind?: 'local' | 'img' | 'og-image' | 'css-bg';
      }>,
      label: string
    ) => {
      if (entries.length === 0) return;
      setNotice(null);
      setFilterMode('all');
      setIsAnalyzing(true);
      const token = ++runTokenRef.current;
      revokeOwnedUrls();
      blobCacheRef.current.clear();
      setBenchProgress({ done: 0, total: entries.length });

      const results: AnalyzerImageRow[] = [];

      for (let i = 0; i < entries.length; i++) {
        if (runTokenRef.current !== token) return;
        const entry = entries[i];
        const file = entry.file;
        const previewUrl = URL.createObjectURL(file);
        ownedUrlsRef.current.push(previewUrl);

        const mime = file.type || 'image/png';
        const fmt = mime.includes('webp')
          ? 'WEBP'
          : mime.includes('avif')
          ? 'AVIF'
          : mime.includes('jpeg') || mime.includes('jpg')
          ? 'JPG'
          : mime.includes('png')
          ? 'PNG'
          : mime.includes('gif')
          ? 'GIF'
          : mime.includes('svg')
          ? 'SVG'
          : 'IMAGE';
        const isModern = fmt === 'WEBP' || fmt === 'AVIF' || fmt === 'SVG';

        const issues: AnalyzerImageRow['issues'] = [];
        if (!isModern && file.size > 12 * 1024) issues.push('legacy-format');
        if (file.size > 180 * 1024) issues.push('oversized');
        if (entry.hasAlt === false) issues.push('missing-alt');
        if (entry.hasLazy === false) issues.push('missing-lazy');
        if (entry.hasDims === false) issues.push('missing-dims');

        const rowId = `local-${i}-${file.name.replace(/[^a-zA-Z0-9_-]/g, '')}`;
        let width: number | null = null;
        let height: number | null = null;
        let optBlob: Blob | null = null;
        let optBytes = file.size;
        let optFormat: AnalyzerImageRow['optimizedFormat'] = 'webp';
        let optMime = 'image/webp';
        let measured = false;

        try {
          const dataUrl = await fileToDataUrl(file);
          const bench = await benchmarkImageDataUrl(dataUrl, file.size, mime, targetFormat);
          if (bench) {
            width = bench.width;
            height = bench.height;
            blobCacheRef.current.set(rowId, {
              webpBlob: bench.webpBlob,
              jpgBlob: bench.jpgBlob,
              sourceMime: mime,
              originalBytes: file.size,
            });
            optBlob = bench.chosen.blob;
            optBytes = optBlob ? optBlob.size : file.size;
            optFormat = bench.chosen.format;
            optMime = bench.chosen.mime;
            measured = true;
          }
        } catch {
          // Keep metadata row
        }

        const savedBytes = Math.max(0, file.size - optBytes);
        const savedPct = file.size > 0 ? Math.round((savedBytes / file.size) * 100) : 0;

        results.push({
          id: rowId,
          url: file.name,
          fileName: file.name,
          sourceKind: entry.sourceKind ?? 'local',
          altText: entry.hasAlt === false ? '' : file.name,
          hasAltAttribute: entry.hasAlt !== false,
          hasLazyLoading: entry.hasLazy !== false,
          hasExplicitDimensions: entry.hasDims !== false,
          formatLabel: fmt,
          mimeType: mime,
          width,
          height,
          originalBytes: file.size,
          optimizedBytes: optBytes,
          optimizedFormat: optFormat,
          optimizedMime: optMime,
          savedBytes,
          savedPct,
          isRealBenchmark: measured,
          isModernFormat: isModern,
          issues,
          previewUrl,
          optimizedBlob: optBlob,
          fetchState: measured ? 'measured' : 'error',
        });

        setBenchProgress({ done: i + 1, total: entries.length });
      }

      if (runTokenRef.current === token) {
        results.sort((a, b) => b.savedBytes - a.savedBytes);
        setTargetLabel(label);
        setRows(results);
        setBenchProgress(null);
        setIsAnalyzing(false);
      }
    },
    [revokeOwnedUrls, targetFormat]
  );

  const handleLoadSampleStore = useCallback(async () => {
    setIsAnalyzing(true);
    try {
      const samples = await generateSampleAuditFiles();
      await runLocalFilesAudit(samples, 'sample-ecommerce-store.demo');
    } catch {
      setIsAnalyzing(false);
    }
  }, [runLocalFilesAudit]);

  const handleDownloadOne = (row: AnalyzerImageRow, idx: number) => {
    if (!row.optimizedBlob) return;
    triggerBlobDownload(row.optimizedBlob, buildZipEntryFilename(row.url, idx, row.optimizedFormat));
  };

  const handleDownloadAllZip = async () => {
    const downloadable = rows.filter((r) => r.optimizedBlob);
    if (downloadable.length === 0) return;
    setIsZipping(true);
    try {
      const zip = new JSZip();
      downloadable.forEach((row, idx) => {
        if (row.optimizedBlob) {
          zip.file(buildZipEntryFilename(row.url, idx, row.optimizedFormat), row.optimizedBlob);
        }
      });
      zip.file('audit-report.csv', formatAnalyzerCsvReport(rows));
      const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
      triggerBlobDownload(zipBlob, 'optimized-website-images.zip');
    } finally {
      setIsZipping(false);
    }
  };

  const handleExportCsv = () => {
    if (rows.length === 0) return;
    const csv = formatAnalyzerCsvReport(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    triggerBlobDownload(blob, 'website-image-analysis.csv');
  };

  const downloadableCount = useMemo(() => rows.filter((r) => r.optimizedBlob).length, [rows]);

  const healthMeta = useMemo(() => {
    if (summary.healthStatus === 'excellent') {
      return {
        label: ui.healthExcellent,
        color: 'text-emerald-500',
        badge: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-500',
      };
    }
    if (summary.healthStatus === 'moderate') {
      return {
        label: ui.healthModerate,
        color: 'text-amber-500',
        badge: 'border-amber-500/35 bg-amber-500/10 text-amber-500',
      };
    }
    return {
      label: ui.healthUrgent,
      color: 'text-rose-500',
      badge: 'border-rose-500/35 bg-rose-500/10 text-rose-500',
    };
  }, [summary.healthStatus, ui.healthExcellent, ui.healthModerate, ui.healthUrgent]);

  const compressHref = langPrefix ? `/${langPrefix}/compress-image` : '/compress-image';
  const convertHref = langPrefix ? `/${langPrefix}/image-converter` : '/image-converter';

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp"
        className="hidden"
        onChange={(e) => {
          const picked = Array.from(e.target.files || []).slice(0, 30);
          if (picked.length > 0) {
            void runLocalFilesAudit(
              picked.map((file) => ({ file, sourceKind: 'local' })),
              `${picked.length} local images`
            );
          }
          e.target.value = '';
        }}
      />

      {/* Input Studio Panel */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--purple-panel)] text-[var(--accent-text)]">
              <Gauge className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)] sm:text-lg">{ui.heading}</h2>
              <p className="text-xs text-[var(--text-secondary)]">{ui.subtitle}</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{ui.badgeLocal}</span>
          </span>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
            {(
              [
                ['url', ui.tabUrl, Globe],
                ['paste', ui.tabPaste, Code2],
                ['upload', ui.tabUpload, Upload],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition ${
                  tab === id
                    ? 'brand-gradient text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Target Compression Format */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">{ui.targetFormatLabel}</span>
            <div className="inline-flex gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5">
              {(
                [
                  ['auto', ui.fmtAuto],
                  ['webp', ui.fmtWebp],
                  ['jpeg', ui.fmtJpg],
                ] as const
              ).map(([fmtId, fmtLabel]) => (
                <button
                  key={fmtId}
                  type="button"
                  onClick={() => setTargetFormat(fmtId)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                    targetFormat === fmtId
                      ? 'bg-[var(--btn-primary)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {fmtLabel}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Tab Bodies */}
        <div className="mt-4">
          {tab === 'url' && (
            <div className="space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runUrlAudit();
                }}
                className="flex flex-col gap-2.5 sm:flex-row"
              >
                <input
                  type="text"
                  dir="ltr"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder={ui.urlPlaceholder}
                  className="min-h-[46px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--btn-primary)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isAnalyzing}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl brand-gradient px-6 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
                >
                  {isAnalyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  <span>{isAnalyzing ? ui.analyzingBtn : ui.analyzeBtn}</span>
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">{ui.examplesLabel}</span>
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => void handleLoadSampleStore()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--btn-primary)]/45 bg-[var(--purple-panel)] px-3 py-1.5 font-bold text-[var(--accent-text)] transition hover:border-[var(--btn-primary)] disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{ui.demoSampleBtn}</span>
                </button>
                {EXAMPLE_URLS.map((exUrl) => (
                  <button
                    key={exUrl}
                    type="button"
                    dir="ltr"
                    disabled={isAnalyzing}
                    onClick={() => void runUrlAudit(exUrl)}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 font-mono-tabular text-[11px] font-semibold text-[var(--text-secondary)] transition hover:border-[var(--btn-primary)] hover:text-[var(--text-primary)]"
                  >
                    {exUrl.replace('https://', '')}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">{ui.corsFallbackHint}</p>
            </div>
          )}

          {tab === 'paste' && (
            <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <label className="text-xs font-semibold text-[var(--text-secondary)] sm:shrink-0">
                  {ui.pasteBaseLabel}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={pasteBaseUrl}
                  onChange={(e) => setPasteBaseUrl(e.target.value)}
                  className="min-h-[38px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 font-mono-tabular text-xs text-[var(--text-primary)]"
                />
                <button
                  type="button"
                  onClick={() => setPasteInput(SAMPLE_HTML_SNIPPET)}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                >
                  {ui.pasteSampleBtn}
                </button>
              </div>
              <textarea
                dir="ltr"
                rows={5}
                value={pasteInput}
                onChange={(e) => setPasteInput(e.target.value)}
                placeholder={ui.pastePlaceholder}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 font-mono-tabular text-xs text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => void runPasteAudit()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl brand-gradient px-5 text-xs font-bold text-white"
                >
                  <Search className="h-4 w-4" />
                  <span>{ui.pasteAnalyzeBtn}</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'upload' && (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] p-7 text-center">
              <ImageIcon className="h-8 w-8 text-[var(--accent-text)]" />
              <p className="max-w-lg text-xs text-[var(--text-secondary)] sm:text-sm">{ui.uploadHint}</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl brand-gradient px-5 py-2.5 text-sm font-bold text-white"
                >
                  <Upload className="h-4 w-4" />
                  <span>{ui.uploadBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => void handleLoadSampleStore()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  <span>{ui.demoSampleBtn}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Inline Notice */}
      {notice && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs sm:text-sm ${
            notice.tone === 'warn'
              ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
              : 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300'
          }`}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* Live Compression Benchmark Progress */}
      {benchProgress && benchProgress.total > 0 && (
        <div className="rounded-xl border border-[var(--btn-primary)]/35 bg-[var(--purple-panel)]/40 px-4 py-3">
          <div className="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
            <span className="inline-flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-text)]" />
              <span>{ui.benchmarkingProgress(benchProgress.done, benchProgress.total)}</span>
            </span>
            <span dir="ltr" className="font-mono-tabular">
              {Math.round((benchProgress.done / benchProgress.total) * 100)}%
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/20">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 to-purple-500 transition-all duration-150"
              style={{ width: `${Math.round((benchProgress.done / benchProgress.total) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Results Dashboard */}
      {rows.length > 0 && (
        <div className="space-y-5">
          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                <span>{ui.kpiImages}</span>
                <ImageIcon className="h-4 w-4 text-[var(--accent-text)]" />
              </div>
              <p dir="ltr" className="mt-2 font-mono-tabular text-3xl font-bold text-[var(--text-primary)]">
                {summary.totalImages}
              </p>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                {summary.measuredCount > 0
                  ? `${summary.measuredCount} ${ui.measuredTag}`
                  : ui.estimatedTag}
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                <span>{ui.kpiSavings}</span>
                <Zap className="h-4 w-4 text-emerald-500" />
              </div>
              <p dir="ltr" className="mt-2 font-mono-tabular text-3xl font-bold text-emerald-500">
                {summary.savingsPct}%
              </p>
              <p dir="ltr" className="mt-1 font-mono-tabular text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                -{formatBytesReadable(summary.totalSavedBytes)}
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                <span>{ui.kpiTotalSize}</span>
                <HardDrive className="h-4 w-4 text-[var(--accent-text)]" />
              </div>
              <p dir="ltr" className="mt-2 font-mono-tabular text-lg font-bold text-[var(--text-primary)]">
                {formatBytesReadable(summary.totalOriginalBytes)}
              </p>
              <p dir="ltr" className="mt-1 font-mono-tabular text-xs font-bold text-[var(--accent-text)]">
                → {formatBytesReadable(summary.totalOptimizedBytes)}
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                <span>{ui.kpiHealth}</span>
                <Gauge className="h-4 w-4 text-[var(--accent-text)]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span dir="ltr" className={`font-mono-tabular text-3xl font-bold ${healthMeta.color}`}>
                  {summary.performanceScore}
                </span>
                <span className="text-xs font-semibold text-[var(--text-secondary)]">/100</span>
              </div>
              <span className={`mt-1.5 inline-flex rounded-md border px-2 py-0.5 text-[11px] font-bold ${healthMeta.badge}`}>
                {healthMeta.label}
              </span>
            </div>
          </div>

          {/* Load Time Comparison Panel (3G / 4G / Wi-Fi) */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                <Wifi className="h-4 w-4 text-[var(--accent-text)]" />
                <span>{ui.speedHeading}</span>
              </h3>
              {targetLabel && (
                <span dir="ltr" className="truncate font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                  {targetLabel}
                </span>
              )}
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              {summary.speeds.map((sp) => {
                const label = sp.id === '3g' ? ui.speed3g : sp.id === '4g' ? ui.speed4g : ui.speedWifi;
                const afterWidthPct = sp.beforeSec > 0 ? Math.max(4, Math.round((sp.afterSec / sp.beforeSec) * 100)) : 100;
                return (
                  <div
                    key={sp.id}
                    className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
                      <span>{label}</span>
                      <span dir="ltr" className="font-mono-tabular text-emerald-500">
                        -{sp.savedSec.toFixed(2)}{ui.secondsSuffix} ({sp.savedPct}%)
                      </span>
                    </div>
                    <div className="space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between text-[var(--text-secondary)]">
                        <span>{ui.beforeLabel}</span>
                        <span dir="ltr" className="font-mono-tabular font-bold text-rose-400">
                          {sp.beforeSec.toFixed(2)}{ui.secondsSuffix}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-black/20">
                        <div className="h-full w-full rounded-full bg-rose-500/80" />
                      </div>
                      <div className="flex items-center justify-between text-[var(--text-secondary)]">
                        <span>{ui.afterLabel}</span>
                        <span dir="ltr" className="font-mono-tabular font-bold text-emerald-500">
                          {sp.afterSec.toFixed(2)}{ui.secondsSuffix}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-black/20">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                          style={{ width: `${afterWidthPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Primary Batch ZIP Action + Filter Bar + Table */}
          <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5 sm:px-5">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['all', `${ui.filterAll} (${rows.length})`],
                    ['savings', ui.filterSavings],
                    ['legacy', `${ui.filterLegacy} (${summary.legacyCount})`],
                    ['oversized', `${ui.filterOversized} (${summary.oversizedCount})`],
                    ['no-alt', `${ui.filterNoAlt} (${summary.missingAltCount})`],
                  ] as const
                ).map(([fid, label]) => (
                  <button
                    key={fid}
                    type="button"
                    onClick={() => setFilterMode(fid)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                      filterMode === fid
                        ? 'bg-[var(--btn-primary)] text-white'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" />
                  <span>{ui.exportCsv}</span>
                </button>
                <button
                  type="button"
                  disabled={downloadableCount === 0 || isZipping}
                  onClick={() => void handleDownloadAllZip()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg brand-gradient px-4 text-xs font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
                >
                  {isZipping ? <Loader2 className="h-4 w-4 animate-spin" /> : <Archive className="h-4 w-4" />}
                  <span>
                    {isZipping
                      ? ui.zippingLabel
                      : `${ui.downloadAllZip}${downloadableCount > 0 ? ` (${downloadableCount})` : ''}`}
                  </span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs sm:text-sm">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-page)] text-[11px] font-bold text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-3 py-3 text-start">{ui.colPreview}</th>
                    <th className="px-3 py-3 text-start">{ui.colFile}</th>
                    <th className="px-3 py-3 text-start">{ui.colFormat}</th>
                    <th className="px-3 py-3 text-start">{ui.colDims}</th>
                    <th className="px-3 py-3 text-start">{ui.colOriginal}</th>
                    <th className="px-3 py-3 text-start">{ui.colOptimized}</th>
                    <th className="px-3 py-3 text-start">{ui.colSavings}</th>
                    <th className="px-3 py-3 text-start">{ui.colIssues}</th>
                    <th className="px-3 py-3 text-start">{ui.colAction}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
                        {ui.emptyFilter}
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row, idx) => {
                      const safeThumb = safeDisplayUrl(row.previewUrl);
                      return (
                        <tr key={row.id} className="hover:bg-[var(--bg-page)]/50">
                          <td className="px-3 py-2.5">
                            <div className="flex h-11 w-14 items-center justify-center overflow-hidden rounded-md border border-[var(--border-subtle)] bg-zinc-900">
                              {safeThumb ? (
                                <img
                                  src={safeThumb}
                                  alt=""
                                  loading="lazy"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <ImageIcon className="h-4 w-4 text-zinc-500" />
                              )}
                            </div>
                          </td>
                          <td className="max-w-[200px] px-3 py-2.5">
                            <p
                              dir="ltr"
                              title={row.url}
                              className="truncate font-mono-tabular text-xs font-semibold text-[var(--text-primary)]"
                            >
                              {row.fileName}
                            </p>
                            <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-[var(--text-secondary)]">
                              <span>{row.sourceKind}</span>
                              <span>·</span>
                              <span className={row.isRealBenchmark ? 'text-emerald-500' : 'text-amber-500'}>
                                {row.isRealBenchmark ? ui.measuredTag : ui.estimatedTag}
                              </span>
                            </span>
                          </td>
                          <td className="px-3 py-2.5 font-mono-tabular text-xs font-bold">
                            <span className={row.isModernFormat ? 'text-emerald-500' : 'text-amber-500'}>
                              {row.formatLabel}
                            </span>
                            {row.optimizedFormat !== 'original' && (
                              <span className="block text-[10px] font-medium text-[var(--text-secondary)]">
                                → {row.optimizedFormat.toUpperCase()}
                              </span>
                            )}
                          </td>
                          <td dir="ltr" className="px-3 py-2.5 font-mono-tabular text-xs text-[var(--text-secondary)]">
                            {row.width && row.height ? `${row.width}×${row.height}` : '—'}
                          </td>
                          <td dir="ltr" className="px-3 py-2.5 font-mono-tabular text-xs text-[var(--text-primary)]">
                            {formatBytesReadable(row.originalBytes)}
                          </td>
                          <td dir="ltr" className="px-3 py-2.5 font-mono-tabular text-xs font-bold text-[var(--accent-text)]">
                            {formatBytesReadable(row.optimizedBytes)}
                          </td>
                          <td dir="ltr" className="px-3 py-2.5 font-mono-tabular text-xs font-bold">
                            {row.savedBytes > 0 ? (
                              <span className="text-emerald-500">
                                -{formatBytesReadable(row.savedBytes)} ({row.savedPct}%)
                              </span>
                            ) : (
                              <span className="text-[var(--text-secondary)]">0%</span>
                            )}
                          </td>
                          <td className="max-w-[180px] px-3 py-2.5 text-[10px]">
                            {row.issues.length === 0 ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-emerald-500">
                                <CheckCircle2 className="h-3 w-3" />
                                <span>{ui.issueClean}</span>
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {row.issues.map((iss) => (
                                  <span
                                    key={iss}
                                    className={`rounded px-1.5 py-0.5 font-semibold ${
                                      iss === 'oversized'
                                        ? 'bg-rose-500/15 text-rose-500'
                                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                    }`}
                                  >
                                    {iss === 'legacy-format'
                                      ? ui.issueLegacy
                                      : iss === 'oversized'
                                      ? ui.issueOversized
                                      : iss === 'missing-alt'
                                      ? ui.issueNoAlt
                                      : iss === 'missing-lazy'
                                      ? ui.issueNoLazy
                                      : ui.issueNoDims}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            {row.optimizedBlob ? (
                              <button
                                type="button"
                                onClick={() => handleDownloadOne(row, idx)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--btn-primary)]/40 bg-[var(--purple-panel)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--accent-text)] transition hover:border-[var(--btn-primary)]"
                              >
                                <Download className="h-3 w-3" />
                                <span>{ui.downloadOne}</span>
                              </button>
                            ) : (
                              <span className="text-[11px] text-[var(--text-secondary)]">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/60 px-4 py-3 text-[11px] text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                <span>{ui.privacyNote}</span>
              </span>
              <div className="flex items-center gap-2">
                <span>{ui.handoffLabel}</span>
                <Link to={compressHref} className="font-bold text-[var(--accent-text)] hover:underline">
                  {ui.handoffCompress}
                </Link>
                <span>·</span>
                <Link to={convertHref} className="font-bold text-[var(--accent-text)] hover:underline">
                  {ui.handoffConvert}
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
