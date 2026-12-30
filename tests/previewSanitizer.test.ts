import assert from 'node:assert/strict';
import { sanitizePreviewHtml, sanitizePreviewSvg } from '../src/lib/previewSanitizer.ts';

// 1. Strips <script>, nested <scr<script>ipt>, <iframe>, <object>, <embed>, <foreignObject>
const dirtyHtml =
  '<div><p>Hello</p><script>alert(1)</script><scr<script>ipt>alert(2)</script><iframe src="https://evil.test"></iframe><object data="x"></object><embed src="y" /><foreignObject><script>x</script></foreignObject></div>';
const cleanHtml = sanitizePreviewHtml(dirtyHtml);
assert.equal(/<script/i.test(cleanHtml), false, 'script tags must be removed');
assert.equal(/<iframe/i.test(cleanHtml), false, 'iframe tags must be removed');
assert.equal(/<object/i.test(cleanHtml), false, 'object tags must be removed');
assert.equal(/<embed/i.test(cleanHtml), false, 'embed tags must be removed');
assert.equal(/<foreignObject/i.test(cleanHtml), false, 'foreignObject tags must be removed');
assert.equal(cleanHtml.includes('<p>Hello</p>'), true, 'safe HTML must remain intact');

// 2. Strips inline on* event handlers (quoted, single-quoted, unquoted), srcdoc, formaction
const eventHtml =
  '<img src="https://example.com/a.png" onerror="alert(1)" onload=\'alert(2)\' onmouseover=alert(3) alt="Avatar" /><form formaction="https://evil.test"><a href="javascript:alert(4)">Click</a><a href="data:text/html,<script>alert(5)</script>">Bad</a></form>';
const cleanEventHtml = sanitizePreviewHtml(eventHtml);
assert.equal(/\bonerror\b/i.test(cleanEventHtml), false, 'onerror must be stripped');
assert.equal(/\bonload\b/i.test(cleanEventHtml), false, 'onload must be stripped');
assert.equal(/\bonmouseover\b/i.test(cleanEventHtml), false, 'onmouseover must be stripped');
assert.equal(/\bformaction\b/i.test(cleanEventHtml), false, 'formaction must be stripped');
assert.equal(/javascript:/i.test(cleanEventHtml), false, 'javascript: URI must be neutralized');
assert.equal(/data:text\/html/i.test(cleanEventHtml), false, 'data:text/html URI must be neutralized');
assert.equal(cleanEventHtml.includes('alt="Avatar"'), true, 'safe attributes must remain intact');

// 3. Sanitizes SVG markup, preserving xmlns and paths while removing active payloads
const dirtySvg =
  '<svg viewBox="0 0 100 100"><path d="M0 0 L10 10" fill="#123456" onclick="alert(1)" /><script>alert(2)</script><foreignObject><div>bad</div></foreignObject><set attributeName="href" to="javascript:alert(3)" /><a xlink:href="javascript:alert(4)"><rect width="10" height="10" /></a></svg>';
const cleanSvg = sanitizePreviewSvg(dirtySvg);
assert.equal(/<script/i.test(cleanSvg), false, 'SVG script must be removed');
assert.equal(/<foreignObject/i.test(cleanSvg), false, 'SVG foreignObject must be removed');
assert.equal(/\bonclick\b/i.test(cleanSvg), false, 'SVG onclick must be removed');
assert.equal(/<set\b/i.test(cleanSvg), false, 'SVG dangerous SMIL set must be removed');
assert.equal(/javascript:/i.test(cleanSvg), false, 'SVG javascript: URI must be neutralized');
assert.equal(cleanSvg.includes('xmlns="http://www.w3.org/2000/svg"'), true, 'xmlns must be ensured');
assert.equal(cleanSvg.includes('d="M0 0 L10 10"'), true, 'SVG path data must remain intact');

console.log('previewSanitizer tests passed (3/3)');
