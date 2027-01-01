import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Calculator, Cpu, ExternalLink, Image, LayoutGrid } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { ECOSYSTEM_STRINGS } from '../../i18n/ecosystemStrings.ts';
import { extractLangPrefix, localizePath } from '../../i18n/languages.ts';
import { TOOLS } from '../../registry/tools.ts';
import { FUNCTIVO_CALC_URL, SISTER_PLATFORMS_STRINGS } from './SisterPlatformsGrid.tsx';

export function EcosystemAppSwitcher() {
  const { lang } = useApp();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const eco = ECOSYSTEM_STRINGS[lang];
  const sister = SISTER_PLATFORMS_STRINGS[lang];
  const activeLangPrefix = extractLangPrefix(location.pathname);

  const stats = useMemo(() => {
    const activeTools = TOOLS.filter((tool) => tool.status === 'available');
    const localCount = activeTools.filter((tool) => tool.engineLocation === 'browser').length;
    const cloudCount = activeTools.filter((tool) => tool.engineLocation === 'server').length;
    return {
      total: activeTools.length,
      local: localCount,
      cloud: cloudCount,
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={eco.switcherAriaLabel}
        title={eco.switcherTitle}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex min-h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-md border transition-colors ${
          open
            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/70 text-[var(--accent-text)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
        }`}
      >
        <LayoutGrid className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={eco.switcherTitle}
          className="absolute end-0 z-50 mt-2 w-[310px] max-w-[90vw] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-2xl sm:w-[340px]"
        >
          <div className="mb-2.5 px-1">
            <p className="text-xs font-bold text-[var(--text-primary)]">{eco.switcherTitle}</p>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              {eco.switcherSubtitle}
            </p>
          </div>

          <div className="space-y-2">
            {/* Current Platform: Image & File Solutions */}
            <Link
              to={localizePath('/', activeLangPrefix)}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-start gap-3 rounded-xl border border-[var(--btn-primary)]/40 bg-[var(--purple-panel)]/45 p-3 transition-colors hover:bg-[var(--purple-panel)]/70"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl brand-gradient text-white shadow-sm">
                <Image className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {eco.currentPlatformTitle}
                  </span>
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    {eco.activeNowBadge}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {eco.currentPlatformDesc(stats.total, stats.local, stats.cloud)}
                </p>
              </div>
            </Link>

            {/* Functivo Calculators */}
            <a
              href={FUNCTIVO_CALC_URL}
              target="_blank"
              rel="noopener noreferrer"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="group flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/80 p-3 transition-colors hover:border-[var(--btn-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500 text-white shadow-sm">
                <Calculator className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-text)]">
                    {sister.functivoCalcTitle}
                  </span>
                  <ExternalLink
                    className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)] group-hover:text-[var(--accent-text)]"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {sister.functivoCalcDesc}
                </p>
                <span className="mt-1 inline-block text-[10px] font-semibold text-[var(--accent-text)]">
                  {eco.openPlatformLabel}
                </span>
              </div>
            </a>

            {/* Functivo Knowledge Hub */}
            <a
              href="https://functivo.com/hub"
              target="_blank"
              rel="noopener noreferrer"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="group flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/80 p-3 transition-colors hover:border-[var(--btn-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-600 to-indigo-500 text-white shadow-sm">
                <Cpu className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-text)]">
                    {sister.functivoHubTitle}
                  </span>
                  <ExternalLink
                    className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)] group-hover:text-[var(--accent-text)]"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {sister.functivoHubDesc}
                </p>
                <span className="mt-1 inline-block text-[10px] font-semibold text-[var(--accent-text)]">
                  {eco.openPlatformLabel}
                </span>
              </div>
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
