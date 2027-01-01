import { JSONPath } from 'jsonpath-plus';
import type { JsonPathAutocompleteItem, JsonQueryMode, SavedJsonQuery } from './jsonProTypes.ts';

export const SAVED_QUERIES_STORAGE_KEY = 'json-studio-saved-queries-v1';

export const DEFAULT_QUERY_PRESETS: SavedJsonQuery[] = [
  {
    id: 'preset-root',
    name: 'All Root Keys / Summary',
    query: 'keys',
    mode: 'jq',
    createdAt: 1704067200000,
  },
  {
    id: 'preset-jp-all',
    name: 'All Deep Items ($..*)',
    query: '$..*',
    mode: 'jsonpath',
    createdAt: 1704067200000,
  },
  {
    id: 'preset-jq-pipe',
    name: 'Map Field Values (.sections[] | .id)',
    query: '.sections[] | .id',
    mode: 'jq',
    createdAt: 1704067200000,
  },
  {
    id: 'preset-jq-select',
    name: 'Filter by Condition (select(.activeTools > 10))',
    query: '.sections[] | select(.activeTools > 10)',
    mode: 'jq',
    createdAt: 1704067200000,
  },
  {
    id: 'preset-jp-filter',
    name: 'JSONPath Array Slice ($.sections[0:2])',
    query: '$.sections[0:2]',
    mode: 'jsonpath',
    createdAt: 1704067200000,
  },
];

export interface QueryExecutionResult {
  ok: boolean;
  result: unknown;
  matchCount: number;
  durationMs: number;
  error?: string;
  queryMode: JsonQueryMode;
}

/** Evaluates an RFC 9535 JSONPath expression on data. */
export function executeJsonPath(data: unknown, pathExpr: string): QueryExecutionResult {
  const start = performance.now();
  const trimmed = pathExpr.trim();
  if (!trimmed) {
    return {
      ok: true,
      result: data,
      matchCount: 1,
      durationMs: 0,
      queryMode: 'jsonpath',
    };
  }

  // Ensure leading $ if omitted
  const normalizedPath = trimmed.startsWith('$') ? trimmed : `$.${trimmed}`;

  try {
    const matches = (JSONPath({
      path: normalizedPath,
      json: data as object,
      wrap: true,
    }) as unknown) as unknown[];

    const durationMs = Math.round((performance.now() - start) * 100) / 100;
    return {
      ok: true,
      result: matches,
      matchCount: matches.length,
      durationMs,
      queryMode: 'jsonpath',
    };
  } catch (err) {
    const durationMs = Math.round((performance.now() - start) * 100) / 100;
    return {
      ok: false,
      result: null,
      matchCount: 0,
      durationMs,
      error: err instanceof Error ? err.message : 'Invalid JSONPath expression',
      queryMode: 'jsonpath',
    };
  }
}

/** Pure TypeScript evaluator for common jq filters. */
export function executeJqQuery(data: unknown, queryStr: string): QueryExecutionResult {
  const start = performance.now();
  const trimmed = queryStr.trim();
  if (!trimmed || trimmed === '.') {
    return {
      ok: true,
      result: data,
      matchCount: Array.isArray(data) ? data.length : 1,
      durationMs: 0,
      queryMode: 'jq',
    };
  }

  try {
    const evaluated = evaluateJqPipeline(data, trimmed);
    const durationMs = Math.round((performance.now() - start) * 100) / 100;
    const count = Array.isArray(evaluated) ? evaluated.length : evaluated !== undefined ? 1 : 0;
    return {
      ok: true,
      result: evaluated,
      matchCount: count,
      durationMs,
      queryMode: 'jq',
    };
  } catch (err) {
    const durationMs = Math.round((performance.now() - start) * 100) / 100;
    return {
      ok: false,
      result: null,
      matchCount: 0,
      durationMs,
      error: err instanceof Error ? err.message : 'Failed to execute jq expression',
      queryMode: 'jq',
    };
  }
}

function evaluateJqPipeline(input: unknown, expression: string): unknown {
  // Split top-level pipe | while respecting braces, brackets, and quotes
  const stages = splitTopLevelPipes(expression);
  let current: unknown = input;

  for (const stage of stages) {
    current = evaluateSingleJqStage(current, stage.trim());
  }

  return current;
}

function splitTopLevelPipes(expr: string): string[] {
  const parts: string[] = [];
  let depthBraces = 0;
  let depthBrackets = 0;
  let depthParens = 0;
  let inString = false;
  let isEscaped = false;
  let lastIdx = 0;

  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];

    if (inString) {
      if (isEscaped) isEscaped = false;
      else if (ch === '\\') isEscaped = true;
      else if (ch === '"') inString = false;
      continue;
    }

    if (ch === '"') {
      inString = true;
      continue;
    }

    if (ch === '{') depthBraces++;
    else if (ch === '}') depthBraces = Math.max(0, depthBraces - 1);
    else if (ch === '[') depthBrackets++;
    else if (ch === ']') depthBrackets = Math.max(0, depthBrackets - 1);
    else if (ch === '(') depthParens++;
    else if (ch === ')') depthParens = Math.max(0, depthParens - 1);
    else if (ch === '|' && depthBraces === 0 && depthBrackets === 0 && depthParens === 0) {
      parts.push(expr.slice(lastIdx, i));
      lastIdx = i + 1;
    }
  }

  parts.push(expr.slice(lastIdx));
  return parts.filter((p) => p.trim().length > 0);
}

function evaluateSingleJqStage(input: unknown, stage: string): unknown {
  const s = stage.trim();
  if (s === '.' || !s) return input;

  // 1. Built-in functions
  if (s === 'keys') {
    if (input !== null && typeof input === 'object') {
      return Array.isArray(input) ? input.map((_, i) => i) : Object.keys(input);
    }
    return [];
  }
  if (s === 'values') {
    if (input !== null && typeof input === 'object') {
      return Array.isArray(input) ? input : Object.values(input as Record<string, unknown>);
    }
    return [];
  }
  if (s === 'length') {
    if (Array.isArray(input)) return input.length;
    if (typeof input === 'string') return input.length;
    if (input !== null && typeof input === 'object') return Object.keys(input).length;
    if (typeof input === 'number') return Math.abs(input);
    return 0;
  }
  if (s === 'type') {
    if (Array.isArray(input)) return 'array';
    if (input === null) return 'null';
    return typeof input;
  }
  if (s === 'reverse') {
    return Array.isArray(input) ? [...input].reverse() : input;
  }
  if (s === 'sort') {
    return Array.isArray(input) ? [...input].sort() : input;
  }
  if (s === 'first') {
    return Array.isArray(input) ? input[0] : input;
  }
  if (s === 'last') {
    return Array.isArray(input) ? input[input.length - 1] : input;
  }
  if (s === 'flatten') {
    return Array.isArray(input) ? input.flat(Infinity) : input;
  }
  if (s === 'to_entries') {
    if (input !== null && typeof input === 'object') {
      return Object.entries(input as Record<string, unknown>).map(([key, value]) => ({ key, value }));
    }
    return [];
  }
  if (s === 'from_entries') {
    if (Array.isArray(input)) {
      const out: Record<string, unknown> = {};
      for (const item of input) {
        if (item && typeof item === 'object') {
          const rec = item as Record<string, unknown>;
          const k = String(rec.key ?? rec.Key ?? '');
          out[k] = rec.value ?? rec.Value;
        }
      }
      return out;
    }
    return {};
  }

  // 2. map(expr) function
  const mapMatch = s.match(/^map\((.+)\)$/);
  if (mapMatch) {
    const subExpr = mapMatch[1];
    if (Array.isArray(input)) {
      const res: unknown[] = [];
      for (const item of input) {
        const out = evaluateJqPipeline(item, subExpr);
        if (out !== undefined) {
          res.push(out);
        }
      }
      return res;
    }
    return [];
  }

  // 3. select(condition)
  const selectMatch = s.match(/^select\((.+)\)$/);
  if (selectMatch) {
    const cond = selectMatch[1].trim();
    const ok = evaluateCondition(input, cond);
    return ok ? input : undefined;
  }

  // 4. Array constructor [...]
  if (s.startsWith('[') && s.endsWith(']')) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    const res = evaluateJqPipeline(input, inner);
    return Array.isArray(res) ? res : [res];
  }

  // 5. Object constructor { key: .expr, ... } or { key1, key2 }
  if (s.startsWith('{') && s.endsWith('}')) {
    return evaluateObjectConstructor(input, s.slice(1, -1).trim());
  }

  // 6. Array iteration / slicing e.g. .[] or .[0] or .[0:2]
  if (s.startsWith('.[') && s.endsWith(']')) {
    const indexExpr = s.slice(2, -1).trim();
    if (!indexExpr) {
      // .[]
      return Array.isArray(input) ? input : input !== null && typeof input === 'object' ? Object.values(input as Record<string, unknown>) : input;
    }
    if (indexExpr.includes(':')) {
      // Slice e.g. .[1:3]
      const [startStr, endStr] = indexExpr.split(':');
      if (Array.isArray(input)) {
        const start = startStr ? Number.parseInt(startStr, 10) : 0;
        const end = endStr ? Number.parseInt(endStr, 10) : input.length;
        return input.slice(start, end);
      }
      return [];
    }
    const idx = Number.parseInt(indexExpr, 10);
    if (!Number.isNaN(idx) && Array.isArray(input)) {
      return idx < 0 ? input[input.length + idx] : input[idx];
    }
  }

  // 7. Chained or dot navigation e.g. .sections[].id or .privacy.localOnly
  if (s.startsWith('.')) {
    return evaluateDotPath(input, s);
  }

  return input;
}

function evaluateDotPath(input: unknown, path: string): unknown {
  // Tokenize dot path respecting .foo, .["foo"], .[0], .[]
  const tokens: string[] = [];
  const regex = /\.?([a-zA-Z0-9_$-]+)|\[['"]([^'"]+)['"]\]|\[(-?\d+)\]|\[\]/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(path)) !== null) {
    if (match[1] !== undefined) tokens.push(match[1]);
    else if (match[2] !== undefined) tokens.push(match[2]);
    else if (match[3] !== undefined) tokens.push(match[3]);
    else tokens.push('[]');
  }

  let current: unknown = input;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === '[]') {
      // Branch across all elements and apply remaining tokens
      const remainingTokens = tokens.slice(i + 1);
      const remainingPath = remainingTokens.length > 0 ? `.${remainingTokens.join('.')}` : '.';
      if (Array.isArray(current)) {
        return current.map((item) => (remainingPath === '.' ? item : evaluateDotPath(item, remainingPath)));
      }
      if (current !== null && typeof current === 'object') {
        return Object.values(current as Record<string, unknown>).map((item) =>
          remainingPath === '.' ? item : evaluateDotPath(item, remainingPath)
        );
      }
      return [];
    }

    if (current === null || current === undefined) return undefined;
    if (Array.isArray(current)) {
      const idx = Number.parseInt(tok, 10);
      if (!Number.isNaN(idx)) {
        current = idx < 0 ? current[current.length + idx] : current[idx];
      } else {
        // Broaden mapping
        current = current.map((item) =>
          item !== null && typeof item === 'object' ? (item as Record<string, unknown>)[tok] : undefined
        );
      }
    } else if (typeof current === 'object') {
      current = (current as Record<string, unknown>)[tok];
    } else {
      return undefined;
    }
  }

  return current;
}

function evaluateObjectConstructor(input: unknown, body: string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (!body) return result;

  const parts = splitCommasTopLevel(body);
  for (const part of parts) {
    const p = part.trim();
    if (!p) continue;
    const colonIdx = p.indexOf(':');
    if (colonIdx === -1) {
      // Shortcut e.g. { name, id }
      const key = p.replace(/^\./, '').trim();
      result[key] = evaluateJqPipeline(input, p.startsWith('.') ? p : `.${p}`);
    } else {
      const key = p.slice(0, colonIdx).trim().replace(/^['"]|['"]$/g, '');
      const expr = p.slice(colonIdx + 1).trim();
      result[key] = evaluateJqPipeline(input, expr);
    }
  }

  return result;
}

function splitCommasTopLevel(str: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inString = false;
  let last = 0;

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '"') inString = !inString;
    else if (!inString) {
      if (ch === '{' || ch === '[' || ch === '(') depth++;
      else if (ch === '}' || ch === ']' || ch === ')') depth--;
      else if (ch === ',' && depth === 0) {
        parts.push(str.slice(last, i));
        last = i + 1;
      }
    }
  }
  parts.push(str.slice(last));
  return parts;
}

function evaluateCondition(target: unknown, condition: string): boolean {
  // Simple conditions: .field > 10, .field == "val", .field != null, .field, length > 0
  const ops = ['>=', '<=', '!=', '==', '>', '<'];
  for (const op of ops) {
    const idx = condition.indexOf(op);
    if (idx !== -1) {
      const leftExpr = condition.slice(0, idx).trim();
      const rightExpr = condition.slice(idx + op.length).trim();
      const leftVal = evaluateJqPipeline(target, leftExpr);
      let rightVal: unknown;
      try {
        rightVal = JSON.parse(rightExpr);
      } catch {
        rightVal = rightExpr.replace(/^['"]|['"]$/g, '');
      }

      if (op === '==') return leftVal === rightVal;
      if (op === '!=') return leftVal !== rightVal;
      if (typeof leftVal === 'number' && typeof rightVal === 'number') {
        if (op === '>') return leftVal > rightVal;
        if (op === '<') return leftVal < rightVal;
        if (op === '>=') return leftVal >= rightVal;
        if (op === '<=') return leftVal <= rightVal;
      }
    }
  }

  const res = evaluateJqPipeline(target, condition);
  return Boolean(res);
}

/** Extracts candidate JSONPath and jq autocompletion paths from a JSON document. */
export function extractAutocompletePaths(
  data: unknown,
  maxItems = 100
): JsonPathAutocompleteItem[] {
  const list: JsonPathAutocompleteItem[] = [
    { path: '$', jq: '.', type: Array.isArray(data) ? 'array' : typeof data === 'object' ? 'object' : 'string' },
  ];
  if (data === null || typeof data !== 'object') return list;

  const visited = new Set<unknown>();

  const traverse = (node: unknown, currentJp: string, currentJq: string, depth: number) => {
    if (list.length >= maxItems || depth > 6) return;
    if (node === null) return;
    if (typeof node !== 'object') return;
    if (visited.has(node)) return;
    visited.add(node);

    if (Array.isArray(node)) {
      if (node.length > 0) {
        const itemType = Array.isArray(node[0]) ? 'array' : typeof node[0] === 'object' ? 'object' : 'string';
        list.push({
          path: `${currentJp}[*]`,
          jq: `${currentJq}[]`,
          type: itemType as JsonPathAutocompleteItem['type'],
        });
        list.push({
          path: `${currentJp}[0]`,
          jq: `${currentJq}[0]`,
          type: itemType as JsonPathAutocompleteItem['type'],
        });
        traverse(node[0], `${currentJp}[0]`, `${currentJq}[0]`, depth + 1);
      }
      return;
    }

    for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
      if (list.length >= maxItems) break;
      const cleanKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key);
      const nextJp = cleanKey ? `${currentJp}.${key}` : `${currentJp}["${key}"]`;
      const nextJq = cleanKey ? `${currentJq === '.' ? '' : currentJq}.${key}` : `${currentJq === '.' ? '' : currentJq}["${key}"]`;
      const valType = Array.isArray(val) ? 'array' : val === null ? 'null' : (typeof val as JsonPathAutocompleteItem['type']);

      let sampleValue: string | undefined;
      if (typeof val === 'string') sampleValue = val.length > 25 ? `"${val.slice(0, 25)}..."` : `"${val}"`;
      else if (typeof val === 'number' || typeof val === 'boolean') sampleValue = String(val);

      list.push({
        path: nextJp,
        jq: nextJq,
        type: valType,
        sampleValue,
      });

      traverse(val, nextJp, nextJq, depth + 1);
    }
  };

  traverse(data, '$', '.', 1);
  return list;
}

/** Converts a path chain into standard JSONPath and jq representations. */
export function buildPathsFromBreadcrumb(
  crumbs: (string | number)[]
): { jsonPath: string; jqPath: string } {
  if (crumbs.length === 0) return { jsonPath: '$', jqPath: '.' };

  let jp = '$';
  let jq = '';

  for (const c of crumbs) {
    if (typeof c === 'number') {
      jp += `[${c}]`;
      jq += `[${c}]`;
    } else {
      const isSimple = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(c);
      if (isSimple) {
        jp += `.${c}`;
        jq += jq ? `.${c}` : `.${c}`;
      } else {
        jp += `["${c}"]`;
        jq += `["${c}"]`;
      }
    }
  }

  return { jsonPath: jp, jqPath: jq || '.' };
}

/** Loads saved queries from localStorage with fallback presets. */
export function loadSavedQueries(): SavedJsonQuery[] {
  if (typeof localStorage === 'undefined') return DEFAULT_QUERY_PRESETS;
  try {
    const raw = localStorage.getItem(SAVED_QUERIES_STORAGE_KEY);
    if (!raw) return DEFAULT_QUERY_PRESETS;
    const parsed = JSON.parse(raw) as SavedJsonQuery[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_QUERY_PRESETS;
  } catch {
    return DEFAULT_QUERY_PRESETS;
  }
}

/** Persists user queries list to localStorage. */
export function saveQueriesToStorage(list: SavedJsonQuery[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SAVED_QUERIES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota error
  }
}
