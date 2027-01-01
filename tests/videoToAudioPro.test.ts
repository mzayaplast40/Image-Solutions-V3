import assert from 'node:assert/strict';
import {
  buildCompressionReportData,
  buildTargetCompressedFileName,
  computeNextPassAdjustment,
  computeTargetBitrateBudget,
  TARGET_SIZE_PRESETS,
} from '../src/lib/videoTargetSizeEngine.ts';
import {
  applyGainWithLimiter,
  computePeakAmplitude,
  encodePcmChannelsToWav,
  estimateAudioSizeBytes,
  measureEbuR128Loudness,
  sliceAndMixChannels,
} from '../src/lib/videoToAudioEngine.ts';
import { VIDEO_COMPRESSOR_UI } from '../src/i18n/videoCompressorStrings.ts';

function runTests() {
  // 1. Preset matrix coverage
  assert.equal(TARGET_SIZE_PRESETS.length, 6);
  assert.deepEqual(
    TARGET_SIZE_PRESETS.map((p) => p.targetMB),
    [8, 10, 16, 20, 25, 50]
  );

  // 2. Exact target-size bitrate budget stays strictly under ceiling
  const discord10 = computeTargetBitrateBudget({
    targetMB: 10,
    durationSec: 60,
    audioMode: 'keep',
  });
  assert.equal(discord10.feasible, true);
  assert.ok(discord10.videoBitrateBps > 400_000);
  assert.ok(discord10.estimatedOutputBytes <= discord10.targetBytes);

  const mutedBudget = computeTargetBitrateBudget({
    targetMB: 8,
    durationSec: 120,
    audioMode: 'mute',
  });
  assert.equal(mutedBudget.audioBitrateBps, 0);
  assert.equal(mutedBudget.feasible, true);
  assert.ok(mutedBudget.estimatedOutputBytes <= mutedBudget.targetBytes);

  const monoBudget = computeTargetBitrateBudget({
    targetMB: 16,
    durationSec: 90,
    audioMode: 'mono-voice',
  });
  assert.ok(monoBudget.audioBitrateBps >= 24_000 && monoBudget.audioBitrateBps <= 48_000);
  assert.ok(monoBudget.estimatedOutputBytes <= monoBudget.targetBytes);

  // Infeasible long recording vs tiny limit
  const impossible = computeTargetBitrateBudget({
    targetMB: 2,
    durationSec: 3600,
    audioMode: 'keep',
  });
  assert.equal(impossible.feasible, false);
  assert.ok(impossible.minFeasibleMB > 2);

  // 3. Two-pass adjustment logic
  const noRetry = computeNextPassAdjustment({
    targetBytes: 10_000_000,
    actualBytes: 9_400_000,
    currentVideoBitrateBps: 1_000_000,
    currentAudioBitrateBps: 96_000,
    currentShortSideCap: 720,
    currentFps: 30,
    passIndex: 1,
  });
  assert.equal(noRetry, null);

  const retryPlan = computeNextPassAdjustment({
    targetBytes: 10_000_000,
    actualBytes: 12_500_000,
    currentVideoBitrateBps: 1_200_000,
    currentAudioBitrateBps: 96_000,
    currentShortSideCap: 1080,
    currentFps: 30,
    passIndex: 2,
  });
  assert.ok(retryPlan !== null);
  assert.ok(retryPlan.videoBitrateBps < 1_200_000);
  assert.equal(retryPlan.shortSideCap, 720);
  assert.equal(retryPlan.fpsCap, 24);

  // 4. Compression reports & filename safety
  const outName = buildTargetCompressedFileName('سفر إلى البحر.mov', 16, 'mp4');
  assert.equal(outName, 'سفر-إلى-البحر-16MB.mp4');

  const report = buildCompressionReportData({
    fileName: '<script>clip</script>.mp4',
    originalBytes: 42_000_000,
    compressedBytes: 9_400_000,
    targetBytes: 10_485_760,
    withinTarget: true,
    codec: 'h264',
    extension: 'mp4',
    width: 1280,
    height: 720,
    fps: 30,
    durationSec: 45.2,
    videoBitrateBps: 1_450_000,
    audioBitrateBps: 96_000,
    audioMode: 'keep',
    engineUsed: 'webcodecs-worker',
    hardwareAccelerated: true,
    passes: [
      {
        passIndex: 1,
        width: 1280,
        height: 720,
        fps: 30,
        videoBitrateBps: 1_450_000,
        audioBitrateBps: 96_000,
        outputBytes: 9_400_000,
        withinTarget: true,
        durationMs: 1850,
      },
    ],
    savedPercent: 77.6,
  });
  const parsedJson = JSON.parse(report.reportJson) as { status: string; hardwareAccelerated: boolean };
  assert.equal(parsedJson.status, 'PASS');
  assert.equal(parsedJson.hardwareAccelerated, true);
  assert.ok(!report.reportHtml.includes('<script>clip</script>'));
  assert.ok(report.reportHtml.includes('PASS — Within Target Limit'));

  // 5. EBU R128 loudness & true-peak limiter
  const sr = 48000;
  const durationSamples = sr * 2;
  const quietSine = new Float32Array(durationSamples);
  for (let i = 0; i < durationSamples; i++) {
    quietSine[i] = 0.03 * Math.sin((2 * Math.PI * 1000 * i) / sr);
  }
  const r128Before = measureEbuR128Loudness([quietSine, quietSine], sr, -16);
  assert.ok(r128Before.integratedLufs < -20);
  assert.ok(r128Before.recommendedGain > 1.5);

  const limited = applyGainWithLimiter([quietSine, quietSine], r128Before.recommendedGain, 0.89125);
  const peakAfter = computePeakAmplitude(limited);
  assert.ok(peakAfter <= 0.99);
  assert.ok(peakAfter > 0.08);
  const r128After = measureEbuR128Loudness(limited, sr, -16);
  assert.ok(Math.abs(r128After.integratedLufs - -16) < 4);

  // Silence safety
  const silence = new Float32Array(sr);
  const silentR128 = measureEbuR128Loudness([silence], sr, -16);
  assert.equal(silentR128.integratedLufs, -70);
  assert.equal(silentR128.recommendedGain, 1);

  // 6. Audio trim, mono mix & WAV PCM header check
  const trimmed = sliceAndMixChannels([quietSine, quietSine], sr, { startSec: 0.5, endSec: 1.5, mono: true });
  assert.equal(trimmed.length, 1);
  assert.equal(trimmed[0].length, sr);
  const wavBytes = encodePcmChannelsToWav(trimmed, sr, false);
  assert.equal(String.fromCharCode(...wavBytes.subarray(0, 4)), 'RIFF');
  assert.equal(wavBytes.length, 44 + sr * 2);
  assert.ok(estimateAudioSizeBytes(60, 'm4a', 48000, 2, 128) > 900_000);

  // 7. All 16 locales completeness
  const langs = Object.keys(VIDEO_COMPRESSOR_UI) as Array<keyof typeof VIDEO_COMPRESSOR_UI>;
  assert.equal(langs.length, 16);
  const requiredKeys = Object.keys(VIDEO_COMPRESSOR_UI.en) as Array<keyof typeof VIDEO_COMPRESSOR_UI.en>;
  for (const l of langs) {
    for (const k of requiredKeys) {
      assert.ok(
        typeof VIDEO_COMPRESSOR_UI[l][k] === 'string' && VIDEO_COMPRESSOR_UI[l][k].trim().length > 0,
        `Missing locale string ${l}.${String(k)}`
      );
    }
  }

  console.log('ALL_VIDEO_TO_AUDIO_PRO_TESTS_PASSED');
}

runTests();
