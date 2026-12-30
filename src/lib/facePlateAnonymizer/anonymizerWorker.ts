import {
  detectFacesHeuristic,
  detectPlatesHeuristic,
  mergeAndDedupeBoxes,
} from './anonymizerDetectCore.ts';
import type {
  AnonymizerWorkerRequest,
  AnonymizerWorkerResponse,
  RedactionBox,
} from './anonymizerTypes.ts';

self.onmessage = (event: MessageEvent<AnonymizerWorkerRequest>) => {
  const { requestId, width, height, rgbaBuffer, detectFaces, detectPlates } = event.data;
  try {
    const rgba = new Uint8ClampedArray(rgbaBuffer);
    const detected: RedactionBox[] = [];
    if (detectFaces) {
      detected.push(...detectFacesHeuristic(rgba, width, height));
    }
    if (detectPlates) {
      detected.push(...detectPlatesHeuristic(rgba, width, height));
    }
    const response: AnonymizerWorkerResponse = {
      requestId,
      boxes: mergeAndDedupeBoxes(detected, 0.35),
    };
    self.postMessage(response);
  } catch (err) {
    const response: AnonymizerWorkerResponse = {
      requestId,
      boxes: [],
      error: err instanceof Error ? err.message : 'Worker detection error',
    };
    self.postMessage(response);
  }
};
