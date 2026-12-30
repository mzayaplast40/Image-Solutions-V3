import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Lock,
  ShieldCheck,
  Sparkles,
  SplitSquareHorizontal,
  Unlock,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { getStegoStudioStrings } from '../../i18n/stegoStudioStrings.ts';
import {
  buildStegoPacket,
  serializeInnerPayload,
  unpackStegoBody,
} from '../../lib/stegoStudio/stegoCrypto.ts';
import { calculateLsbCapacityBytes } from '../../lib/stegoStudio/stegoLsbEngine.ts';
import type {
  DctWatermarkResult,
  StegoBitsPerChannel,
  StegoDecodedPayload,
  StegoWorkerRequest,
  StegoWorkerResponse,
} from '../../lib/stegoStudio/stegoTypes.ts';

type StudioTab = 'encode' | 'decode' | 'dct' | 'secret-image' | 'puzzle';
type StagePreviewMode = 'original' | 'stego' | 'diff';

interface CoverBufferState {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  previewUrl: string;
  objectUrl: string | null;
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function buildBuiltinSampleCover(): CoverBufferState {
  const w = 720;
  const h = 540;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      rgba: new Uint8ClampedArray(w * h * 4),
      width: w,
      height: h,
      previewUrl: '',
      objectUrl: null,
    };
  }

  // Rich natural-looking dusk gradient + architectural forms ideal for LSB & DCT testing
  const sky = ctx.createLinearGradient(0, 0, w, h);
  sky.addColorStop(0, '#0F172A');
  sky.addColorStop(0.45, '#1D4ED8');
  sky.addColorStop(0.75, '#DB2777');
  sky.addColorStop(1, '#F59E0B');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Subtle mountain silhouettes
  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.62);
  ctx.lineTo(w * 0.25, h * 0.45);
  ctx.lineTo(w * 0.52, h * 0.58);
  ctx.lineTo(w * 0.8, h * 0.38);
  ctx.lineTo(w, h * 0.54);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Soft glowing orb
  const sun = ctx.createRadialGradient(w * 0.65, h * 0.3, 10, w * 0.65, h * 0.3, 110);
  sun.addColorStop(0, '#FEF08A');
  sun.addColorStop(0.45, 'rgba(249, 115, 22, 0.75)');
  sun.addColorStop(1, 'rgba(249, 115, 22, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  return {
    rgba: imgData.data,
    width: w,
    height: h,
    previewUrl: canvas.toDataURL('image/png'),
    objectUrl: null,
  };
}

function imageFileToRgba(file: File): Promise<{
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  objectUrl: string;
}> {
  return new Promise((resolve, reject) => {
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || 720;
      const height = img.naturalHeight || 540;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        URL.revokeObjectURL(objUrl);
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const data = ctx.getImageData(0, 0, width, height);
      resolve({ rgba: data.data, width, height, objectUrl: objUrl });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error('Failed to load image'));
    };
    img.src = objUrl;
  });
}

function rgbaToCanvasBlob(rgba: Uint8ClampedArray, width: number, height: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas unavailable'));
      return;
    }
    ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG export failed'));
    }, 'image/png');
  });
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Encodes a secret image into compact PNG or WebP/JPEG bytes guaranteed to fit within target byte budget.
 */
async function compressSecretImageToBudget(
  file: File,
  maxBytes: number
): Promise<{ bytes: Uint8Array; mimeType: string; fileName: string }> {
  const loaded = await imageFileToRgba(file);
  URL.revokeObjectURL(loaded.objectUrl);

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = loaded.width;
  srcCanvas.height = loaded.height;
  const sctx = srcCanvas.getContext('2d');
  if (!sctx) throw new Error('Canvas unavailable');
  sctx.putImageData(
    new ImageData(new Uint8ClampedArray(loaded.rgba), loaded.width, loaded.height),
    0,
    0
  );

  // Try scales from 1.0 downward until encoded image fits cleanly in LSB capacity
  const scales = [1, 0.75, 0.55, 0.4, 0.28, 0.18, 0.12];
  for (const scale of scales) {
    const tw = Math.max(32, Math.round(loaded.width * scale));
    const th = Math.max(32, Math.round(loaded.height * scale));
    const c = document.createElement('canvas');
    c.width = tw;
    c.height = th;
    const ctx = c.getContext('2d');
    if (!ctx) continue;
    ctx.drawImage(srcCanvas, 0, 0, tw, th);

    for (const quality of [0.85, 0.68, 0.5]) {
      const blob = await new Promise<Blob | null>((res) =>
        c.toBlob((b) => res(b), 'image/webp', quality)
      );
      if (blob && blob.size <= maxBytes) {
        return {
          bytes: new Uint8Array(await blob.arrayBuffer()),
          mimeType: 'image/webp',
          fileName: file.name.replace(/\.[^.]+$/, '') + '.webp',
        };
      }
    }
  }

  throw new Error('CAPACITY_EXCEEDED');
}

function buildDecoratedPuzzleCanvasRgba(
  coverRgba: Uint8ClampedArray,
  coverW: number,
  coverH: number,
  headline: string,
  cluePrompt: string,
  isRtl: boolean
): { rgba: Uint8ClampedArray; width: number; height: number } {
  const padX = 36;
  const headerH = 92;
  const footerH = 74;
  const width = Math.max(540, coverW + padX * 2);
  const height = coverH + headerH + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { rgba: coverRgba, width: coverW, height: coverH };
  }

  // Dark editorial gallery card frame
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#0F172A');
  bgGrad.addColorStop(1, '#1E1B4B');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(244, 114, 182, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  // Header text
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(headline, width / 2, 46, width - 56);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 14px system-ui, -apple-system, sans-serif';
  ctx.fillText(cluePrompt, width / 2, 74, width - 56);

  // Blit original cover image centered cleanly
  const temp = document.createElement('canvas');
  temp.width = coverW;
  temp.height = coverH;
  const tctx = temp.getContext('2d');
  if (tctx) {
    tctx.putImageData(new ImageData(new Uint8ClampedArray(coverRgba), coverW, coverH), 0, 0);
    const drawX = Math.round((width - coverW) / 2);
    ctx.drawImage(temp, drawX, headerH);
  }

  // Footer clue reminder
  ctx.direction = 'ltr';
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 13px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(
    'STEGANOGRAPHY PNG • SEND AS DOCUMENT / FILE (NO COMPRESSION)',
    width / 2,
    headerH + coverH + 42,
    width - 56
  );

  const imgData = ctx.getImageData(0, 0, width, height);
  return { rgba: imgData.data, width, height };
}

export function StegoWatermarkWorkbench() {
  const { lang } = useApp();
  const s = getStegoStudioStrings(lang);
  const isRtl = lang === 'ar' || lang === 'ur';

  const [activeTab, setActiveTab] = useState<StudioTab>(() => {
    if (typeof window !== 'undefined' && window.location.hash.includes('decode')) {
      return 'decode';
    }
    return 'encode';
  });

  const [cover, setCover] = useState<CoverBufferState>(() => buildBuiltinSampleCover());
  const [stegoOutput, setStegoOutput] = useState<{
    rgba: Uint8ClampedArray;
    width: number;
    height: number;
    psnrDb: number;
    diffRgba: Uint8ClampedArray | null;
  } | null>(null);
  const [previewMode, setPreviewMode] = useState<StagePreviewMode>('original');

  // Shared Encode options
  const [bitsPerChannel, setBitsPerChannel] = useState<StegoBitsPerChannel>(1);
  const [password, setPassword] = useState<string>('');
  const [encryptAes, setEncryptAes] = useState<boolean>(false);
  const [payloadKind, setPayloadKind] = useState<'text' | 'file'>('text');
  const [secretText, setSecretText] = useState<string>('');
  const [secretFile, setSecretFile] = useState<{
    name: string;
    mime: string;
    bytes: Uint8Array;
  } | null>(null);

  // Decode options & results
  const [decodeBpc, setDecodeBpc] = useState<StegoBitsPerChannel | 'auto'>('auto');
  const [decodedResult, setDecodedResult] = useState<StegoDecodedPayload | null>(null);
  const [revealedSecretUrl, setRevealedSecretUrl] = useState<string | null>(null);
  const [secretWipePct, setSecretWipePct] = useState<number>(50);

  // DCT options & results
  const [dctOwnerId, setDctOwnerId] = useState<string>('@studio2026');
  const [dctStrength, setDctStrength] = useState<number>(28);
  const [dctExpectedOwner, setDctExpectedOwner] = useState<string>('');
  const [dctVerifyResult, setDctVerifyResult] = useState<DctWatermarkResult | null>(null);

  // Secret-Image-in-Image state
  const [hiddenImgFile, setHiddenImgFile] = useState<File | null>(null);

  // Shareable Puzzle Card state
  const [puzzleHeadline, setPuzzleHeadline] = useState<string>(s.puzzleDefaultHeadline);
  const [puzzlePrompt, setPuzzlePrompt] = useState<string>(s.puzzleDefaultPrompt);
  const [puzzleSecret, setPuzzleSecret] = useState<string>('');

  // Status UI feedback
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedPng, setCopiedPng] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [copiedText, setCopiedText] = useState<boolean>(false);

  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef<number>(0);
  const pendingResolversRef = useRef<
    Map<
      number,
      {
        resolve: (res: StegoWorkerResponse) => void;
        reject: (err: Error) => void;
      }
    >
  >(new Map());

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const secretFileInputRef = useRef<HTMLInputElement | null>(null);
  const secretImgInputRef = useRef<HTMLInputElement | null>(null);
  const dctVerifyInputRef = useRef<HTMLInputElement | null>(null);

  // Keep puzzle defaults synced when user switches UI language and hasn't edited
  useEffect(() => {
    setPuzzleHeadline(s.puzzleDefaultHeadline);
    setPuzzlePrompt(s.puzzleDefaultPrompt);
  }, [s.puzzleDefaultHeadline, s.puzzleDefaultPrompt]);

  // Spawn dedicated Web Worker cleanly with termination on unmount
  useEffect(() => {
    const worker = new Worker(
      new URL('../../lib/stegoStudio/stegoStudio.worker.ts', import.meta.url),
      { type: 'module' }
    );
    worker.onmessage = (event: MessageEvent<StegoWorkerResponse>) => {
      const msg = event.data;
      const entry = pendingResolversRef.current.get(msg.id);
      if (!entry) return;
      pendingResolversRef.current.delete(msg.id);
      if (msg.type === 'STEGO_ERROR') {
        entry.reject(new Error(msg.errorCode));
      } else {
        entry.resolve(msg);
      }
    };
    workerRef.current = worker;

    return () => {
      worker.terminate();
      workerRef.current = null;
      pendingResolversRef.current.clear();
    };
  }, []);

  // Revoke any object URLs cleanly on unmount
  useEffect(() => {
    return () => {
      if (cover.objectUrl) URL.revokeObjectURL(cover.objectUrl);
      if (revealedSecretUrl) URL.revokeObjectURL(revealedSecretUrl);
    };
  }, [cover.objectUrl, revealedSecretUrl]);

  const callWorker = useCallback(
    (reqBuilder: (id: number) => { req: StegoWorkerRequest; transfer: Transferable[] }) => {
      const worker = workerRef.current;
      if (!worker) return Promise.reject(new Error('Worker unavailable'));
      const id = ++reqIdRef.current;
      const { req, transfer } = reqBuilder(id);
      return new Promise<StegoWorkerResponse>((resolve, reject) => {
        pendingResolversRef.current.set(id, { resolve, reject });
        worker.postMessage(req, transfer);
      });
    },
    []
  );

  // Render active preview canvas (Original / Encoded PNG / 36x Diff Map)
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    let targetRgba = cover.rgba;
    let w = cover.width;
    let h = cover.height;

    if (previewMode === 'stego' && stegoOutput) {
      targetRgba = stegoOutput.rgba;
      w = stegoOutput.width;
      h = stegoOutput.height;
    } else if (previewMode === 'diff' && stegoOutput?.diffRgba) {
      targetRgba = stegoOutput.diffRgba;
      w = stegoOutput.width;
      h = stegoOutput.height;
    }

    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.putImageData(new ImageData(new Uint8ClampedArray(targetRgba), w, h), 0, 0);
    }
  }, [cover, stegoOutput, previewMode]);

  const loadCoverFile = useCallback(async (file: File | undefined | null) => {
    if (!file || !file.type.startsWith('image/')) return;
    setErrorMsg(null);
    const loaded = await imageFileToRgba(file);
    setCover((prev) => {
      if (prev.objectUrl) URL.revokeObjectURL(prev.objectUrl);
      return {
        rgba: loaded.rgba,
        width: loaded.width,
        height: loaded.height,
        previewUrl: loaded.objectUrl,
        objectUrl: loaded.objectUrl,
      };
    });
    setStegoOutput(null);
    setDecodedResult(null);
    setDctVerifyResult(null);
    setPreviewMode('original');
  }, []);

  // Paste cover image via Ctrl+V
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const f = items[i].getAsFile();
          if (f) {
            void loadCoverFile(f);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loadCoverFile]);

  const capacityBytes = useMemo(
    () => calculateLsbCapacityBytes(cover.rgba, cover.width, cover.height, bitsPerChannel),
    [cover, bitsPerChannel]
  );

  const currentPayloadByteEstimate = useMemo(() => {
    if (payloadKind === 'file') {
      return (secretFile?.bytes.length ?? 0) + 64;
    }
    return new TextEncoder().encode(secretText).length + 48;
  }, [payloadKind, secretText, secretFile]);

  const translateError = useCallback(
    (code: string) => {
      if (code === 'CAPACITY_EXCEEDED') return s.errorCapacity;
      if (code === 'WRONG_PASSWORD') return s.errorWrongPassword;
      if (code === 'PASSWORD_REQUIRED_FOR_AES') return s.errorNeedAesPassword;
      return s.errorNoSecret;
    },
    [s]
  );

  // 1. LSB Encode (Text or Small File)
  const handleEncodeLsb = async () => {
    setErrorMsg(null);
    if (encryptAes && !password) {
      setErrorMsg(s.errorNeedAesPassword);
      return;
    }
    setIsBusy(true);
    try {
      const inner = serializeInnerPayload(
        payloadKind === 'file' && secretFile
          ? {
              kind: 'file',
              fileName: secretFile.name,
              mimeType: secretFile.mime,
              rawBytes: secretFile.bytes,
            }
          : {
              kind: 'text',
              text: secretText,
            }
      );
      const packet = await buildStegoPacket(inner, encryptAes, password);
      const coverCopy = new Uint8ClampedArray(cover.rgba);
      const res = await callWorker((id) => ({
        req: {
          id,
          type: 'LSB_ENCODE',
          payload: {
            width: cover.width,
            height: cover.height,
            coverRgbaBuffer: coverCopy.buffer,
            packetBuffer: packet.buffer,
            bitsPerChannel,
            seedKey: password,
          },
        },
        transfer: [coverCopy.buffer, packet.buffer],
      }));

      if (res.type === 'LSB_ENCODE_RESULT') {
        setStegoOutput({
          rgba: new Uint8ClampedArray(res.stegoRgbaBuffer),
          width: cover.width,
          height: cover.height,
          psnrDb: res.report.psnrDb,
          diffRgba: new Uint8ClampedArray(res.report.diffRgbaBuffer),
        });
        setPreviewMode('stego');
      }
    } catch (err) {
      setErrorMsg(translateError(err instanceof Error ? err.message : 'INVALID_FORMAT'));
    } finally {
      setIsBusy(false);
    }
  };

  // 2. LSB Decode (from currently loaded cover OR encoded output if user clicks quick-reveal)
  const runDecodeOnRgba = async (rgba: Uint8ClampedArray, w: number, h: number) => {
    setErrorMsg(null);
    setIsBusy(true);
    try {
      const copy = new Uint8ClampedArray(rgba);
      const res = await callWorker((id) => ({
        req: {
          id,
          type: 'LSB_DECODE_EXTRACT',
          payload: {
            width: w,
            height: h,
            stegoRgbaBuffer: copy.buffer,
            bitsPerChannel: decodeBpc,
            seedKey: password,
          },
        },
        transfer: [copy.buffer],
      }));

      if (res.type === 'LSB_EXTRACT_RESULT') {
        const payload = await unpackStegoBody(
          new Uint8Array(res.innerBuffer),
          res.encrypted,
          password,
          res.bitsPerChannelUsed
        );
        setDecodedResult(payload);

        if (payload.kind === 'secret-image') {
          const blob = new Blob([new Uint8Array(payload.rawBytes)], {
            type: payload.mimeType || 'image/webp',
          });
          setRevealedSecretUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return URL.createObjectURL(blob);
          });
        }
      }
    } catch (err) {
      setDecodedResult(null);
      setErrorMsg(translateError(err instanceof Error ? err.message : 'NO_MAGIC_FOUND'));
    } finally {
      setIsBusy(false);
    }
  };

  // 3. DCT Invisible Ownership Watermark Embed & Verify
  const handleEmbedDct = async () => {
    setErrorMsg(null);
    setIsBusy(true);
    try {
      const copy = new Uint8ClampedArray(cover.rgba);
      const res = await callWorker((id) => ({
        req: {
          id,
          type: 'DCT_EMBED',
          payload: {
            width: cover.width,
            height: cover.height,
            rgbaBuffer: copy.buffer,
            ownerId: dctOwnerId || '@owner',
            strength: dctStrength,
          },
        },
        transfer: [copy.buffer],
      }));
      if (res.type === 'DCT_EMBED_RESULT') {
        setStegoOutput({
          rgba: new Uint8ClampedArray(res.watermarkedRgbaBuffer),
          width: cover.width,
          height: cover.height,
          psnrDb: res.psnrDb,
          diffRgba: null,
        });
        setPreviewMode('stego');
      }
    } catch (err) {
      setErrorMsg(translateError(err instanceof Error ? err.message : 'INVALID_FORMAT'));
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerifyDctFile = async (file: File | null | undefined, useCurrentOutput = false) => {
    setErrorMsg(null);
    setIsBusy(true);
    try {
      let rgba: Uint8ClampedArray;
      let width: number;
      let height: number;
      if (useCurrentOutput) {
        const src = stegoOutput ?? cover;
        rgba = new Uint8ClampedArray(src.rgba);
        width = src.width;
        height = src.height;
      } else if (file) {
        const loaded = await imageFileToRgba(file);
        URL.revokeObjectURL(loaded.objectUrl);
        rgba = loaded.rgba;
        width = loaded.width;
        height = loaded.height;
      } else {
        setIsBusy(false);
        return;
      }

      const res = await callWorker((id) => ({
        req: {
          id,
          type: 'DCT_VERIFY',
          payload: {
            width,
            height,
            rgbaBuffer: rgba.buffer as ArrayBuffer,
            expectedOwnerId: dctExpectedOwner,
          },
        },
        transfer: [rgba.buffer],
      }));
      if (res.type === 'DCT_VERIFY_RESULT') {
        setDctVerifyResult(res.result);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setIsBusy(false);
    }
  };

  // 4. Secret-Image-in-Image Embed
  const handleEmbedSecretImage = async () => {
    if (!hiddenImgFile) return;
    setErrorMsg(null);
    if (encryptAes && !password) {
      setErrorMsg(s.errorNeedAesPassword);
      return;
    }
    setIsBusy(true);
    try {
      const safeBudget = Math.max(256, capacityBytes - 128);
      const packed = await compressSecretImageToBudget(hiddenImgFile, safeBudget);
      const inner = serializeInnerPayload({
        kind: 'secret-image',
        fileName: packed.fileName,
        mimeType: packed.mimeType,
        rawBytes: packed.bytes,
      });
      const packet = await buildStegoPacket(inner, encryptAes, password);
      const coverCopy = new Uint8ClampedArray(cover.rgba);
      const res = await callWorker((id) => ({
        req: {
          id,
          type: 'LSB_ENCODE',
          payload: {
            width: cover.width,
            height: cover.height,
            coverRgbaBuffer: coverCopy.buffer,
            packetBuffer: packet.buffer,
            bitsPerChannel,
            seedKey: password,
          },
        },
        transfer: [coverCopy.buffer, packet.buffer],
      }));
      if (res.type === 'LSB_ENCODE_RESULT') {
        setStegoOutput({
          rgba: new Uint8ClampedArray(res.stegoRgbaBuffer),
          width: cover.width,
          height: cover.height,
          psnrDb: res.report.psnrDb,
          diffRgba: new Uint8ClampedArray(res.report.diffRgbaBuffer),
        });
        setPreviewMode('stego');
      }
    } catch (err) {
      setErrorMsg(translateError(err instanceof Error ? err.message : 'CAPACITY_EXCEEDED'));
    } finally {
      setIsBusy(false);
    }
  };

  // 5. Shareable Puzzle Card Builder
  const handleBuildPuzzleCard = async () => {
    setErrorMsg(null);
    if (encryptAes && !password) {
      setErrorMsg(s.errorNeedAesPassword);
      return;
    }
    setIsBusy(true);
    try {
      const card = buildDecoratedPuzzleCanvasRgba(
        cover.rgba,
        cover.width,
        cover.height,
        puzzleHeadline || s.puzzleDefaultHeadline,
        puzzlePrompt || s.puzzleDefaultPrompt,
        isRtl
      );
      const inner = serializeInnerPayload({
        kind: 'text',
        text: puzzleSecret || puzzlePrompt || s.puzzleDefaultHeadline,
      });
      const packet = await buildStegoPacket(inner, encryptAes, password);
      const cardCopy = new Uint8ClampedArray(card.rgba);
      const res = await callWorker((id) => ({
        req: {
          id,
          type: 'LSB_ENCODE',
          payload: {
            width: card.width,
            height: card.height,
            coverRgbaBuffer: cardCopy.buffer,
            packetBuffer: packet.buffer,
            bitsPerChannel,
            seedKey: password,
          },
        },
        transfer: [cardCopy.buffer, packet.buffer],
      }));
      if (res.type === 'LSB_ENCODE_RESULT') {
        setStegoOutput({
          rgba: new Uint8ClampedArray(res.stegoRgbaBuffer),
          width: card.width,
          height: card.height,
          psnrDb: res.report.psnrDb,
          diffRgba: new Uint8ClampedArray(res.report.diffRgbaBuffer),
        });
        setPreviewMode('stego');
      }
    } catch (err) {
      setErrorMsg(translateError(err instanceof Error ? err.message : 'CAPACITY_EXCEEDED'));
    } finally {
      setIsBusy(false);
    }
  };

  // Export handlers (lossless PNG preserving exact pixels)
  const handleDownloadOutputPng = async () => {
    const target = stegoOutput ?? cover;
    const blob = await rgbaToCanvasBlob(target.rgba, target.width, target.height);
    downloadBlob(blob, 'stego-secret-lossless.png');
  };

  const handleCopyOutputPng = async () => {
    const target = stegoOutput ?? cover;
    const blob = await rgbaToCanvasBlob(target.rgba, target.width, target.height);
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopiedPng(true);
      setTimeout(() => setCopiedPng(false), 1800);
    } catch {
      // Clipboard write unavailable in non-secure context
    }
  };

  const handleCopyRevealLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}#decode`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignored cleanly
    }
  };

  const activeTargetForDecode = stegoOutput && previewMode === 'stego' ? stegoOutput : cover;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="flex flex-col gap-4 w-full text-[var(--text-primary)]"
    >
      {/* Top Studio Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-indigo-600 text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--text-secondary)] truncate">
              {s.toolbarSummary}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)] tabular-nums">
              <span>
                {cover.width}×{cover.height}px
              </span>
              <span>
                {s.capacityLabel}: {s.fitsPrefix} {formatByteSize(capacityBytes)}
              </span>
              {stegoOutput && (
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                  {s.psnrLabel}: {stegoOutput.psnrDb} dB
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={coverInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void loadCoverFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => coverInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 transition"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{s.changeCover}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const sample = buildBuiltinSampleCover();
              setCover(sample);
              setStegoOutput(null);
              setPreviewMode('original');
              setErrorMsg(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-hover)] transition"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>{s.loadSample}</span>
          </button>
        </div>
      </div>

      {/* Mode Switcher Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5">
        {(
          [
            ['encode', s.modeEncode, Lock],
            ['decode', s.modeDecode, Unlock],
            ['dct', s.modeDct, ShieldCheck],
            ['secret-image', s.modeSecretImage, Eye],
            ['puzzle', s.modePuzzleCard, Sparkles],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setActiveTab(id);
              setErrorMsg(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-3 text-xs font-bold transition ${
              activeTab === id
                ? 'bg-[var(--accent-primary)] text-white shadow-sm'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left: Interactive Stage + Diff Preview + Secret-Image Wipe */}
        <div className="xl:col-span-7 flex flex-col gap-4">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void loadCoverFile(e.dataTransfer.files?.[0]);
            }}
            className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['original', s.showOriginal, false],
                    ['stego', s.showStego, !stegoOutput],
                    ['diff', s.showDiff, !stegoOutput?.diffRgba],
                  ] as const
                ).map(([modeId, label, disabled]) => (
                  <button
                    key={modeId}
                    type="button"
                    disabled={disabled}
                    onClick={() => setPreviewMode(modeId)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      previewMode === modeId
                        ? 'bg-emerald-600 text-white'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] disabled:opacity-40'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {stegoOutput && (
                <div className="flex items-center gap-2 text-xs tabular-nums">
                  <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-bold text-emerald-600 dark:text-emerald-300">
                    {s.psnrLabel}: {stegoOutput.psnrDb} dB
                  </span>
                </div>
              )}
            </div>

            {/* Canvas Container */}
            <div className="relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[#0B0F1A] p-2">
              <canvas
                ref={previewCanvasRef}
                className="max-h-[54vh] w-auto max-w-full rounded-lg object-contain"
              />
            </div>

            {/* Revealed Secret Image Before/After Wipe Preview (Feature #2) */}
            {revealedSecretUrl && (
              <div className="rounded-xl border border-indigo-500/35 bg-indigo-500/5 p-3 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <SplitSquareHorizontal className="h-4 w-4 text-indigo-500" />
                    <span>{s.secretImgWipeLabel}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (!decodedResult) return;
                      const blob = new Blob([new Uint8Array(decodedResult.rawBytes)], {
                        type: decodedResult.mimeType || 'image/webp',
                      });
                      downloadBlob(blob, decodedResult.fileName || 'revealed-secret.webp');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    <Download className="h-3 w-3" />
                    <span>{s.downloadSecretPng}</span>
                  </button>
                </div>

                <div className="relative h-56 w-full overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-black">
                  <img
                    src={cover.previewUrl}
                    alt={s.coverLabel}
                    className="absolute inset-0 h-full w-full object-contain"
                  />
                  <img
                    src={revealedSecretUrl}
                    alt={s.revealedLabel}
                    style={{ clipPath: `inset(0 0 0 ${secretWipePct}%)` }}
                    className="absolute inset-0 h-full w-full object-contain bg-black/80"
                  />
                  <div
                    style={{ left: `${secretWipePct}%` }}
                    className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow"
                  />
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span>{s.coverLabel}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={secretWipePct}
                    onChange={(e) => setSecretWipePct(Number(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                  <span>{s.revealedLabel}</span>
                </div>
              </div>
            )}
          </div>

          {/* Lossless Export Action Bar */}
          {stegoOutput && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <button
                type="button"
                onClick={() => void handleDownloadOutputPng()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:opacity-95 transition"
              >
                <Download className="h-4 w-4" />
                <span>
                  {s.downloadPng} ({stegoOutput.width}×{stegoOutput.height})
                </span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyOutputPng()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs font-bold hover:bg-[var(--bg-hover)] transition"
              >
                {copiedPng ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                <span>{copiedPng ? s.copied : s.copyPng}</span>
              </button>
            </div>
          )}

          {/* Social Platform Recompression Warning */}
          <div className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" />
            <div>
              <div className="font-bold text-amber-700 dark:text-amber-300">
                {s.socialRecompressWarnTitle}
              </div>
              <p className="mt-0.5 text-[var(--text-secondary)] leading-relaxed">
                {s.socialRecompressWarnBody}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Active Studio Tool Panel */}
        <div className="xl:col-span-5 flex flex-col gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* TAB 1: ENCODE */}
          {activeTab === 'encode' && (
            <div className="flex flex-col gap-4">
              {/* Payload Kind Tabs */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
                <button
                  type="button"
                  onClick={() => setPayloadKind('text')}
                  className={`rounded-lg py-2 text-xs font-bold ${
                    payloadKind === 'text'
                      ? 'bg-[var(--bg-surface)] shadow-sm'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {s.payloadKindText}
                </button>
                <button
                  type="button"
                  onClick={() => setPayloadKind('file')}
                  className={`rounded-lg py-2 text-xs font-bold ${
                    payloadKind === 'file'
                      ? 'bg-[var(--bg-surface)] shadow-sm'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {s.payloadKindFile}
                </button>
              </div>

              {payloadKind === 'text' ? (
                <textarea
                  rows={4}
                  value={secretText}
                  onChange={(e) => setSecretText(e.target.value)}
                  placeholder={s.secretMessagePlaceholder}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                />
              ) : (
                <div className="flex flex-col gap-2">
                  <input
                    ref={secretFileInputRef}
                    type="file"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const bytes = new Uint8Array(await f.arrayBuffer());
                      setSecretFile({
                        name: f.name,
                        mime: f.type || 'application/octet-stream',
                        bytes,
                      });
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => secretFileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-4 text-xs font-semibold hover:bg-[var(--bg-hover)]"
                  >
                    <Upload className="h-4 w-4" />
                    <span>
                      {secretFile
                        ? `${secretFile.name} (${formatByteSize(secretFile.bytes.length)})`
                        : s.attachSecretFile}
                    </span>
                  </button>
                </div>
              )}

              {/* Capacity Meter Bar */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-[var(--text-muted)]">{s.capacityLabel}</span>
                  <span>
                    {formatByteSize(currentPayloadByteEstimate)} / {formatByteSize(capacityBytes)}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                  <div
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((currentPayloadByteEstimate / Math.max(1, capacityBytes)) * 100)
                      )}%`,
                    }}
                    className={`h-full transition-all ${
                      currentPayloadByteEstimate > capacityBytes ? 'bg-rose-500' : 'bg-emerald-500'
                    }`}
                  />
                </div>
              </div>

              <LsbConfigControls
                s={s}
                bitsPerChannel={bitsPerChannel}
                setBitsPerChannel={setBitsPerChannel}
                password={password}
                setPassword={setPassword}
                encryptAes={encryptAes}
                setEncryptAes={setEncryptAes}
                showAesToggle
              />

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleEncodeLsb()}
                className="w-full rounded-xl bg-[var(--accent-primary)] py-3 text-sm font-bold text-white hover:opacity-95 disabled:opacity-60 transition"
              >
                {s.encodeAction}
              </button>
            </div>
          )}

          {/* TAB 2: DECODE / REVEAL */}
          {activeTab === 'decode' && (
            <div className="flex flex-col gap-4">
              <div>
                <div className="text-xs font-semibold text-[var(--text-muted)] mb-1.5">
                  {s.decodeHintBpc}
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['auto', 1, 2, 3] as const).map((val) => (
                    <button
                      key={String(val)}
                      type="button"
                      onClick={() => setDecodeBpc(val)}
                      className={`rounded-lg border py-1.5 text-xs font-bold ${
                        decodeBpc === val
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                      }`}
                    >
                      {val === 'auto' ? s.bpcAuto : `${val} bpc`}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1.5 text-xs font-semibold">
                <span className="text-[var(--text-muted)]">{s.passwordLabel}</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={s.passwordPlaceholder}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm focus:outline-none"
                />
              </label>

              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void runDecodeOnRgba(
                    activeTargetForDecode.rgba,
                    activeTargetForDecode.width,
                    activeTargetForDecode.height
                  )
                }
                className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:opacity-95 disabled:opacity-60 transition"
              >
                {s.decodeAction}
              </button>

              {decodedResult && (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/5 p-3.5 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>{s.decodedResultTitle}</span>
                    <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                      {decodedResult.bitsPerChannelUsed} bpc
                      {decodedResult.encrypted ? ' • AES-GCM' : ''}
                    </span>
                  </div>

                  {decodedResult.kind === 'text' ? (
                    <>
                      <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-sm font-sans">
                        {decodedResult.text}
                      </pre>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(decodedResult.text);
                            setCopiedText(true);
                            setTimeout(() => setCopiedText(false), 1600);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold"
                        >
                          {copiedText ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                          <span>{copiedText ? s.copied : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadBlob(
                              new Blob([decodedResult.text], { type: 'text/plain;charset=utf-8' }),
                              'decoded-secret.txt'
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>{s.downloadTxt}</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        downloadBlob(
                          new Blob([new Uint8Array(decodedResult.rawBytes)], {
                            type: decodedResult.mimeType || 'application/octet-stream',
                          }),
                          decodedResult.fileName || 'extracted-payload.bin'
                        )
                      }
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] py-2.5 text-xs font-bold text-white"
                    >
                      <Download className="h-4 w-4" />
                      <span>
                        {s.downloadExtractedFile}: {decodedResult.fileName || 'file'} (
                        {formatByteSize(decodedResult.rawBytes.length)})
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: INVISIBLE DCT OWNERSHIP WATERMARK */}
          {activeTab === 'dct' && (
            <div className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5 text-xs font-semibold">
                <span className="text-[var(--text-muted)]">{s.dctOwnerIdLabel}</span>
                <input
                  type="text"
                  maxLength={16}
                  value={dctOwnerId}
                  onChange={(e) => setDctOwnerId(e.target.value)}
                  placeholder={s.dctOwnerPlaceholder}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm font-mono focus:outline-none"
                />
              </label>

              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-[var(--text-muted)]">{s.dctStrengthLabel}</span>
                  <span className="tabular-nums">{dctStrength}</span>
                </div>
                <input
                  type="range"
                  min={14}
                  max={48}
                  value={dctStrength}
                  onChange={(e) => setDctStrength(Number(e.target.value))}
                  className="w-full accent-indigo-500"
                />
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleEmbedDct()}
                className="w-full rounded-xl bg-[var(--accent-primary)] py-3 text-sm font-bold text-white hover:opacity-95 disabled:opacity-60"
              >
                {s.embedDctAction}
              </button>

              <div className="border-t border-[var(--border-subtle)] pt-3 flex flex-col gap-2.5">
                <input
                  type="text"
                  maxLength={16}
                  value={dctExpectedOwner}
                  onChange={(e) => setDctExpectedOwner(e.target.value)}
                  placeholder={s.dctExpectedOptional}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs focus:outline-none"
                />
                <input
                  ref={dctVerifyInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleVerifyDctFile(e.target.files?.[0], false);
                    e.target.value = '';
                  }}
                />
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    void handleVerifyDctFile(e.dataTransfer.files?.[0], false);
                  }}
                  onClick={() => dctVerifyInputRef.current?.click()}
                  className="cursor-pointer rounded-xl border border-dashed border-indigo-500/45 bg-indigo-500/5 p-4 text-center text-xs font-semibold hover:bg-indigo-500/10 transition"
                >
                  {s.dctVerifyDropTitle}
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleVerifyDctFile(null, true)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2 text-xs font-bold hover:bg-[var(--bg-hover)]"
                >
                  {s.verifyDctAction} (Preview)
                </button>

                {dctVerifyResult && (
                  <div
                    className={`rounded-xl border p-3 text-xs flex flex-col gap-1.5 ${
                      dctVerifyResult.detected
                        ? 'border-emerald-500/45 bg-emerald-500/10'
                        : 'border-rose-500/40 bg-rose-500/10'
                    }`}
                  >
                    <div className="font-bold">
                      {dctVerifyResult.detected ? s.dctDetectedYes : s.dctDetectedNo}
                    </div>
                    <div className="flex justify-between tabular-nums">
                      <span>{s.dctConfidenceLabel}:</span>
                      <span className="font-bold">{dctVerifyResult.confidencePct}%</span>
                    </div>
                    {dctVerifyResult.extractedOwnerId && (
                      <div className="flex justify-between font-mono">
                        <span>{s.dctRecoveredId}:</span>
                        <span className="font-bold">{dctVerifyResult.extractedOwnerId}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: SECRET-IMAGE-IN-IMAGE */}
          {activeTab === 'secret-image' && (
            <div className="flex flex-col gap-4">
              <input
                ref={secretImgInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setHiddenImgFile(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => secretImgInputRef.current?.click()}
                className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-5 text-xs font-semibold hover:bg-[var(--bg-hover)]"
              >
                <ImageIcon className="h-4 w-4 text-indigo-500" />
                <span>{hiddenImgFile ? hiddenImgFile.name : s.secretImgPick}</span>
              </button>

              <LsbConfigControls
                s={s}
                bitsPerChannel={bitsPerChannel}
                setBitsPerChannel={setBitsPerChannel}
                password={password}
                setPassword={setPassword}
                encryptAes={encryptAes}
                setEncryptAes={setEncryptAes}
                showAesToggle
              />

              <button
                type="button"
                disabled={isBusy || !hiddenImgFile}
                onClick={() => void handleEmbedSecretImage()}
                className="w-full rounded-xl bg-[var(--accent-primary)] py-3 text-sm font-bold text-white disabled:opacity-50"
              >
                {s.embedSecretImageAction}
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void runDecodeOnRgba(
                    activeTargetForDecode.rgba,
                    activeTargetForDecode.width,
                    activeTargetForDecode.height
                  )
                }
                className="w-full rounded-xl border border-indigo-500/45 bg-indigo-500/15 py-2.5 text-xs font-bold text-indigo-600 dark:text-indigo-300"
              >
                {s.revealSecretImageAction}
              </button>
            </div>
          )}

          {/* TAB 5: SHAREABLE PUZZLE CARD */}
          {activeTab === 'puzzle' && (
            <div className="flex flex-col gap-4">
              <label className="flex flex-col gap-1 text-xs font-semibold">
                <span className="text-[var(--text-muted)]">{s.puzzleHeadlineLabel}</span>
                <input
                  type="text"
                  value={puzzleHeadline}
                  onChange={(e) => setPuzzleHeadline(e.target.value)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold">
                <span className="text-[var(--text-muted)]">{s.puzzlePromptLabel}</span>
                <input
                  type="text"
                  value={puzzlePrompt}
                  onChange={(e) => setPuzzlePrompt(e.target.value)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm focus:outline-none"
                />
              </label>

              <textarea
                rows={3}
                value={puzzleSecret}
                onChange={(e) => setPuzzleSecret(e.target.value)}
                placeholder={s.secretMessagePlaceholder}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-sm focus:outline-none"
              />

              <LsbConfigControls
                s={s}
                bitsPerChannel={bitsPerChannel}
                setBitsPerChannel={setBitsPerChannel}
                password={password}
                setPassword={setPassword}
                encryptAes={encryptAes}
                setEncryptAes={setEncryptAes}
                showAesToggle
              />

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleBuildPuzzleCard()}
                className="w-full rounded-xl bg-gradient-to-r from-fuchsia-600 to-indigo-600 py-3 text-sm font-bold text-white hover:opacity-95 disabled:opacity-60"
              >
                {s.buildPuzzleCardAction}
              </button>

              <button
                type="button"
                onClick={() => void handleCopyRevealLink()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 text-xs font-bold hover:bg-[var(--bg-hover)]"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedLink ? s.copied : s.puzzleShareLinkBtn}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface LsbConfigControlsProps {
  s: ReturnType<typeof getStegoStudioStrings>;
  bitsPerChannel: StegoBitsPerChannel;
  setBitsPerChannel: (bpc: StegoBitsPerChannel) => void;
  password: string;
  setPassword: (pw: string) => void;
  encryptAes: boolean;
  setEncryptAes: (enc: boolean) => void;
  showAesToggle: boolean;
}

function LsbConfigControls({
  s,
  bitsPerChannel,
  setBitsPerChannel,
  password,
  setPassword,
  encryptAes,
  setEncryptAes,
  showAesToggle,
}: LsbConfigControlsProps) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <div className="text-xs font-semibold text-[var(--text-muted)] mb-1.5">
          {s.bitsPerChannelLabel}
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {([1, 2, 3] as const).map((bpc) => (
            <button
              key={bpc}
              type="button"
              onClick={() => setBitsPerChannel(bpc)}
              className={`rounded-lg border py-1.5 text-xs font-bold tabular-nums transition ${
                bitsPerChannel === bpc
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
              }`}
            >
              {bpc} bit{bpc > 1 ? 's' : ''}
            </button>
          ))}
        </div>
      </div>

      <label className="flex flex-col gap-1 text-xs font-semibold">
        <span className="text-[var(--text-muted)]">{s.passwordLabel}</span>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={s.passwordPlaceholder}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm focus:outline-none"
        />
      </label>

      {showAesToggle && (
        <label className="flex items-center justify-between cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5">
          <span className="text-xs font-semibold">{s.aesToggleLabel}</span>
          <input
            type="checkbox"
            checked={encryptAes}
            onChange={(e) => setEncryptAes(e.target.checked)}
            className="h-4 w-4 accent-emerald-500"
          />
        </label>
      )}
    </div>
  );
}
