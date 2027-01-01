/// <reference lib="webworker" />

import type {
  CleanerWorkerRequest,
  CleanerWorkerResponse,
  EnhancedCleanResult,
} from '../lib/csvCleanerTypes.ts';
import { decodeBytes, detectDelimiter, detectFileEncoding, parseCsvFast } from '../lib/csvEncodingAndStream.ts';
import { findDuplicateClusters, resolveClusterRow } from '../lib/fuzzyDedupeEngine.ts';
import { applyRecipe, profileColumns } from '../lib/columnProfilerAndRecipe.ts';
import { parseXlsxWorkbook } from '../lib/pdfOfficeEngine.ts';

let activeCancelId: number | null = null;

function post(msg: CleanerWorkerResponse): void {
  self.postMessage(msg);
}

self.onmessage = async (e: MessageEvent<CleanerWorkerRequest>) => {
  const req = e.data;

  if (req.type === 'cancel') {
    activeCancelId = req.requestId;
    post({ type: 'cancelled', requestId: req.requestId });
    return;
  }

  const { requestId } = req;
  activeCancelId = null;

  try {
    if (req.type === 'parse_stream') {
      const { fileBytes, fileName, encoding, delimiter } = req;
      const lower = fileName.toLowerCase();

      if (lower.endsWith('.xlsx')) {
        post({
          type: 'progress',
          requestId,
          report: { phase: 'parsing', percentage: 20, processedRows: 0, totalRows: 0, message: 'Reading XLSX...' },
        });

        const wb = await parseXlsxWorkbook(fileBytes);
        if (activeCancelId === requestId) return;

        const first = wb.sheets[0];
        const allRows = first ? first.rows : [];
        const hasHeader = allRows.length > 0;
        const headers = hasHeader
          ? allRows[0].map((h, i) => h || `Column ${i + 1}`)
          : [];
        const dataRows = hasHeader ? allRows.slice(1) : allRows;

        post({
          type: 'parse_stream_success',
          requestId,
          headers,
          rows: dataRows,
          detectedEncoding: 'XLSX (Binary)',
          detectedDelimiter: ',',
          sheetName: first?.name || 'Sheet1',
        });
        return;
      }

      // CSV / TSV / TXT parsing
      post({
        type: 'progress',
        requestId,
        report: { phase: 'parsing', percentage: 10, processedRows: 0, totalRows: 0, message: 'Detecting encoding...' },
      });

      const detected = detectFileEncoding(fileBytes);
      const chosenEncoding = encoding === 'auto' ? detected.detectedEncoding : encoding;
      const text = decodeBytes(fileBytes, chosenEncoding);

      if (activeCancelId === requestId) return;

      post({
        type: 'progress',
        requestId,
        report: { phase: 'parsing', percentage: 35, processedRows: 0, totalRows: 0, message: 'Parsing rows...' },
      });

      const autoDelim = delimiter || detectDelimiter(text.slice(0, 4096));
      const parsedRows = parseCsvFast(text, autoDelim, (count) => {
        if (activeCancelId === requestId) return;
        post({
          type: 'progress',
          requestId,
          report: { phase: 'parsing', percentage: 50, processedRows: count, totalRows: count, message: `Parsed ${count} rows...` },
        });
      });

      if (activeCancelId === requestId) return;

      const hasHeader = parsedRows.length > 0;
      const headers = hasHeader
        ? parsedRows[0].map((h, i) => h.trim() || `Column ${i + 1}`)
        : [];
      const dataRows = hasHeader ? parsedRows.slice(1) : parsedRows;

      post({
        type: 'parse_stream_success',
        requestId,
        headers,
        rows: dataRows,
        detectedEncoding: chosenEncoding,
        detectedDelimiter: autoDelim,
        sheetName: fileName.replace(/\.[^/.]+$/, '') || 'Cleaned',
      });
      return;
    }

    if (req.type === 'execute_dedupe_and_profile') {
      const startTime = performance.now();
      const { headers: initialHeaders, rows: initialRows, options } = req;

      // 1. Apply cleaning recipe steps if any
      post({
        type: 'progress',
        requestId,
        report: { phase: 'deduping', percentage: 15, processedRows: 0, totalRows: initialRows.length, message: 'Applying recipe...' },
      });

      let currentHeaders = [...initialHeaders];
      let currentRows = initialRows.map((r) => [...r]);

      if (options.recipeSteps && options.recipeSteps.length > 0) {
        const recipeResult = applyRecipe(currentHeaders, currentRows, {
          version: 1,
          title: 'Active Recipe',
          createdAt: Date.now(),
          steps: options.recipeSteps,
        });
        currentHeaders = recipeResult.headers;
        currentRows = recipeResult.rows;
      }

      if (activeCancelId === requestId) return;

      // 2. Remove completely empty rows if requested
      let emptyRowsRemoved = 0;
      let nonEmptyRows: string[][] = [];
      if (options.removeEmptyRows) {
        for (const row of currentRows) {
          const isEmpty = row.every((c) => String(c ?? '').trim().length === 0);
          if (isEmpty) {
            emptyRowsRemoved++;
          } else {
            nonEmptyRows.push(row);
          }
        }
      } else {
        nonEmptyRows = currentRows;
      }

      // 3. Duplicate detection and clustering
      post({
        type: 'progress',
        requestId,
        report: { phase: 'deduping', percentage: 40, processedRows: 0, totalRows: nonEmptyRows.length, message: 'Detecting duplicates...' },
      });

      const clusters = findDuplicateClusters(nonEmptyRows, options, (processed, total) => {
        if (activeCancelId === requestId) return;
        post({
          type: 'progress',
          requestId,
          report: {
            phase: 'deduping',
            percentage: 40 + Math.round((processed / total) * 35),
            processedRows: processed,
            totalRows: total,
            message: `Comparing rows ${processed}/${total}...`,
          },
        });
      });

      if (activeCancelId === requestId) return;

      // 4. Resolve clusters into kept & removed duplicates
      const clusteredIndices = new Set<number>();
      for (const cl of clusters) {
        for (const idx of cl.rowIndices) {
          clusteredIndices.add(idx);
        }
      }

      const cleanedRows: string[][] = [];
      const removedDuplicates: string[][] = [];

      // Add non-duplicate rows
      for (let i = 0; i < nonEmptyRows.length; i++) {
        if (!clusteredIndices.has(i)) {
          cleanedRows.push(nonEmptyRows[i]);
        }
      }

      // Resolve each cluster
      for (const cl of clusters) {
        const res = resolveClusterRow(nonEmptyRows, cl.rowIndices, cl.selectedResolution);
        cleanedRows.push(res.keptRow);
        removedDuplicates.push(...res.removedRows);
      }

      // 5. Column profiling
      post({
        type: 'progress',
        requestId,
        report: { phase: 'profiling', percentage: 85, processedRows: cleanedRows.length, totalRows: cleanedRows.length, message: 'Profiling columns...' },
      });

      const profiles = profileColumns(currentHeaders, cleanedRows);
      const durationMs = Math.round((performance.now() - startTime) * 100) / 100;

      const result: EnhancedCleanResult = {
        headers: currentHeaders,
        cleanedRows,
        removedDuplicates,
        clusters,
        report: {
          totalInputRows: initialRows.length,
          headerCount: currentHeaders.length,
          cleanRowsCount: cleanedRows.length,
          duplicatesRemoved: removedDuplicates.length,
          emptyRowsRemoved,
          cellsTrimmed: 0,
          fuzzyClustersCount: clusters.length,
          fixesAppliedCount: options.recipeSteps.filter((s) => s.enabled).length,
          durationMs,
          columnProfiles: profiles,
        },
      };

      post({
        type: 'execute_success',
        requestId,
        result,
      });
      return;
    }
  } catch (err) {
    post({
      type: 'error',
      requestId,
      errorMessage: err instanceof Error ? err.message : String(err),
    });
  }
};
