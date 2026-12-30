/**
 * Lightweight, zero-dependency HTML and SVG sanitizer for preview renderers.
 * Iteratively strips active/dangerous elements, inline event handlers, and
 * script-executing URI schemes so nested payloads cannot survive a single pass.
 */

const DANGEROUS_HTML_TAGS = [
  'script',
  'iframe',
  'object',
  'embed',
  'foreignObject',
  'noscript',
  'applet',
] as const;

const DANGEROUS_SVG_TAGS = [
  'script',
  'foreignObject',
  'iframe',
  'object',
  'embed',
  'applet',
] as const;

const MAX_PASSES = 6;

function stripTagsIteratively(input: string, tags: readonly string[]): string {
  let out = input;
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const before = out;
    for (const tag of tags) {
      const pairedRe = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
      out = out.replace(pairedRe, '');
      // Also remove unclosed or self-closing occurrences
      const openOrSelfRe = new RegExp(`<\\/?${tag}\\b[^>]*\\/?>`, 'gi');
      out = out.replace(openOrSelfRe, '');
    }
    if (out === before) break;
  }
  return out;
}

function stripDangerousAttrsAndUris(input: string): string {
  let out = input;
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const before = out;
    // Strip inline event handlers (onclick=, onerror=, onload=, etc.)
    out = out.replace(/\s+on[a-z0-9_-]*\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    // Strip srcdoc / formaction attributes
    out = out.replace(/\s+(?:srcdoc|formaction)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    // Neutralize dangerous schemes in URL-bearing attributes (handles whitespace/control chars)
    out = out.replace(
      /(\s(?:xlink:)?(?:href|src|action|background|poster)\s*=\s*)(["'])\s*(?:j\s*a\s*v\s*a\s*s\s*c\s*r\s*i\s*p\s*t|v\s*b\s*s\s*c\s*r\s*i\s*p\s*t|data\s*:\s*text\/html)[\s\S]*?\2/gi,
      '$1$2#$2'
    );
    out = out.replace(
      /(\s(?:xlink:)?(?:href|src|action|background|poster)\s*=\s*)(?:j\s*a\s*v\s*a\s*s\s*c\s*r\s*i\s*p\s*t|v\s*b\s*s\s*c\s*r\s*i\s*p\s*t|data\s*:\s*text\/html)[^\s>]*/gi,
      '$1"#"'
    );
    // Neutralize legacy CSS expression() / javascript: inside style attributes
    out = out.replace(/expression\s*\(/gi, 'invalid(');
    out = out.replace(/url\(\s*["']?\s*(?:javascript|vbscript|data\s*:\s*text\/html)/gi, 'url(invalid:');
    // Fallback catch for stray encoded/literal schemes in attributes
    out = out.replace(/javascript\s*:/gi, 'invalid:');
    out = out.replace(/vbscript\s*:/gi, 'invalid:');
    out = out.replace(/data\s*:\s*text\/html/gi, 'invalid:');
    if (out === before) break;
  }
  return out;
}

export function sanitizePreviewHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  const withoutTags = stripTagsIteratively(rawHtml, DANGEROUS_HTML_TAGS);
  return stripDangerousAttrsAndUris(withoutTags);
}

export function sanitizePreviewSvg(rawSvg: string): string {
  if (!rawSvg) return '';
  let clean = stripTagsIteratively(rawSvg, DANGEROUS_SVG_TAGS);
  // Prevent SMIL <set> / <animate> from injecting javascript: URIs into href/xlink:href
  clean = clean.replace(
    /<(?:animate|set)\b[^>]*(?:attributeName\s*=\s*["'](?:xlink:)?href["']|attributeName\s*=\s*["']on[a-z]+["'])[^>]*\/?>/gi,
    ''
  );
  clean = stripDangerousAttrsAndUris(clean);
  if (/<svg\b/i.test(clean) && !/<svg\b[^>]*\bxmlns\s*=/i.test(clean)) {
    clean = clean.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return clean;
}
