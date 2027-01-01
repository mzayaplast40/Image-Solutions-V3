import { Check, Plus, Users, X } from 'lucide-react';
import type { ObjectRemoverProUiStrings } from '../../../i18n/stageI9Strings.ts';
import type { SuggestedPersonBox } from '../../../lib/objectRemoverPro/types.ts';

interface PeopleSuggestBarProps {
  isRtl: boolean;
  ui: ObjectRemoverProUiStrings;
  suggestions: SuggestedPersonBox[];
  noneFound: boolean;
  isProcessing: boolean;
  onToggle: (id: string) => void;
  onQueueSelected: () => void;
  onDismiss: () => void;
}

export function PeopleSuggestBar({
  isRtl,
  ui,
  suggestions,
  noneFound,
  isProcessing,
  onToggle,
  onQueueSelected,
  onDismiss,
}: PeopleSuggestBarProps) {
  if (!noneFound && suggestions.length === 0) return null;

  const selectedCount = suggestions.filter((s) => s.selected).length;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-500/35 bg-violet-500/10 px-3.5 py-2.5 text-xs"
    >
      {noneFound ? (
        <span className="inline-flex items-center gap-1.5 font-semibold text-violet-800 dark:text-violet-200">
          <Users className="h-4 w-4" />
          {ui.suggestNoneFound}
        </span>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-bold text-violet-800 dark:text-violet-200">
            <Users className="h-4 w-4" />
            {ui.suggestPeopleTitle}
          </span>
          {suggestions.map((person, idx) => (
            <button
              key={person.id}
              type="button"
              onClick={() => onToggle(person.id)}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                person.selected
                  ? 'bg-violet-600 text-white'
                  : 'border border-violet-400/50 bg-[var(--bg-surface)] text-violet-800 dark:text-violet-200'
              }`}
            >
              {person.selected && <Check className="h-3 w-3" />}#{idx + 1} ({Math.round(person.confidence * 100)}%)
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center gap-1.5">
        {!noneFound && (
          <button
            type="button"
            disabled={selectedCount === 0 || isProcessing}
            onClick={onQueueSelected}
            className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-violet-700 disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" />
            {ui.suggestAddSelectedBtn} ({selectedCount})
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg p-1 text-violet-700 hover:bg-violet-500/20 dark:text-violet-200"
          aria-label={ui.closeBtn}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
