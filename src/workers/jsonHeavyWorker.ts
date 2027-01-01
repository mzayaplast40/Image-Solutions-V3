/// <reference lib="webworker" />

import type { JsonWorkerRequest, JsonWorkerResponse } from '../lib/jsonProTypes.ts';
import { computeJsonStats, formatJson, sortJsonKeysDeep } from '../lib/jsonToolEngine.ts';
import { repairJsonString } from '../lib/jsonRepairAndBigNum.ts';
import { executeJqQuery, executeJsonPath } from '../lib/jsonQueryEngine.ts';
import { computeJsonDiff, validateJsonAgainstSchema } from '../lib/jsonSchemaAndDiff.ts';

let activeCancelReqId: number | null = null;

function post(msg: JsonWorkerResponse): void {
  self.postMessage(msg);
}

self.onmessage = (e: MessageEvent<JsonWorkerRequest>) => {
  const req = e.data;
  if (req.type === 'cancel') {
    activeCancelReqId = req.requestId;
    post({ type: 'cancelled', requestId: req.requestId });
    return;
  }

  const { requestId } = req;
  activeCancelReqId = null;

  try {
    if (req.type === 'parse-and-validate') {
      post({ type: 'progress', requestId, percent: 20, stage: 'Parsing JSON...' });
      if (activeCancelReqId === requestId) return;

      const formatted = formatJson(req.text, req.indent, req.sortKeys);
      if (!formatted.ok) {
        post({ type: 'error', requestId, message: formatted.error.message });
        return;
      }

      post({ type: 'progress', requestId, percent: 80, stage: 'Computing stats...' });
      if (activeCancelReqId === requestId) return;

      post({
        type: 'result',
        requestId,
        data: {
          output: formatted.output,
          stats: formatted.stats,
        },
      });
      return;
    }

    if (req.type === 'repair') {
      post({ type: 'progress', requestId, percent: 30, stage: 'Analyzing and repairing syntax...' });
      if (activeCancelReqId === requestId) return;

      const report = repairJsonString(req.text);
      post({ type: 'result', requestId, data: report });
      return;
    }

    if (req.type === 'query') {
      post({ type: 'progress', requestId, percent: 25, stage: 'Parsing data...' });
      if (activeCancelReqId === requestId) return;

      const data = JSON.parse(req.text) as unknown;
      post({ type: 'progress', requestId, percent: 60, stage: 'Running query filter...' });
      if (activeCancelReqId === requestId) return;

      const result =
        req.mode === 'jsonpath'
          ? executeJsonPath(data, req.query)
          : executeJqQuery(data, req.query);

      post({ type: 'result', requestId, data: result });
      return;
    }

    if (req.type === 'diff') {
      post({ type: 'progress', requestId, percent: 20, stage: 'Parsing Document A and B...' });
      if (activeCancelReqId === requestId) return;

      const docA = JSON.parse(req.docA) as unknown;
      const docB = JSON.parse(req.docB) as unknown;

      post({ type: 'progress', requestId, percent: 50, stage: 'Comparing structural trees...' });
      if (activeCancelReqId === requestId) return;

      const diffResult = computeJsonDiff(docA, docB, req.arrayMatchKey);
      post({ type: 'result', requestId, data: diffResult });
      return;
    }

    if (req.type === 'schema-validate') {
      post({ type: 'progress', requestId, percent: 25, stage: 'Compiling Schema...' });
      if (activeCancelReqId === requestId) return;

      const data = JSON.parse(req.dataJson) as unknown;
      const schema = JSON.parse(req.schemaJson) as unknown;

      post({ type: 'progress', requestId, percent: 65, stage: 'Validating rules...' });
      if (activeCancelReqId === requestId) return;

      const validation = validateJsonAgainstSchema(data, schema, req.draft);
      post({ type: 'result', requestId, data: validation });
      return;
    }
  } catch (err) {
    post({
      type: 'error',
      requestId,
      message: err instanceof Error ? err.message : 'Unknown worker failure',
    });
  }
};
