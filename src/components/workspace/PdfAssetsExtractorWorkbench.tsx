import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  Mail,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  buildImagesZipBlob,
  buildLinksCsv,
  buildLinksTxt,
  buildSamplePdfWithAssets,
  deduplicatePdfLinks,
  extractPdfAssetsBrowser,
  formatBytesCompact,
  type PdfAssetsExtractionResult,
  type PdfLinkType,
} from '../../lib/pdfAssetsExtractorEngine.ts';

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1800);
}

export function PdfAssetsExtractorWorkbench() {
  const { t } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<PdfAssetsExtractionResult | null>(null);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});

  const [activeTab, setActiveTab] = useState<'links' | 'images'>('links');
  const [linkQuery, setLinkQuery] = useState('');
  const [linkFilter, setLinkFilter] = useState<'all' | 'annotation' | 'text' | PdfLinkType>('all');
  const [dedupeLinks, setDedupeLinks] = useState(true);
  const [minImgWidth, setMinImgWidth] = useState<number>(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [zipping, setZipping] = useState(false);

  // Build & revoke blob preview URLs for extracted images
  useEffect(() => {
    if (!result) {
      setImageUrls({});
      return;
    }
    const created: Record<string, string> = {};
    for (const img of result.images) {
      const blob = new Blob([img.bytes.slice()], { type: img.mimeType });
      created[img.id] = URL.createObjectURL(blob);
    }
    setImageUrls(created);
    return () => {
      Object.values(created).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [result]);

  const handleProcessBytes = async (fileName: string, bytes: Uint8Array) => {
    setBusy(true);
    setErrorMsg('');
    setProgressText(t('جارٍ فحص ملف PDF محلياً...', 'Scanning PDF locally...'));
    try {
      const extracted = await extractPdfAssetsBrowser(fileName, bytes, (stage, page, total) => {
        if (stage === 'links') {
          setProgressText(
            t(
              `استخراج الروابط من الصفحة ${page || 1} من ${total || 1}...`,
              `Scanning links on page ${page || 1} of ${total || 1}...`
            )
          );
        } else {
          setProgressText(
            t('جارٍ استخراج الصور المدمجة بجودتها الأصلية...', 'Extracting original-quality embedded images...')
          );
        }
      });
      setResult(extracted);
      if (extracted.links.length === 0 && extracted.images.length > 0) {
        setActiveTab('images');
      } else {
        setActiveTab('links');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t('تعذّر قراءة ملف PDF. تأكد من أن الملف غير تالف.', 'Failed to read PDF file. Ensure it is not corrupted.')
      );
    } finally {
      setBusy(false);
      setProgressText('');
    }
  };

  const handleFile = async (file?: File) => {
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setErrorMsg(t('يرجى اختيار ملف PDF صالح.', 'Please select a valid PDF file.'));
      return;
    }
    const buf = await file.arrayBuffer();
    await handleProcessBytes(file.name, new Uint8Array(buf));
  };

  const handleLoadSample = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      const sampleBytes = await buildSamplePdfWithAssets();
      await handleProcessBytes('sample-catalog-links-images.pdf', sampleBytes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('تعذّر إنشاء الملف التجريبي.', 'Could not create sample PDF.'));
      setBusy(false);
    }
  };

  const filteredLinks = useMemo(() => {
    if (!result) return [];
    let list = dedupeLinks ? deduplicatePdfLinks(result.links) : result.links;
    if (linkFilter === 'annotation' || linkFilter === 'text') {
      list = list.filter((l) => l.source === linkFilter);
    } else if (linkFilter !== 'all') {
      list = list.filter((l) => l.type === linkFilter);
    }
    const q = linkQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (l) => l.url.toLowerCase().includes(q) || l.domain.toLowerCase().includes(q) || String(l.pageNumber) === q
      );
    }
    return list;
  }, [result, dedupeLinks, linkFilter, linkQuery]);

  const filteredImages = useMemo(() => {
    if (!result) return [];
    return result.images.filter((img) => Math.max(img.widthPx, img.heightPx) >= minImgWidth);
  }, [result, minImgWidth]);

  const baseName = result ? result.fileName.replace(/\.pdf$/i, '') : 'pdf-assets';

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
  };

  const handleDownloadCsv = () => {
    const csv = buildLinksCsv(filteredLinks, true);
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${baseName}-links.csv`);
  };

  const handleDownloadTxt = () => {
    const txt = buildLinksTxt(filteredLinks, true);
    downloadBlob(new Blob([txt], { type: 'text/plain;charset=utf-8' }), `${baseName}-links.txt`);
  };

  const handleDownloadAllZip = async () => {
    if (!result || filteredImages.length === 0) return;
    setZipping(true);
    try {
      const zipBlob = await buildImagesZipBlob(filteredImages, result.links);
      downloadBlob(zipBlob, `${baseName}-images-and-links.zip`);
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="space-y-5">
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
          handleFile(e.dataTransfer.files?.[0]);
        }}
        className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
          isDragging
            ? 'border-[var(--accent-text)] bg-[var(--accent-text)]/10'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <div className="mx-auto flex max-w-xl flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-page)] border border-[var(--border-subtle)]">
            {busy ? (
              <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-text)]" />
            ) : (
              <Upload className="h-6 w-6 text-[var(--accent-text)]" />
            )}
          </div>
          <div>
            <p className="text-sm font-bold text-[var(--text-primary)]">
              {busy
                ? progressText
                : t(
                    'اسحب وأفلت ملف PDF هنا لاستخراج الروابط والصور محلياً',
                    'Drop a PDF file here to extract hyperlinks & original images locally'
                  )}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {t(
                'معالجة 100% داخل متصفحك — لا يتم رفع أي صفحة أو رابط أو صورة إلى الإنترنت.',
                '100% browser-local processing — zero files, URLs, or images ever leave your device.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="brand-gradient inline-flex min-h-[38px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
            >
              <FileText className="h-4 w-4" />
              <span>{t('اختر ملف PDF', 'Choose PDF File')}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleLoadSample}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>{t('تجربة بملف PDF نموذجي', 'Try Sample PDF')}</span>
            </button>
            {result && (
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setErrorMsg('');
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-rose-500 cursor-pointer hover:bg-rose-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t('مسح', 'Clear')}</span>
              </button>
            )}
          </div>
          {errorMsg && (
            <p className="mt-2 rounded-lg bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-500">
              {errorMsg}
            </p>
          )}
        </div>
      </div>

      {/* Results Dashboard */}
      {result && (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                {t('عدد الصفحات', 'Total Pages')}
              </p>
              <p className="mt-1 font-mono-tabular text-xl font-extrabold text-[var(--text-primary)]">
                {result.pageCount}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                {t('الروابط المستخرجة', 'Extracted Links')}
              </p>
              <p className="mt-1 font-mono-tabular text-xl font-extrabold text-[var(--accent-text)]">
                {result.links.length}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                {t('الصور المدمجة', 'Embedded Images')}
              </p>
              <p className="mt-1 font-mono-tabular text-xl font-extrabold text-emerald-500">
                {result.images.length}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                {t('حجم الصور الإجمالي', 'Total Images Size')}
              </p>
              <p className="mt-1 font-mono-tabular text-xl font-extrabold text-[var(--text-primary)]">
                {formatBytesCompact(result.totalImagesBytes)}
              </p>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
            <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
              <button
                type="button"
                onClick={() => setActiveTab('links')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                  activeTab === 'links'
                    ? 'brand-gradient text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>
                  {t('الروابط التشعبية', 'Hyperlinks')} ({result.links.length})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('images')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                  activeTab === 'images'
                    ? 'brand-gradient text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>
                  {t('الصور الأصلية', 'Original Images')} ({result.images.length})
                </span>
              </button>
            </div>

            {activeTab === 'links' ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={filteredLinks.length === 0}
                  onClick={() => handleCopy('all-links', filteredLinks.map((l) => l.url).join('\n'))}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)] disabled:opacity-50"
                >
                  {copiedId === 'all-links' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedId === 'all-links' ? t('تم النسخ', 'Copied') : t('نسخ الكل', 'Copy All')}</span>
                </button>
                <button
                  type="button"
                  disabled={filteredLinks.length === 0}
                  onClick={handleDownloadCsv}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)] disabled:opacity-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" />
                  <span>{t('تصدير CSV', 'Export CSV')}</span>
                </button>
                <button
                  type="button"
                  disabled={filteredLinks.length === 0}
                  onClick={handleDownloadTxt}
                  className="brand-gradient inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t('تصدير TXT', 'Export TXT')}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={filteredImages.length === 0 || zipping}
                onClick={handleDownloadAllZip}
                className="brand-gradient inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {zipping ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileArchive className="h-3.5 w-3.5" />}
                <span>{t('تحميل الكل ZIP', 'Download All ZIP')}</span>
              </button>
            )}
          </div>

          {/* LINKS TAB */}
          {activeTab === 'links' && (
            <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative min-w-[200px] flex-1 max-w-sm">
                  <Search className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3 h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  <input
                    type="text"
                    value={linkQuery}
                    onChange={(e) => setLinkQuery(e.target.value)}
                    placeholder={t('تصفية حسب الرابط أو النطاق أو رقم الصفحة...', 'Filter by URL, domain, or page...')}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] py-2 ps-8 pe-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-text)]"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', t('الكل', 'All')],
                      ['annotation', t('روابط قابلة للنقر', 'Clickable')],
                      ['text', t('روابط نصية', 'Plain Text')],
                      ['web', t('ويب', 'Web')],
                      ['email', t('بريد', 'Email')],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setLinkFilter(key)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer border ${
                        linkFilter === key
                          ? 'border-[var(--accent-text)] bg-[var(--accent-text)]/15 text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                  <label className="ms-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dedupeLinks}
                      onChange={(e) => setDedupeLinks(e.target.checked)}
                      className="rounded border-[var(--border-subtle)]"
                    />
                    <span>{t('إزالة المكرر', 'Deduplicate')}</span>
                  </label>
                </div>
              </div>

              {filteredLinks.length === 0 ? (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-8 text-center text-xs text-[var(--text-secondary)]">
                  {t('لم يتم العثور على روابط مطابقة في هذا الملف.', 'No matching hyperlinks found in this PDF.')}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
                  <table className="w-full text-start text-xs">
                    <thead className="bg-[var(--bg-page)] text-[11px] text-[var(--text-secondary)]">
                      <tr>
                        <th className="px-3 py-2.5 text-start font-semibold">{t('صفحة', 'Page')}</th>
                        <th className="px-3 py-2.5 text-start font-semibold">{t('الرابط / البريد', 'URL / Email')}</th>
                        <th className="px-3 py-2.5 text-start font-semibold">{t('المصدر', 'Source')}</th>
                        <th className="px-3 py-2.5 text-end font-semibold">{t('نسخ', 'Copy')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {filteredLinks.map((lnk) => (
                        <tr key={lnk.id} className="hover:bg-[var(--bg-page)]/60">
                          <td className="whitespace-nowrap px-3 py-2 font-mono-tabular font-bold text-[var(--text-primary)]">
                            #{lnk.pageNumber}
                          </td>
                          <td className="max-w-[440px] truncate px-3 py-2 font-mono text-[11px] text-[var(--accent-text)]" dir="ltr">
                            <span className="inline-flex items-center gap-1.5">
                              {lnk.type === 'email' ? (
                                <Mail className="h-3 w-3 shrink-0" />
                              ) : (
                                <Link2 className="h-3 w-3 shrink-0" />
                              )}
                              <span className="truncate">{lnk.url}</span>
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2">
                            <span
                              className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                lnk.source === 'annotation'
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                              }`}
                            >
                              {lnk.source === 'annotation'
                                ? t('قابل للنقر', 'Annotation')
                                : t('نصي', 'Inline Text')}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-end">
                            <button
                              type="button"
                              onClick={() => handleCopy(lnk.id, lnk.url)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                              title={t('نسخ الرابط', 'Copy URL')}
                            >
                              {copiedId === lnk.id ? (
                                <Check className="h-3.5 w-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* IMAGES TAB */}
          {activeTab === 'images' && (
            <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  {t(
                    'الصور المستخرجة بالدقة الأصلية المدمجة داخل الملف',
                    'Images extracted at their original embedded resolution'
                  )}
                </p>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      [0, t('الكل', 'All')],
                      [300, t('≥ 300px', '≥ 300px')],
                      [800, t('≥ 800px (HD)', '≥ 800px (HD)')],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setMinImgWidth(val)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        minImgWidth === val
                          ? 'border-[var(--accent-text)] bg-[var(--accent-text)]/15 text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredImages.length === 0 ? (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-8 text-center text-xs text-[var(--text-secondary)]">
                  {t('لا توجد صور مدمجة مطابقة للفلتر في هذا الملف.', 'No embedded images match this filter.')}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredImages.map((img) => {
                    const ext = img.mimeType === 'image/jpeg' ? 'JPG' : 'PNG';
                    return (
                      <div
                        key={img.id}
                        className="flex flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]"
                      >
                        <div className="relative flex h-44 items-center justify-center bg-[repeating-conic-gradient(rgba(148,163,184,0.12)_0%_25%,transparent_0%_50%)] bg-[length:16px_16px] p-2">
                          {imageUrls[img.id] && (
                            <img
                              src={imageUrls[img.id]}
                              alt={img.fileName}
                              className="max-h-full max-w-full object-contain rounded"
                            />
                          )}
                          <span className="absolute top-2 start-2 rounded-md bg-black/70 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                            P{img.pageNumber} • {ext}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 p-3">
                          <div className="min-w-0">
                            <p className="truncate font-mono text-[11px] font-bold text-[var(--text-primary)]">
                              {img.widthPx} × {img.heightPx} px
                            </p>
                            <p className="text-[10px] text-[var(--text-secondary)]">
                              {formatBytesCompact(img.bytes.byteLength)} •{' '}
                              {img.extractionMethod === 'raw-dct-jpeg'
                                ? t('JPEG أصلي بلا فقدان', 'Lossless Raw JPEG')
                                : t('PNG أصلي', 'Decoded PNG')}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              downloadBlob(new Blob([img.bytes.slice()], { type: img.mimeType }), img.fileName)
                            }
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
                          >
                            <Download className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                            <span>{t('تحميل', 'Save')}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
