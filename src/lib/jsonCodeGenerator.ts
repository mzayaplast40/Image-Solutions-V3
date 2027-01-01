import type { CodeGenLanguage, CodeGenResult } from './jsonProTypes.ts';

function toPascalCase(str: string): string {
  return str
    .replace(/[^a-zA-Z0-9]+(.)/g, (_, chr: string) => chr.toUpperCase())
    .replace(/^[a-z]/, (chr) => chr.toUpperCase()) || 'Item';
}

function toSnakeCase(str: string): string {
  return str
    .replace(/([A-Z])/g, '_$1')
    .toLowerCase()
    .replace(/^_/, '')
    .replace(/[^a-zA-Z0-9_]/g, '_');
}

/** Generates clean TypeScript interfaces from a JSON document. */
export function generateTypeScriptTypes(data: unknown, rootName = 'Root'): string {
  const interfaces = new Map<string, string>();

  const generateNode = (node: unknown, name: string): string => {
    if (node === null) return 'null';
    if (typeof node === 'string') return 'string';
    if (typeof node === 'number') return Number.isInteger(node) ? 'number' : 'number';
    if (typeof node === 'boolean') return 'boolean';

    if (Array.isArray(node)) {
      if (node.length === 0) return 'unknown[]';
      const itemTypes = new Set<string>();
      const sampleObj = node.find((item) => item !== null && typeof item === 'object');
      if (sampleObj) {
        const itemTypeName = `${name}Item`;
        generateNode(sampleObj, itemTypeName);
        return `${itemTypeName}[]`;
      }
      for (const item of node) {
        itemTypes.add(generateNode(item, `${name}Item`));
      }
      const union = Array.from(itemTypes).join(' | ');
      return itemTypes.size > 1 ? `(${union})[]` : `${union}[]`;
    }

    if (typeof node === 'object') {
      const typeName = toPascalCase(name);
      const lines: string[] = [`export interface ${typeName} {`];
      for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
        const validIdentifier = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key);
        const propName = validIdentifier ? key : JSON.stringify(key);
        const childTypeName = `${typeName}${toPascalCase(key)}`;
        const childType = generateNode(val, childTypeName);
        lines.push(`  ${propName}: ${childType};`);
      }
      lines.push('}');
      interfaces.set(typeName, lines.join('\n'));
      return typeName;
    }

    return 'unknown';
  };

  generateNode(data, rootName);

  // Return all extracted interfaces in order
  return Array.from(interfaces.values()).join('\n\n');
}

/** Generates Python dataclasses from a JSON document. */
export function generatePythonDataclass(data: unknown, rootName = 'Root'): string {
  const classes = new Map<string, string>();

  const generateNode = (node: unknown, name: string): string => {
    if (node === null) return 'Optional[Any]';
    if (typeof node === 'string') return 'str';
    if (typeof node === 'number') return Number.isInteger(node) ? 'int' : 'float';
    if (typeof node === 'boolean') return 'bool';

    if (Array.isArray(node)) {
      if (node.length === 0) return 'List[Any]';
      const sampleObj = node.find((item) => item !== null && typeof item === 'object');
      if (sampleObj) {
        const itemClass = `${name}Item`;
        generateNode(sampleObj, itemClass);
        return `List[${itemClass}]`;
      }
      return `List[${generateNode(node[0], `${name}Item`)}]`;
    }

    if (typeof node === 'object') {
      const clsName = toPascalCase(name);
      const lines: string[] = ['@dataclass', `class ${clsName}:`];
      const entries = Object.entries(node as Record<string, unknown>);
      if (entries.length === 0) {
        lines.push('    pass');
      } else {
        for (const [key, val] of entries) {
          const fieldName = toSnakeCase(key);
          const childTypeName = `${clsName}${toPascalCase(key)}`;
          const pyType = generateNode(val, childTypeName);
          lines.push(`    ${fieldName}: ${pyType}`);
        }
      }
      classes.set(clsName, lines.join('\n'));
      return clsName;
    }

    return 'Any';
  };

  generateNode(data, rootName);

  return `from dataclasses import dataclass\nfrom typing import Any, List, Optional\n\n${Array.from(classes.values()).join('\n\n')}`;
}

/** Generates Go struct definitions from a JSON document. */
export function generateGoStruct(data: unknown, rootName = 'Root'): string {
  const structs = new Map<string, string>();

  const generateNode = (node: unknown, name: string): string => {
    if (node === null) return 'interface{}';
    if (typeof node === 'string') return 'string';
    if (typeof node === 'number') return Number.isInteger(node) ? 'int64' : 'float64';
    if (typeof node === 'boolean') return 'bool';

    if (Array.isArray(node)) {
      if (node.length === 0) return '[]interface{}';
      const sampleObj = node.find((item) => item !== null && typeof item === 'object');
      if (sampleObj) {
        const itemStruct = `${name}Item`;
        generateNode(sampleObj, itemStruct);
        return `[]${itemStruct}`;
      }
      return `[]${generateNode(node[0], `${name}Item`)}`;
    }

    if (typeof node === 'object') {
      const structName = toPascalCase(name);
      const lines: string[] = [`type ${structName} struct {`];
      for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
        const fieldName = toPascalCase(key);
        const childStructName = `${structName}${toPascalCase(key)}`;
        const goType = generateNode(val, childStructName);
        lines.push(`\t${fieldName} ${goType} \`json:"${key}"\``);
      }
      lines.push('}');
      structs.set(structName, lines.join('\n'));
      return structName;
    }

    return 'interface{}';
  };

  generateNode(data, rootName);

  return Array.from(structs.values()).join('\n\n');
}

/** Converts an array of objects or tabular structure to CSV string. */
export function generateCsvFromJson(data: unknown): string {
  let rows: Record<string, unknown>[] = [];

  if (Array.isArray(data)) {
    rows = data.map((item) => {
      if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
        return item as Record<string, unknown>;
      }
      return { value: item };
    });
  } else if (data !== null && typeof data === 'object') {
    // If root is object with an array property, check if that's the primary list
    const entries = Object.entries(data as Record<string, unknown>);
    const firstArray = entries.find(([, v]) => Array.isArray(v) && v.length > 0 && typeof v[0] === 'object');
    if (firstArray) {
      rows = firstArray[1] as Record<string, unknown>[];
    } else {
      rows = [data as Record<string, unknown>];
    }
  } else {
    return 'value\n' + String(data);
  }

  if (rows.length === 0) return '';

  const columns = Array.from(
    new Set(rows.flatMap((r) => Object.keys(r)))
  );

  const escapeCell = (val: unknown): string => {
    if (val === null || val === undefined) return '';
    if (typeof val === 'object') {
      const s = JSON.stringify(val);
      return `"${s.replace(/"/g, '""')}"`;
    }
    const s = String(val);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const header = columns.map(escapeCell).join(',');
  const lines = rows.map((row) => columns.map((col) => escapeCell(row[col])).join(','));

  return [header, ...lines].join('\n');
}

/** Pure lightweight YAML serializer for JSON trees. */
export function generateYamlFromJson(data: unknown, indent = 0): string {
  const pad = '  '.repeat(indent);

  if (data === null || data === undefined) return 'null';
  if (typeof data === 'boolean' || typeof data === 'number') return String(data);
  if (typeof data === 'string') {
    if (data.includes('\n') || data.includes(': ') || /^[#&*!|>'%@`]/.test(data) || data === '') {
      return JSON.stringify(data);
    }
    return data;
  }

  if (Array.isArray(data)) {
    if (data.length === 0) return '[]';
    return data
      .map((item) => {
        if (typeof item === 'object' && item !== null) {
          const innerYaml = generateYamlFromJson(item, indent + 1).trimStart();
          return `${pad}- ${innerYaml}`;
        }
        return `${pad}- ${generateYamlFromJson(item, 0)}`;
      })
      .join('\n');
  }

  if (typeof data === 'object') {
    const entries = Object.entries(data as Record<string, unknown>);
    if (entries.length === 0) return '{}';
    return entries
      .map(([k, v]) => {
        const key = /^[a-zA-Z0-9_$-]+$/.test(k) ? k : JSON.stringify(k);
        if (v !== null && typeof v === 'object' && (Array.isArray(v) ? v.length > 0 : Object.keys(v).length > 0)) {
          return `${pad}${key}:\n${generateYamlFromJson(v, indent + 1)}`;
        }
        return `${pad}${key}: ${generateYamlFromJson(v, 0)}`;
      })
      .join('\n');
  }

  return String(data);
}

/** High-level code and format conversion dispatcher. */
export function convertJsonToCode(
  data: unknown,
  lang: CodeGenLanguage,
  rootName = 'Root'
): CodeGenResult {
  switch (lang) {
    case 'typescript':
      return {
        language: 'typescript',
        code: generateTypeScriptTypes(data, rootName),
        extension: 'ts',
        mimeType: 'text/typescript;charset=utf-8',
      };
    case 'python':
      return {
        language: 'python',
        code: generatePythonDataclass(data, rootName),
        extension: 'py',
        mimeType: 'text/x-python;charset=utf-8',
      };
    case 'go':
      return {
        language: 'go',
        code: generateGoStruct(data, rootName),
        extension: 'go',
        mimeType: 'text/x-go;charset=utf-8',
      };
    case 'csv':
      return {
        language: 'csv',
        code: generateCsvFromJson(data),
        extension: 'csv',
        mimeType: 'text/csv;charset=utf-8',
      };
    case 'yaml':
      return {
        language: 'yaml',
        code: generateYamlFromJson(data),
        extension: 'yaml',
        mimeType: 'text/yaml;charset=utf-8',
      };
  }
}
