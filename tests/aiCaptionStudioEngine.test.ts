import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildOverlappingChunks,
  buildSampleDemoWavFile,
  detectSilenceRanges,
  detectSpeechRegionsVad,
  resampleTo16kMono,
  stitchTranscriptChunks,
} from '../src/tools/ai-caption-studio/audioPipeline.ts';
import { CAPTION_STYLE_PRESETS, getPresetById } from '../src/tools/ai-caption-studio/captionStylesCatalog.ts';
import {
  applyGlossaryTerms,
  applyNumeralsToSegments,
  assignSpeakersByPauses,
  buildCutList,
  buildSampleDemoSegments,
  computeTimelineDurationWithCuts,
  detectViralMoments,
  exportCutListToEdl,
  exportTranscriptToAss,
  exportTranscriptToCsv,
  exportTranscriptToDocxBlob,
  exportTranscriptToSrt,
  exportTranscriptToVtt,
  generateAutoChapters,
  generateExtractiveSummary,
  getExportSegments,
  markFillerWordsAsDeleted,
  mergeBilingualSegments,
} from '../src/tools/ai-caption-studio/transcriptEngine.ts';
import { AI_CAPTION_STUDIO_SEO } from '../src/i18n/aiCaptionStudioStrings.ts';
import type { Language } from '../src/types/tools.ts';

test('resampling, VAD speech regions, silence detection, and sample demo WAV', () => {
  const sampleRate = 48000;
  const stereoL = new Float32Array(sampleRate * 4);
  const stereoR = new Float32Array(sampleRate * 4);
  for (let i = sampleRate * 0.5; i < sampleRate * 2.0; i++) {
    const val = 0.25 * Math.sin((2 * Math.PI * 220 * i) / sampleRate);
    stereoL[i] = val;
    stereoR[i] = val;
  }

  const mono16k = resampleTo16kMono([stereoL, stereoR], sampleRate);
  assert.equal(mono16k.length, 64000);

  const regions = detectSpeechRegionsVad(mono16k, 16000);
  assert.ok(regions.length >= 1, 'Expected at least 1 VAD speech region');
  assert.ok(regions[0].startSec < 0.7);
  assert.ok(regions[0].endSec > 1.8);

  const silences = detectSilenceRanges(mono16k, 16000, -35, 450);
  assert.ok(silences.length >= 1, 'Expected silence range after 2.0s');

  const wavFile = buildSampleDemoWavFile(14);
  assert.equal(wavFile.type, 'audio/wav');
  assert.ok(wavFile.size > 400000);
});

test('30s chunking and overlap transcript word stitching deduplicate boundary tokens', () => {
  const pcm = new Float32Array(16000 * 65);
  pcm.fill(0.1);
  const chunks = buildOverlappingChunks(pcm, 16000, [{ startSec: 0, endSec: 65, avgEnergy: 0.1, isSpeech: true }], 30, 4);
  assert.ok(chunks.length >= 2);

  const stitched = stitchTranscriptChunks([
    {
      keepStartSec: 0,
      keepEndSec: 28,
      words: [
        { id: '1', text: 'مرحباً', start: 26.5, end: 27.1, confidence: 0.9 },
        { id: '2', text: 'بكم', start: 27.2, end: 27.8, confidence: 0.9 },
      ],
    },
    {
      keepStartSec: 27.5,
      keepEndSec: 55,
      words: [
        { id: '3', text: 'بكم', start: 27.25, end: 27.82, confidence: 0.9 },
        { id: '4', text: 'اليوم', start: 28.0, end: 28.6, confidence: 0.9 },
      ],
    },
  ]);

  assert.deepEqual(
    stitched.map((w) => w.text),
    ['مرحباً', 'بكم', 'اليوم']
  );
});

test('non-destructive cuts, Arabic/English filler removal, numerals, and glossary', () => {
  const demo = buildSampleDemoSegments();
  const { segments: withFillerCuts, removedCount } = markFillerWordsAsDeleted(demo, 'auto');
  assert.equal(removedCount, 2); // 'يعني' and 'um'

  const cuts = buildCutList(withFillerCuts, [{ id: 's1', start: 4.3, end: 5.2, reason: 'silence' }]);
  assert.equal(cuts.length, 3);

  const editedDuration = computeTimelineDurationWithCuts(14, cuts);
  assert.ok(editedDuration < 14 && editedDuration > 11);

  const remapped = getExportSegments(withFillerCuts, cuts, 14, true);
  const allTexts = remapped.flatMap((s) => s.words.map((w) => w.text));
  assert.ok(!allTexts.includes('يعني'));
  assert.ok(!allTexts.includes('um'));

  const arabicNum = applyNumeralsToSegments(demo, 'arabic-indic');
  assert.ok(arabicNum[1].words.some((w) => w.text.includes('١٠٨٠')));

  const gloss = applyGlossaryTerms(demo, ['SRT']);
  assert.ok(gloss[2].words.some((w) => w.glossaryMatched));
});

test('exports SRT, VTT, ASS karaoke RTL, CSV, EDL, and RTL DOCX cleanly', async () => {
  const demo = assignSpeakersByPauses(buildSampleDemoSegments(), 1.0);
  const preset = getPresetById('ar-gulf-royal-gold').config;

  const srt = exportTranscriptToSrt(demo, true);
  assert.ok(srt.includes('-->'));
  assert.ok(srt.includes('\u200F')); // RLM mark for Arabic lines

  const vtt = exportTranscriptToVtt(demo, true);
  assert.ok(vtt.startsWith('WEBVTT'));

  const ass = exportTranscriptToAss(demo, preset, 'Demo');
  assert.ok(ass.includes('[V4+ Styles]') && ass.includes('{\\k'));

  const csv = exportTranscriptToCsv(demo);
  assert.ok(csv.startsWith('index,start_sec,end_sec,speaker,text,secondary_text,avg_confidence'));

  const edl = exportCutListToEdl(14, [{ id: 'c1', start: 4.3, end: 5.2, reason: 'silence' }]);
  assert.ok(edl.includes('TITLE:') && edl.includes('AA/V  C'));

  const docxBlob = await exportTranscriptToDocxBlob(demo, generateAutoChapters(demo, 14), 'Arabic Deck', true);
  assert.ok(docxBlob.size > 500);
});

test('chapters, summary, viral moments, bilingual merge, and 36 presets coverage', () => {
  const demo = buildSampleDemoSegments();
  const chapters = generateAutoChapters(demo, 14);
  assert.ok(chapters.length >= 2);

  const summary = generateExtractiveSummary(demo, 2);
  assert.equal(summary.length, 2);

  const viral = detectViralMoments(demo);
  assert.ok(viral.length >= 1 && viral[0].score > 0);

  const bilingual = mergeBilingualSegments(demo, [{ start: 0.3, end: 4.0, text: 'Hello world' }]);
  assert.equal(bilingual[0].secondaryText, 'Hello world');

  assert.equal(CAPTION_STYLE_PRESETS.length, 36);
  const kinds = new Set(CAPTION_STYLE_PRESETS.map((p) => p.config.animationKind));
  assert.equal(kinds.size, 12);
});

test('16-language SEO metadata and mandatory 6 FAQs exist', () => {
  const allLangs: Language[] = [
    'ar', 'en', 'es', 'fr', 'de', 'pt', 'it', 'ru', 'zh', 'ja', 'ko', 'hi', 'bn', 'tr', 'id', 'ur',
  ];
  for (const l of allLangs) {
    const entry = AI_CAPTION_STUDIO_SEO[l];
    assert.ok(entry, `Missing SEO entry for ${l}`);
    assert.equal(entry.faqs.length, 6, `Expected 6 FAQs for ${l}`);
  }
  assert.ok(AI_CAPTION_STUDIO_SEO.en.metaDescription.length >= 145 && AI_CAPTION_STUDIO_SEO.en.metaDescription.length <= 165);
  assert.ok(AI_CAPTION_STUDIO_SEO.ar.metaDescription.length >= 145 && AI_CAPTION_STUDIO_SEO.ar.metaDescription.length <= 165);
});
