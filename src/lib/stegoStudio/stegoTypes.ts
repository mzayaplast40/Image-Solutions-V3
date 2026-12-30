export type StegoBitsPerChannel = 1 | 2 | 3;

export type StegoPayloadKind = 'text' | 'file' | 'secret-image';

export interface StegoDecodedPayload {
  kind: StegoPayloadKind;
  text: string;
  fileName: string;
  mimeType: string;
  rawBytes: Uint8Array;
  encrypted: boolean;
  bitsPerChannelUsed: StegoBitsPerChannel;
}

export interface StegoImperceptibilityReport {
  psnrDb: number;
  maxChannelDelta: number;
  modifiedPixels: number;
  totalPixels: number;
  diffRgbaBuffer: ArrayBuffer;
}

export interface DctWatermarkResult {
  detected: boolean;
  confidencePct: number;
  extractedOwnerId: string;
  expectedMatch: boolean | null;
  bitAgreementPct: number;
}

export type StegoWorkerRequest =
  | {
      id: number;
      type: 'LSB_ENCODE';
      payload: {
        width: number;
        height: number;
        coverRgbaBuffer: ArrayBuffer;
        packetBuffer: ArrayBuffer;
        bitsPerChannel: StegoBitsPerChannel;
        seedKey: string;
      };
    }
  | {
      id: number;
      type: 'LSB_DECODE_EXTRACT';
      payload: {
        width: number;
        height: number;
        stegoRgbaBuffer: ArrayBuffer;
        bitsPerChannel: StegoBitsPerChannel | 'auto';
        seedKey: string;
      };
    }
  | {
      id: number;
      type: 'DCT_EMBED';
      payload: {
        width: number;
        height: number;
        rgbaBuffer: ArrayBuffer;
        ownerId: string;
        strength: number;
      };
    }
  | {
      id: number;
      type: 'DCT_VERIFY';
      payload: {
        width: number;
        height: number;
        rgbaBuffer: ArrayBuffer;
        expectedOwnerId: string;
      };
    };

export type StegoWorkerResponse =
  | {
      id: number;
      type: 'LSB_ENCODE_RESULT';
      stegoRgbaBuffer: ArrayBuffer;
      report: StegoImperceptibilityReport;
      elapsedMs: number;
    }
  | {
      id: number;
      type: 'LSB_EXTRACT_RESULT';
      encrypted: boolean;
      bitsPerChannelUsed: StegoBitsPerChannel;
      innerBuffer: ArrayBuffer;
      elapsedMs: number;
    }
  | {
      id: number;
      type: 'DCT_EMBED_RESULT';
      watermarkedRgbaBuffer: ArrayBuffer;
      psnrDb: number;
      elapsedMs: number;
    }
  | {
      id: number;
      type: 'DCT_VERIFY_RESULT';
      result: DctWatermarkResult;
      elapsedMs: number;
    }
  | {
      id: number;
      type: 'STEGO_ERROR';
      errorCode:
        | 'CAPACITY_EXCEEDED'
        | 'NO_MAGIC_FOUND'
        | 'CRC_MISMATCH'
        | 'WRONG_PASSWORD'
        | 'INVALID_FORMAT';
      message: string;
    };
