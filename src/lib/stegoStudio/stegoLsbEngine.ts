import {
  computeCrc32,
  createStegoPrng,
  readU32BE,
  STEGO_MAGIC_HEADER,
  STEGO_PACKET_HEADER_SIZE,
} from './stegoCrypto.ts';
import type {
  StegoBitsPerChannel,
  StegoImperceptibilityReport,
} from './stegoTypes.ts';

function collectOpaquePixelIndices(rgba: Uint8ClampedArray, pixelCount: number): Uint32Array {
  let opaqueCount = 0;
  for (let p = 0; p < pixelCount; p++) {
    if (rgba[p * 4 + 3] === 255) opaqueCount++;
  }
  const indices = new Uint32Array(opaqueCount);
  let k = 0;
  for (let p = 0; p < pixelCount; p++) {
    if (rgba[p * 4 + 3] === 255) {
      indices[k++] = p;
    }
  }
  return indices;
}

function buildShuffledPixelOrder(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  bitsPerChannel: StegoBitsPerChannel,
  seedKey: string
): Uint32Array {
  const order = collectOpaquePixelOrderRaw(rgba, width * height);
  const rng = createStegoPrng(`${seedKey}::${width}x${height}::bpc${bitsPerChannel}`);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }
  return order;
}

function collectOpaquePixelOrderRaw(rgba: Uint8ClampedArray, pixelCount: number): Uint32Array {
  return collectOpaquePixelIndices(rgba, pixelCount);
}

/**
 * Computes exact payload capacity in bytes (excluding the 13-byte STG4 header)
 * across opaque pixels (alpha === 255) to guarantee browser PNG roundtrip bit fidelity.
 */
export function calculateLsbCapacityBytes(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  bitsPerChannel: StegoBitsPerChannel
): number {
  const pixelCount = width * height;
  let opaqueCount = 0;
  for (let p = 0; p < pixelCount; p++) {
    if (rgba[p * 4 + 3] === 255) opaqueCount++;
  }
  const totalBits = opaqueCount * 3 * bitsPerChannel;
  return Math.max(0, Math.floor(totalBits / 8) - STEGO_PACKET_HEADER_SIZE);
}

export function computePsnrAndDiff(
  orig: Uint8ClampedArray,
  modified: Uint8ClampedArray,
  width: number,
  height: number
): StegoImperceptibilityReport {
  const totalPixels = width * height;
  const diff = new Uint8ClampedArray(new ArrayBuffer(orig.length));
  let sumSq = 0;
  let maxChannelDelta = 0;
  let modifiedPixels = 0;

  for (let p = 0; p < totalPixels; p++) {
    const i = p * 4;
    const dr = Math.abs(modified[i] - orig[i]);
    const dg = Math.abs(modified[i + 1] - orig[i + 1]);
    const db = Math.abs(modified[i + 2] - orig[i + 2]);
    if (dr > 0 || dg > 0 || db > 0) modifiedPixels++;
    if (dr > maxChannelDelta) maxChannelDelta = dr;
    if (dg > maxChannelDelta) maxChannelDelta = dg;
    if (db > maxChannelDelta) maxChannelDelta = db;
    sumSq += dr * dr + dg * dg + db * db;

    diff[i] = Math.min(255, dr * 36);
    diff[i + 1] = Math.min(255, dg * 36);
    diff[i + 2] = Math.min(255, db * 36);
    diff[i + 3] = 255;
  }

  const mse = sumSq / Math.max(1, totalPixels * 3);
  const psnrDb = mse <= 1e-9 ? 99.9 : Number((10 * Math.log10((255 * 255) / mse)).toFixed(2));

  return {
    psnrDb,
    maxChannelDelta,
    modifiedPixels,
    totalPixels,
    diffRgbaBuffer: diff.buffer,
  };
}

export function embedPacketIntoRgba(
  coverRgba: Uint8ClampedArray,
  width: number,
  height: number,
  packetBytes: Uint8Array,
  bitsPerChannel: StegoBitsPerChannel,
  seedKey: string
): {
  stegoRgba: Uint8ClampedArray<ArrayBuffer>;
  report: StegoImperceptibilityReport;
} {
  const order = buildShuffledPixelOrder(coverRgba, width, height, bitsPerChannel, seedKey);
  const capacityBits = order.length * 3 * bitsPerChannel;
  const neededBits = packetBytes.length * 8;
  if (neededBits > capacityBits) {
    throw new Error('CAPACITY_EXCEEDED');
  }

  const stegoRgba = new Uint8ClampedArray(new ArrayBuffer(coverRgba.length));
  stegoRgba.set(coverRgba);

  const maskClear = ~((1 << bitsPerChannel) - 1) & 0xff;
  let bitIdx = 0;

  for (let o = 0; o < order.length && bitIdx < neededBits; o++) {
    const px = order[o];
    const base = px * 4;
    for (let ch = 0; ch < 3 && bitIdx < neededBits; ch++) {
      let chunk = 0;
      for (let b = 0; b < bitsPerChannel; b++) {
        let bit = 0;
        if (bitIdx < neededBits) {
          const bytePos = bitIdx >>> 3;
          const bitOffset = 7 - (bitIdx & 7);
          bit = (packetBytes[bytePos] >>> bitOffset) & 1;
        }
        chunk = (chunk << 1) | bit;
        bitIdx++;
      }
      stegoRgba[base + ch] = (stegoRgba[base + ch] & maskClear) | chunk;
    }
  }

  const report = computePsnrAndDiff(coverRgba, stegoRgba, width, height);
  return { stegoRgba, report };
}

function tryExtractForBpc(
  stegoRgba: Uint8ClampedArray,
  width: number,
  height: number,
  bitsPerChannel: StegoBitsPerChannel,
  seedKey: string
): {
  encrypted: boolean;
  bitsPerChannelUsed: StegoBitsPerChannel;
  bodyBytes: Uint8Array<ArrayBuffer>;
} | null {
  const order = buildShuffledPixelOrder(stegoRgba, width, height, bitsPerChannel, seedKey);
  const capacityBytes = Math.floor((order.length * 3 * bitsPerChannel) / 8);
  if (capacityBytes < STEGO_PACKET_HEADER_SIZE) return null;

  // Decode bitstream lazily: first extract header (13 bytes)
  const header = new Uint8Array(STEGO_PACKET_HEADER_SIZE);
  let slotIndex = 0;
  let currentByte = 0;
  let bitCount = 0;
  let byteCursor = 0;

  const totalSlots = order.length * 3;
  while (slotIndex < totalSlots && byteCursor < STEGO_PACKET_HEADER_SIZE) {
    const px = order[Math.floor(slotIndex / 3)];
    const ch = slotIndex % 3;
    const val = stegoRgba[px * 4 + ch];
    for (let b = bitsPerChannel - 1; b >= 0; b--) {
      currentByte = (currentByte << 1) | ((val >>> b) & 1);
      bitCount++;
      if (bitCount === 8) {
        header[byteCursor++] = currentByte & 0xff;
        currentByte = 0;
        bitCount = 0;
        if (byteCursor >= STEGO_PACKET_HEADER_SIZE) break;
      }
    }
    slotIndex++;
  }

  if (
    header[0] !== STEGO_MAGIC_HEADER[0] ||
    header[1] !== STEGO_MAGIC_HEADER[1] ||
    header[2] !== STEGO_MAGIC_HEADER[2] ||
    header[3] !== STEGO_MAGIC_HEADER[3]
  ) {
    return null;
  }

  const flags = header[4];
  const bodyLen = readU32BE(header, 5);
  const expectedCrc = readU32BE(header, 9);
  if (bodyLen + STEGO_PACKET_HEADER_SIZE > capacityBytes) {
    return null;
  }

  // Re-extract exact (13 + bodyLen) bytes cleanly from start to preserve exact bit alignment across slot boundaries
  const totalBytes = STEGO_PACKET_HEADER_SIZE + bodyLen;
  const fullPacket = new Uint8Array(totalBytes);
  currentByte = 0;
  bitCount = 0;
  byteCursor = 0;

  for (let s = 0; s < totalSlots && byteCursor < totalBytes; s++) {
    const px = order[Math.floor(s / 3)];
    const ch = s % 3;
    const val = stegoRgba[px * 4 + ch];
    for (let b = bitsPerChannel - 1; b >= 0; b--) {
      currentByte = (currentByte << 1) | ((val >>> b) & 1);
      bitCount++;
      if (bitCount === 8) {
        fullPacket[byteCursor++] = currentByte & 0xff;
        currentByte = 0;
        bitCount = 0;
        if (byteCursor >= totalBytes) break;
      }
    }
  }

  const body = new Uint8Array(new ArrayBuffer(bodyLen));
  body.set(fullPacket.subarray(STEGO_PACKET_HEADER_SIZE));

  const actualCrc = computeCrc32(body);
  if (actualCrc !== expectedCrc) {
    throw new Error('CRC_MISMATCH');
  }

  return {
    encrypted: (flags & 0x01) !== 0,
    bitsPerChannelUsed: bitsPerChannel,
    bodyBytes: body,
  };
}

export function extractPacketFromRgba(
  stegoRgba: Uint8ClampedArray,
  width: number,
  height: number,
  bitsPerChannel: StegoBitsPerChannel | 'auto',
  seedKey: string
): {
  encrypted: boolean;
  bitsPerChannelUsed: StegoBitsPerChannel;
  bodyBytes: Uint8Array<ArrayBuffer>;
} {
  const candidates: StegoBitsPerChannel[] =
    bitsPerChannel === 'auto' ? [1, 2, 3] : [bitsPerChannel];

  let sawCrcError = false;
  for (const bpc of candidates) {
    try {
      const hit = tryExtractForBpc(stegoRgba, width, height, bpc, seedKey);
      if (hit) return hit;
    } catch (err) {
      if (err instanceof Error && err.message === 'CRC_MISMATCH') {
        sawCrcError = true;
      }
    }
  }

  throw new Error(sawCrcError ? 'CRC_MISMATCH' : 'NO_MAGIC_FOUND');
}
