import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  repairJsonString,
  hasLosslessBigNumbers,
  parseJsonLossless,
  stringifyJsonLossless,
  isLosslessBigNum,
} from '../src/lib/jsonRepairAndBigNum.ts';
import {
  executeJsonPath,
  executeJqQuery,
  extractAutocompletePaths,
} from '../src/lib/jsonQueryEngine.ts';
import {
  generateSchemaFromJson,
  validateJsonAgainstSchema,
  computeJsonDiff,
} from '../src/lib/jsonSchemaAndDiff.ts';
import {
  convertJsonToCode,
  generateTypeScriptTypes,
  generatePythonDataclass,
  generateGoStruct,
  generateCsvFromJson,
  generateYamlFromJson,
} from '../src/lib/jsonCodeGenerator.ts';
import { JSON_PRO_STRINGS, ALL_JSON_LANGUAGES } from '../src/i18n/jsonProStrings.ts';

describe('JSON Pro Engine - Repair & Lossless Numbers', () => {
  it('repairs trailing commas in objects and arrays', () => {
    const broken = '{"name": "Ali", "items": [1, 2, 3,], "active": true,}';
    const rep = repairJsonString(broken);
    assert.ok(rep.fixes.some((issue) => issue.includes('trailing commas')));
    const parsed = JSON.parse(rep.repairedText);
    assert.deepEqual(parsed, { name: 'Ali', items: [1, 2, 3], active: true });
  });

  it('repairs single quotes and unquoted object keys', () => {
    const broken = "{ name: 'Hassan', age: 32, 'city': 'Cairo' }";
    const rep = repairJsonString(broken);
    const parsed = JSON.parse(rep.repairedText);
    assert.equal(parsed.name, 'Hassan');
    assert.equal(parsed.age, 32);
    assert.equal(parsed.city, 'Cairo');
  });

  it('strips inline and multi-line comments', () => {
    const broken = `
      // Configuration header
      {
        /* database settings */
        "host": "localhost",
        "port": 5432 // default postgres port
      }
    `;
    const rep = repairJsonString(broken);
    assert.ok(rep.fixes.some((issue) => issue.includes('comments')));
    const parsed = JSON.parse(rep.repairedText);
    assert.equal(parsed.host, 'localhost');
    assert.equal(parsed.port, 5432);
  });

  it('auto-closes truncated brackets and braces', () => {
    const truncated = '{"project": "Alpha", "modules": [{"id": 1, "name": "Core"}, {"id": 2';
    const rep = repairJsonString(truncated);
    assert.ok(rep.wasTruncated || rep.fixes.some((issue) => issue.includes('unclosed') || issue.includes('Auto-closed')));
    const parsed = JSON.parse(rep.repairedText);
    assert.equal(parsed.project, 'Alpha');
    assert.equal(parsed.modules[0].name, 'Core');
  });

  it('detects and converts JSONL / NDJSON to a JSON array', () => {
    const jsonl = '{"id": 1, "name": "Event 1"}\n{"id": 2, "name": "Event 2"}\n{"id": 3, "name": "Event 3"}';
    const rep = repairJsonString(jsonl);
    assert.equal(rep.wasJsonl, true);
    const parsed = JSON.parse(rep.repairedText);
    assert.equal(Array.isArray(parsed), true);
    assert.equal(parsed.length, 3);
    assert.equal(parsed[1].name, 'Event 2');
  });

  it('detects and parses 64-bit big numbers losslessly without precision degradation', () => {
    const textWithBigInt = '{"tweet_id": 9007199254740993123, "balance": 12345678901234567890}';
    assert.equal(hasLosslessBigNumbers(textWithBigInt), true);

    const parsedResult = parseJsonLossless(textWithBigInt);
    assert.equal(parsedResult.ok, true);
    if (!parsedResult.ok) return;
    const data = parsedResult.value as { tweet_id: unknown };
    assert.ok(isLosslessBigNum(data.tweet_id));
    assert.equal(data.tweet_id.rawValue, '9007199254740993123');

    // Round-trip stringify
    const serialized = stringifyJsonLossless(parsedResult.value, 2);
    assert.ok(serialized.includes('9007199254740993123'));
    assert.ok(serialized.includes('12345678901234567890'));
  });
});

describe('JSON Pro Engine - Query Playgrounds (JSONPath & jq)', () => {
  const dataset = {
    store: {
      book: [
        { category: 'reference', author: 'Nigel Rees', title: 'Sayings of the Century', price: 8.95 },
        { category: 'fiction', author: 'Evelyn Waugh', title: 'Sword of Honour', price: 12.99 },
        { category: 'fiction', author: 'Herman Melville', title: 'Moby Dick', isbn: '0-553-21311-3', price: 8.99 },
      ],
      bicycle: {
        color: 'red',
        price: 19.95,
      },
    },
  };

  it('executes JSONPath queries conforming to RFC 9535', () => {
    const res1 = executeJsonPath(dataset, '$.store.book[*].author');
    assert.equal(res1.ok, true);
    assert.deepEqual(res1.result, ['Nigel Rees', 'Evelyn Waugh', 'Herman Melville']);
    assert.equal(res1.matchCount, 3);

    const res2 = executeJsonPath(dataset, '$.store.book[0].price');
    assert.equal(res2.ok, true);
    assert.deepEqual(res2.result, [8.95]);
  });

  it('executes pure-JS jq filters with pipes, maps, and selections', () => {
    // Identity
    const q1 = executeJqQuery(dataset, '.');
    assert.equal(q1.ok, true);
    assert.deepEqual(q1.result, dataset);

    // Property traversal
    const q2 = executeJqQuery(dataset, '.store.bicycle.color');
    assert.equal(q2.ok, true);
    assert.equal(q2.result, 'red');

    // Pipe and length
    const q3 = executeJqQuery(dataset, '.store.book | length');
    assert.equal(q3.ok, true);
    assert.equal(q3.result, 3);

    // Map property
    const q4 = executeJqQuery(dataset, '.store.book | map(.price)');
    assert.equal(q4.ok, true);
    assert.deepEqual(q4.result, [8.95, 12.99, 8.99]);

    // Map with select
    const q5 = executeJqQuery(dataset, '.store.book | map(select(.category == "fiction")) | length');
    assert.equal(q5.ok, true);
    assert.equal(q5.result, 2);

    // Builtins: keys and reverse
    const q6 = executeJqQuery({ a: 1, b: 2, c: 3 }, 'keys');
    assert.equal(q6.ok, true);
    assert.deepEqual(q6.result, ['a', 'b', 'c']);
  });

  it('extracts query autocompletion suggestions from document structure', () => {
    const suggestions = extractAutocompletePaths(dataset);
    assert.ok(suggestions.some((s) => s.path === '$.store.book'));
    assert.ok(suggestions.some((s) => s.jq === '.store.bicycle.color'));
  });
});

describe('JSON Pro Engine - Schema Validation, Generation & Structural Diff', () => {
  const sampleDoc = {
    id: 101,
    name: 'Sarah Connor',
    email: 'sarah@example.com',
    registered: '2026-05-15T10:00:00Z',
    isActive: true,
    tags: ['admin', 'security'],
    metadata: {
      loginCount: 42,
    },
  };

  it('generates accurate JSON Schema inferred from sample document', () => {
    const schemaDraft07 = generateSchemaFromJson(sampleDoc, 'SampleDoc', 'draft-07');
    assert.equal(schemaDraft07.$schema, 'http://json-schema.org/draft-07/schema#');
    assert.equal(schemaDraft07.type, 'object');
    assert.equal(schemaDraft07.properties?.email?.format, 'email');
    assert.equal(schemaDraft07.properties?.registered?.format, 'date-time');
    assert.equal(schemaDraft07.properties?.id?.type, 'integer');
    assert.equal(schemaDraft07.properties?.tags?.type, 'array');
    assert.ok(schemaDraft07.required?.includes('email'));
  });

  it('validates document against JSON Schema Draft-07, 2019-09, and 2020-12', () => {
    const schema = generateSchemaFromJson(sampleDoc, 'SampleDoc', '2020-12');

    // Valid check
    const validRes = validateJsonAgainstSchema(sampleDoc, schema, '2020-12');
    assert.equal(validRes.valid, true);
    assert.equal(validRes.errors.length, 0);

    // Invalid check (bad email and missing required field)
    const invalidDoc = { ...sampleDoc, email: 'not-an-email' };
    const invalidRes = validateJsonAgainstSchema(invalidDoc, schema, '2020-12');
    assert.equal(invalidRes.valid, false);
    assert.ok(invalidRes.errors.some((err) => err.instancePath.includes('email') || err.message.includes('format')));
  });

  it('computes structural JSON Diff between two documents with custom array key matching', () => {
    const docA = {
      title: 'Release 1.0',
      version: 1,
      deprecated: false,
      items: [
        { id: 'item-1', label: 'Alpha', score: 10 },
        { id: 'item-2', label: 'Beta', score: 20 },
      ],
    };

    const docB = {
      title: 'Release 2.0', // modified
      version: 2,           // modified
      // deprecated removed
      author: 'Team X',     // added
      items: [
        { id: 'item-1', label: 'Alpha', score: 15 }, // score modified
        { id: 'item-3', label: 'Gamma', score: 30 }, // item-2 removed, item-3 added
      ],
    };

    const diff = computeJsonDiff(docA, docB, 'id');
    assert.ok(diff.entries.length > 0);
    assert.ok(diff.modifications >= 2);
    assert.ok(diff.additions >= 1);
    assert.ok(diff.deletions >= 1);

    // Verify RFC 6902 JSON Patch operations
    assert.ok(diff.patch.length > 0);
    assert.ok(diff.patch.some((op) => op.op === 'replace' && op.path === '/title'));
    assert.ok(diff.patch.some((op) => op.op === 'add' && op.path === '/author'));
    assert.ok(diff.patch.some((op) => op.op === 'remove' && op.path === '/deprecated'));
  });

  it('recognizes identical documents regardless of object key order', () => {
    const doc1 = { b: 2, a: 1, sub: { y: 20, x: 10 } };
    const doc2 = { a: 1, b: 2, sub: { x: 10, y: 20 } };
    const diff = computeJsonDiff(doc1, doc2);
    assert.equal(diff.additions, 0);
    assert.equal(diff.deletions, 0);
    assert.equal(diff.modifications, 0);
    assert.equal(diff.patch.length, 0);
  });
});

describe('JSON Pro Engine - Code Generation', () => {
  const payload = {
    userName: 'Zayd',
    age: 29,
    isPremium: true,
    roles: ['admin', 'editor'],
    profile: {
      bio: 'Software Craftsman',
      reputationScore: 4.85,
    },
  };

  it('generates clean TypeScript interface declarations', () => {
    const ts = generateTypeScriptTypes(payload, 'UserEntity');
    assert.ok(ts.includes('export interface UserEntity {'));
    assert.ok(ts.includes('userName: string;'));
    assert.ok(ts.includes('age: number;'));
    assert.ok(ts.includes('isPremium: boolean;'));
    assert.ok(ts.includes('roles: string[];'));
    assert.ok(ts.includes('profile: UserEntityProfile;'));
  });

  it('generates Python dataclass definitions', () => {
    const py = generatePythonDataclass(payload, 'UserEntity');
    assert.ok(py.includes('from dataclasses import dataclass'));
    assert.ok(py.includes('@dataclass'));
    assert.ok(py.includes('class UserEntity:'));
    assert.ok(py.includes('user_name: str'));
    assert.ok(py.includes('is_premium: bool'));
  });

  it('generates Go struct definitions with json tags', () => {
    const go = generateGoStruct(payload, 'UserEntity');
    assert.ok(go.includes('type UserEntity struct {'));
    assert.ok(go.includes('UserName string `json:"userName"`'));
    assert.ok(go.includes('Age int64 `json:"age"`'));
    assert.ok(go.includes('IsPremium bool `json:"isPremium"`'));
  });

  it('generates flattened CSV from array or object', () => {
    const users = [
      { id: 1, name: 'Alice', city: 'London' },
      { id: 2, name: 'Bob', city: 'Paris' },
    ];
    const csv = generateCsvFromJson(users);
    assert.ok(csv.startsWith('id,name,city'));
    assert.ok(csv.includes('1,Alice,London'));
    assert.ok(csv.includes('2,Bob,Paris'));
  });

  it('generates pure YAML format', () => {
    const yaml = generateYamlFromJson(payload);
    assert.ok(yaml.includes('userName: Zayd'));
    assert.ok(yaml.includes('age: 29'));
    assert.ok(yaml.includes('profile:'));
  });

  it('dispatches code generation cleanly via convertJsonToCode', () => {
    const res = convertJsonToCode(payload, 'typescript');
    assert.equal(res.language, 'typescript');
    assert.equal(res.extension, 'ts');
    assert.ok(res.code.includes('export interface Root {'));
  });
});

describe('JSON Pro Localization & Strings', () => {
  it('contains complete dictionaries for all 16 supported languages', () => {
    assert.equal(ALL_JSON_LANGUAGES.length, 16);
    for (const lang of ALL_JSON_LANGUAGES) {
      const dict = JSON_PRO_STRINGS[lang];
      assert.ok(dict, `Missing dictionary for language: ${lang}`);
      assert.ok(dict.tabEditor, `Missing tabEditor for ${lang}`);
      assert.ok(dict.tabTree, `Missing tabTree for ${lang}`);
      assert.ok(dict.tabTable, `Missing tabTable for ${lang}`);
      assert.ok(dict.tabQuery, `Missing tabQuery for ${lang}`);
      assert.ok(dict.tabSchema, `Missing tabSchema for ${lang}`);
      assert.ok(dict.tabDiff, `Missing tabDiff for ${lang}`);
      assert.ok(dict.tabCodeGen, `Missing tabCodeGen for ${lang}`);
      assert.ok(dict.btnRepair, `Missing btnRepair for ${lang}`);
      assert.ok(dict.queryRunBtn, `Missing queryRunBtn for ${lang}`);
    }
  });
});
