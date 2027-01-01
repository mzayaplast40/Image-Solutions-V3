import type { JsonRepairReport } from './jsonProTypes.ts';

const MAX_SAFE_INT = BigInt(Number.MAX_SAFE_INTEGER);
const MIN_SAFE_INT = BigInt(Number.MIN_SAFE_INTEGER);

/** Identifies whether a raw JSON string contains numbers that exceed IEEE-754 53-bit integer precision. */
export function hasLosslessBigNumbers(rawJson: string): boolean {
  const numberRegex = /(?:^|[\[:,]\s*)(-?\d+)(?:\.\d+)?(?:[eE][+-]?\d+)?(?=\s*[,}\]]|$)/g;
  let match: RegExpExecArray | null;
  while ((match = numberRegex.exec(rawJson)) !== null) {
    const intPart = match[1];
    if (intPart.length >= 16) {
      try {
        const bi = BigInt(intPart);
        if (bi > MAX_SAFE_INT || bi < MIN_SAFE_INT) return true;
      } catch {
        // Ignore parse error
      }
    }
  }
  return false;
}

/**
 * Lossless big-number wrapper token.
 */
export interface LosslessBigNum {
  readonly __isLosslessBigNum: true;
  readonly rawValue: string;
}

export function isLosslessBigNum(val: unknown): val is LosslessBigNum {
  return (
    val !== null &&
    typeof val === 'object' &&
    (val as Record<string, unknown>).__isLosslessBigNum === true &&
    typeof (val as Record<string, unknown>).rawValue === 'string'
  );
}

/** Parses JSON while wrapping large numbers exceeding safe integer precision to prevent truncation. */
export function parseJsonLossless(input: string): { ok: true; value: unknown } | { ok: false; error: Error } {
  try {
    // Check if any integer exceeds safe integer range
    if (!hasLosslessBigNumbers(input)) {
      return { ok: true, value: JSON.parse(input) };
    }

    // Replace big integers in input with tagged strings before parse, then rehydrate as LosslessBigNum
    let counter = 0;
    const bigMap = new Map<string, string>();
    const transformed = input.replace(
      /(^|[\[:,]\s*)(-?\d{16,})(?=\s*[,}\]]|$)/g,
      (_all, prefix: string, numStr: string) => {
        try {
          const bi = BigInt(numStr);
          if (bi > MAX_SAFE_INT || bi < MIN_SAFE_INT) {
            const token = `__BIGNUM_${++counter}__`;
            bigMap.set(token, numStr);
            return `${prefix}"${token}"`;
          }
        } catch {
          // keep as is
        }
        return `${prefix}${numStr}`;
      }
    );

    const parsed: unknown = JSON.parse(transformed);

    const rehydrate = (node: unknown): unknown => {
      if (typeof node === 'string' && bigMap.has(node)) {
        const raw = bigMap.get(node)!;
        return { __isLosslessBigNum: true, rawValue: raw } satisfies LosslessBigNum;
      }
      if (Array.isArray(node)) {
        return node.map(rehydrate);
      }
      if (node !== null && typeof node === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
          out[k] = rehydrate(v);
        }
        return out;
      }
      return node;
    };

    return { ok: true, value: rehydrate(parsed) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err : new Error(String(err)) };
  }
}

/** Stringifies a JSON data tree while outputting LosslessBigNum without quotation marks. */
export function stringifyJsonLossless(
  value: unknown,
  indent: number | string = 2
): string {
  const bigNumTokens = new Map<string, string>();
  let counter = 0;

  const replaceToken = (_key: string, val: unknown): unknown => {
    if (isLosslessBigNum(val)) {
      const placeholder = `__BIGNUM_TOKEN_${++counter}__`;
      bigNumTokens.set(`"${placeholder}"`, val.rawValue);
      return placeholder;
    }
    return val;
  };

  const jsonStr = JSON.stringify(value, replaceToken, indent);
  if (bigNumTokens.size === 0) return jsonStr;

  let result = jsonStr;
  for (const [tokenQuote, rawNum] of bigNumTokens.entries()) {
    result = result.replaceAll(tokenQuote, rawNum);
  }
  return result;
}

/**
 * Attempts to repair broken JSON:
 * - Trailing commas in arrays and objects
 * - Single quotes to double quotes
 * - Comments (// and /* ... * /) removal
 * - Unquoted object keys
 * - Special literals (undefined, NaN, Infinity -> null)
 * - Truncated output: automatically close open strings and open brackets/braces
 * - JSONL / NDJSON: converts multiple lines of JSON into a single array
 */
export function repairJsonString(input: string): JsonRepairReport {
  const trimmed = input.trim();
  const fixes: string[] = [];
  let wasJsonl = false;
  let wasTruncated = false;

  if (!trimmed) {
    return {
      repairedText: '{}',
      repairedCount: 0,
      fixes: ['Empty input default to {}'],
      wasTruncated: false,
      wasJsonl: false,
    };
  }

  // 1. Check for JSONL / NDJSON (2 or more non-empty lines, where lines look like JSON objects or arrays)
  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length > 1 && lines.every((l) => (l.startsWith('{') && l.endsWith('}')) || (l.startsWith('[') && l.endsWith(']')))) {
    try {
      const parsedItems = lines.map((l) => JSON.parse(l) as unknown);
      const ndjsonFormatted = JSON.stringify(parsedItems, null, 2);
      return {
        repairedText: ndjsonFormatted,
        repairedCount: lines.length,
        fixes: [`Converted ${lines.length} JSONL/NDJSON records to a formatted JSON array`],
        wasTruncated: false,
        wasJsonl: true,
      };
    } catch {
      // If pure parse fails, continue with structural repair
    }
  }

  let text = trimmed;

  // 2. Remove comments while preserving string literals
  let inString = false;
  let stringChar = '';
  let isEscaped = false;
  let cleanedWithoutComments = '';
  let commentRemoved = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const nextCh = i + 1 < text.length ? text[i + 1] : '';

    if (inString) {
      cleanedWithoutComments += ch;
      if (isEscaped) {
        isEscaped = false;
      } else if (ch === '\\') {
        isEscaped = true;
      } else if (ch === stringChar) {
        inString = false;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      inString = true;
      stringChar = ch;
      isEscaped = false;
      cleanedWithoutComments += ch;
      continue;
    }

    // Single-line comment //
    if (ch === '/' && nextCh === '/') {
      commentRemoved = true;
      const endOfLine = text.indexOf('\n', i + 2);
      if (endOfLine === -1) {
        break;
      }
      i = endOfLine;
      cleanedWithoutComments += '\n';
      continue;
    }

    // Multi-line comment /* ... */
    if (ch === '/' && nextCh === '*') {
      commentRemoved = true;
      const endOfComment = text.indexOf('*/', i + 2);
      if (endOfComment === -1) {
        break;
      }
      i = endOfComment + 1;
      continue;
    }

    cleanedWithoutComments += ch;
  }

  if (commentRemoved) {
    fixes.push('Removed JavaScript-style comments');
  }

  text = cleanedWithoutComments;

  // 3. Replace single quotes with double quotes outside of double-quoted strings
  let singleQuoteCount = 0;
  let normalizedQuotes = '';
  inString = false;
  let inSingleString = false;
  isEscaped = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inString) {
      normalizedQuotes += ch;
      if (isEscaped) {
        isEscaped = false;
      } else if (ch === '\\') {
        isEscaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (inSingleString) {
      if (isEscaped) {
        if (ch === "'") {
          normalizedQuotes += "'";
        } else {
          normalizedQuotes += `\\${ch}`;
        }
        isEscaped = false;
      } else if (ch === '\\') {
        isEscaped = true;
      } else if (ch === "'") {
        inSingleString = false;
        normalizedQuotes += '"';
        singleQuoteCount++;
      } else if (ch === '"') {
        normalizedQuotes += '\\"';
      } else {
        normalizedQuotes += ch;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      isEscaped = false;
      normalizedQuotes += ch;
      continue;
    }

    if (ch === "'") {
      inSingleString = true;
      isEscaped = false;
      normalizedQuotes += '"';
      singleQuoteCount++;
      continue;
    }

    normalizedQuotes += ch;
  }

  if (singleQuoteCount > 0) {
    fixes.push(`Converted ${singleQuoteCount} single-quoted strings/keys to double quotes`);
  }
  text = normalizedQuotes;

  // 4. Quote unquoted keys in objects: e.g. `{ name: "test", foo_bar: 123 }`
  let unquotedKeysFixed = 0;
  text = text.replace(
    /(^|[{,]\s*)([a-zA-Z_$][a-zA-Z0-9_$-]*)\s*:/g,
    (_match, prefix: string, key: string) => {
      unquotedKeysFixed++;
      return `${prefix}"${key}":`;
    }
  );
  if (unquotedKeysFixed > 0) {
    fixes.push(`Quoted ${unquotedKeysFixed} unquoted object keys`);
  }

  // 5. Replace special JavaScript literals outside strings: undefined, NaN, Infinity
  const litMatch = text.match(/\b(undefined|NaN|Infinity|-Infinity)\b/g);
  if (litMatch && litMatch.length > 0) {
    text = text.replace(/\b(undefined|NaN|Infinity|-Infinity)\b/g, 'null');
    fixes.push(`Normalized ${litMatch.length} special non-standard literals to null`);
  }

  // 6. Remove trailing commas before } or ]
  let trailingCommaCount = 0;
  text = text.replace(/,(\s*[}\]])/g, (_match, closing: string) => {
    trailingCommaCount++;
    return closing;
  });
  if (trailingCommaCount > 0) {
    fixes.push(`Removed ${trailingCommaCount} trailing commas`);
  }

  // 7. Check for truncated JSON and close open strings, arrays, and objects
  // Walk character by character tracking open string and bracket stack
  const stack: ('{' | '[')[] = [];
  inString = false;
  isEscaped = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (isEscaped) {
        isEscaped = false;
      } else if (ch === '\\') {
        isEscaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      isEscaped = false;
      continue;
    }

    if (ch === '{' || ch === '[') {
      stack.push(ch);
    } else if (ch === '}') {
      if (stack.length > 0 && stack[stack.length - 1] === '{') {
        stack.pop();
      }
    } else if (ch === ']') {
      if (stack.length > 0 && stack[stack.length - 1] === '[') {
        stack.pop();
      }
    }
  }

  if (inString) {
    text += '"';
    fixes.push('Closed unterminated string literal');
    wasTruncated = true;
  }

  // Clean any trailing colon or comma at truncated end
  text = text.replace(/[:,\s]+$/, '');

  if (stack.length > 0) {
    wasTruncated = true;
    let closingSeq = '';
    while (stack.length > 0) {
      const top = stack.pop()!;
      closingSeq += top === '{' ? '}' : ']';
    }
    // If the last token was an unclosed key without value, add null first
    if (/:\s*$/.test(text)) {
      text += ' null';
    }
    text += closingSeq;
    fixes.push(`Auto-closed ${closingSeq.length} unclosed braces/brackets for truncated payload`);
  }

  // 8. Try to format cleaned text
  try {
    const parsed = JSON.parse(text) as unknown;
    const formatted = JSON.stringify(parsed, null, 2);
    return {
      repairedText: formatted,
      repairedCount: fixes.length,
      fixes: fixes.length > 0 ? fixes : ['Validated clean JSON structure'],
      wasTruncated,
      wasJsonl,
    };
  } catch {
    // Return best-effort cleaned text if standard parser still fails on non-standard syntax
    return {
      repairedText: text,
      repairedCount: fixes.length,
      fixes: fixes.length > 0 ? fixes : ['Applied syntax cleanup'],
      wasTruncated,
      wasJsonl,
    };
  }
}
