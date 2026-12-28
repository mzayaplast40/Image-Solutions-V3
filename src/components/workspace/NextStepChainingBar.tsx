import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, FileCheck2, Sparkles, X } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { ECOSYSTEM_STRINGS } from '../../i18n/ecosystemStrings.ts';
import { POLISH_STRINGS } from '../../i18n/polishStrings.ts';
import { emitToast } from '../../lib/toastBus.ts';
import { getToolSeoHref } from '../../config/seo-tools-config.ts';
import { getLocalizedTool } from '../../i18n/toolCatalogTranslations.ts';
import { formatChainFileSize, getSuggestedNextTools } from '../../lib/toolChainStore.ts';
import type { Language, ToolDefinition } from '../../types/tools.ts';
import { isRtlLanguage } from '../../i18n/languages.ts';

interface NextStepChainingBarProps {
  sourceTool: ToolDefinition;
  langPrefix?: Language;
}

export function NextStepChainingBar({ sourceTool, langPrefix }: NextStepChainingBarProps) {
  const { lang, lastToolOutput, clearToolOutput, stageChainFile } = useApp();
  const navigate = useNavigate();
  const copy = ECOSYSTEM_STRINGS[lang];
  const isRtl = isRtlLanguage(lang);

  const activeOutput =
    lastToolOutput && lastToolOutput.sourceToolId === sourceTool.id ? lastToolOutput : null;

  const suggestions = useMemo(() => {
    if (!activeOutput) return [];
    return getSuggestedNextTools(sourceTool, activeOutput.fileName, activeOutput.mimeType, 3);
  }, [activeOutput, sourceTool]);

  if (!activeOutput || suggestions.length === 0) {
    return null;
  }

  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const handleOpenNextTool = (targetTool: ToolDefinition) => {
    stageChainFile(activeOutput.file, sourceTool.id);
    emitToast(POLISH_STRINGS[lang].toastChainSent(getLocalizedTool(targetTool, lang).name), 'success');
    navigate(getToolSeoHref(targetTool, langPrefix));
  };

  return (
    <section
      aria-label={copy.nextStepTitle}
      className="mt-5 rounded-2xl border border-[var(--btn-primary)]/35 bg-gradient-to-br from-[var(--purple-panel)]/55 via-[var(--bg-surface)] to-[var(--bg-surface)] p-4 shadow-sm sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl brand-gradient text-white shadow-sm">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[var(--text-primary)] sm:text-base">
              {copy.nextStepTitle}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              {copy.nextStepSubtitle}
            </p>
            <div className="mt-2 inline-flex max-w-full items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <FileCheck2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="shrink-0">{copy.readyFileLabel}:</span>
              <span dir="ltr" className="truncate font-mono-tabular font-bold">
                {activeOutput.fileName}
              </span>
              <span dir="ltr" className="shrink-0 font-mono-tabular opacity-80">
                ({formatChainFileSize(activeOutput.size)})
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={clearToolOutput}
          aria-label={copy.dismissLabel}
          title={copy.clearChainOutput}
          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent text-[var(--text-secondary)] transition-colors hover:border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {suggestions.map((target) => {
          const localized = getLocalizedTool(target, lang);
          return (
            <button
              key={target.id}
              type="button"
              onClick={() => handleOpenNextTool(target)}
              className="group flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-start transition-all hover:border-[var(--btn-primary)] hover:bg-[var(--bg-elevated)] hover:shadow-sm"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-text)] sm:text-sm">
                  {localized.name}
                </p>
                <p className="mt-0.5 truncate text-[11px] font-medium text-[var(--accent-text)]">
                  {copy.openWithFileCta}
                </p>
              </div>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] transition-colors group-hover:border-[var(--btn-primary)] group-hover:bg-[var(--btn-primary)] group-hover:text-white">
                <ArrowIcon className="h-4 w-4" aria-hidden="true" />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
