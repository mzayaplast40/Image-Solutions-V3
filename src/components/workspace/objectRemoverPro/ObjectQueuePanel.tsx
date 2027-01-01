import { Layers, Plus, Trash2, Wand2, X } from 'lucide-react';
import type { ObjectRemoverProUiStrings } from '../../../i18n/stageI9Strings.ts';
import type { QueuedMaskObject } from '../../../lib/objectRemoverPro/types.ts';

interface ObjectQueuePanelProps {
  isRtl: boolean;
  ui: ObjectRemoverProUiStrings;
  queue: QueuedMaskObject[];
  hasCurrentMask: boolean;
  isProcessing: boolean;
  onAddCurrent: () => void;
  onRemoveItem: (id: string) => void;
  onClear: () => void;
  onRemoveAll: () => void;
}

export function ObjectQueuePanel({
  isRtl,
  ui,
  queue,
  hasCurrentMask,
  isProcessing,
  onAddCurrent,
  onRemoveItem,
  onClear,
  onRemoveAll,
}: ObjectQueuePanelProps) {
  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
          <Layers className="h-3.5 w-3.5 text-[var(--accent-text)]" />
          {ui.queueTitle} ({queue.length})
        </span>
        {queue.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            disabled={isProcessing}
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--text-secondary)] hover:text-rose-500 disabled:opacity-40"
          >
            <Trash2 className="h-3 w-3" />
            {ui.queueClearBtn}
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={onAddCurrent}
        disabled={!hasCurrentMask || isProcessing}
        className="inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] disabled:opacity-45"
      >
        <Plus className="h-3.5 w-3.5" />
        {ui.queueAddBtn}
      </button>

      {queue.length === 0 ? (
        <p className="text-[11px] leading-snug text-[var(--text-secondary)]">{ui.queueEmptyHint}</p>
      ) : (
        <div className="space-y-1.5">
          <div className="max-h-40 space-y-1.5 overflow-y-auto pe-0.5">
            {queue.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5"
              >
                <span
                  className="h-6 w-1 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <img
                  src={item.thumbUrl}
                  alt={item.label}
                  className="h-8 w-8 shrink-0 rounded object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-bold text-[var(--text-primary)]">{item.label}</p>
                  <p className="text-[10px] text-[var(--text-secondary)]">
                    {item.pixelCount.toLocaleString()} px
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveItem(item.id)}
                  disabled={isProcessing}
                  className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-rose-500 disabled:opacity-40"
                  aria-label={ui.closeBtn}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={onRemoveAll}
            disabled={isProcessing}
            className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-pink-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-pink-700 disabled:opacity-45"
          >
            <Wand2 className="h-3.5 w-3.5" />
            {ui.queueRemoveAllBtn} ({queue.length})
          </button>
        </div>
      )}
    </div>
  );
}
