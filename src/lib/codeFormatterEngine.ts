export type CodeLang = 'json' | 'html' | 'css' | 'xml';
export type CodeIndent = '2' | '4' | 'tab';

export interface SyntaxDiagnostic {
  valid: boolean;
  line?: number;
  column?: number;
  message: string;
}

export interface CodeProcessResult {
  output: string;
  diagnostic: SyntaxDiagnostic;
  inputBytes: number;
  outputBytes: number;
  savedBytes: number;
  savedPercent: number;
}

export const CODE_SAMPLES: Record<CodeLang, string> = {
  json: '{"platform":"Image Solutions","tools":135,"local":true,"sections":["image","pdf","file","text","excel","color-design"],"seo":{"languages":15,"sitemap":true}}',
  html: '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Demo</title></head><body><!-- Main Header --><header class="hero"><h1>Hello World</h1><p>Fast   client-side   formatter.</p></header><main><article><img src="a.jpg" alt="photo"><a href="/docs">Read Docs</a></article></main></body></html>',
  css: '/* Hero layout */\n.hero { display: flex; align-items: center; justify-content: space-between; padding: 24px 32px; background: linear-gradient(135deg, #3b0764, #0ea5e9); border-radius: 16px; }\n.hero h1 { font-size: 2rem; color: #ffffff; margin: 0 0 12px 0; }\n@media (max-width: 768px) { .hero { flex-direction: column; padding: 16px; } }',
  xml: '<?xml version="1.0" encoding="UTF-8"?><catalog><tool id="1" section="file"><name>Code Formatter</name><formats><format>JSON</format><format>HTML</format><format>CSS</format><format>XML</format></formats></tool></catalog>',
};

const VOID_HTML_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
  'param', 'source', 'track', 'wbr',
]);

function byteSize(str: string): number {
  return new TextEncoder().encode(str).length;
}

function getIndentUnit(indent: CodeIndent): string {
  if (indent === 'tab') return '\t';
  return indent === '4' ? '    ' : '  ';
}

function lineColFromIndex(text: string, index: number): { line: number; column: number } {
  const safeIdx = Math.max(0, Math.min(text.length, index));
  const slice = text.slice(0, safeIdx);
  const parts = slice.split(/\r?\n/);
  return { line: parts.length, column: parts[parts.length - 1].length + 1 };
}

export function detectCodeLanguage(input: string): CodeLang {
  const t = input.trim();
  if (!t) return 'json';
  if (t.startsWith('{') || t.startsWith('[')) return 'json';
  if (t.startsWith('<?xml')) return 'xml';
  if (/<!doctype\s+html|<html\b|<head\b|<body\b|<div\b|<section\b|<header\b/i.test(t)) return 'html';
  if (t.startsWith('<') && t.endsWith('>')) return 'xml';
  if (/[.#@a-z0-9_-][^{]*\{[^}]*:[^}]*\}/i.test(t)) return 'css';
  return 'json';
}

export function validateJson(input: string): SyntaxDiagnostic {
  if (!input.trim()) return { valid: true, message: 'Empty input' };
  try {
    JSON.parse(input);
    return { valid: true, message: 'Valid JSON syntax' };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Invalid JSON';
    const lineColMatch = rawMsg.match(/line\s+(\d+)\s+column\s+(\d+)/i);
    if (lineColMatch) {
      return {
        valid: false,
        line: Number(lineColMatch[1]),
        column: Number(lineColMatch[2]),
        message: rawMsg,
      };
    }
    const posMatch = rawMsg.match(/position\s+(\d+)/i);
    if (posMatch) {
      const { line, column } = lineColFromIndex(input, Number(posMatch[1]));
      return { valid: false, line, column, message: rawMsg };
    }
    return { valid: false, line: 1, message: rawMsg };
  }
}

export function validateXml(input: string): SyntaxDiagnostic {
  if (!input.trim()) return { valid: true, message: 'Empty input' };
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(input, 'application/xml');
    const errNode = doc.querySelector('parsererror');
    if (!errNode) return { valid: true, message: 'Well-formed XML' };
    const text = (errNode.textContent || 'XML parse error').replace(/\s+/g, ' ').trim();
    const lineMatch = text.match(/line\s+(\d+)/i);
    const colMatch = text.match(/column\s+(\d+)/i);
    return {
      valid: false,
      line: lineMatch ? Number(lineMatch[1]) : 1,
      column: colMatch ? Number(colMatch[1]) : undefined,
      message: text.slice(0, 180),
    };
  } catch (err) {
    return { valid: false, message: err instanceof Error ? err.message : 'XML parse error' };
  }
}

export function validateHtml(input: string): SyntaxDiagnostic {
  if (!input.trim()) return { valid: true, message: 'Empty input' };
  const stripped = input
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, (m) => m.replace(/[^\n]/g, ' '));

  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9-]*)(?:\s[^>]*)?\/?>/g;
  const stack: Array<{ tag: string; line: number; col: number }> = [];
  let match: RegExpExecArray | null;

  while ((match = tagRe.exec(stripped)) !== null) {
    const token = match[0];
    const tag = match[1].toLowerCase();
    const isClosing = token.startsWith('</');
    const isSelfClosing = token.endsWith('/>') || VOID_HTML_TAGS.has(tag);
    const { line, column } = lineColFromIndex(stripped, match.index);

    if (isClosing) {
      if (stack.length === 0) {
        return { valid: false, line, column, message: `Unexpected closing tag </${tag}>` };
      }
      const top = stack[stack.length - 1];
      if (top.tag !== tag) {
        return {
          valid: false,
          line,
          column,
          message: `Mismatched closing tag </${tag}> (expected </${top.tag}> opened at line ${top.line})`,
        };
      }
      stack.pop();
    } else if (!isSelfClosing) {
      stack.push({ tag, line, col: column });
    }
  }

  if (stack.length > 0) {
    const unclosed = stack[stack.length - 1];
    return {
      valid: false,
      line: unclosed.line,
      column: unclosed.col,
      message: `Unclosed tag <${unclosed.tag}>`,
    };
  }

  return { valid: true, message: 'Balanced HTML tags' };
}

export function validateCss(input: string): SyntaxDiagnostic {
  if (!input.trim()) return { valid: true, message: 'Empty input' };
  const braceStack: number[] = [];
  let inSingle = false;
  let inDouble = false;
  let inComment = false;
  let commentLine = 1;
  let line = 1;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];
    if (ch === '\n') line++;

    if (inComment) {
      if (ch === '*' && next === '/') {
        inComment = false;
        i++;
      }
      continue;
    }
    if (inSingle) {
      if (ch === '\\') i++;
      else if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '\\') i++;
      else if (ch === '"') inDouble = false;
      continue;
    }

    if (ch === '/' && next === '*') {
      inComment = true;
      commentLine = line;
      i++;
    } else if (ch === "'") {
      inSingle = true;
    } else if (ch === '"') {
      inDouble = true;
    } else if (ch === '{') {
      braceStack.push(line);
    } else if (ch === '}') {
      if (braceStack.length === 0) {
        return { valid: false, line, message: 'Unexpected closing brace "}"' };
      }
      braceStack.pop();
    }
  }

  if (inComment) {
    return { valid: false, line: commentLine, message: 'Unclosed CSS comment /* ... */' };
  }
  if (inSingle || inDouble) {
    return { valid: false, line, message: 'Unclosed string literal' };
  }
  if (braceStack.length > 0) {
    return {
      valid: false,
      line: braceStack[braceStack.length - 1],
      message: 'Unclosed CSS block "{"',
    };
  }
  return { valid: true, message: 'Valid CSS structure' };
}

function beautifyMarkup(input: string, indentUnit: string, isHtml: boolean): string {
  const tokens = input
    .trim()
    .replace(/>\s+</g, '><')
    .match(/(<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<![\s\S]*?>|<\/?[^>]+>|[^<]+)/g);

  if (!tokens) return input;

  let depth = 0;
  const out: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const raw = tokens[i];
    const tok = raw.trim();
    if (!tok) continue;

    if (tok.startsWith('</')) {
      depth = Math.max(0, depth - 1);
      out.push(`${indentUnit.repeat(depth)}${tok}`);
    } else if (tok.startsWith('<?') || tok.startsWith('<!') || tok.startsWith('<!--')) {
      out.push(`${indentUnit.repeat(depth)}${tok}`);
    } else if (tok.startsWith('<')) {
      const tagMatch = tok.match(/^<([a-zA-Z][a-zA-Z0-9-]*)/);
      const tagName = tagMatch ? tagMatch[1].toLowerCase() : '';
      const selfClosing = tok.endsWith('/>') || (isHtml && VOID_HTML_TAGS.has(tagName));

      // Keep simple <tag>text</tag> on one line
      const nextText = tokens[i + 1]?.trim();
      const nextClose = tokens[i + 2]?.trim();
      if (
        !selfClosing &&
        nextText &&
        !nextText.startsWith('<') &&
        nextText.length <= 64 &&
        nextClose &&
        nextClose.toLowerCase() === `</${tagName}>`
      ) {
        out.push(`${indentUnit.repeat(depth)}${tok}${nextText}${nextClose}`);
        i += 2;
        continue;
      }

      out.push(`${indentUnit.repeat(depth)}${tok}`);
      if (!selfClosing) depth++;
    } else {
      out.push(`${indentUnit.repeat(depth)}${tok.replace(/\s+/g, ' ')}`);
    }
  }

  return out.join('\n');
}

function minifyMarkup(input: string, isHtml: boolean): string {
  const saved: string[] = [];
  let work = input;
  if (isHtml) {
    work = work.replace(/<(pre|code|textarea|script)\b[^>]*>[\s\S]*?<\/\1>/gi, (m) => {
      const key = `__KEEP_BLK_${saved.length}__`;
      saved.push(m);
      return key;
    });
  }
  work = work
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '><')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (isHtml) {
    work = work.replace(/__KEEP_BLK_(\d+)__/g, (_, idx) => saved[Number(idx)] ?? '');
  }
  return work;
}

function minifyCss(input: string): string {
  return input
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s*([{}:;,>+~])\s*/g, '$1')
    .replace(/;}/g, '}')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function beautifyCss(input: string, indentUnit: string): string {
  let out = '';
  let depth = 0;
  let inComment = false;
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];

    if (inComment) {
      out += ch;
      if (ch === '*' && next === '/') {
        out += '/';
        inComment = false;
        i++;
        out += `\n${indentUnit.repeat(depth)}`;
      }
      continue;
    }
    if (inSingle) {
      out += ch;
      if (ch === '\\' && next) {
        out += next;
        i++;
      } else if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      out += ch;
      if (ch === '\\' && next) {
        out += next;
        i++;
      } else if (ch === '"') inDouble = false;
      continue;
    }

    if (ch === '/' && next === '*') {
      inComment = true;
      out += '/*';
      i++;
    } else if (ch === "'") {
      inSingle = true;
      out += ch;
    } else if (ch === '"') {
      inDouble = true;
      out += ch;
    } else if (ch === '{') {
      out = out.trimEnd() + ' {\n';
      depth++;
      out += indentUnit.repeat(depth);
    } else if (ch === '}') {
      depth = Math.max(0, depth - 1);
      out = out.trimEnd() + `\n${indentUnit.repeat(depth)}}\n${depth === 0 ? '\n' : ''}${indentUnit.repeat(depth)}`;
    } else if (ch === ';') {
      out = out.trimEnd() + `;\n${indentUnit.repeat(depth)}`;
    } else if (ch === '\n' || ch === '\r') {
      continue;
    } else if (ch === ' ' || ch === '\t') {
      if (!out.endsWith(' ') && !out.endsWith('\n') && !out.endsWith('\t')) {
        out += ' ';
      }
    } else {
      out += ch;
    }
  }

  return out
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+$/gm, '')
    .trim();
}

export function processCode(
  input: string,
  lang: CodeLang,
  mode: 'beautify' | 'minify',
  indent: CodeIndent
): CodeProcessResult {
  const inputBytes = byteSize(input);
  let output = '';
  let diagnostic: SyntaxDiagnostic;

  if (lang === 'json') {
    diagnostic = validateJson(input);
    if (diagnostic.valid && input.trim()) {
      const parsed = JSON.parse(input);
      output =
        mode === 'minify'
          ? JSON.stringify(parsed)
          : JSON.stringify(parsed, null, indent === 'tab' ? '\t' : Number(indent));
    } else {
      output = input;
    }
  } else if (lang === 'xml') {
    diagnostic = validateXml(input);
    output =
      mode === 'minify'
        ? minifyMarkup(input, false)
        : beautifyMarkup(input, getIndentUnit(indent), false);
  } else if (lang === 'html') {
    diagnostic = validateHtml(input);
    output =
      mode === 'minify'
        ? minifyMarkup(input, true)
        : beautifyMarkup(input, getIndentUnit(indent), true);
  } else {
    diagnostic = validateCss(input);
    output =
      mode === 'minify'
        ? minifyCss(input)
        : beautifyCss(input, getIndentUnit(indent));
  }

  const outputBytes = byteSize(output);
  const savedBytes = inputBytes - outputBytes;
  const savedPercent = inputBytes > 0 ? Math.round((savedBytes / inputBytes) * 1000) / 10 : 0;

  return { output, diagnostic, inputBytes, outputBytes, savedBytes, savedPercent };
}
