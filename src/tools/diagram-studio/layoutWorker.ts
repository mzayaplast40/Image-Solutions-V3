import { analyzeDiagramHealth, runAutoLayout } from './layoutEngine.ts';
import type { WorkerLayoutRequest, WorkerLayoutResponse } from './types.ts';

self.onmessage = async (event: MessageEvent<WorkerLayoutRequest>) => {
  const req = event.data;
  try {
    if (req.type === 'layout') {
      const t0 = performance.now();
      const nextDoc = await runAutoLayout(req.document, req.options);
      const res: WorkerLayoutResponse = {
        type: 'layout-result',
        requestId: req.requestId,
        document: nextDoc,
        durationMs: Math.round(performance.now() - t0),
      };
      self.postMessage(res);
    } else if (req.type === 'health-check') {
      const issues = analyzeDiagramHealth(req.document);
      const res: WorkerLayoutResponse = {
        type: 'health-result',
        requestId: req.requestId,
        issues,
      };
      self.postMessage(res);
    }
  } catch (err) {
    const res: WorkerLayoutResponse = {
      type: 'error',
      requestId: req.requestId,
      message: err instanceof Error ? err.message : 'Worker layout error',
    };
    self.postMessage(res);
  }
};
