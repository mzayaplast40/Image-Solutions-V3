import { buildDocxBlobFromText } from '../../lib/docxWriter.ts';
import type {
  CaptionProjectDocument,
  CaptionStyleConfig,
  ChapterItem,
  CutRange,
  TranscriptSegment,
  TranscriptWord,
  ViralMoment,
  WhisperLanguageCode,
} from './types.ts';

const RTL_SCRIPT_REGEX =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0590-\u05FF]/;

const ARABIC_INDIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'] as const;

export function containsRtlScript(text: string): boolean {
  return RTL_SCRIPT_REGEX.test(text);
}

export function detectSegmentDirection(seg: TranscriptSegment): 'rtl' | 'ltr' {
  const joined = seg.words.map((w) => w.text).join(' ');
  return containsRtlScript(joined) ? 'rtl' : 'ltr';
}

export function localizeNumerals(text: string, target: 'western' | 'arabic-indic'): string {
  if (target === 'arabic-indic') {
    return text.replace(/[0-9]/g, (d) => ARABIC_INDIC_DIGITS[Number(d)] ?? d);
  }
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    return ch;
  });
}

export function applyNumeralsToSegments(
  segments: TranscriptSegment[],
  target: 'western' | 'arabic-indic'
): TranscriptSegment[] {
  return segments.map((seg) => ({
    ...seg,
    secondaryText: seg.secondaryText ? localizeNumerals(seg.secondaryText, target) : undefined,
    words: seg.words.map((w) => ({
      ...w,
      text: localizeNumerals(w.text, target),
    })),
  }));
}

/**
 * Normalizes spacing, punctuation and applies custom glossary / brand term casing.
 */
export function applyGlossaryTerms(
  segments: TranscriptSegment[],
  glossaryTerms: ReadonlyArray<string>
): TranscriptSegment[] {
  const cleanTerms = glossaryTerms.map((t) => t.trim()).filter(Boolean);
  if (cleanTerms.length === 0) return segments;

  const singleWordMap = new Map<string, string>();
  for (const term of cleanTerms) {
    if (!/\s/.test(term)) {
      singleWordMap.set(term.toLowerCase(), term);
    }
  }

  return segments.map((seg) => ({
    ...seg,
    words: seg.words.map((w) => {
      const match = w.text.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}-]+)([^\p{L}\p{N}]*)$/u);
      if (!match) return w;
      const [, prefix, core, suffix] = match;
      const replacement = singleWordMap.get(core.toLowerCase());
      if (!replacement) return w;
      return {
        ...w,
        text: `${prefix}${replacement}${suffix}`,
        glossaryMatched: true,
      };
    }),
  }));
}

const FILLER_WORDS_BY_LANG: Record<string, ReadonlySet<string>> = {
  english: new Set(['um', 'uh', 'umm', 'uhh', 'er', 'erm', 'ah', 'hmm', 'you know', 'like']),
  arabic: new Set(['امم', 'ااا', 'آآ', 'يعني', 'حرفيا', 'تقريبا', 'صراحة', 'بصراحة']),
  urdu: new Set(['ہمم', 'مطلب', 'یعنی', 'بس']),
  spanish: new Set(['eh', 'este', 'pues', 'o sea', 'bueno']),
  french: new Set(['euh', 'ben', 'genre', 'en fait', 'voilà']),
  german: new Set(['äh', 'ähm', 'halt', 'quasi', 'sozusagen']),
  portuguese: new Set(['é', 'hum', 'tipo', 'então', 'né']),
  italian: new Set(['cioè', 'allora', 'tipo', 'ehm']),
  russian: new Set(['эм', 'ну', 'типа', 'короче', 'как бы']),
  turkish: new Set(['şey', 'yani', 'hani', 'işte']),
  hindi: new Set(['मतलब', 'वो', 'यानी']),
  bengali: new Set(['মানে', 'আসলে']),
  indonesian: new Set(['anu', 'eh', 'gitu', 'kayak']),
  chinese: new Set(['那个', '就是', '嗯', '呃']),
  japanese: new Set(['えっと', 'あの', 'その', 'まあ']),
  korean: new Set(['음', '어', '그', '약간']),
};

export function isFillerWord(wordText: string, language: WhisperLanguageCode): boolean {
  const clean = wordText
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[.,!?؟،؛:"'()[\]{}]/g, '');
  if (!clean) return false;

  if (language !== 'auto') {
    return FILLER_WORDS_BY_LANG[language]?.has(clean) ?? false;
  }

  for (const set of Object.values(FILLER_WORDS_BY_LANG)) {
    if (set.has(clean)) return true;
  }
  return false;
}

export function markFillerWordsAsDeleted(
  segments: TranscriptSegment[],
  language: WhisperLanguageCode,
  extraCustomFillers: ReadonlyArray<string> = []
): { segments: TranscriptSegment[]; removedCount: number } {
  const extraSet = new Set(extraCustomFillers.map((t) => t.trim().toLowerCase()).filter(Boolean));
  let removedCount = 0;

  const updated = segments.map((seg) => ({
    ...seg,
    words: seg.words.map((w) => {
      if (w.deleted) return w;
      const normalized = w.text
        .trim()
        .toLowerCase()
        .replace(/[.,!?؟،؛:"'()[\]{}]/g, '');
      if (isFillerWord(w.text, language) || extraSet.has(normalized)) {
        removedCount++;
        return { ...w, deleted: true };
      }
      return w;
    }),
  }));

  return { segments: updated, removedCount };
}

/**
 * Merges deleted-word time intervals and explicit silence cuts into sorted,
 * non-overlapping non-destructive timeline CutRange intervals.
 */
export function buildCutList(
  segments: ReadonlyArray<TranscriptSegment>,
  explicitCuts: ReadonlyArray<CutRange>
): CutRange[] {
  const raw: CutRange[] = [...explicitCuts];

  for (const seg of segments) {
    for (const w of seg.words) {
      if (w.deleted && w.end > w.start + 0.02) {
        raw.push({
          id: `word-cut-${w.id}`,
          start: w.start,
          end: w.end,
          reason: 'word-delete',
        });
      }
    }
  }

  if (raw.length === 0) return [];
  const sorted = [...raw].sort((a, b) => a.start - b.start);
  const merged: CutRange[] = [{ ...sorted[0] }];

  for (let i = 1; i < sorted.length; i++) {
    const curr = sorted[i];
    const prev = merged[merged.length - 1];
    if (curr.start <= prev.end + 0.04) {
      prev.end = Math.max(prev.end, curr.end);
    } else {
      merged.push({ ...curr });
    }
  }

  return merged;
}

export interface KeepInterval {
  sourceStart: number;
  sourceEnd: number;
  editedStart: number;
  editedEnd: number;
}

/**
 * Computes the remaining kept source ranges when applying non-destructive cuts.
 */
export function computeKeptIntervals(
  totalDurationSec: number,
  cutRanges: ReadonlyArray<CutRange>
): KeepInterval[] {
  const dur = Math.max(0, totalDurationSec);
  if (dur === 0) return [];
  if (cutRanges.length === 0) {
    return [{ sourceStart: 0, sourceEnd: dur, editedStart: 0, editedEnd: dur }];
  }

  const sorted = [...cutRanges]
    .filter((c) => c.end > c.start)
    .sort((a, b) => a.start - b.start);

  const kept: KeepInterval[] = [];
  let srcCursor = 0;
  let editedCursor = 0;

  for (const cut of sorted) {
    const cutStart = Math.max(srcCursor, Math.min(dur, cut.start));
    const cutEnd = Math.max(cutStart, Math.min(dur, cut.end));
    if (cutStart - srcCursor > 0.02) {
      const len = cutStart - srcCursor;
      kept.push({
        sourceStart: Number(srcCursor.toFixed(3)),
        sourceEnd: Number(cutStart.toFixed(3)),
        editedStart: Number(editedCursor.toFixed(3)),
        editedEnd: Number((editedCursor + len).toFixed(3)),
      });
      editedCursor += len;
    }
    srcCursor = Math.max(srcCursor, cutEnd);
  }

  if (dur - srcCursor > 0.02) {
    const len = dur - srcCursor;
    kept.push({
      sourceStart: Number(srcCursor.toFixed(3)),
      sourceEnd: Number(dur.toFixed(3)),
      editedStart: Number(editedCursor.toFixed(3)),
      editedEnd: Number((editedCursor + len).toFixed(3)),
    });
  }

  return kept;
}

export function computeTimelineDurationWithCuts(
  totalDurationSec: number,
  cutRanges: ReadonlyArray<CutRange>
): number {
  const kept = computeKeptIntervals(totalDurationSec, cutRanges);
  if (kept.length === 0) return 0;
  return Number(kept[kept.length - 1].editedEnd.toFixed(3));
}

export function mapSourceTimeToEditedTime(
  sourceSec: number,
  kept: ReadonlyArray<KeepInterval>
): number {
  if (kept.length === 0) return 0;
  for (const k of kept) {
    if (sourceSec <= k.sourceStart) return k.editedStart;
    if (sourceSec <= k.sourceEnd) {
      return k.editedStart + (sourceSec - k.sourceStart);
    }
  }
  return kept[kept.length - 1].editedEnd;
}

/**
 * Returns active, non-deleted words with optionally compressed timestamps if cuts are applied.
 */
export function getExportSegments(
  segments: ReadonlyArray<TranscriptSegment>,
  cutRanges: ReadonlyArray<CutRange> = [],
  totalDurationSec = 0,
  remapToEditedTimeline = false
): TranscriptSegment[] {
  const kept =
    remapToEditedTimeline && cutRanges.length > 0 && totalDurationSec > 0
      ? computeKeptIntervals(totalDurationSec, cutRanges)
      : null;

  const out: TranscriptSegment[] = [];
  for (const seg of segments) {
    const activeWords = seg.words
      .filter((w) => !w.deleted)
      .map((w) => {
        if (!kept) return { ...w };
        const s = mapSourceTimeToEditedTime(w.start, kept);
        const e = Math.max(s + 0.08, mapSourceTimeToEditedTime(w.end, kept));
        return { ...w, start: Number(s.toFixed(3)), end: Number(e.toFixed(3)) };
      });

    if (activeWords.length === 0) continue;
    out.push({
      ...seg,
      start: activeWords[0].start,
      end: Math.max(activeWords[0].start + 0.25, activeWords[activeWords.length - 1].end),
      words: activeWords,
    });
  }
  return out;
}

/**
 * Assigns heuristic speaker turns whenever pause gaps exceed `pauseThresholdSec`.
 */
export function assignSpeakersByPauses(
  segments: TranscriptSegment[],
  pauseThresholdSec = 1.45,
  speakerLabels: ReadonlyArray<string> = ['Speaker 1', 'Speaker 2', 'Speaker 3']
): TranscriptSegment[] {
  if (segments.length === 0) return [];
  let speakerIdx = 0;
  let prevEnd = segments[0].start;

  return segments.map((seg, i) => {
    if (i > 0 && seg.start - prevEnd >= pauseThresholdSec) {
      speakerIdx = (speakerIdx + 1) % Math.max(1, speakerLabels.length);
    }
    prevEnd = seg.end;
    const label = speakerLabels[speakerIdx] ?? `Speaker ${speakerIdx + 1}`;
    return {
      ...seg,
      speaker: label,
      words: seg.words.map((w) => ({ ...w, speaker: label })),
    };
  });
}

export function renameSpeaker(
  segments: TranscriptSegment[],
  oldName: string,
  newName: string
): TranscriptSegment[] {
  const cleanNew = newName.trim();
  if (!cleanNew) return segments;
  return segments.map((seg) => ({
    ...seg,
    speaker: seg.speaker === oldName ? cleanNew : seg.speaker,
    words: seg.words.map((w) => ({
      ...w,
      speaker: w.speaker === oldName ? cleanNew : w.speaker,
    })),
  }));
}

export function groupWordsIntoSegments(
  words: ReadonlyArray<TranscriptWord>,
  wordsPerCaption = 6,
  maxDurationSec = 3.8
): TranscriptSegment[] {
  if (words.length === 0) return [];
  const limitWords = Math.max(1, wordsPerCaption);
  const segs: TranscriptSegment[] = [];
  let bucket: TranscriptWord[] = [];

  const flush = () => {
    if (bucket.length === 0) return;
    const first = bucket[0];
    const last = bucket[bucket.length - 1];
    segs.push({
      id: `seg-${segs.length + 1}-${Math.round(first.start * 1000)}`,
      start: first.start,
      end: Math.max(first.start + 0.3, last.end),
      speaker: first.speaker,
      words: bucket,
    });
    bucket = [];
  };

  for (const w of words) {
    if (bucket.length > 0) {
      const prev = bucket[bucket.length - 1];
      const gap = w.start - prev.end;
      const span = w.end - bucket[0].start;
      const sentenceStop = /[.!?؟。،]$/.test(prev.text.trim());
      if (
        bucket.length >= limitWords ||
        gap > 0.7 ||
        span > maxDurationSec ||
        (sentenceStop && bucket.length >= 2)
      ) {
        flush();
      }
    }
    bucket.push(w);
  }
  flush();

  return segs;
}

export function splitSegmentAtWord(
  segments: TranscriptSegment[],
  segmentId: string,
  wordIndex: number
): TranscriptSegment[] {
  const idx = segments.findIndex((s) => s.id === segmentId);
  if (idx < 0) return segments;
  const target = segments[idx];
  if (wordIndex <= 0 || wordIndex >= target.words.length) return segments;

  const leftWords = target.words.slice(0, wordIndex);
  const rightWords = target.words.slice(wordIndex);

  const left: TranscriptSegment = {
    ...target,
    id: `${target.id}-a`,
    start: leftWords[0].start,
    end: leftWords[leftWords.length - 1].end,
    words: leftWords,
  };
  const right: TranscriptSegment = {
    ...target,
    id: `${target.id}-b`,
    start: rightWords[0].start,
    end: rightWords[rightWords.length - 1].end,
    words: rightWords,
  };

  return [...segments.slice(0, idx), left, right, ...segments.slice(idx + 1)];
}

export function mergeWithNextSegment(
  segments: TranscriptSegment[],
  segmentId: string
): TranscriptSegment[] {
  const idx = segments.findIndex((s) => s.id === segmentId);
  if (idx < 0 || idx >= segments.length - 1) return segments;
  const curr = segments[idx];
  const next = segments[idx + 1];
  const mergedWords = [...curr.words, ...next.words];
  const merged: TranscriptSegment = {
    ...curr,
    start: mergedWords[0]?.start ?? curr.start,
    end: mergedWords[mergedWords.length - 1]?.end ?? next.end,
    secondaryText: [curr.secondaryText, next.secondaryText].filter(Boolean).join(' ') || undefined,
    words: mergedWords,
  };
  return [...segments.slice(0, idx), merged, ...segments.slice(idx + 2)];
}

/**
 * Merges secondary-language caption cues into primary segments by largest time overlap
 * to power dual-language stacked captions and bilingual SRT/VTT/ASS exports.
 */
export function mergeBilingualSegments(
  primary: TranscriptSegment[],
  secondaryCues: ReadonlyArray<{ start: number; end: number; text: string }>
): TranscriptSegment[] {
  if (secondaryCues.length === 0) return primary;
  return primary.map((seg) => {
    const overlapping = secondaryCues.filter((c) => c.end > seg.start + 0.05 && c.start < seg.end - 0.05);
    if (overlapping.length === 0) return seg;
    const combined = overlapping
      .map((c) => c.text.trim())
      .filter(Boolean)
      .join(' ')
      .trim();
    return {
      ...seg,
      secondaryText: combined || undefined,
    };
  });
}

const EMOJI_RULES: Array<[RegExp, string]> = [
  [/\b(money|revenue|profit|price|dollar|sales)\b|مال|أرباح|دخل|مبيعات|دولار/i, '💰'],
  [/\b(growth|scale|chart|increase|boost|viral)\b|نمو|تطور|انتشار|زيادة|قمة/i, '🚀'],
  [/\b(ai|robot|tech|code|software|app)\b|ذكاء|تقنية|تطبيق|برمجة/i, '🤖'],
  [/\b(video|camera|podcast|studio|mic|audio)\b|فيديو|بودكاست|صوت|استوديو/i, '🎙️'],
  [/\b(idea|tip|secret|hack|learn|guide)\b|فكرة|نصيحة|سر|شرح|دليل/i, '💡'],
  [/\b(warning|mistake|stop|danger|never)\b|تحذير|خطأ|توقف|مشكلة/i, '⚠️'],
  [/\b(win|best|top|love|amazing|great)\b|أفضل|رائع|نجاح|ممتاز/i, '🔥'],
  [/\b(time|fast|quick|seconds|minute)\b|وقت|سريع|ثانية|دقيقة/i, '⏱️'],
];

export function applyAutoEmoji(segments: TranscriptSegment[]): TranscriptSegment[] {
  return segments.map((seg) => ({
    ...seg,
    words: seg.words.map((w) => {
      for (const [pattern, emoji] of EMOJI_RULES) {
        if (pattern.test(w.text)) {
          return { ...w, emoji };
        }
      }
      return { ...w, emoji: undefined };
    }),
  }));
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'have', 'your', 'about', 'into', 'are', 'was',
  'will', 'you', 'our', 'can', 'not', 'but', 'all', 'one', 'just', 'very', 'more', 'when', 'how',
  'في', 'من', 'على', 'إلى', 'عن', 'أن', 'هذا', 'هذه', 'التي', 'الذي', 'مع', 'كان', 'كل', 'كما',
  'أو', 'ثم', 'بين', 'حتى', 'ما', 'لا', 'هو', 'هي', 'نحن', 'أنت', 'بعد', 'قبل', 'هنا', 'ذلك',
]);

function extractWordTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
}

/**
 * Computes TF-IDF keyword-rich chapters aligned with natural pause boundaries.
 */
export function generateAutoChapters(
  segments: ReadonlyArray<TranscriptSegment>,
  totalDurationSec: number
): ChapterItem[] {
  const active = getExportSegments(segments);
  if (active.length === 0) return [];

  const targetCount = Math.min(8, Math.max(2, Math.round(totalDurationSec / 25) || 3));
  const segPerChapter = Math.max(1, Math.ceil(active.length / targetCount));
  const docFreq = new Map<string, number>();

  const buckets: TranscriptSegment[][] = [];
  for (let i = 0; i < active.length; i += segPerChapter) {
    const slice = active.slice(i, i + segPerChapter);
    buckets.push(slice);
    const seen = new Set<string>();
    for (const seg of slice) {
      for (const w of extractWordTokens(seg.words.map((x) => x.text).join(' '))) {
        if (!seen.has(w)) {
          seen.add(w);
          docFreq.set(w, (docFreq.get(w) ?? 0) + 1);
        }
      }
    }
  }

  return buckets.map((slice, idx) => {
    const tf = new Map<string, number>();
    for (const seg of slice) {
      for (const w of extractWordTokens(seg.words.map((x) => x.text).join(' '))) {
        tf.set(w, (tf.get(w) ?? 0) + 1);
      }
    }

    const scored = [...tf.entries()]
      .map(([word, count]) => {
        const df = docFreq.get(word) ?? 1;
        const idf = Math.log(1 + buckets.length / df);
        return { word, score: count * idf };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((item) => item.word);

    const firstSentence = slice[0].words
      .slice(0, 5)
      .map((w) => w.text)
      .join(' ')
      .replace(/[.,!?؟،]+$/, '');

    return {
      id: `chap-${idx + 1}`,
      title: scored.length > 0 ? `${firstSentence} — ${scored.slice(0, 2).join(' · ')}` : firstSentence,
      start: slice[0].start,
      end: slice[slice.length - 1].end,
      keywords: scored,
    };
  });
}

export function generateExtractiveSummary(
  segments: ReadonlyArray<TranscriptSegment>,
  maxBullets = 5
): string[] {
  const active = getExportSegments(segments);
  if (active.length === 0) return [];

  const termFreq = new Map<string, number>();
  for (const seg of active) {
    for (const tok of extractWordTokens(seg.words.map((w) => w.text).join(' '))) {
      termFreq.set(tok, (termFreq.get(tok) ?? 0) + 1);
    }
  }

  const scored = active.map((seg, idx) => {
    const text = seg.words.map((w) => w.text).join(' ');
    const tokens = extractWordTokens(text);
    const score = tokens.reduce((acc, tok) => acc + (termFreq.get(tok) ?? 0), 0) / Math.max(1, Math.sqrt(tokens.length));
    return { idx, text, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxBullets)
    .sort((a, b) => a.idx - b.idx)
    .map((s) => s.text);
}

export function extractHashtagsAndKeywords(
  segments: ReadonlyArray<TranscriptSegment>,
  limit = 8
): string[] {
  const active = getExportSegments(segments);
  const freq = new Map<string, number>();
  for (const seg of active) {
    for (const tok of extractWordTokens(seg.words.map((w) => w.text).join(' '))) {
      freq.set(tok, (freq.get(tok) ?? 0) + 1);
    }
  }
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([word]) => `#${word}`);
}

/**
 * Heuristic "Suggested Viral Moments" detector (15s–60s windows).
 * Combines speaking cadence (words/sec), questions/numbers/hook keywords, and audio energy.
 */
export function detectViralMoments(
  segments: ReadonlyArray<TranscriptSegment>,
  pcm16k?: Float32Array,
  sampleRate = 16000
): ViralMoment[] {
  const active = getExportSegments(segments);
  if (active.length === 0) return [];

  const hookPattern = /[?؟]|(\b\d+\b)|[٠-٩]+|secret|mistake|how to|why|best|top|أهم|أفضل|كيف|لماذا|سر|خطأ|نصيحة/i;
  const candidates: ViralMoment[] = [];

  for (let i = 0; i < active.length; i++) {
    const start = active[i].start;
    let end = active[i].end;
    const collected: TranscriptSegment[] = [active[i]];
    let j = i + 1;

    while (j < active.length && active[j].end - start <= 45) {
      collected.push(active[j]);
      end = active[j].end;
      j++;
    }

    const dur = Math.max(0.5, end - start);
    if (active[active.length - 1].end >= 15 && dur < 10) continue;

    const allWords = collected.flatMap((s) => s.words);
    const text = allWords.map((w) => w.text).join(' ');
    const wps = allWords.length / dur;
    const hookMatches = (text.match(new RegExp(hookPattern.source, 'gi')) ?? []).length;

    let audioEnergyBoost = 0;
    if (pcm16k && pcm16k.length > 0) {
      const sIdx = Math.max(0, Math.floor(start * sampleRate));
      const eIdx = Math.min(pcm16k.length, Math.ceil(end * sampleRate));
      let sumSq = 0;
      const step = Math.max(1, Math.floor((eIdx - sIdx) / 1500));
      let count = 0;
      for (let k = sIdx; k < eIdx; k += step) {
        sumSq += pcm16k[k] * pcm16k[k];
        count++;
      }
      const rms = Math.sqrt(sumSq / Math.max(1, count));
      audioEnergyBoost = Math.min(25, rms * 180);
    }

    const cadenceScore = Math.min(40, wps * 14);
    const hookScore = Math.min(35, hookMatches * 14);
    const totalScore = Math.min(99, Math.round(cadenceScore + hookScore + audioEnergyBoost));

    const reasons: string[] = [];
    if (wps >= 2.2) reasons.push('High speaking energy');
    if (hookMatches > 0) reasons.push('Questions / numbers / hooks');
    if (audioEnergyBoost >= 10) reasons.push('Strong vocal dynamics');
    if (reasons.length === 0) reasons.push('Cohesive self-contained clip');

    candidates.push({
      id: `clip-${i + 1}`,
      title: allWords.slice(0, 6).map((w) => w.text).join(' '),
      start: Number(start.toFixed(2)),
      end: Number(end.toFixed(2)),
      score: totalScore,
      reasons,
      transcriptExcerpt: text.slice(0, 140),
    });
  }

  // Deduplicate overlapping top moments
  const sorted = candidates.sort((a, b) => b.score - a.score);
  const picked: ViralMoment[] = [];
  for (const cand of sorted) {
    const overlaps = picked.some((p) => cand.start < p.end - 4 && cand.end > p.start + 4);
    if (!overlaps) {
      picked.push(cand);
      if (picked.length >= 4) break;
    }
  }
  return picked;
}

function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

function pad3(n: number): string {
  return String(Math.floor(n)).padStart(3, '0');
}

export function formatSrtTime(sec: number): string {
  const safe = Math.max(0, sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000) % 1000;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)},${pad3(ms)}`;
}

export function formatVttTime(sec: number): string {
  return formatSrtTime(sec).replace(',', '.');
}

export function formatAssTime(sec: number): string {
  const safe = Math.max(0, sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.min(99, Math.round((safe - Math.floor(safe)) * 100));
  return `${h}:${pad2(m)}:${pad2(s)}.${pad2(cs)}`;
}

export function formatLrcTime(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.min(99, Math.round((safe - Math.floor(safe)) * 100));
  return `${pad2(m)}:${pad2(s)}.${pad2(cs)}`;
}

function formatSegmentDisplayText(seg: TranscriptSegment, includeSpeaker = false): string {
  const text = seg.words
    .map((w) => (w.emoji ? `${w.emoji} ${w.text}` : w.text))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  const withSpeaker = includeSpeaker && seg.speaker ? `[${seg.speaker}] ${text}` : text;
  const rlmWrapped = containsRtlScript(withSpeaker) ? `\u200F${withSpeaker}` : withSpeaker;
  if (seg.secondaryText?.trim()) {
    const secRtl = containsRtlScript(seg.secondaryText)
      ? `\u200F${seg.secondaryText.trim()}`
      : seg.secondaryText.trim();
    return `${rlmWrapped}\n${secRtl}`;
  }
  return rlmWrapped;
}

export function exportTranscriptToSrt(
  segments: ReadonlyArray<TranscriptSegment>,
  includeSpeakers = false
): string {
  return segments
    .map((seg, idx) => {
      const text = formatSegmentDisplayText(seg, includeSpeakers);
      return `${idx + 1}\n${formatSrtTime(seg.start)} --> ${formatSrtTime(seg.end)}\n${text}`;
    })
    .join('\n\n')
    .concat(segments.length > 0 ? '\n' : '');
}

export function exportTranscriptToVtt(
  segments: ReadonlyArray<TranscriptSegment>,
  includeSpeakers = false
): string {
  const body = segments
    .map((seg, idx) => {
      const baseText = seg.words.map((w) => w.text).join(' ').trim();
      const speakerTag = includeSpeakers && seg.speaker ? `<v ${seg.speaker}>` : '';
      const line1 = containsRtlScript(baseText) ? `\u200F${speakerTag}${baseText}` : `${speakerTag}${baseText}`;
      const lines = seg.secondaryText?.trim() ? `${line1}\n${seg.secondaryText.trim()}` : line1;
      return `${idx + 1}\n${formatVttTime(seg.start)} --> ${formatVttTime(seg.end)}\n${lines}`;
    })
    .join('\n\n');

  return `WEBVTT\n\n${body}${body ? '\n' : ''}`;
}

function hexToAssBgr(hex: string, alpha = 0): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, 'F').slice(0, 6);
  const r = full.slice(0, 2).toUpperCase();
  const g = full.slice(2, 4).toUpperCase();
  const b = full.slice(4, 6).toUpperCase();
  const a = Math.max(0, Math.min(255, alpha)).toString(16).padStart(2, '0').toUpperCase();
  return `&H${a}${b}${g}${r}`;
}

export function exportTranscriptToAss(
  segments: ReadonlyArray<TranscriptSegment>,
  style: CaptionStyleConfig,
  title = 'AI Caption Studio'
): string {
  const primaryBgr = hexToAssBgr(style.textColor, 0);
  const highlightBgr = hexToAssBgr(style.highlightColor, 0);
  const outlineBgr = hexToAssBgr(style.strokeColor, 0);
  const bgAlpha = Math.round((1 - style.bgOpacity) * 255);
  const backBgr = hexToAssBgr(style.bgColor, bgAlpha);
  const fontName = style.fontFamily.split(',')[0].replace(/['"]/g, '').trim() || 'Cairo';
  const alignment = style.positionYPercent < 30 ? 8 : style.positionYPercent < 62 ? 5 : 2;

  const header = `[Script Info]
Title: ${title}
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,${fontName},${Math.round(style.fontSizePx * 1.15)},${highlightBgr},${primaryBgr},${outlineBgr},${backBgr},-1,0,0,0,100,100,0,0,1,${style.strokeWidthPx},2,${alignment},48,48,96,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text`;

  const events = segments.map((seg) => {
    const karaokeTokens = seg.words
      .map((w) => {
        const durCs = Math.max(8, Math.round((w.end - w.start) * 100));
        return `{\\k${durCs}}${w.text}`;
      })
      .join(' ');
    const safeRtl = containsRtlScript(karaokeTokens) ? `\u200F${karaokeTokens}` : karaokeTokens;
    const secondary = seg.secondaryText?.trim() ? `\\N${seg.secondaryText.trim()}` : '';
    const speaker = seg.speaker ?? '';
    return `Dialogue: 0,${formatAssTime(seg.start)},${formatAssTime(seg.end)},Default,${speaker},0,0,0,,${safeRtl}${secondary}`;
  });

  return `${header}\n${events.join('\n')}\n`;
}

export function exportTranscriptToLrc(
  segments: ReadonlyArray<TranscriptSegment>,
  enhancedWordTags = true
): string {
  return segments
    .map((seg) => {
      const lineHead = `[${formatLrcTime(seg.start)}]`;
      if (!enhancedWordTags) {
        return `${lineHead} ${seg.words.map((w) => w.text).join(' ')}`;
      }
      const tokens = seg.words.map((w) => `<${formatLrcTime(w.start)}>${w.text}`).join(' ');
      return `${lineHead} ${tokens}`;
    })
    .join('\n')
    .concat('\n');
}

export function exportTranscriptToTxt(
  segments: ReadonlyArray<TranscriptSegment>,
  includeTimestamps = false
): string {
  return segments
    .map((seg) => {
      const body = seg.words.map((w) => w.text).join(' ');
      const prefix = [
        includeTimestamps ? `[${formatVttTime(seg.start).slice(0, 8)}]` : '',
        seg.speaker ? `${seg.speaker}:` : '',
      ]
        .filter(Boolean)
        .join(' ');
      const mainLine = prefix ? `${prefix} ${body}` : body;
      return seg.secondaryText?.trim() ? `${mainLine}\n${seg.secondaryText.trim()}` : mainLine;
    })
    .join('\n\n')
    .concat('\n');
}

export function exportTranscriptToMarkdown(
  segments: ReadonlyArray<TranscriptSegment>,
  chapters: ReadonlyArray<ChapterItem> = [],
  summary: ReadonlyArray<string> = [],
  title = 'Transcript'
): string {
  const parts: string[] = [`# ${title}`];
  if (summary.length > 0) {
    parts.push('## Summary', ...summary.map((s) => `- ${s}`));
  }
  if (chapters.length > 0) {
    parts.push(
      '## Chapters',
      ...chapters.map((c) => `- **${formatVttTime(c.start).slice(0, 8)}** — ${c.title}`)
    );
  }
  parts.push(
    '## Transcript',
    ...segments.map((seg) => {
      const text = seg.words.map((w) => w.text).join(' ');
      const spk = seg.speaker ? `**${seg.speaker}:** ` : '';
      return `- \`${formatVttTime(seg.start).slice(0, 8)}\` ${spk}${text}`;
    })
  );
  return `${parts.join('\n\n')}\n`;
}

function escapeCsvCell(value: string): string {
  const str = value ?? '';
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTranscriptToCsv(segments: ReadonlyArray<TranscriptSegment>): string {
  const header = 'index,start_sec,end_sec,speaker,text,secondary_text,avg_confidence';
  const rows = segments.map((seg, i) => {
    const text = seg.words.map((w) => w.text).join(' ');
    const avgConf =
      seg.words.reduce((acc, w) => acc + w.confidence, 0) / Math.max(1, seg.words.length);
    return [
      String(i + 1),
      seg.start.toFixed(3),
      seg.end.toFixed(3),
      escapeCsvCell(seg.speaker ?? ''),
      escapeCsvCell(text),
      escapeCsvCell(seg.secondaryText ?? ''),
      avgConf.toFixed(2),
    ].join(',');
  });
  return `${header}\n${rows.join('\n')}\n`;
}

function secondsToSmpte(sec: number, fps = 30): string {
  const totalFrames = Math.max(0, Math.round(sec * fps));
  const ff = totalFrames % fps;
  const totalSecs = Math.floor(totalFrames / fps);
  const ss = totalSecs % 60;
  const mm = Math.floor(totalSecs / 60) % 60;
  const hh = Math.floor(totalSecs / 3600);
  return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}:${pad2(ff)}`;
}

/**
 * Exports a CMX 3600 Edit Decision List (EDL) representing non-destructive cuts.
 */
export function exportCutListToEdl(
  totalDurationSec: number,
  cutRanges: ReadonlyArray<CutRange>,
  title = 'AI_CAPTION_STUDIO',
  fps = 30
): string {
  const kept = computeKeptIntervals(totalDurationSec, cutRanges);
  const safeTitle = title.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 32) || 'CAPTION_EDIT';
  const lines = [`TITLE: ${safeTitle}`, 'FCM: NON-DROP FRAME', ''];

  kept.forEach((k, idx) => {
    const editNum = String(idx + 1).padStart(3, '0');
    const srcIn = secondsToSmpte(k.sourceStart, fps);
    const srcOut = secondsToSmpte(k.sourceEnd, fps);
    const recIn = secondsToSmpte(k.editedStart, fps);
    const recOut = secondsToSmpte(k.editedEnd, fps);
    lines.push(`${editNum}  001      AA/V  C        ${srcIn} ${srcOut} ${recIn} ${recOut}`);
  });

  return `${lines.join('\n')}\n`;
}

export function exportProjectToJson(project: CaptionProjectDocument): string {
  return JSON.stringify(project, null, 2);
}

export function parseProjectJson(raw: string): CaptionProjectDocument {
  const parsed = JSON.parse(raw) as Partial<CaptionProjectDocument>;
  if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.segments)) {
    throw new Error('Invalid AI Caption Studio project JSON (expected schemaVersion: 1).');
  }
  return parsed as CaptionProjectDocument;
}

export async function exportTranscriptToDocxBlob(
  segments: ReadonlyArray<TranscriptSegment>,
  chapters: ReadonlyArray<ChapterItem>,
  title: string,
  rtl?: boolean
): Promise<Blob> {
  const lines: string[] = [];
  if (chapters.length > 0) {
    lines.push(rtl ? 'الفصول:' : 'Chapters:');
    for (const c of chapters) {
      lines.push(`• [${formatVttTime(c.start).slice(0, 8)}] ${c.title}`);
    }
    lines.push('');
  }
  for (const seg of segments) {
    const time = formatVttTime(seg.start).slice(0, 8);
    const speaker = seg.speaker ? `${seg.speaker} — ` : '';
    const text = seg.words.map((w) => w.text).join(' ');
    lines.push(`[${time}] ${speaker}${text}`);
    if (seg.secondaryText?.trim()) {
      lines.push(seg.secondaryText.trim());
    }
  }
  const body = lines.join('\n');
  return buildDocxBlobFromText(body, {
    title: title || 'AI Caption Studio Transcript',
    rtl: rtl ?? containsRtlScript(body),
  });
}

/**
 * Generates an instant bilingual Arabic + English sample transcript matching `buildSampleDemoWavFile`.
 */
export function buildSampleDemoSegments(): TranscriptSegment[] {
  const entries: Array<{
    speaker: string;
    words: Array<[string, number, number]>;
    secondary?: string;
  }> = [
    {
      speaker: 'Host (Tariq)',
      secondary: 'Welcome to AI Caption Studio — 100% private in your browser.',
      words: [
        ['مرحباً', 0.25, 0.72],
        ['بكم', 0.74, 1.05],
        ['في', 1.07, 1.25],
        ['استوديو', 1.27, 1.82],
        ['الترجمة', 1.85, 2.38],
        ['الاحترافية', 2.4, 3.02],
        ['يعني', 3.06, 3.45],
        ['مباشرة', 3.48, 4.18],
      ],
    },
    {
      speaker: 'Guest (Sarah)',
      secondary: 'All audio stays on your device with WebGPU and WebCodecs.',
      words: [
        ['Every', 5.4, 5.78],
        ['creator', 5.8, 6.22],
        ['can', 6.24, 6.46],
        ['remove', 6.48, 6.9],
        ['um', 6.92, 7.18],
        ['silences', 7.2, 7.72],
        ['and', 7.74, 7.95],
        ['export', 7.97, 8.46],
        ['1080p', 8.48, 9.08],
      ],
    },
    {
      speaker: 'Host (Tariq)',
      secondary: 'Try switching presets, Arabic RTL fonts, and cutting pauses!',
      words: [
        ['جرّب', 10.3, 10.76],
        ['تغيير', 10.78, 11.24],
        ['القوالب', 11.26, 11.82],
        ['وحذف', 11.84, 12.25],
        ['الصمت', 12.27, 12.82],
        ['وتصدير', 12.85, 13.3],
        ['SRT', 13.32, 13.68],
      ],
    },
  ];

  return entries.map((entry, sIdx) => ({
    id: `demo-seg-${sIdx + 1}`,
    start: entry.words[0][1],
    end: entry.words[entry.words.length - 1][2],
    speaker: entry.speaker,
    secondaryText: entry.secondary,
    words: entry.words.map(([text, start, end], wIdx) => ({
      id: `demo-w-${sIdx + 1}-${wIdx + 1}`,
      text,
      start,
      end,
      confidence: 0.96,
      speaker: entry.speaker,
    })),
  }));
}

/**
 * Parses SRT or VTT text back into secondary-language cues for bilingual caption stacking.
 */
export function parseSubtitleTextToCues(raw: string): Array<{ start: number; end: number; text: string }> {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/^WEBVTT[^\n]*\n+/, '');
  const blocks = normalized.split(/\n{2,}/).filter((b) => b.trim());
  const cues: Array<{ start: number; end: number; text: string }> = [];

  const toSec = (ts: string): number => {
    const clean = ts.trim().replace(',', '.');
    const parts = clean.split(':').map(Number);
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return 0;
  };

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const tsIdx = lines.findIndex((l) => l.includes('-->'));
    if (tsIdx < 0) continue;
    const [sStr, eStr] = lines[tsIdx].split('-->').map((p) => p.trim().split(/\s+/)[0]);
    const text = lines.slice(tsIdx + 1).join(' ').trim();
    if (!text) continue;
    cues.push({ start: toSec(sStr), end: toSec(eStr), text });
  }
  return cues;
}
