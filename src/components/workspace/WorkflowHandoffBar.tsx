import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Loader2, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { getToolSeoHref } from '../../config/seo-tools-config.ts';
import { extractLangPrefix, getLanguageMeta, stripLangPrefix } from '../../i18n/languages.ts';
import { getLocalizedTool } from '../../i18n/toolCatalogTranslations.ts';
import { TOOLS } from '../../registry/tools.ts';
import type { Language } from '../../types/tools.ts';
import {
  getContextualWorkflowTargets,
  setWorkflowHandoff,
  type WorkflowKind,
  type WorkflowTarget,
} from '../../lib/workflowHandoff.ts';

const WORKFLOW_HEADING_BY_LANG: Record<Language, string> = {
  ar: 'أكمل العمل بأداة أخرى',
  en: 'Continue with another tool',
  es: 'Continuar con otra herramienta',
  fr: 'Continuer avec un autre outil',
  de: 'Mit einem anderen Tool fortfahren',
  it: 'Continua con un altro strumento',
  pt: 'Continuar com outra ferramenta',
  ru: 'Продолжить в другом инструменте',
  zh: '继续使用其他工具处理',
  ja: '別のツールで続ける',
  ko: '다른 도구로 이어서 작업',
  hi: 'किसी अन्य टूल के साथ जारी रखें',
  bn: 'অন্য টুল দিয়ে চালিয়ে যান',
  tr: 'Başka bir araçla devam et',
  id: 'Lanjutkan dengan alat lain',
  ur: 'کسی دوسرے ٹول کے ساتھ جاری رکھیں',
};

interface WorkflowHandoffBarProps {
  kind: WorkflowKind;
  getFiles: () => File[] | Promise<File[]>;
  sourceLabel?: string;
  onAfterNavigate?: () => void;
  className?: string;
}

function getCurrentSlug(pathname: string): string {
  const clean = stripLangPrefix(pathname).replace(/^\/+|\/+$/g, '');
  const parts = clean.split('/');
  return parts[parts.length - 1] ?? '';
}

export function WorkflowHandoffBar({
  kind,
  getFiles,
  sourceLabel,
  onAfterNavigate,
  className = '',
}: WorkflowHandoffBarProps) {
  const { lang, t, setPendingDroppedFile } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currentSlug = getCurrentSlug(location.pathname);
  const langPrefix = extractLangPrefix(location.pathname);
  const isRtl = getLanguageMeta(lang).dir === 'rtl';

  const toolById = useMemo(() => new Map(TOOLS.map((tool) => [tool.id, tool])), []);

  const targets = useMemo(() => {
    const contextual = getContextualWorkflowTargets(kind, currentSlug);
    return contextual.filter((item) => {
      const tool = toolById.get(item.toolId);
      return !(tool && tool.slug === currentSlug);
    });
  }, [kind, currentSlug, toolById]);

  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  if (targets.length === 0) return null;

  const getTargetLabel = (target: WorkflowTarget): string => {
    if (lang === 'ar') return target.labelAr;
    if (lang === 'en') return target.labelEn;
    const tool = toolById.get(target.toolId);
    if (tool) return getLocalizedTool(tool, lang).name;
    return target.labelEn;
  };

  const handleTransfer = async (target: WorkflowTarget) => {
    if (busySlug) return;
    setBusySlug(target.slug);
    setErrorMsg(null);
    try {
      const files = await getFiles();
      if (!files.length) {
        setErrorMsg(
          t('لا يوجد ملف جاهز للنقل بعد.', 'No output file is ready to transfer yet.')
        );
        return;
      }
      setWorkflowHandoff(target.slug, target.kind, files, sourceLabel);
      setPendingDroppedFile(files[0]);
      onAfterNavigate?.();
      const targetTool = toolById.get(target.toolId);
      const href = targetTool
        ? getToolSeoHref(targetTool, langPrefix)
        : `${langPrefix ? `/${langPrefix}` : ''}/${target.slug}`;
      navigate(href);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t('تعذر تجهيز الملف للنقل السريع.', 'Failed to prepare output file for transfer.')
      );
    } finally {
      setBusySlug(null);
    }
  };

  return (
    <div
      className={`rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/85 px-3.5 py-2.5 ${className}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-bold text-[var(--accent-text)]">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{WORKFLOW_HEADING_BY_LANG[lang] ?? WORKFLOW_HEADING_BY_LANG.en}</span>
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {targets.map((target) => {
            const isBusy = busySlug === target.slug;
            return (
              <button
                key={target.toolId}
                type="button"
                disabled={Boolean(busySlug)}
                onClick={() => void handleTransfer(target)}
                className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--btn-primary)]/60 hover:bg-[var(--purple-panel)]/45 hover:text-[var(--accent-text)] disabled:opacity-50 cursor-pointer"
              >
                {isBusy ? (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                ) : null}
                <span>{getTargetLabel(target)}</span>
                <ArrowIcon className="h-3 w-3 opacity-70" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>
      {errorMsg && (
        <p className="mt-1.5 text-[11px] text-rose-500">{errorMsg}</p>
      )}
    </div>
  );
}
