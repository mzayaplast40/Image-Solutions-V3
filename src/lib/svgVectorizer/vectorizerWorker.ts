import { vectorizeRgbaBuffer } from './vectorizerCore.ts';
import type {
  VectorizerWorkerRequest,
  VectorizerWorkerResponse,
} from './vectorizerTypes.ts';

interface WorkerScopeLike {
  onmessage: ((event: MessageEvent<VectorizerWorkerRequest>) => void) | null;
  postMessage: (message: VectorizerWorkerResponse) => void;
}

const scope = self as unknown as WorkerScopeLike;

scope.onmessage = (event: MessageEvent<VectorizerWorkerRequest>) => {
  const { requestId, width, height, rgbaBuffer, options } = event.data;
  try {
    const rgba = new Uint8ClampedArray(rgbaBuffer);
    const result = vectorizeRgbaBuffer(rgba, width, height, options);
    scope.postMessage({ requestId, result });
  } catch (err) {
    scope.postMessage({
      requestId,
      error: err instanceof Error ? err.message : 'Vectorizer worker failed',
    });
  }
};
