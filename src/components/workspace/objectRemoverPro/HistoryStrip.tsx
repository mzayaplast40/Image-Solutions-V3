import { History } from 'lucide-react';
import type { ObjectRemoverProUiStrings } from '../../../i18n/stageI9Strings.ts';
import type { HistoryEntry } from '../../../lib/objectRemoverPro/types.ts';

interface HistoryStripProps {
  isRtl: boolean;
  ui: ObjectRemoverProUiStrings;
  entries: HistoryEntry[];
  activeIndex: number;
  disabled: boolean;
  onJump: (index: number) => void;
}

export function HistoryStrip({
  isRtl,
  ui,
  entries,
  activeIndex,
  disabled,
  onJump,
}: HistoryStripProps) {
  if (entries.length <= 1) return null;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
    >
      <div className="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
        <span className="inline-flex items-center gap-1.5">
          <History className="h-3.5 w-3.5 text-[var(--accent-text)]" />
          {ui.historyTitle}
        </span>
        <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
          {activeIndex + 1} / {entries.length}
        </span>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {entries.map((entry, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={entry.id}
              type="button"
              disabled={disabled}
              onClick={() => onJump(idx)}
              className={`group flex w-16 shrink-0 flex-col items-center gap-1 rounded-lg border p-1 transition ${
                isActive
                  ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)]/10 ring-1 ring-[var(--btn-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--btn-primary)]/60'
              } disabled:opacity-50`}
              title={entry.label}
            >
              <img
                src={entry.thumbUrl}
                alt={entry.label}
                className="h-11 w-full rounded object-cover"
              />
              <span className="w-full truncate text-center text-[9px] font-semibold text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
                {entry.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
