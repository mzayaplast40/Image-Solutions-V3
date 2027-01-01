import {
  scanPagesForSensitiveData,
  type SensitiveFindingItem,
  type SensitiveScanOptions,
} from '../lib/pdfRedactProEngine.ts';
import type { PdfExtractedPageText } from '../lib/pdfExtractEngine.ts';

export interface PdfRedactWorkerRequest {
  requestId: number;
  type: 'scan-sensitive-data';
  pages: PdfExtractedPageText[];
  options: SensitiveScanOptions;
}

export interface PdfRedactWorkerResponse {
  requestId: number;
  ok: boolean;
  findings?: SensitiveFindingItem[];
  error?: string;
}

const workerScope = self as unknown as {
  onmessage: ((ev: MessageEvent<PdfRedactWorkerRequest>) => void) | null;
  postMessage: (msg: PdfRedactWorkerResponse) => void;
};

workerScope.onmessage = (event: MessageEvent<PdfRedactWorkerRequest>) => {
  const req = event.data;
  try {
    if (req.type === 'scan-sensitive-data') {
      const findings = scanPagesForSensitiveData(req.pages, req.options);
      workerScope.postMessage({
        requestId: req.requestId,
        ok: true,
        findings,
      });
    }
  } catch (err) {
    workerScope.postMessage({
      requestId: req.requestId,
      ok: false,
      error: err instanceof Error ? err.message : 'Pattern worker failed.',
    });
  }
};
