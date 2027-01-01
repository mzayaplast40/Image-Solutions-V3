import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Columns2,
  Download,
  FileArchive,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Info,
  Loader2,
  Presentation,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { getWordPdfProStrings } from '../../i18n/wordPdfProStrings.ts';
import { formatBytes } from '../../lib/imageEngine.ts';
import {
  buildSamplePdfForOfficeBrowser,
  convertPdfToDocxProBrowser,
  convertPdfToOfficeBrowser,
  convertWordPdfBatchBrowser,
  renderHtmlToPaginatedPdfBrowser,
  renderPptxSlidesToPdfBrowser,
  renderSheetsToPaginatedPdfBrowser,
  type PdfToOfficeConversionResult,
  type RenderedPdfOutputBundle,
  type WordPdfBatchResult,
  type WordPdfProConversionResult,
} from '../../lib/pdfOfficeBrowser.ts';
import {
  buildSampleOfficeFileByPair,
  buildXlsxFromTables,
  parseCsvToStructuredSheet,
  parseDocxToStructuredHtml,
  parsePptxPresentation,
  parseXlsxWorkbook,
  sanitizeHtmlForPdfConversion,
  serializeTableToCsv,
  type OfficeConversionDirection,
  type OfficeConversionWarning,
  type OfficePairId,
  type ParsedPptxSlide,
  type ParsedSpreadsheetSheet,
  type PptxReconstructionMode,
} from '../../lib/pdfOfficeEngine.ts';
import {
  buildConversionReportHtml,
  buildConversionReportJson,
  extractDocxMetaForPdf,
  type DocxToPdfProOptions,
  type LayoutBlock,
  type PageMarginsPreset,
  type PdfPageSizePreset,
  type WordPdfConversionReport,
  type WordPdfFidelityMode,
  type WordPdfOcrLangOption,
} from '../../lib/wordPdfProEngine.ts';
import type { PdfDetectedTable } from '../../lib/pdfExtractEngine.ts';
import { consumeWorkflowHandoff } from '../../lib/workflowHandoff.ts';

interface PdfOfficeWorkbenchProps {
  initialPair?: OfficePairId;
  initialDirection?: OfficeConversionDirection;
}

const MAX_OFFICE_FILE_BYTES = 100 * 1024 * 1024;
const MAX_BATCH_FILES = 20;

function triggerTextDownload(text: string, mimeType: string, filename: string) {
  triggerBytesDownload(new TextEncoder().encode(text), mimeType, filename);
}

function triggerBytesDownload(bytes: Uint8Array, mimeType: string, filename: string) {
  const safe = new Uint8Array(bytes);
  const blob = new Blob([safe], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const PAIR_META: Array<{
  id: OfficePairId;
  labelAr: string;
  labelEn: string;
  officeExt: string;
  officeLabelAr: string;
  officeLabelEn: string;
  acceptAttr: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'word',
    labelAr: 'Word ↔ PDF',
    labelEn: 'Word ↔ PDF',
    officeExt: '.docx',
    officeLabelAr: 'مستند Word (.docx)',
    officeLabelEn: 'Word (.docx)',
    acceptAttr: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    icon: FileText,
  },
  {
    id: 'excel',
    labelAr: 'Excel ↔ PDF',
    labelEn: 'Excel ↔ PDF',
    officeExt: '.xlsx',
    officeLabelAr: 'جدول Excel (.xlsx)',
    officeLabelEn: 'Excel (.xlsx)',
    acceptAttr: '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    icon: FileSpreadsheet,
  },
  {
    id: 'powerpoint',
    labelAr: 'PowerPoint ↔ PDF',
    labelEn: 'PowerPoint ↔ PDF',
    officeExt: '.pptx',
    officeLabelAr: 'عرض PowerPoint (.pptx)',
    officeLabelEn: 'PowerPoint (.pptx)',
    acceptAttr: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation',
    icon: Presentation,
  },
  {
    id: 'csv',
    labelAr: 'CSV ↔ PDF',
    labelEn: 'CSV ↔ PDF',
    officeExt: '.csv',
    officeLabelAr: 'جدول بيانات (.csv)',
    officeLabelEn: 'CSV (.csv)',
    acceptAttr: '.csv,text/csv',
    icon: Table2,
  },
  {
    id: 'html',
    labelAr: 'HTML ↔ PDF',
    labelEn: 'HTML ↔ PDF',
    officeExt: '.html',
    officeLabelAr: 'صفحة ويب (.html)',
    officeLabelEn: 'HTML (.html)',
    acceptAttr: '.html,.htm,text/html',
    icon: FileCode2,
  },
];

export function PdfOfficeWorkbench({
  initialPair = 'word',
  initialDirection = 'office-to-pdf',
}: PdfOfficeWorkbenchProps) {
  const { lang, t } = useApp();
  const proLabels = getWordPdfProStrings(lang);
  const isUiRtl = lang === 'ar' || lang === 'ur';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const batchInputRef = useRef<HTMLInputElement>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const batchAbortRef = useRef<AbortController | null>(null);

  const [activePair, setActivePair] = useState<OfficePairId>(initialPair);
  const [direction, setDirection] = useState<OfficeConversionDirection>(initialDirection);

  const [sourceFile, setSourceFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [htmlInputCode, setHtmlInputCode] = useState(
    '<!DOCTYPE html>\n<html lang="ar" dir="rtl">\n<body>\n  <h1>تقرير HTML إلى PDF</h1>\n  <p>ألصق كود HTML أو ارفع ملفًا لتحويله محليًا إلى PDF.</p>\n</body>\n</html>'
  );

  // Shared & pair options
  const [sheetOrientation, setSheetOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [runOcrIfScanned, setRunOcrIfScanned] = useState(true);
  const [pptxMode, setPptxMode] = useState<PptxReconstructionMode>('visual-slides');
  const [forceRtl, setForceRtl] = useState(lang === 'ar' || lang === 'ur');

  // Word <-> PDF Pro options
  const [fidelityMode, setFidelityMode] = useState<WordPdfFidelityMode>('balanced');
  const [ocrLang, setOcrLang] = useState<WordPdfOcrLangOption>('auto');
  const [pdfPageSize, setPdfPageSize] = useState<PdfPageSizePreset>('A4');
  const [pdfMargins, setPdfMargins] = useState<PageMarginsPreset>('normal');
  const [includeHeader, setIncludeHeader] = useState(false);
  const [headerText, setHeaderText] = useState('');
  const [includeFooter, setIncludeFooter] = useState(false);
  const [footerText, setFooterText] = useState('');
  const [includePageNumbers, setIncludePageNumbers] = useState(true);
  const [pdfAMetadata, setPdfAMetadata] = useState(false);
  const [showSplitView, setShowSplitView] = useState(true);
  const [activeSplitPage, setActiveSplitPage] = useState(1);

  // Previews & Outputs
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [progressPercent, setProgressPercent] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<OfficeConversionWarning[]>([]);

  // Office -> PDF results
  const [parsedDocxPreview, setParsedDocxPreview] = useState<{
    text: string;
    isRtl: boolean;
    paragraphs: number;
    tables: number;
  } | null>(null);
  const [docxToPdfReport, setDocxToPdfReport] = useState<WordPdfConversionReport | null>(null);
  const [parsedSheets, setParsedSheets] = useState<ParsedSpreadsheetSheet[]>([]);
  const [parsedSlides, setParsedSlides] = useState<ParsedPptxSlide[]>([]);
  const [pdfBundleOutput, setPdfBundleOutput] = useState<{
    bundle: RenderedPdfOutputBundle;
    filename: string;
  } | null>(null);

  // PDF -> Office results
  const [pdfToOfficeResult, setPdfToOfficeResult] = useState<PdfToOfficeConversionResult | null>(null);
  const [wordProResult, setWordProResult] = useState<WordPdfProConversionResult | null>(null);
  const [editedTables, setEditedTables] = useState<PdfDetectedTable[]>([]);

  // Batch up to 20 files (Word <-> PDF)
  const [batchProgress, setBatchProgress] = useState<{
    current: number;
    total: number;
    fileName: string;
  } | null>(null);
  const [batchResult, setBatchResult] = useState<WordPdfBatchResult | null>(null);

  const pairMeta = PAIR_META.find((p) => p.id === activePair) ?? PAIR_META[0];

  const resetResults = () => {
    setErrorMsg(null);
    setWarnings([]);
    setParsedDocxPreview(null);
    setDocxToPdfReport(null);
    setParsedSheets([]);
    setParsedSlides([]);
    setPdfBundleOutput(null);
    setPdfToOfficeResult(null);
    setWordProResult(null);
    setEditedTables([]);
    setActiveSplitPage(1);
    setProgressPercent(null);
  };

  useEffect(() => {
    setActivePair(initialPair);
    setDirection(initialDirection);
    resetResults();
    const workflow = consumeWorkflowHandoff('pdf', 'word-pdf-converter');
    if (workflow?.files[0]) {
      const f = workflow.files[0];
      setActivePair('word');
      setDirection('pdf-to-office');
      void f.arrayBuffer().then((buf) => {
        void processPdfToOffice('word', f.name, new Uint8Array(buf));
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPair, initialDirection]);

  const cancelActiveConversion = () => {
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
    setBusyMessage(null);
    setProgressPercent(null);
  };

  const processOfficeToPdf = async (
    pair: OfficePairId,
    fileName: string,
    bytes: Uint8Array,
    orientationOverride?: 'landscape' | 'portrait',
    docxOptsOverride?: Partial<DocxToPdfProOptions>
  ) => {
    resetResults();
    setSourceFile({ name: fileName, bytes });
    setBusyMessage(t('جارٍ تحليل الملف وتجهيز المعاينة وتكوين PDF...', 'Parsing Office file & rendering paginated PDF...'));

    try {
      const stem = fileName.replace(/\.[^.]+$/, '') || 'converted';
      const orient = orientationOverride ?? sheetOrientation;

      if (pair === 'word') {
        const parsed = await parseDocxToStructuredHtml(bytes);
        const docxMeta = await extractDocxMetaForPdf(bytes);
        setWarnings(parsed.warnings);
        setParsedDocxPreview({
          text: parsed.rawText,
          isRtl: parsed.isRtl,
          paragraphs: parsed.paragraphCount,
          tables: parsed.tableCount,
        });

        const nextPageSize = docxOptsOverride?.pageSize ?? pdfPageSize ?? docxMeta.detectedPageSize;
        const nextMargins = docxOptsOverride?.margins ?? pdfMargins;
        const nextIncHeader = docxOptsOverride?.includeHeader ?? includeHeader;
        const nextHeaderText = (docxOptsOverride?.headerText ?? headerText) || docxMeta.headerText || '';
        const nextIncFooter = docxOptsOverride?.includeFooter ?? includeFooter;
        const nextFooterText = (docxOptsOverride?.footerText ?? footerText) || docxMeta.footerText || '';
        const nextIncNums = docxOptsOverride?.includePageNumbers ?? includePageNumbers;
        const nextPdfA = docxOptsOverride?.pdfAMetadata ?? pdfAMetadata;

        const bundle = await renderHtmlToPaginatedPdfBrowser(parsed.html, {
          isRtl: forceRtl || parsed.isRtl,
          documentTitle: stem,
          pageSize: nextPageSize,
          margins: nextMargins,
          includeHeader: nextIncHeader,
          headerText: nextHeaderText || stem,
          includeFooter: nextIncFooter,
          footerText: nextFooterText,
          includePageNumbers: nextIncNums,
          pdfAMetadata: nextPdfA,
        });
        setPdfBundleOutput({ bundle, filename: `${stem}.pdf` });
        setDocxToPdfReport({
          fileName,
          direction: 'docx-to-pdf',
          generatedAtIso: new Date().toISOString(),
          pageCount: bundle.pageCount,
          overallUsedOcr: false,
          avgOcrConfidence: null,
          columnPagesCount: 0,
          detectedTablesCount: parsed.tableCount,
          embeddedImagesCount: 0,
          headerText: nextIncHeader ? nextHeaderText || stem : null,
          footerText: nextIncFooter ? nextFooterText || null : null,
          fontMappings: [],
          unmatchedFonts: [],
          pageStats: Array.from({ length: bundle.pageCount }, (_, i) => ({
            pageNumber: i + 1,
            textChars: Math.round(parsed.rawText.length / Math.max(1, bundle.pageCount)),
            blockCount: Math.round(parsed.paragraphCount / Math.max(1, bundle.pageCount)),
            headingCount: 0,
            listCount: 0,
            tableCount: i === 0 ? parsed.tableCount : 0,
            imageCount: 0,
            columnCount: 1,
            usedOcr: false,
            avgConfidence: null,
            detectedLanguage: parsed.isRtl ? 'ar' : 'en',
          })),
          warnings: parsed.warnings,
        });
      } else if (pair === 'excel') {
        const wb = await parseXlsxWorkbook(bytes);
        setWarnings(wb.warnings);
        setParsedSheets(wb.sheets);
        const bundle = await renderSheetsToPaginatedPdfBrowser(wb.sheets, {
          orientation: orient,
        });
        setPdfBundleOutput({ bundle, filename: `${stem}.pdf` });
      } else if (pair === 'powerpoint') {
        const deck = await parsePptxPresentation(bytes);
        setWarnings(deck.warnings);
        setParsedSlides(deck.slides);
        const bundle = await renderPptxSlidesToPdfBrowser(deck.slides);
        setPdfBundleOutput({ bundle, filename: `${stem}.pdf` });
      } else if (pair === 'csv') {
        const csv = parseCsvToStructuredSheet(bytes);
        setWarnings([
          {
            severity: 'info',
            code: 'TABLE_CELL_VARIANCE',
            messageAr: `تم اكتشاف الفاصل (${csv.delimiter === '\t' ? 'Tab' : csv.delimiter}) وتنسيق ${csv.sheet.rowCount} صف × ${csv.sheet.colCount} عمود.`,
            messageEn: `Detected delimiter (${csv.delimiter === '\t' ? 'Tab' : csv.delimiter}) with ${csv.sheet.rowCount} rows × ${csv.sheet.colCount} columns.`,
          },
        ]);
        setParsedSheets([csv.sheet]);
        const bundle = await renderSheetsToPaginatedPdfBrowser([csv.sheet], {
          orientation: orient,
        });
        setPdfBundleOutput({ bundle, filename: `${stem}.pdf` });
      } else {
        const rawHtml = new TextDecoder('utf-8').decode(bytes);
        setHtmlInputCode(rawHtml);
        const sanitized = sanitizeHtmlForPdfConversion(rawHtml);
        const nextWarnings: OfficeConversionWarning[] = [];
        if (sanitized.strippedUnsafeTagsCount > 0) {
          nextWarnings.push({
            severity: 'info',
            code: 'LAYOUT_RECONSTRUCTION',
            messageAr: `تم تجريد ${sanitized.strippedUnsafeTagsCount} عنصر غير آمن (<script> أو أحداث نشطة) تلقائيًا قبل التحويل.`,
            messageEn: `Safely stripped ${sanitized.strippedUnsafeTagsCount} executable script/event item(s) prior to PDF rendering.`,
          });
        }
        setWarnings(nextWarnings);
        const bundle = await renderHtmlToPaginatedPdfBrowser(sanitized.html, {
          isRtl: forceRtl || sanitized.isRtl,
          documentTitle: sanitized.title,
        });
        setPdfBundleOutput({ bundle, filename: `${stem}.pdf` });
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t('تعذر تحويل الملف المرفوع إلى PDF.', 'Failed converting Office file to PDF.')
      );
    } finally {
      setBusyMessage(null);
    }
  };

  const processPdfToOffice = async (
    pair: OfficePairId,
    fileName: string,
    bytes: Uint8Array,
    fidelityOverride?: WordPdfFidelityMode,
    ocrLangOverride?: WordPdfOcrLangOption
  ) => {
    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    resetResults();
    setSourceFile({ name: fileName, bytes });
    setProgressPercent(pair === 'word' ? 5 : null);
    setBusyMessage(
      t(
        'جارٍ تحليل PDF واستخراج النصوص/الجداول وتجهيز المعاينة...',
        'Analyzing PDF content, tables & building preview...'
      )
    );
    try {
      if (pair === 'word') {
        const proRes = await convertPdfToDocxProBrowser(bytes, {
          baseFileName: fileName,
          fidelityMode: fidelityOverride ?? fidelityMode,
          runOcrIfScanned,
          ocrLang: ocrLangOverride ?? ocrLang,
          forceRtl,
          signal: controller.signal,
          onProgress: (pct, stageLabel) => {
            setProgressPercent(pct);
            setBusyMessage(stageLabel);
          },
        });
        setWordProResult(proRes);
        setWarnings(proRes.warnings);
      } else {
        const res = await convertPdfToOfficeBrowser(bytes, pair, {
          baseFileName: fileName,
          runOcrIfScanned,
          pptxMode,
          forceRtl,
        });
        setPdfToOfficeResult(res);
        setEditedTables(res.detectedTables.map((tbl) => ({ ...tbl, rows: tbl.rows.map((r) => [...r]) })));
        setWarnings(res.warnings);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t('تعذر تحويل ملف PDF إلى الصيغة المطلوبة.', 'PDF conversion failed.')
      );
    } finally {
      if (activeAbortRef.current === controller) activeAbortRef.current = null;
      setBusyMessage(null);
      setProgressPercent(null);
    }
  };

  const handleBatchUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    batchAbortRef.current?.abort();
    const controller = new AbortController();
    batchAbortRef.current = controller;

    setErrorMsg(null);
    setBatchResult(null);
    const selected = Array.from(fileList).slice(0, MAX_BATCH_FILES);
    const fileItems: Array<{ name: string; bytes: Uint8Array }> = [];
    for (const f of selected) {
      if (f.size <= MAX_OFFICE_FILE_BYTES) {
        fileItems.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
      }
    }
    if (fileItems.length === 0) {
      setErrorMsg(t('لم يتم اختيار ملفات صالحة للدفعة.', 'No valid files selected for batch conversion.'));
      return;
    }

    setBatchProgress({ current: 0, total: fileItems.length, fileName: fileItems[0].name });
    try {
      const res = await convertWordPdfBatchBrowser({
        files: fileItems,
        direction,
        docxToPdfOptions: {
          isRtl: forceRtl,
          pageSize: pdfPageSize,
          margins: pdfMargins,
          includeHeader,
          headerText,
          includeFooter,
          footerText,
          includePageNumbers,
          pdfAMetadata,
        },
        pdfToDocxOptions: {
          fidelityMode,
          runOcrIfScanned,
          ocrLang,
          forceRtl,
        },
        signal: controller.signal,
        onFileProgress: (idx, total, fn) => {
          setBatchProgress({ current: idx, total, fileName: fn });
        },
      });
      setBatchResult(res);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setErrorMsg(err instanceof Error ? err.message : t('فشل التحويل الدفعي.', 'Batch conversion failed.'));
      }
    } finally {
      if (batchAbortRef.current === controller) batchAbortRef.current = null;
      setBatchProgress(null);
    }
  };

  const handleFileUpload = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (file.size > MAX_OFFICE_FILE_BYTES) {
      setErrorMsg(t('الحد الأقصى لحجم الملف هو 100 ميجابايت.', 'Maximum file size is 100 MB.'));
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (direction === 'office-to-pdf') {
      await processOfficeToPdf(activePair, file.name, bytes);
    } else {
      await processPdfToOffice(activePair, file.name, bytes);
    }
  };

  const handleLoadBuiltInSample = async () => {
    setErrorMsg(null);
    setBusyMessage(t('جارٍ تجهيز ملف الاختبار...', 'Generating sample file...'));
    try {
      if (direction === 'office-to-pdf') {
        const sample = await buildSampleOfficeFileByPair(activePair);
        await processOfficeToPdf(activePair, sample.fileName, sample.bytes);
      } else {
        const samplePdf = await buildSamplePdfForOfficeBrowser();
        const bytes = new Uint8Array(await samplePdf.arrayBuffer());
        await processPdfToOffice(activePair, samplePdf.name, bytes);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('تعذر إنشاء النموذج.', 'Sample failed.'));
      setBusyMessage(null);
    }
  };

  const handleConvertPastedHtml = async () => {
    const enc = new TextEncoder();
    const bytes = enc.encode(htmlInputCode);
    await processOfficeToPdf('html', 'custom-html-document.html', bytes);
  };

  const handleDownloadPdfToOffice = () => {
    if (!pdfToOfficeResult) return;
    // If Excel or CSV and user edited cells in preview, rebuild fresh bytes cleanly
    if (pdfToOfficeResult.targetFormat === 'excel' && editedTables.length > 0) {
      const rebuilt = buildXlsxFromTables(editedTables);
      triggerBytesDownload(rebuilt, pdfToOfficeResult.outputMimeType, pdfToOfficeResult.outputFileName);
      return;
    }
    if (pdfToOfficeResult.targetFormat === 'csv' && editedTables.length > 0) {
      const matrix = editedTables.flatMap((tbl, idx) =>
        idx === 0 ? tbl.rows : [[`--- ${tbl.titleEn} ---`], ...tbl.rows]
      );
      const csvBytes = new TextEncoder().encode(serializeTableToCsv(matrix, true));
      triggerBytesDownload(csvBytes, pdfToOfficeResult.outputMimeType, pdfToOfficeResult.outputFileName);
      return;
    }
    triggerBytesDownload(
      pdfToOfficeResult.outputBytes,
      pdfToOfficeResult.outputMimeType,
      pdfToOfficeResult.outputFileName
    );
  };

  return (
    <div className="space-y-6">
      {/* Format Pair Switcher (Word / Excel / PowerPoint / CSV / HTML) */}
      <div className="flex flex-wrap gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
        {PAIR_META.map((pair) => {
          const Icon = pair.icon;
          const active = activePair === pair.id;
          return (
            <button
              key={pair.id}
              type="button"
              onClick={() => {
                setActivePair(pair.id);
                setSourceFile(null);
                resetResults();
              }}
              className={`flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                active
                  ? 'brand-gradient text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{t(pair.labelAr, pair.labelEn)}</span>
            </button>
          );
        })}
      </div>

      {/* Explicit Uncertainty & Limitations Notice (Stage P-7 Requirement) */}
      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs leading-relaxed text-[var(--text-primary)]">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <div>
            <p className="font-bold">
              {t(
                'إشعار الدقة وإعادة بناء التنسيق قبل التحويل:',
                'Important Conversion Fidelity & Uncertainty Notice:'
              )}
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              {t(
                'التحويل من PDF إلى Office (Word / Excel / PowerPoint / HTML) يعتمد على إعادة بناء التنسيق منطقيًا؛ كما أن ملفات PDF المصوّرة تحتاج OCR (يتوفر محليًا بالزر أدناه)، وتحويل الجداول قد ينتج عنه اختلاف طفيف في الخلايا أو فواصل الصفحات. راجع المعاينة وعدّل أي خلية قبل التنزيل.',
                'Converting PDF to Office formats reconstructs layout logically and may shift margins; image-only scanned PDFs require OCR (available locally below); and PDF table extraction can differ on merged cells or page breaks. Always review the live preview before downloading.'
              )}
            </p>
          </div>
        </div>
      </div>

      <div className={(direction === 'office-to-pdf' && pdfBundleOutput) || (direction === 'pdf-to-office' && (pdfToOfficeResult || wordProResult)) ? 'grid grid-cols-1 gap-6 xl:grid-cols-12 xl:items-start' : 'space-y-6'}>
      <div className={(direction === 'office-to-pdf' && pdfBundleOutput) || (direction === 'pdf-to-office' && (pdfToOfficeResult || wordProResult)) ? 'space-y-4 xl:sticky xl:top-[72px] xl:col-span-5 xl:self-start' : 'space-y-6'}>
      {/* Direction Selector + Upload Zone */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
            <button
              type="button"
              onClick={() => {
                setDirection('office-to-pdf');
                setSourceFile(null);
                resetResults();
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3.5 text-xs font-bold ${
                direction === 'office-to-pdf'
                  ? 'brand-gradient text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>
                {t(
                  `من ${pairMeta.officeExt.toUpperCase()} إلى PDF`,
                  `${pairMeta.officeExt.toUpperCase()} → PDF`
                )}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDirection('pdf-to-office');
                setSourceFile(null);
                resetResults();
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3.5 text-xs font-bold ${
                direction === 'pdf-to-office'
                  ? 'brand-gradient text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>
                {t(
                  `من PDF إلى ${pairMeta.officeExt.toUpperCase()}`,
                  `PDF → ${pairMeta.officeExt.toUpperCase()}`
                )}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept={direction === 'office-to-pdf' ? pairMeta.acceptAttr : 'application/pdf,.pdf'}
              className="hidden"
              onChange={(e) => {
                void handleFileUpload(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg brand-gradient px-4 py-2 text-sm font-semibold text-white"
            >
              <Upload className="h-4 w-4" />
              <span>
                {direction === 'office-to-pdf'
                  ? t(`رفع ملف ${pairMeta.officeLabelAr}`, `Upload ${pairMeta.officeLabelEn}`)
                  : t('رفع ملف PDF', 'Upload PDF')}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void handleLoadBuiltInSample()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
              <span>
                {direction === 'office-to-pdf'
                  ? t(`تجربة نموذج ${pairMeta.officeExt.toUpperCase()}`, `Load Sample ${pairMeta.officeExt.toUpperCase()}`)
                  : t('تجربة نموذج PDF جاهز', 'Load Sample PDF')}
              </span>
            </button>
          </div>
        </div>

        {/* Pair-specific Conversion Options */}
        <div className="flex flex-wrap items-center gap-4 border-t border-[var(--border-subtle)] pt-3 text-xs">
          {(activePair === 'excel' || activePair === 'csv') && direction === 'office-to-pdf' && (
            <div className="flex items-center gap-2">
              <span className="font-bold text-[var(--text-primary)]">
                {t('اتجاه صفحة PDF:', 'PDF Page Orientation:')}
              </span>
              {(['landscape', 'portrait'] as const).map((ori) => (
                <button
                  key={ori}
                  type="button"
                  onClick={() => {
                    setSheetOrientation(ori);
                    if (sourceFile) {
                      void processOfficeToPdf(activePair, sourceFile.name, sourceFile.bytes, ori);
                    }
                  }}
                  className={`rounded-md border px-2.5 py-1 font-semibold ${
                    sheetOrientation === ori
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {ori === 'landscape' ? t('أفقي (عرضي)', 'Landscape') : t('عمودي (طولي)', 'Portrait')}
                </button>
              ))}
            </div>
          )}

          {direction === 'pdf-to-office' && (
            <>
              <label className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={runOcrIfScanned}
                  onChange={(e) => setRunOcrIfScanned(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--btn-primary)]"
                />
                <span>
                  {t(
                    'تشغيل OCR تلقائيًا (عربي + إنجليزي) إذا كان PDF مصوّرًا',
                    'Auto-run offline Arabic+English OCR on scanned PDFs'
                  )}
                </span>
              </label>

              {activePair === 'powerpoint' && (
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[var(--text-primary)]">
                    {t('وضع الشرائح:', 'Slide Mode:')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPptxMode('visual-slides')}
                    className={`rounded-md border px-2.5 py-1 font-semibold ${
                      pptxMode === 'visual-slides'
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {t('مطابقة بصرية + ملاحظات', 'Visual Slides + Notes')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPptxMode('editable-text')}
                    className={`rounded-md border px-2.5 py-1 font-semibold ${
                      pptxMode === 'editable-text'
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {t('نصوص قابلة للتحرير', 'Editable Text Boxes')}
                  </button>
                </div>
              )}
            </>
          )}

          {activePair === 'word' && direction === 'pdf-to-office' && (
            <div className="w-full space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/70 p-3.5 backdrop-blur-md">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>{proLabels.fidelityLabel}</span>
                  </span>
                  <span className="text-[var(--accent-text)]">
                    {fidelityMode === 'flowing'
                      ? proLabels.fidelityFlowing
                      : fidelityMode === 'exact-layout'
                      ? proLabels.fidelityExact
                      : proLabels.fidelityBalanced}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['flowing', 'balanced', 'exact-layout'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setFidelityMode(mode);
                        if (sourceFile) {
                          void processPdfToOffice('word', sourceFile.name, sourceFile.bytes, mode, ocrLang);
                        }
                      }}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors ${
                        fidelityMode === mode
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                      }`}
                    >
                      {mode === 'flowing'
                        ? proLabels.fidelityFlowing
                        : mode === 'exact-layout'
                        ? proLabels.fidelityExact
                        : proLabels.fidelityBalanced}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {fidelityMode === 'flowing'
                    ? proLabels.fidelityFlowingHint
                    : fidelityMode === 'exact-layout'
                    ? proLabels.fidelityExactHint
                    : proLabels.fidelityBalancedHint}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border-subtle)] pt-2.5">
                <span className="text-[11px] font-bold text-[var(--text-primary)]">{proLabels.ocrLangLabel}:</span>
                <select
                  value={ocrLang}
                  onChange={(e) => {
                    const nextLang = e.target.value as WordPdfOcrLangOption;
                    setOcrLang(nextLang);
                    if (sourceFile) {
                      void processPdfToOffice('word', sourceFile.name, sourceFile.bytes, fidelityMode, nextLang);
                    }
                  }}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)]"
                >
                  <option value="auto">{proLabels.ocrAuto}</option>
                  <option value="ara+eng">{proLabels.ocrAraEng}</option>
                  <option value="ara">{proLabels.ocrAra}</option>
                  <option value="eng">{proLabels.ocrEng}</option>
                  <option value="urd">{proLabels.ocrUrd}</option>
                  <option value="ara+eng+urd">{proLabels.ocrAraEngUrd}</option>
                </select>
              </div>
            </div>
          )}

          {activePair === 'word' && direction === 'office-to-pdf' && (
            <div className="w-full space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/70 p-3.5 backdrop-blur-md">
              <div className="text-xs font-bold text-[var(--text-primary)]">{proLabels.docxOptionsTitle}</div>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1 text-[11px]">
                  <span className="font-semibold text-[var(--text-secondary)]">{proLabels.pageSizeLabel}</span>
                  <select
                    value={pdfPageSize}
                    onChange={(e) => setPdfPageSize(e.target.value as PdfPageSizePreset)}
                    className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                  >
                    <option value="A4">A4 (210 × 297 mm)</option>
                    <option value="Letter">US Letter (8.5 × 11 in)</option>
                  </select>
                </label>
                <label className="space-y-1 text-[11px]">
                  <span className="font-semibold text-[var(--text-secondary)]">{proLabels.marginsLabel}</span>
                  <select
                    value={pdfMargins}
                    onChange={(e) => setPdfMargins(e.target.value as PageMarginsPreset)}
                    className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                  >
                    <option value="normal">{proLabels.marginNormal}</option>
                    <option value="narrow">{proLabels.marginNarrow}</option>
                    <option value="wide">{proLabels.marginWide}</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="flex items-center gap-2 text-[11px] font-semibold text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      checked={includeHeader}
                      onChange={(e) => setIncludeHeader(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-[var(--btn-primary)]"
                    />
                    <span>{proLabels.headerToggle}</span>
                  </label>
                  {includeHeader && (
                    <input
                      type="text"
                      value={headerText}
                      onChange={(e) => setHeaderText(e.target.value)}
                      placeholder={proLabels.headerPlaceholder}
                      className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                    />
                  )}
                </div>

                <div className="space-y-1">
                  <label className="flex items-center gap-2 text-[11px] font-semibold text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      checked={includeFooter}
                      onChange={(e) => setIncludeFooter(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-[var(--btn-primary)]"
                    />
                    <span>{proLabels.footerToggle}</span>
                  </label>
                  {includeFooter && (
                    <input
                      type="text"
                      value={footerText}
                      onChange={(e) => setFooterText(e.target.value)}
                      placeholder={proLabels.footerPlaceholder}
                      className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                    />
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="flex items-center gap-2 text-[11px] font-semibold text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={includePageNumbers}
                    onChange={(e) => setIncludePageNumbers(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[var(--btn-primary)]"
                  />
                  <span>{proLabels.pageNumbersToggle}</span>
                </label>
                <label className="flex items-center gap-2 text-[11px] font-semibold text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={pdfAMetadata}
                    onChange={(e) => setPdfAMetadata(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[var(--btn-primary)]"
                  />
                  <span>{proLabels.pdfAMetadataToggle}</span>
                </label>
                {sourceFile && (
                  <button
                    type="button"
                    onClick={() => void processOfficeToPdf('word', sourceFile.name, sourceFile.bytes)}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--bg-elevated)]"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>{proLabels.reconvertingBtn}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={forceRtl}
              onChange={(e) => setForceRtl(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--btn-primary)]"
            />
            <span>{t('فرض اتجاه الكتابة العربي (RTL)', 'Prefer Arabic RTL Direction')}</span>
          </label>

          {sourceFile && direction === 'pdf-to-office' && (
            <button
              type="button"
              onClick={() => void processPdfToOffice(activePair, sourceFile.name, sourceFile.bytes)}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2.5 py-1 font-semibold hover:bg-[var(--bg-elevated)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t('إعادة المعالجة بالإعدادات الحالية', 'Re-run with Options')}</span>
            </button>
          )}
        </div>

        {/* Batch up to 20 files -> ZIP card (Word <-> PDF only) */}
        {activePair === 'word' && (
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/60 p-3.5 backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                  <FileArchive className="h-4 w-4 text-[var(--accent-text)]" />
                  <span>{proLabels.batchTitle}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{proLabels.batchSubtitle}</p>
              </div>
              <input
                ref={batchInputRef}
                type="file"
                multiple
                accept={direction === 'office-to-pdf' ? pairMeta.acceptAttr : 'application/pdf,.pdf'}
                className="hidden"
                onChange={(e) => {
                  void handleBatchUpload(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => batchInputRef.current?.click()}
                disabled={Boolean(batchProgress)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>{proLabels.batchSelectBtn}</span>
              </button>
            </div>

            {batchProgress && (
              <div className="space-y-1.5 rounded-lg border border-[var(--btn-primary)]/40 bg-[var(--purple-panel)] p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold text-[var(--text-primary)]">
                    {batchProgress.current} / {batchProgress.total} · {batchProgress.fileName}
                  </span>
                  <button
                    type="button"
                    onClick={() => batchAbortRef.current?.abort()}
                    className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-300"
                  >
                    <XCircle className="h-3 w-3" />
                    <span>{proLabels.batchCancelBtn}</span>
                  </button>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/70">
                  <div
                    className="h-full brand-gradient transition-all"
                    style={{
                      width: `${Math.round((batchProgress.current / Math.max(1, batchProgress.total)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {batchResult && (
              <div className="space-y-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[var(--text-primary)]">
                    {batchResult.completedCount}/{batchResult.items.length} · {formatBytes(batchResult.zipBytes.length)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      triggerBytesDownload(batchResult.zipBytes, 'application/zip', batchResult.zipFileName)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg brand-gradient px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{proLabels.batchDownloadZip}</span>
                  </button>
                </div>
                <div className="max-h-32 space-y-1 overflow-y-auto text-[11px]">
                  {batchResult.items.map((item, idx) => (
                    <div key={`${item.sourceName}-${idx}`} className="flex items-center justify-between gap-2">
                      <span className="truncate text-[var(--text-primary)]">{item.sourceName}</span>
                      <span className={item.status === 'success' ? 'text-emerald-300' : 'text-rose-400'}>
                        {item.status === 'success'
                          ? `${item.pageCount}p${item.usedOcr ? ` · OCR ${item.avgConfidence ?? 0}%` : ''}`
                          : item.errorMessage || 'Error'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Direct HTML Editor when HTML -> PDF is selected */}
        {activePair === 'html' && direction === 'office-to-pdf' && (
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                <Code2 className="h-4 w-4 text-[var(--accent-text)]" />
                <span>{t('أو حرّر كود HTML مباشرة وحوّله إلى PDF:', 'Or paste/edit HTML directly and convert to PDF:')}</span>
              </span>
              <button
                type="button"
                onClick={() => void handleConvertPastedHtml()}
                className="rounded-lg brand-gradient px-3.5 py-1.5 text-xs font-bold text-white"
              >
                {t('تحويل HTML إلى PDF', 'Convert HTML to PDF')}
              </button>
            </div>
            <textarea
              dir="ltr"
              value={htmlInputCode}
              onChange={(e) => setHtmlInputCode(e.target.value)}
              rows={5}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 font-mono-tabular text-xs text-[var(--text-primary)]"
            />
          </div>
        )}
      </div>

      {/* Busy, Progress & Error Banners */}
      {busyMessage && (
        <div className="space-y-2 rounded-xl border border-[var(--btn-primary)]/40 bg-[var(--purple-panel)] px-4 py-3 text-sm font-semibold text-[var(--text-primary)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-text)]" />
              <span>{busyMessage}</span>
            </div>
            {activePair === 'word' && direction === 'pdf-to-office' && (
              <button
                type="button"
                onClick={cancelActiveConversion}
                className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-bold text-rose-300"
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>{proLabels.cancelBtn}</span>
              </button>
            )}
          </div>
          {progressPercent !== null && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/70">
              <div
                className="h-full brand-gradient transition-all"
                style={{ width: `${Math.max(4, Math.min(100, progressPercent))}%` }}
              />
            </div>
          )}
        </div>
      )}
      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-400">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Warnings emitted by Engine */}
      {warnings.length > 0 && (
        <div className="space-y-2">
          {warnings.map((w, i) => (
            <div
              key={`${w.code}-${i}`}
              className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-xs ${
                w.severity === 'warning'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-text)]" />
              <span>{t(w.messageAr, w.messageEn)}</span>
            </div>
          ))}
        </div>
      )}

      </div>

      {/* ==================== OFFICE -> PDF OUTPUT & PAGINATED / SPLIT PREVIEW ==================== */}
      {direction === 'office-to-pdf' && pdfBundleOutput && (
        <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-5 backdrop-blur-md xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  {t(
                    `معاينة ملف PDF الناتج (${pdfBundleOutput.bundle.pageCount} صفحات)`,
                    `Generated PDF Preview (${pdfBundleOutput.bundle.pageCount} page(s))`
                  )}
                </h3>
                <p className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                  {pdfBundleOutput.filename} · {formatBytes(pdfBundleOutput.bundle.pdfBytes.length)}
                  {parsedDocxPreview
                    ? ` · ${parsedDocxPreview.paragraphs} paragraphs · ${parsedDocxPreview.tables} tables`
                    : parsedSheets.length > 0
                    ? ` · ${parsedSheets.length} sheet(s)`
                    : parsedSlides.length > 0
                    ? ` · ${parsedSlides.length} slide(s)`
                    : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activePair === 'word' && docxToPdfReport && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowSplitView((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    <Columns2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>{proLabels.toggleSplitView}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerTextDownload(
                        buildConversionReportJson(docxToPdfReport),
                        'application/json;charset=utf-8',
                        `${docxToPdfReport.fileName.replace(/\.[^.]+$/, '')}-report.json`
                      )
                    }
                    className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                  >
                    {proLabels.exportReportJson}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() =>
                  triggerBytesDownload(
                    pdfBundleOutput.bundle.pdfBytes,
                    'application/pdf',
                    pdfBundleOutput.filename
                  )
                }
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg brand-gradient px-5 py-2 text-sm font-bold text-white"
              >
                <Download className="h-4 w-4" />
                <span>{t('تنزيل ملف PDF', 'Download PDF')}</span>
              </button>
            </div>
          </div>

          {activePair === 'word' && showSplitView && parsedDocxPreview ? (
            <div className="space-y-3" dir={isUiRtl ? 'rtl' : 'ltr'}>
              <div className="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
                <span>{proLabels.splitViewTitle}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveSplitPage((p) => Math.max(1, p - 1))}
                    disabled={activeSplitPage <= 1}
                    className="rounded border border-[var(--border-subtle)] p-1 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="font-mono-tabular">
                    {proLabels.pageLabel} {activeSplitPage} / {pdfBundleOutput.bundle.pageCount}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveSplitPage((p) => Math.min(pdfBundleOutput.bundle.pageCount, p + 1))
                    }
                    disabled={activeSplitPage >= pdfBundleOutput.bundle.pageCount}
                    className="rounded border border-[var(--border-subtle)] p-1 disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
                  <div className="mb-2 text-xs font-bold text-[var(--accent-text)]">
                    {proLabels.originalSideLabel} (DOCX)
                  </div>
                  <pre
                    dir={parsedDocxPreview.isRtl ? 'rtl' : 'ltr'}
                    className="max-h-[460px] overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--text-primary)]"
                  >
                    {parsedDocxPreview.text}
                  </pre>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-2 shadow-sm">
                  <div className="mb-1.5 text-center font-mono-tabular text-xs font-bold text-slate-600">
                    {proLabels.convertedSideLabel} · {proLabels.pageLabel} {activeSplitPage}
                  </div>
                  <img
                    src={pdfBundleOutput.bundle.previewPageDataUrls[activeSplitPage - 1]}
                    alt={`PDF Page ${activeSplitPage}`}
                    className="w-full h-auto rounded border border-slate-200"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {pdfBundleOutput.bundle.previewPageDataUrls.map((url, idx) => (
                <div
                  key={idx}
                  className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-white p-2 shadow-sm"
                >
                  <div className="mb-1.5 text-center font-mono-tabular text-xs font-bold text-slate-600">
                    {t(`صفحة ${idx + 1}`, `Page ${idx + 1}`)}
                  </div>
                  <img src={url} alt={`PDF Page ${idx + 1}`} className="w-full h-auto rounded border border-slate-200" />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== WORD PRO (PDF -> DOCX) SPLIT PREVIEW & QUALITY REPORT ==================== */}
      {direction === 'pdf-to-office' && activePair === 'word' && wordProResult && (
        <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-5 backdrop-blur-md xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  {t('مستند Word (.docx) جاهز للتنزيل والمعاينة', 'Layout-Aware DOCX Ready for Preview & Download')}
                </h3>
                <p className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                  {wordProResult.outputFileName} · {formatBytes(wordProResult.docxBytes.length)} ·{' '}
                  {wordProResult.pageCount} {proLabels.pageLabel}
                  {wordProResult.report.overallUsedOcr && wordProResult.report.avgOcrConfidence !== null
                    ? ` · OCR ${wordProResult.report.avgOcrConfidence}%`
                    : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                triggerBytesDownload(
                  wordProResult.docxBytes,
                  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                  wordProResult.outputFileName
                )
              }
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg brand-gradient px-5 py-2 text-sm font-bold text-white"
            >
              <Download className="h-4 w-4" />
              <span>{t(`تنزيل ${wordProResult.outputFileName}`, `Download ${wordProResult.outputFileName}`)}</span>
            </button>
          </div>

          {/* Secondary Export Buttons + Split View Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSplitView((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--btn-primary)]/40 bg-[var(--purple-panel)] px-3 py-1.5 text-xs font-bold text-[var(--accent-text)]"
            >
              <Columns2 className="h-3.5 w-3.5" />
              <span>{proLabels.toggleSplitView}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerTextDownload(
                  wordProResult.plainText,
                  'text/plain;charset=utf-8',
                  wordProResult.outputFileName.replace(/\.docx$/i, '.txt')
                )
              }
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              {proLabels.exportTxt}
            </button>
            <button
              type="button"
              onClick={() =>
                triggerTextDownload(
                  wordProResult.markdownText,
                  'text/markdown;charset=utf-8',
                  wordProResult.outputFileName.replace(/\.docx$/i, '.md')
                )
              }
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              {proLabels.exportMarkdown}
            </button>
            <button
              type="button"
              onClick={() =>
                triggerTextDownload(
                  buildConversionReportJson(wordProResult.report),
                  'application/json;charset=utf-8',
                  wordProResult.outputFileName.replace(/\.docx$/i, '-report.json')
                )
              }
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              {proLabels.exportReportJson}
            </button>
            <button
              type="button"
              onClick={() =>
                triggerTextDownload(
                  buildConversionReportHtml(wordProResult.report),
                  'text/html;charset=utf-8',
                  wordProResult.outputFileName.replace(/\.docx$/i, '-report.html')
                )
              }
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              {proLabels.exportReportHtml}
            </button>
          </div>

          {/* Page Navigation & Fidelity Split View (Original PDF vs Reconstructed DOCX Preview) */}
          <div className="space-y-3" dir={isUiRtl ? 'rtl' : 'ltr'}>
            <div className="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
              <span>{showSplitView ? proLabels.splitViewTitle : proLabels.convertedSideLabel}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveSplitPage((p) => Math.max(1, p - 1))}
                  disabled={activeSplitPage <= 1}
                  className="rounded border border-[var(--border-subtle)] p-1 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="font-mono-tabular">
                  {proLabels.pageLabel} {activeSplitPage} / {wordProResult.pageCount}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveSplitPage((p) => Math.min(wordProResult.pageCount, p + 1))}
                  disabled={activeSplitPage >= wordProResult.pageCount}
                  className="rounded border border-[var(--border-subtle)] p-1 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className={showSplitView ? 'grid grid-cols-1 gap-4 lg:grid-cols-2' : 'space-y-3'}>
              {showSplitView && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-2 shadow-sm">
                  <div className="mb-1.5 text-center text-xs font-bold text-slate-600">
                    {proLabels.originalSideLabel} · {proLabels.pageLabel} {activeSplitPage}
                  </div>
                  {wordProResult.originalPageDataUrls[activeSplitPage] ? (
                    <img
                      src={wordProResult.originalPageDataUrls[activeSplitPage]}
                      alt={`Original PDF Page ${activeSplitPage}`}
                      className="w-full h-auto rounded border border-slate-200"
                    />
                  ) : (
                    <div className="flex h-64 items-center justify-center text-xs text-slate-500">
                      (Page preview capped for fast memory)
                    </div>
                  )}
                </div>
              )}

              <div className="max-h-[540px] overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-white p-4 text-slate-900 shadow-sm">
                <div className="mb-2 flex items-center justify-between border-b border-slate-200 pb-1.5 text-xs font-bold text-indigo-900">
                  <span>
                    {proLabels.convertedSideLabel} (DOCX · {wordProResult.fidelityMode})
                  </span>
                  {(wordProResult.reconstructed.columnCountByPage[activeSplitPage] ?? 1) > 1 && (
                    <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-800">
                      {wordProResult.reconstructed.columnCountByPage[activeSplitPage]}-Col
                    </span>
                  )}
                </div>

                {wordProResult.reconstructed.headerText && (
                  <div className="mb-2 border-b border-dashed border-slate-200 pb-1 text-[10px] text-slate-500">
                    {wordProResult.reconstructed.headerText}
                  </div>
                )}

                <div className="space-y-2">
                  {(wordProResult.reconstructed.blocksByPage[activeSplitPage] ?? []).map(
                    (block: LayoutBlock, idx: number) => {
                      if (block.kind === 'heading') {
                        return (
                          <div
                            key={idx}
                            dir={block.isRtl ? 'rtl' : 'ltr'}
                            className={`font-bold text-indigo-950 ${
                              block.level === 1 ? 'text-base' : block.level === 2 ? 'text-sm' : 'text-xs'
                            }`}
                          >
                            {block.text}
                          </div>
                        );
                      }
                      if (block.kind === 'list-item') {
                        return (
                          <div
                            key={idx}
                            dir={block.isRtl ? 'rtl' : 'ltr'}
                            className="ps-3 text-xs leading-relaxed text-slate-800"
                          >
                            {block.ordered ? `${block.marker} ` : '• '}
                            {block.text}
                          </div>
                        );
                      }
                      if (block.kind === 'paragraph') {
                        return (
                          <p
                            key={idx}
                            dir={block.isRtl ? 'rtl' : 'ltr'}
                            className={`text-xs leading-relaxed text-slate-800 ${block.isBold ? 'font-bold' : ''}`}
                          >
                            {block.text}
                          </p>
                        );
                      }
                      if (block.kind === 'table') {
                        return (
                          <div key={idx} className="overflow-x-auto">
                            <table
                              dir={block.isRtl ? 'rtl' : 'ltr'}
                              className="w-full border-collapse text-[11px]"
                            >
                              <tbody>
                                {block.rows.map((row, ri) => (
                                  <tr key={ri}>
                                    {row.map((cell, ci) => (
                                      <td
                                        key={ci}
                                        className={`border border-slate-300 px-2 py-1 ${
                                          ri === 0 ? 'bg-violet-50 font-bold' : ''
                                        }`}
                                      >
                                        {cell}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        );
                      }
                      const imgSrc = wordProResult.imageDataUrls[block.imageId];
                      return imgSrc ? (
                        <div key={idx} className="py-1 text-center">
                          <img
                            src={imgSrc}
                            alt="Extracted PDF figure"
                            className="mx-auto max-h-40 rounded border border-slate-200"
                          />
                        </div>
                      ) : null;
                    }
                  )}
                  {(wordProResult.reconstructed.blocksByPage[activeSplitPage] ?? []).length === 0 && (
                    <p className="text-xs text-slate-500">
                      {t('(صفحة مصورة بدون نص مستخرج)', '(No text blocks detected on this page)')}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Per-Page Quality & Confidence Table */}
          <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/70 p-3.5">
            <h4 className="text-xs font-bold text-[var(--text-primary)]">{proLabels.qualityReportTitle}</h4>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    <th className="py-1.5 px-2 text-start">{proLabels.colPage}</th>
                    <th className="py-1.5 px-2 text-start">{proLabels.colLang}</th>
                    <th className="py-1.5 px-2 text-start">{proLabels.colBlocks}</th>
                    <th className="py-1.5 px-2 text-start">{proLabels.colTables}</th>
                    <th className="py-1.5 px-2 text-start">{proLabels.colImages}</th>
                    <th className="py-1.5 px-2 text-start">{proLabels.colColumns}</th>
                    <th className="py-1.5 px-2 text-start">{proLabels.colOcr}</th>
                  </tr>
                </thead>
                <tbody>
                  {wordProResult.report.pageStats.map((ps) => (
                    <tr key={ps.pageNumber} className="border-b border-[var(--border-subtle)]/50">
                      <td className="py-1.5 px-2 font-mono-tabular font-bold">{ps.pageNumber}</td>
                      <td className="py-1.5 px-2 uppercase">{ps.detectedLanguage}</td>
                      <td className="py-1.5 px-2 font-mono-tabular">{ps.blockCount}</td>
                      <td className="py-1.5 px-2 font-mono-tabular">{ps.tableCount}</td>
                      <td className="py-1.5 px-2 font-mono-tabular">{ps.imageCount}</td>
                      <td className="py-1.5 px-2 font-mono-tabular">{ps.columnCount}</td>
                      <td className="py-1.5 px-2 font-mono-tabular">
                        {ps.usedOcr ? (
                          <span className="font-bold text-amber-300">
                            OCR ({ps.avgConfidence ?? 0}%)
                          </span>
                        ) : (
                          <span className="text-emerald-400">Text</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Font Mapping & Unmatched Warning Table */}
          {wordProResult.report.fontMappings.length > 0 && (
            <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/70 p-3.5">
              <h4 className="text-xs font-bold text-[var(--text-primary)]">{proLabels.fontMappingTitle}</h4>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                      <th className="py-1.5 px-2 text-start">{proLabels.colSourceFont}</th>
                      <th className="py-1.5 px-2 text-start">{proLabels.colMappedFont}</th>
                      <th className="py-1.5 px-2 text-start">{proLabels.colFontStatus}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wordProResult.report.fontMappings.map((fm, idx) => (
                      <tr key={`${fm.pdfFontName}-${idx}`} className="border-b border-[var(--border-subtle)]/50">
                        <td className="py-1.5 px-2 font-mono-tabular">{fm.pdfFontName}</td>
                        <td className="py-1.5 px-2 font-semibold">{fm.mappedFont}</td>
                        <td className="py-1.5 px-2">
                          <span className={fm.matched ? 'text-emerald-400' : 'text-amber-300'}>
                            {fm.matched ? proLabels.fontMatched : proLabels.fontSubstituted}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== PDF -> OFFICE OUTPUT & EDITABLE PREVIEW (Excel/PPT/CSV/HTML) ==================== */}
      {direction === 'pdf-to-office' && pdfToOfficeResult && (
        <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  {t('نتيجة ومعاينة التحويل جاهزة للتنزيل', 'Converted Output & Pre-Download Preview Ready')}
                </h3>
                <p className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                  {pdfToOfficeResult.outputFileName} · {formatBytes(pdfToOfficeResult.outputBytes.length)} ·{' '}
                  {pdfToOfficeResult.pageCount} {t('صفحات', 'page(s)')}
                  {pdfToOfficeResult.usedOcr ? t(' · (مُعالج بـ OCR)', ' · (OCR Applied)') : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDownloadPdfToOffice}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg brand-gradient px-5 py-2 text-sm font-bold text-white"
            >
              <Download className="h-4 w-4" />
              <span>
                {t(
                  `تنزيل ${pdfToOfficeResult.outputFileName}`,
                  `Download ${pdfToOfficeResult.outputFileName}`
                )}
              </span>
            </button>
          </div>

          {/* Interactive Table Grid Preview & Editing for Excel / CSV */}
          {(pdfToOfficeResult.targetFormat === 'excel' || pdfToOfficeResult.targetFormat === 'csv') &&
            editedTables.length > 0 && (
              <div className="space-y-4">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  {t(
                    'يمكنك مراجعة وتعديل أي خلية أدناه قبل تنزيل ملف Excel/CSV:',
                    'Review and edit any cell inline below prior to downloading Excel/CSV:'
                  )}
                </p>
                {editedTables.map((tbl, tIdx) => (
                  <div
                    key={tbl.id}
                    className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3"
                  >
                    <div className="mb-2 text-xs font-bold text-[var(--accent-text)]">
                      {t(tbl.titleAr, tbl.titleEn)}
                    </div>
                    <table dir={tbl.isRtl ? 'rtl' : 'ltr'} className="w-full border-collapse text-xs">
                      <tbody>
                        {tbl.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="border border-[var(--border-subtle)] p-1">
                                <input
                                  type="text"
                                  value={cell}
                                  onChange={(e) => {
                                    const nextVal = e.target.value;
                                    setEditedTables((prev) =>
                                      prev.map((candidate, ti) =>
                                        ti !== tIdx
                                          ? candidate
                                          : {
                                              ...candidate,
                                              rows: candidate.rows.map((rw, ri) =>
                                                ri !== rIdx
                                                  ? rw
                                                  : rw.map((cv, ci) => (ci === cIdx ? nextVal : cv))
                                              ),
                                            }
                                      )
                                    );
                                  }}
                                  className={`w-full min-w-[90px] rounded bg-transparent px-1.5 py-1 text-[var(--text-primary)] ${
                                    rIdx === 0 ? 'font-bold' : ''
                                  }`}
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            )}

          {/* Extracted Page Text / Structure Preview for Word, PowerPoint, HTML */}
          {(pdfToOfficeResult.targetFormat === 'word' ||
            pdfToOfficeResult.targetFormat === 'powerpoint' ||
            pdfToOfficeResult.targetFormat === 'html') && (
            <div className="space-y-3">
              {pdfToOfficeResult.extractedPages.map((pg) => (
                <div
                  key={pg.pageNumber}
                  dir={pg.hasArabic ? 'rtl' : 'ltr'}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 text-xs"
                >
                  <div className="mb-1.5 font-bold text-[var(--accent-text)]">
                    {pdfToOfficeResult.targetFormat === 'powerpoint'
                      ? t(`شريحة ${pg.pageNumber}`, `Slide ${pg.pageNumber}`)
                      : t(`صفحة ${pg.pageNumber}`, `Page ${pg.pageNumber}`)}
                  </div>
                  <pre className="whitespace-pre-wrap font-sans leading-relaxed text-[var(--text-primary)]">
                    {pg.text.trim() || t('(صفحة مصورة بدون نص مستخرج)', '(Image-only page without text layer)')}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
}
