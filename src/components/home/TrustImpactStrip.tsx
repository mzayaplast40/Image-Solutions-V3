import { useEffect, useMemo, useState } from 'react';
import { Activity, Globe2, HardDrive, Layers, RotateCcw, ShieldCheck, WifiOff } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { EXCELLENCE_STRINGS } from '../../i18n/excellenceStrings.ts';
import { SUPPORTED_LANGUAGES } from '../../i18n/languages.ts';
import {
  IMPACT_EVENT,
  formatImpactBytes,
  readLocalImpact,
  resetLocalImpact,
  type LocalImpactStats,
} from '../../lib/localImpactStore.ts';
import { emitToast } from '../../lib/toastBus.ts';
import { TOOLS } from '../../registry/tools.ts';

export function TrustImpactStrip() {
  const { lang } = useApp();
  const copy = EXCELLENCE_STRINGS[lang];
  const [impact, setImpact] = useState<LocalImpactStats>(() => readLocalImpact());

  const stats = useMemo(() => {
    const active = TOOLS.filter((tool) => tool.status === 'available');
    const local = active.filter((tool) => tool.engineLocation === 'browser').length;
    return {
      total: active.length,
      local,
      languages: SUPPORTED_LANGUAGES.length,
    };
  }, []);

  useEffect(() => {
    const onImpact = (event: Event) => {
      const detail = (event as CustomEvent<LocalImpactStats>).detail;
      if (detail) {
        setImpact(detail);
      } else {
        setImpact(readLocalImpact());
      }
    };
    window.addEventListener(IMPACT_EVENT, onImpact);
    return () => window.removeEventListener(IMPACT_EVENT, onImpact);
  }, []);

  const handleReset = () => {
    resetLocalImpact();
    emitToast(copy.impactResetToast, 'accent');
  };

  const trustCards = [
    {
      icon: Layers,
      value: `${stats.total}`,
      label: copy.trustToolsLabel,
      tone: 'text-[var(--nav-active-color)]',
    },
    {
      icon: ShieldCheck,
      value: `${stats.local}`,
      label: copy.trustLocalLabel,
      tone: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      icon: Globe2,
      value: `${stats.languages}`,
      label: copy.trustLangsLabel,
      tone: 'text-[var(--nav-hover-gold)]',
    },
    {
      icon: WifiOff,
      value: copy.trustOfflineValue,
      label: copy.trustOfflineLabel,
      tone: 'text-sky-600 dark:text-sky-400',
    },
  ];

  return (
    <section className="mx-auto max-w-[1280px] px-4 pt-8 md:px-8">
      {/* Verified Platform Trust Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {trustCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="group flex items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-4 py-3.5 shadow-[0_4px_20px_-14px_rgba(111,13,192,0.18)] backdrop-blur-sm transition-all hover:border-[var(--nav-hover-gold)]/55 hover:bg-[var(--bg-elevated)]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] transition-transform group-hover:scale-105">
                <Icon className={`h-5 w-5 ${card.tone}`} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p
                  dir="ltr"
                  className={`font-mono-tabular text-lg font-bold leading-none sm:text-xl ${card.tone}`}
                >
                  {card.value}
                </p>
                <p className="mt-1 truncate text-[11px] font-medium text-[var(--text-secondary)] sm:text-xs">
                  {card.label}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Privacy-First Local Activity Counter */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--btn-primary)]/25 bg-gradient-to-r from-[var(--purple-panel)]/35 via-[var(--bg-surface)] to-[var(--bg-surface)] px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--purple-panel)] text-[var(--accent-text)]">
            <Activity className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-[var(--text-primary)]">
              {copy.impactTitle}
            </p>
            <p className="truncate text-[11px] text-[var(--text-secondary)]">
              {impact.filesProcessed > 0 ? copy.impactSubtitle : copy.impactEmptyHint}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-mono-tabular text-sm font-bold text-[var(--nav-active-color)]">
              {impact.filesProcessed}
            </span>
            <span className="text-[var(--text-secondary)]">{copy.impactFilesLabel}</span>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <HardDrive className="h-3.5 w-3.5 text-[var(--nav-hover-gold)]" aria-hidden="true" />
            <span dir="ltr" className="font-mono-tabular text-sm font-bold text-[var(--nav-hover-gold)]">
              {formatImpactBytes(impact.totalBytesProcessed)}
            </span>
            <span className="text-[var(--text-secondary)]">{copy.impactVolumeLabel}</span>
          </div>

          {impact.filesProcessed > 0 && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--nav-hover-gold)] hover:text-[var(--nav-hover-gold)]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>{copy.impactResetLabel}</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
