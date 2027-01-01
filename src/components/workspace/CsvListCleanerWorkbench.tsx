import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Filter,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  SlidersHorizontal,
  Trash2,
  UploadCloud,
  Wand2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { isRtlLanguage } from '../../i18n/languages.ts';
import { getCsvCleanerStrings } from '../../i18n/csvCleanerStrings.ts';
import {
  cleanAndDeduplicateRows,
  exportCleanedListToCsv,
  exportCleanedListToJson,
  exportCleanedListToXlsx,
  exportCleaningAuditReportJson,
  parseListInputFile,
  parseListPastedText,
} from '../../lib/csvListCleanerEngine.ts';
import type {
  CleaningRecipe,
  CleaningRecipeStep,
  ColumnProfile,
  DedupeKeepStrategy,
  DedupeMatchMode,
  DuplicateCluster,
  EncodingOption,
  EnhancedCleanOptions,
  FuzzyAlgorithm,
  RecipeActionType,
} from '../../lib/csvCleanerTypes.ts';
import {
  DEFAULT_ARABIC_NORM_OPTIONS,
  SUPPORTED_PHONE_COUNTRIES,
  normalizeArabicDigits,
  normalizeArabicText,
  normalizePhoneNumberE164,
} from '../../lib/arabicTextAndPhone.ts';
import { findDuplicateClusters, resolveClusterRow } from '../../lib/fuzzyDedupeEngine.ts';
import { applyRecipe, profileColumns, exportRecipeToJson, importRecipeFromJson } from '../../lib/columnProfilerAndRecipe.ts';
import { decodeBytes, detectDelimiter, detectFileEncoding, parseCsvFast } from '../../lib/csvEncodingAndStream.ts';
import { useHistory } from '../../hooks/useHistory.ts';
import { HistoryControls } from './HistoryControls.tsx';
import { WorkflowHandoffBar } from './WorkflowHandoffBar.tsx';

type CleanerTab = 'grid' | 'dedupe' | 'profiler' | 'recipe' | 'report';

interface CsvCleanerState {
  rawHeaders: string[];
  rawRows: string[][];
  pastedText: string;
  fileName: string;
  options: EnhancedCleanOptions;
}

const DEFAULT_CLEAN_OPTIONS: EnhancedCleanOptions = {
  hasHeader: true,
  keyColumns: [1], // Default to column 2 (often email/phone)
  matchMode: 'exact',
  fuzzyAlgorithm: 'jaro_winkler',
  similarityThreshold: 0.85,
  keepStrategy: 'first',
  removeEmptyRows: true,
  trimAndCollapseWhitespace: true,
  arabicNormalization: DEFAULT_ARABIC_NORM_OPTIONS,
  normalizePhoneNumbers: true,
  defaultPhoneCountry: 'SA',
  recipeSteps: [],
};

const SAMPLE_AR = `الاسم,البريد الإلكتروني,الهاتف,الرقم القومي / الهوية,تاريخ التسجيل,المدينة
أحمد محمد علي,ahmed@example.com,0501112233,29505150101234,2026-01-15,الرياض
  سارة علي حسن  ,SARA@example.com,٠٥٠٢٢٢٣٣٤٤,1023456789,15/01/2026,جدة
أحمد محمد علي,AHMED@EXAMPLE.COM,0501112233,29505150101234,2026-01-15,الرياض
احمد محمد على,ahmed.ali@example.com,0501112233,29505150101234,2026-01-15,الرياض
خالد عمر,khaled@example.com,0553334455,1087654321,2026-02-01,الدمام
سارة على حسن,sara@example.com,0502223344,1023456789,15/01/2026,جدة
, , , , ,
عبد الله الشريف,abdullah@example.com,0541122334,1045678912,2026-02-10,مكة المكرمة`;

const SAMPLE_EN = `Full Name,Email Address,Phone,National ID,Joined Date,City
Ahmed Ali,ahmed@example.com,+15551112233,29505150101234,2026-01-15,Dubai
  Sara Hassan  ,SARA@example.com,+15552223344,1023456789,15/01/2026,Riyadh
Ahmed Ali,AHMED@EXAMPLE.COM,+15551112233,29505150101234,2026-01-15,Dubai
Ahmd Ali,ahmed.work@example.com,+15551112233,29505150101234,2026-01-15,Dubai
Khaled Omar,khaled@example.com,+15553334455,1087654321,2026-02-01,Cairo
Sara Hassan,sara@example.com,+15552223344,1023456789,15/01/2026,Riyadh
, , , , ,
Johnathan Miller,john.miller@example.com,+15559988776,1045678912,2026-02-10,London`;

function parseInitialText(text: string): { headers: string[]; rows: string[][] } {
  const parsed = parseListPastedText(text);
  if (parsed.length === 0) return { headers: [], rows: [] };
  const headers = parsed[0].map((h, i) => h.trim() || `Column ${i + 1}`);
  const rows = parsed.slice(1);
  return { headers, rows };
}

export function CsvListCleanerWorkbench() {
  const { lang } = useApp();
  const isRtl = isRtlLanguage(lang);
  const t = useMemo(() => getCsvCleanerStrings(lang), [lang]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const recipeInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<CleanerTab>('grid');
  const [inputMode, setInputMode] = useState<'upload' | 'paste'>('paste');

  const initialSample = lang === 'ar' ? SAMPLE_AR : SAMPLE_EN;
  const initialParsed = useMemo(() => parseInitialText(initialSample), [initialSample]);

  // History integration
  const cleanerHistory = useHistory<CsvCleanerState>(
    {
      rawHeaders: initialParsed.headers,
      rawRows: initialParsed.rows,
      pastedText: initialSample,
      fileName: 'sample.csv',
      options: DEFAULT_CLEAN_OPTIONS,
    },
    { maxSteps: 25, debounceMs: 250 }
  );

  const { rawHeaders, rawRows, pastedText, fileName, options } = cleanerHistory.state;

  // Encoding & Delimiter states
  const [encoding, setEncoding] = useState<EncodingOption>('auto');
  const [delimiter, setDelimiter] = useState<string>('auto');

  // UI States
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [gridSearch, setGridSearch] = useState('');
  const [gridPage, setGridPage] = useState(0);
  const [isRtlGrid, setIsRtlGrid] = useState(isRtl);
  const [exportWithBom, setExportWithBom] = useState(true);
  const [includeDuplicatesSheet, setIncludeDuplicatesSheet] = useState(true);

  // New Recipe Step Modal state
  const [isAddStepOpen, setIsAddStepOpen] = useState(false);
  const [newStepAction, setNewStepAction] = useState<RecipeActionType>('trim_whitespace');
  const [newStepTargetCols, setNewStepTargetCols] = useState<number[]>([0]);

  const pageSize = 25;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2800);
  }, []);

  const updateState = useCallback(
    (updater: (prev: CsvCleanerState) => CsvCleanerState) => {
      cleanerHistory.set(updater(cleanerHistory.state));
    },
    [cleanerHistory]
  );

  // Execute Cleaning Pipeline (Recipe + Dedupe + Profile)
  const cleanedResult = useMemo(() => {
    const startTime = performance.now();

    // 1. Apply Recipe Steps
    let currentHeaders = [...rawHeaders];
    let currentRows = rawRows.map((r) => [...r]);

    if (options.recipeSteps.length > 0) {
      const recRes = applyRecipe(currentHeaders, currentRows, {
        version: 1,
        title: 'User Recipe',
        createdAt: Date.now(),
        steps: options.recipeSteps,
      });
      currentHeaders = recRes.headers;
      currentRows = recRes.rows;
    }

    // 2. Remove empty rows
    let emptyRowsRemoved = 0;
    let nonEmptyRows: string[][] = [];
    if (options.removeEmptyRows) {
      for (const row of currentRows) {
        const isEmpty = row.every((c) => String(c ?? '').trim().length === 0);
        if (isEmpty) {
          emptyRowsRemoved++;
        } else {
          nonEmptyRows.push(row);
        }
      }
    } else {
      nonEmptyRows = currentRows;
    }

    // 3. Find duplicate clusters
    const clusters = findDuplicateClusters(nonEmptyRows, options);

    // 4. Resolve clusters
    const clusteredSet = new Set<number>();
    for (const cl of clusters) {
      for (const idx of cl.rowIndices) {
        clusteredSet.add(idx);
      }
    }

    const cleanRows: string[][] = [];
    const removedDups: string[][] = [];

    for (let i = 0; i < nonEmptyRows.length; i++) {
      if (!clusteredSet.has(i)) {
        cleanRows.push(nonEmptyRows[i]);
      }
    }

    for (const cl of clusters) {
      const res = resolveClusterRow(nonEmptyRows, cl.rowIndices, cl.selectedResolution);
      cleanRows.push(res.keptRow);
      removedDups.push(...res.removedRows);
    }

    // 5. Compute column profiles
    const profiles = profileColumns(currentHeaders, cleanRows);
    const durationMs = Math.round((performance.now() - startTime) * 100) / 100;

    return {
      headers: currentHeaders,
      cleanedRows: cleanRows,
      removedDuplicates: removedDups,
      clusters,
      report: {
        totalInputRows: rawRows.length,
        headerCount: currentHeaders.length,
        cleanRowsCount: cleanRows.length,
        duplicatesRemoved: removedDups.length,
        emptyRowsRemoved,
        cellsTrimmed: 0,
        fuzzyClustersCount: clusters.length,
        fixesAppliedCount: options.recipeSteps.filter((s) => s.enabled).length,
        durationMs,
        columnProfiles: profiles,
      },
    };
  }, [rawHeaders, rawRows, options]);

  // Filtered rows for grid view
  const filteredRows = useMemo(() => {
    if (!gridSearch.trim()) return cleanedResult.cleanedRows;
    const q = gridSearch.toLowerCase();
    return cleanedResult.cleanedRows.filter((row) =>
      row.some((cell) => String(cell ?? '').toLowerCase().includes(q))
    );
  }, [cleanedResult.cleanedRows, gridSearch]);

  const paginatedRows = useMemo(() => {
    const start = gridPage * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, gridPage]);

  const totalPages = Math.ceil(filteredRows.length / pageSize) || 1;

  // Handle Pasted Text change
  const handlePastedTextChange = useCallback(
    (newText: string) => {
      const parsed = parseListPastedText(newText);
      const headers = parsed.length > 0 ? parsed[0].map((h, i) => h.trim() || `Column ${i + 1}`) : [];
      const rows = parsed.slice(1);
      updateState((prev) => ({
        ...prev,
        pastedText: newText,
        rawHeaders: headers,
        rawRows: rows,
      }));
      setGridPage(0);
    },
    [updateState]
  );

  // File Upload handler
  const handleFileUpload = useCallback(
    async (file: File) => {
      setIsProcessing(true);
      setProgressMsg(t.executingBadge);

      try {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const parsed = await parseListInputFile(file.name, bytes);

        if (parsed.rows.length === 0) {
          showToast('File was empty or unreadable.');
          setIsProcessing(false);
          return;
        }

        const headers = parsed.rows[0].map((h, i) => h.trim() || `Column ${i + 1}`);
        const rows = parsed.rows.slice(1);

        updateState((prev) => ({
          ...prev,
          rawHeaders: headers,
          rawRows: rows,
          fileName: file.name,
          pastedText: '',
        }));

        setGridPage(0);
        showToast(`Loaded ${rows.length} rows successfully!`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Error reading file');
      } finally {
        setIsProcessing(false);
      }
    },
    [t, showToast, updateState]
  );

  // Fix Mojibake: decode with Windows-1256 explicitly
  const handleFixMojibake = useCallback(async () => {
    if (!pastedText) {
      showToast('Paste text or upload file first.');
      return;
    }
    // Convert pasted string as Latin1 bytes and re-decode as Windows-1256
    try {
      const rawBytes = new Uint8Array(pastedText.length);
      for (let i = 0; i < pastedText.length; i++) {
        rawBytes[i] = pastedText.charCodeAt(i) & 0xff;
      }
      const repaired = decodeBytes(rawBytes, 'windows-1256');
      handlePastedTextChange(repaired);
      showToast(t.fixMojibakeBtn + ' (Done)');
    } catch {
      showToast('Could not convert encoding.');
    }
  }, [pastedText, handlePastedTextChange, showToast, t]);

  // Export handlers
  const handleDownloadCsv = useCallback(() => {
    const csvStr = exportCleanedListToCsv(
      {
        headers: cleanedResult.headers,
        cleanedRows: cleanedResult.cleanedRows,
        removedDuplicates: cleanedResult.removedDuplicates,
        stats: {
          totalInputRows: rawRows.length,
          headerRows: 1,
          dataRowsBefore: rawRows.length,
          dataRowsAfter: cleanedResult.cleanedRows.length,
          duplicatesRemoved: cleanedResult.removedDuplicates.length,
          emptyRowsRemoved: cleanedResult.report.emptyRowsRemoved,
          cellsTrimmed: 0,
        },
      },
      true,
      exportWithBom
    );

    const blob = new Blob([csvStr], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cleaned_${fileName || 'list.csv'}`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(t.exportCsvBtn + ' OK');
  }, [cleanedResult, rawRows.length, exportWithBom, fileName, showToast, t]);

  const handleDownloadXlsx = useCallback(() => {
    const bytes = exportCleanedListToXlsx(
      {
        headers: cleanedResult.headers,
        cleanedRows: cleanedResult.cleanedRows,
        removedDuplicates: cleanedResult.removedDuplicates,
        stats: {
          totalInputRows: rawRows.length,
          headerRows: 1,
          dataRowsBefore: rawRows.length,
          dataRowsAfter: cleanedResult.cleanedRows.length,
          duplicatesRemoved: cleanedResult.removedDuplicates.length,
          emptyRowsRemoved: cleanedResult.report.emptyRowsRemoved,
          cellsTrimmed: 0,
        },
      },
      'Cleaned Data',
      includeDuplicatesSheet
    );

    const blob = new Blob([bytes as unknown as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cleaned_${(fileName || 'list').replace(/\.[^/.]+$/, '')}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(t.exportXlsxBtn + ' OK');
  }, [cleanedResult, rawRows.length, includeDuplicatesSheet, fileName, showToast, t]);

  const handleDownloadJson = useCallback(() => {
    const jsonStr = exportCleanedListToJson({
      headers: cleanedResult.headers,
      cleanedRows: cleanedResult.cleanedRows,
      removedDuplicates: cleanedResult.removedDuplicates,
      stats: {
        totalInputRows: rawRows.length,
        headerRows: 1,
        dataRowsBefore: rawRows.length,
        dataRowsAfter: cleanedResult.cleanedRows.length,
        duplicatesRemoved: cleanedResult.removedDuplicates.length,
        emptyRowsRemoved: cleanedResult.report.emptyRowsRemoved,
        cellsTrimmed: 0,
      },
    });

    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cleaned_${(fileName || 'list').replace(/\.[^/.]+$/, '')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(t.exportJsonBtn + ' OK');
  }, [cleanedResult, rawRows.length, fileName, showToast, t]);

  const handleDownloadReport = useCallback(() => {
    const repStr = exportCleaningAuditReportJson(
      {
        headers: cleanedResult.headers,
        cleanedRows: cleanedResult.cleanedRows,
        removedDuplicates: cleanedResult.removedDuplicates,
        stats: {
          totalInputRows: rawRows.length,
          headerRows: 1,
          dataRowsBefore: rawRows.length,
          dataRowsAfter: cleanedResult.cleanedRows.length,
          duplicatesRemoved: cleanedResult.removedDuplicates.length,
          emptyRowsRemoved: cleanedResult.report.emptyRowsRemoved,
          cellsTrimmed: 0,
        },
      },
      {
        columnProfiles: cleanedResult.report.columnProfiles,
        recipeStepsApplied: options.recipeSteps,
        matchMode: options.matchMode,
      }
    );

    const blob = new Blob([repStr], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit_report_${(fileName || 'list').replace(/\.[^/.]+$/, '')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(t.exportReportBtn + ' OK');
  }, [cleanedResult, rawRows.length, options, fileName, showToast, t]);

  const handleCopyCsv = useCallback(() => {
    const csvStr = exportCleanedListToCsv(
      {
        headers: cleanedResult.headers,
        cleanedRows: cleanedResult.cleanedRows,
        removedDuplicates: cleanedResult.removedDuplicates,
        stats: {
          totalInputRows: rawRows.length,
          headerRows: 1,
          dataRowsBefore: rawRows.length,
          dataRowsAfter: cleanedResult.cleanedRows.length,
          duplicatesRemoved: cleanedResult.removedDuplicates.length,
          emptyRowsRemoved: cleanedResult.report.emptyRowsRemoved,
          cellsTrimmed: 0,
        },
      },
      true,
      false
    );

    navigator.clipboard.writeText(csvStr).then(() => {
      showToast(t.copiedToast);
    });
  }, [cleanedResult, rawRows.length, showToast, t]);

  // Recipe Step Management
  const handleAddRecipeStep = useCallback(() => {
    const stepId = `step-${Date.now()}`;
    let descAr = '';
    let descEn = '';

    switch (newStepAction) {
      case 'trim_whitespace':
        descAr = 'إزالة المسافات الزائدة والخفية';
        descEn = 'Trim and collapse whitespace';
        break;
      case 'change_case':
        descAr = 'تعديل حالة الأحرف إلى Title Case';
        descEn = 'Change text case to Title Case';
        break;
      case 'standardize_dates':
        descAr = 'توحيد التاريخ إلى YYYY-MM-DD';
        descEn = 'Standardize dates to YYYY-MM-DD';
        break;
      case 'split_name':
        descAr = 'فصل الاسم الكامل إلى الأول والأخير';
        descEn = 'Split Full Name into First & Last';
        break;
      case 'normalize_arabic':
        descAr = 'تطبيق المعالجة اللغوية العربية';
        descEn = 'Normalize Arabic text & digits';
        break;
      case 'normalize_phone':
        descAr = 'توحيد أرقام الهواتف إلى صيغة E.164';
        descEn = 'Normalize phone numbers to E.164';
        break;
      default:
        descAr = 'تنظيف العمود';
        descEn = 'Clean column';
    }

    const step: CleaningRecipeStep = {
      id: stepId,
      action: newStepAction,
      targetColumnIndices: newStepTargetCols,
      enabled: true,
      descriptionAr: descAr,
      descriptionEn: descEn,
      params: {
        textCase: 'title',
        dateFormat: 'YYYY-MM-DD',
        phoneCountryCode: options.defaultPhoneCountry,
      },
    };

    updateState((prev) => ({
      ...prev,
      options: {
        ...prev.options,
        recipeSteps: [...prev.options.recipeSteps, step],
      },
    }));

    setIsAddStepOpen(false);
    showToast(t.addStepBtn + ' (Added)');
  }, [newStepAction, newStepTargetCols, options.defaultPhoneCountry, updateState, showToast, t]);

  const handleToggleRecipeStep = useCallback(
    (stepId: string) => {
      updateState((prev) => ({
        ...prev,
        options: {
          ...prev.options,
          recipeSteps: prev.options.recipeSteps.map((s) =>
            s.id === stepId ? { ...s, enabled: !s.enabled } : s
          ),
        },
      }));
    },
    [updateState]
  );

  const handleRemoveRecipeStep = useCallback(
    (stepId: string) => {
      updateState((prev) => ({
        ...prev,
        options: {
          ...prev.options,
          recipeSteps: prev.options.recipeSteps.filter((s) => s.id !== stepId),
        },
      }));
    },
    [updateState]
  );

  const handleExportRecipe = useCallback(() => {
    const rec: CleaningRecipe = {
      version: 1,
      title: 'Exported Cleaning Recipe',
      createdAt: Date.now(),
      steps: options.recipeSteps,
    };
    const jsonStr = exportRecipeToJson(rec);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cleaning_recipe.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast(t.exportRecipeBtn + ' OK');
  }, [options.recipeSteps, showToast, t]);

  const handleImportRecipe = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (evt) => {
        const text = evt.target?.result as string;
        const imported = importRecipeFromJson(text);
        if (imported) {
          updateState((prev) => ({
            ...prev,
            options: {
              ...prev.options,
              recipeSteps: imported.steps,
            },
          }));
          showToast(t.importRecipeBtn + ' OK');
        } else {
          showToast('Invalid Recipe JSON');
        }
      };
      reader.readAsText(file);
    },
    [updateState, showToast, t]
  );

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-6">
      {/* Workflow Handoff Bar */}
      <WorkflowHandoffBar
        kind="data"
        getFiles={() => {
          const csvText = exportCleanedListToCsv(
            {
              headers: cleanedResult.headers,
              cleanedRows: cleanedResult.cleanedRows,
              removedDuplicates: cleanedResult.removedDuplicates,
              stats: {
                totalInputRows: rawRows.length,
                headerRows: 1,
                dataRowsBefore: rawRows.length,
                dataRowsAfter: cleanedResult.cleanedRows.length,
                duplicatesRemoved: cleanedResult.removedDuplicates.length,
                emptyRowsRemoved: cleanedResult.report.emptyRowsRemoved,
                cellsTrimmed: 0,
              },
            },
            true,
            true
          );
          const f = new File([csvText], fileName || 'cleaned_list.csv', { type: 'text/csv' });
          return [f];
        }}
        sourceLabel="CSV & Excel List Cleaner"
      />

      {/* Main Glassmorphic Studio Card */}
      <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xl backdrop-blur-xl">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--btn-primary)] text-white shadow-lg shadow-[var(--btn-primary)]/20">
                <FileSpreadsheet className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
                  {t.studioTitle}
                </h1>
                <p className="text-xs text-[var(--text-secondary)]">{t.studioSubtitle}</p>
              </div>
            </div>
          </div>

          {/* History Controls & Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <HistoryControls
              canUndo={cleanerHistory.canUndo}
              canRedo={cleanerHistory.canRedo}
              onUndo={() => cleanerHistory.undo()}
              onRedo={() => cleanerHistory.redo()}
              historyCount={cleanerHistory.historyCount}
              futureCount={cleanerHistory.futureCount}
              onReset={() => {
                const init = parseInitialText(initialSample);
                updateState(() => ({
                  rawHeaders: init.headers,
                  rawRows: init.rows,
                  pastedText: initialSample,
                  fileName: 'sample.csv',
                  options: DEFAULT_CLEAN_OPTIONS,
                }));
              }}
              compact
            />

            <button
              type="button"
              onClick={() => {
                const sampleText = lang === 'ar' ? SAMPLE_AR : SAMPLE_EN;
                handlePastedTextChange(sampleText);
                showToast(t.sampleBtn);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t.sampleBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                updateState((prev) => ({
                  ...prev,
                  rawHeaders: [],
                  rawRows: [],
                  pastedText: '',
                  fileName: 'empty.csv',
                }));
                showToast(t.clearBtn);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-semibold text-rose-500 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t.clearBtn}</span>
            </button>
          </div>
        </div>

        {/* Input & Encoding Selector Bar */}
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Input Source Toggle */}
          <div className="lg:col-span-8 space-y-3">
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setInputMode('paste')}
                className={`rounded-lg px-3 py-1.5 transition-colors ${
                  inputMode === 'paste'
                    ? 'bg-[var(--btn-primary)] text-white'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-page)]'
                }`}
              >
                {t.pasteTab}
              </button>
              <button
                type="button"
                onClick={() => setInputMode('upload')}
                className={`rounded-lg px-3 py-1.5 transition-colors ${
                  inputMode === 'upload'
                    ? 'bg-[var(--btn-primary)] text-white'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-page)]'
                }`}
              >
                {t.uploadTab}
              </button>

              <button
                type="button"
                onClick={handleFixMojibake}
                className="ms-auto inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-500 hover:bg-amber-500/20"
                title="Convert Windows-1256 CP1256 to readable Arabic"
              >
                <Wand2 className="h-3 w-3" />
                <span>{t.fixMojibakeBtn}</span>
              </button>
            </div>

            {inputMode === 'paste' ? (
              <textarea
                dir="ltr"
                value={pastedText}
                onChange={(e) => handlePastedTextChange(e.target.value)}
                placeholder="Name,Email,Phone,City&#10;Ahmed,ahmed@example.com,0501112233,Riyadh..."
                rows={5}
                className="w-full resize-y rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
              />
            ) : (
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleFileUpload(file);
                }}
                className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)]/50 p-6 text-center hover:border-[var(--btn-primary)]"
              >
                <UploadCloud className="mb-2 h-8 w-8 text-[var(--btn-primary)]" />
                <p className="text-xs font-bold text-[var(--text-primary)]">{t.uploadBtn}</p>
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  CSV, TSV, XLSX, TXT (up to 200 MB)
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.tsv,.xlsx,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileUpload(f);
                  }}
                />
              </div>
            )}
          </div>

          {/* Quick Encodings & Delimiter Panel */}
          <div className="lg:col-span-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 space-y-3">
            <h3 className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--btn-primary)]" />
              <span>Parser Settings</span>
            </h3>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-[var(--text-secondary)]">
                {t.encodingLabel}
              </label>
              <select
                value={encoding}
                onChange={(e) => setEncoding(e.target.value as EncodingOption)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="auto">Auto Detect</option>
                <option value="utf-8">UTF-8</option>
                <option value="windows-1256">Windows-1256 (Arabic CP1256)</option>
                <option value="iso-8859-6">ISO-8859-6</option>
                <option value="windows-1252">Windows-1252 (Western)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-[var(--text-secondary)]">
                {t.delimiterLabel}
              </label>
              <select
                value={delimiter}
                onChange={(e) => setDelimiter(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="auto">{t.delimiterAuto}</option>
                <option value=",">{t.delimiterComma}</option>
                <option value=";">{t.delimiterSemicolon}</option>
                <option value="\t">{t.delimiterTab}</option>
                <option value="|">{t.delimiterPipe}</option>
              </select>
            </div>

            <div className="pt-1 flex items-center justify-between text-xs text-[var(--text-secondary)] border-t border-[var(--border-subtle)]">
              <span>{t.metricInputRows}:</span>
              <span className="font-bold text-[var(--text-primary)]">{rawRows.length}</span>
            </div>
          </div>
        </div>

        {/* Studio Mode Tabs */}
        <div className="mt-6 flex flex-wrap items-center gap-1.5 border-b border-[var(--border-subtle)] pb-2 text-xs font-semibold">
          {[
            { id: 'grid' as CleanerTab, label: t.tabGrid, count: cleanedResult.cleanedRows.length },
            {
              id: 'dedupe' as CleanerTab,
              label: t.tabDedupe,
              count: cleanedResult.clusters.length > 0 ? cleanedResult.clusters.length : undefined,
              alert: cleanedResult.clusters.length > 0,
            },
            { id: 'profiler' as CleanerTab, label: t.tabProfiler, count: cleanedResult.headers.length },
            {
              id: 'recipe' as CleanerTab,
              label: t.tabRecipe,
              count: options.recipeSteps.length > 0 ? options.recipeSteps.length : undefined,
            },
            { id: 'report' as CleanerTab, label: t.tabReport },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 transition-all ${
                activeTab === tab.id
                  ? 'bg-[var(--btn-primary)] text-white shadow-md shadow-[var(--btn-primary)]/20'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-page)]'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    activeTab === tab.id
                      ? 'bg-white/20 text-white'
                      : tab.alert
                      ? 'bg-amber-500/20 text-amber-500'
                      : 'bg-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab 1: Data Grid View */}
        {activeTab === 'grid' && (
          <div className="mt-5 space-y-4">
            {/* Grid Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative min-w-[240px] max-w-sm flex-1">
                <Search className="absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  value={gridSearch}
                  onChange={(e) => {
                    setGridSearch(e.target.value);
                    setGridPage(0);
                  }}
                  placeholder={t.searchPlaceholder}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] ps-8 pe-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setIsRtlGrid(!isRtlGrid)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-semibold transition-colors ${
                    isRtlGrid
                      ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)]/10 text-[var(--btn-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                  }`}
                >
                  <span>{t.rtlGridToggle}</span>
                </button>

                <span className="text-[var(--text-secondary)]">
                  {t.showingRows} <strong className="text-[var(--text-primary)]">{filteredRows.length}</strong> {t.ofRows} {cleanedResult.cleanedRows.length}
                </span>
              </div>
            </div>

            {/* Virtualized / Paginated Table */}
            <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
              <table
                dir={isRtlGrid ? 'rtl' : 'ltr'}
                className="w-full border-collapse text-left text-xs"
              >
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] font-bold text-[var(--text-secondary)]">
                    <th className="w-12 px-3 py-3 text-center">#</th>
                    {cleanedResult.headers.map((h, i) => (
                      <th key={i} className="px-3 py-3 font-semibold text-[var(--text-primary)]">
                        <div className="flex items-center gap-1.5">
                          <span>{h}</span>
                          <span className="text-[10px] text-[var(--text-secondary)] font-mono">
                            [{cleanedResult.report.columnProfiles[i]?.inferredType ?? 'txt'}]
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
                  {paginatedRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={cleanedResult.headers.length + 1}
                        className="py-12 text-center text-xs text-[var(--text-secondary)]"
                      >
                        No matching rows found
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map((row, rIdx) => {
                      const absoluteIdx = gridPage * pageSize + rIdx + 1;
                      return (
                        <tr
                          key={rIdx}
                          className="hover:bg-[var(--bg-surface)]/60 transition-colors"
                        >
                          <td className="px-3 py-2 text-center text-[10px] text-[var(--text-secondary)]">
                            {absoluteIdx}
                          </td>
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              dir="auto"
                              className="px-3 py-2 text-xs text-[var(--text-primary)] whitespace-nowrap max-w-xs truncate"
                              title={cell}
                            >
                              {cell || <span className="text-gray-400 italic">null</span>}
                            </td>
                          ))}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination bar */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2 text-xs">
                <span className="text-[var(--text-secondary)]">
                  {t.pageLabel} {gridPage + 1} / {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={gridPage === 0}
                    onClick={() => setGridPage((p) => Math.max(0, p - 1))}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1 font-semibold disabled:opacity-40"
                  >
                    {t.prevPage}
                  </button>
                  <button
                    type="button"
                    disabled={gridPage >= totalPages - 1}
                    onClick={() => setGridPage((p) => Math.min(totalPages - 1, p + 1))}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1 font-semibold disabled:opacity-40"
                  >
                    {t.nextPage}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Deduplication & Clusters */}
        {activeTab === 'dedupe' && (
          <div className="mt-5 space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Settings Column */}
              <div className="lg:col-span-5 space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-5">
                <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                  <Filter className="h-4 w-4 text-[var(--btn-primary)]" />
                  <span>{t.dedupeTitle}</span>
                </h3>

                {/* Match Mode */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t.matchModeLabel}
                  </label>
                  <select
                    value={options.matchMode}
                    onChange={(e) => {
                      const m = e.target.value as DedupeMatchMode;
                      updateState((prev) => ({
                        ...prev,
                        options: { ...prev.options, matchMode: m },
                      }));
                    }}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    <option value="exact">{t.modeExact}</option>
                    <option value="case_whitespace">{t.modeCaseInsensitive}</option>
                    <option value="fuzzy">{t.modeFuzzy}</option>
                  </select>
                </div>

                {/* Fuzzy settings if selected */}
                {options.matchMode === 'fuzzy' && (
                  <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[var(--text-secondary)]">
                        {t.fuzzyAlgoLabel}
                      </label>
                      <div className="flex gap-2">
                        {(['jaro_winkler', 'levenshtein'] as FuzzyAlgorithm[]).map((algo) => (
                          <button
                            key={algo}
                            type="button"
                            onClick={() =>
                              updateState((prev) => ({
                                ...prev,
                                options: { ...prev.options, fuzzyAlgorithm: algo },
                              }))
                            }
                            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${
                              options.fuzzyAlgorithm === algo
                                ? 'bg-[var(--btn-primary)] text-white'
                                : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {algo === 'jaro_winkler' ? t.jaroWinkler : t.levenshtein}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-[var(--text-secondary)]">{t.thresholdLabel}</span>
                        <span className="text-[var(--btn-primary)]">
                          {Math.round(options.similarityThreshold * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0.70"
                        max="0.99"
                        step="0.01"
                        value={options.similarityThreshold}
                        onChange={(e) => {
                          const val = Number.parseFloat(e.target.value);
                          updateState((prev) => ({
                            ...prev,
                            options: { ...prev.options, similarityThreshold: val },
                          }));
                        }}
                        className="w-full accent-[var(--btn-primary)]"
                      />
                    </div>
                  </div>
                )}

                {/* Key Columns */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t.keyColumnsLabel}
                  </label>
                  <select
                    value={
                      options.keyColumns === 'all'
                        ? 'all'
                        : options.keyColumns[0] !== undefined
                        ? String(options.keyColumns[0])
                        : 'all'
                    }
                    onChange={(e) => {
                      const v = e.target.value;
                      const colIndices = v === 'all' ? 'all' : [Number.parseInt(v, 10)];
                      updateState((prev) => ({
                        ...prev,
                        options: { ...prev.options, keyColumns: colIndices },
                      }));
                    }}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    <option value="all">{t.allColumnsOption}</option>
                    {cleanedResult.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h} ({i + 1})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Keep Strategy */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t.keepStrategyLabel}
                  </label>
                  <select
                    value={options.keepStrategy}
                    onChange={(e) => {
                      const strat = e.target.value as DedupeKeepStrategy;
                      updateState((prev) => ({
                        ...prev,
                        options: { ...prev.options, keepStrategy: strat },
                      }));
                    }}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    <option value="first">{t.keepFirst}</option>
                    <option value="last">{t.keepLast}</option>
                    <option value="most_complete">{t.keepMostComplete}</option>
                    <option value="merge_fields">{t.keepMergeFields}</option>
                  </select>
                </div>

                {/* Arabic Normalization Checklist */}
                <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                  <h4 className="text-xs font-bold text-[var(--text-primary)]">{t.arabicNormTitle}</h4>
                  <div className="grid grid-cols-2 gap-2 text-xs text-[var(--text-secondary)]">
                    {[
                      { key: 'removeTashkeel', label: t.removeTashkeel },
                      { key: 'removeTatweel', label: t.removeTatweel },
                      { key: 'unifyAlefHamza', label: t.unifyAlefHamza },
                      { key: 'unifyYaAlifMaqsura', label: t.unifyYaAlifMaqsura },
                      { key: 'unifyTaMarbutaHa', label: t.unifyTaMarbutaHa },
                      { key: 'normalizeArabicDigits', label: t.normalizeDigits },
                    ].map((item) => (
                      <label key={item.key} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(
                            options.arabicNormalization[
                              item.key as keyof typeof options.arabicNormalization
                            ]
                          )}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            updateState((prev) => ({
                              ...prev,
                              options: {
                                ...prev.options,
                                arabicNormalization: {
                                  ...prev.options.arabicNormalization,
                                  [item.key]: checked,
                                },
                              },
                            }));
                          }}
                          className="rounded border-[var(--border-subtle)] text-[var(--btn-primary)]"
                        />
                        <span className="text-[11px] truncate">{item.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Phone Normalization */}
                <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                  <h4 className="text-xs font-bold text-[var(--text-primary)]">{t.phoneNormTitle}</h4>
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={options.normalizePhoneNumbers}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        updateState((prev) => ({
                          ...prev,
                          options: { ...prev.options, normalizePhoneNumbers: checked },
                        }));
                      }}
                      className="rounded border-[var(--border-subtle)] text-[var(--btn-primary)]"
                    />
                    <span>{t.normalizePhoneNumbers}</span>
                  </label>

                  {options.normalizePhoneNumbers && (
                    <div className="space-y-1 pt-1">
                      <label className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        {t.countryLabel}
                      </label>
                      <select
                        value={options.defaultPhoneCountry}
                        onChange={(e) => {
                          const c = e.target.value;
                          updateState((prev) => ({
                            ...prev,
                            options: { ...prev.options, defaultPhoneCountry: c },
                          }));
                        }}
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                      >
                        {SUPPORTED_PHONE_COUNTRIES.map((ctry) => (
                          <option key={ctry.countryCode} value={ctry.countryCode}>
                            {ctry.dialCode} - {lang === 'ar' ? ctry.nameAr : ctry.nameEn}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* Duplicate Clusters Review List */}
              <div className="lg:col-span-7 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                    <Layers className="h-4 w-4 text-[var(--btn-primary)]" />
                    <span>{t.clustersFoundBadge} ({cleanedResult.clusters.length})</span>
                  </h3>
                  <span className="text-xs font-semibold text-rose-500">
                    -{cleanedResult.removedDuplicates.length} rows
                  </span>
                </div>

                {cleanedResult.clusters.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-12 text-center text-xs text-[var(--text-secondary)]">
                    <Check className="mx-auto mb-2 h-8 w-8 text-emerald-500" />
                    <p className="font-bold text-[var(--text-primary)]">No duplicates found</p>
                    <p className="mt-1">All rows appear unique with current settings.</p>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[560px] overflow-y-auto pe-1">
                    {cleanedResult.clusters.map((cluster, cIdx) => (
                      <div
                        key={cluster.clusterId}
                        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-[var(--text-primary)]">
                            {t.clusterHeader} #{cIdx + 1} ({cluster.rowIndices.length} records)
                          </span>
                          <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-500">
                            Match: {Math.round(cluster.similarityScore * 100)}%
                          </span>
                        </div>

                        <p className="text-[11px] font-mono text-[var(--text-secondary)] truncate">
                          Key: {cluster.matchKeySample}
                        </p>

                        {/* List rows in this cluster */}
                        <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs">
                          {cluster.rowIndices.map((rowIdx, rPos) => {
                            const row = rawRows[rowIdx] ?? [];
                            const isKept =
                              (cluster.selectedResolution === 'first' && rPos === 0) ||
                              (cluster.selectedResolution === 'last' &&
                                rPos === cluster.rowIndices.length - 1);

                            return (
                              <div
                                key={rPos}
                                className={`flex items-center justify-between p-2.5 font-mono text-[11px] ${
                                  isKept ? 'bg-emerald-500/5 text-emerald-700 dark:text-emerald-300' : ''
                                }`}
                              >
                                <span className="truncate max-w-sm">
                                  {row.slice(0, 3).join(' | ')}
                                </span>
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                    isKept
                                      ? 'bg-emerald-500/20 text-emerald-600'
                                      : 'bg-rose-500/10 text-rose-500'
                                  }`}
                                >
                                  {isKept ? 'KEPT' : 'DUPLICATE'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Column Profiler & Quality */}
        {activeTab === 'profiler' && (
          <div className="mt-5 space-y-4">
            <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-[var(--btn-primary)]" />
              <span>{t.colProfileTitle} ({cleanedResult.headers.length} columns)</span>
            </h3>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {cleanedResult.report.columnProfiles.map((prof) => (
                <div
                  key={prof.columnIndex}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-[var(--text-primary)]">{prof.headerName}</h4>
                      <p className="text-[10px] text-[var(--text-secondary)]">Index: #{prof.columnIndex + 1}</p>
                    </div>
                    <span className="rounded-lg bg-[var(--btn-primary)]/10 px-2 py-0.5 text-[10px] font-bold text-[var(--btn-primary)] uppercase">
                      {prof.inferredType}
                    </span>
                  </div>

                  {/* Null & Unique Rate Progress Bars */}
                  <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between text-[var(--text-secondary)]">
                      <span>{t.nullStats}</span>
                      <span className="font-bold text-[var(--text-primary)]">{prof.nullPercentage}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--border-subtle)] overflow-hidden">
                      <div
                        className="h-full bg-rose-500 rounded-full"
                        style={{ width: `${prof.nullPercentage}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between text-[var(--text-secondary)]">
                      <span>{t.uniqueStats}</span>
                      <span className="font-bold text-[var(--text-primary)]">
                        {prof.uniqueCount} ({prof.uniquePercentage}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--border-subtle)] overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{ width: `${Math.min(100, prof.uniquePercentage)}%` }}
                      />
                    </div>
                  </div>

                  {/* Top Frequent Values */}
                  {prof.topValues.length > 0 && (
                    <div className="space-y-1 border-t border-[var(--border-subtle)] pt-2">
                      <p className="text-[10px] font-bold text-[var(--text-secondary)]">{t.topFrequent}</p>
                      <div className="space-y-1 font-mono text-[10px]">
                        {prof.topValues.slice(0, 3).map((tv, idx) => (
                          <div key={idx} className="flex justify-between text-[var(--text-primary)]">
                            <span className="truncate max-w-[140px]">{tv.value}</span>
                            <span className="text-[var(--text-secondary)]">
                              {tv.count} ({tv.percent}%)
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Outlier Warnings */}
                  {prof.outliers.length > 0 && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2 text-[10px] text-amber-600 dark:text-amber-400 space-y-1">
                      <div className="flex items-center gap-1 font-bold">
                        <AlertTriangle className="h-3 w-3" />
                        <span>{t.outlierAlerts} ({prof.invalidFormatCount})</span>
                      </div>
                      <p className="truncate">{prof.outliers[0]?.reason}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 4: Cleaning Recipe System */}
        {activeTab === 'recipe' && (
          <div className="mt-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                  <Wand2 className="h-4 w-4 text-[var(--btn-primary)]" />
                  <span>{t.recipeTitle}</span>
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">{t.recipeSubtitle}</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddStepOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--btn-primary)] px-3 py-1.5 text-xs font-semibold text-white shadow-md shadow-[var(--btn-primary)]/20 hover:opacity-90"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t.addStepBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportRecipe}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t.exportRecipeBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={() => recipeInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  <span>{t.importRecipeBtn}</span>
                </button>
                <input
                  ref={recipeInputRef}
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={handleImportRecipe}
                />
              </div>
            </div>

            {/* Steps List */}
            {options.recipeSteps.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-12 text-center text-xs text-[var(--text-secondary)]">
                <Wand2 className="mx-auto mb-2 h-8 w-8 text-[var(--btn-primary)] opacity-40" />
                <p>{t.emptyRecipeMsg}</p>
              </div>
            ) : (
              <div className="space-y-2">
                {options.recipeSteps.map((step, sIdx) => (
                  <div
                    key={step.id}
                    className={`flex items-center justify-between rounded-xl border p-3.5 transition-all ${
                      step.enabled
                        ? 'border-[var(--border-subtle)] bg-[var(--bg-page)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)]/40 opacity-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={step.enabled}
                        onChange={() => handleToggleRecipeStep(step.id)}
                        className="rounded border-[var(--border-subtle)] text-[var(--btn-primary)]"
                      />
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--border-subtle)] text-[10px] font-bold">
                        {sIdx + 1}
                      </span>
                      <div>
                        <p className="text-xs font-bold text-[var(--text-primary)]">
                          {lang === 'ar' ? step.descriptionAr : step.descriptionEn}
                        </p>
                        <p className="text-[10px] text-[var(--text-secondary)]">
                          Action: {step.action} | Targets:{' '}
                          {step.targetColumnIndices.map((i) => cleanedResult.headers[i] ?? `#${i + 1}`).join(', ')}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveRecipeStep(step.id)}
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 5: Audit Report & Export */}
        {activeTab === 'report' && (
          <div className="mt-5 space-y-6">
            <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-[var(--btn-primary)]" />
              <span>{t.reportTitle}</span>
            </h3>

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { label: t.metricInputRows, value: cleanedResult.report.totalInputRows, color: 'text-blue-500' },
                { label: t.metricCleanRows, value: cleanedResult.report.cleanRowsCount, color: 'text-emerald-500' },
                { label: t.metricDuplicates, value: cleanedResult.report.duplicatesRemoved, color: 'text-rose-500' },
                { label: t.metricEmptyRows, value: cleanedResult.report.emptyRowsRemoved, color: 'text-amber-500' },
                { label: t.metricFixesApplied, value: cleanedResult.report.fixesAppliedCount, color: 'text-purple-500' },
                { label: t.metricDuration, value: `${cleanedResult.report.durationMs}ms`, color: 'text-cyan-500' },
              ].map((m, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-center space-y-1"
                >
                  <p className="text-[11px] font-semibold text-[var(--text-secondary)] truncate">{m.label}</p>
                  <p className={`text-lg font-black ${m.color}`}>{m.value}</p>
                </div>
              ))}
            </div>

            {/* Export Toolbar */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-5 space-y-4">
              <h4 className="text-xs font-bold text-[var(--text-primary)]">Export & Download Options</h4>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={exportWithBom}
                    onChange={(e) => setExportWithBom(e.target.checked)}
                    className="rounded border-[var(--border-subtle)] text-[var(--btn-primary)]"
                  />
                  <span>{t.exportCsvBomToggle}</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer font-semibold text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={includeDuplicatesSheet}
                    onChange={(e) => setIncludeDuplicatesSheet(e.target.checked)}
                    className="rounded border-[var(--border-subtle)] text-[var(--btn-primary)]"
                  />
                  <span>{t.includeDuplicatesSheetToggle}</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[var(--btn-primary)] px-4 text-xs font-bold text-white shadow-md shadow-[var(--btn-primary)]/20 hover:opacity-90"
                >
                  <Download className="h-4 w-4" />
                  <span>{t.exportCsvBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadXlsx}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>{t.exportXlsxBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-xs font-bold text-[var(--text-primary)]"
                >
                  <Download className="h-4 w-4" />
                  <span>{t.exportJsonBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadReport}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-xs font-bold text-[var(--text-primary)]"
                >
                  <Download className="h-4 w-4" />
                  <span>{t.exportReportBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyCsv}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-xs font-bold text-[var(--text-primary)]"
                >
                  <Copy className="h-4 w-4" />
                  <span>{t.copyCsvBtn}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Add Recipe Step Modal Dialog */}
      {isAddStepOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="w-full max-w-md rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl space-y-4"
          >
            <h3 className="text-sm font-bold text-[var(--text-primary)]">{t.addStepBtn}</h3>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">Action Type</label>
              <select
                value={newStepAction}
                onChange={(e) => setNewStepAction(e.target.value as RecipeActionType)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5 text-xs font-semibold text-[var(--text-primary)]"
              >
                <option value="trim_whitespace">{t.stepTrimWhitespace}</option>
                <option value="change_case">{t.stepChangeCase}</option>
                <option value="standardize_dates">{t.stepStandardizeDates}</option>
                <option value="split_name">{t.stepSplitFullName}</option>
                <option value="normalize_arabic">{t.stepNormalizeArabic}</option>
                <option value="normalize_phone">{t.stepNormalizePhone}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">Target Column</label>
              <select
                value={newStepTargetCols[0] ?? 0}
                onChange={(e) => setNewStepTargetCols([Number.parseInt(e.target.value, 10)])}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5 text-xs font-semibold text-[var(--text-primary)]"
              >
                {cleanedResult.headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h} (#{i + 1})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setIsAddStepOpen(false)}
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)]"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                onClick={handleAddRecipeStep}
                className="rounded-xl bg-[var(--btn-primary)] px-4 py-2 text-xs font-bold text-white shadow-md shadow-[var(--btn-primary)]/20"
              >
                {t.addStepBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 start-1/2 z-50 -translate-x-1/2 rounded-full border border-emerald-500/30 bg-emerald-500/90 px-4 py-2 text-xs font-bold text-white shadow-xl backdrop-blur-md">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
