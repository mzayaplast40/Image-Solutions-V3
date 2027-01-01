import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NeumorphicSearchInput } from '../search/NeumorphicSearchInput.tsx';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileCheck2,
  FileCode2,
  FileDiff,
  FileJson,
  FileLock2,
  FileText,
  FolderArchive,
  GitCompare,
  Info,
  Layers,
  Loader2,
  Lock,
  ScanSearch,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stamp,
  Trash2,
  Unlock,
  Upload,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { formatBytes } from '../../lib/imageEngine.ts';
import { renderPdfPageForEditor, type RenderedPdfEditorPage } from '../../lib/pdfEditorBrowser.ts';
import {
  inspectPdfTextAndTokensBrowser,
  recoverPdfPagesViaOcrBrowser,
} from '../../lib/pdfExtractBrowser.ts';
import {
  searchAcrossExtractedPages,
  type PdfExtractedPageText,
  type PdfPositionedTextToken,
} from '../../lib/pdfExtractEngine.ts';
import {
  applyTrueRedactionBrowser,
  burnAnnotationsAndFlattenBrowser,
  compareTwoPdfsBrowser,
  generateCompareSamplePairBrowser,
  generateSecuritySamplePdfBrowser,
  rasterizePdfPagesOnlyBrowser,
  renderSecurityPageThumbnailsBrowser,
  runRedactBatchPdfBrowser,
  scanSensitiveDataInWorkerBrowser,
  type BatchRedactZipResult,
  type PdfComparisonFullResult,
  type TrueRedactionResult,
} from '../../lib/pdfSecurityBrowser.ts';
import {
  applyHygieneAndBatesToPdf,
  buildVerificationReportHtml,
  buildVerificationReportJson,
  findingToRedactionBox,
  maskDisplayValue,
  type BatesStampConfig,
  type HygienePresetId,
  type RedactionStyleMode,
  type SensitiveFindingItem,
  type SensitiveFindingType,
} from '../../lib/pdfRedactProEngine.ts';
import {
  DEFAULT_PDF_PERMISSIONS,
  buildPdfComparisonReportText,
  encryptPdfWithPassword,
  flattenPdfAcroFormAndAnnotations,
  inspectPdfSecurityAndMetadata,
  scrubPdfMetadata,
  unlockPdfWithPassword,
  type PdfEncryptionAlgorithm,
  type PdfMetadataSnapshot,
  type PdfPermissionsConfig,
  type PdfRedactionBox,
  type PdfScrubMetadataOptions,
  type PdfSecurityInspectionResult,
} from '../../lib/pdfSecurityEngine.ts';
import { PDF_REDACT_PRO_UI } from '../../i18n/pdfRedactProStrings.ts';

export type PdfSecurityWorkbenchTab = 'protect' | 'redact' | 'metadata-flatten' | 'compare';

interface PdfSecurityWorkbenchProps {
  initialTab?: PdfSecurityWorkbenchTab;
}

const MAX_PDF_BYTES = 100 * 1024 * 1024;

function triggerBytesDownload(bytes: Uint8Array, mimeType: string, filename: string) {
  const safeCopy = new Uint8Array(bytes);
  const blob = new Blob([safeCopy], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function triggerTextDownload(content: string, filename: string) {
  const encoded = new TextEncoder().encode(`\uFEFF${content}`);
  triggerBytesDownload(encoded, 'text/plain;charset=utf-8', filename);
}

const DEFAULT_SCAN_CATEGORIES: Record<SensitiveFindingType, boolean> = {
  email: true,
  phone: true,
  iban: true,
  card: true,
  'national-id': true,
  'api-key': true,
  dob: true,
  custom: true,
};

const ALL_FINDING_CATEGORIES: SensitiveFindingType[] = [
  'email',
  'phone',
  'iban',
  'card',
  'national-id',
  'api-key',
  'dob',
  'custom',
];

export function PdfSecurityWorkbench({ initialTab = 'protect' }: PdfSecurityWorkbenchProps) {
  const { lang, t } = useApp();
  const isRtl = lang === 'ar' || lang === 'ur';
  const ui = PDF_REDACT_PRO_UI[lang] ?? PDF_REDACT_PRO_UI.en;

  const mainFileInputRef = useRef<HTMLInputElement>(null);
  const compareFileAInputRef = useRef<HTMLInputElement>(null);
  const compareFileBInputRef = useRef<HTMLInputElement>(null);
  const redactCanvasRef = useRef<HTMLDivElement>(null);
  const batchFilesInputRef = useRef<HTMLInputElement>(null);
  const cancelBatchRef = useRef(false);

  const [activeTab, setActiveTab] = useState<PdfSecurityWorkbenchTab>(initialTab);

  // Single-PDF primary workspace state (Protect/Unlock, Redact, Metadata/Flatten)
  const [sourceFile, setSourceFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [openPassword, setOpenPassword] = useState('');
  const [inspection, setInspection] = useState<PdfSecurityInspectionResult | null>(null);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Tab 1: Protect / Unlock
  const [lockMode, setLockMode] = useState<'encrypt' | 'unlock'>('encrypt');
  const [userPassword, setUserPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [algorithm, setAlgorithm] = useState<PdfEncryptionAlgorithm>('AES-256');
  const [permissions, setPermissions] = useState<PdfPermissionsConfig>(DEFAULT_PDF_PERMISSIONS);
  const [unlockPasswordInput, setUnlockPasswordInput] = useState('');
  const [authorizedConfirmed, setAuthorizedConfirmed] = useState(false);
  const [securityOutput, setSecurityOutput] = useState<{
    bytes: Uint8Array;
    filename: string;
    detailAr: string;
    detailEn: string;
  } | null>(null);

  // Tab 2: True Redaction Pro
  const [redactPageNum, setRedactPageNum] = useState(1);
  const [renderedRedactPage, setRenderedRedactPage] = useState<RenderedPdfEditorPage | null>(null);
  const [pageThumbnails, setPageThumbnails] = useState<string[]>([]);
  const [extractedPages, setExtractedPages] = useState<PdfExtractedPageText[]>([]);
  const [rawTokensByPage, setRawTokensByPage] = useState<Record<number, PdfPositionedTextToken[]>>({});
  const [redactionBoxes, setRedactionBoxes] = useState<PdfRedactionBox[]>([]);
  const [redactStyle, setRedactStyle] = useState<RedactionStyleMode>('black');
  const [redactFillColor, setRedactFillColor] = useState('#000000');
  const [redactStampLabel, setRedactStampLabel] = useState('[REDACTED]');
  const [redactScrubMeta, setRedactScrubMeta] = useState(true);
  const [rasterizeAllPages, setRasterizeAllPages] = useState(false);
  const [countsOnlyLog, setCountsOnlyLog] = useState(true);
  const [redactSearchQuery, setRedactSearchQuery] = useState('');
  const [enabledCategories, setEnabledCategories] = useState<Record<SensitiveFindingType, boolean>>(
    DEFAULT_SCAN_CATEGORIES
  );
  const [customWordsText, setCustomWordsText] = useState('');
  const [customRegexText, setCustomRegexText] = useState('');
  const [findings, setFindings] = useState<SensitiveFindingItem[]>([]);
  const [hasScannedSensitive, setHasScannedSensitive] = useState(false);
  const [selectedHygienePreset, setSelectedHygienePreset] = useState<HygienePresetId | null>(null);
  const [batesConfig, setBatesConfig] = useState<BatesStampConfig>({
    enabled: false,
    prefix: 'CONF-',
    startNumber: 1,
    digits: 4,
    position: 'bottom-right',
  });
  const [hygieneOutput, setHygieneOutput] = useState<{
    bytes: Uint8Array;
    filename: string;
    presetLabel: string;
    batesPages: number;
  } | null>(null);
  const [dragDraft, setDragDraft] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);
  const [redactionResult, setRedactionResult] = useState<TrueRedactionResult | null>(null);
  const [rasterVariantBytes, setRasterVariantBytes] = useState<Uint8Array | null>(null);

  // Batch (up to 20 PDFs + ZIP)
  const [batchFiles, setBatchFiles] = useState<File[]>([]);
  const [batchLimitExceeded, setBatchLimitExceeded] = useState(false);
  const [batchOcrScanned, setBatchOcrScanned] = useState(true);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    current: number;
    total: number;
    fileName: string;
  } | null>(null);
  const [batchResult, setBatchResult] = useState<BatchRedactZipResult | null>(null);

  // Tab 3: Metadata Scrub & Flatten
  const [scrubOptions, setScrubOptions] = useState<PdfScrubMetadataOptions>({
    scrubTitle: true,
    scrubAuthor: true,
    scrubSubject: true,
    scrubKeywords: true,
    scrubCreatorProducer: true,
    scrubDates: true,
    scrubCustomInfo: true,
    scrubXmpStream: true,
    scrubPieceInfo: true,
    scrubJavaScript: true,
  });
  const [metadataAfterSnapshot, setMetadataAfterSnapshot] = useState<PdfMetadataSnapshot | null>(null);
  const [metadataOutput, setMetadataOutput] = useState<{
    bytes: Uint8Array;
    filename: string;
    removedCount: number;
  } | null>(null);
  const [flattenMode, setFlattenMode] = useState<'vector-acroform' | 'visual-burn-all'>('vector-acroform');
  const [stripRemainingAnnots, setStripRemainingAnnots] = useState(false);
  const [flattenOutput, setFlattenOutput] = useState<{
    bytes: Uint8Array;
    filename: string;
    summaryAr: string;
    summaryEn: string;
  } | null>(null);

  // Tab 4: Two-PDF Compare
  const [compareFileA, setCompareFileA] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [compareFileB, setCompareFileB] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [compareResult, setCompareResult] = useState<PdfComparisonFullResult | null>(null);
  const [comparePageNum, setComparePageNum] = useState(1);
  const [compareViewMode, setCompareViewMode] = useState<'side-by-side' | 'heatmap' | 'text-diff'>('heatmap');

  const refreshInspectionAndExtract = useCallback(
    async (bytes: Uint8Array, passwordUsed?: string) => {
      const info = await inspectPdfSecurityAndMetadata(bytes.slice(), passwordUsed);
      setInspection(info);

      if (!info.requiresPassword) {
        try {
          const [ext, thumbs] = await Promise.all([
            inspectPdfTextAndTokensBrowser(bytes.slice()),
            renderSecurityPageThumbnailsBrowser(bytes.slice(), {
              maxWidthPx: 120,
              password: passwordUsed,
            }).catch(() => [] as string[]),
          ]);
          setExtractedPages(ext.pages);
          setRawTokensByPage(ext.rawTokensByPage);
          setPageThumbnails(thumbs);
        } catch {
          setExtractedPages([]);
          setRawTokensByPage({});
          setPageThumbnails([]);
        }
      } else {
        setExtractedPages([]);
        setRawTokensByPage({});
        setPageThumbnails([]);
      }
      return info;
    },
    []
  );

  const loadSinglePdfBytes = useCallback(
    async (fileName: string, bytes: Uint8Array, passwordUsed?: string) => {
      setErrorMsg(null);
      setSuccessMsg(null);
      setSecurityOutput(null);
      setRedactionBoxes([]);
      setFindings([]);
      setHasScannedSensitive(false);
      setRedactionResult(null);
      setRasterVariantBytes(null);
      setHygieneOutput(null);
      setMetadataAfterSnapshot(null);
      setMetadataOutput(null);
      setFlattenOutput(null);
      setPageThumbnails([]);
      setRedactPageNum(1);
      setBusyMessage(t('جارٍ فحص بنية الملف والأمان...', 'Inspecting PDF security & metadata...'));
      try {
        setSourceFile({ name: fileName, bytes });
        const info = await refreshInspectionAndExtract(bytes, passwordUsed);
        if (info.requiresPassword && !passwordUsed) {
          setLockMode('unlock');
          setSuccessMsg(
            t(
              'تم اكتشاف تشفير على الملف. أدخل كلمة المرور المصرح بها في تبويب «التشفير وفك القفل» لفتحه أو إزالة الحماية.',
              'This PDF is password-encrypted. Enter your authorized password in Protect & Unlock to open or unlock it.'
            )
          );
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : t('تعذر قراءة ملف PDF المحدد.', 'Could not parse the selected PDF file.')
        );
      } finally {
        setBusyMessage(null);
      }
    },
    [refreshInspectionAndExtract, t]
  );

  const handleMainFileSelect = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (file.size > MAX_PDF_BYTES) {
      setErrorMsg(t('الحد الأقصى لحجم الملف هو 100 ميجابايت.', 'Maximum file size is 100 MB.'));
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    setOpenPassword('');
    await loadSinglePdfBytes(file.name, bytes);
  };

  const handleLoadSampleSecurityPdf = async () => {
    setBusyMessage(t('جارٍ إنشاء ملف الاختبار السري...', 'Generating sample sensitive PDF...'));
    setErrorMsg(null);
    try {
      const sample = await generateSecuritySamplePdfBrowser();
      const bytes = new Uint8Array(await sample.arrayBuffer());
      setOpenPassword('');
      await loadSinglePdfBytes(sample.name, bytes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('تعذر إنشاء النموذج.', 'Failed to generate sample.'));
      setBusyMessage(null);
    }
  };

  // Render active page on True Redaction canvas
  useEffect(() => {
    let cancelled = false;
    if (!sourceFile || activeTab !== 'redact' || inspection?.requiresPassword) {
      setRenderedRedactPage(null);
      return;
    }
    void renderPdfPageForEditor(sourceFile.bytes.slice(), redactPageNum, 920)
      .then((rendered) => {
        if (!cancelled) setRenderedRedactPage(rendered);
      })
      .catch(() => {
        if (!cancelled) setRenderedRedactPage(null);
      });
    return () => {
      cancelled = true;
    };
  }, [sourceFile, activeTab, redactPageNum, inspection?.requiresPassword]);

  const handleEncryptAction = async () => {
    if (!sourceFile) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSecurityOutput(null);
    setBusyMessage(t(`جارٍ تشفير الملف بخوارزمية ${algorithm}...`, `Encrypting PDF with ${algorithm}...`));
    try {
      const res = await encryptPdfWithPassword(sourceFile.bytes.slice(), {
        userPassword,
        ownerPassword,
        algorithm,
        permissions,
        currentPassword: openPassword || undefined,
      });
      const outName = `protected-${sourceFile.name}`;
      setSecurityOutput({
        bytes: res.pdfBytes,
        filename: outName,
        detailAr: `تم تشفير ${res.pageCount} صفحات باستخدام ${res.algorithm} (${
          res.hasOpenPassword ? 'مع كلمة مرور فتح' : 'صلاحيات مالك فقط'
        }).`,
        detailEn: `Encrypted ${res.pageCount} pages with ${res.algorithm} (${
          res.hasOpenPassword ? 'Open password required' : 'Owner permissions only'
        }).`,
      });
      setSuccessMsg(t('تم تشفير ملف PDF بنجاح وأصبح جاهزًا للتنزيل.', 'PDF encrypted successfully and ready to download.'));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('فشل تشفير الملف.', 'Encryption failed.'));
    } finally {
      setBusyMessage(null);
    }
  };

  const handleUnlockAction = async () => {
    if (!sourceFile) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSecurityOutput(null);
    setBusyMessage(t('جارٍ التحقق من كلمة المرور وإزالة التشفير...', 'Verifying password & unlocking PDF...'));
    try {
      const res = await unlockPdfWithPassword(sourceFile.bytes.slice(), {
        password: unlockPasswordInput,
        authorizedConfirmed,
      });
      const outName = `unlocked-${sourceFile.name}`;
      setSecurityOutput({
        bytes: res.pdfBytes,
        filename: outName,
        detailAr: res.wasEncrypted
          ? `تم التحقق وإزالة التشفير من ${res.pageCount} صفحات (ملف مفتوح الآن دون كلمة مرور).`
          : `الملف لم يكن مشفرًا أصلًا (${res.pageCount} صفحات).`,
        detailEn: res.wasEncrypted
          ? `Verified password and unlocked ${res.pageCount} pages into a clean unencrypted PDF.`
          : `File was not encrypted (${res.pageCount} pages).`,
      });
      setOpenPassword('');
      await refreshInspectionAndExtract(res.pdfBytes);
      setSuccessMsg(t('تم فك قفل الملف بتصريح صحيح والتحقق من خلوه من التشفير.', 'Authorized unlock succeeded and verified unencrypted.'));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('تعذر فك قفل الملف.', 'Unlock failed.'));
    } finally {
      setBusyMessage(null);
    }
  };

  // Tab 2: Interactive Drag-to-Redact handlers
  const getRelativePointerPos = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = redactCanvasRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x: nx, y: ny };
  };

  const handleRedactMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!renderedRedactPage) return;
    const pt = getRelativePointerPos(e);
    if (!pt) return;
    setDragDraft({ startX: pt.x, startY: pt.y, curX: pt.x, curY: pt.y });
  };

  const handleRedactMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragDraft) return;
    const pt = getRelativePointerPos(e);
    if (!pt) return;
    setDragDraft((prev) => (prev ? { ...prev, curX: pt.x, curY: pt.y } : null));
  };

  const handleRedactMouseUp = () => {
    if (!dragDraft) return;
    const x = Math.min(dragDraft.startX, dragDraft.curX);
    const y = Math.min(dragDraft.startY, dragDraft.curY);
    const width = Math.abs(dragDraft.curX - dragDraft.startX);
    const height = Math.abs(dragDraft.curY - dragDraft.startY);
    setDragDraft(null);
    if (width >= 0.015 && height >= 0.012) {
      setRedactionBoxes((prev) => [
        ...prev,
        {
          id: `red-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          pageNumber: redactPageNum,
          x,
          y,
          width,
          height,
          label: redactStampLabel || undefined,
        },
      ]);
    }
  };

  const handleMarkSearchTermForRedaction = (queryStr?: string) => {
    const q = (queryStr ?? redactSearchQuery).trim();
    if (!q || extractedPages.length === 0) return;
    const matches = searchAcrossExtractedPages(extractedPages, q, {
      normalizeArabic: true,
      caseSensitive: false,
    });
    if (matches.length === 0) {
      setErrorMsg(
        t(
          `لم يُعثر على "${q}" داخل طبقة النص القابلة للاستخراج.`,
          `No matching text hits found for "${q}".`
        )
      );
      return;
    }
    setErrorMsg(null);
    const additions: PdfRedactionBox[] = [];
    for (const m of matches) {
      for (const b of m.boxes) {
        additions.push({
          id: `hit-${m.id}-${Math.random().toString(36).slice(2, 6)}`,
          pageNumber: m.pageNumber,
          x: Math.max(0, b.x - 0.004),
          y: Math.max(0, b.y - 0.004),
          width: Math.min(1, b.width + 0.008),
          height: Math.min(1, b.height + 0.008),
          label: q,
        });
      }
    }
    setRedactionBoxes((prev) => [...prev, ...additions]);
    setSuccessMsg(
      t(
        `تمت إضافة ${additions.length} مربع طمس لتطابقات "${q}".`,
        `Added ${additions.length} redaction box(es) matching "${q}".`
      )
    );
  };

  const handleScanSensitivePatterns = async (pagesOverride?: PdfExtractedPageText[]) => {
    const pagesToScan = pagesOverride ?? extractedPages;
    if (!sourceFile || pagesToScan.length === 0) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyMessage(t('جارٍ مسح وتحليل البيانات الحساسة في المستند...', 'Scanning document for sensitive patterns...'));
    try {
      const detected = await scanSensitiveDataInWorkerBrowser(pagesToScan, {
        enabledTypes: enabledCategories,
        customWordsText,
        customRegexText,
      });
      setFindings(detected);
      setHasScannedSensitive(true);
      if (detected.length === 0) {
        setErrorMsg(
          t(
            'لم تُكتشف أنماط مطابقة في طبقة النص؛ جرّب تشغيل «مسح OCR محلي» إذا كانت الصفحة مصوّرة أو ارسم مربعًا يدويًا.',
            'No matching sensitive entities found in text layer; try Local OCR Scan for scanned pages or draw boxes manually.'
          )
        );
      } else {
        setSuccessMsg(
          t(
            `تم اكتشاف ${detected.length} عنصرًا حساسًا جاهزًا للمراجعة والطمس.`,
            `Detected ${detected.length} sensitive item(s) grouped for review.`
          )
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : t('تعذر إتمام الفحص التلقائي.', 'Sensitive pattern scan failed.')
      );
    } finally {
      setBusyMessage(null);
    }
  };

  const handleRunLocalOcrScan = async () => {
    if (!sourceFile) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyMessage(ui.ocrScanningMsg);
    try {
      const ocrResult = await recoverPdfPagesViaOcrBrowser(
        sourceFile.bytes.slice(),
        rawTokensByPage,
        (prog) => {
          setBusyMessage(t(prog.messageAr, prog.messageEn));
        }
      );
      setExtractedPages(ocrResult.pages);
      const detected = await scanSensitiveDataInWorkerBrowser(ocrResult.pages, {
        enabledTypes: enabledCategories,
        customWordsText,
        customRegexText,
      });
      setFindings(detected);
      setHasScannedSensitive(true);
      setSuccessMsg(
        t(
          `اكتمل مسح OCR المحلي وتم العثور على ${detected.length} عنصرًا حساسًا.`,
          `Local OCR scan completed and detected ${detected.length} sensitive item(s).`
        )
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : t('تعذر تشغيل مسح OCR المحلي.', 'Local OCR scan failed.')
      );
    } finally {
      setBusyMessage(null);
    }
  };

  const runRedactionWithInputs = async (
    boxesToBurn: PdfRedactionBox[],
    proofStrings: string[],
    countsMap: Partial<Record<SensitiveFindingType | 'manual', number>>
  ) => {
    if (!sourceFile) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setRasterVariantBytes(null);
    setBusyMessage(
      t(
        'جارٍ تنفيذ الطمس الحقيقي وحذف المحتوى الأساسي وفحص النتيجة...',
        'Applying permanent raster redaction & verifying content removal...'
      )
    );
    try {
      const activeFillHex =
        redactStyle === 'white' ? '#FFFFFF' : redactStyle === 'pattern' ? '#0F172A' : redactFillColor;
      const res = await applyTrueRedactionBrowser(sourceFile.bytes.slice(), boxesToBurn, {
        fillColorHex: activeFillHex,
        redactionStyle: redactStyle,
        redactionLabel: redactStyle === 'label' ? redactStampLabel.trim() || '[REDACTED]' : undefined,
        scrubMetadataAfter: redactScrubMeta || selectedHygienePreset === 'safe-to-share',
        rasterizeAllPages,
        hygienePreset: selectedHygienePreset,
        bates:
          selectedHygienePreset === 'legal' || batesConfig.enabled
            ? { ...batesConfig, enabled: true }
            : undefined,
        targetStringsForProof: proofStrings,
        countsByCategory: countsMap,
        countsOnlyLog,
        sourceFileName: sourceFile.name,
        password: openPassword || undefined,
      });
      setRedactionResult(res);
      setSuccessMsg(
        t(
          `تم الطمس الحقيقي لـ ${res.redactionBoxCount} منطقة في ${res.redactedPages.length} صفحة وحذف النص الأساسي نهائيًا.`,
          `True redaction applied across ${res.redactedPages.length} page(s); underlying text permanently destroyed.`
        )
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('تعذر تطبيق الطمس.', 'Redaction failed.'));
    } finally {
      setBusyMessage(null);
    }
  };

  const handleApplyTrueRedaction = async () => {
    const selectedFindings = findings.filter((f) => f.checked);
    const countsMap: Partial<Record<SensitiveFindingType | 'manual', number>> = {};
    for (const f of selectedFindings) {
      countsMap[f.type] = (countsMap[f.type] ?? 0) + 1;
    }
    const manualCount = redactionBoxes.filter((b) => !b.id.startsWith('auto-')).length;
    if (manualCount > 0) {
      countsMap.manual = manualCount;
    }
    const targetStrings = selectedFindings.map((f) => f.matchedText);
    await runRedactionWithInputs(redactionBoxes, targetStrings, countsMap);
  };

  const handleRedactAllSelectedFindings = async () => {
    const checkedFindings = findings.filter((f) => f.checked);
    if (checkedFindings.length === 0) return;
    const manualOnly = redactionBoxes.filter((b) => !b.id.startsWith('auto-'));
    const labelForBox = redactStyle === 'label' ? redactStampLabel.trim() || '[REDACTED]' : undefined;
    const autoBoxes = checkedFindings.map((f) => findingToRedactionBox(f, labelForBox));
    const combinedBoxes = [...manualOnly, ...autoBoxes];
    setRedactionBoxes(combinedBoxes);

    const countsMap: Partial<Record<SensitiveFindingType | 'manual', number>> = {};
    for (const f of checkedFindings) {
      countsMap[f.type] = (countsMap[f.type] ?? 0) + 1;
    }
    if (manualOnly.length > 0) {
      countsMap.manual = manualOnly.length;
    }
    await runRedactionWithInputs(
      combinedBoxes,
      checkedFindings.map((f) => f.matchedText),
      countsMap
    );
  };

  const handleApplyStandaloneHygiene = async (presetOverride?: HygienePresetId) => {
    if (!sourceFile) return;
    const presetToUse = presetOverride ?? selectedHygienePreset ?? 'safe-to-share';
    setSelectedHygienePreset(presetToUse);
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyMessage(t('جارٍ تطبيق إعدادات النظافة والأمان على PDF...', 'Applying document hygiene preset...'));
    try {
      const res = await applyHygieneAndBatesToPdf(sourceFile.bytes.slice(), {
        preset: presetToUse,
        bates:
          presetToUse === 'legal' ? { ...batesConfig, enabled: true } : undefined,
        password: openPassword || undefined,
      });
      setHygieneOutput({
        bytes: res.pdfBytes,
        filename: `${presetToUse}-${sourceFile.name}`,
        presetLabel: ui.presets[presetToUse].title,
        batesPages: res.batesAppliedPages,
      });
      setSuccessMsg(
        t(
          `تم تطبيق إعداد النظافة (${ui.presets[presetToUse].title}) بنجاح.`,
          `Applied hygiene preset (${ui.presets[presetToUse].title}) successfully.`
        )
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('تعذر تطبيق إعداد النظافة.', 'Hygiene preset failed.'));
    } finally {
      setBusyMessage(null);
    }
  };

  const handleExportRasterOnlyVariant = async () => {
    const baseBytes = redactionResult?.pdfBytes ?? sourceFile?.bytes;
    if (!baseBytes) return;
    setErrorMsg(null);
    setBusyMessage(t('جارٍ توليد نسخة الصفحات المصوّرة فقط...', 'Exporting rasterized-pages-only PDF variant...'));
    try {
      const variantBytes =
        rasterVariantBytes ??
        (await rasterizePdfPagesOnlyBrowser(baseBytes.slice(), {
          password: redactionResult ? undefined : openPassword || undefined,
          scrubMetadata: true,
        }));
      setRasterVariantBytes(variantBytes);
      triggerBytesDownload(
        variantBytes,
        'application/pdf',
        `raster-only-${sourceFile?.name ?? 'document.pdf'}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : t('تعذر توليد النسخة المصوّرة.', 'Raster-only export failed.')
      );
    } finally {
      setBusyMessage(null);
    }
  };

  const handleBatchFilesSelect = (list: FileList | null) => {
    if (!list) return;
    const picked = Array.from(list).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    setBatchLimitExceeded(picked.length > 20);
    setBatchFiles(picked.slice(0, 20));
    setBatchResult(null);
  };

  const handleRunBatchZip = async () => {
    if (batchFiles.length === 0) return;
    cancelBatchRef.current = false;
    setBatchRunning(true);
    setBatchResult(null);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const payloads = await Promise.all(
        batchFiles.slice(0, 20).map(async (f) => ({
          name: f.name,
          bytes: new Uint8Array(await f.arrayBuffer()),
        }))
      );
      const res = await runRedactBatchPdfBrowser(
        payloads,
        {
          scanOptions: {
            enabledTypes: enabledCategories,
            customWordsText,
            customRegexText,
          },
          redactionStyle: redactStyle,
          fillColorHex:
            redactStyle === 'white'
              ? '#FFFFFF'
              : redactStyle === 'pattern'
                ? '#0F172A'
                : redactFillColor,
          redactionLabel:
            redactStyle === 'label' ? redactStampLabel.trim() || '[REDACTED]' : undefined,
          scrubMetadataAfter: redactScrubMeta || selectedHygienePreset === 'safe-to-share',
          rasterizeAllPages,
          hygienePreset: selectedHygienePreset,
          bates:
            selectedHygienePreset === 'legal' || batesConfig.enabled
              ? { ...batesConfig, enabled: true }
              : undefined,
          ocrIfScanned: batchOcrScanned,
          isRtlReport: isRtl,
          reportLabels: ui.reportLabels,
        },
        (prog) => setBatchProgress(prog),
        () => cancelBatchRef.current
      );
      setBatchResult(res);
      setSuccessMsg(
        t(
          `تمت معالجة ${res.processedCount} ملفات وتطبيق ${res.totalBoxes} طمس بنجاح.`,
          `Batch completed: ${res.processedCount} file(s) processed with ${res.totalBoxes} redaction(s).`
        )
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('فشلت معالجة الدفعة.', 'Batch processing failed.'));
    } finally {
      setBatchRunning(false);
      setBatchProgress(null);
    }
  };

  // Tab 3: Metadata Scrub & Flatten
  const handleScrubMetadata = async () => {
    if (!sourceFile) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyMessage(t('جارٍ حذف البيانات الوصفية وXMP...', 'Scrubbing PDF metadata & XMP stream...'));
    try {
      const res = await scrubPdfMetadata(sourceFile.bytes.slice(), {
        ...scrubOptions,
        password: openPassword || undefined,
      });
      setMetadataAfterSnapshot(res.after);
      setMetadataOutput({
        bytes: res.pdfBytes,
        filename: `cleaned-metadata-${sourceFile.name}`,
        removedCount: res.removedCount,
      });
      setSuccessMsg(
        t(
          `تم تنظيف ${res.removedCount} عنصر بيانات وصفية/خفية من الملف دون إبقاء بيانات المنتج.`,
          `Scrubbed ${res.removedCount} metadata/XMP item(s) cleanly.`
        )
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('تعذر حذف البيانات الوصفية.', 'Metadata scrub failed.'));
    } finally {
      setBusyMessage(null);
    }
  };

  const handleFlattenFormsAndAnnotations = async () => {
    if (!sourceFile) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyMessage(t('جارٍ تسطيح النماذج والتعليقات...', 'Flattening forms & annotations...'));
    try {
      if (flattenMode === 'vector-acroform') {
        const res = await flattenPdfAcroFormAndAnnotations(sourceFile.bytes.slice(), {
          flattenForms: true,
          stripRemainingAnnotations: stripRemainingAnnots,
          password: openPassword || undefined,
        });
        setFlattenOutput({
          bytes: res.pdfBytes,
          filename: `flattened-${sourceFile.name}`,
          summaryAr: `تم تسطيح ${res.flattenedFormFields} حقل نموذج وإزالة ${res.clearedAnnotations} تعليق/عنصر تفاعلي في ${res.pageCount} صفحات.`,
          summaryEn: `Flattened ${res.flattenedFormFields} form field(s) and cleared ${res.clearedAnnotations} interactive annotation(s) across ${res.pageCount} page(s).`,
        });
      } else {
        const res = await burnAnnotationsAndFlattenBrowser(sourceFile.bytes.slice(), {
          password: openPassword || undefined,
        });
        setFlattenOutput({
          bytes: res.pdfBytes,
          filename: `burned-flat-${sourceFile.name}`,
          summaryAr: `تم حرق وتسطيح جميع التعليقات والنماذج والتوقيعات بصريًا في ${res.pageCount} صفحات ثابتة غير قابلة للتعديل.`,
          summaryEn: `Visually burned & flattened all comments, stamps, signatures, and forms into ${res.pageCount} static non-editable page(s).`,
        });
      }
      setSuccessMsg(t('تم تسطيح المستند بنجاح.', 'Document flattened successfully.'));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('تعذر تسطيح المستند.', 'Flattening failed.'));
    } finally {
      setBusyMessage(null);
    }
  };

  // Tab 4: Compare Two PDFs
  const runCompareDocs = useCallback(
    async (a: { name: string; bytes: Uint8Array }, b: { name: string; bytes: Uint8Array }) => {
      setErrorMsg(null);
      setSuccessMsg(null);
      setBusyMessage(
        t('جارٍ مقارنة النصوص والخريطة البصرية بين الملفين...', 'Comparing text lines & pixel visual heatmaps...')
      );
      try {
        const res = await compareTwoPdfsBrowser(a.bytes.slice(), b.bytes.slice());
        setCompareResult(res);
        setComparePageNum(1);
        setSuccessMsg(
          t(
            `اكتملت المقارنة: التطابق النصي ${res.overallTextSimilarityPercent}% والاختلاف البصري ${res.overallVisualDiffPercent.toFixed(2)}%.`,
            `Comparison ready: ${res.overallTextSimilarityPercent}% text similarity, ${res.overallVisualDiffPercent.toFixed(2)}% visual diff.`
          )
        );
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : t('تعذرت مقارنة الملفين.', 'PDF comparison failed.'));
      } finally {
        setBusyMessage(null);
      }
    },
    [t]
  );

  const handleLoadSampleComparePair = async () => {
    setBusyMessage(t('جارٍ توليد نسختي العقد v1 و v2 للمقارنة...', 'Generating sample contract v1 & v2...'));
    try {
      const { fileA, fileB } = await generateCompareSamplePairBrowser();
      const [bA, bB] = await Promise.all([
        fileA.arrayBuffer().then((buf) => new Uint8Array(buf)),
        fileB.arrayBuffer().then((buf) => new Uint8Array(buf)),
      ]);
      const objA = { name: fileA.name, bytes: bA };
      const objB = { name: fileB.name, bytes: bB };
      setCompareFileA(objA);
      setCompareFileB(objB);
      await runCompareDocs(objA, objB);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('فشل توليد نموذج المقارنة.', 'Sample generation failed.'));
      setBusyMessage(null);
    }
  };

  const activeComparePage = useMemo(
    () => compareResult?.pageResults.find((p) => p.pageNumber === comparePageNum) ?? null,
    [compareResult, comparePageNum]
  );

  const currentPageBoxes = useMemo(
    () => redactionBoxes.filter((b) => b.pageNumber === redactPageNum),
    [redactionBoxes, redactPageNum]
  );

  const groupedFindings = useMemo(() => {
    const map = new Map<SensitiveFindingType, SensitiveFindingItem[]>();
    for (const cat of ALL_FINDING_CATEGORIES) {
      const items = findings.filter((f) => f.type === cat);
      if (items.length > 0) map.set(cat, items);
    }
    return map;
  }, [findings]);

  const selectedFindingsCount = useMemo(
    () => findings.filter((f) => f.checked).length,
    [findings]
  );

  const pageBadgeCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const b of redactionBoxes) {
      counts.set(b.pageNumber, (counts.get(b.pageNumber) ?? 0) + 1);
    }
    if (counts.size === 0) {
      for (const f of findings) {
        if (f.checked) counts.set(f.pageNumber, (counts.get(f.pageNumber) ?? 0) + 1);
      }
    }
    return counts;
  }, [redactionBoxes, findings]);

  const tabs: Array<{ id: PdfSecurityWorkbenchTab; labelAr: string; labelEn: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'protect', labelAr: 'التشفير وفك القفل', labelEn: 'Protect & Unlock', icon: Lock },
    { id: 'redact', labelAr: 'طمس حقيقي (Redaction)', labelEn: 'True Redaction', icon: Eraser },
    { id: 'metadata-flatten', labelAr: 'البيانات الوصفية والتسطيح', labelEn: 'Metadata & Flatten', icon: Layers },
    { id: 'compare', labelAr: 'مقارنة ملفين PDF', labelEn: 'Compare Two PDFs', icon: GitCompare },
  ];

  return (
    <div className="space-y-6">
      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setErrorMsg(null);
              }}
              className={`flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                active
                  ? 'brand-gradient text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{t(tab.labelAr, tab.labelEn)}</span>
            </button>
          );
        })}
      </div>

      {/* Explicit Electronic Signature Legal Limitations Disclosure (Stage P-6 Requirement) */}
      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs leading-relaxed text-[var(--text-primary)]">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <div>
            <p className="font-bold">
              {t(
                'إفصاح مهم حول حدود التوقيع الإلكتروني والتشفير:',
                'Important Disclosure on Electronic Signature & Security Scope:'
              )}
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              {t(
                'أي توقيع يُرسم أو يُدرج محليًا في المتصفح يُعد «توقيعًا إلكترونيًا بصريًا بسيطًا» لأغراض الاعتماد الداخلي فقط، ولا يُعد توقيعًا رقميًا مؤهلًا قانونيًا (QES / PKI / X.509) ما لم يُدمج بشهادة من مزود تصديق معتمد (TSP/CA). كذلك لا نقوم بكسر أو تجاوز كلمات مرور أي ملف دون إدخال كلمة المرور الصحيحة من مالك الملف.',
                'Any signature drawn or placed client-side is a visual simple electronic signature only—NOT a legally qualified cryptographic PKI/X.509 digital signature (eIDAS/ITIDA/AATL) without an accredited Certificate Authority (TSP/CA). Furthermore, encrypted PDFs are never cracked or bypassed without a valid user-supplied password.'
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Single-file Uploader Header (for Protect, Redact, Metadata/Flatten tabs) */}
      {activeTab !== 'compare' && (
        <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <input
            ref={mainFileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              void handleMainFileSelect(e.target.files);
              e.target.value = '';
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--purple-panel)] text-[var(--accent-text)]">
                <FileLock2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  {sourceFile
                    ? sourceFile.name
                    : t('اختر ملف PDF لتأمينه أو طمسه أو تنظيف بياناته', 'Select a PDF document to protect, redact, or clean')}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {sourceFile && inspection
                    ? t(
                        `الحجم: ${formatBytes(inspection.fileSizeBytes)} · الصفحات: ${
                          inspection.requiresPassword ? 'محمي بكلمة مرور' : inspection.pageCount
                        } · حقول النماذج: ${inspection.formFieldCount} · التعليقات: ${inspection.annotationCount}`,
                        `Size: ${formatBytes(inspection.fileSizeBytes)} · Pages: ${
                          inspection.requiresPassword ? 'Locked' : inspection.pageCount
                        } · Forms: ${inspection.formFieldCount} · Annotations: ${inspection.annotationCount}`
                      )
                    : t('المعالجة تتم محليًا بالكامل داخل متصفح جهازك دون رفع أي مستند سري.', '100% local in-browser processing—confidential files never leave your device.')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => mainFileInputRef.current?.click()}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg brand-gradient px-4 py-2 text-sm font-semibold text-white"
              >
                <Upload className="h-4 w-4" />
                <span>{sourceFile ? t('تغيير الملف', 'Replace PDF') : t('رفع ملف PDF', 'Upload PDF')}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleLoadSampleSecurityPdf()}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
                <span>{t('تحميل نموذج ملف سري للاختبار', 'Load Sample Sensitive PDF')}</span>
              </button>
            </div>
          </div>

          {/* If uploaded file requires password to inspect for Redact / Metadata tabs */}
          {sourceFile && inspection?.requiresPassword && activeTab !== 'protect' && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
              <Lock className="h-4 w-4 text-amber-500" />
              <span className="font-semibold text-[var(--text-primary)]">
                {t('هذا الملف مشفر؛ أدخل كلمة المرور المصرح بها لفتحه هنا أو فك قفله في التبويب الأول:', 'File is encrypted. Supply authorized password to inspect:')}
              </span>
              <input
                type="password"
                value={openPassword}
                onChange={(e) => setOpenPassword(e.target.value)}
                placeholder={t('كلمة مرور الملف', 'Document password')}
                className="min-h-[36px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={() => void refreshInspectionAndExtract(sourceFile.bytes, openPassword)}
                className="min-h-[36px] rounded-lg brand-gradient px-3 text-xs font-semibold text-white"
              >
                {t('فتح بالتحقق', 'Verify & Open')}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Feedback banners */}
      {busyMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--btn-primary)]/40 bg-[var(--purple-panel)] px-4 py-3 text-sm font-semibold text-[var(--text-primary)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-text)]" />
          <span>{busyMessage}</span>
        </div>
      )}
      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-400">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* ==================== TAB 1: PROTECT & AUTHORIZED UNLOCK ==================== */}
      {activeTab === 'protect' && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div>
              <h3 className="text-lg font-bold text-[var(--text-primary)]">
                {t('تشفير PDF بكلمة مرور أو إزالة الحماية بتصريح المالك', 'PDF Password Encryption & Authorized Removal')}
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                {t(
                  'يدعم التشفير القياسي AES-256 (ISO 32000-2) وAES-128 مع ضبط صلاحيات الطباعة والنسخ والتعديل.',
                  'Supports standard AES-256 (ISO 32000-2) and AES-128 encryption with granular print/copy/edit permissions.'
                )}
              </p>
            </div>
            <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
              <button
                type="button"
                onClick={() => setLockMode('encrypt')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                  lockMode === 'encrypt' ? 'brand-gradient text-white' : 'text-[var(--text-secondary)]'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                <span>{t('إضافة تشفير وحماية', 'Add Password')}</span>
              </button>
              <button
                type="button"
                onClick={() => setLockMode('unlock')}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                  lockMode === 'unlock' ? 'brand-gradient text-white' : 'text-[var(--text-secondary)]'
                }`}
              >
                <Unlock className="h-3.5 w-3.5" />
                <span>{t('إزالة كلمة المرور (بتصريح)', 'Authorized Unlock')}</span>
              </button>
            </div>
          </div>

          {lockMode === 'encrypt' ? (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--text-primary)]">
                    {t('كلمة مرور فتح الملف (User Password)', 'Document Open Password (User Password)')}
                  </label>
                  <div className="relative mt-1.5 flex items-center">
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      value={userPassword}
                      onChange={(e) => setUserPassword(e.target.value)}
                      placeholder={t('تُطلب عند فتح الملف...', 'Required to open the PDF...')}
                      className="min-h-[42px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-sm text-[var(--text-primary)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswords((v) => !v)}
                      aria-label={t('إظهار أو إخفاء كلمة المرور', 'Toggle password visibility')}
                      className="mx-1.5 rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                    >
                      {showPasswords ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--text-primary)]">
                    {t('كلمة مرور المالك/الصلاحيات (Owner Password - اختياري)', 'Owner / Permissions Password (Optional)')}
                  </label>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    placeholder={t('للتحكم في منع النسخ والطباعة والتعديل...', 'Controls print/copy/edit restrictions...')}
                    className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-sm text-[var(--text-primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--text-primary)]">
                    {t('خوارزمية التشفير', 'Encryption Standard')}
                  </label>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    {(['AES-256', 'AES-128'] as PdfEncryptionAlgorithm[]).map((alg) => (
                      <button
                        key={alg}
                        type="button"
                        onClick={() => setAlgorithm(alg)}
                        className={`min-h-[40px] rounded-lg border px-3 text-xs font-bold ${
                          algorithm === alg
                            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {alg === 'AES-256' ? 'AES-256 (ISO 32000-2)' : 'AES-128 (Compatible)'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
                <h4 className="text-xs font-bold text-[var(--text-primary)]">
                  {t('صلاحيات المستخدم عند فتح الملف', 'Document Usage Permissions')}
                </h4>

                <div>
                  <label className="block text-xs text-[var(--text-secondary)]">
                    {t('الطباعة', 'Printing Permission')}
                  </label>
                  <select
                    value={String(permissions.printing)}
                    onChange={(e) => {
                      const v = e.target.value;
                      setPermissions((p) => ({
                        ...p,
                        printing:
                          v === 'false'
                            ? false
                            : v === 'lowResolution'
                            ? 'lowResolution'
                            : 'highResolution',
                      }));
                    }}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)]"
                  >
                    <option value="highResolution">{t('مسموح بدقة عالية', 'Allow High Resolution')}</option>
                    <option value="lowResolution">{t('مسموح بدقة منخفضة فقط', 'Allow Low Resolution Only')}</option>
                    <option value="false">{t('منع الطباعة', 'Disallow Printing')}</option>
                  </select>
                </div>

                {(
                  [
                    ['copying', 'السماح بنسخ النص والصور', 'Allow copying text & graphics'],
                    ['modifying', 'السماح بتعديل المستند', 'Allow modifying document content'],
                    ['annotating', 'السماح بإضافة تعليقات', 'Allow adding annotations & notes'],
                    ['fillingForms', 'السماح بتعبئة حقول النماذج', 'Allow filling interactive forms'],
                    ['documentAssembly', 'السماح بتدوير/حذف الصفحات', 'Allow page assembly & rotation'],
                  ] as Array<[keyof PdfPermissionsConfig, string, string]>
                ).map(([key, ar, en]) => (
                  <label key={key} className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      checked={Boolean(permissions[key])}
                      onChange={(e) =>
                        setPermissions((p) => ({ ...p, [key]: e.target.checked }))
                      }
                      className="h-4 w-4 rounded accent-[var(--btn-primary)]"
                    />
                    <span>{t(ar, en)}</span>
                  </label>
                ))}
              </div>

              <div className="lg:col-span-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={!sourceFile || Boolean(busyMessage)}
                  onClick={() => void handleEncryptAction()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg brand-gradient px-6 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>{t('تطبيق التشفير وحفظ PDF محمي', 'Encrypt & Prepare Protected PDF')}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4 max-w-xl">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 text-xs text-[var(--text-secondary)]">
                {t(
                  'تعمل أداة إزالة الحماية فقط عندما يكون لديك حق الوصول القانوني وتُدخل كلمة المرور الصحيحة للمستند.',
                  'Password removal strictly requires explicit user authorization and the valid document password.'
                )}
              </div>

              <label className="flex items-start gap-2.5 text-xs font-semibold text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={authorizedConfirmed}
                  onChange={(e) => setAuthorizedConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-[var(--btn-primary)]"
                />
                <span>
                  {t(
                    'أؤكد أنني المالك أو أملك تصريحًا قانونيًا لإزالة الحماية عن هذا الملف وأنني أمتلك كلمة المرور الصحيحة.',
                    'I confirm I hold legal access rights to this PDF and possess its valid password.'
                  )}
                </span>
              </label>

              <div>
                <label className="block text-xs font-bold text-[var(--text-primary)]">
                  {t('كلمة المرور الحالية للمستند', 'Current Document Password')}
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  value={unlockPasswordInput}
                  onChange={(e) => setUnlockPasswordInput(e.target.value)}
                  placeholder={t('أدخل كلمة المرور الصحيحة...', 'Enter valid password...')}
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>

              <button
                type="button"
                disabled={!sourceFile || Boolean(busyMessage)}
                onClick={() => void handleUnlockAction()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg brand-gradient px-6 py-2.5 text-sm font-bold text-white disabled:opacity-50"
              >
                <Unlock className="h-4 w-4" />
                <span>{t('التحقق وإزالة كلمة المرور', 'Verify Password & Unlock PDF')}</span>
              </button>
            </div>
          )}

          {securityOutput && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
              <div>
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  {t(securityOutput.detailAr, securityOutput.detailEn)}
                </p>
                <p className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                  {securityOutput.filename} · {formatBytes(securityOutput.bytes.length)}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  triggerBytesDownload(securityOutput.bytes, 'application/pdf', securityOutput.filename)
                }
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg brand-gradient px-4 py-2 text-sm font-bold text-white"
              >
                <Download className="h-4 w-4" />
                <span>{t('تنزيل الملف الناتج', 'Download PDF')}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: TRUE PERMANENT REDACTION PRO ==================== */}
      {activeTab === 'redact' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* Controls Column */}
            <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-5 backdrop-blur-md lg:col-span-5">
              <div>
                <h3 className="text-lg font-bold text-[var(--text-primary)]">
                  {t('أداة الطمس الحقيقي والكشف التلقائي (True Redaction)', 'Permanent True Redaction & PII Scanner')}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {t(
                    'يكشف تلقائيًا الهويات والهواتف وIBAN والبطاقات وتواريخ الميلاد ومفاتيح API والكلمات المخصصة (مع تطبيع الأرقام العربية ٠-٩) ثم يحرق الصفحات المطموسة ويُصدر إثبات التحقق.',
                    'Auto-detects IDs, phones, Mod-97 IBANs, Luhn cards, API keys, DOBs, and custom words/regexes (normalizing Arabic-Indic digits) before burning permanent masks and generating a proof report.'
                  )}
                </p>
              </div>

              {/* Phrase Search */}
              <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/90 p-3.5">
                <label className="block text-xs font-bold text-[var(--text-primary)]">
                  {t('بحث وطمس عبارة محددة:', 'Search & Mark Exact Phrase:')}
                </label>
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <NeumorphicSearchInput
                      value={redactSearchQuery}
                      onChange={setRedactSearchQuery}
                      ariaLabel={t('بحث عن نص للطمس', 'Search text to redact')}
                      clearLabel={t('مسح البحث', 'Clear search')}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!sourceFile || !redactSearchQuery.trim()}
                    onClick={() => handleMarkSearchTermForRedaction()}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--btn-primary)] bg-[var(--purple-panel)] px-3 text-xs font-bold text-[var(--accent-text)] disabled:opacity-40"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span>{t('طمس الكل', 'Mark Hits')}</span>
                  </button>
                </div>
              </div>

              {/* Auto-detect sensitive data Categories + Custom Words/Regex + OCR */}
              <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/90 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                    <ScanSearch className="h-4 w-4 text-[var(--accent-text)]" />
                    <span>{ui.autoDetectHeading}</span>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  {ALL_FINDING_CATEGORIES.map((cat) => (
                    <label
                      key={cat}
                      className="flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-[var(--text-primary)]"
                    >
                      <input
                        type="checkbox"
                        checked={enabledCategories[cat]}
                        onChange={(e) =>
                          setEnabledCategories((prev) => ({ ...prev, [cat]: e.target.checked }))
                        }
                        className="h-3.5 w-3.5 rounded accent-[var(--btn-primary)]"
                      />
                      <span className="truncate">{ui.categories[cat]}</span>
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                      {ui.customWordsLabel}
                    </label>
                    <input
                      type="text"
                      value={customWordsText}
                      onChange={(e) => setCustomWordsText(e.target.value)}
                      placeholder={ui.customWordsPlaceholder}
                      className="mt-1 min-h-[34px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                      {ui.customRegexLabel}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={customRegexText}
                      onChange={(e) => setCustomRegexText(e.target.value)}
                      placeholder={ui.customRegexPlaceholder}
                      className="mt-1 min-h-[34px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 font-mono-tabular text-xs text-[var(--text-primary)]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!sourceFile || Boolean(busyMessage)}
                    onClick={() => void handleScanSensitivePatterns()}
                    className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg brand-gradient px-3 text-xs font-bold text-white disabled:opacity-40"
                  >
                    <ScanSearch className="h-3.5 w-3.5" />
                    <span>{ui.scanSensitiveBtn}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!sourceFile || Boolean(busyMessage)}
                    onClick={() => void handleRunLocalOcrScan()}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-40"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>{ui.ocrScanBtn}</span>
                  </button>
                </div>

                {/* Grouped Itemized Review Checklist (RTL-mirrored container, LTR badges/masked tokens) */}
                <div
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[var(--text-primary)]">
                      {ui.reviewListTitle} (<span dir="ltr">{selectedFindingsCount}/{findings.length}</span>)
                    </span>
                    {findings.length > 0 && (
                      <div className="flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            setFindings((prev) => prev.map((item) => ({ ...item, checked: true })))
                          }
                          className="text-[var(--accent-text)] hover:underline"
                        >
                          {ui.selectAllLabel}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setFindings((prev) => prev.map((item) => ({ ...item, checked: false })))
                          }
                          className="text-[var(--text-secondary)] hover:underline"
                        >
                          {ui.deselectAllLabel}
                        </button>
                      </div>
                    )}
                  </div>

                  {findings.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {hasScannedSensitive ? t('لا توجد نتائج مطابقة.', 'No matching sensitive items detected.') : ui.noFindingsYet}
                    </p>
                  ) : (
                    <div className="max-h-56 space-y-2 overflow-y-auto pe-1">
                      {Array.from(groupedFindings.entries()).map(([cat, list]) => {
                        const checkedInCat = list.filter((x) => x.checked).length;
                        return (
                          <div
                            key={cat}
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2"
                          >
                            <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-[var(--text-primary)]">
                              <span>
                                {ui.categories[cat]} (<span dir="ltr">{checkedInCat}/{list.length}</span>)
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const allOn = checkedInCat === list.length;
                                  setFindings((prev) =>
                                    prev.map((item) =>
                                      item.type === cat ? { ...item, checked: !allOn } : item
                                    )
                                  );
                                }}
                                className="text-[var(--accent-text)] hover:underline"
                              >
                                {checkedInCat === list.length ? ui.deselectAllLabel : ui.selectAllLabel}
                              </button>
                            </div>
                            <ul className="space-y-1">
                              {list.map((f) => (
                                <li
                                  key={f.id}
                                  className="flex items-center justify-between gap-2 rounded bg-[var(--bg-surface)] px-2 py-1 text-[11px]"
                                >
                                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5">
                                    <input
                                      type="checkbox"
                                      checked={f.checked}
                                      onChange={(e) =>
                                        setFindings((prev) =>
                                          prev.map((item) =>
                                            item.id === f.id
                                              ? { ...item, checked: e.target.checked }
                                              : item
                                          )
                                        )
                                      }
                                      className="h-3.5 w-3.5 shrink-0 rounded accent-[var(--btn-primary)]"
                                    />
                                    <span
                                      dir="ltr"
                                      className="truncate font-mono-tabular text-[var(--text-primary)]"
                                    >
                                      {maskDisplayValue(f.matchedText)}
                                    </span>
                                  </label>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    <span
                                      dir="ltr"
                                      className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]"
                                    >
                                      {f.detailLabel}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setRedactPageNum(f.pageNumber)}
                                      dir="ltr"
                                      className="rounded bg-[var(--purple-panel)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-text)] hover:underline"
                                    >
                                      {ui.pageShort}{f.pageNumber}
                                    </button>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {findings.length > 0 && (
                    <button
                      type="button"
                      disabled={selectedFindingsCount === 0 || Boolean(busyMessage)}
                      onClick={() => void handleRedactAllSelectedFindings()}
                      className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg brand-gradient px-3 text-xs font-bold text-white disabled:opacity-40"
                    >
                      <Eraser className="h-3.5 w-3.5" />
                      <span>
                        {ui.redactAllSelectedBtn} (<span dir="ltr">{selectedFindingsCount}</span>)
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Redaction styles & options */}
              <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/90 p-3.5">
                <span className="block text-xs font-bold text-[var(--text-primary)]">
                  {ui.styleHeading}
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['black', 'white', 'label', 'pattern'] as RedactionStyleMode[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setRedactStyle(st);
                        if (st === 'white') setRedactFillColor('#FFFFFF');
                        else if (st === 'pattern') setRedactFillColor('#0F172A');
                        else setRedactFillColor('#000000');
                      }}
                      className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-semibold ${
                        redactStyle === st
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {ui.styles[st]}
                    </button>
                  ))}
                </div>

                {redactStyle === 'label' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                      {ui.stampLabelField}
                    </label>
                    <input
                      type="text"
                      value={redactStampLabel}
                      onChange={(e) => setRedactStampLabel(e.target.value)}
                      maxLength={18}
                      className="mt-1 min-h-[34px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                )}

                <div className="space-y-1.5 text-xs">
                  <label className="flex items-center gap-2 text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      checked={redactScrubMeta}
                      onChange={(e) => setRedactScrubMeta(e.target.checked)}
                      className="h-4 w-4 rounded accent-[var(--btn-primary)]"
                    />
                    <span>{t('حذف البيانات الوصفية وXMP أيضًا مع الطمس', 'Also scrub /Info & XMP metadata on export')}</span>
                  </label>
                  <label className="flex items-center gap-2 text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      checked={rasterizeAllPages}
                      onChange={(e) => setRasterizeAllPages(e.target.checked)}
                      className="h-4 w-4 rounded accent-[var(--btn-primary)]"
                    />
                    <span>{ui.rasterizeAllOption}</span>
                  </label>
                  <label className="flex items-center gap-2 text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      checked={countsOnlyLog}
                      onChange={(e) => setCountsOnlyLog(e.target.checked)}
                      className="h-4 w-4 rounded accent-[var(--btn-primary)]"
                    />
                    <span>{ui.countsOnlyOption}</span>
                  </label>
                </div>
              </div>

              {/* Hygiene Presets & Bates */}
              <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/90 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                    <Shield className="h-4 w-4 text-[var(--accent-text)]" />
                    <span>{ui.hygieneHeading}</span>
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {(['safe-to-share', 'legal', 'anonymize-author-date'] as HygienePresetId[]).map(
                    (presetId) => {
                      const active = selectedHygienePreset === presetId;
                      return (
                        <button
                          key={presetId}
                          type="button"
                          onClick={() => setSelectedHygienePreset(active ? null : presetId)}
                          className={`rounded-lg border p-2 text-start transition-colors ${
                            active
                              ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
                            <span>{ui.presets[presetId].title}</span>
                            {active && <Check className="h-3.5 w-3.5 text-[var(--accent-text)]" />}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                            {ui.presets[presetId].desc}
                          </p>
                        </button>
                      );
                    }
                  )}
                </div>

                {selectedHygienePreset === 'legal' && (
                  <div className="grid grid-cols-2 gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-[11px]">
                    <div>
                      <label className="block text-[var(--text-secondary)]">{ui.batesPrefixLabel}</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={batesConfig.prefix}
                        onChange={(e) =>
                          setBatesConfig((prev) => ({ ...prev, prefix: e.target.value }))
                        }
                        maxLength={14}
                        className="mt-1 min-h-[30px] w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 font-mono-tabular text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[var(--text-secondary)]">{ui.batesStartLabel}</label>
                      <input
                        type="number"
                        dir="ltr"
                        min={1}
                        value={batesConfig.startNumber}
                        onChange={(e) =>
                          setBatesConfig((prev) => ({
                            ...prev,
                            startNumber: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="mt-1 min-h-[30px] w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 font-mono-tabular text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[var(--text-secondary)]">{ui.batesDigitsLabel}</label>
                      <input
                        type="number"
                        dir="ltr"
                        min={3}
                        max={8}
                        value={batesConfig.digits}
                        onChange={(e) =>
                          setBatesConfig((prev) => ({
                            ...prev,
                            digits: Math.max(3, Math.min(8, Number(e.target.value) || 4)),
                          }))
                        }
                        className="mt-1 min-h-[30px] w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 font-mono-tabular text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[var(--text-secondary)]">{ui.batesPosLabel}</label>
                      <select
                        value={batesConfig.position}
                        onChange={(e) =>
                          setBatesConfig((prev) => ({
                            ...prev,
                            position: e.target.value as BatesStampConfig['position'],
                          }))
                        }
                        className="mt-1 min-h-[30px] w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 text-xs"
                      >
                        <option value="bottom-right">{ui.batesPositions['bottom-right']}</option>
                        <option value="bottom-left">{ui.batesPositions['bottom-left']}</option>
                        <option value="top-right">{ui.batesPositions['top-right']}</option>
                      </select>
                    </div>
                  </div>
                )}

                {selectedHygienePreset && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!sourceFile || Boolean(busyMessage)}
                      onClick={() => void handleApplyStandaloneHygiene()}
                      className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-[var(--btn-primary)] bg-[var(--purple-panel)] px-3 text-xs font-bold text-[var(--accent-text)] disabled:opacity-40"
                    >
                      <Stamp className="h-3.5 w-3.5" />
                      <span>{ui.applyPresetBtn}</span>
                    </button>
                    {hygieneOutput && (
                      <button
                        type="button"
                        onClick={() =>
                          triggerBytesDownload(
                            hygieneOutput.bytes,
                            'application/pdf',
                            hygieneOutput.filename
                          )
                        }
                        className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 text-xs font-bold text-emerald-400"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{ui.downloadHygieneBtn}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Queued boxes list */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/90 p-3">
                <div className="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
                  <span>
                    {t(`مناطق الطمس المحددة (${redactionBoxes.length})`, `Queued Redactions (${redactionBoxes.length})`)}
                  </span>
                  {redactionBoxes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRedactionBoxes([])}
                      className="text-rose-400 hover:underline"
                    >
                      {t('مسح الكل', 'Clear All')}
                    </button>
                  )}
                </div>
                {redactionBoxes.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--text-secondary)]">
                    {t(
                      'اسحب بالماوس على معاينة الصفحة لرسم مستطيل طمس، أو استخدم الكشف التلقائي أعلاه.',
                      'Drag over the page preview to draw redaction rectangles, or use Auto-Detect above.'
                    )}
                  </p>
                ) : (
                  <ul className="mt-2 max-h-36 space-y-1.5 overflow-y-auto">
                    {redactionBoxes.map((b, idx) => (
                      <li
                        key={b.id}
                        className="flex items-center justify-between rounded-md bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => setRedactPageNum(b.pageNumber)}
                          className="truncate text-start text-[var(--text-primary)] hover:underline"
                        >
                          <span dir="ltr">#{idx + 1} · {ui.pageShort}{b.pageNumber}</span>{' '}
                          {b.label ? <span dir="ltr">({b.label})</span> : ''}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setRedactionBoxes((prev) => prev.filter((item) => item.id !== b.id))
                          }
                          aria-label={t('إزالة المنطقة', 'Remove box')}
                          className="text-rose-400 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <button
                type="button"
                disabled={
                  !sourceFile ||
                  (redactionBoxes.length === 0 && !rasterizeAllPages && !selectedHygienePreset) ||
                  Boolean(busyMessage)
                }
                onClick={() => void handleApplyTrueRedaction()}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg brand-gradient px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
              >
                <Eraser className="h-4 w-4" />
                <span>{t('تطبيق الطمس الحقيقي وحذف المحتوى نهائيًا', 'Apply Permanent Redaction')}</span>
              </button>
            </div>

            {/* Interactive Page Canvas + Thumbnails + Verification Proof Column */}
            <div className="space-y-5 lg:col-span-7">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-4 backdrop-blur-md">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {t('ارسم مربعات الطمس بالسحب على الصفحة:', 'Drag on the page to draw redaction masks:')}
                  </span>
                  {inspection && inspection.pageCount > 1 && (
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        disabled={redactPageNum <= 1}
                        onClick={() => setRedactPageNum((p) => Math.max(1, p - 1))}
                        className="rounded border border-[var(--border-subtle)] px-2.5 py-1 disabled:opacity-40"
                      >
                        {t('السابقة', 'Prev')}
                      </button>
                      <span dir="ltr" className="font-mono-tabular font-bold">
                        {redactPageNum} / {inspection.pageCount}
                      </span>
                      <button
                        type="button"
                        disabled={redactPageNum >= inspection.pageCount}
                        onClick={() => setRedactPageNum((p) => Math.min(inspection.pageCount, p + 1))}
                        className="rounded border border-[var(--border-subtle)] px-2.5 py-1 disabled:opacity-40"
                      >
                        {t('التالية', 'Next')}
                      </button>
                    </div>
                  )}
                </div>

                {/* Page Thumbnails Strip */}
                {pageThumbnails.length > 0 && (
                  <div className="mb-3">
                    <div className="mb-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                      {ui.pageThumbnailsLabel}
                    </div>
                    <div className="flex gap-2 overflow-x-auto pb-1.5">
                      {pageThumbnails.map((src, idx) => {
                        const pgNum = idx + 1;
                        const active = pgNum === redactPageNum;
                        const badgeCount = pageBadgeCounts.get(pgNum) ?? 0;
                        return (
                          <button
                            key={pgNum}
                            type="button"
                            onClick={() => setRedactPageNum(pgNum)}
                            className={`relative shrink-0 overflow-hidden rounded-lg border-2 p-0.5 transition-all ${
                              active
                                ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--btn-primary)]/50'
                            }`}
                          >
                            {src ? (
                              <img
                                src={src}
                                alt={`Thumb ${pgNum}`}
                                className="h-16 w-12 rounded object-cover bg-white"
                              />
                            ) : (
                              <div className="flex h-16 w-12 items-center justify-center bg-white text-[10px] text-slate-600">
                                {pgNum}
                              </div>
                            )}
                            <span
                              dir="ltr"
                              className="mt-0.5 block text-center font-mono-tabular text-[10px] font-bold text-[var(--text-primary)]"
                            >
                              {ui.pageShort}{pgNum}
                            </span>
                            {badgeCount > 0 && (
                              <span
                                dir="ltr"
                                className="absolute end-1 top-1 rounded bg-rose-600 px-1 text-[9px] font-bold text-white"
                              >
                                {badgeCount}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {renderedRedactPage ? (
                  <div
                    ref={redactCanvasRef}
                    dir="ltr"
                    onMouseDown={handleRedactMouseDown}
                    onMouseMove={handleRedactMouseMove}
                    onMouseUp={handleRedactMouseUp}
                    onMouseLeave={handleRedactMouseUp}
                    className="relative mx-auto max-w-[680px] cursor-crosshair select-none overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-white shadow-sm"
                  >
                    <img
                      src={renderedRedactPage.imageDataUrl}
                      alt={`Page ${redactPageNum}`}
                      draggable={false}
                      className="block w-full h-auto"
                    />
                    {currentPageBoxes.map((b) => (
                      <div
                        key={b.id}
                        className="absolute flex items-center justify-center border border-rose-500 text-[10px] font-bold"
                        style={{
                          left: `${b.x * 100}%`,
                          top: `${b.y * 100}%`,
                          width: `${b.width * 100}%`,
                          height: `${b.height * 100}%`,
                          backgroundColor:
                            redactStyle === 'white'
                              ? '#FFFFFF'
                              : redactStyle === 'pattern'
                                ? '#0F172A'
                                : redactFillColor,
                          backgroundImage:
                            redactStyle === 'pattern'
                              ? 'repeating-linear-gradient(135deg, rgba(248,250,252,0.28) 0px, rgba(248,250,252,0.28) 2px, transparent 2px, transparent 7px)'
                              : undefined,
                          color: redactStyle === 'white' ? '#111827' : '#FFFFFF',
                        }}
                      >
                        <span className="truncate px-1">
                          {redactStyle === 'label' ? redactStampLabel || '[REDACTED]' : b.label || ''}
                        </span>
                      </div>
                    ))}
                    {dragDraft && (
                      <div
                        className="pointer-events-none absolute border-2 border-dashed border-rose-500 bg-rose-500/30"
                        style={{
                          left: `${Math.min(dragDraft.startX, dragDraft.curX) * 100}%`,
                          top: `${Math.min(dragDraft.startY, dragDraft.curY) * 100}%`,
                          width: `${Math.abs(dragDraft.curX - dragDraft.startX) * 100}%`,
                          height: `${Math.abs(dragDraft.curY - dragDraft.startY) * 100}%`,
                        }}
                      />
                    )}
                  </div>
                ) : (
                  <div className="flex min-h-[340px] flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] p-8 text-center text-xs text-[var(--text-secondary)]">
                    <FileText className="mb-2 h-8 w-8 opacity-60" />
                    <span>
                      {t(
                        'ارفع ملف PDF أو اضغط «تحميل نموذج ملف سري للاختبار» لبدء تحديد مناطق الطمس.',
                        'Upload a PDF or click Load Sample Sensitive PDF to draw redaction regions.'
                      )}
                    </span>
                  </div>
                )}
              </div>

              {/* Post-Redaction Verification Proof Report Dashboard */}
              {redactionResult && (
                <div
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-5 backdrop-blur-md"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {redactionResult.verificationReport.passed ? (
                        <ShieldCheck className="h-5 w-5 text-emerald-400" />
                      ) : (
                        <AlertCircle className="h-5 w-5 text-amber-400" />
                      )}
                      <h4 className="text-sm font-bold text-[var(--text-primary)]">{ui.proofTitle}</h4>
                    </div>
                    <span
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                        redactionResult.verificationReport.passed
                          ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                          : 'border border-amber-500/40 bg-amber-500/15 text-amber-400'
                      }`}
                    >
                      {redactionResult.verificationReport.passed
                        ? ui.proofPassBadge
                        : ui.proofFailBadge}
                    </span>
                  </div>

                  {/* Multi-layer structural check tiles */}
                  <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-3">
                    {(
                      [
                        [
                          ui.reportLabels.checkTextLayer,
                          `${redactionResult.verificationReport.checks.remainingCharsOnRedactedPages} / ${redactionResult.verificationReport.checks.residualTextLayerHits}`,
                          redactionResult.verificationReport.checks.textLayerClean,
                        ],
                        [
                          ui.reportLabels.checkContentStreams,
                          String(redactionResult.verificationReport.checks.residualContentStreamHits),
                          redactionResult.verificationReport.checks.contentStreamsClean,
                        ],
                        [
                          ui.reportLabels.checkAnnotations,
                          String(redactionResult.verificationReport.checks.annotationsCount),
                          redactionResult.verificationReport.checks.annotationsCount === 0,
                        ],
                        [
                          ui.reportLabels.checkFormFields,
                          String(redactionResult.verificationReport.checks.formFieldsCount),
                          redactionResult.verificationReport.checks.formFieldsCount === 0,
                        ],
                        [
                          ui.reportLabels.checkBookmarks,
                          String(redactionResult.verificationReport.checks.bookmarksCount),
                          redactionResult.verificationReport.checks.bookmarksCount === 0,
                        ],
                        [
                          ui.reportLabels.checkAttachments,
                          String(redactionResult.verificationReport.checks.attachmentsCount),
                          redactionResult.verificationReport.checks.attachmentsCount === 0,
                        ],
                        [
                          ui.reportLabels.checkMetadata,
                          String(redactionResult.verificationReport.checks.metadataKeysCount),
                          redactionResult.verificationReport.checks.metadataKeysCount === 0,
                        ],
                        [
                          ui.reportLabels.checkXmp,
                          redactionResult.verificationReport.checks.xmpPresent ? 'YES' : '0',
                          !redactionResult.verificationReport.checks.xmpPresent,
                        ],
                        [
                          ui.reportLabels.checkJs,
                          redactionResult.verificationReport.checks.javascriptPresent ? 'YES' : '0',
                          !redactionResult.verificationReport.checks.javascriptPresent,
                        ],
                        [
                          ui.reportLabels.checkHiddenLayers,
                          String(redactionResult.verificationReport.checks.hiddenLayersCount),
                          redactionResult.verificationReport.checks.hiddenLayersCount === 0,
                        ],
                        [
                          ui.reportLabels.checkThumbnails,
                          String(redactionResult.verificationReport.checks.thumbnailsCount),
                          redactionResult.verificationReport.checks.thumbnailsCount === 0,
                        ],
                      ] as Array<[string, string, boolean]>
                    ).map(([label, val, ok]) => (
                      <div
                        key={label}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5"
                      >
                        <div className="truncate text-[var(--text-secondary)]">{label}</div>
                        <div
                          dir="ltr"
                          className={`mt-1 font-mono-tabular text-xs font-bold ${
                            ok ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {val}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Counts-only category summary */}
                  {countsOnlyLog &&
                    Object.keys(redactionResult.verificationReport.countsByCategory).length > 0 && (
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5 text-xs">
                        <div className="mb-1.5 font-bold text-[var(--text-primary)]">
                          {ui.reportLabels.countsHeading}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {Object.entries(redactionResult.verificationReport.countsByCategory).map(
                            ([cat, count]) => (
                              <span
                                key={cat}
                                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--text-primary)]"
                              >
                                {cat === 'manual'
                                  ? t('يدوي', 'Manual')
                                  : ui.categories[cat as SensitiveFindingType] ?? cat}
                                : <strong dir="ltr">{count}</strong>
                              </span>
                            )
                          )}
                        </div>
                      </div>
                    )}

                  {/* Exports */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        triggerBytesDownload(
                          redactionResult.pdfBytes,
                          'application/pdf',
                          `redacted-${sourceFile?.name ?? 'document.pdf'}`
                        )
                      }
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg brand-gradient px-4 py-2 text-xs font-bold text-white"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{t('تنزيل ملف PDF المطموس نهائيًا', 'Download Redacted PDF')}</span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(busyMessage)}
                      onClick={() => void handleExportRasterOnlyVariant()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-40"
                    >
                      <Layers className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                      <span>{ui.downloadRasterOnlyVariant}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const json = buildVerificationReportJson(redactionResult.verificationReport);
                        triggerBytesDownload(
                          new TextEncoder().encode(json),
                          'application/json;charset=utf-8',
                          `redaction-proof-${sourceFile?.name.replace(/\.pdf$/i, '') || 'doc'}.json`
                        );
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                    >
                      <FileJson className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                      <span>{ui.downloadJsonReport}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const html = buildVerificationReportHtml(
                          redactionResult.verificationReport,
                          isRtl,
                          ui.reportLabels
                        );
                        triggerBytesDownload(
                          new TextEncoder().encode(html),
                          'text/html;charset=utf-8',
                          `redaction-proof-${sourceFile?.name.replace(/\.pdf$/i, '') || 'doc'}.html`
                        );
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                    >
                      <FileCode2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                      <span>{ui.downloadHtmlReport}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Batch Processing (Up to 20 PDFs + ZIP Export) */}
          <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-5 backdrop-blur-md">
            <input
              ref={batchFilesInputRef}
              type="file"
              multiple
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                handleBatchFilesSelect(e.target.files);
                e.target.value = '';
              }}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
                  <FolderArchive className="h-5 w-5 text-[var(--accent-text)]" />
                  <span>{ui.batchHeading}</span>
                </h4>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{ui.batchSubheading}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={batchRunning}
                  onClick={() => batchFilesInputRef.current?.click()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-40"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{ui.batchSelectBtn}</span>
                </button>
                {!batchRunning ? (
                  <button
                    type="button"
                    disabled={batchFiles.length === 0 || Boolean(busyMessage)}
                    onClick={() => void handleRunBatchZip()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg brand-gradient px-4 text-xs font-bold text-white disabled:opacity-40"
                  >
                    <FolderArchive className="h-3.5 w-3.5" />
                    <span>{ui.batchRunBtn}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      cancelBatchRef.current = true;
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3.5 text-xs font-bold text-rose-400"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>{ui.batchCancelBtn}</span>
                  </button>
                )}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={batchOcrScanned}
                onChange={(e) => setBatchOcrScanned(e.target.checked)}
                className="h-4 w-4 rounded accent-[var(--btn-primary)]"
              />
              <span>{ui.ocrScanBtn}</span>
            </label>

            {batchLimitExceeded && (
              <p className="text-xs font-semibold text-amber-400">{ui.batchLimitWarn}</p>
            )}

            {batchFiles.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {batchFiles.map((f, i) => (
                  <span
                    key={`${f.name}-${i}`}
                    dir="ltr"
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-mono-tabular text-[var(--text-primary)]"
                  >
                    {f.name}
                  </span>
                ))}
              </div>
            )}

            {batchRunning && batchProgress && (
              <div className="flex items-center gap-2 rounded-lg border border-[var(--btn-primary)]/40 bg-[var(--purple-panel)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)]">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-text)]" />
                <span>
                  {ui.batchProgressLabel}: <span dir="ltr">{batchProgress.current}/{batchProgress.total}</span> —{' '}
                  <span dir="ltr">{batchProgress.fileName}</span>
                </span>
              </div>
            )}

            {batchResult && (
              <div className="space-y-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-bold text-emerald-400">
                    {batchResult.processedCount} PDF(s) · {batchResult.totalBoxes} redaction(s)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      triggerBytesDownload(
                        batchResult.zipBytes,
                        'application/zip',
                        'redacted-batch-bundle.zip'
                      )
                    }
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg brand-gradient px-4 text-xs font-bold text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{ui.batchDownloadZip}</span>
                  </button>
                </div>
                <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {batchResult.items.map((item, idx) => (
                    <li
                      key={`${item.fileName}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                    >
                      <span dir="ltr" className="truncate font-mono-tabular text-[var(--text-primary)]">
                        {item.fileName}
                      </span>
                      <span
                        dir="ltr"
                        className={`shrink-0 font-bold ${
                          item.passed ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {item.passed ? ui.proofPassBadge : ui.proofFailBadge} ({item.boxesApplied})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 3: METADATA SCRUB & FLATTEN ==================== */}
      {activeTab === 'metadata-flatten' && (
        <div className="space-y-5">
          {/* Quick Hygiene Presets Strip */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-4 backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-[var(--text-primary)]">{ui.hygieneHeading}</h4>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {t(
                    'طبّق وضع الأمان والمشاركة بنقرة واحدة مع إزالة XMP والمرفقات وأكواد JS والطبقات المخفية والمصغرات.',
                    'One-click document hygiene stripping metadata, XMP, attachments, JS, hidden layers & thumbnails, or stamping Bates numbers.'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(['safe-to-share', 'legal', 'anonymize-author-date'] as HygienePresetId[]).map(
                  (presetId) => (
                    <button
                      key={presetId}
                      type="button"
                      disabled={!sourceFile || Boolean(busyMessage)}
                      onClick={() => void handleApplyStandaloneHygiene(presetId)}
                      className="min-h-[36px] rounded-lg border border-[var(--btn-primary)]/50 bg-[var(--purple-panel)] px-3 text-xs font-bold text-[var(--accent-text)] hover:opacity-90 disabled:opacity-40"
                    >
                      {ui.presets[presetId].title}
                    </button>
                  )
                )}
              </div>
            </div>
            {hygieneOutput && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs">
                <span className="font-bold text-emerald-400">{hygieneOutput.presetLabel}</span>
                <button
                  type="button"
                  onClick={() =>
                    triggerBytesDownload(
                      hygieneOutput.bytes,
                      'application/pdf',
                      hygieneOutput.filename
                    )
                  }
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md brand-gradient px-3 text-xs font-bold text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{ui.downloadHygieneBtn}</span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Metadata Inspector & Scrubber */}
          <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div>
              <h3 className="text-lg font-bold text-[var(--text-primary)]">
                {t('فحص وحذف البيانات الوصفية (Metadata & XMP)', 'Metadata & XMP Inspector & Scrubber')}
              </h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {t(
                  'اكشف المؤلف، البرنامج المنشئ، التواريخ، وحزم XML XMP المخفية واحذفها نظيفًا دون إعادة حقن اسم محرر.',
                  'Audit hidden Author, Creator, Dates, PieceInfo & XMP XML metadata streams and scrub them cleanly.'
                )}
              </p>
            </div>

            {inspection ? (
              <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
                <table className="w-full text-xs">
                  <thead className="bg-[var(--bg-page)] text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-3 py-2 text-start font-bold">{t('الحقل', 'Field')}</th>
                      <th className="px-3 py-2 text-start font-bold">{t('الحالي (قبل)', 'Before')}</th>
                      {metadataAfterSnapshot && (
                        <th className="px-3 py-2 text-start font-bold text-emerald-400">
                          {t('بعد الحذف', 'After Scrub')}
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {(
                      [
                        ['Title / العنوان', inspection.metadata.title, metadataAfterSnapshot?.title],
                        ['Author / المؤلف', inspection.metadata.author, metadataAfterSnapshot?.author],
                        ['Subject / الموضوع', inspection.metadata.subject, metadataAfterSnapshot?.subject],
                        ['Keywords / الكلمات', inspection.metadata.keywords, metadataAfterSnapshot?.keywords],
                        ['Creator / التطبيق', inspection.metadata.creator, metadataAfterSnapshot?.creator],
                        ['Producer / المنتج', inspection.metadata.producer, metadataAfterSnapshot?.producer],
                        [
                          'Dates / التواريخ',
                          inspection.metadata.creationDate || inspection.metadata.modificationDate,
                          metadataAfterSnapshot?.creationDate || metadataAfterSnapshot?.modificationDate,
                        ],
                        [
                          'XMP Stream',
                          inspection.metadata.hasXmpMetadata
                            ? `${inspection.metadata.xmpBytesLength} bytes`
                            : undefined,
                          metadataAfterSnapshot?.hasXmpMetadata
                            ? `${metadataAfterSnapshot.xmpBytesLength} bytes`
                            : undefined,
                        ],
                      ] as Array<[string, string | undefined, string | undefined]>
                    ).map(([label, beforeVal, afterVal]) => (
                      <tr key={label} className="bg-[var(--bg-surface)]">
                        <td className="px-3 py-2 font-semibold text-[var(--text-primary)]">{label}</td>
                        <td className="px-3 py-2 font-mono-tabular text-[var(--text-secondary)]">
                          {beforeVal || '—'}
                        </td>
                        {metadataAfterSnapshot && (
                          <td className="px-3 py-2 font-mono-tabular text-emerald-400">
                            {afterVal || t('— (محذوف)', '— (scrubbed)')}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 text-xs text-[var(--text-secondary)]">
                {t('ارفع ملف PDF أولًا لفحص بياناته الوصفية.', 'Upload a PDF first to inspect its hidden metadata.')}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2 text-xs">
              {(
                [
                  ['scrubTitle', 'العنوان (Title)', 'Scrub Title'],
                  ['scrubAuthor', 'المؤلف (Author)', 'Scrub Author'],
                  ['scrubCreatorProducer', 'البرنامج والمنتج', 'Creator & Producer'],
                  ['scrubDates', 'تواريخ الإنشاء والتعديل', 'Creation & Mod Dates'],
                  ['scrubXmpStream', 'حزمة XMP XML', 'XMP Catalog Stream'],
                  ['scrubJavaScript', 'إجراءات JavaScript', 'JavaScript Actions'],
                ] as Array<[keyof PdfScrubMetadataOptions, string, string]>
              ).map(([key, ar, en]) => (
                <label key={key} className="flex items-center gap-2 text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={Boolean(scrubOptions[key])}
                    onChange={(e) =>
                      setScrubOptions((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="h-4 w-4 rounded accent-[var(--btn-primary)]"
                  />
                  <span>{t(ar, en)}</span>
                </label>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!sourceFile || Boolean(busyMessage)}
                onClick={() => void handleScrubMetadata()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg brand-gradient px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                <span>{t('حذف البيانات الوصفية المحددة', 'Scrub Selected Metadata')}</span>
              </button>

              {metadataOutput && (
                <button
                  type="button"
                  onClick={() =>
                    triggerBytesDownload(
                      metadataOutput.bytes,
                      'application/pdf',
                      metadataOutput.filename
                    )
                  }
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-400"
                >
                  <Download className="h-4 w-4" />
                  <span>{t('تنزيل PDF نظيف', 'Download Clean PDF')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Flatten Forms & Annotations */}
          <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div>
              <h3 className="text-lg font-bold text-[var(--text-primary)]">
                {t('تسطيح التعليقات وحقول النماذج (Flatten Forms & Annotations)', 'Flatten Interactive Forms & Annotations')}
              </h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {t(
                  'تثبيت قيم حقول النماذج والتعليقات بشكل نهائي غير قابل للتعديل قبل المشاركة أو الأرشفة.',
                  'Lock form field values and annotations into permanent non-editable content prior to distribution.'
                )}
              </p>
            </div>

            <div className="space-y-2.5">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 text-xs">
                <input
                  type="radio"
                  name="flattenMode"
                  checked={flattenMode === 'vector-acroform'}
                  onChange={() => setFlattenMode('vector-acroform')}
                  className="mt-0.5 accent-[var(--btn-primary)]"
                />
                <div>
                  <span className="font-bold text-[var(--text-primary)]">
                    {t('تسطيح متجهي لحقول النماذج (Vector AcroForm Flatten)', 'Vector AcroForm Flatten')}
                  </span>
                  <p className="mt-1 text-[var(--text-secondary)]">
                    {t(
                      'يدمج قيم حقول النصوص والاختيار في الصفحة كرسم متجهي مع الإبقاء على النصوص الأصلية حادة، ويزيل التفاعلية.',
                      'Bakes interactive AcroForm fields cleanly into vector appearance streams while keeping crisp selectable text.'
                    )}
                  </p>
                </div>
              </label>

              {flattenMode === 'vector-acroform' && (
                <label className="flex items-center gap-2 px-1 text-xs text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={stripRemainingAnnots}
                    onChange={(e) => setStripRemainingAnnots(e.target.checked)}
                    className="h-4 w-4 rounded accent-[var(--btn-primary)]"
                  />
                  <span>
                    {t('إزالة أي تعليقات أو روابط متبقية (/Annots) بعد التسطيح', 'Strip remaining non-widget /Annots entries')}
                  </span>
                </label>
              )}

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 text-xs">
                <input
                  type="radio"
                  name="flattenMode"
                  checked={flattenMode === 'visual-burn-all'}
                  onChange={() => setFlattenMode('visual-burn-all')}
                  className="mt-0.5 accent-[var(--btn-primary)]"
                />
                <div>
                  <span className="font-bold text-[var(--text-primary)]">
                    {t('تسطيح وحرق بصري شامل لجميع التعليقات والنماذج (Burn-In Static)', 'Full Visual Burn-In Lock (Comments + Stamps + Forms)')}
                  </span>
                  <p className="mt-1 text-[var(--text-secondary)]">
                    {t(
                      'يرسم الملاحظات والأختام والتوقيعات البصرية والنماذج معًا كصفحات مسطحة نهائية لا تحتوي أي كائن تفاعلي.',
                      'Rasterizes every comment, sticky note, ink stroke, visual signature, and form widget permanently onto static pages.'
                    )}
                  </p>
                </div>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!sourceFile || Boolean(busyMessage)}
                onClick={() => void handleFlattenFormsAndAnnotations()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg brand-gradient px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
              >
                <Layers className="h-4 w-4" />
                <span>{t('تسطيح التعليقات والنماذج الآن', 'Flatten Forms & Annotations')}</span>
              </button>

              {flattenOutput && (
                <button
                  type="button"
                  onClick={() =>
                    triggerBytesDownload(
                      flattenOutput.bytes,
                      'application/pdf',
                      flattenOutput.filename
                    )
                  }
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-400"
                >
                  <Download className="h-4 w-4" />
                  <span>{t('تنزيل الملف المسطّح', 'Download Flattened PDF')}</span>
                </button>
              )}
            </div>

            {flattenOutput && (
              <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                {t(flattenOutput.summaryAr, flattenOutput.summaryEn)}
              </p>
            )}

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-xs text-[var(--text-secondary)]">
              <div className="flex items-start gap-2">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" />
                <span>
                  {t(
                    'ملاحظة التوقيع الإلكتروني: تسطيح صفحة تحمل صورة توقيع يثبّت شكلها بصريًا فقط، ولا يحوّلها إلى شهادة توقيع رقمي مشفرة قانونيًا (CA/PKI).',
                    'Signature note: Flattening visually locks a drawn signature image; it does not create a legally qualified CA/PKI digital signature certificate.'
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>
        </div>
      )}

      {/* ==================== TAB 4: COMPARE TWO PDFS ==================== */}
      {activeTab === 'compare' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <input
              ref={compareFileAInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                const bytes = new Uint8Array(await f.arrayBuffer());
                setCompareFileA({ name: f.name, bytes });
                setCompareResult(null);
              }}
            />
            <input
              ref={compareFileBInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                const bytes = new Uint8Array(await f.arrayBuffer());
                setCompareFileB({ name: f.name, bytes });
                setCompareResult(null);
              }}
            />

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
                <div className="min-w-0">
                  <span className="text-xs font-bold text-[var(--accent-text)]">
                    {t('الملف الأصلي (A)', 'Document A (Original)')}
                  </span>
                  <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                    {compareFileA ? compareFileA.name : t('لم يُرفع ملف بعد', 'No PDF selected')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => compareFileAInputRef.current?.click()}
                  className="shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-elevated)]"
                >
                  {t('اختيار A', 'Choose A')}
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
                <div className="min-w-0">
                  <span className="text-xs font-bold text-emerald-400">
                    {t('الملف المعدّل (B)', 'Document B (Revised)')}
                  </span>
                  <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                    {compareFileB ? compareFileB.name : t('لم يُرفع ملف بعد', 'No PDF selected')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => compareFileBInputRef.current?.click()}
                  className="shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-elevated)]"
                >
                  {t('اختيار B', 'Choose B')}
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!compareFileA || !compareFileB || Boolean(busyMessage)}
                onClick={() => {
                  if (compareFileA && compareFileB) {
                    void runCompareDocs(compareFileA, compareFileB);
                  }
                }}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg brand-gradient px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
              >
                <FileDiff className="h-4 w-4" />
                <span>{t('بدء مقارنة الملفين الآن', 'Compare Documents')}</span>
              </button>

              <button
                type="button"
                disabled={Boolean(busyMessage)}
                onClick={() => void handleLoadSampleComparePair()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
                <span>{t('تحميل نموذج عقد v1 مقابل v2 للتجربة', 'Load Sample Contract v1 vs v2')}</span>
              </button>
            </div>
          </div>

          {compareResult && activeComparePage && (
            <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              {/* Comparison Stats Strip */}
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                  <div className="text-xs text-[var(--text-secondary)]">
                    {t('التطابق النصي العام', 'Overall Text Similarity')}
                  </div>
                  <div className="mt-1 font-mono-tabular text-xl font-bold text-emerald-400">
                    {compareResult.overallTextSimilarityPercent}%
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                  <div className="text-xs text-[var(--text-secondary)]">
                    {t('نسبة الاختلاف البصري', 'Visual Pixel Diff')}
                  </div>
                  <div className="mt-1 font-mono-tabular text-xl font-bold text-rose-400">
                    {compareResult.overallVisualDiffPercent.toFixed(2)}%
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                  <div className="text-xs text-[var(--text-secondary)]">
                    {t('عدد الصفحات (A / B)', 'Page Count (A / B)')}
                  </div>
                  <div className="mt-1 font-mono-tabular text-xl font-bold text-[var(--text-primary)]">
                    {compareResult.pagesA} / {compareResult.pagesB}
                  </div>
                </div>
                <div className="flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                  <button
                    type="button"
                    onClick={() => {
                      const txt = buildPdfComparisonReportText(
                        {
                          fileAName: compareFileA?.name ?? 'A.pdf',
                          fileBName: compareFileB?.name ?? 'B.pdf',
                          pagesA: compareResult.pagesA,
                          pagesB: compareResult.pagesB,
                          overallSimilarityPercent: compareResult.overallTextSimilarityPercent,
                          metadataDiffs: compareResult.metadataDiffs,
                          pageDiffs: compareResult.pageResults.map((p) => ({
                            ...p.textDiff,
                            visualDiffPercent: p.visualDiffPercent,
                          })),
                        },
                        lang
                      );
                      triggerTextDownload(txt, 'pdf-comparison-report.txt');
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg brand-gradient px-3.5 py-1.5 text-xs font-bold text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t('تصدير تقرير المقارنة', 'Export TXT Report')}</span>
                  </button>
                </div>
              </div>

              {/* View Mode + Page Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-y border-[var(--border-subtle)] py-3">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['heatmap', 'خريطة الفروقات البصرية', 'Visual Diff Overlay'],
                      ['side-by-side', 'عرض A و B جنبًا إلى جنب', 'Side-by-Side Pages'],
                      ['text-diff', 'فروقات النصوص (+/-)', 'Line-by-Line Text Diff'],
                    ] as const
                  ).map(([mode, ar, en]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setCompareViewMode(mode)}
                      className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold ${
                        compareViewMode === mode
                          ? 'brand-gradient text-white'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {t(ar, en)}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    disabled={comparePageNum <= 1}
                    onClick={() => setComparePageNum((p) => Math.max(1, p - 1))}
                    className="rounded border border-[var(--border-subtle)] px-2.5 py-1 disabled:opacity-40"
                  >
                    {t('السابقة', 'Prev')}
                  </button>
                  <span className="font-mono-tabular font-bold">
                    {t(`صفحة ${comparePageNum} / ${compareResult.pageResults.length}`, `Page ${comparePageNum} / ${compareResult.pageResults.length}`)}
                  </span>
                  <button
                    type="button"
                    disabled={comparePageNum >= compareResult.pageResults.length}
                    onClick={() =>
                      setComparePageNum((p) => Math.min(compareResult.pageResults.length, p + 1))
                    }
                    className="rounded border border-[var(--border-subtle)] px-2.5 py-1 disabled:opacity-40"
                  >
                    {t('التالية', 'Next')}
                  </button>
                </div>
              </div>

              {compareViewMode === 'heatmap' && activeComparePage.diffHeatmapDataUrl && (
                <div className="space-y-2 text-center">
                  <p className="text-xs text-[var(--text-secondary)]">
                    {t(
                      `المناطق الملوّنة بالوردي الفاقع توضح مواضع الاختلاف البصري (${activeComparePage.visualDiffPercent.toFixed(2)}% من البكسلات).`,
                      `Bright magenta regions pinpoint pixel changes between A and B (${activeComparePage.visualDiffPercent.toFixed(2)}% pixels altered).`
                    )}
                  </p>
                  <img
                    src={activeComparePage.diffHeatmapDataUrl}
                    alt={`Visual Diff Page ${activeComparePage.pageNumber}`}
                    className="mx-auto max-w-2xl w-full rounded-xl border border-[var(--border-subtle)] bg-white"
                  />
                </div>
              )}

              {compareViewMode === 'side-by-side' && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-[var(--accent-text)]">
                      A: {compareFileA?.name}
                    </div>
                    {activeComparePage.pageADataUrl ? (
                      <img
                        src={activeComparePage.pageADataUrl}
                        alt={`Page A ${activeComparePage.pageNumber}`}
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-white"
                      />
                    ) : (
                      <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-secondary)]">
                        {t('الصفحة غير موجودة في A', 'Page missing in A')}
                      </div>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-emerald-400">
                      B: {compareFileB?.name}
                    </div>
                    {activeComparePage.pageBDataUrl ? (
                      <img
                        src={activeComparePage.pageBDataUrl}
                        alt={`Page B ${activeComparePage.pageNumber}`}
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-white"
                      />
                    ) : (
                      <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-secondary)]">
                        {t('الصفحة غير موجودة في B', 'Page missing in B')}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {compareViewMode === 'text-diff' && (
                <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 font-mono-tabular text-xs">
                  {activeComparePage.textDiff.lines.length === 0 ? (
                    <p className="text-[var(--text-secondary)]">
                      {t('لا توجد نصوص مستخرجة في هذه الصفحة.', 'No extractable text lines on this page.')}
                    </p>
                  ) : (
                    activeComparePage.textDiff.lines.map((line, i) => (
                      <div
                        key={i}
                        className={`rounded px-2.5 py-1 ${
                          line.kind === 'added'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : line.kind === 'removed'
                            ? 'bg-rose-500/15 text-rose-300 line-through'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        <span className="me-2 font-bold">
                          {line.kind === 'added' ? '+' : line.kind === 'removed' ? '-' : ' '}
                        </span>
                        <span>{line.text}</span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {compareResult.metadataDiffs.length > 0 && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 text-xs">
                  <div className="mb-2 flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                    <FileCheck2 className="h-4 w-4 text-[var(--accent-text)]" />
                    <span>{t('فروقات البيانات الوصفية بين A و B', 'Metadata Differences (A vs B)')}</span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 md:grid-cols-2">
                    {compareResult.metadataDiffs.map((m) => (
                      <div key={m.field} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                        <span className="font-bold text-[var(--text-primary)]">
                          {t(m.labelAr, m.labelEn)}:{' '}
                        </span>
                        <span className="text-rose-400">{m.valueA}</span>
                        <span className="mx-1.5">→</span>
                        <span className="text-emerald-400">{m.valueB}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
