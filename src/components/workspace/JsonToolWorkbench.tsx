import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownAZ,
  Braces,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Database,
  Download,
  FileCode,
  FileSpreadsheet,
  GitCompare,
  Minimize2,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Table2,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { formatBytes } from '../../lib/imageEngine.ts';
import { isRtlLanguage } from '../../i18n/languages.ts';
import { getJsonProStrings } from '../../i18n/jsonProStrings.ts';
import {
  SAMPLE_JSON_DOCUMENT,
  computeJsonStats,
  formatJson,
  minifyJson,
  sortJsonKeysDeep,
  validateAndParseJson,
  type JsonIndentOption,
  type JsonStats,
  type JsonValidationError,
} from '../../lib/jsonToolEngine.ts';
import { hasLosslessBigNumbers, repairJsonString } from '../../lib/jsonRepairAndBigNum.ts';
import {
  DEFAULT_QUERY_PRESETS,
  buildPathsFromBreadcrumb,
  executeJqQuery,
  executeJsonPath,
  extractAutocompletePaths,
  loadSavedQueries,
  saveQueriesToStorage,
  type QueryExecutionResult,
} from '../../lib/jsonQueryEngine.ts';
import {
  computeJsonDiff,
  generateSchemaFromJson,
  validateJsonAgainstSchema,
} from '../../lib/jsonSchemaAndDiff.ts';
import { convertJsonToCode } from '../../lib/jsonCodeGenerator.ts';
import type {
  CodeGenLanguage,
  JsonDiffResult,
  JsonPathAutocompleteItem,
  JsonQueryMode,
  JsonSchemaDraft,
  JsonSchemaValidationResult,
  SavedJsonQuery,
} from '../../lib/jsonProTypes.ts';
import { useHistory } from '../../hooks/useHistory.ts';
import { HistoryControls } from './HistoryControls.tsx';
import { WorkflowHandoffBar } from './WorkflowHandoffBar.tsx';
import { textToDataFile } from '../../lib/workflowHandoff.ts';

type WorkbenchTab = 'editor' | 'tree' | 'table' | 'query' | 'schema' | 'diff' | 'codegen';

function downloadFile(content: string, mimeType: string, fileName: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1400);
}

// ---------------------------------------------------------------------------
// Interactive Collapsible Tree Component with Click-to-Copy Paths
// ---------------------------------------------------------------------------
interface JsonTreeNodeProps {
  name: string | null;
  value: unknown;
  depth: number;
  crumbs: (string | number)[];
  expandSignal: number;
  collapseSignal: number;
  searchQuery: string;
  isRtl: boolean;
  onCopyPath: (type: 'jsonpath' | 'jq' | 'value', crumbChain: (string | number)[], rawVal: unknown) => void;
}

function JsonTreeNode({
  name,
  value,
  depth,
  crumbs,
  expandSignal,
  collapseSignal,
  searchQuery,
  isRtl,
  onCopyPath,
}: JsonTreeNodeProps) {
  const isObject = value !== null && typeof value === 'object';
  const isArray = Array.isArray(value);
  const [expanded, setExpanded] = useState<boolean>(depth < 2);

  useEffect(() => {
    if (expandSignal > 0) setExpanded(true);
  }, [expandSignal]);

  useEffect(() => {
    if (collapseSignal > 0 && depth > 0) setExpanded(false);
  }, [collapseSignal, depth]);

  const entries = useMemo(() => {
    if (!isObject) return [];
    if (isArray) {
      return (value as unknown[]).map((v, i) => [i, v] as const);
    }
    return Object.entries(value as Record<string, unknown>);
  }, [isArray, isObject, value]);

  const q = searchQuery.trim().toLowerCase();
  const isMatch = Boolean(
    q &&
      (name !== null && String(name).toLowerCase().includes(q) ||
        (!isObject && String(value).toLowerCase().includes(q)))
  );

  const ClosedChevron = isRtl ? ChevronLeft : ChevronRight;
  const bracketOpen = isArray ? '[' : '{';
  const bracketClose = isArray ? ']' : '}';

  if (!isObject) {
    let valClass = 'text-emerald-400 dark:text-emerald-400';
    let display = JSON.stringify(value);
    if (typeof value === 'number') {
      valClass = 'text-sky-400 dark:text-sky-400';
    } else if (typeof value === 'boolean') {
      valClass = 'text-amber-400 dark:text-amber-400';
    } else if (value === null) {
      valClass = 'text-rose-400 dark:text-rose-400';
      display = 'null';
    }

    return (
      <div
        className={`group flex items-start gap-1.5 py-0.5 font-mono text-xs leading-relaxed transition-colors ${
          isMatch ? 'rounded bg-amber-500/20 px-1' : ''
        }`}
      >
        {name !== null && (
          <button
            type="button"
            onClick={() => onCopyPath('jsonpath', crumbs, value)}
            title="Click to copy JSONPath"
            className="shrink-0 font-semibold text-[var(--accent-text)] hover:underline"
          >
            "{name}":
          </button>
        )}
        <button
          type="button"
          onClick={() => onCopyPath('value', crumbs, value)}
          title="Click to copy value"
          className={`break-all text-start hover:underline ${valClass}`}
        >
          {display}
        </button>

        {/* Quick action icons on hover */}
        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 text-[10px] text-[var(--text-secondary)]">
          <button
            type="button"
            onClick={() => onCopyPath('jsonpath', crumbs, value)}
            className="hover:text-[var(--text-primary)]"
            title="Copy JSONPath"
          >
            [jp]
          </button>
          <button
            type="button"
            onClick={() => onCopyPath('jq', crumbs, value)}
            className="hover:text-[var(--text-primary)]"
            title="Copy jq path"
          >
            [jq]
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`py-0.5 font-mono text-xs ${isMatch ? 'rounded bg-amber-500/20 px-1' : ''}`}>
      <div className="group flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex h-4 w-4 shrink-0 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          aria-label={expanded ? 'Collapse node' : 'Expand node'}
        >
          {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ClosedChevron className="h-3.5 w-3.5" />}
        </button>

        {name !== null && (
          <button
            type="button"
            onClick={() => onCopyPath('jsonpath', crumbs, value)}
            title="Click to copy JSONPath"
            className="font-semibold text-[var(--accent-text)] hover:underline"
          >
            "{name}":
          </button>
        )}

        <span className="text-[var(--text-secondary)]">
          {bracketOpen}
          {!expanded && (
            <span className="mx-1 text-[11px] text-[var(--text-secondary)]/80">
              {entries.length} {entries.length === 1 ? 'item' : 'items'}
            </span>
          )}
          {!expanded && bracketClose}
        </span>

        {/* Quick path action tags on hover */}
        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 text-[10px] text-[var(--text-secondary)]">
          <button
            type="button"
            onClick={() => onCopyPath('jsonpath', crumbs, value)}
            className="hover:text-[var(--text-primary)]"
            title="Copy JSONPath"
          >
            [jp]
          </button>
          <button
            type="button"
            onClick={() => onCopyPath('jq', crumbs, value)}
            className="hover:text-[var(--text-primary)]"
            title="Copy jq path"
          >
            [jq]
          </button>
        </div>
      </div>

      {expanded && (
        <div className="ms-4 border-s border-[var(--border-subtle)] ps-2.5">
          {entries.map(([key, val]) => (
            <JsonTreeNode
              key={String(key)}
              name={isArray ? null : String(key)}
              value={val}
              depth={depth + 1}
              crumbs={[...crumbs, key]}
              expandSignal={expandSignal}
              collapseSignal={collapseSignal}
              searchQuery={searchQuery}
              isRtl={isRtl}
              onCopyPath={onCopyPath}
            />
          ))}
          <div className="text-[var(--text-secondary)]">{bracketClose}</div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Workbench Component
// ---------------------------------------------------------------------------
export function JsonToolWorkbench() {
  const { lang } = useApp();
  const isRtl = isRtlLanguage(lang);
  const t = useMemo(() => getJsonProStrings(lang), [lang]);

  const [activeTab, setActiveTab] = useState<WorkbenchTab>('editor');
  const [indentOption, setIndentOption] = useState<JsonIndentOption>(2);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // History integration (undo/redo)
  const jsonHistory = useHistory<string>(SAMPLE_JSON_DOCUMENT, { maxSteps: 25 });
  const rawInput = jsonHistory.state;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2500);
  }, []);

  const handleUpdateInput = useCallback(
    (newText: string) => {
      jsonHistory.set(newText);
    },
    [jsonHistory]
  );

  // Live syntax parsing & validation
  const validation = useMemo(() => validateAndParseJson(rawInput), [rawInput]);
  const hasBigNums = useMemo(() => hasLosslessBigNumbers(rawInput), [rawInput]);

  // Tree view signals and search
  const [expandSignal, setExpandSignal] = useState(0);
  const [collapseSignal, setCollapseSignal] = useState(0);
  const [treeSearch, setTreeSearch] = useState('');

  // Table View state
  const [tableSearch, setTableSearch] = useState('');
  const [tableSortCol, setTableSortCol] = useState<string | null>(null);
  const [tableSortAsc, setTableSortAsc] = useState(true);
  const [tablePage, setTablePage] = useState(0);
  const pageSize = 20;

  // Extract array of objects for Table View if present
  const tabularData = useMemo(() => {
    if (!validation.ok) return null;
    const v = validation.value;
    if (Array.isArray(v) && v.length > 0 && typeof v[0] === 'object' && v[0] !== null) {
      return v as Record<string, unknown>[];
    }
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      const entries = Object.entries(v as Record<string, unknown>);
      const foundArray = entries.find(
        ([, val]) => Array.isArray(val) && val.length > 0 && typeof val[0] === 'object' && val[0] !== null
      );
      if (foundArray) {
        return foundArray[1] as Record<string, unknown>[];
      }
    }
    return null;
  }, [validation]);

  const tableColumns = useMemo(() => {
    if (!tabularData) return [];
    const set = new Set<string>();
    for (const row of tabularData) {
      for (const k of Object.keys(row)) set.add(k);
    }
    return Array.from(set);
  }, [tabularData]);

  const filteredTableRows = useMemo(() => {
    if (!tabularData) return [];
    let list = [...tabularData];
    if (tableSearch.trim()) {
      const q = tableSearch.toLowerCase();
      list = list.filter((r) =>
        Object.values(r).some((cell) => String(cell).toLowerCase().includes(q))
      );
    }
    if (tableSortCol) {
      list.sort((a, b) => {
        const valA = a[tableSortCol];
        const valB = b[tableSortCol];
        if (valA === valB) return 0;
        if (valA === undefined) return 1;
        if (valB === undefined) return -1;
        const cmp = String(valA).localeCompare(String(valB), undefined, { numeric: true });
        return tableSortAsc ? cmp : -cmp;
      });
    }
    return list;
  }, [tabularData, tableSearch, tableSortCol, tableSortAsc]);

  // Query Playground state
  const [queryMode, setQueryMode] = useState<JsonQueryMode>('jq');
  const [queryInput, setQueryInput] = useState<string>('keys');
  const [queryResult, setQueryResult] = useState<QueryExecutionResult | null>(null);
  const [savedQueries, setSavedQueries] = useState<SavedJsonQuery[]>(() => loadSavedQueries());
  const [showPathSuggestions, setShowPathSuggestions] = useState(false);

  const autocompletePaths = useMemo(() => {
    if (!validation.ok) return [];
    return extractAutocompletePaths(validation.value, 40);
  }, [validation]);

  const handleRunQuery = useCallback(() => {
    if (!validation.ok) return;
    const res =
      queryMode === 'jsonpath'
        ? executeJsonPath(validation.value, queryInput)
        : executeJqQuery(validation.value, queryInput);
    setQueryResult(res);
  }, [validation, queryMode, queryInput]);

  useEffect(() => {
    if (activeTab === 'query' && validation.ok) {
      handleRunQuery();
    }
  }, [activeTab, validation.ok, queryMode, queryInput, handleRunQuery]);

  const handleSaveCurrentQuery = () => {
    if (!queryInput.trim()) return;
    const name = window.prompt(t.queryNamePrompt, queryInput) || queryInput;
    const item: SavedJsonQuery = {
      id: `query-${Date.now()}`,
      name,
      query: queryInput,
      mode: queryMode,
      createdAt: Date.now(),
    };
    const next = [item, ...savedQueries];
    setSavedQueries(next);
    saveQueriesToStorage(next);
    showToast(t.copiedToast);
  };

  const handleDeleteSavedQuery = (id: string) => {
    const next = savedQueries.filter((q) => q.id !== id);
    setSavedQueries(next);
    saveQueriesToStorage(next);
  };

  // JSON Schema state
  const [schemaDraft, setSchemaDraft] = useState<JsonSchemaDraft>('draft-07');
  const [rawSchemaText, setRawSchemaText] = useState<string>('');
  const [schemaResult, setSchemaResult] = useState<JsonSchemaValidationResult | null>(null);

  const handleGenerateSchema = () => {
    if (!validation.ok) return;
    const schema = generateSchemaFromJson(validation.value, 'DocumentSchema', schemaDraft);
    setRawSchemaText(JSON.stringify(schema, null, 2));
    showToast(t.schemaGenerateBtn);
  };

  const handleValidateSchema = () => {
    if (!validation.ok) return;
    try {
      const parsedSchema = JSON.parse(rawSchemaText) as unknown;
      const res = validateJsonAgainstSchema(validation.value, parsedSchema, schemaDraft);
      setSchemaResult(res);
    } catch (err) {
      setSchemaResult({
        valid: false,
        draft: schemaDraft,
        errors: [
          {
            instancePath: '',
            schemaPath: '#',
            keyword: 'syntax',
            message: err instanceof Error ? err.message : 'Invalid JSON Schema syntax',
          },
        ],
      });
    }
  };

  // Structural Diff state
  const [diffDocBText, setDiffDocBText] = useState<string>('');
  const [diffArrayKey, setDiffArrayKey] = useState<string>('');
  const [diffResult, setDiffResult] = useState<JsonDiffResult | null>(null);

  const handleRunDiff = () => {
    if (!validation.ok) return;
    try {
      const docB = JSON.parse(diffDocBText) as unknown;
      const res = computeJsonDiff(validation.value, docB, diffArrayKey.trim() || undefined);
      setDiffResult(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid Document B JSON');
    }
  };

  // Code Generation state
  const [activeCodeGenLang, setActiveCodeGenLang] = useState<CodeGenLanguage>('typescript');
  const codeGenResult = useMemo(() => {
    if (!validation.ok) return null;
    return convertJsonToCode(validation.value, activeCodeGenLang, 'RootData');
  }, [validation, activeCodeGenLang]);

  // Toolbar Operations
  const handleFormat = (indent: JsonIndentOption) => {
    setIndentOption(indent);
    const res = formatJson(rawInput, indent, false);
    if (res.ok) {
      handleUpdateInput(res.output);
    }
  };

  const handleMinify = () => {
    const res = minifyJson(rawInput, false);
    if (res.ok) {
      handleUpdateInput(res.output);
    }
  };

  const handleSortKeys = () => {
    const res = formatJson(rawInput, indentOption, true);
    if (res.ok) {
      handleUpdateInput(res.output);
    }
  };

  const handleRepair = () => {
    const report = repairJsonString(rawInput);
    if (report.repairedCount > 0 || report.repairedText !== rawInput) {
      handleUpdateInput(report.repairedText);
      showToast(`${t.repairSuccessToast} (${report.fixes.join(' · ')})`);
    } else {
      showToast(t.repairNoIssuesToast);
    }
  };

  const handleCopyPathFromTree = (
    type: 'jsonpath' | 'jq' | 'value',
    crumbChain: (string | number)[],
    rawVal: unknown
  ) => {
    const { jsonPath, jqPath } = buildPathsFromBreadcrumb(crumbChain);
    let copyText = jsonPath;
    if (type === 'jq') copyText = jqPath;
    else if (type === 'value') copyText = typeof rawVal === 'object' ? JSON.stringify(rawVal) : String(rawVal);

    navigator.clipboard.writeText(copyText).then(() => {
      showToast(`${t.copiedToast}: ${copyText}`);
    });
  };

  // Jump to error line & column
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const handleJumpToError = () => {
    if (validation.ok) return;
    const { position } = validation.error;
    const el = textareaRef.current;
    if (el) {
      el.focus();
      el.setSelectionRange(position, Math.min(position + 10, el.value.length));
      const lineFraction = position / Math.max(1, el.value.length);
      el.scrollTop = lineFraction * el.scrollHeight - 100;
    }
  };

  // Upload handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result;
      if (typeof text === 'string') {
        handleUpdateInput(text);
        showToast(`${t.btnUpload}: ${file.name}`);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-5">
      <WorkflowHandoffBar
        kind="data"
        getFiles={() => [textToDataFile(rawInput, 'formatted.json', 'application/json')]}
        sourceLabel="JSON Formatter"
      />

      {/* Header & Mode Tabs */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
              {t.studioTitle}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">{t.studioSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <HistoryControls
              canUndo={jsonHistory.canUndo}
              canRedo={jsonHistory.canRedo}
              onUndo={() => jsonHistory.undo()}
              onRedo={() => jsonHistory.redo()}
              historyCount={jsonHistory.historyCount}
              futureCount={jsonHistory.futureCount}
              onReset={() => jsonHistory.reset(SAMPLE_JSON_DOCUMENT)}
              compact
            />
          </div>
        </div>

        {/* Quick Toolbar Operations */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleFormat(2)}
            className="min-h-[36px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
          >
            {t.btnFormat2}
          </button>
          <button
            type="button"
            onClick={() => handleFormat(4)}
            className="min-h-[36px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
          >
            {t.btnFormat4}
          </button>
          <button
            type="button"
            onClick={() => handleFormat('tab')}
            className="min-h-[36px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
          >
            {t.btnFormatTab}
          </button>

          <button
            type="button"
            onClick={handleMinify}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
          >
            <Minimize2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{t.btnMinify}</span>
          </button>

          <button
            type="button"
            onClick={handleSortKeys}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
          >
            <ArrowDownAZ className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{t.btnSortKeys}</span>
          </button>

          <button
            type="button"
            onClick={handleRepair}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 text-xs font-semibold text-amber-700 hover:border-amber-500 dark:text-amber-300"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>{t.btnRepair}</span>
          </button>

          <div className="h-5 w-[1px] bg-[var(--border-subtle)]" />

          <button
            type="button"
            onClick={() => handleUpdateInput(SAMPLE_JSON_DOCUMENT)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs text-[var(--text-secondary)] hover:border-[var(--btn-primary)]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{t.btnSample}</span>
          </button>

          <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs text-[var(--text-secondary)] hover:border-[var(--btn-primary)]">
            <Upload className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{t.btnUpload}</span>
            <input
              type="file"
              accept=".json,.txt,.jsonl,.ndjson"
              className="hidden"
              onChange={handleFileUpload}
            />
          </label>

          <button
            type="button"
            onClick={() => downloadFile(rawInput, 'application/json', 'document.json')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--btn-primary)] px-3 text-xs font-semibold text-white hover:opacity-90"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.btnDownload}</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(rawInput);
              showToast(t.copiedToast);
            }}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs text-[var(--text-secondary)] hover:border-[var(--btn-primary)]"
          >
            <Copy className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{t.btnCopy}</span>
          </button>

          <button
            type="button"
            onClick={() => handleUpdateInput('')}
            className="min-h-[36px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 text-xs text-rose-500 hover:border-rose-500/40"
            title={t.btnClear}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Toast Feedback */}
      {toastMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Validation Status & Stats Readout */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {validation.ok ? (
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              <span>{t.syntaxValidBadge}</span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-600 dark:text-rose-400">
                <AlertTriangle className="h-4 w-4" />
                <span>
                  {t.syntaxErrorBadge}: {validation.error.message} (
                  {t.errorLineLabel} {validation.error.line}, {t.errorColLabel} {validation.error.column})
                </span>
              </div>
              <button
                type="button"
                onClick={handleJumpToError}
                className="rounded-lg bg-rose-500/20 px-2.5 py-1 text-xs font-bold text-rose-600 hover:bg-rose-500/30 dark:text-rose-300"
              >
                {t.btnJumpToError}
              </button>
            </div>
          )}

          {validation.ok && (
            <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-[var(--text-secondary)]">
              <span>
                {t.statsBytes}: <strong className="tabular-nums text-[var(--text-primary)]">{formatBytes(validation.stats.bytes)}</strong>
              </span>
              <span>
                {t.statsKeys}: <strong className="tabular-nums text-[var(--text-primary)]">{validation.stats.keys}</strong>
              </span>
              <span>
                {t.statsDepth}: <strong className="tabular-nums text-[var(--text-primary)]">{validation.stats.maxDepth}</strong>
              </span>
              <span>
                {t.statsArrays}: <strong className="tabular-nums text-[var(--text-primary)]">{validation.stats.arrays}</strong>
              </span>
              <span>
                {t.statsObjects}: <strong className="tabular-nums text-[var(--text-primary)]">{validation.stats.objects}</strong>
              </span>
            </div>
          )}
        </div>

        {hasBigNums && (
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-2.5 text-[11px] text-sky-700 dark:text-sky-300">
            {t.losslessBigNumNotice}
          </div>
        )}

        {!validation.ok && validation.error.snippet && (
          <div dir="ltr" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 font-mono text-xs text-rose-700 dark:text-rose-300">
            <span className="opacity-75">{t.errorSnippetLabel} ({validation.error.line}):</span>{' '}
            <code>{validation.error.snippet}</code>
          </div>
        )}
      </div>

      {/* Main Feature Tabs */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {(
          [
            ['editor', t.tabEditor, Braces],
            ['tree', t.tabTree, Database],
            ['table', t.tabTable, Table2],
            ['query', t.tabQuery, Search],
            ['schema', t.tabSchema, ShieldCheck],
            ['diff', t.tabDiff, GitCompare],
            ['codegen', t.tabCodeGen, FileCode],
          ] as const
        ).map(([tabKey, label, IconComp]) => (
          <button
            key={tabKey}
            type="button"
            onClick={() => setActiveTab(tabKey)}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              activeTab === tabKey
                ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)] text-white shadow-sm'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--btn-primary)]/50'
            }`}
          >
            <IconComp className="h-4 w-4 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: CODE EDITOR & VALIDATOR */}
      {activeTab === 'editor' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <textarea
            ref={textareaRef}
            dir="ltr"
            spellCheck={false}
            rows={20}
            value={rawInput}
            onChange={(e) => handleUpdateInput(e.target.value)}
            placeholder={t.placeholderEditor}
            className="w-full resize-y rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 font-mono text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
          />
        </div>
      )}

      {/* TAB 2: INTERACTIVE COLLAPSIBLE TREE VIEW */}
      {activeTab === 'tree' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
            <div className="relative min-w-[240px]">
              <Search className="absolute start-3 top-2.5 h-3.5 w-3.5 text-[var(--text-secondary)]" />
              <input
                type="text"
                value={treeSearch}
                onChange={(e) => setTreeSearch(e.target.value)}
                placeholder={t.treeSearchPlaceholder}
                className="min-h-[34px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] ps-8 pe-3 text-xs text-[var(--text-primary)]"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setExpandSignal((n) => n + 1)}
                className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-medium text-[var(--text-primary)]"
              >
                {t.treeExpandAll}
              </button>
              <button
                type="button"
                onClick={() => setCollapseSignal((n) => n + 1)}
                className="min-h-[34px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-medium text-[var(--text-primary)]"
              >
                {t.treeCollapseAll}
              </button>
            </div>
          </div>

          {validation.ok ? (
            <div dir="ltr" className="max-h-[540px] overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
              <JsonTreeNode
                name={null}
                value={validation.value}
                depth={0}
                crumbs={[]}
                expandSignal={expandSignal}
                collapseSignal={collapseSignal}
                searchQuery={treeSearch}
                isRtl={isRtl}
                onCopyPath={handleCopyPathFromTree}
              />
            </div>
          ) : (
            <p className="p-8 text-center text-xs text-[var(--text-secondary)]">{t.treeEmptyMsg}</p>
          )}
        </div>
      )}

      {/* TAB 3: TABLE GRID VIEW */}
      {activeTab === 'table' && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          {tabularData ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
                <div className="relative min-w-[240px]">
                  <Search className="absolute start-3 top-2.5 h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  <input
                    type="text"
                    value={tableSearch}
                    onChange={(e) => {
                      setTableSearch(e.target.value);
                      setTablePage(0);
                    }}
                    placeholder={t.tableSearchPlaceholder}
                    className="min-h-[34px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] ps-8 pe-3 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)] font-mono">
                  <span>
                    {t.tableRowsLabel}: <strong className="text-[var(--text-primary)]">{filteredTableRows.length}</strong>
                  </span>
                  <span>
                    {t.tableColsLabel}: <strong className="text-[var(--text-primary)]">{tableColumns.length}</strong>
                  </span>
                </div>
              </div>

              <div dir="ltr" className="max-h-[500px] overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                <table className="w-full text-start text-xs font-mono">
                  <thead className="sticky top-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                    <tr>
                      <th className="w-12 px-3 py-2 text-start">#</th>
                      {tableColumns.map((col) => (
                        <th
                          key={col}
                          onClick={() => {
                            if (tableSortCol === col) {
                              setTableSortAsc(!tableSortAsc);
                            } else {
                              setTableSortCol(col);
                              setTableSortAsc(true);
                            }
                          }}
                          className="cursor-pointer px-3 py-2 text-start hover:text-[var(--accent-text)]"
                        >
                          <div className="flex items-center gap-1">
                            <span>{col}</span>
                            {tableSortCol === col && <span>{tableSortAsc ? '↑' : '↓'}</span>}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {filteredTableRows.slice(tablePage * pageSize, (tablePage + 1) * pageSize).map((row, i) => (
                      <tr key={i} className="hover:bg-[var(--bg-surface)]/70">
                        <td className="px-3 py-2 text-[var(--text-secondary)]">{tablePage * pageSize + i + 1}</td>
                        {tableColumns.map((col) => {
                          const val = row[col];
                          const str = typeof val === 'object' && val !== null ? JSON.stringify(val) : String(val ?? '');
                          return (
                            <td key={col} className="max-w-[280px] truncate px-3 py-2 text-[var(--text-primary)]" title={str}>
                              {str}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filteredTableRows.length > pageSize && (
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] pt-2">
                  <span>
                    Showing {tablePage * pageSize + 1} -{' '}
                    {Math.min((tablePage + 1) * pageSize, filteredTableRows.length)} of {filteredTableRows.length}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={tablePage === 0}
                      onClick={() => setTablePage((p) => Math.max(0, p - 1))}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1 disabled:opacity-40"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={(tablePage + 1) * pageSize >= filteredTableRows.length}
                      onClick={() => setTablePage((p) => p + 1)}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="p-8 text-center text-xs text-[var(--text-secondary)]">{t.tableNotArrayMsg}</p>
          )}
        </div>
      )}

      {/* TAB 4: QUERY PLAYGROUND (JSONPath & jq) */}
      {activeTab === 'query' && (
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end">
            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {t.queryModeLabel}
              </label>
              <select
                value={queryMode}
                onChange={(e) => setQueryMode(e.target.value as JsonQueryMode)}
                className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs text-[var(--text-primary)]"
              >
                <option value="jq">jq Filter Engine (.sections[] | .id)</option>
                <option value="jsonpath">JSONPath RFC 9535 ($.sections[*].id)</option>
              </select>
            </div>

            <div className="sm:col-span-7 relative">
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                Query Expression
              </label>
              <input
                dir="ltr"
                type="text"
                value={queryInput}
                onFocus={() => setShowPathSuggestions(true)}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder={t.queryInputPlaceholder}
                className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
              />

              {/* Autocomplete suggestions dropdown */}
              {showPathSuggestions && autocompletePaths.length > 0 && (
                <div
                  dir="ltr"
                  className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-xl font-mono text-xs"
                >
                  <div className="flex items-center justify-between px-2 py-1 text-[10px] text-[var(--text-secondary)]">
                    <span>{t.querySuggestionsLabel}</span>
                    <button
                      type="button"
                      onClick={() => setShowPathSuggestions(false)}
                      className="text-rose-400 hover:underline"
                    >
                      Close
                    </button>
                  </div>
                  {autocompletePaths.slice(0, 25).map((item) => {
                    const displayed = queryMode === 'jsonpath' ? item.path : item.jq;
                    return (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => {
                          setQueryInput(displayed);
                          setShowPathSuggestions(false);
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-start hover:bg-[var(--bg-page)]"
                      >
                        <span className="text-[var(--accent-text)]">{displayed}</span>
                        <span className="text-[10px] text-[var(--text-secondary)]">{item.type}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="sm:col-span-2 flex gap-2">
              <button
                type="button"
                onClick={handleRunQuery}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl bg-[var(--btn-primary)] px-3 text-xs font-semibold text-white hover:opacity-90"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{t.queryRunBtn}</span>
              </button>
              <button
                type="button"
                onClick={handleSaveCurrentQuery}
                title={t.querySaveCurrentBtn}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 text-xs text-[var(--text-secondary)] hover:border-[var(--btn-primary)]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Saved queries pills */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">{t.querySavedTitle}:</span>
            {savedQueries.map((item) => (
              <div
                key={item.id}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-xs"
              >
                <button
                  type="button"
                  onClick={() => {
                    setQueryMode(item.mode);
                    setQueryInput(item.query);
                  }}
                  className="font-mono text-[var(--text-primary)] hover:text-[var(--accent-text)]"
                >
                  {item.name}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSavedQuery(item.id)}
                  className="text-[var(--text-secondary)] hover:text-rose-500"
                  title={t.queryDeleteBtn}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>

          {/* Query Output View */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>
                {t.queryMatchesLabel}:{' '}
                <strong className="text-[var(--text-primary)] font-mono">{queryResult?.matchCount ?? 0}</strong>
              </span>
              <span>
                {t.queryDurationLabel}:{' '}
                <strong className="text-[var(--text-primary)] font-mono">{queryResult?.durationMs ?? 0} ms</strong>
              </span>
            </div>

            {queryResult && !queryResult.ok && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
                {queryResult.error}
              </div>
            )}

            {queryResult && queryResult.ok && (
              <div className="space-y-2">
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(JSON.stringify(queryResult.result, null, 2));
                      showToast(t.copiedToast);
                    }}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 text-xs text-[var(--text-secondary)]"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{t.btnCopy}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(JSON.stringify(queryResult.result, null, 2), 'application/json', 'query-result.json')
                    }
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 text-xs text-[var(--text-secondary)]"
                  >
                    <Download className="h-3 w-3" />
                    <span>{t.btnDownload}</span>
                  </button>
                </div>
                <pre
                  dir="ltr"
                  className="max-h-96 overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 font-mono text-xs leading-relaxed text-[var(--text-primary)]"
                >
                  {JSON.stringify(queryResult.result, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: JSON SCHEMA STUDIO */}
      {activeTab === 'schema' && (
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">{t.schemaDraftLabel}:</label>
              <select
                value={schemaDraft}
                onChange={(e) => setSchemaDraft(e.target.value as JsonSchemaDraft)}
                className="min-h-[36px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs text-[var(--text-primary)]"
              >
                <option value="draft-07">JSON Schema Draft-07 (Default)</option>
                <option value="2019-09">JSON Schema 2019-09</option>
                <option value="2020-12">JSON Schema 2020-12</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleGenerateSchema}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>{t.schemaGenerateBtn}</span>
              </button>
              <button
                type="button"
                onClick={handleValidateSchema}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--btn-primary)] px-4 text-xs font-semibold text-white hover:opacity-90"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{t.schemaValidateBtn}</span>
              </button>
            </div>
          </div>

          <textarea
            dir="ltr"
            rows={10}
            value={rawSchemaText}
            onChange={(e) => setRawSchemaText(e.target.value)}
            placeholder={t.schemaPlaceholder}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
          />

          {schemaResult && (
            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              {schemaResult.valid ? (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{t.schemaValidBadge} ({schemaResult.draft})</span>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-rose-600 dark:text-rose-400">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{t.schemaInvalidBadge} ({schemaResult.errors.length} violations)</span>
                  </div>
                  <div dir="ltr" className="max-h-60 overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                    <table className="w-full text-start text-xs font-mono">
                      <thead className="sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                        <tr>
                          <th className="px-3 py-2 text-start">{t.schemaColPath}</th>
                          <th className="px-3 py-2 text-start">{t.schemaColRule}</th>
                          <th className="px-3 py-2 text-start">{t.schemaColMessage}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {schemaResult.errors.map((err, i) => (
                          <tr key={i} className="hover:bg-rose-500/10">
                            <td className="px-3 py-1.5 font-bold text-[var(--accent-text)]">{err.instancePath}</td>
                            <td className="px-3 py-1.5 text-[var(--text-secondary)]">{err.keyword}</td>
                            <td className="px-3 py-1.5 text-rose-600 dark:text-rose-300">{err.message}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: STRUCTURAL DIFF & RFC 6902 PATCH */}
      {activeTab === 'diff' && (
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {t.diffDocALabel}
              </label>
              <textarea
                dir="ltr"
                rows={9}
                value={rawInput}
                onChange={(e) => handleUpdateInput(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 font-mono text-xs text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {t.diffDocBLabel}
              </label>
              <textarea
                dir="ltr"
                rows={9}
                value={diffDocBText}
                onChange={(e) => setDiffDocBText(e.target.value)}
                placeholder='{"example": "paste compared document B..."}'
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 font-mono text-xs text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
            <div className="flex items-center gap-2">
              <label className="text-xs text-[var(--text-secondary)]">{t.diffArrayKeyLabel}:</label>
              <input
                dir="ltr"
                type="text"
                value={diffArrayKey}
                onChange={(e) => setDiffArrayKey(e.target.value)}
                placeholder="id / uuid / key"
                className="min-h-[36px] w-32 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 font-mono text-xs text-[var(--text-primary)]"
              />
            </div>

            <button
              type="button"
              onClick={handleRunDiff}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-xl bg-[var(--btn-primary)] px-5 text-xs font-semibold text-white hover:opacity-90"
            >
              <GitCompare className="h-4 w-4" />
              <span>{t.diffCompareBtn}</span>
            </button>
          </div>

          {diffResult && (
            <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
              <div className="flex flex-wrap items-center gap-4 text-xs font-mono">
                <span className="text-emerald-500">
                  +{diffResult.additions} {t.diffAdditions}
                </span>
                <span className="text-rose-500">
                  -{diffResult.deletions} {t.diffDeletions}
                </span>
                <span className="text-amber-500">
                  ~{diffResult.modifications} {t.diffModifications}
                </span>
                <span className="text-[var(--text-secondary)]">
                  ={diffResult.unchanged} {t.diffUnchanged}
                </span>
              </div>

              {diffResult.patch.length === 0 ? (
                <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  {t.diffIdenticalMsg}
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(JSON.stringify(diffResult.patch, null, 2));
                        showToast(t.copiedToast);
                      }}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs text-[var(--text-secondary)]"
                    >
                      <Copy className="h-3 w-3" />
                      <span>{t.diffCopyPatchBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadFile(JSON.stringify(diffResult.patch, null, 2), 'application/json', 'rfc6902-patch.json')
                      }
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs text-[var(--text-secondary)]"
                    >
                      <Download className="h-3 w-3" />
                      <span>{t.diffExportPatchBtn}</span>
                    </button>
                  </div>

                  {/* Diff entries table */}
                  <div dir="ltr" className="max-h-72 overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] font-mono text-xs">
                    <table className="w-full text-start">
                      <thead className="sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                        <tr>
                          <th className="w-20 px-3 py-2 text-start">Op</th>
                          <th className="px-3 py-2 text-start">Path</th>
                          <th className="px-3 py-2 text-start">Old Value</th>
                          <th className="px-3 py-2 text-start">New Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {diffResult.entries
                          .filter((e) => e.op !== 'unchanged')
                          .map((entry, i) => (
                            <tr
                              key={i}
                              className={
                                entry.op === 'add'
                                  ? 'bg-emerald-500/10'
                                  : entry.op === 'remove'
                                  ? 'bg-rose-500/10'
                                  : 'bg-amber-500/10'
                              }
                            >
                              <td className="px-3 py-1.5 font-bold">
                                {entry.op === 'add' ? '+ add' : entry.op === 'remove' ? '- remove' : '~ replace'}
                              </td>
                              <td className="px-3 py-1.5 text-[var(--accent-text)]">{entry.displayPath}</td>
                              <td className="max-w-[180px] truncate px-3 py-1.5 text-[var(--text-secondary)]">
                                {entry.oldValue !== undefined ? JSON.stringify(entry.oldValue) : '—'}
                              </td>
                              <td className="max-w-[180px] truncate px-3 py-1.5 text-[var(--text-primary)]">
                                {entry.newValue !== undefined ? JSON.stringify(entry.newValue) : '—'}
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
        </div>
      )}

      {/* TAB 7: CODE GENERATION & CONVERSIONS */}
      {activeTab === 'codegen' && (
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['typescript', t.codeGenTs],
                  ['python', t.codeGenPy],
                  ['go', t.codeGenGo],
                  ['csv', t.codeGenCsv],
                  ['yaml', t.codeGenYaml],
                ] as const
              ).map(([langKey, label]) => (
                <button
                  key={langKey}
                  type="button"
                  onClick={() => setActiveCodeGenLang(langKey)}
                  className={`min-h-[36px] rounded-xl border px-3 text-xs font-semibold transition ${
                    activeCodeGenLang === langKey
                      ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)] text-white'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {codeGenResult && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(codeGenResult.code);
                    showToast(t.copiedToast);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                >
                  <Copy className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  <span>{t.codeGenCopyBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      codeGenResult.code,
                      codeGenResult.mimeType,
                      `model-export.${codeGenResult.extension}`
                    )
                  }
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--btn-primary)] px-3 text-xs font-semibold text-white hover:opacity-90"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t.codeGenDownloadBtn}</span>
                </button>
              </div>
            )}
          </div>

          {codeGenResult && (
            <pre
              dir="ltr"
              className="max-h-[500px] overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 font-mono text-xs leading-relaxed text-[var(--text-primary)]"
            >
              {codeGenResult.code}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
