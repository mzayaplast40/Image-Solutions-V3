import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUDIOGRAM_STYLE_PRESETS,
  DEFAULT_AUDIOGRAM_SETTINGS,
  applyAudiogramPreset,
  buildDemoSynthSamples,
  buildSrtFromTapTimestamps,
  computeDeterministicSpectrumFrame,
  extractWaveformPeaks,
  isRtlCaptionText,
  parseCaptionsInput,
  resolveAudiogramDimensions,
} from '../src/lib/audiogramStudio/audiogramDspAndCaptions.ts';
import { AUDIOGRAM_STUDIO_STRINGS } from '../src/i18n/audiogramStudioStrings.ts';

test('buildDemoSynthSamples & extractWaveformPeaks produce normalized PCM and peaks', () => {
  const pcm = buildDemoSynthSamples(4, 48000);
  assert.equal(pcm.length, 4 * 48000);
  let maxAbs = 0;
  for (let i = 0; i < pcm.length; i++) {
    const a = Math.abs(pcm[i]);
    if (a > maxAbs) maxAbs = a;
  }
  assert.ok(maxAbs > 0.25 && maxAbs <= 0.95);

  const peaks = extractWaveformPeaks(pcm, 80);
  assert.equal(peaks.length, 80);
  for (let i = 0; i < peaks.length; i++) {
    assert.ok(peaks[i] >= 0 && peaks[i] <= 1);
  }
});

test('computeDeterministicSpectrumFrame computes identical FFT bins on repeated invocations', () => {
  const pcm = buildDemoSynthSamples(3, 48000);
  const f1 = computeDeterministicSpectrumFrame(pcm, 48000, 0.5, null, 0.7);
  const f2 = computeDeterministicSpectrumFrame(pcm, 48000, 0.5, null, 0.7);

  assert.equal(f1.bins.length, 64);
  assert.equal(f1.waveform.length, 128);
  assert.deepEqual(Array.from(f1.bins), Array.from(f2.bins));
  assert.deepEqual(Array.from(f1.waveform), Array.from(f2.waveform));
  assert.equal(f1.bassEnergy, f2.bassEnergy);
  assert.ok(f1.bassEnergy > 0 && f1.bassEnergy <= 1);
});

test('parseCaptionsInput supports SRT, WebVTT, plain Arabic RTL lyrics, and Tap-to-Sync SRT', () => {
  const srt = `1
00:00:00,500 --> 00:00:02,500
الحمد لله رب العالمين

2
00:00:03,000 --> 00:00:05,000
الرحمن الرحيم`;

  const srtCues = parseCaptionsInput(srt, 10);
  assert.equal(srtCues.length, 2);
  assert.equal(isRtlCaptionText(srtCues[0].text), true);
  assert.equal(srtCues[0].words.length, 4);
  assert.ok(srtCues[0].words[0].startSec >= 0.5 && srtCues[0].words[3].endSec <= 2.501);

  const vtt = `WEBVTT

00:01.000 --> 00:03.200
Hello world today`;
  const vttCues = parseCaptionsInput(vtt, 10);
  assert.equal(vttCues.length, 1);
  assert.equal(isRtlCaptionText(vttCues[0].text), false);
  assert.equal(vttCues[0].words.length, 3);

  const tapLines = ['السطر الأول', 'السطر الثاني'];
  const tapSrt = buildSrtFromTapTimestamps(tapLines, [0.4, 3.2], 8);
  const parsedTap = parseCaptionsInput(tapSrt, 8);
  assert.equal(parsedTap.length, 2);
  assert.ok(Math.abs(parsedTap[0].startSec - 0.4) < 0.01);
  assert.ok(Math.abs(parsedTap[1].startSec - 3.2) < 0.01);
});

test('presets, aspect resolutions, and 16-language strings are complete', () => {
  for (const p of AUDIOGRAM_STYLE_PRESETS) {
    const applied = applyAudiogramPreset(p.id, DEFAULT_AUDIOGRAM_SETTINGS);
    assert.equal(applied.presetId, p.id);
  }

  assert.deepEqual(resolveAudiogramDimensions('9:16', '720p'), { width: 720, height: 1280 });
  assert.deepEqual(resolveAudiogramDimensions('9:16', '1080p'), { width: 1080, height: 1920 });
  assert.deepEqual(resolveAudiogramDimensions('1:1', '1080p'), { width: 1080, height: 1080 });
  assert.deepEqual(resolveAudiogramDimensions('4:5', '1080p'), { width: 1080, height: 1350 });
  assert.deepEqual(resolveAudiogramDimensions('16:9', '1080p'), { width: 1920, height: 1080 });

  const expectedLangs = [
    'ar',
    'en',
    'es',
    'fr',
    'de',
    'pt',
    'it',
    'ru',
    'zh',
    'ja',
    'ko',
    'hi',
    'bn',
    'tr',
    'id',
    'ur',
  ];
  for (const lang of expectedLangs) {
    const entry = AUDIOGRAM_STUDIO_STRINGS[lang as keyof typeof AUDIOGRAM_STUDIO_STRINGS];
    assert.ok(entry && entry.badge.length > 0 && entry.exportVideoBtn.length > 0);
  }
});
