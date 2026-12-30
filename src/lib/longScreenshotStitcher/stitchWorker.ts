import {
  computeHorizontalOverlap,
  computePanoramaShift,
  computeVerticalOverlap,
  detectRepeatingBands,
} from './stitchMath.ts';
import type {
  GrayscaleStrip,
  SeamMatchResult,
  StitchWorkerRequest,
  StitchWorkerResponse,
} from './stitchTypes.ts';

interface WorkerScopeLike {
  onmessage: ((event: MessageEvent<StitchWorkerRequest>) => void) | null;
  postMessage: (message: StitchWorkerResponse) => void;
}

const workerScope = self as unknown as WorkerScopeLike;

workerScope.onmessage = (event: MessageEvent<StitchWorkerRequest>) => {
  const { requestId, orientation, chatReceiptMode, strips: rawStrips } = event.data;

  try {
    const strips: GrayscaleStrip[] = rawStrips.map((s) => ({
      id: s.id,
      srcWidth: s.srcWidth,
      srcHeight: s.srcHeight,
      width: s.width,
      height: s.height,
      luma: new Uint8Array(s.lumaBuffer),
    }));

    const fixedBands =
      orientation === 'vertical'
        ? detectRepeatingBands(strips, chatReceiptMode)
        : { topRatio: 0, bottomRatio: 0, topConfidence: 0, bottomConfidence: 0 };

    const seams: SeamMatchResult[] = [];
    for (let i = 0; i < strips.length - 1; i++) {
      const prev = strips[i];
      const next = strips[i + 1];
      if (orientation === 'vertical') {
        seams.push(
          computeVerticalOverlap(prev, next, fixedBands.topRatio, fixedBands.bottomRatio)
        );
      } else if (orientation === 'horizontal') {
        seams.push(computeHorizontalOverlap(prev, next));
      } else {
        seams.push(computePanoramaShift(prev, next));
      }
    }

    workerScope.postMessage({
      requestId,
      fixedBands,
      seams,
    });
  } catch (err) {
    workerScope.postMessage({
      requestId,
      fixedBands: { topRatio: 0, bottomRatio: 0, topConfidence: 0, bottomConfidence: 0 },
      seams: [],
      error: err instanceof Error ? err.message : 'Stitch worker failed',
    });
  }
};
