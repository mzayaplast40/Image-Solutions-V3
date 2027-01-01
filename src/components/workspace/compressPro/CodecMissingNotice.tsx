import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import { ALL_CODECS, CODEC_SPECS, type CodecId } from '../../../lib/compressPro/types';
import type { CompressProUiStrings } from '../../../i18n/stageI9Strings';

interface CodecMissingNoticeProps {
  availability: Record<CodecId, boolean> | null;
  strings: CompressProUiStrings;
  isRtl: boolean;
}

export const CodecMissingNotice: React.FC<CodecMissingNoticeProps> = ({
  availability,
  strings,
  isRtl,
}) => {
  const [expanded, setExpanded] = useState(false);
  if (!availability) return null;

  const missingCodecs = ALL_CODECS.filter((id) => !availability[id]);
  if (missingCodecs.length === 0) return null;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-[var(--text-primary)]"
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-start font-semibold"
      >
        <span className="inline-flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          <span>{strings.missingBannerTitle}</span>
          <span
            dir="ltr"
            className="font-mono-tabular rounded-md border border-amber-500/40 px-1.5 py-0.5 text-[10px] text-amber-300"
          >
            {ALL_CODECS.length - missingCodecs.length}/{ALL_CODECS.length}
          </span>
        </span>
        {expanded ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
      </button>

      {expanded && (
        <div className="mt-2.5 space-y-2 border-t border-amber-500/20 pt-2.5 text-[11px] text-[var(--text-secondary)]">
          <p>{strings.missingBannerDesc}</p>
          <ul className="space-y-1.5">
            {ALL_CODECS.map((id) => {
              const spec = CODEC_SPECS[id];
              const ok = availability[id];
              return (
                <li
                  key={id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)]/80 px-2.5 py-1.5"
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                    {ok ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                    )}
                    {spec.label}
                    <span className="text-[10px] font-normal text-[var(--text-secondary)]">
                      ({ok ? strings.codecInstalled : strings.codecMissing})
                    </span>
                  </span>
                  {!ok && (
                    <span dir="ltr" className="font-mono-tabular text-[10px] text-[var(--accent-text)]">
                      {spec.requiredFiles.join(' · ')}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};
