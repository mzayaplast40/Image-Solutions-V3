import type { StegoDecodedPayload, StegoPayloadKind } from './stegoTypes.ts';

const MAGIC_BYTES = [0x53, 0x54, 0x47, 0x34] as const; // "STG4"
const PBKDF2_ITERATIONS = 120_000;

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function computeCrc16(bytes: Uint8Array): number {
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc & 0xffff;
}

function writeU16BE(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = (val >>> 8) & 0xff;
  buf[offset + 1] = val & 0xff;
}

function readU16BE(buf: Uint8Array, offset: number): number {
  return ((buf[offset] << 8) | buf[offset + 1]) >>> 0;
}

function writeU32BE(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = (val >>> 24) & 0xff;
  buf[offset + 1] = (val >>> 16) & 0xff;
  buf[offset + 2] = (val >>> 8) & 0xff;
  buf[offset + 3] = val & 0xff;
}

export function readU32BE(buf: Uint8Array, offset: number): number {
  return (
    ((buf[offset] << 24) |
      (buf[offset + 1] << 16) |
      (buf[offset + 2] << 8) |
      buf[offset + 3]) >>>
    0
  );
}

/**
 * Deterministic 32-bit FNV-1a hash + Mulberry32 PRNG for Worker-safe seeded pixel permutation.
 */
export function hashStringToSeed32(input: string): number {
  let h = 0x811c9dc5;
  const bytes = new TextEncoder().encode(input);
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0 || 0x9e3779b9;
}

export function createStegoPrng(seedKey: string): () => number {
  let state = hashStringToSeed32(seedKey);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function encodePayloadKindCode(kind: StegoPayloadKind): number {
  if (kind === 'file') return 1;
  if (kind === 'secret-image') return 2;
  return 0;
}

function decodePayloadKindCode(code: number): StegoPayloadKind {
  if (code === 1) return 'file';
  if (code === 2) return 'secret-image';
  return 'text';
}

export function serializeInnerPayload(input: {
  kind: StegoPayloadKind;
  text?: string;
  fileName?: string;
  mimeType?: string;
  rawBytes?: Uint8Array;
}): Uint8Array {
  const enc = new TextEncoder();
  const nameBytes = enc.encode((input.fileName ?? '').slice(0, 512));
  const mimeBytes = enc.encode((input.mimeType ?? '').slice(0, 128));
  const dataBytes =
    input.kind === 'text' ? enc.encode(input.text ?? '') : (input.rawBytes ?? new Uint8Array(0));

  const out = new Uint8Array(5 + nameBytes.length + mimeBytes.length + dataBytes.length);
  out[0] = encodePayloadKindCode(input.kind);
  writeU16BE(out, 1, nameBytes.length);
  writeU16BE(out, 3, mimeBytes.length);
  out.set(nameBytes, 5);
  out.set(mimeBytes, 5 + nameBytes.length);
  out.set(dataBytes, 5 + nameBytes.length + mimeBytes.length);
  return out;
}

export function deserializeInnerPayload(
  bytes: Uint8Array,
  encrypted: boolean,
  bitsPerChannelUsed: 1 | 2 | 3
): StegoDecodedPayload {
  if (bytes.length < 5) {
    throw new Error('INVALID_FORMAT');
  }
  const dec = new TextDecoder();
  const kind = decodePayloadKindCode(bytes[0]);
  const nameLen = readU16BE(bytes, 1);
  const mimeLen = readU16BE(bytes, 3);
  const dataStart = 5 + nameLen + mimeLen;
  if (dataStart > bytes.length) {
    throw new Error('INVALID_FORMAT');
  }
  const fileName = dec.decode(bytes.subarray(5, 5 + nameLen));
  const mimeType = dec.decode(bytes.subarray(5 + nameLen, dataStart));
  const rawBytes = new Uint8Array(bytes.subarray(dataStart));
  const text = kind === 'text' ? dec.decode(rawBytes) : '';
  return {
    kind,
    text,
    fileName,
    mimeType,
    rawBytes,
    encrypted,
    bitsPerChannelUsed,
  };
}

async function deriveAesKey(password: string, salt: BufferSource): Promise<CryptoKey> {
  const subtle = globalThis.crypto.subtle;
  const keyMaterial = await subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Wraps inner payload bytes in optional Web Crypto AES-GCM encryption, then prefixes STG4 magic + flags + length + CRC32.
 */
export async function buildStegoPacket(
  innerBytes: Uint8Array,
  encryptWithPassword: boolean,
  password: string
): Promise<Uint8Array<ArrayBuffer>> {
  let body: Uint8Array;
  let flags = 0;

  if (encryptWithPassword) {
    if (!password) {
      throw new Error('PASSWORD_REQUIRED_FOR_AES');
    }
    const salt = new Uint8Array(16);
    const iv = new Uint8Array(12);
    globalThis.crypto.getRandomValues(salt);
    globalThis.crypto.getRandomValues(iv);
    const aesKey = await deriveAesKey(password, salt);
    const cipherBuf = await globalThis.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      new Uint8Array(innerBytes)
    );
    const cipherBytes = new Uint8Array(cipherBuf);
    body = new Uint8Array(salt.length + iv.length + cipherBytes.length);
    body.set(salt, 0);
    body.set(iv, salt.length);
    body.set(cipherBytes, salt.length + iv.length);
    flags = 0x01;
  } else {
    body = innerBytes;
  }

  const crc = computeCrc32(body);
  const packet = new Uint8Array(new ArrayBuffer(13 + body.length));
  packet[0] = MAGIC_BYTES[0];
  packet[1] = MAGIC_BYTES[1];
  packet[2] = MAGIC_BYTES[2];
  packet[3] = MAGIC_BYTES[3];
  packet[4] = flags;
  writeU32BE(packet, 5, body.length);
  writeU32BE(packet, 9, crc);
  packet.set(body, 13);
  return packet;
}

/**
 * Decrypts extracted body bytes using Web Crypto PBKDF2 + AES-GCM if encrypted.
 */
export async function unpackStegoBody(
  bodyBytes: Uint8Array,
  encrypted: boolean,
  password: string,
  bitsPerChannelUsed: 1 | 2 | 3
): Promise<StegoDecodedPayload> {
  if (!encrypted) {
    return deserializeInnerPayload(bodyBytes, false, bitsPerChannelUsed);
  }
  if (!password || bodyBytes.length < 28) {
    throw new Error('WRONG_PASSWORD');
  }
  const salt = new Uint8Array(bodyBytes.subarray(0, 16));
  const iv = new Uint8Array(bodyBytes.subarray(16, 28));
  const cipher = new Uint8Array(bodyBytes.subarray(28));
  try {
    const aesKey = await deriveAesKey(password, salt);
    const plainBuf = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      cipher
    );
    return deserializeInnerPayload(new Uint8Array(plainBuf), true, bitsPerChannelUsed);
  } catch {
    throw new Error('WRONG_PASSWORD');
  }
}

export const STEGO_MAGIC_HEADER = MAGIC_BYTES;
export const STEGO_PACKET_HEADER_SIZE = 13;
