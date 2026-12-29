/**
 * Zero-dependency WebAudio synthesis, waveform peak extraction,
 * deterministic OfflineAudioContext soundtrack rendering, and live preview sync.
 */

export type HookSoundKind =
  | 'whoosh'
  | 'riser'
  | 'bass-drop'
  | 'camera-click'
  | 'sparkle';

export interface AudioHookEvent {
  id: string;
  kind: HookSoundKind;
  timeSec: number;
  volume: number; // 0..1
}

function createNoiseBuffer(ctx: BaseAudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const channel = buffer.getChannelData(0);
  // Deterministic PRNG (xorshift32) so OfflineAudioContext renders identically
  let seed = 0x13579bdf;
  for (let i = 0; i < length; i++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    channel[i] = ((seed >>> 0) / 0xffffffff) * 2 - 1;
  }
  return buffer;
}

export function scheduleHookSound(
  ctx: BaseAudioContext,
  destination: AudioNode,
  kind: HookSoundKind,
  startTime: number,
  volume: number
): void {
  const safeStart = Math.max(0, startTime);
  const gainLevel = Math.max(0, Math.min(1, volume));
  if (gainLevel <= 0.001) return;

  if (kind === 'whoosh') {
    const dur = 0.52;
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.6, safeStart);
    filter.frequency.setValueAtTime(280, safeStart);
    filter.frequency.exponentialRampToValueAtTime(2600, safeStart + dur * 0.5);
    filter.frequency.exponentialRampToValueAtTime(420, safeStart + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, safeStart);
    g.gain.linearRampToValueAtTime(gainLevel * 0.65, safeStart + dur * 0.42);
    g.gain.exponentialRampToValueAtTime(0.001, safeStart + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(destination);
    src.start(safeStart);
    src.stop(safeStart + dur + 0.02);
    return;
  }

  if (kind === 'riser') {
    const dur = 1.25;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(90, safeStart);
    osc.frequency.exponentialRampToValueAtTime(620, safeStart + dur);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260, safeStart);
    filter.frequency.exponentialRampToValueAtTime(4200, safeStart + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, safeStart);
    g.gain.exponentialRampToValueAtTime(gainLevel * 0.35, safeStart + dur * 0.92);
    g.gain.linearRampToValueAtTime(0.0001, safeStart + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(destination);
    osc.start(safeStart);
    osc.stop(safeStart + dur + 0.02);
    return;
  }

  if (kind === 'bass-drop') {
    const dur = 0.65;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, safeStart);
    osc.frequency.exponentialRampToValueAtTime(38, safeStart + dur * 0.85);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, safeStart);
    g.gain.linearRampToValueAtTime(gainLevel * 0.95, safeStart + 0.014);
    g.gain.exponentialRampToValueAtTime(0.001, safeStart + dur);

    // Subtle transient punch click
    const punch = ctx.createBufferSource();
    punch.buffer = createNoiseBuffer(ctx, 0.06);
    const punchFilter = ctx.createBiquadFilter();
    punchFilter.type = 'lowpass';
    punchFilter.frequency.setValueAtTime(1400, safeStart);
    const punchGain = ctx.createGain();
    punchGain.gain.setValueAtTime(gainLevel * 0.45, safeStart);
    punchGain.gain.exponentialRampToValueAtTime(0.001, safeStart + 0.055);

    osc.connect(g);
    g.connect(destination);
    punch.connect(punchFilter);
    punchFilter.connect(punchGain);
    punchGain.connect(destination);

    osc.start(safeStart);
    osc.stop(safeStart + dur + 0.02);
    punch.start(safeStart);
    punch.stop(safeStart + 0.07);
    return;
  }

  if (kind === 'camera-click') {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, 0.08);
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1900, safeStart);

    const g = ctx.createGain();
    g.gain.setValueAtTime(gainLevel * 0.65, safeStart);
    g.gain.exponentialRampToValueAtTime(0.001, safeStart + 0.032);
    g.gain.setValueAtTime(gainLevel * 0.4, safeStart + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, safeStart + 0.075);

    src.connect(filter);
    filter.connect(g);
    g.connect(destination);
    src.start(safeStart);
    src.stop(safeStart + 0.085);
    return;
  }

  // sparkle
  const freqs = [1568, 2093, 2637, 3136];
  freqs.forEach((f, idx) => {
    const t0 = safeStart + idx * 0.055;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, t0);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(gainLevel * 0.24, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.34);

    osc.connect(g);
    g.connect(destination);
    osc.start(t0);
    osc.stop(t0 + 0.36);
  });
}

export function extractAudioWaveformPeaks(
  buffer: AudioBuffer,
  bucketCount = 140
): Float32Array {
  const safeBuckets = Math.max(16, Math.min(512, bucketCount));
  const peaks = new Float32Array(safeBuckets);
  const channels = buffer.numberOfChannels;
  const totalSamples = buffer.length;
  if (totalSamples === 0 || channels === 0) return peaks;

  const blockSize = Math.max(1, Math.floor(totalSamples / safeBuckets));
  for (let b = 0; b < safeBuckets; b++) {
    const start = b * blockSize;
    const end = Math.min(totalSamples, start + blockSize);
    let maxAbs = 0;
    for (let ch = 0; ch < channels; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = start; i < end; i++) {
        const v = Math.abs(data[i]);
        if (v > maxAbs) maxAbs = v;
      }
    }
    peaks[b] = maxAbs;
  }
  return peaks;
}

export async function renderSoundtrackOffline(params: {
  durationSec: number;
  hooks: AudioHookEvent[];
  uploadedBuffer: AudioBuffer | null;
  uploadedGain: number;
  uploadedOffsetSec: number;
  sampleRate?: number;
}): Promise<AudioBuffer> {
  const sr = params.sampleRate ?? 48000;
  const totalFrames = Math.max(sr * 0.5, Math.ceil(params.durationSec * sr));
  const offline = new OfflineAudioContext(2, totalFrames, sr);
  const master = offline.createGain();
  master.gain.setValueAtTime(0.9, 0);
  master.connect(offline.destination);

  if (params.uploadedBuffer && params.uploadedGain > 0.001) {
    const trackSrc = offline.createBufferSource();
    trackSrc.buffer = params.uploadedBuffer;
    const trackGain = offline.createGain();
    trackGain.gain.setValueAtTime(Math.max(0, Math.min(1, params.uploadedGain)), 0);
    trackSrc.connect(trackGain);
    trackGain.connect(master);
    const offset = Math.max(0, Math.min(params.uploadedBuffer.duration, params.uploadedOffsetSec));
    trackSrc.start(0, offset, params.durationSec);
  }

  for (const hook of params.hooks) {
    if (hook.timeSec <= params.durationSec) {
      scheduleHookSound(offline, master, hook.kind, hook.timeSec, hook.volume);
    }
  }

  return offline.startRendering();
}

export class RevealPreviewAudioController {
  private ctx: AudioContext | null = null;
  private activeSource: AudioBufferSourceNode | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioCtor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  playOneShot(kind: HookSoundKind, volume = 0.75): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    scheduleHookSound(ctx, ctx.destination, kind, ctx.currentTime + 0.01, volume);
  }

  playTimeline(params: {
    startOffsetSec: number;
    durationSec: number;
    hooks: AudioHookEvent[];
    uploadedBuffer: AudioBuffer | null;
    uploadedGain: number;
    uploadedOffsetSec: number;
  }): void {
    this.stop();
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.02;

    if (params.uploadedBuffer && params.uploadedGain > 0.001) {
      const src = ctx.createBufferSource();
      src.buffer = params.uploadedBuffer;
      const g = ctx.createGain();
      g.gain.setValueAtTime(Math.max(0, Math.min(1, params.uploadedGain)), now);
      src.connect(g);
      g.connect(ctx.destination);
      const trackStart = Math.max(0, params.uploadedOffsetSec + params.startOffsetSec);
      const remaining = Math.max(0.05, params.durationSec - params.startOffsetSec);
      if (trackStart < params.uploadedBuffer.duration) {
        src.start(now, trackStart, remaining);
      }
      this.activeSource = src;
    }

    for (const hook of params.hooks) {
      if (hook.timeSec >= params.startOffsetSec && hook.timeSec <= params.durationSec) {
        const delay = hook.timeSec - params.startOffsetSec;
        scheduleHookSound(ctx, ctx.destination, hook.kind, now + delay, hook.volume);
      }
    }
  }

  stop(): void {
    if (this.activeSource) {
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Already stopped
      }
      this.activeSource = null;
    }
  }

  dispose(): void {
    this.stop();
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => undefined);
    }
    this.ctx = null;
  }
}
