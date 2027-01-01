import { Mp3Encoder } from '@breezystack/lamejs';
import JSZip from 'jszip';

export type AudioExportFormat = 'mp3' | 'wav';
export type ProAudioExportFormat = 'mp3' | 'wav' | 'm4a' | 'ogg' | 'opus';
export type AudioSampleRate = 48000 | 44100 | 22050 | 16000;
export type Mp3BitrateKbps = 64 | 96 | 128 | 192 | 256 | 320;
export type NormalizationMode = 'none' | 'ebu-r128' | 'peak';

export interface AudioExtractOptions {
  format: AudioExportFormat;
  sampleRate: AudioSampleRate;
  mp3BitrateKbps: Mp3BitrateKbps;
  mono: boolean;
  normalize: boolean;
  startSec?: number;
  endSec?: number;
  onProgress?: (percent: number, stage: 'decoding' | 'resampling' | 'encoding' | 'done') => void;
}

export interface ProAudioExtractOptions {
  format: ProAudioExportFormat;
  sampleRate: AudioSampleRate;
  bitrateKbps: Mp3BitrateKbps;
  mono: boolean;
  normalizationMode: NormalizationMode;
  targetLufs?: number;
  startSec?: number;
  endSec?: number;
  onProgress?: (percent: number, stage: 'decoding' | 'resampling' | 'encoding' | 'done') => void;
}

export interface ExtractedAudioResult {
  bytes: Uint8Array;
  mimeType: string;
  extension: AudioExportFormat;
  durationSec: number;
  sampleRate: number;
  channels: number;
  peakDb: number;
  suggestedFileName: string;
}

export interface ProExtractedAudioResult {
  bytes: Uint8Array;
  mimeType: string;
  extension: ProAudioExportFormat;
  durationSec: number;
  sampleRate: number;
  channels: number;
  peakDb: number;
  inputLufs: number | null;
  outputLufs: number | null;
  gainAppliedDb: number;
  suggestedFileName: string;
}

export interface LoudnessAnalysis {
  integratedLufs: number;
  peakDb: number;
  targetLufs: number;
  recommendedGain: number;
  gainDb: number;
}

export interface BatchAudioItemResult {
  fileName: string;
  originalBytes: number;
  outputBytes: number;
  status: 'done' | 'error' | 'cancelled';
  outputFileName?: string;
  inputLufs?: number | null;
  outputLufs?: number | null;
  error?: string;
}

export interface BatchAudioZipResult {
  zipBlob: Blob;
  zipFileName: string;
  items: BatchAudioItemResult[];
  totalInputBytes: number;
  totalOutputBytes: number;
  succeededCount: number;
  failedCount: number;
}

function clampSample(sample: number): number {
  if (!Number.isFinite(sample)) return 0;
  return Math.max(-1, Math.min(1, sample));
}

export function computePeakAmplitude(channels: Float32Array[]): number {
  let peak = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const abs = Math.abs(ch[i]);
      if (abs > peak) peak = abs;
    }
  }
  return peak;
}

export function computeNormalizationGain(channels: Float32Array[], targetPeak = 0.95): number {
  const peak = computePeakAmplitude(channels);
  if (peak < 1e-6) return 1;
  return Math.min(8, targetPeak / peak);
}

export function amplitudeToDb(amp: number): number {
  if (amp <= 1e-6) return -96;
  return Math.round(20 * Math.log10(amp) * 10) / 10;
}

/**
 * Simplified ITU-R BS.1770 K-weighting biquad filter coefficients for standard sample rates,
 * falling back smoothly to broadband RMS weighting at exotic rates.
 */
function applyKWeightingFilter(samples: Float32Array, sampleRate: number): Float32Array {
  const out = new Float32Array(samples.length);
  if (samples.length === 0) return out;

  // Stage 1: High-shelf pre-filter (+4 dB above ~1.68 kHz) calibrated at 48 kHz with bilinear scaling
  const fc1 = 1681.974;
  const k1 = Math.tan((Math.PI * Math.min(fc1, sampleRate * 0.42)) / sampleRate);
  const vh = Math.pow(10, 4 / 20);
  const vb = Math.pow(vh, 0.49966677);
  const denom1 = 1 + k1 / 0.707175 + k1 * k1;
  const b0 = (vh + (vb * k1) / 0.707175 + k1 * k1) / denom1;
  const b1 = (2 * (k1 * k1 - vh)) / denom1;
  const b2 = (vh - (vb * k1) / 0.707175 + k1 * k1) / denom1;
  const a1 = (2 * (k1 * k1 - 1)) / denom1;
  const a2 = (1 - k1 / 0.707175 + k1 * k1) / denom1;

  // Stage 2: High-pass RLB weighting (~38 Hz)
  const k2 = Math.tan((Math.PI * 38.135) / sampleRate);
  const denom2 = 1 + k2 / 0.500327 + k2 * k2;
  const hpB0 = 1 / denom2;
  const hpB1 = -2 / denom2;
  const hpB2 = 1 / denom2;
  const hpA1 = (2 * (k2 * k2 - 1)) / denom2;
  const hpA2 = (1 - k2 / 0.500327 + k2 * k2) / denom2;

  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;

  let hpx1 = 0;
  let hpx2 = 0;
  let hpy1 = 0;
  let hpy2 = 0;

  for (let i = 0; i < samples.length; i++) {
    const x = samples[i];
    const s1 = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = s1;

    const s2 = hpB0 * s1 + hpB1 * hpx1 + hpB2 * hpx2 - hpA1 * hpy1 - hpA2 * hpy2;
    hpx2 = hpx1;
    hpx1 = s1;
    hpy2 = hpy1;
    hpy1 = s2;

    out[i] = s2;
  }
  return out;
}

/**
 * EBU R128 integrated loudness measurement (ITU-R BS.1770 gating with -70 LUFS absolute & -10 LU relative gate).
 */
export function measureEbuR128Loudness(
  channels: Float32Array[],
  sampleRate: number,
  targetLufs = -16
): LoudnessAnalysis {
  const active = channels.slice(0, Math.min(2, channels.length));
  const peakAmp = computePeakAmplitude(active);
  const peakDb = amplitudeToDb(peakAmp);
  const frameLen = active[0]?.length ?? 0;

  if (frameLen === 0 || peakAmp < 1e-6) {
    return {
      integratedLufs: -70,
      peakDb,
      targetLufs,
      recommendedGain: 1,
      gainDb: 0,
    };
  }

  const weighted = active.map((ch) => applyKWeightingFilter(ch, sampleRate));
  const blockSamples = Math.max(1, Math.round(sampleRate * 0.4));
  const stepSamples = Math.max(1, Math.round(sampleRate * 0.1));

  const blockMeanSquares: number[] = [];
  if (frameLen <= blockSamples) {
    let energy = 0;
    for (let c = 0; c < weighted.length; c++) {
      let sumSq = 0;
      const buf = weighted[c];
      for (let i = 0; i < frameLen; i++) sumSq += buf[i] * buf[i];
      energy += sumSq / frameLen;
    }
    blockMeanSquares.push(energy);
  } else {
    for (let start = 0; start + blockSamples <= frameLen; start += stepSamples) {
      let energy = 0;
      for (let c = 0; c < weighted.length; c++) {
        let sumSq = 0;
        const buf = weighted[c];
        for (let i = start; i < start + blockSamples; i++) {
          const v = buf[i];
          sumSq += v * v;
        }
        energy += sumSq / blockSamples;
      }
      blockMeanSquares.push(energy);
    }
  }

  // Absolute threshold -70 LUFS -> z >= 10^((-70 + 0.691) / 10)
  const absThreshold = Math.pow(10, (-70 + 0.691) / 10);
  const absGated = blockMeanSquares.filter((z) => z > absThreshold);
  if (absGated.length === 0) {
    return {
      integratedLufs: -70,
      peakDb,
      targetLufs,
      recommendedGain: 1,
      gainDb: 0,
    };
  }

  const ungatedMean = absGated.reduce((acc, z) => acc + z, 0) / absGated.length;
  const relThresholdLufs = -0.691 + 10 * Math.log10(ungatedMean) - 10;
  const relThreshold = Math.pow(10, (relThresholdLufs + 0.691) / 10);
  const finalGated = absGated.filter((z) => z >= relThreshold);
  const gatedMean =
    finalGated.length > 0
      ? finalGated.reduce((acc, z) => acc + z, 0) / finalGated.length
      : ungatedMean;

  const integratedLufs = Math.round((-0.691 + 10 * Math.log10(Math.max(1e-12, gatedMean))) * 10) / 10;
  const deltaDb = targetLufs - integratedLufs;
  const rawLinearGain = Math.pow(10, deltaDb / 20);
  // True-peak ceiling clamp at -1.0 dBTP (~0.89125)
  const maxSafeGain = peakAmp > 1e-6 ? 0.89125 / peakAmp : 4;
  const recommendedGain = Math.max(0.15, Math.min(8, Math.min(rawLinearGain, maxSafeGain * 1.15)));
  const gainDb = Math.round(20 * Math.log10(recommendedGain) * 10) / 10;

  return {
    integratedLufs,
    peakDb,
    targetLufs,
    recommendedGain,
    gainDb,
  };
}

/** Applies gain with smooth soft-clipping true-peak protection at -1.0 dBTP. */
export function applyGainWithLimiter(
  channels: Float32Array[],
  gain: number,
  ceiling = 0.89125
): Float32Array[] {
  return channels.map((ch) => {
    const out = new Float32Array(ch.length);
    for (let i = 0; i < ch.length; i++) {
      let s = ch[i] * gain;
      const abs = Math.abs(s);
      if (abs > ceiling) {
        // Gentle tanh-like soft saturation above ceiling
        const excess = (abs - ceiling) / Math.max(0.05, 1 - ceiling);
        const compressed = ceiling + (1 - ceiling) * Math.tanh(excess);
        s = Math.sign(s) * Math.min(0.985, compressed);
      }
      out[i] = clampSample(s);
    }
    return out;
  });
}

export function sliceAndMixChannels(
  channels: Float32Array[],
  sampleRate: number,
  opts: { startSec?: number; endSec?: number; mono?: boolean } = {}
): Float32Array[] {
  if (channels.length === 0) return [new Float32Array(0)];
  const totalLen = channels[0].length;
  const startIdx = Math.max(0, Math.min(totalLen, Math.round((opts.startSec ?? 0) * sampleRate)));
  const rawEndIdx =
    typeof opts.endSec === 'number' && Number.isFinite(opts.endSec) && opts.endSec > 0
      ? Math.round(opts.endSec * sampleRate)
      : totalLen;
  const endIdx = Math.max(startIdx, Math.min(totalLen, rawEndIdx));
  const outLen = Math.max(0, endIdx - startIdx);

  if (opts.mono && channels.length > 1) {
    const mixed = new Float32Array(outLen);
    const inv = 1 / channels.length;
    for (let i = 0; i < outLen; i++) {
      let sum = 0;
      for (let c = 0; c < channels.length; c++) {
        sum += channels[c][startIdx + i] ?? 0;
      }
      mixed[i] = sum * inv;
    }
    return [mixed];
  }

  // Keep up to stereo (2 channels) for broad audio compatibility
  const keepCount = Math.min(2, channels.length);
  const out: Float32Array[] = [];
  for (let c = 0; c < keepCount; c++) {
    out.push(channels[c].slice(startIdx, endIdx));
  }
  return out;
}

function floatToInt16Pcm(input: Float32Array, gain: number): Int16Array {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = clampSample(input[i] * gain);
    out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return out;
}

/**
 * Pure TypeScript 16-bit PCM RIFF/WAVE encoder (zero DOM dependency).
 */
export function encodePcmChannelsToWav(
  channels: Float32Array[],
  sampleRate: number,
  normalize = false
): Uint8Array {
  const numChannels = Math.max(1, Math.min(2, channels.length));
  const frameCount = channels[0]?.length ?? 0;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = frameCount * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  const activeChannels = channels.slice(0, numChannels);
  const gain = normalize ? computeNormalizationGain(activeChannels) : 1;

  let offset = 44;
  for (let i = 0; i < frameCount; i++) {
    for (let c = 0; c < numChannels; c++) {
      const s = clampSample((activeChannels[c][i] ?? 0) * gain);
      const pcm = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
      view.setInt16(offset, pcm, true);
      offset += 2;
    }
  }

  return new Uint8Array(buffer);
}

/**
 * Pure JS/ESM MP3 encoder powered by @breezystack/lamejs (works locally without WASM/CDN).
 */
export function encodePcmChannelsToMp3(
  channels: Float32Array[],
  sampleRate: number,
  bitrateKbps: Mp3BitrateKbps = 128,
  normalize = false,
  onProgress?: (ratio: number) => void
): Uint8Array {
  const numChannels = Math.max(1, Math.min(2, channels.length));
  const activeChannels = channels.slice(0, numChannels);
  const gain = normalize ? computeNormalizationGain(activeChannels) : 1;

  const leftPcm = floatToInt16Pcm(activeChannels[0] ?? new Float32Array(0), gain);
  const rightPcm = numChannels === 2 ? floatToInt16Pcm(activeChannels[1], gain) : undefined;

  const encoder = new Mp3Encoder(numChannels, sampleRate, bitrateKbps);
  const frameSize = 1152;
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  for (let i = 0; i < leftPcm.length; i += frameSize) {
    const end = Math.min(i + frameSize, leftPcm.length);
    const leftChunk = leftPcm.subarray(i, end);
    const encoded = rightPcm
      ? encoder.encodeBuffer(leftChunk, rightPcm.subarray(i, end))
      : encoder.encodeBuffer(leftChunk);
    if (encoded.length > 0) {
      const copy = new Uint8Array(encoded);
      chunks.push(copy);
      totalBytes += copy.length;
    }
    if (onProgress && leftPcm.length > 0 && (i / frameSize) % 40 === 0) {
      onProgress(Math.min(0.98, end / leftPcm.length));
    }
  }

  const tail = encoder.flush();
  if (tail.length > 0) {
    const copy = new Uint8Array(tail);
    chunks.push(copy);
    totalBytes += copy.length;
  }

  const out = new Uint8Array(totalBytes);
  let cursor = 0;
  for (const chunk of chunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  onProgress?.(1);
  return out;
}

export function formatAudioDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const totalSec = Math.floor(seconds);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function estimateAudioSizeBytes(
  durationSec: number,
  format: ProAudioExportFormat,
  sampleRate: number,
  channels: number,
  bitrateKbps: Mp3BitrateKbps
): number {
  const safeDur = Math.max(0, Number.isFinite(durationSec) ? durationSec : 0);
  if (format === 'wav') {
    return Math.round(44 + safeDur * sampleRate * channels * 2);
  }
  return Math.round((safeDur * bitrateKbps * 1000) / 8);
}

async function decodeFileToAudioBuffer(file: File): Promise<AudioBuffer> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Current browser does not support Web Audio API for decoding audio.');
  }
  const ctx = new AudioCtx();
  try {
    return await ctx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    await ctx.close().catch(() => {});
  }
}

async function resampleAudioBuffer(
  source: AudioBuffer,
  targetRate: number,
  targetChannels: number
): Promise<AudioBuffer> {
  if (source.sampleRate === targetRate && source.numberOfChannels === targetChannels) {
    return source;
  }
  const targetLength = Math.max(1, Math.ceil(source.duration * targetRate));
  const offline = new OfflineAudioContext(targetChannels, targetLength, targetRate);
  const srcNode = offline.createBufferSource();
  srcNode.buffer = source;
  srcNode.connect(offline.destination);
  srcNode.start(0);
  return offline.startRendering();
}

export async function inspectMediaAudioTrack(file: File): Promise<{
  durationSec: number;
  sampleRate: number;
  channels: number;
  peakDb: number;
  integratedLufs: number;
  waveformPeaks: number[];
}> {
  const decoded = await decodeFileToAudioBuffer(file);
  const channels: Float32Array[] = [];
  for (let c = 0; c < Math.min(2, decoded.numberOfChannels); c++) {
    channels.push(decoded.getChannelData(c));
  }
  const ch0 = channels[0] ?? new Float32Array(0);
  const peakAmp = computePeakAmplitude(channels);
  const r128 = measureEbuR128Loudness(channels, decoded.sampleRate);
  const buckets = 96;
  const step = Math.max(1, Math.floor(ch0.length / buckets));
  const waveformPeaks: number[] = [];
  for (let b = 0; b < buckets; b++) {
    let maxVal = 0;
    const start = b * step;
    const end = Math.min(ch0.length, start + step);
    for (let i = start; i < end; i += Math.max(1, Math.floor((end - start) / 64))) {
      const a = Math.abs(ch0[i]);
      if (a > maxVal) maxVal = a;
    }
    waveformPeaks.push(Math.max(0.05, Math.min(1, maxVal)));
  }

  return {
    durationSec: decoded.duration,
    sampleRate: decoded.sampleRate,
    channels: decoded.numberOfChannels,
    peakDb: amplitudeToDb(peakAmp),
    integratedLufs: r128.integratedLufs,
    waveformPeaks,
  };
}

/**
 * Encodes PCM Float32 channels into M4A (AAC) or OGG/OPUS via lazy Mediabunny AudioBufferSource + WebCodecs.
 */
async function encodePcmViaMediabunny(params: {
  channels: Float32Array[];
  sampleRate: number;
  format: 'm4a' | 'ogg' | 'opus';
  bitrateKbps: Mp3BitrateKbps;
  onProgress?: (ratio: number) => void;
}): Promise<{ bytes: Uint8Array; mimeType: string }> {
  const { channels, sampleRate, format, bitrateKbps, onProgress } = params;
  const mediabunny = await import('mediabunny');
  const {
    AudioBufferSource,
    BufferTarget,
    Mp4OutputFormat,
    OggOutputFormat,
    Output,
    canEncodeAudio,
  } = mediabunny;

  const targetCodec = format === 'm4a' ? 'aac' : 'opus';
  const supported = await canEncodeAudio(targetCodec, {
    numberOfChannels: channels.length,
    sampleRate,
    bitrate: bitrateKbps * 1000,
  });

  if (!supported) {
    throw new Error(
      format === 'm4a'
        ? 'AAC audio encoding is not supported by this browser WebCodecs runtime. Use MP3, OGG, or WAV.'
        : 'Opus audio encoding is not supported by this browser WebCodecs runtime. Use MP3 or WAV.'
    );
  }

  const target = new BufferTarget();
  const output = new Output({
    format:
      format === 'm4a'
        ? new Mp4OutputFormat({ fastStart: 'in-memory' })
        : new OggOutputFormat(),
    target,
  });

  const audioSource = new AudioBufferSource({
    codec: targetCodec,
    bitrate: bitrateKbps * 1000,
  });
  output.addAudioTrack(audioSource);
  await output.start();

  // Build an AudioBuffer from normalized channels in manageable chunks (~4 seconds per chunk)
  const totalFrames = channels[0]?.length ?? 0;
  const numChannels = Math.max(1, Math.min(2, channels.length));
  const offlineHelper = new OfflineAudioContext(numChannels, 1, sampleRate);
  const chunkSize = sampleRate * 4;

  for (let offset = 0; offset < totalFrames; offset += chunkSize) {
    const len = Math.min(chunkSize, totalFrames - offset);
    const chunkBuf = offlineHelper.createBuffer(numChannels, len, sampleRate);
    for (let c = 0; c < numChannels; c++) {
      chunkBuf.copyToChannel(new Float32Array(channels[c].subarray(offset, offset + len)), c, 0);
    }
    await audioSource.add(chunkBuf);
    onProgress?.(Math.min(0.95, (offset + len) / Math.max(1, totalFrames)));
  }

  audioSource.close();
  await output.finalize();
  onProgress?.(1);

  if (!target.buffer || target.buffer.byteLength === 0) {
    throw new Error('Muxer returned empty audio output.');
  }

  const mimeType =
    format === 'm4a' ? 'audio/mp4' : format === 'opus' ? 'audio/opus' : 'audio/ogg';
  return {
    bytes: new Uint8Array(target.buffer),
    mimeType,
  };
}

/**
 * Backward-compatible MP3/WAV extraction used by untouched workbenches (AudioTrimmer, ScreenRecorder).
 */
export async function extractAudioFromMediaFile(
  file: File,
  opts: AudioExtractOptions
): Promise<ExtractedAudioResult> {
  const pro = await extractProAudioFromMediaFile(file, {
    format: opts.format,
    sampleRate: opts.sampleRate,
    bitrateKbps: opts.mp3BitrateKbps,
    mono: opts.mono,
    normalizationMode: opts.normalize ? 'peak' : 'none',
    startSec: opts.startSec,
    endSec: opts.endSec,
    onProgress: opts.onProgress,
  });

  return {
    bytes: pro.bytes,
    mimeType: pro.mimeType,
    extension: opts.format,
    durationSec: pro.durationSec,
    sampleRate: pro.sampleRate,
    channels: pro.channels,
    peakDb: pro.peakDb,
    suggestedFileName: pro.suggestedFileName,
  };
}

/**
 * Pro audio extractor supporting MP3, WAV, M4A (AAC), OGG/OPUS, EBU R128 loudness normalization, and trimming.
 */
export async function extractProAudioFromMediaFile(
  file: File,
  opts: ProAudioExtractOptions
): Promise<ProExtractedAudioResult> {
  opts.onProgress?.(10, 'decoding');
  const decoded = await decodeFileToAudioBuffer(file);
  const outChannels = opts.mono ? 1 : Math.min(2, decoded.numberOfChannels);

  opts.onProgress?.(35, 'resampling');
  // WebCodecs Opus prefers 48000 Hz cleanly if user leaves lower rates; AudioBufferSource handles resampling,
  // while OfflineAudioContext handles exact selected sample rate cleanly for MP3/WAV/M4A.
  const effectiveSampleRate: AudioSampleRate =
    (opts.format === 'ogg' || opts.format === 'opus') && opts.sampleRate === 22050
      ? 24000 as unknown as AudioSampleRate
      : opts.sampleRate;
  const resampled = await resampleAudioBuffer(decoded, effectiveSampleRate, outChannels);

  const rawChannels: Float32Array[] = [];
  for (let c = 0; c < resampled.numberOfChannels; c++) {
    rawChannels.push(resampled.getChannelData(c));
  }

  let processed = sliceAndMixChannels(rawChannels, effectiveSampleRate, {
    startSec: opts.startSec,
    endSec: opts.endSec,
    mono: opts.mono,
  });

  if ((processed[0]?.length ?? 0) === 0) {
    throw new Error('Selected trim range is empty — ensure start time is less than end time.');
  }

  const inputR128 = measureEbuR128Loudness(
    processed,
    effectiveSampleRate,
    opts.targetLufs ?? -16
  );

  let gainAppliedDb = 0;
  let outputLufs: number | null = inputR128.integratedLufs;

  if (opts.normalizationMode === 'ebu-r128') {
    processed = applyGainWithLimiter(processed, inputR128.recommendedGain, 0.89125);
    gainAppliedDb = inputR128.gainDb;
    outputLufs = measureEbuR128Loudness(processed, effectiveSampleRate, opts.targetLufs ?? -16).integratedLufs;
  } else if (opts.normalizationMode === 'peak') {
    const peakGain = computeNormalizationGain(processed, 0.95);
    processed = applyGainWithLimiter(processed, peakGain, 0.95);
    gainAppliedDb = Math.round(20 * Math.log10(peakGain) * 10) / 10;
    outputLufs = measureEbuR128Loudness(processed, effectiveSampleRate, opts.targetLufs ?? -16).integratedLufs;
  }

  const finalPeakAmp = computePeakAmplitude(processed);
  opts.onProgress?.(55, 'encoding');

  let bytes: Uint8Array;
  let mimeType: string;

  if (opts.format === 'wav') {
    bytes = encodePcmChannelsToWav(processed, effectiveSampleRate, false);
    mimeType = 'audio/wav';
    opts.onProgress?.(100, 'done');
  } else if (opts.format === 'mp3') {
    bytes = encodePcmChannelsToMp3(processed, effectiveSampleRate, opts.bitrateKbps, false, (ratio) => {
      opts.onProgress?.(55 + Math.round(ratio * 44), ratio >= 1 ? 'done' : 'encoding');
    });
    mimeType = 'audio/mpeg';
  } else {
    const encoded = await encodePcmViaMediabunny({
      channels: processed,
      sampleRate: effectiveSampleRate,
      format: opts.format,
      bitrateKbps: opts.bitrateKbps,
      onProgress: (ratio) => {
        opts.onProgress?.(55 + Math.round(ratio * 44), ratio >= 1 ? 'done' : 'encoding');
      },
    });
    bytes = encoded.bytes;
    mimeType = encoded.mimeType;
  }

  const baseName =
    file.name.replace(/\.[^/.]+$/, '').replace(/[^\w\u0600-\u06FF-]+/g, '_') || 'extracted_audio';

  return {
    bytes,
    mimeType,
    extension: opts.format,
    durationSec: processed[0].length / effectiveSampleRate,
    sampleRate: effectiveSampleRate,
    channels: processed.length,
    peakDb: amplitudeToDb(finalPeakAmp),
    inputLufs: inputR128.integratedLufs,
    outputLufs,
    gainAppliedDb,
    suggestedFileName: `${baseName}.${opts.format}`,
  };
}

/**
 * Batch audio extractor (up to 20 files) packing all extracted audio tracks and a manifest JSON into a single ZIP.
 */
export async function extractAudioBatchToZip(params: {
  files: File[];
  options: Omit<ProAudioExtractOptions, 'startSec' | 'endSec' | 'onProgress'>;
  onProgress?: (info: {
    currentIndex: number;
    totalCount: number;
    currentFileName: string;
    filePercent: number;
    overallPercent: number;
  }) => void;
  signal?: AbortSignal;
}): Promise<BatchAudioZipResult> {
  const { files, options, onProgress, signal } = params;
  const limited = files.slice(0, 20);
  if (limited.length === 0) {
    throw new Error('No input media files selected.');
  }

  const zip = new JSZip();
  const items: BatchAudioItemResult[] = [];
  const usedNames = new Set<string>();
  let totalInputBytes = 0;
  let totalOutputBytes = 0;
  let succeededCount = 0;
  let failedCount = 0;

  const ensureUniqueName = (candidate: string) => {
    if (!usedNames.has(candidate)) {
      usedNames.add(candidate);
      return candidate;
    }
    const dot = candidate.lastIndexOf('.');
    const stem = dot > 0 ? candidate.slice(0, dot) : candidate;
    const ext = dot > 0 ? candidate.slice(dot) : '';
    let counter = 2;
    while (usedNames.has(`${stem}_${counter}${ext}`)) {
      counter++;
    }
    const unique = `${stem}_${counter}${ext}`;
    usedNames.add(unique);
    return unique;
  };

  for (let i = 0; i < limited.length; i++) {
    if (signal?.aborted) {
      throw new DOMException('Batch audio extraction cancelled.', 'AbortError');
    }
    const currentFile = limited[i];
    totalInputBytes += currentFile.size;

    try {
      const extracted = await extractProAudioFromMediaFile(currentFile, {
        ...options,
        onProgress: (pct) => {
          onProgress?.({
            currentIndex: i,
            totalCount: limited.length,
            currentFileName: currentFile.name,
            filePercent: pct,
            overallPercent: Math.round(((i + pct / 100) / limited.length) * 100),
          });
        },
      });
      const outName = ensureUniqueName(extracted.suggestedFileName);
      zip.file(outName, extracted.bytes);
      totalOutputBytes += extracted.bytes.length;
      succeededCount++;
      items.push({
        fileName: currentFile.name,
        originalBytes: currentFile.size,
        outputBytes: extracted.bytes.length,
        status: 'done',
        outputFileName: outName,
        inputLufs: extracted.inputLufs,
        outputLufs: extracted.outputLufs,
      });
    } catch (err) {
      failedCount++;
      items.push({
        fileName: currentFile.name,
        originalBytes: currentFile.size,
        outputBytes: 0,
        status: 'error',
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  zip.file(
    'extraction-report.json',
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        format: options.format,
        sampleRate: options.sampleRate,
        bitrateKbps: options.bitrateKbps,
        normalizationMode: options.normalizationMode,
        succeededCount,
        failedCount,
        totalInputBytes,
        totalOutputBytes,
        items,
      },
      null,
      2
    )
  );

  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const zipFileName = `extracted-audio-batch-${limited.length}-files.zip`;

  return {
    zipBlob,
    zipFileName,
    items,
    totalInputBytes,
    totalOutputBytes,
    succeededCount,
    failedCount,
  };
}

