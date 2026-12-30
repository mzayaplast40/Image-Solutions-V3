import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildRedactionReportHtml,
  buildRedactionReportJson,
  buildRedactionReportPayload,
  classifySensitiveText,
  detectFacesHeuristic,
  detectPlatesHeuristic,
  extractSensitiveBoxesFromOcrWords,
  mergeAndDedupeBoxes,
} from '../src/lib/facePlateAnonymizer/anonymizerDetectCore.ts';
import { FACE_PLATE_ANONYMIZER_STRINGS } from '../src/i18n/facePlateAnonymizerStrings.ts';
import type { OcrWordBox, RedactionBox } from '../src/lib/facePlateAnonymizer/anonymizerTypes.ts';

function fillRect(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  x0: number,
  y0: number,
  rw: number,
  rh: number,
  r: number,
  g: number,
  b: number
): void {
  const xEnd = Math.min(w, x0 + rw);
  const yEnd = Math.min(h, y0 + rh);
  for (let y = Math.max(0, y0); y < yEnd; y++) {
    for (let x = Math.max(0, x0); x < xEnd; x++) {
      const i = (y * w + x) * 4;
      rgba[i] = r;
      rgba[i + 1] = g;
      rgba[i + 2] = b;
      rgba[i + 3] = 255;
    }
  }
}

test('detectFacesHeuristic finds a high-contrast skin-toned face oval and ignores flat background', () => {
  const w = 240;
  const h = 200;
  const flat = new Uint8ClampedArray(w * h * 4);
  fillRect(flat, w, h, 0, 0, w, h, 180, 195, 210);
  assert.equal(detectFacesHeuristic(flat, w, h).length, 0);

  // Draw a warm-toned oval with darker eye band and mouth for genuine tonal variance
  const scene = new Uint8ClampedArray(flat);
  const cx = 120;
  const cy = 96;
  const rx = 34;
  const ry = 44;
  for (let y = cy - ry; y <= cy + ry; y++) {
    for (let x = cx - rx; x <= cx + rx; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1) {
        const i = (y * w + x) * 4;
        scene[i] = 216;
        scene[i + 1] = 166;
        scene[i + 2] = 132;
        scene[i + 3] = 255;
      }
    }
  }
  // Eyes & mouth
  fillRect(scene, w, h, cx - 18, cy - 12, 12, 8, 30, 32, 38);
  fillRect(scene, w, h, cx + 6, cy - 12, 12, 8, 30, 32, 38);
  fillRect(scene, w, h, cx - 12, cy + 16, 24, 6, 110, 38, 38);

  const faces = detectFacesHeuristic(scene, w, h);
  assert.ok(faces.length >= 1, `expected at least 1 detected face, got ${faces.length}`);
  assert.equal(faces[0].kind, 'face');
});

test('detectPlatesHeuristic detects a horizontal high-contrast license plate rectangle', () => {
  const w = 360;
  const h = 220;
  const rgba = new Uint8ClampedArray(w * h * 4);
  fillRect(rgba, w, h, 0, 0, w, h, 70, 82, 96);

  // Plate rectangle (aspect ~ 3.4:1)
  const px = 110;
  const py = 120;
  const pw = 136;
  const ph = 40;
  fillRect(rgba, w, h, px, py, pw, ph, 248, 250, 252);
  // Crisp vertical character-like bars inside plate
  for (let gx = px + 12; gx < px + pw - 10; gx += 14) {
    fillRect(rgba, w, h, gx, py + 8, 6, 24, 15, 23, 42);
  }

  const plates = detectPlatesHeuristic(rgba, w, h);
  assert.ok(plates.length >= 1, `expected at least 1 detected plate, got ${plates.length}`);
  assert.equal(plates[0].kind, 'plate');
});

test('classifySensitiveText matches emails, international/Arabic-Indic phones & plate strings', () => {
  assert.equal(classifySensitiveText('user.name@example.org'), 'email');
  assert.equal(classifySensitiveText('+1 555 019 4820'), 'phone');
  assert.equal(classifySensitiveText('٠٥٠ ١٢٣ ٤٥٦٧'), 'phone');
  assert.equal(classifySensitiveText('ABC1234'), 'plate');
  assert.equal(classifySensitiveText('hello'), null);
});

test('extractSensitiveBoxesFromOcrWords groups adjacent tokens on the same line', () => {
  const words: OcrWordBox[] = [
    { text: 'Call', confidence: 90, bbox: { x0: 10, y0: 20, x1: 50, y1: 42 } },
    { text: 'ABC', confidence: 88, bbox: { x0: 60, y0: 20, x1: 110, y1: 42 } },
    { text: '1234', confidence: 92, bbox: { x0: 118, y0: 20, x1: 176, y1: 42 } },
    { text: 'me@test.io', confidence: 95, bbox: { x0: 10, y0: 70, x1: 130, y1: 92 } },
  ];
  const found = extractSensitiveBoxesFromOcrWords(words);
  assert.ok(found.some((b) => b.kind === 'plate'));
  assert.ok(found.some((b) => b.kind === 'email'));
});

test('mergeAndDedupeBoxes keeps highest-confidence box for overlapping same-kind detections', () => {
  const a: RedactionBox = {
    id: '1',
    kind: 'face',
    x: 10,
    y: 10,
    width: 80,
    height: 80,
    confidence: 0.65,
    protected: false,
    label: 'Face 1',
    source: 'heuristic-face',
  };
  const b: RedactionBox = {
    ...a,
    id: '2',
    x: 14,
    y: 12,
    confidence: 0.92,
  };
  const merged = mergeAndDedupeBoxes([a, b], 0.35);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, '2');
});

test('redaction JSON/HTML reports contain counts only and flag weak blur warnings', () => {
  const boxes: RedactionBox[] = [
    {
      id: 'f1',
      kind: 'face',
      x: 10,
      y: 10,
      width: 50,
      height: 60,
      confidence: 0.9,
      protected: true,
      label: 'SECRET_PII_DO_NOT_EXPORT',
      source: 'native-face-api',
    },
    {
      id: 'p1',
      kind: 'plate',
      x: 100,
      y: 120,
      width: 140,
      height: 40,
      confidence: 0.85,
      protected: false,
      label: 'XYZ-9999',
      source: 'heuristic-plate',
    },
  ];
  const payload = buildRedactionReportPayload({
    boxes,
    width: 1280,
    height: 760,
    exportFormat: 'png',
    redactionStyle: 'blur',
    exifMetadataStripped: true,
    exifFieldsRemovedCount: 3,
  });
  assert.equal(payload.counts.totalDetected, 2);
  assert.equal(payload.counts.totalRedacted, 1);
  assert.equal(payload.counts.totalProtected, 1);
  assert.equal(payload.weakBlurWarningShown, true);

  const json = buildRedactionReportJson(payload);
  assert.ok(!json.includes('SECRET_PII_DO_NOT_EXPORT'));
  assert.ok(!json.includes('XYZ-9999'));

  const html = buildRedactionReportHtml(payload, {
    title: 'Report',
    privacyNote: 'Counts only',
    summaryHeading: 'Summary',
    kindHeading: 'Kinds',
    dir: 'rtl',
    generatedLabel: 'At',
    dimensionsLabel: 'Dims',
    styleLabel: 'Style',
    exifLabel: 'EXIF',
    totalRedactedLabel: 'Redacted',
    totalProtectedLabel: 'Protected',
    kindLabels: { face: 'Face', plate: 'Plate', phone: 'Phone', email: 'Email', manual: 'Manual' },
    blurWarning: 'Blur is weaker than black bar',
  });
  assert.ok(html.includes('dir="rtl"'));
  assert.ok(html.includes('Blur is weaker than black bar'));
  assert.ok(!html.includes('SECRET_PII_DO_NOT_EXPORT'));
});

test('FACE_PLATE_ANONYMIZER_STRINGS defines all 16 supported languages', () => {
  const expected = [
    'ar',
    'en',
    'es',
    'fr',
    'de',
    'pt',
    'it',
    'ru',
    'zh',
    'ja',
    'ko',
    'hi',
    'bn',
    'tr',
    'id',
    'ur',
  ];
  for (const code of expected) {
    assert.ok(
      code in FACE_PLATE_ANONYMIZER_STRINGS,
      `missing locale strings for language ${code}`
    );
  }
});
