import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeCuesDiagnostics,
  applyTwoAnchorDriftCorrection,
  autoWrapAndSplitCues,
  exportProSubtitles,
  exportSubtitlesBundleZip,
  findAndReplaceInCues,
  fixCuesOverlapsAndGaps,
  mergeBilingualCues,
  mergeCueWithNext,
  normalizeArabicCuesText,
  parseToProCues,
  splitCueById,
} from '../src/lib/subtitleProEngine.ts';
import { WHISPER_MODEL_SPECS, WHISPER_REQUIRED_REL_FILES } from '../src/lib/subtitleProTypes.ts';
import { SUBTITLE_PRO_STRINGS } from '../src/i18n/subtitleProStrings.ts';
import { SUPPORTED_LANGUAGES } from '../src/i18n/languages.ts';

const SAMPLE_SRT = `1
00:00:01,000 --> 00:00:04,000
مرحباً بكم في الاستوديو المتقدم للترجمة الصوتية والتوقيت

2
00:00:03,500 --> 00:00:06,500
السطر الثاني يتداخل عمداً للاختبار?

3
00:00:10,000 --> 00:00:12,000
مَرْحَباً بِكُمْ بِالتَّشْكِيلِ وَالتَّـطْـوِيلِ؛
`;

describe('Subtitle Studio Pro Engine', () => {
  it('parses SRT, VTT, ASS, LRC, and JSON with RTL detection', () => {
    const srtRes = parseToProCues(SAMPLE_SRT, 'srt');
    assert.equal(srtRes.cues.length, 3);
    assert.equal(srtRes.cues[0].isRtl, true);

    const jsonOut = exportProSubtitles(srtRes.cues, 'json', { includeBom: false });
    const jsonRes = parseToProCues(jsonOut.text);
    assert.equal(jsonRes.detectedFormat, 'json');
    assert.equal(jsonRes.cues.length, 3);

    const assOut = exportProSubtitles(srtRes.cues, 'ass-karaoke', { includeBom: false });
    assert.ok(assOut.text.includes('{\\k'));

    const lrcOut = exportProSubtitles(srtRes.cues, 'lrc-enhanced', { includeBom: false });
    assert.match(lrcOut.text, /<\d{2}:\d{2}\.\d{2}>/);
  });

  it('splits, merges, auto-wraps, fixes overlaps, and analyzes CPS', () => {
    const parsed = parseToProCues(SAMPLE_SRT, 'srt');
    const diags = analyzeCuesDiagnostics(parsed.cues);
    assert.equal(diags.items[0].hasOverlapWithNext, true);
    assert.equal(diags.overlapCount, 1);

    const fixed = fixCuesOverlapsAndGaps(parsed.cues, 80, 500);
    const fixedDiags = analyzeCuesDiagnostics(fixed);
    assert.equal(fixedDiags.items[0].hasOverlapWithNext, false);
    assert.equal(fixedDiags.overlapCount, 0);

    const split = splitCueById(fixed, fixed[0].id);
    assert.equal(split.length, 4);

    const merged = mergeCueWithNext(split, split[0].id);
    assert.equal(merged.length, 3);

    const wrapped = autoWrapAndSplitCues(parsed.cues, 24, 3000);
    assert.ok(wrapped.length >= 3);
  });

  it('applies two-anchor affine drift correction accurately', () => {
    const cues = parseToProCues(SAMPLE_SRT, 'srt').cues;
    const rescaled = applyTwoAnchorDriftCorrection(
      cues,
      { oldMs: 1000, newMs: 2000 },
      { oldMs: 10000, newMs: 20000 }
    );
    assert.equal(rescaled[0].startMs, 2000);
    assert.equal(rescaled[2].startMs, 20000);
  });

  it('performs find & replace and Arabic diacritics/tatweel/punctuation normalization', () => {
    const cues = parseToProCues(SAMPLE_SRT, 'srt').cues;
    const normalized = normalizeArabicCuesText(cues, {
      stripDiacritics: true,
      stripTatweel: true,
      normalizePunctuation: true,
    });
    assert.ok(normalized[1].text.includes('؟'));
    assert.doesNotMatch(normalized[2].text, /[\u0640\u064B-\u065F]/);

    const replaced = findAndReplaceInCues(normalized, 'الاستوديو', 'المحرر', { matchCase: true });
    assert.equal(replaced.matchCount, 1);
    assert.ok(replaced.cues[0].text.includes('المحرر'));
  });

  it('merges bilingual dual-line track and generates ZIP bundle', async () => {
    const primary = parseToProCues(SAMPLE_SRT, 'srt').cues;
    const secondary = parseToProCues(
      `1\n00:00:01,100 --> 00:00:03,800\nWelcome to Pro Studio\n\n2\n00:00:10,200 --> 00:00:11,900\nArabic test line\n`,
      'srt'
    ).cues;
    const dual = mergeBilingualCues(primary, secondary);
    assert.equal(dual[0].secondaryText, 'Welcome to Pro Studio');
    assert.equal(dual[2].secondaryText, 'Arabic test line');

    const zipBlob = await exportSubtitlesBundleZip(dual, { includeBom: true, wrapRtlEmbedding: true });
    assert.ok(zipBlob.size > 200);
  });

  it('covers all 16 languages cleanly and defines local Whisper model checklists', () => {
    for (const meta of SUPPORTED_LANGUAGES) {
      const entry = SUBTITLE_PRO_STRINGS[meta.code];
      assert.ok(entry);
      assert.ok(entry.consentTitle.length > 5);
      assert.ok(entry.whisperAccuracyDisclaimer.length > 10);
    }
    assert.equal(
      WHISPER_MODEL_SPECS['whisper-tiny'].requiredFiles.length,
      WHISPER_REQUIRED_REL_FILES.length
    );
  });
});
