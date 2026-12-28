import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Palette,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { isRtlLanguage } from '../../i18n/languages.ts';
import { POLISH_STRINGS } from '../../i18n/polishStrings.ts';
import { getToolSeoHref } from '../../config/seo-tools-config.ts';
import { getLocalizedTool } from '../../i18n/toolCatalogTranslations.ts';
import { TOOLS } from '../../registry/tools.ts';
import type { Language } from '../../types/tools.ts';

interface QuickWorkflowsSectionProps {
  forcedLang?: Language;
}

interface WorkflowSpec {
  id: string;
  titleKey: 'wfImageTitle' | 'wfPdfTitle' | 'wfExcelTitle' | 'wfBrandTitle';
  descKey: 'wfImageDesc' | 'wfPdfDesc' | 'wfExcelDesc' | 'wfBrandDesc';
  icon: typeof ImageIcon;
  gradientClass: string;
  toolIds: readonly string[];
}

const WORKFLOW_SPECS: readonly WorkflowSpec[] = [
  {
    id: 'image-web',
    titleKey: 'wfImageTitle',
    descKey: 'wfImageDesc',
    icon: ImageIcon,
    gradientClass: 'from-violet-600 to-fuchsia-500',
    toolIds: ['crop-image', 'compress-image', 'convert-image'],
  },
  {
    id: 'pdf-send',
    titleKey: 'wfPdfTitle',
    descKey: 'wfPdfDesc',
    icon: FileText,
    gradientClass: 'from-amber-500 to-orange-500',
    toolIds: ['merge-pdf', 'compress-pdf', 'protect-unlock-pdf'],
  },
  {
    id: 'pdf-excel',
    titleKey: 'wfExcelTitle',
    descKey: 'wfExcelDesc',
    icon: FileSpreadsheet,
    gradientClass: 'from-emerald-500 to-teal-500',
    toolIds: ['pdf-table-splitter-xlsx', 'excel-to-charts-dashboard'],
  },
  {
    id: 'brand-kit',
    titleKey: 'wfBrandTitle',
    descKey: 'wfBrandDesc',
    icon: Palette,
    gradientClass: 'from-fuchsia-600 to-amber-500',
    toolIds: ['color-palette-generator', 'favicon-app-icon-generator', 'color-blindness-simulator'],
  },
];

export function QuickWorkflowsSection({ forcedLang }: QuickWorkflowsSectionProps) {
  const { lang } = useApp();
  const copy = POLISH_STRINGS[lang];
  const isRtl = isRtlLanguage(lang);
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const toolMap = new Map(TOOLS.map((tool) => [tool.id, tool]));

  return (
    <section
      aria-labelledby="quick-workflows-heading"
      className="mx-auto max-w-[1280px] px-4 pt-12 md:px-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--accent-text)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--nav-hover-gold)]" aria-hidden="true" />
            <span>{copy.workflowsBadge}</span>
          </p>
          <h2
            id="quick-workflows-heading"
            className="mt-1 text-2xl font-bold text-[var(--text-primary)] md:text-3xl"
          >
            {copy.workflowsHeading}
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)] md:text-base">
            {copy.workflowsSubtitle}
          </p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        {WORKFLOW_SPECS.map((wf) => {
          const Icon = wf.icon;
          const steps = wf.toolIds
            .map((id) => toolMap.get(id))
            .filter((item): item is NonNullable<typeof item> => Boolean(item && item.status === 'available'));

          if (steps.length === 0) return null;
          const firstToolHref = getToolSeoHref(steps[0], forcedLang);

          return (
            <div
              key={wf.id}
              onPointerMove={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                event.currentTarget.style.setProperty('--card-mx', `${(event.clientX - rect.left).toFixed(1)}px`);
                event.currentTarget.style.setProperty('--card-my', `${(event.clientY - rect.top).toFixed(1)}px`);
              }}
              className="section-card-glow flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 hover:border-[var(--nav-hover-gold)]/55"
            >
              <div>
                <div className="flex items-start gap-3.5">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${wf.gradientClass} text-white shadow-sm`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-base font-bold text-[var(--text-primary)]">
                      {copy[wf.titleKey]}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                      {copy[wf.descKey]}
                    </p>
                  </div>
                </div>

                {/* Clickable Sequence Steps */}
                <div className="mt-4 flex flex-wrap items-center gap-1.5">
                  {steps.map((stepTool, idx) => (
                    <div key={stepTool.id} className="inline-flex items-center gap-1.5">
                      <Link
                        to={getToolSeoHref(stepTool, forcedLang)}
                        className="header-nav-link rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold hover:border-[var(--nav-hover-gold)]/60"
                      >
                        <span className="font-mono-tabular me-1 opacity-70">{idx + 1}.</span>
                        <span>{getLocalizedTool(stepTool, lang).name}</span>
                      </Link>
                      {idx < steps.length - 1 && (
                        <ArrowIcon
                          className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex justify-end border-t border-[var(--border-subtle)]/70 pt-3">
                <Link
                  to={firstToolHref}
                  className="inline-flex items-center gap-1.5 rounded-lg brand-gradient px-3.5 py-1.5 text-xs font-bold text-white transition-all hover:opacity-90 hover:shadow-[0_0_14px_rgba(245,158,11,0.35)]"
                >
                  <span>{copy.workflowsStartCta}</span>
                  <ArrowIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
