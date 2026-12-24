import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calculator,
  Camera,
  Download,
  Loader2,
  Plus,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { RECEIPT_SCANNER_UI } from '../../i18n/stage3ToolsStrings.ts';
import {
  buildScannedReceiptsPdf,
  computeExpenseSummary,
  renderEnhancedReceiptCanvas,
  type ReceiptPageItem,
  type ScanFilterPreset,
} from '../../lib/receiptScannerEngine.ts';
import { uint8ArrayToPdfFile } from '../../lib/workflowHandoff.ts';
import { WorkflowHandoffBar } from './WorkflowHandoffBar.tsx';

function createSampleReceiptDataUrl(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="1060" viewBox="0 0 760 1060">
    <rect width="760" height="1060" fill="#e2dfd5"/>
    <rect x="65" y="55" width="630" height="950" rx="10" fill="#f7f5ef" stroke="#c8c2b4" stroke-width="3"/>
    <text x="380" y="135" text-anchor="middle" font-family="Courier New, monospace" font-size="36" font-weight="700" fill="#2c2a26">CITY MARKET &amp; OFFICE</text>
    <text x="380" y="176" text-anchor="middle" font-family="Courier New, monospace" font-size="20" fill="#57534a">Receipt #48219  •  2026-12-24</text>
    <line x1="110" y1="210" x2="650" y2="210" stroke="#78716c" stroke-dasharray="8 8" stroke-width="2"/>
    <text x="120" y="275" font-family="Courier New, monospace" font-size="24" fill="#292524">A4 Paper Pack (2x)</text>
    <text x="640" y="275" text-anchor="end" font-family="Courier New, monospace" font-size="24" fill="#292524">24.00</text>
    <text x="120" y="335" font-family="Courier New, monospace" font-size="24" fill="#292524">Printer Ink Black</text>
    <text x="640" y="335" text-anchor="end" font-family="Courier New, monospace" font-size="24" fill="#292524">48.50</text>
    <text x="120" y="395" font-family="Courier New, monospace" font-size="24" fill="#292524">Desk Organizer Set</text>
    <text x="640" y="395" text-anchor="end" font-family="Courier New, monospace" font-size="24" fill="#292524">32.00</text>
    <text x="120" y="455" font-family="Courier New, monospace" font-size="24" fill="#292524">USB-C Hub Adapter</text>
    <text x="640" y="455" text-anchor="end" font-family="Courier New, monospace" font-size="24" fill="#292524">45.00</text>
    <line x1="110" y1="510" x2="650" y2="510" stroke="#78716c" stroke-dasharray="8 8" stroke-width="2"/>
    <text x="120" y="575" font-family="Courier New, monospace" font-size="26" font-weight="700" fill="#1c1917">SUBTOTAL</text>
    <text x="640" y="575" text-anchor="end" font-family="Courier New, monospace" font-size="26" font-weight="700" fill="#1c1917">149.50</text>
    <text x="120" y="625" font-family="Courier New, monospace" font-size="22" fill="#44403c">TAX (15%)</text>
    <text x="640" y="625" text-anchor="end" font-family="Courier New, monospace" font-size="22" fill="#44403c">22.43</text>
    <line x1="110" y1="665" x2="650" y2="665" stroke="#1c1917" stroke-width="3"/>
    <text x="120" y="725" font-family="Courier New, monospace" font-size="34" font-weight="700" fill="#0c0a09">TOTAL DUE</text>
    <text x="640" y="725" text-anchor="end" font-family="Courier New, monospace" font-size="34" font-weight="700" fill="#0c0a09">171.93</text>
    <text x="380" y="840" text-anchor="middle" font-family="Courier New, monospace" font-size="18" fill="#78716c">Thank you for your business!</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function loadImg(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = url;
  });
}

export function ReceiptScannerWorkbench() {
  const { lang } = useApp();
  const s = RECEIPT_SCANNER_UI[lang] ?? RECEIPT_SCANNER_UI.en;

  const [pages, setPages] = useState<ReceiptPageItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [taxPercent, setTaxPercent] = useState(15);
  const [currency, setCurrency] = useState('USD');
  const [includeSummary, setIncludeSummary] = useState(true);
  const [reportTitle, setReportTitle] = useState('Scanned Receipts Report');
  const [exporting, setExporting] = useState(false);
  const [lastPdfBytes, setLastPdfBytes] = useState<Uint8Array | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const previewContainerRef = useRef<HTMLCanvasElement>(null);
  const urlsRef = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      urlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const addFiles = useCallback((files: FileList | File[]) => {
    const arr = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (!arr.length) return;
    const newItems: ReceiptPageItem[] = arr.map((file, idx) => {
      const url = URL.createObjectURL(file);
      urlsRef.current.push(url);
      return {
        id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        objectUrl: url,
        filter: 'magic-color',
        brightness: 4,
        contrast: 12,
        rotation: 0,
        amount: '',
        label: file.name.replace(/\.[^.]+$/, ''),
      };
    });
    setPages((prev) => {
      const next = [...prev, ...newItems];
      return next;
    });
    setSelectedId((prev) => prev ?? newItems[0].id);
    setLastPdfBytes(null);
  }, []);

  const handleLoadSample = () => {
    const sampleItem: ReceiptPageItem = {
      id: `sample-${Date.now()}`,
      name: 'Sample Receipt',
      objectUrl: createSampleReceiptDataUrl(),
      filter: 'receipt-crisp',
      brightness: 0,
      contrast: 10,
      rotation: 0,
      amount: '149.50',
      label: 'City Market & Office',
    };
    setPages((prev) => [...prev, sampleItem]);
    setSelectedId(sampleItem.id);
    setLastPdfBytes(null);
  };

  const selectedPage = useMemo(
    () => pages.find((p) => p.id === selectedId) ?? pages[0] ?? null,
    [pages, selectedId]
  );

  // Render live enhanced preview of selected page
  useEffect(() => {
    let active = true;
    const canvas = previewContainerRef.current;
    if (!selectedPage || !canvas) return;
    loadImg(selectedPage.objectUrl)
      .then((img) => renderEnhancedReceiptCanvas(img, selectedPage, 1000))
      .then((rendered) => {
        if (!active || !previewContainerRef.current) return;
        const target = previewContainerRef.current;
        target.width = rendered.width;
        target.height = rendered.height;
        const ctx = target.getContext('2d');
        ctx?.drawImage(rendered, 0, 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedPage]);

  const updatePage = (id: string, patch: Partial<ReceiptPageItem>) => {
    setPages((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    setLastPdfBytes(null);
  };

  const applyFilterToAll = () => {
    if (!selectedPage) return;
    setPages((prev) =>
      prev.map((p) => ({
        ...p,
        filter: selectedPage.filter,
        brightness: selectedPage.brightness,
        contrast: selectedPage.contrast,
      }))
    );
    setLastPdfBytes(null);
  };

  const movePage = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
    setLastPdfBytes(null);
  };

  const removePage = (id: string) => {
    setPages((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (selectedId === id) {
        setSelectedId(next[0]?.id ?? null);
      }
      return next;
    });
    setLastPdfBytes(null);
  };

  const summary = useMemo(
    () => computeExpenseSummary(pages.map((p) => p.amount), taxPercent),
    [pages, taxPercent]
  );

  const buildPdfBytes = async (): Promise<Uint8Array> => {
    const renderedPages: Array<{ canvas: HTMLCanvasElement; label: string; amount: string }> = [];
    for (const p of pages) {
      const img = await loadImg(p.objectUrl);
      const canvas = await renderEnhancedReceiptCanvas(img, p, 1650);
      renderedPages.push({ canvas, label: p.label, amount: p.amount });
    }
    const bytes = await buildScannedReceiptsPdf({
      pages: renderedPages,
      includeSummaryPage: includeSummary,
      summary,
      currency,
      reportTitle,
    });
    setLastPdfBytes(bytes);
    return bytes;
  };

  const handleExportPdf = async () => {
    if (!pages.length || exporting) return;
    setExporting(true);
    try {
      const bytes = await buildPdfBytes();
      const file = uint8ArrayToPdfFile(bytes, `${reportTitle.toLowerCase().replace(/\s+/g, '-') || 'scanned-receipts'}.pdf`);
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setExporting(false);
    }
  };

  const getHandoffPdfFiles = async (): Promise<File[]> => {
    if (!pages.length) return [];
    const bytes = lastPdfBytes ?? (await buildPdfBytes());
    return [uint8ArrayToPdfFile(bytes, 'scanned-receipts.pdf')];
  };

  const filterKeys: ScanFilterPreset[] = [
    'original',
    'magic-color',
    'grayscale',
    'bw-document',
    'receipt-crisp',
  ];

  return (
    <div className="space-y-5">
      {/* Hidden File & Camera Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-[var(--text-primary)]">{s.heading}</h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{s.subheading}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg brand-gradient px-4 text-xs font-bold text-white hover:opacity-90 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{s.addPhotos}</span>
          </button>
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <Camera className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{s.captureCamera}</span>
          </button>
          <button
            type="button"
            onClick={handleLoadSample}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{s.loadSample}</span>
          </button>
        </div>
      </div>

      {pages.length === 0 ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
          <Camera className="h-12 w-12 text-[var(--accent-text)] opacity-60" />
          <p className="max-w-md text-sm text-[var(--text-secondary)]">{s.emptyState}</p>
          <button
            type="button"
            onClick={handleLoadSample}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{s.loadSample}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Pages Strip */}
          <div className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 lg:col-span-3">
            <div className="flex items-center justify-between px-1">
              <p className="text-xs font-bold text-[var(--text-primary)]">{s.pagesTitle}</p>
              <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                {pages.length} {s.pageCount}
              </span>
            </div>
            <div className="max-h-[460px] space-y-2 overflow-y-auto pe-1">
              {pages.map((p, idx) => {
                const active = selectedPage?.id === p.id;
                return (
                  <div
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className={`cursor-pointer rounded-xl border p-2 transition-colors ${
                      active
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/45'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <img
                        src={p.objectUrl}
                        alt={p.name}
                        className="h-14 w-11 rounded object-cover bg-white"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-bold text-[var(--text-primary)]">
                          #{idx + 1} · {p.label || p.name}
                        </p>
                        <p className="mt-0.5 text-[10px] font-mono text-[var(--accent-text)]">
                          {p.amount ? `${p.amount} ${currency}` : '—'}
                        </p>
                      </div>
                    </div>
                    <div className="mt-1.5 flex items-center justify-end gap-1">
                      <button
                        type="button"
                        title={s.moveUp}
                        disabled={idx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          movePage(idx, -1);
                        }}
                        className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title={s.moveDown}
                        disabled={idx === pages.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          movePage(idx, 1);
                        }}
                        className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title={s.removePage}
                        onClick={(e) => {
                          e.stopPropagation();
                          removePage(p.id);
                        }}
                        className="rounded p-1 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Center Enhanced Preview */}
          <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:col-span-5">
            <div className="flex min-h-[360px] flex-1 items-center justify-center overflow-hidden rounded-xl bg-[var(--bg-page)] p-3">
              <canvas
                ref={previewContainerRef}
                className="max-h-[460px] w-auto max-w-full rounded-lg bg-white shadow-lg"
              />
            </div>

            {selectedPage && (
              <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text-primary)]">{s.filterLabel}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updatePage(selectedPage.id, { rotation: (selectedPage.rotation + 90) % 360 })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer"
                    >
                      <RotateCw className="h-3 w-3" />
                      <span>{s.rotate}</span>
                    </button>
                    <button
                      type="button"
                      onClick={applyFilterToAll}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-text)] cursor-pointer"
                    >
                      {s.applyAll}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                  {filterKeys.map((fk) => (
                    <button
                      key={fk}
                      type="button"
                      onClick={() => updatePage(selectedPage.id, { filter: fk })}
                      className={`rounded-lg border px-1.5 py-1.5 text-[10px] font-semibold cursor-pointer ${
                        selectedPage.filter === fk
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/70 text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {s.filters[fk]}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="text-[var(--text-secondary)]">{s.brightness}</span>
                      <span className="font-mono font-bold text-[var(--text-primary)]">
                        {selectedPage.brightness}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-40}
                      max={40}
                      value={selectedPage.brightness}
                      onChange={(e) =>
                        updatePage(selectedPage.id, { brightness: Number(e.target.value) })
                      }
                      className="w-full accent-[var(--btn-primary)]"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="text-[var(--text-secondary)]">{s.contrast}</span>
                      <span className="font-mono font-bold text-[var(--text-primary)]">
                        {selectedPage.contrast}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-40}
                      max={60}
                      value={selectedPage.contrast}
                      onChange={(e) =>
                        updatePage(selectedPage.id, { contrast: Number(e.target.value) })
                      }
                      className="w-full accent-[var(--btn-primary)]"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right: Expense Calculator + PDF Export */}
          <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:col-span-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <Calculator className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{s.expenseCalcTitle}</span>
            </div>

            {selectedPage && (
              <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {s.noteLabel}
                  </label>
                  <input
                    type="text"
                    value={selectedPage.label}
                    onChange={(e) => updatePage(selectedPage.id, { label: e.target.value })}
                    placeholder={s.notePlaceholder}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {s.amountLabel} ({currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    dir="ltr"
                    value={selectedPage.amount}
                    onChange={(e) => updatePage(selectedPage.id, { amount: e.target.value })}
                    placeholder="0.00"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-mono text-[var(--text-primary)]"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                  {s.taxLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  dir="ltr"
                  value={taxPercent}
                  onChange={(e) => setTaxPercent(Number(e.target.value) || 0)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs font-mono text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                  {s.currencyLabel}
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="SAR">SAR</option>
                  <option value="AED">AED</option>
                  <option value="EGP">EGP</option>
                  <option value="GBP">GBP</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-xs">
              <div className="flex justify-between text-[var(--text-secondary)]">
                <span>{s.subtotal}</span>
                <span className="font-mono font-semibold text-[var(--text-primary)]">
                  {summary.subtotal.toFixed(2)} {currency}
                </span>
              </div>
              <div className="flex justify-between text-[var(--text-secondary)]">
                <span>
                  {s.taxAmount} ({summary.taxPercent}%)
                </span>
                <span className="font-mono font-semibold text-[var(--text-primary)]">
                  {summary.taxAmount.toFixed(2)} {currency}
                </span>
              </div>
              <div className="flex justify-between border-t border-[var(--border-subtle)] pt-2 text-sm font-bold text-[var(--accent-text)]">
                <span>{s.grandTotal}</span>
                <span className="font-mono">
                  {summary.grandTotal.toFixed(2)} {currency}
                </span>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                {s.reportTitle}
              </label>
              <input
                type="text"
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              />
            </div>

            <label className="flex items-start gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5 text-xs text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={includeSummary}
                onChange={(e) => setIncludeSummary(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--btn-primary)]"
              />
              <span>{s.includeSummary}</span>
            </label>

            <button
              type="button"
              disabled={!pages.length || exporting}
              onClick={() => void handleExportPdf()}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl brand-gradient px-4 text-sm font-bold text-white shadow-sm hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              <span>{exporting ? s.exporting : s.exportPdf}</span>
            </button>

            <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              <span>{s.localNote}</span>
            </div>
          </div>
        </div>
      )}

      {pages.length > 0 && (
        <WorkflowHandoffBar
          kind="pdf"
          getFiles={getHandoffPdfFiles}
          sourceLabel={s.heading}
        />
      )}
    </div>
  );
}
