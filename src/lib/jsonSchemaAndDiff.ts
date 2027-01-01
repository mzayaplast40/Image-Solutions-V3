import Ajv, { type ErrorObject } from 'ajv';
import Ajv2019 from 'ajv/dist/2019.js';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import type {
  JsonDiffEntry,
  JsonDiffResult,
  JsonSchemaDraft,
  JsonSchemaError,
  JsonSchemaValidationResult,
  Rfc6902PatchOp,
} from './jsonProTypes.ts';

// Cache validator instances for performance
const ajvDraft07 = new Ajv({ allErrors: true, verbose: true, strict: false });
addFormats(ajvDraft07);

const ajv2019Instance = new Ajv2019({ allErrors: true, verbose: true, strict: false });
addFormats(ajv2019Instance);

const ajv2020Instance = new Ajv2020({ allErrors: true, verbose: true, strict: false });
addFormats(ajv2020Instance);

function getAjvInstance(draft: JsonSchemaDraft): Ajv {
  if (draft === '2019-09') return ajv2019Instance;
  if (draft === '2020-12') return ajv2020Instance;
  return ajvDraft07;
}

/** Validates data against a JSON Schema document using AJV across Draft-07, 2019-09, or 2020-12. */
export function validateJsonAgainstSchema(
  data: unknown,
  schema: unknown,
  draft: JsonSchemaDraft = 'draft-07'
): JsonSchemaValidationResult {
  if (schema === null || typeof schema !== 'object') {
    return {
      valid: false,
      draft,
      errors: [
        {
          instancePath: '',
          schemaPath: '#',
          keyword: 'type',
          message: 'JSON Schema must be a valid JSON object or boolean.',
        },
      ],
    };
  }

  try {
    const ajv = getAjvInstance(draft);
    const validate = ajv.compile(schema as Record<string, unknown>);
    const valid = Boolean(validate(data));

    if (valid || !validate.errors) {
      return { valid: true, errors: [], draft };
    }

    const errors: JsonSchemaError[] = validate.errors.map((e: ErrorObject) => ({
      instancePath: e.instancePath || '/',
      schemaPath: e.schemaPath,
      keyword: e.keyword,
      message: e.message || 'Validation error',
      params: e.params as Record<string, unknown>,
    }));

    return { valid: false, errors, draft };
  } catch (err) {
    return {
      valid: false,
      draft,
      errors: [
        {
          instancePath: '',
          schemaPath: '#',
          keyword: 'schema_compilation',
          message: err instanceof Error ? err.message : 'Invalid JSON Schema syntax',
        },
      ],
    };
  }
}

/** Inferred JSON Schema structure */
export interface GeneratedJsonSchema {
  $schema: string;
  title?: string;
  type: string;
  properties?: Record<string, Record<string, unknown>>;
  required?: string[];
  items?: unknown;
  format?: string;
}

/** Generates a complete JSON Schema (Draft-07) inferred from any JSON data. */
export function generateSchemaFromJson(
  data: unknown,
  title = 'InferredSchema',
  draft: JsonSchemaDraft = 'draft-07'
): GeneratedJsonSchema {
  const schemaUri =
    draft === '2020-12'
      ? 'https://json-schema.org/draft/2020-12/schema'
      : draft === '2019-09'
      ? 'https://json-schema.org/draft/2019-09/schema'
      : 'http://json-schema.org/draft-07/schema#';

  const inferNode = (node: unknown): Record<string, unknown> => {
    if (node === null) {
      return { type: 'null' };
    }

    if (Array.isArray(node)) {
      if (node.length === 0) {
        return { type: 'array', items: {} };
      }
      // Inspect array items to build merged item schema
      const itemTypes = new Set<string>();
      const objectItems: Record<string, unknown>[] = [];

      for (const item of node) {
        if (item === null) itemTypes.add('null');
        else if (Array.isArray(item)) itemTypes.add('array');
        else if (typeof item === 'object') {
          itemTypes.add('object');
          objectItems.push(item as Record<string, unknown>);
        } else if (typeof item === 'number') {
          itemTypes.add(Number.isInteger(item) ? 'integer' : 'number');
        } else {
          itemTypes.add(typeof item);
        }
      }

      if (objectItems.length > 0 && itemTypes.size === 1) {
        // Merge properties across all object items
        const allKeys = new Set<string>();
        const keyPresence = new Map<string, number>();

        for (const obj of objectItems) {
          for (const k of Object.keys(obj)) {
            allKeys.add(k);
            keyPresence.set(k, (keyPresence.get(k) ?? 0) + 1);
          }
        }

        const properties: Record<string, unknown> = {};
        const required: string[] = [];

        for (const k of allKeys) {
          const sample = objectItems.find((o) => k in o)?.[k];
          properties[k] = inferNode(sample);
          if (keyPresence.get(k) === objectItems.length) {
            required.push(k);
          }
        }

        return {
          type: 'array',
          items: {
            type: 'object',
            properties,
            required: required.length > 0 ? required : undefined,
          },
        };
      }

      const firstItem = node[0];
      return {
        type: 'array',
        items: inferNode(firstItem),
      };
    }

    if (typeof node === 'object') {
      const properties: Record<string, unknown> = {};
      const required: string[] = [];
      const entries = Object.entries(node as Record<string, unknown>);

      for (const [k, v] of entries) {
        properties[k] = inferNode(v);
        required.push(k);
      }

      return {
        type: 'object',
        properties,
        required: required.length > 0 ? required : undefined,
      };
    }

    if (typeof node === 'number') {
      return { type: Number.isInteger(node) ? 'integer' : 'number' };
    }

    if (typeof node === 'boolean') {
      return { type: 'boolean' };
    }

    if (typeof node === 'string') {
      const format = detectStringFormat(node);
      return format ? { type: 'string', format } : { type: 'string' };
    }

    return {};
  };

  const rootSchema = inferNode(data);
  return {
    $schema: schemaUri,
    title,
    ...(rootSchema as { type: string }),
  };
}

function detectStringFormat(val: string): string | undefined {
  if (val.length >= 19 && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(val)) {
    return 'date-time';
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
    return 'date';
  }
  if (/^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$/.test(val)) {
    return 'email';
  }
  if (/^https?:\/\/[^\s]+$/.test(val)) {
    return 'uri';
  }
  if (/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(val)) {
    return 'uuid';
  }
  return undefined;
}

/**
 * Structural JSON Diff comparing two JSON documents.
 * Matches array elements by an ID key (e.g. "id", "_id", "uuid", "key") if present.
 * Generates an RFC 6902 JSON Patch.
 */
export function computeJsonDiff(
  docA: unknown,
  docB: unknown,
  preferredArrayKey?: string
): JsonDiffResult {
  const entries: JsonDiffEntry[] = [];
  const patch: Rfc6902PatchOp[] = [];

  let additions = 0;
  let deletions = 0;
  let modifications = 0;
  let unchanged = 0;

  // Auto-detect array ID key if not provided
  const detectArrayIdKey = (arrA: unknown[], arrB: unknown[]): string | undefined => {
    if (preferredArrayKey) return preferredArrayKey;
    const candidates = ['id', '_id', 'uuid', 'key', 'name', 'code'];
    for (const cand of candidates) {
      const hasInA = arrA.some((item) => item !== null && typeof item === 'object' && cand in (item as Record<string, unknown>));
      const hasInB = arrB.some((item) => item !== null && typeof item === 'object' && cand in (item as Record<string, unknown>));
      if (hasInA || hasInB) return cand;
    }
    return undefined;
  };

  const diffRecursive = (
    a: unknown,
    b: unknown,
    jsonPointer: string,
    displayPath: string
  ) => {
    // Both identical primitives
    if (a === b) {
      unchanged++;
      entries.push({
        path: jsonPointer || '/',
        displayPath: displayPath || 'root',
        op: 'unchanged',
        oldValue: a,
        newValue: b,
      });
      return;
    }

    // Type mismatch or one is null
    if (
      a === null ||
      b === null ||
      typeof a !== typeof b ||
      Array.isArray(a) !== Array.isArray(b)
    ) {
      modifications++;
      entries.push({
        path: jsonPointer || '/',
        displayPath: displayPath || 'root',
        op: 'replace',
        oldValue: a,
        newValue: b,
      });
      patch.push({
        op: 'replace',
        path: jsonPointer || '/',
        value: b,
      });
      return;
    }

    // Both are arrays
    if (Array.isArray(a) && Array.isArray(b)) {
      const matchKey = detectArrayIdKey(a, b);

      if (matchKey) {
        // Key-based matching
        const mapA = new Map<string, { item: unknown; idx: number }>();
        const mapB = new Map<string, { item: unknown; idx: number }>();

        a.forEach((item, idx) => {
          if (item && typeof item === 'object' && matchKey in (item as Record<string, unknown>)) {
            const idVal = String((item as Record<string, unknown>)[matchKey]);
            mapA.set(idVal, { item, idx });
          } else {
            mapA.set(`_idx_${idx}`, { item, idx });
          }
        });

        b.forEach((item, idx) => {
          if (item && typeof item === 'object' && matchKey in (item as Record<string, unknown>)) {
            const idVal = String((item as Record<string, unknown>)[matchKey]);
            mapB.set(idVal, { item, idx });
          } else {
            mapB.set(`_idx_${idx}`, { item, idx });
          }
        });

        // Items in A
        for (const [key, valA] of mapA.entries()) {
          const ptr = `${jsonPointer}/${valA.idx}`;
          const disp = `${displayPath}[${matchKey}=${key}]`;

          if (mapB.has(key)) {
            const valB = mapB.get(key)!;
            diffRecursive(valA.item, valB.item, ptr, disp);
          } else {
            deletions++;
            entries.push({
              path: ptr,
              displayPath: disp,
              op: 'remove',
              oldValue: valA.item,
            });
            patch.push({
              op: 'remove',
              path: ptr,
            });
          }
        }

        // Items in B not in A
        for (const [key, valB] of mapB.entries()) {
          if (!mapA.has(key)) {
            additions++;
            const ptr = `${jsonPointer}/${valB.idx}`;
            const disp = `${displayPath}[${matchKey}=${key}]`;
            entries.push({
              path: ptr,
              displayPath: disp,
              op: 'add',
              newValue: valB.item,
            });
            patch.push({
              op: 'add',
              path: ptr,
              value: valB.item,
            });
          }
        }
        return;
      }

      // Index-based array diff
      const maxLen = Math.max(a.length, b.length);
      for (let i = 0; i < maxLen; i++) {
        const ptr = `${jsonPointer}/${i}`;
        const disp = `${displayPath}[${i}]`;

        if (i < a.length && i < b.length) {
          diffRecursive(a[i], b[i], ptr, disp);
        } else if (i < a.length) {
          deletions++;
          entries.push({
            path: ptr,
            displayPath: disp,
            op: 'remove',
            oldValue: a[i],
          });
          patch.push({ op: 'remove', path: ptr });
        } else {
          additions++;
          entries.push({
            path: ptr,
            displayPath: disp,
            op: 'add',
            newValue: b[i],
          });
          patch.push({ op: 'add', path: ptr, value: b[i] });
        }
      }
      return;
    }

    // Both are objects
    if (typeof a === 'object' && typeof b === 'object') {
      const objA = a as Record<string, unknown>;
      const objB = b as Record<string, unknown>;
      const keysA = Object.keys(objA);
      const keysB = Object.keys(objB);
      const allKeys = Array.from(new Set([...keysA, ...keysB])).sort();

      for (const k of allKeys) {
        const ptr = `${jsonPointer}/${k.replace(/~/g, '~0').replace(/\//g, '~1')}`;
        const disp = displayPath ? `${displayPath}.${k}` : k;

        if (k in objA && k in objB) {
          diffRecursive(objA[k], objB[k], ptr, disp);
        } else if (k in objA) {
          deletions++;
          entries.push({
            path: ptr,
            displayPath: disp,
            op: 'remove',
            oldValue: objA[k],
          });
          patch.push({ op: 'remove', path: ptr });
        } else {
          additions++;
          entries.push({
            path: ptr,
            displayPath: disp,
            op: 'add',
            newValue: objB[k],
          });
          patch.push({ op: 'add', path: ptr, value: objB[k] });
        }
      }
      return;
    }

    // Primitives not equal
    modifications++;
    entries.push({
      path: jsonPointer || '/',
      displayPath: displayPath || 'root',
      op: 'replace',
      oldValue: a,
      newValue: b,
    });
    patch.push({ op: 'replace', path: jsonPointer || '/', value: b });
  };

  diffRecursive(docA, docB, '', '');

  return {
    entries,
    patch,
    additions,
    deletions,
    modifications,
    unchanged,
    matchedArrayKeyUsed: preferredArrayKey,
  };
}
