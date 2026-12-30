import { computeDeterministicSpectrumFrame } from './audiogramDspAndCaptions.ts';
import { renderAudiogramFrame } from './audiogramRenderer.ts';
import type { AudiogramSettings, CaptionCue } from './audiogramTypes.ts';

type ExportWorkerInitMsg = {
  type: 'init';
  width: number;
  height: number;
  clipDurationSec: number;
  fps: number;
  pcmBuffer: ArrayBuffer;
  sampleRate: number;
  settings: AudiogramSettings;
  cues: CaptionCue[];
  coverBitmap: ImageBitmap | null;
  logoBitmap: ImageBitmap | null;
};

type ExportWorkerRenderMsg = {
  type: 'render';
  frameIndex: number;
};

type ExportWorkerDisposeMsg = {
  type: 'dispose';
};

export type AudiogramExportWorkerRequest =
  | ExportWorkerInitMsg
  | ExportWorkerRenderMsg
  | ExportWorkerDisposeMsg;

export type AudiogramExportWorkerResponse =
  | { type: 'ready' }
  | { type: 'frame'; bitmap: ImageBitmap }
  | { type: 'error'; message: string };

let canvas: OffscreenCanvas | null = null;
let ctx: OffscreenCanvasRenderingContext2D | null = null;
let width = 720;
let height = 1280;
let clipDurationSec = 15;
let fps = 30;
let pcm = new Float32Array(0);
let sampleRate = 48000;
let settings: AudiogramSettings | null = null;
let cues: CaptionCue[] = [];
let coverBitmap: ImageBitmap | null = null;
let logoBitmap: ImageBitmap | null = null;
let prevBins: Float32Array | null = null;

function disposeResources(): void {
  if (coverBitmap) {
    coverBitmap.close();
    coverBitmap = null;
  }
  if (logoBitmap) {
    logoBitmap.close();
    logoBitmap = null;
  }
  prevBins = null;
  ctx = null;
  canvas = null;
}

self.onmessage = (event: MessageEvent<AudiogramExportWorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'dispose') {
      disposeResources();
      return;
    }

    if (msg.type === 'init') {
      disposeResources();
      width = msg.width;
      height = msg.height;
      clipDurationSec = msg.clipDurationSec;
      fps = msg.fps;
      pcm = new Float32Array(msg.pcmBuffer);
      sampleRate = msg.sampleRate;
      settings = msg.settings;
      cues = msg.cues;
      coverBitmap = msg.coverBitmap;
      logoBitmap = msg.logoBitmap;
      prevBins = null;

      canvas = new OffscreenCanvas(width, height);
      ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('OffscreenCanvas 2D unavailable');

      const readyMsg: AudiogramExportWorkerResponse = { type: 'ready' };
      self.postMessage(readyMsg);
      return;
    }

    if (msg.type === 'render') {
      if (!canvas || !ctx || !settings) {
        throw new Error('Audiogram export worker not initialized');
      }
      const localTimeSec = msg.frameIndex / Math.max(1, fps);
      const fftFrame = computeDeterministicSpectrumFrame(
        pcm,
        sampleRate,
        localTimeSec,
        prevBins,
        settings.smoothing
      );
      prevBins = fftFrame.bins;

      renderAudiogramFrame(
        ctx,
        width,
        height,
        fftFrame,
        settings,
        {
          coverImage: coverBitmap,
          logoImage: logoBitmap,
          cues,
        },
        localTimeSec,
        clipDurationSec,
        true
      );

      const bitmap = canvas.transferToImageBitmap();
      const frameMsg: AudiogramExportWorkerResponse = { type: 'frame', bitmap };
      self.postMessage(frameMsg, [bitmap]);
    }
  } catch (err) {
    const errMsg: AudiogramExportWorkerResponse = {
      type: 'error',
      message: err instanceof Error ? err.message : 'Audiogram worker error',
    };
    self.postMessage(errMsg);
  }
};
