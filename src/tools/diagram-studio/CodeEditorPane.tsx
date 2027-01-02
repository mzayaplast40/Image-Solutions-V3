import React, { useMemo, useRef } from 'react';
import type { DiagramType, ParseDiagnostic } from './types.ts';

interface CodeEditorPaneProps {
  code: string;
  onChange: (nextCode: string) => void;
  diagnostics: ParseDiagnostic[];
  diagramType: DiagramType;
  rtlUi: boolean;
  readOnlyHint?: string;
}

const SNIPPETS_BY_TYPE: Array<{ label: string; snippet: string }> = [
  { label: 'Flow TD', snippet: 'flowchart TD\n    A(["Start"]) --> B["Step"]\n    B --> C{"Check?"}\n    C -->|"Yes"| D(["Done"])' },
  { label: 'Flow RL (عربي)', snippet: 'flowchart RL\n    A(["البداية"]) --> B["معالجة"]\n    B --> C{"موافقة؟"}\n    C -->|"نعم"| D(["اعتماد"])' },
  { label: 'Subgraph', snippet: '    subgraph Lane1 ["القسم الأول"]\n        N1["مهمة ١"] --> N2["مهمة ٢"]\n    end' },
  { label: 'Mindmap', snippet: 'mindmap\n  root((Main Idea))\n    Branch A\n      Leaf 1\n    Branch B' },
  { label: 'Gantt', snippet: 'gantt\n    title Roadmap\n    dateFormat YYYY-MM-DD\n    section Phase 1\n    Task A :active, t1, 2027-01-01, 5d\n    Task B :t2, after t1, 4d' },
  { label: 'Org CSV', snippet: 'name,title,manager,department\nSara,CEO,,Executive\nOmar,VP Engineering,Sara,Engineering' },
  { label: 'ERD', snippet: 'erDiagram\n    USER ||--o{ ORDER : places\n    USER {\n        uuid id PK\n        string email UK\n    }' },
];

export const CodeEditorPane: React.FC<CodeEditorPaneProps> = ({
  code,
  onChange,
  diagnostics,
  diagramType,
  rtlUi,
  readOnlyHint,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const lines = useMemo(() => code.split(/\r?\n/), [code]);
  const diagByLine = useMemo(() => {
    const map = new Map<number, ParseDiagnostic>();
    for (const d of diagnostics) {
      if (!map.has(d.line)) {
        map.set(d.line, d);
      }
    }
    return map;
  }, [diagnostics]);

  const handleScroll = () => {
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = `${code.slice(0, start)}    ${code.slice(end)}`;
      onChange(next);
      requestAnimationFrame(() => {
        el.selectionStart = start + 4;
        el.selectionEnd = start + 4;
      });
    }
  };

  const jumpToDiagnostic = (diag: ParseDiagnostic) => {
    const el = textareaRef.current;
    if (!el) return;
    let offset = 0;
    const targetLineIdx = Math.max(0, diag.line - 1);
    for (let i = 0; i < targetLineIdx && i < lines.length; i++) {
      offset += lines[i].length + 1;
    }
    const colOffset = Math.max(0, diag.column - 1);
    const pos = Math.min(code.length, offset + colOffset);
    el.focus();
    el.setSelectionRange(pos, pos);
  };

  const insertSnippet = (snippet: string, replaceAll = false) => {
    if (replaceAll || !code.trim()) {
      onChange(snippet);
      return;
    }
    const el = textareaRef.current;
    if (!el) {
      onChange(`${code}\n${snippet}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const prefix = code.slice(0, start);
    const needsNewline = prefix.length > 0 && !prefix.endsWith('\n');
    const insertion = `${needsNewline ? '\n' : ''}${snippet}`;
    const next = `${prefix}${insertion}${code.slice(end)}`;
    onChange(next);
  };

  return (
    <div className="flex h-full flex-col bg-zinc-950 text-zinc-100 border-e border-zinc-800">
      {/* Quick Syntax / Autocomplete Bar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-zinc-800 bg-zinc-900/90 px-2.5 py-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 me-1">
          {diagramType === 'mermaid-readonly' ? 'Mermaid' : diagramType.toUpperCase()}
        </span>
        {SNIPPETS_BY_TYPE.map((item) => {
          const isStarter = !item.snippet.startsWith('    ');
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => insertSnippet(item.snippet, isStarter)}
              title={isStarter ? (rtlUi ? 'استبدال بنموذج سريع' : 'Load starter syntax') : (rtlUi ? 'إدراج في المؤشر' : 'Insert at cursor')}
              className="rounded-md border border-zinc-700/80 bg-zinc-800/80 px-2 py-0.5 text-[11px] font-medium text-zinc-200 hover:border-violet-500/60 hover:bg-violet-500/15 transition-colors"
            >
              + {item.label}
            </button>
          );
        })}
      </div>

      {readOnlyHint && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
          {readOnlyHint}
        </div>
      )}

      {/* Editor Body (Always LTR layout for aligned code/Mermaid syntax, auto dir inside content) */}
      <div dir="ltr" className="relative flex flex-1 min-h-0 overflow-hidden font-mono text-[13px] leading-6">
        {/* Line Numbers & Error Gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-12 shrink-0 select-none overflow-hidden border-r border-zinc-800/90 bg-zinc-900/60 py-3 text-right text-xs text-zinc-500"
        >
          {lines.map((_, idx) => {
            const lineNum = idx + 1;
            const diag = diagByLine.get(lineNum);
            return (
              <div
                key={lineNum}
                className={`h-6 px-2 leading-6 ${
                  diag
                    ? diag.severity === 'error'
                      ? 'bg-rose-500/20 text-rose-300 font-bold'
                      : 'bg-amber-500/15 text-amber-300 font-semibold'
                    : ''
                }`}
              >
                {diag ? (diag.severity === 'error' ? '● ' : '▲ ') : ''}
                {lineNum}
              </div>
            );
          })}
        </div>

        <textarea
          ref={textareaRef}
          value={code}
          onChange={(e) => onChange(e.target.value)}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          dir="auto"
          aria-label={rtlUi ? 'محرر كود المخطط' : 'Diagram syntax editor'}
          className="h-full w-full flex-1 resize-none bg-transparent px-3 py-3 font-mono text-[13px] leading-6 text-zinc-100 placeholder-zinc-600 focus:outline-none whitespace-pre overflow-auto"
          placeholder="flowchart TD&#10;    A([Start]) --> B[Process]"
        />
      </div>

      {/* Inline Diagnostics Strip */}
      {diagnostics.length > 0 && (
        <div className="max-h-28 overflow-y-auto border-t border-rose-500/30 bg-rose-950/30 px-3 py-1.5 space-y-1">
          {diagnostics.slice(0, 8).map((d, idx) => (
            <button
              key={`${d.line}-${d.column}-${idx}`}
              type="button"
              onClick={() => jumpToDiagnostic(d)}
              className="flex w-full items-center gap-2 rounded px-1.5 py-0.5 text-start text-xs hover:bg-rose-500/20 transition-colors"
            >
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                  d.severity === 'error' ? 'bg-rose-500/30 text-rose-200' : 'bg-amber-500/30 text-amber-200'
                }`}
              >
                L{d.line}:C{d.column}
              </span>
              <span className="truncate text-zinc-200">{d.message}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
