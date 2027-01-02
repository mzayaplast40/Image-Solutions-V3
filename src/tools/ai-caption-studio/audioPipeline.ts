import type { CutRange, TranscriptWord } from './types.ts';

export interface DecodedAudioResult {
  pcm16k: Float32Array;
  sampleRate: 16000;
  durationSec: number;
  sourceSampleRate: number;
  channels: number;
  isLongFileWarning: boolean;
  peaks: number[];
}

export interface SpeechRegion {
  startSec: number;
  endSec: number;
  avgEnergy: number;
  isSpeech: boolean;
}

export interface OverlappingAudioChunk {
  index: number;
  total: number;
  startSec: number;
  endSec: number;
  keepStartSec: number;
  keepEndSec: number;
  pcm16k: Float32Array;
}

export interface VadOptions {
  frameMs?: number;
  energyThreshold?: number;
  minSpeechMs?: number;
  minSilenceMs?: number;
  paddingMs?: number;
}

const TARGET_SAMPLE_RATE = 16000;
const LONG_FILE_WARNING_SEC = 7200; // 2 hours

/**
 * Downsamples arbitrary sample-rate multi-channel audio data into 16kHz mono Float32Array
 * using linear interpolation in bounded chunks so long files remain memory-efficient.
 */
export function resampleTo16kMono(
  channels: ReadonlyArray<Float32Array>,
  sourceSampleRate: number
): Float32Array {
  if (channels.length === 0 || channels[0].length === 0) {
    return new Float32Array(0);
  }
  const srcLen = channels[0].length;
  const chCount = channels.length;

  // Mix down to mono first
  const mono = new Float32Array(srcLen);
  if (chCount === 1) {
    mono.set(channels[0]);
  } else {
    const inv = 1 / chCount;
    for (let i = 0; i < srcLen; i++) {
      let sum = 0;
      for (let c = 0; c < chCount; c++) {
        sum += channels[c][i] ?? 0;
      }
      mono[i] = sum * inv;
    }
  }

  if (sourceSampleRate === TARGET_SAMPLE_RATE) {
    return mono;
  }

  const ratio = sourceSampleRate / TARGET_SAMPLE_RATE;
  const outLen = Math.max(1, Math.floor(srcLen / ratio));
  const out = new Float32Array(outLen);

  for (let i = 0; i < outLen; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = mono[idx] ?? 0;
    const s1 = mono[Math.min(srcLen - 1, idx + 1)] ?? s0;
    out[i] = s0 + (s1 - s0) * frac;
  }

  return out;
}

/**
 * Computes normalized RMS waveform peaks for timeline rendering.
 */
export function computeWaveformPeaks(pcm: Float32Array, bucketCount = 240): number[] {
  if (pcm.length === 0 || bucketCount <= 0) return [];
  const peaks: number[] = new Array(bucketCount).fill(0);
  const step = Math.max(1, Math.floor(pcm.length / bucketCount));

  let globalMax = 0.001;
  for (let b = 0; b < bucketCount; b++) {
    const start = b * step;
    const end = Math.min(pcm.length, start + step);
    let maxAbs = 0;
    for (let i = start; i < end; i++) {
      const a = Math.abs(pcm[i]);
      if (a > maxAbs) maxAbs = a;
    }
    peaks[b] = maxAbs;
    if (maxAbs > globalMax) globalMax = maxAbs;
  }

  for (let b = 0; b < bucketCount; b++) {
    peaks[b] = Math.min(1, Number((peaks[b] / globalMax).toFixed(4)));
  }
  return peaks;
}

/**
 * Energy + Zero-Crossing Rate Voice Activity Detection (VAD).
 * Returns merged speech intervals so silent pauses are skipped cleanly.
 */
export function detectSpeechRegionsVad(
  pcm: Float32Array,
  sampleRate = TARGET_SAMPLE_RATE,
  options: VadOptions = {}
): SpeechRegion[] {
  if (pcm.length === 0) return [];

  const frameMs = options.frameMs ?? 30;
  const frameSamples = Math.max(160, Math.round((sampleRate * frameMs) / 1000));
  const totalFrames = Math.ceil(pcm.length / frameSamples);

  const energies = new Float32Array(totalFrames);
  const zcrs = new Float32Array(totalFrames);

  let energySum = 0;
  let energyMax = 0;

  for (let f = 0; f < totalFrames; f++) {
    const start = f * frameSamples;
    const end = Math.min(pcm.length, start + frameSamples);
    let sumSq = 0;
    let zeroCrossings = 0;
    let prev = pcm[start] ?? 0;

    for (let i = start; i < end; i++) {
      const v = pcm[i];
      sumSq += v * v;
      if ((v >= 0 && prev < 0) || (v < 0 && prev >= 0)) {
        zeroCrossings++;
      }
      prev = v;
    }

    const len = Math.max(1, end - start);
    const rms = Math.sqrt(sumSq / len);
    const zcr = zeroCrossings / len;
    energies[f] = rms;
    zcrs[f] = zcr;
    energySum += rms;
    if (rms > energyMax) energyMax = rms;
  }

  const meanEnergy = energySum / Math.max(1, totalFrames);
  const adaptiveThreshold =
    options.energyThreshold ?? Math.max(0.008, Math.min(0.06, meanEnergy * 0.48 + energyMax * 0.04));

  const frameSpeech = new Uint8Array(totalFrames);
  for (let f = 0; f < totalFrames; f++) {
    // Speech typically sits above energy floor and below pure unvoiced hiss
    const isActive = energies[f] >= adaptiveThreshold && zcrs[f] < 0.45;
    frameSpeech[f] = isActive ? 1 : 0;
  }

  const minSilenceFrames = Math.max(1, Math.round((options.minSilenceMs ?? 450) / frameMs));
  const minSpeechFrames = Math.max(1, Math.round((options.minSpeechMs ?? 200) / frameMs));
  const paddingSec = (options.paddingMs ?? 180) / 1000;
  const totalSec = pcm.length / sampleRate;

  // Bridge short silent gaps inside speech
  let silenceRun = 0;
  let lastSpeechIdx = -1;
  for (let f = 0; f < totalFrames; f++) {
    if (frameSpeech[f] === 1) {
      if (lastSpeechIdx >= 0 && silenceRun > 0 && silenceRun <= minSilenceFrames) {
        for (let k = lastSpeechIdx + 1; k < f; k++) {
          frameSpeech[k] = 1;
        }
      }
      lastSpeechIdx = f;
      silenceRun = 0;
    } else {
      silenceRun++;
    }
  }

  const rawRegions: SpeechRegion[] = [];
  let activeStart = -1;

  for (let f = 0; f <= totalFrames; f++) {
    const active = f < totalFrames && frameSpeech[f] === 1;
    if (active && activeStart < 0) {
      activeStart = f;
    } else if (!active && activeStart >= 0) {
      const lenFrames = f - activeStart;
      if (lenFrames >= minSpeechFrames) {
        let avgE = 0;
        for (let k = activeStart; k < f; k++) avgE += energies[k];
        avgE /= lenFrames;
        const startSec = Math.max(0, (activeStart * frameSamples) / sampleRate - paddingSec);
        const endSec = Math.min(totalSec, (f * frameSamples) / sampleRate + paddingSec);
        rawRegions.push({ startSec, endSec, avgEnergy: avgE, isSpeech: true });
      }
      activeStart = -1;
    }
  }

  // Merge overlapping padded regions
  const merged: SpeechRegion[] = [];
  for (const reg of rawRegions) {
    const prev = merged[merged.length - 1];
    if (prev && reg.startSec <= prev.endSec + 0.08) {
      prev.endSec = Math.max(prev.endSec, reg.endSec);
      prev.avgEnergy = (prev.avgEnergy + reg.avgEnergy) / 2;
    } else {
      merged.push({ ...reg });
    }
  }

  return merged;
}

/**
 * Detects silent intervals exceeding `minSilenceMs` below `thresholdDb` for auto-cut removal.
 */
export function detectSilenceRanges(
  pcm: Float32Array,
  sampleRate = TARGET_SAMPLE_RATE,
  thresholdDb = -36,
  minSilenceMs = 650
): CutRange[] {
  if (pcm.length === 0) return [];
  const linearThreshold = Math.pow(10, thresholdDb / 20);
  const frameSamples = Math.max(160, Math.round(sampleRate * 0.03)); // 30ms
  const totalFrames = Math.ceil(pcm.length / frameSamples);
  const minFrames = Math.max(1, Math.round(minSilenceMs / 30));

  const cuts: CutRange[] = [];
  let silentStart = -1;

  for (let f = 0; f <= totalFrames; f++) {
    let isSilent = false;
    if (f < totalFrames) {
      const start = f * frameSamples;
      const end = Math.min(pcm.length, start + frameSamples);
      let sumSq = 0;
      for (let i = start; i < end; i++) {
        sumSq += pcm[i] * pcm[i];
      }
      const rms = Math.sqrt(sumSq / Math.max(1, end - start));
      isSilent = rms < linearThreshold;
    }

    if (isSilent && silentStart < 0) {
      silentStart = f;
    } else if (!isSilent && silentStart >= 0) {
      const len = f - silentStart;
      if (len >= minFrames) {
        const startSec = Number(((silentStart * frameSamples) / sampleRate).toFixed(3));
        const endSec = Number(
          (Math.min(pcm.length, f * frameSamples) / sampleRate).toFixed(3)
        );
        if (endSec - startSec >= minSilenceMs / 1000) {
          cuts.push({
            id: `silence-${cuts.length + 1}-${Math.round(startSec * 1000)}`,
            start: startSec,
            end: endSec,
            reason: 'silence',
          });
        }
      }
      silentStart = -1;
    }
  }

  return cuts;
}

/**
 * Splits audio into ~30s overlapping chunks aligned around VAD speech regions
 * for responsive client-side Whisper streaming and ETA progress.
 */
export function buildOverlappingChunks(
  pcm16k: Float32Array,
  sampleRate = TARGET_SAMPLE_RATE,
  speechRegions?: SpeechRegion[],
  chunkSec = 30,
  overlapSec = 3
): OverlappingAudioChunk[] {
  const totalSec = pcm16k.length / sampleRate;
  if (totalSec <= 0) return [];

  const regions =
    speechRegions && speechRegions.length > 0
      ? speechRegions
      : [{ startSec: 0, endSec: totalSec, avgEnergy: 0.1, isSpeech: true }];

  const rawWindows: Array<{ startSec: number; endSec: number; keepStartSec: number; keepEndSec: number }> = [];
  const stepSec = Math.max(6, chunkSec - overlapSec);

  for (const reg of regions) {
    const regLen = reg.endSec - reg.startSec;
    if (regLen <= chunkSec) {
      rawWindows.push({
        startSec: reg.startSec,
        endSec: reg.endSec,
        keepStartSec: reg.startSec,
        keepEndSec: reg.endSec,
      });
      continue;
    }

    let cursor = reg.startSec;
    while (cursor < reg.endSec - 0.2) {
      const wStart = cursor;
      const wEnd = Math.min(reg.endSec, cursor + chunkSec);
      const isFirst = cursor === reg.startSec;
      const isLast = wEnd >= reg.endSec - 0.05;
      const keepStart = isFirst ? wStart : wStart + overlapSec * 0.45;
      const keepEnd = isLast ? wEnd : wEnd - overlapSec * 0.45;

      rawWindows.push({
        startSec: wStart,
        endSec: wEnd,
        keepStartSec: keepStart,
        keepEndSec: keepEnd,
      });

      if (isLast) break;
      cursor += stepSec;
    }
  }

  return rawWindows.map((win, index) => {
    const sIdx = Math.max(0, Math.floor(win.startSec * sampleRate));
    const eIdx = Math.min(pcm16k.length, Math.ceil(win.endSec * sampleRate));
    return {
      index,
      total: rawWindows.length,
      startSec: win.startSec,
      endSec: win.endSec,
      keepStartSec: win.keepStartSec,
      keepEndSec: win.keepEndSec,
      pcm16k: pcm16k.slice(sIdx, eIdx),
    };
  });
}

function normalizeTokenForDedup(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip Arabic diacritics
    .replace(/[.,!?؟،؛:"'()[\]{}]/g, '')
    .trim();
}

/**
 * Stitches word tokens produced by overlapping 30s Whisper chunks into one
 * monotonically ordered timeline without duplicating words inside overlap margins.
 */
export function stitchTranscriptChunks(
  chunkWordLists: ReadonlyArray<{
    keepStartSec: number;
    keepEndSec: number;
    words: ReadonlyArray<TranscriptWord>;
  }>
): TranscriptWord[] {
  const stitched: TranscriptWord[] = [];

  for (const chunk of chunkWordLists) {
    for (const w of chunk.words) {
      const cleanText = w.text.trim();
      if (!cleanText) continue;

      const mid = (w.start + w.end) / 2;
      if (mid < chunk.keepStartSec - 0.12 || mid > chunk.keepEndSec + 0.18) {
        continue;
      }

      const prev = stitched[stitched.length - 1];
      if (prev) {
        const overlapsTime = w.start < prev.end - 0.08;
        const sameToken =
          normalizeTokenForDedup(prev.text) === normalizeTokenForDedup(cleanText) &&
          Math.abs(w.start - prev.start) < 0.65;
        if (sameToken || (overlapsTime && w.end <= prev.end + 0.05)) {
          continue;
        }
      }

      const safeStart = prev ? Math.max(w.start, prev.end - 0.02) : Math.max(0, w.start);
      const safeEnd = Math.max(safeStart + 0.08, w.end);

      stitched.push({
        ...w,
        id: `w-${stitched.length + 1}-${Math.round(safeStart * 1000)}`,
        start: Number(safeStart.toFixed(3)),
        end: Number(safeEnd.toFixed(3)),
      });
    }
  }

  return stitched;
}

/**
 * Streams/demuxes audio from MP4/WebM/MOV/MP3/WAV/M4A/OGG files locally using
 * lazy-imported `mediabunny` when available, with Web Audio `decodeAudioData` fallback.
 */
export async function extractAudioFromMediaFile(
  file: File,
  signal?: AbortSignal,
  onProgress?: (percent: number, stage: 'demuxing' | 'decoding' | 'waveform') => void
): Promise<DecodedAudioResult> {
  if (signal?.aborted) {
    throw new DOMException('Cancelled', 'AbortError');
  }

  onProgress?.(6, 'demuxing');

  // Primary path: mediabunny audio track streaming (handles MP4/MOV/MKV/WebM/MP3/OGG/WAV efficiently)
  try {
    const mb = await import('mediabunny');
    const input = new mb.Input({
      formats: mb.ALL_FORMATS,
      source: new mb.BlobSource(file),
    });

    try {
      const audioTrack = await input.getPrimaryAudioTrack();
      if (audioTrack) {
        const decodable = await audioTrack.canDecode();
        if (decodable) {
          const trackDuration = (await audioTrack.computeDuration()) || 0;
          const sink = new mb.AudioSampleSink(audioTrack);
          const sourceSampleRate = audioTrack.sampleRate || 48000;
          const channels = Math.max(1, audioTrack.numberOfChannels || 1);

          // Accumulate into ~16kHz downsampled chunks immediately to keep memory low on long videos
          const chunks16k: Float32Array[] = [];
          let totalSamples16k = 0;
          let lastReportedPct = 8;

          for await (const sample of sink.samples()) {
            if (signal?.aborted) {
              sample.close();
              throw new DOMException('Cancelled', 'AbortError');
            }
            const frames = sample.numberOfFrames;
            const sr = sample.sampleRate || sourceSampleRate;
            const chCount = Math.max(1, sample.numberOfChannels || channels);
            const chArrays: Float32Array[] = [];
            for (let c = 0; c < Math.min(2, chCount); c++) {
              const arr = new Float32Array(frames);
              sample.copyTo(arr, { planeIndex: c, format: 'f32-planar' });
              chArrays.push(arr);
            }
            const timestampSec = sample.timestamp;
            sample.close();

            const down = resampleTo16kMono(chArrays, sr);
            chunks16k.push(down);
            totalSamples16k += down.length;

            if (trackDuration > 0) {
              const pct = Math.min(82, 10 + Math.round((timestampSec / trackDuration) * 72));
              if (pct >= lastReportedPct + 4) {
                lastReportedPct = pct;
                onProgress?.(pct, 'decoding');
              }
            }
          }

          if (totalSamples16k > 0) {
            const pcm16k = new Float32Array(totalSamples16k);
            let offset = 0;
            for (const c of chunks16k) {
              pcm16k.set(c, offset);
              offset += c.length;
            }
            const durationSec = totalSamples16k / TARGET_SAMPLE_RATE;
            onProgress?.(92, 'waveform');
            const peaks = computeWaveformPeaks(pcm16k, 260);
            onProgress?.(100, 'waveform');

            return {
              pcm16k,
              sampleRate: 16000,
              durationSec,
              sourceSampleRate,
              channels,
              isLongFileWarning: durationSec > LONG_FILE_WARNING_SEC,
              peaks,
            };
          }
        }
      }
    } finally {
      input.dispose?.();
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    // Fall back to standard Web Audio API decodeAudioData for browser-native audio/video decoding
  }

  onProgress?.(28, 'decoding');
  const AudioCtx =
    typeof AudioContext !== 'undefined'
      ? AudioContext
      : (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  if (!AudioCtx) {
    throw new Error('Audio decoding is not supported in this browser.');
  }

  const audioCtx = new AudioCtx();
  try {
    const rawBuffer = await file.arrayBuffer();
    if (signal?.aborted) {
      throw new DOMException('Cancelled', 'AbortError');
    }
    const decoded = await audioCtx.decodeAudioData(rawBuffer.slice(0));
    onProgress?.(76, 'decoding');

    const chCount = Math.min(2, decoded.numberOfChannels);
    const channels: Float32Array[] = [];
    for (let c = 0; c < chCount; c++) {
      channels.push(decoded.getChannelData(c));
    }

    const pcm16k = resampleTo16kMono(channels, decoded.sampleRate);
    const durationSec = decoded.duration;
    onProgress?.(94, 'waveform');
    const peaks = computeWaveformPeaks(pcm16k, 260);
    onProgress?.(100, 'waveform');

    return {
      pcm16k,
      sampleRate: 16000,
      durationSec,
      sourceSampleRate: decoded.sampleRate,
      channels: decoded.numberOfChannels,
      isLongFileWarning: durationSec > LONG_FILE_WARNING_SEC,
      peaks,
    };
  } finally {
    await audioCtx.close().catch(() => {});
  }
}

/**
 * Generates an instant local deterministic WAV audio file with realistic speech-like
 * amplitude envelopes (including short intentional silent gaps) for zero-download demo testing.
 */
export function buildSampleDemoWavFile(durationSec = 14): File {
  const sampleRate = TARGET_SAMPLE_RATE;
  const totalSamples = Math.round(durationSec * sampleRate);
  const pcm = new Float32Array(totalSamples);

  // Speech envelopes separated by natural pauses (e.g. pause around 4.5s-5.3s and 9.4s-10.2s)
  const activeBands: Array<[number, number, number]> = [
    [0.2, 4.3, 210],
    [5.35, 9.2, 245],
    [10.25, 13.7, 195],
  ];

  for (const [sSec, eSec, baseFreq] of activeBands) {
    const startIdx = Math.floor(sSec * sampleRate);
    const endIdx = Math.min(totalSamples, Math.floor(eSec * sampleRate));
    for (let i = startIdx; i < endIdx; i++) {
      const t = i / sampleRate;
      const syllableMod = 0.45 + 0.55 * Math.max(0, Math.sin(2 * Math.PI * 3.8 * t));
      const f0 = baseFreq + 22 * Math.sin(2 * Math.PI * 0.9 * t);
      const tone =
        0.52 * Math.sin(2 * Math.PI * f0 * t) +
        0.24 * Math.sin(2 * Math.PI * f0 * 2 * t) +
        0.12 * Math.sin(2 * Math.PI * f0 * 3 * t);
      pcm[i] = tone * syllableMod * 0.38;
    }
  }

  // Encode 16-bit mono PCM WAV container
  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, totalSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new File([buffer], 'sample-podcast-bilingual-demo.wav', { type: 'audio/wav' });
}
