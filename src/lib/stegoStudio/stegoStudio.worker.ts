import { embedDctWatermark, verifyDctWatermark } from './stegoDctWatermark.ts';
import { embedPacketIntoRgba, extractPacketFromRgba } from './stegoLsbEngine.ts';
import type { StegoWorkerRequest, StegoWorkerResponse } from './stegoTypes.ts';

self.onmessage = (event: MessageEvent<StegoWorkerRequest>) => {
  const msg = event.data;
  const t0 = performance.now();

  try {
    if (msg.type === 'LSB_ENCODE') {
      const cover = new Uint8ClampedArray(msg.payload.coverRgbaBuffer);
      const packet = new Uint8Array(msg.payload.packetBuffer);
      const { stegoRgba, report } = embedPacketIntoRgba(
        cover,
        msg.payload.width,
        msg.payload.height,
        packet,
        msg.payload.bitsPerChannel,
        msg.payload.seedKey
      );
      const res: StegoWorkerResponse = {
        id: msg.id,
        type: 'LSB_ENCODE_RESULT',
        stegoRgbaBuffer: stegoRgba.buffer,
        report,
        elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
      };
      self.postMessage(res, [stegoRgba.buffer, report.diffRgbaBuffer]);
      return;
    }

    if (msg.type === 'LSB_DECODE_EXTRACT') {
      const stego = new Uint8ClampedArray(msg.payload.stegoRgbaBuffer);
      const extracted = extractPacketFromRgba(
        stego,
        msg.payload.width,
        msg.payload.height,
        msg.payload.bitsPerChannel,
        msg.payload.seedKey
      );
      const res: StegoWorkerResponse = {
        id: msg.id,
        type: 'LSB_EXTRACT_RESULT',
        encrypted: extracted.encrypted,
        bitsPerChannelUsed: extracted.bitsPerChannelUsed,
        innerBuffer: extracted.bodyBytes.buffer,
        elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
      };
      self.postMessage(res, [extracted.bodyBytes.buffer]);
      return;
    }

    if (msg.type === 'DCT_EMBED') {
      const rgba = new Uint8ClampedArray(msg.payload.rgbaBuffer);
      const { watermarkedRgba, psnrDb } = embedDctWatermark(
        rgba,
        msg.payload.width,
        msg.payload.height,
        msg.payload.ownerId,
        msg.payload.strength
      );
      const res: StegoWorkerResponse = {
        id: msg.id,
        type: 'DCT_EMBED_RESULT',
        watermarkedRgbaBuffer: watermarkedRgba.buffer,
        psnrDb,
        elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
      };
      self.postMessage(res, [watermarkedRgba.buffer]);
      return;
    }

    if (msg.type === 'DCT_VERIFY') {
      const rgba = new Uint8ClampedArray(msg.payload.rgbaBuffer);
      const result = verifyDctWatermark(
        rgba,
        msg.payload.width,
        msg.payload.height,
        msg.payload.expectedOwnerId
      );
      const res: StegoWorkerResponse = {
        id: msg.id,
        type: 'DCT_VERIFY_RESULT',
        result,
        elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
      };
      self.postMessage(res);
    }
  } catch (err) {
    const code =
      err instanceof Error &&
      (err.message === 'CAPACITY_EXCEEDED' ||
        err.message === 'NO_MAGIC_FOUND' ||
        err.message === 'CRC_MISMATCH')
        ? err.message
        : 'INVALID_FORMAT';
    const res: StegoWorkerResponse = {
      id: msg.id,
      type: 'STEGO_ERROR',
      errorCode: code,
      message: err instanceof Error ? err.message : 'Steganography worker failure',
    };
    self.postMessage(res);
  }
};
