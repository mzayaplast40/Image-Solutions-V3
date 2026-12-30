import type {
  AudiogramAspect,
  AudiogramResolution,
  AudiogramSettings,
  AudiogramStylePresetId,
  AudiogramStylePresetMeta,
  CaptionCue,
  CaptionWordToken,
  DeterministicFftFrame,
} from './audiogramTypes.ts';

export const AUDIOGRAM_STYLE_PRESETS: readonly AudiogramStylePresetMeta[] = [
  {
    id: 'quran',
    nameEn: 'Quran Recitation',
    nameAr: 'تلاوة قرآنية',
    apply: (cur) => ({
      ...cur,
      presetId: 'quran',
      visualizer: 'circular',
      bgHex: '#062019',
      bgSecondaryHex: '#0B3B2E',
      paletteStartHex: '#FACC15',
      paletteEndHex: '#34D399',
      accentHex: '#FDE047',
      textHex: '#F8FAFC',
      smoothing: 0.8,
      beatPulseStrength: 0.35,
      showProgressBar: true,
    }),
  },
  {
    id: 'nasheed',
    nameEn: 'Nasheed / Chant',
    nameAr: 'نشيد إسلامي',
    apply: (cur) => ({
      ...cur,
      presetId: 'nasheed',
      visualizer: 'mirrored-bars',
      bgHex: '#0F172A',
      bgSecondaryHex: '#1E3A5F',
      paletteStartHex: '#38BDF8',
      paletteEndHex: '#A7F3D0',
      accentHex: '#22D3EE',
      textHex: '#F8FAFC',
      smoothing: 0.72,
      beatPulseStrength: 0.55,
      showProgressBar: true,
    }),
  },
  {
    id: 'podcast',
    nameEn: 'Pro Podcast Clip',
    nameAr: 'بودكاست احترافي',
    apply: (cur) => ({
      ...cur,
      presetId: 'podcast',
      visualizer: 'bars',
      bgHex: '#111827',
      bgSecondaryHex: '#1F2937',
      paletteStartHex: '#F97316',
      paletteEndHex: '#EC4899',
      accentHex: '#FB923C',
      textHex: '#FFFFFF',
      smoothing: 0.65,
      beatPulseStrength: 0.6,
      showProgressBar: true,
    }),
  },
  {
    id: 'lofi',
    nameEn: 'Lo-Fi Beats',
    nameAr: 'إيقاعات Lo-Fi',
    apply: (cur) => ({
      ...cur,
      presetId: 'lofi',
      visualizer: 'particles',
      bgHex: '#1E1035',
      bgSecondaryHex: '#3B0764',
      paletteStartHex: '#E879F9',
      paletteEndHex: '#22D3EE',
      accentHex: '#F472B6',
      textHex: '#FAF5FF',
      smoothing: 0.78,
      beatPulseStrength: 0.75,
      showProgressBar: true,
    }),
  },
];

export const DEFAULT_AUDIOGRAM_SETTINGS: AudiogramSettings = {
  presetId: 'podcast',
  visualizer: 'mirrored-bars',
  aspect: '9:16',
  showSafeZones: false,
  bgHex: '#0F172A',
  bgSecondaryHex: '#1E1B4B',
  paletteStartHex: '#F472B6',
  paletteEndHex: '#22D3EE',
  accentHex: '#FDE047',
  textHex: '#F8FAFC',
  smoothing: 0.72,
  beatPulseStrength: 0.6,
  trimStartSec: 0,
  trimEndSec: 15,
  showProgressBar: true,
  episodeTitle: 'Episode Highlight',
  showName: 'Podcast Studio',
  captionsRaw: '',
  exportFormat: 'mp4',
  exportResolution: '720p',
  exportFps: 30,
};

export function applyAudiogramPreset(
  presetId: Exclude<AudiogramStylePresetId, 'custom'>,
  current: AudiogramSettings
): AudiogramSettings {
  const found = AUDIOGRAM_STYLE_PRESETS.find((p) => p.id === presetId) ?? AUDIOGRAM_STYLE_PRESETS[2];
  return found.apply(current);
}

export function resolveAudiogramDimensions(
  aspect: AudiogramAspect,
  resolution: AudiogramResolution
): { width: number; height: number } {
  const isHd = resolution === '1080p';
  if (aspect === '9:16') {
    return isHd ? { width: 1080, height: 1920 } : { width: 720, height: 1280 };
  }
  if (aspect === '1:1') {
    return isHd ? { width: 1080, height: 1080 } : { width: 720, height: 720 };
  }
  if (aspect === '4:5') {
    return isHd ? { width: 1080, height: 1350 } : { width: 720, height: 900 };
  }
  return isHd ? { width: 1920, height: 1080 } : { width: 1280, height: 720 };
}

/**
 * Generates a warm deterministic synth demo track (PCM Float32 mono) so users can preview and export immediately.
 */
export function buildDemoSynthSamples(durationSec = 15, sampleRate = 48000): Float32Array {
  const total = Math.max(1, Math.round(durationSec * sampleRate));
  const pcm = new Float32Array(total);
  const beatHz = 2; // 120 BPM
  const chords = [220, 261.63, 329.63, 392.0];

  for (let i = 0; i < total; i++) {
    const t = i / sampleRate;
    const beatPhase = (t * beatHz) % 1;
    const kickEnv = Math.exp(-beatPhase * 9);
    const kickFreq = 52 + 95 * Math.exp(-beatPhase * 22);
    const kick = Math.sin(2 * Math.PI * kickFreq * t) * kickEnv * 0.55;

    const chordIdx = Math.floor(t / 2) % chords.length;
    const f0 = chords[chordIdx];
    const pad =
      (Math.sin(2 * Math.PI * f0 * t) * 0.16 +
        Math.sin(2 * Math.PI * (f0 * 1.5) * t) * 0.1 +
        Math.sin(2 * Math.PI * (f0 * 2) * t) * 0.06) *
      (0.75 + 0.25 * Math.sin(t * 2.1));

    pcm[i] = Math.max(-0.95, Math.min(0.95, kick + pad));
  }
  return pcm;
}

/**
 * Downsamples PCM samples into normalized 0..1 waveform peak buckets for the interactive clip scrubber.
 */
export function extractWaveformPeaks(pcm: Float32Array, bucketCount = 140): Float32Array {
  const out = new Float32Array(bucketCount);
  if (pcm.length === 0 || bucketCount <= 0) return out;
  const step = pcm.length / bucketCount;
  let globalMax = 1e-4;

  for (let b = 0; b < bucketCount; b++) {
    const start = Math.floor(b * step);
    const end = Math.min(pcm.length, Math.max(start + 1, Math.floor((b + 1) * step)));
    let peak = 0;
    for (let i = start; i < end; i++) {
      const v = Math.abs(pcm[i]);
      if (v > peak) peak = v;
    }
    out[b] = peak;
    if (peak > globalMax) globalMax = peak;
  }

  for (let b = 0; b < bucketCount; b++) {
    out[b] = Math.min(1, out[b] / globalMax);
  }
  return out;
}

const FFT_SIZE = 512;
const HANN_WINDOW = (() => {
  const w = new Float32Array(FFT_SIZE);
  for (let i = 0; i < FFT_SIZE; i++) {
    w[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1)));
  }
  return w;
})();

function radix2FftMagnitude(re: Float32Array, im: Float32Array, magsOut: Float32Array): void {
  const n = FFT_SIZE;
  // Bit-reversal permutation
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
    let m = n >> 1;
    while (m >= 1 && j >= m) {
      j -= m;
      m >>= 1;
    }
    j += m;
  }

  // Cooley-Tukey butterfly stages
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wReStep = Math.cos(angle);
    const wImStep = Math.sin(angle);
    for (let start = 0; start < n; start += len) {
      let wRe = 1;
      let wIm = 0;
      for (let k = 0; k < half; k++) {
        const even = start + k;
        const odd = even + half;
        const tRe = wRe * re[odd] - wIm * im[odd];
        const tIm = wRe * im[odd] + wIm * re[odd];
        re[odd] = re[even] - tRe;
        im[odd] = im[even] - tIm;
        re[even] += tRe;
        im[even] += tIm;
        const nextRe = wRe * wReStep - wIm * wImStep;
        wIm = wRe * wImStep + wIm * wReStep;
        wRe = nextRe;
      }
    }
  }

  const halfN = n >> 1;
  for (let i = 0; i < halfN; i++) {
    const mag = Math.hypot(re[i], im[i]) / (halfN * 0.45);
    magsOut[i] = Math.min(1, Math.pow(mag, 0.55));
  }
}

/**
 * Deterministic frame-by-frame Radix-2 FFT + waveform + bass-beat energy extractor
 * for reproducible offline video rendering.
 */
export function computeDeterministicSpectrumFrame(
  pcm: Float32Array,
  sampleRate: number,
  timeSec: number,
  prevBins: Float32Array | null,
  smoothing = 0.72
): DeterministicFftFrame {
  const bands = 64;
  const waveLen = 128;
  const bins = new Float32Array(bands);
  const waveform = new Float32Array(waveLen);

  const center = Math.max(0, Math.min(pcm.length - 1, Math.round(timeSec * sampleRate)));
  const start = Math.max(0, Math.min(pcm.length - FFT_SIZE, center - (FFT_SIZE >> 1)));

  const re = new Float32Array(FFT_SIZE);
  const im = new Float32Array(FFT_SIZE);
  const mags = new Float32Array(FFT_SIZE >> 1);

  for (let i = 0; i < FFT_SIZE; i++) {
    const sample = start + i < pcm.length ? pcm[start + i] : 0;
    re[i] = sample * HANN_WINDOW[i];
  }

  radix2FftMagnitude(re, im, mags);

  // Map logarithmic-like frequency slices into 64 display bands
  for (let b = 0; b < bands; b++) {
    const lo = Math.floor(Math.pow(b / bands, 1.45) * ((FFT_SIZE >> 1) - 4));
    const hi = Math.max(lo + 1, Math.floor(Math.pow((b + 1) / bands, 1.45) * ((FFT_SIZE >> 1) - 2)));
    let peak = 0;
    for (let k = lo; k < hi && k < mags.length; k++) {
      if (mags[k] > peak) peak = mags[k];
    }
    const prev = prevBins ? prevBins[b] : 0;
    bins[b] = prev * smoothing + peak * (1 - smoothing);
  }

  for (let i = 0; i < waveLen; i++) {
    const idx = start + Math.floor((i / waveLen) * FFT_SIZE);
    waveform[i] = idx >= 0 && idx < pcm.length ? pcm[idx] : 0;
  }

  // Low-frequency bass pulse from first 6 bins
  let bassSum = 0;
  for (let i = 0; i < 6; i++) bassSum += bins[i];
  const bassEnergy = Math.min(1, bassSum / 4.2);

  return { bins, waveform, bassEnergy };
}

function parseTimestampSec(raw: string): number {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':').map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

function buildWordTokens(text: string, startSec: number, endSec: number): CaptionWordToken[] {
  const wordsRaw = text.trim().split(/\s+/).filter(Boolean);
  if (wordsRaw.length === 0) return [];
  const span = Math.max(0.05, endSec - startSec);
  const totalChars = wordsRaw.reduce((acc, w) => acc + Math.max(1, w.length), 0);

  let cursor = startSec;
  return wordsRaw.map((word) => {
    const weight = Math.max(1, word.length) / Math.max(1, totalChars);
    const dur = span * weight;
    const token: CaptionWordToken = {
      text: word,
      startSec: cursor,
      endSec: cursor + dur,
    };
    cursor += dur;
    return token;
  });
}

/**
 * Parses SRT, WebVTT, or plain multi-line lyrics into time-synced cues with word-by-word tokens.
 */
export function parseCaptionsInput(raw: string, clipDurationSec: number): CaptionCue[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const timeRangeRegex =
    /((?:\d{1,2}:)?\d{1,2}:\d{2}[,.]\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{1,2}:\d{2}[,.]\d{1,3})/;

  if (timeRangeRegex.test(trimmed)) {
    const blocks = trimmed
      .replace(/^WEBVTT[^\n]*\n*/i, '')
      .split(/\r?\n\s*\r?\n/);
    const cues: CaptionCue[] = [];
    for (let i = 0; i < blocks.length; i++) {
      const lines = blocks[i].split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const timeLineIdx = lines.findIndex((l) => timeRangeRegex.test(l));
      if (timeLineIdx === -1) continue;
      const m = lines[timeLineIdx].match(timeRangeRegex);
      if (!m) continue;
      const startSec = parseTimestampSec(m[1]);
      const endSec = Math.max(startSec + 0.25, parseTimestampSec(m[2]));
      const text = lines
        .slice(timeLineIdx + 1)
        .join(' ')
        .replace(/<[^>]+>/g, '')
        .trim();
      if (!text) continue;
      cues.push({
        id: `cue-${cues.length}`,
        startSec,
        endSec,
        text,
        words: buildWordTokens(text, startSec, endSec),
      });
    }
    return cues;
  }

  // Plain text / lyrics lines -> distribute evenly across clip duration
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const step = Math.max(0.5, clipDurationSec / lines.length);
  return lines.map((line, i) => {
    const startSec = i * step;
    const endSec = i === lines.length - 1 ? Math.max(startSec + step, clipDurationSec) : (i + 1) * step;
    return {
      id: `line-${i}`,
      startSec,
      endSec,
      text: line,
      words: buildWordTokens(line, startSec, endSec),
    };
  });
}

/**
 * Generates an SRT transcript string from manual tap-to-sync timestamps for live saving into captionsRaw.
 */
export function buildSrtFromTapTimestamps(
  lines: readonly string[],
  tapStartTimesSec: readonly number[],
  clipDurationSec: number
): string {
  const formatSrtTime = (sec: number): string => {
    const clamped = Math.max(0, sec);
    const hrs = Math.floor(clamped / 3600);
    const mins = Math.floor((clamped % 3600) / 60);
    const secs = Math.floor(clamped % 60);
    const ms = Math.round((clamped - Math.floor(clamped)) * 1000);
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(
      2,
      '0'
    )},${String(Math.min(999, ms)).padStart(3, '0')}`;
  };

  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i].trim();
    if (!text) continue;
    const start = tapStartTimesSec[i] ?? (i / Math.max(1, lines.length)) * clipDurationSec;
    const nextStart =
      tapStartTimesSec[i + 1] !== undefined
        ? Math.max(start + 0.35, tapStartTimesSec[i + 1])
        : Math.max(start + 0.8, clipDurationSec);
    out.push(`${i + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(nextStart)}\n${text}`);
  }
  return out.join('\n\n');
}

export function isRtlCaptionText(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text);
}
