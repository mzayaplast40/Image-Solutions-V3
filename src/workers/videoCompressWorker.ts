/// <reference lib="webworker" />

import {
  computeNextPassAdjustment,
  computeTargetBitrateBudget,
  resolveContainerForCodec,
  type CompressionPassSummary,
  type TargetResolutionCap,
  type TargetVideoCodec,
  type WorkerCancelRequest,
  type WorkerCompressRequest,
  type WorkerOutboundMessage,
} from '../lib/videoTargetSizeEngine.ts';
import { computeScaledVideoDimensions } from '../lib/videoCompressorEngine.ts';

let activeCancelFn: (() => Promise<void>) | null = null;
let isCancelled = false;

function mapCodecToMediabunny(codec: TargetVideoCodec): 'avc' | 'vp9' | 'av1' {
  if (codec === 'vp9') return 'vp9';
  if (codec === 'av1') return 'av1';
  return 'avc';
}

function post(msg: WorkerOutboundMessage, transfer?: Transferable[]) {
  if (transfer && transfer.length > 0) {
    self.postMessage(msg, transfer);
  } else {
    self.postMessage(msg);
  }
}

self.onmessage = async (ev: MessageEvent<WorkerCompressRequest | WorkerCancelRequest>) => {
  const data = ev.data;
  if (data.type === 'cancel') {
    isCancelled = true;
    if (activeCancelFn) {
      await activeCancelFn().catch(() => {});
    }
    return;
  }

  isCancelled = false;
  const { file, durationSec, srcWidth, srcHeight, options, capabilities } = data;
  const MAX_PASSES = 3;

  try {
    post({
      type: 'progress',
      payload: {
        passIndex: 1,
        maxPasses: MAX_PASSES,
        passPercent: 2,
        overallPercent: 2,
        etaSeconds: null,
        phase: 'probing',
      },
    });

    const mediabunny = await import('mediabunny');
    const {
      ALL_FORMATS,
      BlobSource,
      BufferTarget,
      Conversion,
      Input,
      Mp4OutputFormat,
      Output,
      WebMOutputFormat,
    } = mediabunny;

    // Select compatible codec
    let selectedCodec: TargetVideoCodec = options.codec;
    const isSelectedSupported =
      (selectedCodec === 'h264' && capabilities.h264.supported) ||
      (selectedCodec === 'vp9' && capabilities.vp9.supported) ||
      (selectedCodec === 'av1' && capabilities.av1.supported);

    if (!isSelectedSupported) {
      if (capabilities.h264.supported) selectedCodec = 'h264';
      else if (capabilities.vp9.supported) selectedCodec = 'vp9';
      else if (capabilities.av1.supported) selectedCodec = 'av1';
      else {
        post({
          type: 'error',
          message: 'No WebCodecs video encoder is supported in this browser.',
          recoverableForFallback: true,
        });
        return;
      }
    }

    const hwAccel =
      options.preferHardware &&
      ((selectedCodec === 'h264' && capabilities.h264.hardwareAccelerated) ||
        (selectedCodec === 'vp9' && capabilities.vp9.hardwareAccelerated) ||
        (selectedCodec === 'av1' && capabilities.av1.hardwareAccelerated));

    const { extension, mimeType } = resolveContainerForCodec(selectedCodec);
    const budget = computeTargetBitrateBudget({
      targetMB: options.targetMB,
      durationSec,
      audioMode: options.audioMode,
    });

    let shortSideCap: Exclude<TargetResolutionCap, 'original'> | null =
      options.resolutionCap === 'original' ? null : options.resolutionCap;
    let fpsCap: number = options.fpsCap === 'original' ? 30 : options.fpsCap;
    let videoBitrateBps = budget.videoBitrateBps;
    let audioBitrateBps = budget.audioBitrateBps;

    const passes: CompressionPassSummary[] = [];
    let bestBuffer: ArrayBuffer | null = null;
    let bestWidth = srcWidth || 1280;
    let bestHeight = srcHeight || 720;
    let bestFps = fpsCap;
    let bestVideoBps = videoBitrateBps;
    let bestAudioBps = audioBitrateBps;
    let achievedTarget = false;

    for (let passIndex = 1; passIndex <= MAX_PASSES; passIndex++) {
      if (isCancelled) return;

      const passStartMs = performance.now();
      const scaled = computeScaledVideoDimensions(srcWidth || 1280, srcHeight || 720, shortSideCap);

      const input = new Input({
        formats: ALL_FORMATS,
        source: new BlobSource(file),
      });

      try {
        const target = new BufferTarget();
        const output = new Output({
          format:
            extension === 'mp4'
              ? new Mp4OutputFormat({ fastStart: 'in-memory' })
              : new WebMOutputFormat(),
          target,
        });

        const audioCodec =
          extension === 'mp4'
            ? capabilities.aacAudio
              ? 'aac'
              : capabilities.opusAudio
              ? 'opus'
              : undefined
            : capabilities.opusAudio
            ? 'opus'
            : undefined;

        const shouldDiscardAudio = options.audioMode === 'mute' || !audioCodec;

        const conversion = await Conversion.init({
          input,
          output,
          showWarnings: false,
          copy: false,
          video: {
            width: scaled.width,
            height: scaled.height,
            fit: 'contain',
            frameRate: options.fpsCap === 'original' && passIndex === 1 ? undefined : fpsCap,
            codec: mapCodecToMediabunny(selectedCodec),
            bitrate: videoBitrateBps,
            hardwareAcceleration: hwAccel ? 'prefer-hardware' : 'no-preference',
            forceTranscode: true,
          },
          audio: shouldDiscardAudio
            ? { discard: true }
            : {
                codec: audioCodec,
                numberOfChannels: options.audioMode === 'mono-voice' ? 1 : 2,
                bitrate: audioBitrateBps,
                forceTranscode: true,
              },
        });

        if (!conversion.isValid) {
          throw new Error('Conversion configuration is invalid for this video file.');
        }

        activeCancelFn = () => conversion.cancel();

        conversion.onProgress = (ratio: number) => {
          const clampedRatio = Math.min(1, Math.max(0, ratio));
          const elapsedSec = (performance.now() - passStartMs) / 1000;
          const etaSeconds =
            clampedRatio > 0.04
              ? Math.max(0, Math.ceil((elapsedSec / clampedRatio) * (1 - clampedRatio)))
              : null;
          const passPercent = Math.min(99, Math.round(clampedRatio * 100));
          post({
            type: 'progress',
            payload: {
              passIndex,
              maxPasses: MAX_PASSES,
              passPercent,
              overallPercent: passIndex === 1 ? passPercent : Math.min(99, Math.round(60 + clampedRatio * 39)),
              etaSeconds,
              phase: passIndex === 1 ? 'encoding' : 're-encoding',
            },
          });
        };

        await conversion.execute();
        activeCancelFn = null;

        if (isCancelled) return;

        const arrayBuffer = target.buffer;
        if (!arrayBuffer || arrayBuffer.byteLength === 0) {
          throw new Error('Muxer returned an empty video buffer.');
        }

        const withinTarget = arrayBuffer.byteLength <= budget.targetBytes;
        passes.push({
          passIndex,
          width: scaled.width,
          height: scaled.height,
          fps: fpsCap,
          videoBitrateBps,
          audioBitrateBps: shouldDiscardAudio ? 0 : audioBitrateBps,
          outputBytes: arrayBuffer.byteLength,
          withinTarget,
          durationMs: Math.round(performance.now() - passStartMs),
        });

        // Keep smallest output achieved so far
        if (!bestBuffer || arrayBuffer.byteLength < bestBuffer.byteLength) {
          bestBuffer = arrayBuffer;
          bestWidth = scaled.width;
          bestHeight = scaled.height;
          bestFps = fpsCap;
          bestVideoBps = videoBitrateBps;
          bestAudioBps = shouldDiscardAudio ? 0 : audioBitrateBps;
        }

        if (withinTarget) {
          achievedTarget = true;
          break;
        }

        if (passIndex < MAX_PASSES) {
          post({
            type: 'progress',
            payload: {
              passIndex,
              maxPasses: MAX_PASSES,
              passPercent: 100,
              overallPercent: 60,
              etaSeconds: null,
              phase: 'verifying',
            },
          });
          const nextPlan = computeNextPassAdjustment({
            targetBytes: budget.targetBytes,
            actualBytes: arrayBuffer.byteLength,
            currentVideoBitrateBps: videoBitrateBps,
            currentAudioBitrateBps: audioBitrateBps,
            currentShortSideCap: shortSideCap,
            currentFps: fpsCap,
            passIndex,
          });
          if (!nextPlan) break;
          videoBitrateBps = nextPlan.videoBitrateBps;
          audioBitrateBps = nextPlan.audioBitrateBps;
          shortSideCap = nextPlan.shortSideCap;
          fpsCap = nextPlan.fpsCap;
        }
      } finally {
        activeCancelFn = null;
        input.dispose();
      }
    }

    if (!bestBuffer) {
      post({
        type: 'error',
        message: 'Video compression produced no output buffer.',
        recoverableForFallback: true,
      });
      return;
    }

    post(
      {
        type: 'done',
        payload: {
          buffer: bestBuffer,
          mimeType,
          extension,
          codec: selectedCodec,
          width: bestWidth,
          height: bestHeight,
          fps: bestFps,
          durationSec,
          videoBitrateBps: bestVideoBps,
          audioBitrateBps: bestAudioBps,
          withinTarget: achievedTarget,
          hardwareAccelerated: hwAccel,
          passes,
        },
      },
      [bestBuffer]
    );
  } catch (err) {
    if (isCancelled) return;
    const message = err instanceof Error ? err.message : String(err);
    post({
      type: 'error',
      message: message || 'WebCodecs compression failed inside worker.',
      recoverableForFallback: true,
    });
  }
};
