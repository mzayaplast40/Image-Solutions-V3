import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  ImageDown,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { EXCEL_CHART_UI } from '../../i18n/stage4ToolsStrings.ts';
import {
  CHART_THEMES,
  SAMPLE_SALES_DATASET,
  buildChartData,
  buildChartSvg,
  parseExcelOrCsvFile,
  svgToPngBlob,
  type ChartAggregation,
  type ChartThemeId,
  type ChartType,
  type ParsedTabularDataset,
} from '../../lib/excelChartEngine.ts';
import { consumeWorkflowHandoff } from '../../lib/workflowHandoff.ts';
import { WorkflowHandoffBar } from './WorkflowHandoffBar.tsx';
import { isRtlLanguage } from '../../i18n/languages.ts';

const CHART_TYPES: ChartType[] = ['bar', 'horizontal-bar', 'line', 'area', 'donut'];
const AGGREGATIONS: ChartAggregation[] = ['sum', 'avg', 'count', 'first'];

export function ExcelToChartsWorkbench() {
  const { lang } = useApp();
  const ui = EXCEL_CHART_UI[lang] ?? EXCEL_CHART_UI.en;
  const isRtl = isRtlLanguage(lang);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [dataset, setDataset] = useState<ParsedTabularDataset>(SAMPLE_SALES_DATASET);
  const [labelColumn, setLabelColumn] = useState<string>(SAMPLE_SALES_DATASET.headers[0]);
  const [valueColumns, setValueColumns] = useState<string[]>(SAMPLE_SALES_DATASET.numericColumns);
  const [chartType, setChartType] = useState<ChartType>('bar');
  const [aggregation, setAggregation] = useState<ChartAggregation>('sum');
  const [themeId, setThemeId] = useState<ChartThemeId>('aurora');
  const [title, setTitle] = useState<string>(
    lang === 'ar' ? 'تقرير المبيعات والأرباح 2026' : 'Sales & Profit Overview 2026'
  );
  const [subtitle, setSubtitle] = useState<string>(
    lang === 'ar' ? 'ملخص الأداء الربع سنوي' : 'Quarterly performance summary'
  );
  const [darkBg, setDarkBg] = useState<boolean>(true);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [showValues, setShowValues] = useState<boolean>(true);
  const [showLegend, setShowLegend] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const applyDataset = (parsed: ParsedTabularDataset) => {
    setDataset(parsed);
    const defaultLabel = parsed.headers[0];
    setLabelColumn(defaultLabel);
    const numericCandidates = parsed.numericColumns.filter((c) => c !== defaultLabel);
    const picked = numericCandidates.length > 0 ? numericCandidates.slice(0, 4) : parsed.headers.slice(1, 3);
    setValueColumns(picked.length > 0 ? picked : [parsed.headers[0]]);
    setTitle(parsed.sheetName);
    setSubtitle(`${parsed.rows.length} rows · ${parsed.headers.length} columns`);
    setErrorMsg(null);
  };

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    try {
      const parsed = await parseExcelOrCsvFile(file);
      applyDataset(parsed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse spreadsheet.');
    }
  };

  useEffect(() => {
    const handoff = consumeWorkflowHandoff('data', 'excel-to-charts-dashboard');
    if (handoff?.files?.length) {
      const file = handoff.files[0];
      if (/\.(xlsx|csv|tsv|txt)$/i.test(file.name)) {
        void handleFile(file);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleValueColumn = (col: string) => {
    setValueColumns((prev) => {
      if (prev.includes(col)) {
        return prev.length > 1 ? prev.filter((c) => c !== col) : prev;
      }
      return prev.length < 6 ? [...prev, col] : prev;
    });
  };

  const chartData = useMemo(
    () => buildChartData(dataset, labelColumn, valueColumns, aggregation),
    [dataset, labelColumn, valueColumns, aggregation]
  );

  const svgMarkup = useMemo(
    () =>
      buildChartSvg(chartData, {
        chartType,
        title,
        subtitle,
        themeId,
        darkBg,
        showGrid,
        showValues,
        showLegend,
        width: 1200,
        height: 680,
      }),
    [chartData, chartType, title, subtitle, themeId, darkBg, showGrid, showValues, showLegend]
  );

  const svgPreviewUrl = useMemo(
    () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`,
    [svgMarkup]
  );

  const downloadSvg = () => {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(title || 'chart').replace(/[^\w\u0600-\u06FF-]+/g, '_')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadPng = async () => {
    setIsExporting(true);
    try {
      const blob = await svgToPngBlob(svgMarkup, 1800, 1020);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(title || 'chart').replace(/[^\w\u0600-\u06FF-]+/g, '_')}.png`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PNG export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const buildHandoffImageFiles = async (): Promise<File[]> => {
    const blob = await svgToPngBlob(svgMarkup, 1800, 1020);
    const name = `${(title || 'excel-chart').replace(/[^\w\u0600-\u06FF-]+/g, '_')}.png`;
    return [new File([blob], name, { type: 'image/png' })];
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-6">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[var(--accent-text)] font-bold text-sm">
              <BarChart3 className="h-4 w-4" />
              <span>{ui.heading}</span>
            </div>
            <p className="text-sm text-[var(--text-secondary)]">{ui.subheading}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv,.tsv,.txt"
              className="hidden"
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--btn-primary)] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 transition cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              <span>{ui.uploadBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => applyDataset(SAMPLE_SALES_DATASET)}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]/50 transition cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{ui.loadSample}</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-500">
            {errorMsg}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Controls Column */}
        <div className="lg:col-span-4 space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div>
            <label className="block text-xs font-bold text-[var(--text-secondary)] mb-2">
              {ui.chartType}
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {CHART_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setChartType(type)}
                  className={`rounded-lg border px-2 py-2 text-xs font-bold transition cursor-pointer ${
                    chartType === type
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {ui.types[type]}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">
                {ui.labelColumn}
              </label>
              <select
                value={labelColumn}
                onChange={(e) => setLabelColumn(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
              >
                {dataset.headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">
                {ui.aggregation}
              </label>
              <select
                value={aggregation}
                onChange={(e) => setAggregation(e.target.value as ChartAggregation)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
              >
                {AGGREGATIONS.map((agg) => (
                  <option key={agg} value={agg}>
                    {ui.aggs[agg]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">
              {ui.valueColumns}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {dataset.headers.map((col) => {
                const active = valueColumns.includes(col);
                return (
                  <button
                    key={col}
                    type="button"
                    onClick={() => toggleValueColumn(col)}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {col}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">
                {ui.titleLabel}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">
                {ui.subtitleLabel}
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--text-secondary)] mb-2">
              {ui.themeLabel}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {CHART_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => setThemeId(theme.id)}
                  className={`flex flex-col items-start gap-1.5 rounded-xl border p-2 transition cursor-pointer ${
                    themeId === theme.id
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/40'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)]'
                  }`}
                >
                  <div className="flex w-full gap-0.5">
                    {theme.colors.slice(0, 4).map((hex) => (
                      <span
                        key={hex}
                        className="h-2.5 flex-1 rounded-sm"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <span className="text-[10px] font-bold text-[var(--text-primary)] truncate w-full text-start">
                    {isRtl ? theme.labelAr : theme.labelEn}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            {[
              { label: ui.darkBg, val: darkBg, set: setDarkBg },
              { label: ui.showGrid, val: showGrid, set: setShowGrid },
              { label: ui.showValues, val: showValues, set: setShowValues },
              { label: ui.showLegend, val: showLegend, set: setShowLegend },
            ].map((item) => (
              <label
                key={item.label}
                className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 font-medium text-[var(--text-primary)] cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={item.val}
                  onChange={(e) => item.set(e.target.checked)}
                  className="accent-[var(--btn-primary)]"
                />
                <span className="truncate">{item.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Live Preview & Export Column */}
        <div className="lg:col-span-8 space-y-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                <FileSpreadsheet className="h-4 w-4 text-[var(--accent-text)]" />
                <span>{dataset.sheetName}</span>
                <span>·</span>
                <span>{dataset.rows.length} rows</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void downloadPng()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--btn-primary)] px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-60 transition cursor-pointer"
                >
                  <ImageDown className="h-3.5 w-3.5" />
                  <span>{ui.downloadPng}</span>
                </button>
                <button
                  type="button"
                  onClick={downloadSvg}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--btn-primary)]/60 transition cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{ui.downloadSvg}</span>
                </button>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
              <img
                src={svgPreviewUrl}
                alt={title || ui.heading}
                className="w-full h-auto block"
              />
            </div>

            {/* Series Totals Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {chartData.seriesNames.map((name, idx) => (
                <div
                  key={name}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5"
                >
                  <div className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
                    {name}
                  </div>
                  <div className="text-sm font-extrabold font-mono text-[var(--text-primary)] mt-0.5">
                    {chartData.totals[idx]?.toLocaleString() ?? 0}
                  </div>
                  <div className="text-[10px] text-[var(--accent-text)]">{ui.totalLabel}</div>
                </div>
              ))}
            </div>

            <WorkflowHandoffBar
              kind="image"
              getFiles={buildHandoffImageFiles}
              sourceLabel={ui.heading}
            />

            <p className="text-[11px] text-[var(--text-secondary)]">{ui.localNote}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
