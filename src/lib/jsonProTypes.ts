export type JsonIndentOption = 2 | 4 | 'tab';

export type JsonSchemaDraft = 'draft-07' | '2019-09' | '2020-12';

export type JsonQueryMode = 'jsonpath' | 'jq';

export interface JsonStats {
  bytes: number;
  chars: number;
  keys: number;
  maxDepth: number;
  arrays: number;
  objects: number;
  primitives: number;
}

export interface JsonValidationError {
  message: string;
  line: number;
  column: number;
  position: number;
  snippet: string;
}

export type JsonValidationResult =
  | {
      ok: true;
      value: unknown;
      stats: JsonStats;
      hasBigIntOrLossless?: boolean;
    }
  | {
      ok: false;
      error: JsonValidationError;
    };

export interface JsonRepairReport {
  repairedText: string;
  repairedCount: number;
  fixes: string[];
  wasTruncated: boolean;
  wasJsonl: boolean;
}

export interface JsonPathAutocompleteItem {
  path: string;
  jq: string;
  type: 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';
  sampleValue?: string;
}

export interface SavedJsonQuery {
  id: string;
  name: string;
  query: string;
  mode: JsonQueryMode;
  createdAt: number;
}

export interface JsonSchemaError {
  instancePath: string;
  schemaPath: string;
  keyword: string;
  message: string;
  params?: Record<string, unknown>;
}

export interface JsonSchemaValidationResult {
  valid: boolean;
  errors: JsonSchemaError[];
  draft: JsonSchemaDraft;
}

export type JsonDiffOpType = 'add' | 'remove' | 'replace' | 'unchanged';

export interface JsonDiffEntry {
  path: string;
  op: JsonDiffOpType;
  oldValue?: unknown;
  newValue?: unknown;
  displayPath: string;
}

export interface Rfc6902PatchOp {
  op: 'add' | 'remove' | 'replace' | 'move' | 'copy' | 'test';
  path: string;
  from?: string;
  value?: unknown;
}

export interface JsonDiffResult {
  entries: JsonDiffEntry[];
  patch: Rfc6902PatchOp[];
  additions: number;
  deletions: number;
  modifications: number;
  unchanged: number;
  matchedArrayKeyUsed?: string;
}

export type CodeGenLanguage = 'typescript' | 'python' | 'go' | 'csv' | 'yaml';

export interface CodeGenResult {
  language: CodeGenLanguage;
  code: string;
  extension: string;
  mimeType: string;
}

export type JsonWorkerRequest =
  | {
      type: 'parse-and-validate';
      requestId: number;
      text: string;
      indent: JsonIndentOption;
      sortKeys: boolean;
    }
  | {
      type: 'repair';
      requestId: number;
      text: string;
    }
  | {
      type: 'query';
      requestId: number;
      text: string;
      mode: JsonQueryMode;
      query: string;
    }
  | {
      type: 'diff';
      requestId: number;
      docA: string;
      docB: string;
      arrayMatchKey?: string;
    }
  | {
      type: 'schema-validate';
      requestId: number;
      dataJson: string;
      schemaJson: string;
      draft: JsonSchemaDraft;
    }
  | {
      type: 'cancel';
      requestId: number;
    };

export type JsonWorkerResponse =
  | {
      type: 'progress';
      requestId: number;
      percent: number;
      stage: string;
    }
  | {
      type: 'result';
      requestId: number;
      data: unknown;
    }
  | {
      type: 'error';
      requestId: number;
      message: string;
    }
  | {
      type: 'cancelled';
      requestId: number;
    };
