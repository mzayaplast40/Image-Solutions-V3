// Pure TypeScript Animated WebP (RIFF VP8X + ANIM + ANMF) and APNG (acTL + fcTL + fdAT) container muxers.

import { crc32Bytes } from '../zipArchive.ts';

export interface MuxWebpFrameInput {
  webpBytes: Uint8Array;
  delayMs: number;
}

export interface MuxWebpOptions {
  width: number;
  height: number;
  loopCount: number; // 0 = infinite
  hasAlpha: boolean;
  bgColorRgba?: [number, number, number, number];
}

function writeAscii4(buf: Uint8Array, offset: number, fourcc: string): void {
  buf[offset] = fourcc.charCodeAt(0) & 0xff;
  buf[offset + 1] = fourcc.charCodeAt(1) & 0xff;
  buf[offset + 2] = fourcc.charCodeAt(2) & 0xff;
  buf[offset + 3] = fourcc.charCodeAt(3) & 0xff;
}

function readAscii4(buf: Uint8Array, offset: number): string {
  return String.fromCharCode(buf[offset], buf[offset + 1], buf[offset + 2], buf[offset + 3]);
}

function writeUint24LE(buf: Uint8Array, offset: number, val: number): void {
  const v = Math.max(0, Math.min(0xffffff, Math.floor(val)));
  buf[offset] = v & 0xff;
  buf[offset + 1] = (v >>> 8) & 0xff;
  buf[offset + 2] = (v >>> 16) & 0xff;
}

function makeRiffChunk(fourcc: string, payload: Uint8Array): Uint8Array {
  const pad = payload.byteLength % 2;
  const out = new Uint8Array(8 + payload.byteLength + pad);
  writeAscii4(out, 0, fourcc);
  const view = new DataView(out.buffer);
  view.setUint32(4, payload.byteLength, true);
  out.set(payload, 8);
  return out;
}

/**
 * Extracts raw bitstream sub-chunks (`ALPH`, `VP8 `, `VP8L`) from a single-frame WebP RIFF file.
 */
function extractWebpFrameBitstreamChunks(webpBytes: Uint8Array): {
  chunks: Uint8Array[];
  foundAlpha: boolean;
} {
  if (
    webpBytes.byteLength < 12 ||
    readAscii4(webpBytes, 0) !== 'RIFF' ||
    readAscii4(webpBytes, 8) !== 'WEBP'
  ) {
    throw new Error('Invalid WebP frame bytes');
  }

  const view = new DataView(webpBytes.buffer, webpBytes.byteOffset, webpBytes.byteLength);
  const chunks: Uint8Array[] = [];
  let foundAlpha = false;
  let offset = 12;

  while (offset + 8 <= webpBytes.byteLength) {
    const id = readAscii4(webpBytes, offset);
    const size = view.getUint32(offset + 4, true);
    const end = offset + 8 + size;
    if (end > webpBytes.byteLength) break;

    if (id === 'ALPH' || id === 'VP8 ' || id === 'VP8L') {
      if (id === 'ALPH' || id === 'VP8L') {
        foundAlpha = true;
      }
      const paddedEnd = end + (size % 2);
      chunks.push(webpBytes.slice(offset, Math.min(webpBytes.byteLength, paddedEnd)));
    }

    offset = end + (size % 2);
  }

  return { chunks, foundAlpha };
}

export function muxAnimatedWebp(
  frames: readonly MuxWebpFrameInput[],
  options: MuxWebpOptions
): Uint8Array {
  if (frames.length === 0) {
    throw new Error('No WebP frames to mux');
  }
  if (frames.length === 1) {
    // Static WebP (valid directly for WhatsApp/Telegram static sticker presets)
    return frames[0].webpBytes;
  }

  const width = Math.max(1, Math.round(options.width));
  const height = Math.max(1, Math.round(options.height));

  let anyAlpha = options.hasAlpha;
  const anmfChunks: Uint8Array[] = [];

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const { chunks: subChunks, foundAlpha } = extractWebpFrameBitstreamChunks(f.webpBytes);
    if (foundAlpha) anyAlpha = true;

    const subLen = subChunks.reduce((acc, c) => acc + c.byteLength, 0);
    const anmfPayload = new Uint8Array(16 + subLen);

    // X offset/2 (3), Y offset/2 (3), W-1 (3), H-1 (3)
    writeUint24LE(anmfPayload, 0, 0);
    writeUint24LE(anmfPayload, 3, 0);
    writeUint24LE(anmfPayload, 6, width - 1);
    writeUint24LE(anmfPayload, 9, height - 1);
    // Duration in ms (>= 8 ms required for WhatsApp animated stickers)
    const durationMs = Math.max(8, Math.min(0xffffff, Math.round(f.delayMs)));
    writeUint24LE(anmfPayload, 12, durationMs);
    // Flags byte: bit 1 (0x02) = do not blend (replace cleanly so alpha regions clear), bit 0 (0x01) = dispose to bg
    anmfPayload[15] = options.hasAlpha ? 0x03 : 0x02;

    let pos = 16;
    for (const sc of subChunks) {
      anmfPayload.set(sc, pos);
      pos += sc.byteLength;
    }

    anmfChunks.push(makeRiffChunk('ANMF', anmfPayload));
  }

  // VP8X (10 bytes): flags (4) + width-1 (3) + height-1 (3)
  const vp8xPayload = new Uint8Array(10);
  const vp8xFlags = 0x02 | (anyAlpha ? 0x10 : 0x00); // ANIMATION (bit 1) + ALPHA (bit 4)
  new DataView(vp8xPayload.buffer).setUint32(0, vp8xFlags, true);
  writeUint24LE(vp8xPayload, 4, width - 1);
  writeUint24LE(vp8xPayload, 7, height - 1);
  const vp8xChunk = makeRiffChunk('VP8X', vp8xPayload);

  // ANIM (6 bytes): BGRA background (4) + loopCount (2 LE)
  const animPayload = new Uint8Array(6);
  const bg = options.bgColorRgba ?? [0, 0, 0, 0];
  animPayload[0] = bg[2]; // B
  animPayload[1] = bg[1]; // G
  animPayload[2] = bg[0]; // R
  animPayload[3] = bg[3]; // A
  new DataView(animPayload.buffer).setUint16(4, Math.max(0, Math.min(65535, options.loopCount)), true);
  const animChunk = makeRiffChunk('ANIM', animPayload);

  const bodyLen =
    4 +
    vp8xChunk.byteLength +
    animChunk.byteLength +
    anmfChunks.reduce((acc, c) => acc + c.byteLength, 0);

  const out = new Uint8Array(8 + bodyLen);
  writeAscii4(out, 0, 'RIFF');
  new DataView(out.buffer).setUint32(4, bodyLen, true);
  writeAscii4(out, 8, 'WEBP');

  let cursor = 12;
  out.set(vp8xChunk, cursor);
  cursor += vp8xChunk.byteLength;
  out.set(animChunk, cursor);
  cursor += animChunk.byteLength;
  for (const ch of anmfChunks) {
    out.set(ch, cursor);
    cursor += ch.byteLength;
  }

  return out;
}

// ==========================================
// APNG (acTL + fcTL + fdAT) Container Muxer
// ==========================================
const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

interface ParsedPngChunks {
  ihdrPayload: Uint8Array;
  pltePayload: Uint8Array | null;
  trnsPayload: Uint8Array | null;
  idats: Uint8Array[];
}

function parsePngForApng(pngBytes: Uint8Array): ParsedPngChunks {
  if (pngBytes.byteLength < 8) throw new Error('Invalid PNG');
  for (let i = 0; i < 8; i++) {
    if (pngBytes[i] !== PNG_SIGNATURE[i]) throw new Error('Invalid PNG signature');
  }

  const view = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);
  let ihdrPayload: Uint8Array | null = null;
  let pltePayload: Uint8Array | null = null;
  let trnsPayload: Uint8Array | null = null;
  const idats: Uint8Array[] = [];

  let offset = 8;
  while (offset + 12 <= pngBytes.byteLength) {
    const len = view.getUint32(offset, false);
    const type = readAscii4(pngBytes, offset + 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > pngBytes.byteLength) break;

    const payload = pngBytes.slice(dataStart, dataEnd);
    if (type === 'IHDR') ihdrPayload = payload;
    else if (type === 'PLTE') pltePayload = payload;
    else if (type === 'tRNS') trnsPayload = payload;
    else if (type === 'IDAT') idats.push(payload);
    else if (type === 'IEND') break;

    offset = dataEnd + 4;
  }

  if (!ihdrPayload || idats.length === 0) {
    throw new Error('PNG missing IHDR or IDAT chunks');
  }
  return { ihdrPayload, pltePayload, trnsPayload, idats };
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.byteLength);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.byteLength, false);
  writeAscii4(out, 4, type);
  out.set(data, 8);
  const crc = crc32Bytes(out.subarray(4, 8 + data.byteLength));
  view.setUint32(8 + data.byteLength, crc, false);
  return out;
}

export interface MuxApngFrameInput {
  pngBytes: Uint8Array;
  delayMs: number;
}

export interface MuxApngOptions {
  width: number;
  height: number;
  loopCount: number; // 0 = infinite
}

export function muxApng(
  frames: readonly MuxApngFrameInput[],
  options: MuxApngOptions
): Uint8Array {
  if (frames.length === 0) {
    throw new Error('No PNG frames to mux');
  }
  if (frames.length === 1) {
    return frames[0].pngBytes;
  }

  const parsed = frames.map((f) => parsePngForApng(f.pngBytes));
  const first = parsed[0];
  const width = Math.max(1, Math.round(options.width));
  const height = Math.max(1, Math.round(options.height));

  const chunks: Uint8Array[] = [PNG_SIGNATURE];
  chunks.push(makePngChunk('IHDR', first.ihdrPayload));
  if (first.pltePayload) chunks.push(makePngChunk('PLTE', first.pltePayload));
  if (first.trnsPayload) chunks.push(makePngChunk('tRNS', first.trnsPayload));

  // acTL: num_frames (4 BE), num_plays (4 BE)
  const actl = new Uint8Array(8);
  const actlView = new DataView(actl.buffer);
  actlView.setUint32(0, frames.length, false);
  actlView.setUint32(4, Math.max(0, options.loopCount), false);
  chunks.push(makePngChunk('acTL', actl));

  let seqNum = 0;

  const buildFctl = (delayMs: number) => {
    const fctl = new Uint8Array(26);
    const v = new DataView(fctl.buffer);
    v.setUint32(0, seqNum++, false);
    v.setUint32(4, width, false);
    v.setUint32(8, height, false);
    v.setUint32(12, 0, false); // x_offset
    v.setUint32(16, 0, false); // y_offset
    v.setUint16(20, Math.max(10, Math.min(65535, Math.round(delayMs))), false); // delay_num
    v.setUint16(22, 1000, false); // delay_den = 1/1000 s
    fctl[24] = 1; // dispose_op = APNG_DISPOSE_OP_BACKGROUND (1)
    fctl[25] = 0; // blend_op = APNG_BLEND_OP_SOURCE (0)
    return makePngChunk('fcTL', fctl);
  };

  // Frame 0 uses fcTL + IDAT
  chunks.push(buildFctl(frames[0].delayMs));
  for (const idat of first.idats) {
    chunks.push(makePngChunk('IDAT', idat));
  }

  // Subsequent frames use fcTL + fdAT
  for (let i = 1; i < parsed.length; i++) {
    chunks.push(buildFctl(frames[i].delayMs));
    for (const idat of parsed[i].idats) {
      const fdat = new Uint8Array(4 + idat.byteLength);
      new DataView(fdat.buffer).setUint32(0, seqNum++, false);
      fdat.set(idat, 4);
      chunks.push(makePngChunk('fdAT', fdat));
    }
  }

  chunks.push(makePngChunk('IEND', new Uint8Array(0)));

  const totalLen = chunks.reduce((acc, c) => acc + c.byteLength, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.byteLength;
  }
  return out;
}
