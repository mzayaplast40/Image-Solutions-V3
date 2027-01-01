import {
  buildLayoutAwareDocx,
  buildMarkdownFromLayout,
  buildPlainTextFromLayout,
  reconstructPdfLayout,
  type PdfExtractedImageAsset,
  type PdfRichTextToken,
  type PdfRulingSegment,
  type ReconstructedDocument,
  type WordPdfFidelityMode,
} from '../lib/wordPdfProEngine.ts';

export interface WordPdfWorkerBuildRequest {
  id: string;
  type: 'RECONSTRUCT_AND_BUILD_DOCX';
  payload: {
    pageCount: number;
    tokensByPage: Record<number, PdfRichTextToken[]>;
    rulingsByPage: Record<number, PdfRulingSegment[]>;
    imagesByPage: Record<number, PdfExtractedImageAsset[]>;
    pageDimensionsPt: Record<number, { widthPt: number; heightPt: number }>;
    fidelityMode: WordPdfFidelityMode;
    docTitle: string;
    forceRtl?: boolean;
  };
}

export type WordPdfWorkerResponse =
  | { id: string; type: 'PROGRESS'; percent: number; stage: 'layout' | 'docx' | 'exports' }
  | {
      id: string;
      type: 'RESULT';
      reconstructed: ReconstructedDocument;
      docxBytes: Uint8Array;
      markdownText: string;
      plainText: string;
    }
  | { id: string; type: 'ERROR'; message: string };

const workerScope = self as unknown as {
  onmessage: ((ev: MessageEvent<WordPdfWorkerBuildRequest>) => void) | null;
  postMessage: (msg: WordPdfWorkerResponse, transfer?: Transferable[]) => void;
};

workerScope.onmessage = async (ev: MessageEvent<WordPdfWorkerBuildRequest>) => {
  const req = ev.data;
  if (!req || req.type !== 'RECONSTRUCT_AND_BUILD_DOCX') return;

  try {
    workerScope.postMessage({ id: req.id, type: 'PROGRESS', percent: 25, stage: 'layout' });
    const reconstructed = reconstructPdfLayout({
      pageCount: req.payload.pageCount,
      tokensByPage: req.payload.tokensByPage,
      rulingsByPage: req.payload.rulingsByPage,
      imagesByPage: req.payload.imagesByPage,
      pageDimensionsPt: req.payload.pageDimensionsPt,
      forceRtl: req.payload.forceRtl,
    });

    workerScope.postMessage({ id: req.id, type: 'PROGRESS', percent: 65, stage: 'docx' });
    const docxBytes = await buildLayoutAwareDocx({
      reconstructed,
      fidelityMode: req.payload.fidelityMode,
      docTitle: req.payload.docTitle,
      forceRtl: req.payload.forceRtl,
    });

    workerScope.postMessage({ id: req.id, type: 'PROGRESS', percent: 90, stage: 'exports' });
    const markdownText = buildMarkdownFromLayout(reconstructed);
    const plainText = buildPlainTextFromLayout(reconstructed);

    workerScope.postMessage(
      {
        id: req.id,
        type: 'RESULT',
        reconstructed,
        docxBytes,
        markdownText,
        plainText,
      },
      [docxBytes.buffer]
    );
  } catch (err) {
    workerScope.postMessage({
      id: req.id,
      type: 'ERROR',
      message: err instanceof Error ? err.message : 'Word/PDF worker reconstruction failed.',
    });
  }
};
