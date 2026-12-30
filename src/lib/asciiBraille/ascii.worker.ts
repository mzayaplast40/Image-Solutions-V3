import { convertRgbaToAsciiArt } from './asciiEngine.ts';
import type { AsciiWorkerRequest, AsciiWorkerResponse } from './asciiTypes.ts';

let latestCancelledUpTo = 0;

self.onmessage = (event: MessageEvent<AsciiWorkerRequest>) => {
  const msg = event.data;
  if (msg.type === 'cancel') {
    if (msg.jobId > latestCancelledUpTo) {
      latestCancelledUpTo = msg.jobId;
    }
    return;
  }

  if (msg.jobId <= latestCancelledUpTo) {
    return;
  }

  const t0 = performance.now();
  try {
    const rgba = new Uint8ClampedArray(msg.rgbaBuffer);
    const output = convertRgbaToAsciiArt(
      rgba,
      msg.width,
      msg.height,
      msg.settings,
      msg.emojiPalette,
      msg.sortedCustomChars
    );

    if (msg.jobId <= latestCancelledUpTo) {
      return;
    }

    const res: AsciiWorkerResponse = {
      type: 'result',
      jobId: msg.jobId,
      output,
      elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
    };
    const transferables = [output.cellRgb.buffer];
    (self as unknown as { postMessage: (d: AsciiWorkerResponse, t: Transferable[]) => void }).postMessage(
      res,
      transferables
    );
  } catch (err) {
    const errRes: AsciiWorkerResponse = {
      type: 'error',
      jobId: msg.jobId,
      message: err instanceof Error ? err.message : 'ASCII worker error',
    };
    self.postMessage(errRes);
  }
};
