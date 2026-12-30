import assert from 'node:assert/strict';
import test from 'node:test';

import { SUPPORTED_LANG_CODES } from '../src/i18n/languages.ts';
import { STEGO_STUDIO_STRINGS } from '../src/i18n/stegoStudioStrings.ts';
import {
  buildStegoPacket,
  serializeInnerPayload,
  unpackStegoBody,
} from '../src/lib/stegoStudio/stegoCrypto.ts';
import {
  embedDctWatermark,
  verifyDctWatermark,
} from '../src/lib/stegoStudio/stegoDctWatermark.ts';
import {
  calculateLsbCapacityBytes,
  embedPacketIntoRgba,
  extractPacketFromRgba,
} from '../src/lib/stegoStudio/stegoLsbEngine.ts';
import type { StegoBitsPerChannel } from '../src/lib/stegoStudio/stegoTypes.ts';

function makeCoverRgba(w = 128, h = 128): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      rgba[i] = Math.round((x / w) * 200 + 20);
      rgba[i + 1] = Math.round((y / h) * 180 + 30);
      rgba[i + 2] = Math.round(((x ^ y) & 63) * 2 + 40);
      rgba[i + 3] = 255;
    }
  }
  return rgba;
}

function resizeBilinear(
  src: Uint8ClampedArray,
  sw: number,
  sh: number,
  dw: number,
  dh: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(dw * dh * 4);
  for (let y = 0; y < dh; y++) {
    const sy = ((y + 0.5) * sh) / dh - 0.5;
    const y0 = Math.max(0, Math.min(sh - 1, Math.floor(sy)));
    const y1 = Math.max(0, Math.min(sh - 1, y0 + 1));
    const fy = Math.max(0, sy - y0);
    for (let x = 0; x < dw; x++) {
      const sx = ((x + 0.5) * sw) / dw - 0.5;
      const x0 = Math.max(0, Math.min(sw - 1, Math.floor(sx)));
      const x1 = Math.max(0, Math.min(sw - 1, x0 + 1));
      const fx = Math.max(0, sx - x0);
      const di = (y * dw + x) * 4;
      for (let c = 0; c < 4; c++) {
        const v00 = src[(y0 * sw + x0) * 4 + c];
        const v10 = src[(y0 * sw + x1) * 4 + c];
        const v01 = src[(y1 * sw + x0) * 4 + c];
        const v11 = src[(y1 * sw + x1) * 4 + c];
        const top = v00 + (v10 - v00) * fx;
        const bot = v01 + (v11 - v01) * fx;
        out[di + c] = Math.round(top + (bot - top) * fy);
      }
    }
  }
  return out;
}

test('LSB capacity, 1-3 bpc password-seeded embed/extract, PSNR, and 36x diff view work cleanly', async () => {
  const cover = makeCoverRgba(96, 96);
  const cap1 = calculateLsbCapacityBytes(cover, 96, 96, 1);
  const cap3 = calculateLsbCapacityBytes(cover, 96, 96, 3);
  assert.ok(cap3 > cap1 * 2.5);

  const secretMsg = 'مرحباً بك — Secret message STG4 2026!';
  const inner = serializeInnerPayload({ kind: 'text', text: secretMsg });

  for (const bpc of [1, 2, 3] as StegoBitsPerChannel[]) {
    const packet = await buildStegoPacket(inner, false, '');
    const { stegoRgba, report } = embedPacketIntoRgba(
      cover,
      96,
      96,
      packet,
      bpc,
      'seed-pw-123'
    );

    assert.ok(report.psnrDb >= 36, `Expected PSNR >= 36 dB at ${bpc} bpc, got ${report.psnrDb}`);
    assert.ok(report.modifiedPixels > 0);
    const diff = new Uint8ClampedArray(report.diffRgbaBuffer);
    assert.equal(diff.length, cover.length);

    // Wrong password cannot match STG4 pixel permutation
    assert.throws(
      () => extractPacketFromRgba(stegoRgba, 96, 96, bpc, 'wrong-pw'),
      /NO_MAGIC_FOUND/
    );

    // Auto bpc detection recovers exact payload with matching password
    const extracted = extractPacketFromRgba(stegoRgba, 96, 96, 'auto', 'seed-pw-123');
    assert.equal(extracted.bitsPerChannelUsed, bpc);
    const decoded = await unpackStegoBody(
      extracted.bodyBytes,
      extracted.encrypted,
      'seed-pw-123',
      extracted.bitsPerChannelUsed
    );
    assert.equal(decoded.kind, 'text');
    assert.equal(decoded.text, secretMsg);
  }
});

test('Web Crypto PBKDF2 + AES-GCM encryption encrypts payload and rejects wrong password', async () => {
  const cover = makeCoverRgba(128, 128);
  const inner = serializeInnerPayload({
    kind: 'file',
    fileName: 'key.txt',
    mimeType: 'text/plain',
    rawBytes: new Uint8Array([72, 101, 108, 108, 111, 255, 0, 42]),
  });

  const packet = await buildStegoPacket(inner, true, 'UltraSecret#2026');
  const { stegoRgba } = embedPacketIntoRgba(cover, 128, 128, packet, 2, 'UltraSecret#2026');

  const extracted = extractPacketFromRgba(stegoRgba, 128, 128, 2, 'UltraSecret#2026');
  assert.equal(extracted.encrypted, true);

  // Correct password succeeds
  const decoded = await unpackStegoBody(
    extracted.bodyBytes,
    extracted.encrypted,
    'UltraSecret#2026',
    2
  );
  assert.equal(decoded.kind, 'file');
  assert.equal(decoded.fileName, 'key.txt');
  assert.deepEqual(Array.from(decoded.rawBytes), [72, 101, 108, 108, 111, 255, 0, 42]);

  // Wrong AES password throws WRONG_PASSWORD even if outer pixels were somehow extracted
  await assert.rejects(
    () => unpackStegoBody(extracted.bodyBytes, true, 'BadPassword', 2),
    /WRONG_PASSWORD/
  );
});

test('Secret-Image-in-Image payload roundtrip recovers intact image bytes', async () => {
  const cover = makeCoverRgba(140, 140);
  const fakeSecretWebp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 99, 88, 77]);
  const inner = serializeInnerPayload({
    kind: 'secret-image',
    fileName: 'hidden.webp',
    mimeType: 'image/webp',
    rawBytes: fakeSecretWebp,
  });

  const packet = await buildStegoPacket(inner, false, '');
  const { stegoRgba } = embedPacketIntoRgba(cover, 140, 140, packet, 1, '');
  const extracted = extractPacketFromRgba(stegoRgba, 140, 140, 'auto', '');
  const decoded = await unpackStegoBody(extracted.bodyBytes, false, '', extracted.bitsPerChannelUsed);

  assert.equal(decoded.kind, 'secret-image');
  assert.equal(decoded.mimeType, 'image/webp');
  assert.deepEqual(Array.from(decoded.rawBytes), Array.from(fakeSecretWebp));
});

test('DCT invisible ownership watermark embeds cleanly and survives mild resizing + quantization', () => {
  const w = 512;
  const h = 512;
  const cover = makeCoverRgba(w, h);
  const ownerId = '@studio2026';

  const { watermarkedRgba, psnrDb } = embedDctWatermark(cover, w, h, ownerId, 28);
  assert.ok(psnrDb >= 36, `DCT watermark PSNR too low: ${psnrDb}`);

  // Direct verification
  const direct = verifyDctWatermark(watermarkedRgba, w, h, ownerId);
  assert.equal(direct.detected, true);
  assert.equal(direct.extractedOwnerId, ownerId);
  assert.equal(direct.expectedMatch, true);
  assert.ok(direct.confidencePct >= 90, `Direct confidence expected >= 90, got ${direct.confidencePct}`);

  // Mild resize (512 -> 400 -> verify directly at 400x400) + mild rounding noise
  const shrunk = resizeBilinear(watermarkedRgba, w, h, 400, 400);
  for (let i = 0; i < shrunk.length; i += 4) {
    // Quantize slightly as a mild lossy compression proxy
    shrunk[i] = Math.round(shrunk[i] / 4) * 4;
    shrunk[i + 1] = Math.round(shrunk[i + 1] / 4) * 4;
    shrunk[i + 2] = Math.round(shrunk[i + 2] / 4) * 4;
  }

  const verifiedAfterAttack = verifyDctWatermark(shrunk, 400, 400, ownerId);
  assert.equal(verifiedAfterAttack.detected, true);
  assert.equal(verifiedAfterAttack.extractedOwnerId, ownerId);
  assert.ok(
    verifiedAfterAttack.confidencePct >= 80,
    `Expected DCT confidence >= 80 after resize+quant, got ${verifiedAfterAttack.confidencePct}`
  );
});

test('STEGO_STUDIO_STRINGS supports all 16 languages cleanly without Arabic leakage', () => {
  for (const lang of SUPPORTED_LANG_CODES) {
    const s = STEGO_STUDIO_STRINGS[lang];
    assert.ok(s, `Missing stego strings for ${lang}`);
    assert.ok(s.encodeAction.length > 0);
    assert.ok(s.socialRecompressWarnTitle.length > 0);
    if (lang !== 'ar' && lang !== 'ur') {
      assert.ok(
        !/[\u0600-\u06FF]/.test(s.toolbarSummary),
        `Unexpected Arabic text in ${lang} toolbarSummary`
      );
    }
  }
});
