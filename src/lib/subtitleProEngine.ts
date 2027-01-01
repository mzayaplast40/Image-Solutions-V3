import JSZip from 'jszip';
import { convertAndShiftSubtitles, type SubtitleFormat } from './fileStage4Engine.ts';
import type {
  BurnInStyleConfig,
  BurnInStylePresetId,
  CueDiagnostics,
  ProSubtitleCue,
  ProSubtitleExportFormat,
  SubtitleWordToken,
} from './subtitleProTypes.ts';

function containsArabicText(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text);
}

export const BURN_IN_STYLE_PRESETS: Record<BurnInStylePresetId, BurnInStyleConfig> = {
  'tiktok-pop': {
    presetId: 'tiktok-pop',
    fontSizePx: 34,
    textColor: '#FFFFFF',
    highlightColor: '#FACC15',
    bgColor: '#000000',
    bgOpacity: 0.55,
    position: 'bottom',
    bold: true,
    outline: true,
  },
  'reels-clean': {
    presetId: 'reels-clean',
    fontSizePx: 28,
    textColor: '#F8FAFC',
    highlightColor: '#38BDF8',
    bgColor: '#0F172A',
    bgOpacity: 0.78,
    position: 'bottom',
    bold: true,
    outline: false,
  },
  'classic-cinema': {
    presetId: 'classic-cinema',
    fontSizePx: 26,
    textColor: '#FEF08A',
    highlightColor: '#FFFFFF',
    bgColor: '#000000',
    bgOpacity: 0,
    position: 'bottom',
    bold: false,
    outline: true,
  },
  'arabic-broadcast': {
    presetId: 'arabic-broadcast',
    fontSizePx: 30,
    textColor: '#FFFFFF',
    highlightColor: '#34D399',
    bgColor: '#111827',
    bgOpacity: 0.85,
    position: 'bottom',
    bold: true,
    outline: true,
  },
};

export function formatTimeSrt(ms: number): string {
  const c = Math.max(0, Math.round(ms));
  const h = Math.floor(c / 3600000);
  const m = Math.floor((c % 3600000) / 60000);
  const s = Math.floor((c % 60000) / 1000);
  const rem = c % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(rem).padStart(3, '0')}`;
}

export function formatTimeVtt(ms: number): string {
  return formatTimeSrt(ms).replace(',', '.');
}

export function formatTimeAss(ms: number): string {
  const c = Math.max(0, Math.round(ms));
  const h = Math.floor(c / 3600000);
  const m = Math.floor((c % 3600000) / 60000);
  const s = Math.floor((c % 60000) / 1000);
  const cs = Math.floor((c % 1000) / 10);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function formatTimeLrc(ms: number): string {
  const c = Math.max(0, Math.round(ms));
  const m = Math.floor(c / 60000);
  const s = Math.floor((c % 60000) / 1000);
  const cs = Math.floor((c % 1000) / 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function reindexCues(cues: ProSubtitleCue[]): ProSubtitleCue[] {
  return cues.map((cue, idx) => ({
    ...cue,
    index: idx + 1,
    isRtl: containsArabicText(cue.text),
  }));
}

export interface ImportedSubtitleBundle {
  cues: ProSubtitleCue[];
  detectedFormat: string;
  sourceDecoding?: { encodingLabel: string };
}

/** Parses SRT/VTT/ASS/LRC/TXT/JSON (including Windows-1256 Arabic repair) into ProSubtitleCue[]. */
export function parseToProCues(
  input: string | Uint8Array,
  sourceFormat: 'auto' | SubtitleFormat = 'auto'
): ImportedSubtitleBundle {
  // Check JSON transcript array before delegating to SRT/VTT/ASS/LRC/TXT parser
  if (typeof input === 'string' && input.trim().startsWith('{') || (typeof input === 'string' && input.trim().startsWith('['))) {
    try {
      const parsed = JSON.parse(input) as unknown;
      const rawList = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { cues?: unknown }).cues)
        ? (parsed as { cues: unknown[] }).cues
        : null;
      if (rawList) {
        const cues: ProSubtitleCue[] = [];
        rawList.forEach((entry, idx) => {
          if (!entry || typeof entry !== 'object') return;
          const obj = entry as Record<string, unknown>;
          const text = typeof obj.text === 'string' ? obj.text : '';
          const startMs = typeof obj.startMs === 'number' ? Math.max(0, Math.round(obj.startMs)) : idx * 3000;
          const endMs =
            typeof obj.endMs === 'number'
              ? Math.max(startMs + 250, Math.round(obj.endMs))
              : startMs + 2800;
          if (!text.trim()) return;
          const secondaryText =
            typeof obj.secondaryText === 'string' ? obj.secondaryText : undefined;
          const words = Array.isArray(obj.words)
            ? (obj.words.filter(
                (w): w is SubtitleWordToken =>
                  Boolean(w) &&
                  typeof w === 'object' &&
                  typeof (w as SubtitleWordToken).text === 'string' &&
                  typeof (w as SubtitleWordToken).startMs === 'number' &&
                  typeof (w as SubtitleWordToken).endMs === 'number'
              ))
            : undefined;
          cues.push({
            id: `cue-json-${idx + 1}-${startMs}`,
            index: cues.length + 1,
            startMs,
            endMs,
            text,
            secondaryText,
            isRtl: containsArabicText(text),
            words,
          });
        });
        if (cues.length > 0) {
          return { cues, detectedFormat: 'json' };
        }
      }
    } catch {
      // Fall through to standard subtitle formats
    }
  }

  const res = convertAndShiftSubtitles(input, {
    sourceFormat,
    targetFormat: 'srt',
    shiftMs: 0,
    stripFormattingTags: false,
    wrapRtlEmbedding: false,
    includeBom: false,
  });

  const cues: ProSubtitleCue[] = res.cues.map((c, idx) => ({
    id: `cue-${idx + 1}-${c.startMs}`,
    index: idx + 1,
    startMs: c.startMs,
    endMs: c.endMs,
    text: c.text,
    isRtl: c.isRtl,
  }));

  return {
    cues,
    detectedFormat: res.sourceFormat,
    sourceDecoding: res.sourceDecoding,
  };
}

/** Splits a single cue at an optional timestamp (defaults to midpoint) and splits words naturally. */
export function splitCueById(
  cues: ProSubtitleCue[],
  cueId: string,
  atMs?: number
): ProSubtitleCue[] {
  const out: ProSubtitleCue[] = [];
  for (const cue of cues) {
    if (cue.id !== cueId || cue.endMs - cue.startMs < 500) {
      out.push(cue);
      continue;
    }

    const splitMs =
      typeof atMs === 'number' && atMs > cue.startMs + 200 && atMs < cue.endMs - 200
        ? Math.round(atMs)
        : Math.round((cue.startMs + cue.endMs) / 2);

    const lines = cue.text.split('\n').filter((l) => l.trim().length > 0);
    let leftText: string;
    let rightText: string;

    if (lines.length >= 2) {
      const halfLines = Math.ceil(lines.length / 2);
      leftText = lines.slice(0, halfLines).join('\n').trim();
      rightText = lines.slice(halfLines).join('\n').trim();
    } else {
      const words = cue.text.trim().split(/\s+/).filter(Boolean);
      if (words.length <= 1) {
        out.push(cue);
        continue;
      }
      const mid = Math.ceil(words.length / 2);
      leftText = words.slice(0, mid).join(' ');
      rightText = words.slice(mid).join(' ');
    }

    let leftWords: SubtitleWordToken[] | undefined;
    let rightWords: SubtitleWordToken[] | undefined;
    if (cue.words && cue.words.length > 0) {
      leftWords = cue.words.filter((w) => w.startMs < splitMs);
      rightWords = cue.words.filter((w) => w.startMs >= splitMs);
    }

    out.push(
      {
        id: `${cue.id}-a`,
        index: 0,
        startMs: cue.startMs,
        endMs: Math.max(cue.startMs + 200, splitMs),
        text: leftText,
        secondaryText: cue.secondaryText,
        isRtl: containsArabicText(leftText),
        words: leftWords,
      },
      {
        id: `${cue.id}-b`,
        index: 0,
        startMs: splitMs,
        endMs: Math.max(splitMs + 200, cue.endMs),
        text: rightText,
        isRtl: containsArabicText(rightText),
        words: rightWords,
      }
    );
  }
  return reindexCues(out);
}

/** Merges the specified cue with the next cue cleanly. */
export function mergeCueWithNext(cues: ProSubtitleCue[], cueId: string): ProSubtitleCue[] {
  const idx = cues.findIndex((c) => c.id === cueId);
  if (idx === -1 || idx >= cues.length - 1) return cues;
  const a = cues[idx];
  const b = cues[idx + 1];
  const mergedText = `${a.text.trim()}\n${b.text.trim()}`;
  const mergedSecondary =
    a.secondaryText || b.secondaryText
      ? [a.secondaryText, b.secondaryText].filter(Boolean).join('\n')
      : undefined;
  const mergedWords =
    a.words || b.words ? [...(a.words ?? []), ...(b.words ?? [])] : undefined;

  const merged: ProSubtitleCue = {
    id: `${a.id}-merged`,
    index: 0,
    startMs: a.startMs,
    endMs: Math.max(a.endMs, b.endMs),
    text: mergedText,
    secondaryText: mergedSecondary,
    isRtl: containsArabicText(mergedText),
    words: mergedWords,
  };

  return reindexCues([...cues.slice(0, idx), merged, ...cues.slice(idx + 2)]);
}

/** Breaks long cue lines into at most maxCharsPerLine per line and splits overlong duration cues. */
export function autoWrapAndSplitCues(
  cues: ProSubtitleCue[],
  maxCharsPerLine = 42,
  maxDurationMs = 6500
): ProSubtitleCue[] {
  const wrapText = (raw: string): string => {
    const flat = raw.replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim();
    if (flat.length <= maxCharsPerLine) return flat;
    const words = flat.split(' ');
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxCharsPerLine) {
        current += ` ${word}`;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines.slice(0, 2).join('\n') + (lines.length > 2 ? ` ${lines.slice(2).join(' ')}` : '');
  };

  const out: ProSubtitleCue[] = [];
  for (const cue of cues) {
    const span = cue.endMs - cue.startMs;
    const wrapped = wrapText(cue.text);
    const wrappedCue: ProSubtitleCue = { ...cue, text: wrapped };

    if (span > maxDurationMs && wrapped.split(/\s+/).length >= 4) {
      const splitPair = splitCueById([wrappedCue], wrappedCue.id);
      for (const part of splitPair) {
        out.push({ ...part, text: wrapText(part.text) });
      }
    } else {
      out.push(wrappedCue);
    }
  }
  return reindexCues(out);
}

/** Computes per-cue reading speed (CPS), max line char width, overlaps, and gaps. */
export function analyzeCuesDiagnostics(
  cues: ProSubtitleCue[],
  warningCps = 20,
  criticalCps = 25
): { items: CueDiagnostics[]; overlapCount: number; highCpsCount: number; negativeGapCount: number } {
  const items: CueDiagnostics[] = [];
  let overlapCount = 0;
  let highCpsCount = 0;
  let negativeGapCount = 0;

  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    const prev = i > 0 ? cues[i - 1] : null;
    const next = i < cues.length - 1 ? cues[i + 1] : null;
    const durationMs = Math.max(100, cue.endMs - cue.startMs);
    const cleanChars = cue.text.replace(/\s+/g, '').length;
    const cps = Math.round((cleanChars / (durationMs / 1000)) * 10) / 10;
    const cpsStatus: CueDiagnostics['cpsStatus'] =
      cps >= criticalCps ? 'critical' : cps >= warningCps ? 'high' : 'ok';
    if (cpsStatus !== 'ok') highCpsCount++;

    const lines = cue.text.split('\n');
    const maxLineChars = lines.reduce((acc, l) => Math.max(acc, l.trim().length), 0);

    const hasOverlapWithNext = next ? cue.endMs > next.startMs : false;
    if (hasOverlapWithNext) overlapCount++;

    const gapBeforeMs = prev ? cue.startMs - prev.endMs : 0;
    if (prev && gapBeforeMs < 0) negativeGapCount++;

    items.push({
      id: cue.id,
      cps,
      cpsStatus,
      maxLineChars,
      hasOverlapWithNext,
      gapBeforeMs,
      durationMs,
    });
  }

  return { items, overlapCount, highCpsCount, negativeGapCount };
}

/** Resolves cue overlaps and enforces minimum gaps cleanly without truncating text. */
export function fixCuesOverlapsAndGaps(
  cues: ProSubtitleCue[],
  minGapMs = 60,
  minDurationMs = 450
): ProSubtitleCue[] {
  if (cues.length === 0) return [];
  const sorted = [...cues]
    .sort((a, b) => a.startMs - b.startMs)
    .map((c) => ({ ...c }));

  for (let i = 0; i < sorted.length; i++) {
    sorted[i].startMs = Math.max(0, sorted[i].startMs);
    sorted[i].endMs = Math.max(sorted[i].startMs + minDurationMs, sorted[i].endMs);

    if (i > 0) {
      const prev = sorted[i - 1];
      if (sorted[i].startMs < prev.endMs + minGapMs) {
        // Prefer trimming previous end time back first if prev remains >= minDurationMs
        const maxPrevEnd = sorted[i].startMs - minGapMs;
        if (maxPrevEnd - prev.startMs >= minDurationMs) {
          prev.endMs = maxPrevEnd;
        } else {
          // Otherwise advance next cue start cleanly
          const nextStart = prev.endMs + minGapMs;
          const origDur = sorted[i].endMs - sorted[i].startMs;
          sorted[i].startMs = nextStart;
          sorted[i].endMs = nextStart + Math.max(minDurationMs, origDur);
        }
      }
    }
  }
  return reindexCues(sorted);
}

/** Linear two-anchor timing drift correction (stretch/shrink subtitle timeline cleanly). */
export function applyTwoAnchorDriftCorrection(
  cues: ProSubtitleCue[],
  anchor1: { oldMs: number; newMs: number },
  anchor2: { oldMs: number; newMs: number }
): ProSubtitleCue[] {
  const oldSpan = anchor2.oldMs - anchor1.oldMs;
  const newSpan = anchor2.newMs - anchor1.newMs;
  if (Math.abs(oldSpan) < 100 || newSpan <= 100) {
    throw new Error('Anchor timestamps must span a positive interval.');
  }

  const scale = newSpan / oldSpan;
  const mapMs = (t: number) => Math.max(0, Math.round(anchor1.newMs + (t - anchor1.oldMs) * scale));

  return reindexCues(
    cues.map((cue) => {
      const startMs = mapMs(cue.startMs);
      const endMs = Math.max(startMs + 250, mapMs(cue.endMs));
      const words = cue.words?.map((w) => {
        const ws = mapMs(w.startMs);
        return {
          ...w,
          startMs: ws,
          endMs: Math.max(ws + 80, mapMs(w.endMs)),
        };
      });
      return { ...cue, startMs, endMs, words };
    })
  );
}

/** Find and replace across cue text & secondary text with optional case-sensitivity or regex. */
export function findAndReplaceInCues(
  cues: ProSubtitleCue[],
  search: string,
  replacement: string,
  opts: { matchCase?: boolean; useRegex?: boolean } = {}
): { cues: ProSubtitleCue[]; matchCount: number } {
  if (!search) return { cues, matchCount: 0 };

  let regex: RegExp;
  const flags = opts.matchCase ? 'g' : 'gi';
  if (opts.useRegex) {
    regex = new RegExp(search, flags);
  } else {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    regex = new RegExp(escaped, flags);
  }

  let matchCount = 0;
  const updated = cues.map((cue) => {
    const matches = cue.text.match(regex);
    if (matches) matchCount += matches.length;
    const nextText = cue.text.replace(regex, replacement);
    return {
      ...cue,
      text: nextText,
      isRtl: containsArabicText(nextText),
    };
  });

  return { cues: updated, matchCount };
}

/** Normalizes Arabic diacritics (tashkeel), tatweel, punctuation spacing, and marks (?, -> ؟،). */
export function normalizeArabicCuesText(
  cues: ProSubtitleCue[],
  opts: { stripDiacritics?: boolean; normalizePunctuation?: boolean; stripTatweel?: boolean } = {
    stripDiacritics: true,
    normalizePunctuation: true,
    stripTatweel: true,
  }
): ProSubtitleCue[] {
  return reindexCues(
    cues.map((cue) => {
      let text = cue.text;
      if (opts.stripDiacritics) {
        text = text.replace(/[\u064B-\u065F\u0670]/g, '');
      }
      if (opts.stripTatweel) {
        text = text.replace(/\u0640/g, '');
      }
      if (opts.normalizePunctuation) {
        text = text
          .split('\n')
          .map((line) => {
            if (!containsArabicText(line)) return line.trim();
            return line
              .replace(/\?/g, '؟')
              .replace(/,/g, '،')
              .replace(/;/g, '؛')
              .replace(/\s+([،؛؟!.])/g, '$1')
              .replace(/([،؛؟])([^\s\n])/g, '$1 $2')
              .replace(/[ \t]{2,}/g, ' ')
              .trim();
          })
          .join('\n');
      }
      return {
        ...cue,
        text,
        isRtl: containsArabicText(text),
      };
    })
  );
}

/** Merges primary and secondary subtitle cue lists into bilingual dual-line cues by best time overlap. */
export function mergeBilingualCues(
  primaryCues: ProSubtitleCue[],
  secondaryCues: ProSubtitleCue[],
  maxToleranceMs = 800
): ProSubtitleCue[] {
  return primaryCues.map((primary) => {
    let bestMatch: ProSubtitleCue | null = null;
    let bestScore = -1;

    for (const sec of secondaryCues) {
      const overlap = Math.min(primary.endMs, sec.endMs) - Math.max(primary.startMs, sec.startMs);
      if (overlap > bestScore && overlap > 0) {
        bestScore = overlap;
        bestMatch = sec;
      }
    }

    if (!bestMatch) {
      let bestDist = Infinity;
      for (const sec of secondaryCues) {
        const dist = Math.abs(sec.startMs - primary.startMs);
        if (dist <= maxToleranceMs && dist < bestDist) {
          bestDist = dist;
          bestMatch = sec;
        }
      }
    }

    return {
      ...primary,
      secondaryText: bestMatch ? bestMatch.text : primary.secondaryText,
    };
  });
}

function buildCombinedCueText(cue: ProSubtitleCue, wrapRtlEmbedding: boolean): string {
  const wrapLine = (line: string) =>
    wrapRtlEmbedding && containsArabicText(line) ? `\u202B${line}\u202C` : line;
  const primary = cue.text.split('\n').map(wrapLine).join('\n');
  if (!cue.secondaryText?.trim()) return primary;
  const secondary = cue.secondaryText.split('\n').map(wrapLine).join('\n');
  return `${primary}\n${secondary}`;
}

function getEffectiveCueWords(cue: ProSubtitleCue): SubtitleWordToken[] {
  if (cue.words && cue.words.length > 0) return cue.words;
  const words = cue.text.replace(/\n+/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const span = Math.max(250, cue.endMs - cue.startMs);
  const perWord = span / words.length;
  return words.map((w, i) => ({
    text: w,
    startMs: Math.round(cue.startMs + i * perWord),
    endMs: Math.round(cue.startMs + (i + 1) * perWord),
  }));
}

/** Exports ProSubtitleCue[] to SRT, VTT, ASS, ASS Karaoke (\k), LRC, LRC Enhanced, TXT, or JSON. */
export function exportProSubtitles(
  cues: ProSubtitleCue[],
  format: ProSubtitleExportFormat,
  options: { includeBom?: boolean; wrapRtlEmbedding?: boolean; title?: string } = {}
): { text: string; extension: string; mimeType: string } {
  const ordered = reindexCues(cues);
  const wrapRtl = Boolean(options.wrapRtlEmbedding);
  let body = '';
  let extension: string = format;
  let mimeType = 'text/plain;charset=utf-8';

  if (format === 'srt') {
    body = ordered
      .map(
        (c) =>
          `${c.index}\n${formatTimeSrt(c.startMs)} --> ${formatTimeSrt(c.endMs)}\n${buildCombinedCueText(c, wrapRtl)}`
      )
      .join('\n\n');
  } else if (format === 'vtt') {
    const blocks = ordered
      .map(
        (c) =>
          `${c.index}\n${formatTimeVtt(c.startMs)} --> ${formatTimeVtt(c.endMs)}\n${buildCombinedCueText(c, wrapRtl)}`
      )
      .join('\n\n');
    body = `WEBVTT\n\n${blocks}`;
    mimeType = 'text/vtt;charset=utf-8';
  } else if (format === 'ass' || format === 'ass-karaoke') {
    extension = 'ass';
    const title = options.title?.trim() || 'Subtitle Studio Pro';
    const header = `[Script Info]
Title: ${title}
ScriptType: v4.00+
WrapStyle: 0
ScaledBorderAndShadow: yes
PlayResX: 1920
PlayResY: 1080

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,IBM Plex Sans Arabic,58,&H00FFFFFF,&H0000FFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,3,1,2,48,48,54,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text`;

    const events = ordered
      .map((c) => {
        if (format === 'ass-karaoke') {
          const tokens = getEffectiveCueWords(c);
          const karaokeLine = tokens
            .map((w) => {
              const durCs = Math.max(5, Math.round((w.endMs - w.startMs) / 10));
              return `{\\k${durCs}}${w.text}`;
            })
            .join(' ');
          const sec = c.secondaryText ? `\\N${c.secondaryText.replace(/\n/g, '\\N')}` : '';
          return `Dialogue: 0,${formatTimeAss(c.startMs)},${formatTimeAss(c.endMs)},Default,,0,0,0,,${karaokeLine}${sec}`;
        }
        return `Dialogue: 0,${formatTimeAss(c.startMs)},${formatTimeAss(c.endMs)},Default,,0,0,0,,${buildCombinedCueText(
          c,
          false
        ).replace(/\n/g, '\\N')}`;
      })
      .join('\n');
    body = `${header}\n${events}`;
  } else if (format === 'lrc' || format === 'lrc-enhanced') {
    extension = 'lrc';
    body = ordered
      .map((c) => {
        if (format === 'lrc-enhanced') {
          const tokens = getEffectiveCueWords(c);
          const enhancedWords = tokens
            .map((w) => `<${formatTimeLrc(w.startMs)}>${w.text}`)
            .join(' ');
          return `[${formatTimeLrc(c.startMs)}]${enhancedWords}`;
        }
        return `[${formatTimeLrc(c.startMs)}]${c.text.replace(/\n/g, ' ')}`;
      })
      .join('\n');
  } else if (format === 'json') {
    mimeType = 'application/json;charset=utf-8';
    body = JSON.stringify(
      {
        version: 1,
        generatedAt: new Date().toISOString(),
        cueCount: ordered.length,
        cues: ordered,
      },
      null,
      2
    );
  } else {
    body = ordered.map((c) => buildCombinedCueText(c, false)).join('\n');
  }

  const finalStr = options.includeBom && format !== 'txt' && format !== 'json' ? `\uFEFF${body}` : body;
  return { text: finalStr, extension, mimeType };
}

/** Exports all subtitle formats (SRT, VTT, ASS, ASS-Karaoke, LRC-Enhanced, TXT, JSON) inside a single ZIP. */
export async function exportSubtitlesBundleZip(
  cues: ProSubtitleCue[],
  options: { includeBom?: boolean; wrapRtlEmbedding?: boolean; title?: string } = {}
): Promise<Blob> {
  const zip = new JSZip();
  const baseName = (options.title || 'subtitles')
    .replace(/\.[^.]+$/, '')
    .replace(/[^\w\u0600-\u06FF-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'subtitles';

  const entries: Array<{ fmt: ProSubtitleExportFormat; suffix: string }> = [
    { fmt: 'srt', suffix: '.srt' },
    { fmt: 'vtt', suffix: '.vtt' },
    { fmt: 'ass', suffix: '.ass' },
    { fmt: 'ass-karaoke', suffix: '-karaoke.ass' },
    { fmt: 'lrc-enhanced', suffix: '-enhanced.lrc' },
    { fmt: 'txt', suffix: '.txt' },
    { fmt: 'json', suffix: '.json' },
  ];

  for (const item of entries) {
    const exported = exportProSubtitles(cues, item.fmt, options);
    zip.file(`${baseName}${item.suffix}`, exported.text);
  }

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

/** Decodes any browser-supported audio or video file to 16kHz mono Float32 PCM + 200-bucket waveform peaks. */
export async function decodeMediaFileTo16kPcm(file: File): Promise<{
  pcm16k: Float32Array;
  durationSec: number;
  waveformPeaks: number[];
}> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is unavailable in this browser.');
  }
  const ctx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    await ctx.close().catch(() => {});
  }

  const targetRate = 16000;
  const targetLength = Math.max(1, Math.ceil(decoded.duration * targetRate));
  const offline = new OfflineAudioContext(1, targetLength, targetRate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start(0);
  const rendered = await offline.startRendering();
  const pcm16k = rendered.getChannelData(0).slice();

  const buckets = 200;
  const step = Math.max(1, Math.floor(pcm16k.length / buckets));
  const waveformPeaks: number[] = [];
  for (let b = 0; b < buckets; b++) {
    let peak = 0;
    const start = b * step;
    const end = Math.min(pcm16k.length, start + step);
    const innerStep = Math.max(1, Math.floor((end - start) / 48));
    for (let i = start; i < end; i += innerStep) {
      const a = Math.abs(pcm16k[i]);
      if (a > peak) peak = a;
    }
    waveformPeaks.push(Math.max(0.06, Math.min(1, peak)));
  }

  return {
    pcm16k,
    durationSec: decoded.duration,
    waveformPeaks,
  };
}

/** Draws a live styled caption overlay onto a Canvas for burn-in preview with active word highlight. */
export function renderCaptionPreviewOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cue: ProSubtitleCue | null,
  playheadMs: number,
  style: BurnInStyleConfig
): void {
  ctx.clearRect(0, 0, width, height);
  if (!cue) return;

  const lines = cue.text.split('\n').filter(Boolean);
  if (cue.secondaryText?.trim()) {
    lines.push(...cue.secondaryText.split('\n').filter(Boolean));
  }
  if (lines.length === 0) return;

  const scaleFactor = Math.max(0.65, width / 640);
  const fontSize = Math.round(style.fontSizePx * scaleFactor);
  const lineHeight = Math.round(fontSize * 1.32);

  ctx.save();
  ctx.font = `${style.bold ? '700' : '500'} ${fontSize}px "Cairo", "IBM Plex Sans Arabic", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const blockHeight = lines.length * lineHeight + 16;
  const centerY =
    style.position === 'top'
      ? 24 + blockHeight / 2
      : style.position === 'center'
      ? height / 2
      : height - 24 - blockHeight / 2;

  const maxLineWidth = Math.min(
    width - 32,
    lines.reduce((acc, l) => Math.max(acc, ctx.measureText(l).width), 0)
  );

  if (style.bgOpacity > 0) {
    const padX = 20 * scaleFactor;
    const boxW = Math.min(width - 20, maxLineWidth + padX * 2);
    const boxX = (width - boxW) / 2;
    const boxY = centerY - blockHeight / 2;
    ctx.globalAlpha = style.bgOpacity;
    ctx.fillStyle = style.bgColor;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, blockHeight, 10 * scaleFactor);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Compute word highlight index if playhead inside cue
  const words = getEffectiveCueWords(cue);
  let activeWordText = '';
  for (const w of words) {
    if (playheadMs >= w.startMs && playheadMs <= w.endMs) {
      activeWordText = w.text.trim();
      break;
    }
  }

  const startY = centerY - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, idx) => {
    const y = startY + idx * lineHeight;
    ctx.direction = containsArabicText(line) ? 'rtl' : 'ltr';
    if (style.outline) {
      ctx.lineWidth = Math.max(2, fontSize * 0.14);
      ctx.strokeStyle = '#000000';
      ctx.lineJoin = 'round';
      ctx.strokeText(line, width / 2, y, width - 36);
    }
    ctx.fillStyle = idx === 0 && activeWordText && line.includes(activeWordText) ? style.highlightColor : style.textColor;
    ctx.fillText(line, width / 2, y, width - 36);
  });

  ctx.restore();
}
