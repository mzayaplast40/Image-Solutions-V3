import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  EyeOff,
  FileCode2,
  FileImage,
  FileText,
  Info,
  MapPin,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { useHistory } from '../../hooks/useHistory.ts';
import { isRtlLanguage } from '../../i18n/languages.ts';
import { EXIF_SCRUBBER_UPGRADE_UI } from '../../i18n/exifScrubberUpgradeStrings.ts';
import { formatBytes } from '../../lib/imageEngine.ts';
import {
  buildScrubAuditHtmlReport,
  buildScrubAuditJsonReport,
  getPresetKeysToRemove,
  inspectImageExifMetadata,
  renderPrivacyResultCardBlob,
  stripImageMetadataLossless,
  type ExifFieldGroup,
  type PrivacyRiskLevel,
  type ScrubAuditFileItem,
  type ScrubPresetId,
  type StripExifResult,
} from '../../lib/exifRemoverEngine.ts';
import { buildZipArchive, type ZipEntryInput } from '../../lib/zipArchive.ts';
import { UploadSourceMenu } from '../upload/UploadSourceMenu.tsx';
import { HistoryControls } from './HistoryControls.tsx';

const MAX_BATCH_FILES = 50;

interface ProcessedExifItem {
  id: string;
  fileName: string;
  mimeType: string;
  previewUrl: string;
  originalBytes: Uint8Array;
  result: StripExifResult;
  orientationBaked: boolean;
  /** Per-item explicit keys selected for removal when preset === 'custom'. */
  customRemoveKeys: string[];
}

interface ScrubHistoryState {
  stripIccProfile: boolean;
  preset: ScrubPresetId;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(typeAscii: string, payload: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + payload.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, payload.length, false);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = typeAscii.charCodeAt(i);
  }
  chunk.set(payload, 8);
  const crcInput = chunk.subarray(4, 8 + payload.length);
  view.setUint32(8 + payload.length, crc32(crcInput), false);
  return chunk;
}

function buildSyntheticAiC2paPngSample(canvas: HTMLCanvasElement): Uint8Array | null {
  const dataUrl = canvas.toDataURL('image/png');
  const base64 = dataUrl.split(',')[1];
  if (!base64) return null;
  const bin = atob(base64);
  const pngBytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) pngBytes[i] = bin.charCodeAt(i);
  if (pngBytes.length < 33) return pngBytes;

  const encoder = new TextEncoder();
  // Insert chunks right after IHDR (8-byte signature + 4 len + 4 type + 13 data + 4 crc = 33 bytes)
  const insertPos = 33;
  const promptChunk = makePngChunk(
    'tEXt',
    encoder.encode(
      'parameters\0studio portrait photo, golden hour, masterpiece\nNegative prompt: blurry\nSteps: 28, Sampler: k_euler, CFG scale: 7, Model: SDXL'
    )
  );
  const cabxChunk = makePngChunk(
    'caBX',
    encoder.encode('jumb\x00\x00\x00\x10c2pa.manifest\x00trainedAlgorithmicMedia\x00Adobe Firefly')
  );
  const copyrightChunk = makePngChunk(
    'tEXt',
    encoder.encode('Copyright\0© 2026 Studio Sample Artist')
  );

  const totalLen =
    pngBytes.length + promptChunk.length + cabxChunk.length + copyrightChunk.length;
  const out = new Uint8Array(totalLen);
  let offset = 0;
  out.set(pngBytes.subarray(0, insertPos), offset);
  offset += insertPos;
  out.set(promptChunk, offset);
  offset += promptChunk.length;
  out.set(cabxChunk, offset);
  offset += cabxChunk.length;
  out.set(copyrightChunk, offset);
  offset += copyrightChunk.length;
  out.set(pngBytes.subarray(insertPos), offset);
  return out;
}

function buildSyntheticExifJpegSample(canvas: HTMLCanvasElement): Uint8Array | null {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  const base64 = dataUrl.split(',')[1];
  if (!base64) return null;
  const bin = atob(base64);
  const jpegBytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) jpegBytes[i] = bin.charCodeAt(i);
  if (jpegBytes[0] !== 0xff || jpegBytes[1] !== 0xd8) return jpegBytes;

  // Build valid minimal TIFF/EXIF APP1 segment containing Make, Model, DateTime, Copyright, and GPS
  const tiff: number[] = [0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x05, 0x00];

  // Fixed data area starts after IFD0 (8 + 2 + 5*12 + 4 = 74)
  const makeStr = 'DemoCam\0'; // offset 74 (len 8)
  const modelStr = 'Studio-M1\0'; // offset 82 (len 10)
  const dateStr = '2026:12:18 14:30:00\0'; // offset 92 (len 20)
  const copyrightStr = '© 2026 Demo Studio\0'; // offset 112 (len 19)
  const gpsIfdOffset = 132;

  // Make (0x010F), ASCII, count=8
  tiff.push(0x0f, 0x01, 0x02, 0x00, 0x08, 0x00, 0x00, 0x00, 74, 0x00, 0x00, 0x00);
  // Model (0x0110), ASCII, count=10
  tiff.push(0x10, 0x01, 0x02, 0x00, 0x0a, 0x00, 0x00, 0x00, 82, 0x00, 0x00, 0x00);
  // DateTime (0x0132), ASCII, count=20
  tiff.push(0x32, 0x01, 0x02, 0x00, 0x14, 0x00, 0x00, 0x00, 92, 0x00, 0x00, 0x00);
  // Copyright (0x8298), ASCII, count=19
  tiff.push(0x98, 0x82, 0x02, 0x00, 0x13, 0x00, 0x00, 0x00, 112, 0x00, 0x00, 0x00);
  // GPSInfoIFDPointer (0x8825), LONG, count=1
  tiff.push(0x25, 0x88, 0x04, 0x00, 0x01, 0x00, 0x00, 0x00, gpsIfdOffset, 0x00, 0x00, 0x00);
  // Next IFD = 0
  tiff.push(0x00, 0x00, 0x00, 0x00);

  for (const s of [makeStr, modelStr, dateStr, copyrightStr]) {
    for (let i = 0; i < s.length; i++) tiff.push(s.charCodeAt(i));
  }
  // 1-byte pad so GPS IFD starts at even offset 132
  tiff.push(0x00);

  // GPS IFD at offset 132: count=4 (LatRef, Lat, LonRef, Lon), rationals start at 186
  const latDataOffset = 186;
  const lonDataOffset = 186 + 24;
  tiff.push(0x04, 0x00);
  tiff.push(0x01, 0x00, 0x02, 0x00, 0x02, 0x00, 0x00, 0x00, 0x4e, 0x00, 0x00, 0x00);
  tiff.push(0x02, 0x00, 0x05, 0x00, 0x03, 0x00, 0x00, 0x00, latDataOffset, 0x00, 0x00, 0x00);
  tiff.push(0x03, 0x00, 0x02, 0x00, 0x02, 0x00, 0x00, 0x00, 0x45, 0x00, 0x00, 0x00);
  tiff.push(0x04, 0x00, 0x05, 0x00, 0x03, 0x00, 0x00, 0x00, lonDataOffset, 0x00, 0x00, 0x00);
  tiff.push(0x00, 0x00, 0x00, 0x00);

  const pushRational = (num: number, den: number) => {
    tiff.push(num & 0xff, (num >> 8) & 0xff, (num >> 16) & 0xff, (num >> 24) & 0xff);
    tiff.push(den & 0xff, (den >> 8) & 0xff, (den >> 16) & 0xff, (den >> 24) & 0xff);
  };
  // 24° 42' 49" N, 46° 40' 31" E
  pushRational(24, 1);
  pushRational(42, 1);
  pushRational(49, 1);
  pushRational(46, 1);
  pushRational(40, 1);
  pushRational(31, 1);

  const app1Payload = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff];
  const app1Len = app1Payload.length + 2;
  const app1Segment = new Uint8Array([0xff, 0xe1, (app1Len >> 8) & 0xff, app1Len & 0xff, ...app1Payload]);

  const combined = new Uint8Array(2 + app1Segment.length + (jpegBytes.length - 2));
  combined.set(jpegBytes.subarray(0, 2), 0);
  combined.set(app1Segment, 2);
  combined.set(jpegBytes.subarray(2), 2 + app1Segment.length);
  return combined;
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadUint8Array(bytes: Uint8Array, mimeType: string, fileName: string) {
  const safeCopy = new Uint8Array(bytes.byteLength);
  safeCopy.set(bytes);
  downloadBlob(new Blob([safeCopy.buffer], { type: mimeType }), fileName);
}

function deriveCleanedName(originalName: string, mimeType: string): string {
  const dot = originalName.lastIndexOf('.');
  const stem = dot > 0 ? originalName.slice(0, dot) : originalName;
  if (mimeType === 'image/png') return `${stem}-clean.png`;
  if (mimeType === 'image/webp') return `${stem}-clean.webp`;
  return `${stem}-clean.jpg`;
}

function toArrayBufferCopy(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function bakeOrientationBytes(
  originalBytes: Uint8Array,
  mimeType: string,
  orientation: number
): Promise<Uint8Array | null> {
  const outputMime =
    mimeType === 'image/jpeg' || mimeType === 'image/png' || mimeType === 'image/webp'
      ? mimeType
      : 'image/png';
  const quality = outputMime === 'image/png' ? undefined : 0.94;
  const sourceBlob = new Blob([toArrayBufferCopy(originalBytes)], { type: mimeType });

  try {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(sourceBlob, { imageOrientation: 'from-image' });
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        bitmap.close();
        return null;
      }
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      const bakedBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), outputMime, quality)
      );
      if (!bakedBlob) return null;
      return new Uint8Array(await bakedBlob.arrayBuffer());
    }
  } catch {
    // Fall back to explicit HTMLImageElement + transform matrix below
  }

  const objectUrl = URL.createObjectURL(sourceBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('orientation decode failed'));
      el.src = objectUrl;
    });
    const w = img.naturalWidth || 800;
    const h = img.naturalHeight || 600;
    const swap = orientation >= 5 && orientation <= 8;
    const canvas = document.createElement('canvas');
    canvas.width = swap ? h : w;
    canvas.height = swap ? w : h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    switch (orientation) {
      case 2:
        ctx.transform(-1, 0, 0, 1, w, 0);
        break;
      case 3:
        ctx.transform(-1, 0, 0, -1, w, h);
        break;
      case 4:
        ctx.transform(1, 0, 0, -1, 0, h);
        break;
      case 5:
        ctx.transform(0, 1, 1, 0, 0, 0);
        break;
      case 6:
        ctx.transform(0, 1, -1, 0, h, 0);
        break;
      case 7:
        ctx.transform(0, -1, -1, 0, h, w);
        break;
      case 8:
        ctx.transform(0, -1, 1, 0, 0, w);
        break;
      default:
        break;
    }
    ctx.drawImage(img, 0, 0);
    const bakedBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), outputMime, quality)
    );
    if (!bakedBlob) return null;
    return new Uint8Array(await bakedBlob.arrayBuffer());
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function getRiskColorClass(level: PrivacyRiskLevel): string {
  switch (level) {
    case 'clean':
      return 'text-emerald-400';
    case 'low':
      return 'text-sky-400';
    case 'medium':
      return 'text-amber-400';
    case 'high':
      return 'text-orange-400';
    case 'critical':
      return 'text-rose-400';
  }
}

function getRiskBarClass(level: PrivacyRiskLevel): string {
  switch (level) {
    case 'clean':
      return 'bg-emerald-500';
    case 'low':
      return 'bg-sky-500';
    case 'medium':
      return 'bg-amber-500';
    case 'high':
      return 'bg-orange-500';
    case 'critical':
      return 'bg-rose-500';
  }
}

function getGroupBadgeClass(group: ExifFieldGroup): string {
  switch (group) {
    case 'c2pa':
      return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
    case 'ai':
      return 'bg-orange-500/20 text-orange-300 border-orange-500/40';
    case 'gps':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
    case 'copyright':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
    default:
      return 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]';
  }
}

export function ExifRemoverWorkbench() {
  const { lang, t } = useApp();
  const isRtl = isRtlLanguage(lang);
  const ui = EXIF_SCRUBBER_UPGRADE_UI[lang];

  const [items, setItems] = useState<ProcessedExifItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const {
    state: scrubOptions,
    set: setScrubOptions,
    undo: undoScrubOptions,
    redo: redoScrubOptions,
    reset: resetScrubOptions,
    canUndo: canUndoScrub,
    canRedo: canRedoScrub,
    historyCount: scrubHistoryCount,
    futureCount: scrubFutureCount,
  } = useHistory<ScrubHistoryState>(
    { stripIccProfile: false, preset: 'social' },
    { maxSteps: 20, debounceMs: 0 }
  );

  const stripIccProfile = scrubOptions.stripIccProfile;
  const preset = scrubOptions.preset;

  const setStripIccProfile = useCallback(
    (checked: boolean) =>
      setScrubOptions({ stripIccProfile: checked, preset }, { immediate: true }),
    [preset, setScrubOptions]
  );

  const setPreset = useCallback(
    (nextPreset: ScrubPresetId) =>
      setScrubOptions(
        {
          stripIccProfile: nextPreset === 'nuclear' ? true : stripIccProfile,
          preset: nextPreset,
        },
        { immediate: true }
      ),
    [stripIccProfile, setScrubOptions]
  );

  const [isDragging, setIsDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);

  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);
  const [cardPreviewUrl, setCardPreviewUrl] = useState<string | null>(null);
  const [cardBusy, setCardBusy] = useState(false);

  useEffect(() => {
    return () => {
      items.forEach((it) => URL.revokeObjectURL(it.previewUrl));
    };
  }, [items]);

  useEffect(() => {
    return () => {
      if (cardPreviewUrl) URL.revokeObjectURL(cardPreviewUrl);
    };
  }, [cardPreviewUrl]);

  const getRiskLevelLabel = useCallback(
    (level: PrivacyRiskLevel): string => {
      switch (level) {
        case 'clean':
          return ui.riskClean;
        case 'low':
          return ui.riskLow;
        case 'medium':
          return ui.riskMedium;
        case 'high':
          return ui.riskHigh;
        case 'critical':
          return ui.riskCritical;
      }
    },
    [ui]
  );

  const cleanNonLosslessViaCanvas = useCallback(async (file: File): Promise<Uint8Array | null> => {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('decode failed'));
        el.src = objectUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 800;
      canvas.height = img.naturalHeight || 600;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) return null;
      return new Uint8Array(await blob.arrayBuffer());
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }, []);

  const runScrubOnBytes = useCallback(
    async (
      originalBytes: Uint8Array,
      mimeType: string,
      activePreset: ScrubPresetId,
      activeStripIcc: boolean,
      customKeys?: string[]
    ): Promise<{ result: StripExifResult; orientationBaked: boolean }> => {
      let result = stripImageMetadataLossless(originalBytes, {
        preset: activePreset,
        stripIccProfile: activeStripIcc,
        removeKeys: activePreset === 'custom' ? customKeys : undefined,
      });
      let orientationBaked = false;

      if (
        result.lossless &&
        result.orientationNeedsBake &&
        result.beforeReport.orientation &&
        result.beforeReport.orientation > 1
      ) {
        const baked = await bakeOrientationBytes(
          originalBytes,
          mimeType,
          result.beforeReport.orientation
        );
        if (baked) {
          orientationBaked = true;
          const afterReport = inspectImageExifMetadata(baked);
          result = {
            ...result,
            cleanedBytes: baked,
            cleanedSizeBytes: baked.length,
            savedBytes: Math.max(0, originalBytes.length - baked.length),
            orientationNeedsBake: false,
            afterReport,
            removedSegments: Array.from(
              new Set([...result.removedSegments, 'Orientation Baked'])
            ),
          };
        }
      }

      return { result, orientationBaked };
    },
    []
  );

  const processFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      setBusy(true);
      setErrorMsg(null);
      setBatchNotice(null);

      let limitedFiles = files;
      if (files.length > MAX_BATCH_FILES) {
        limitedFiles = files.slice(0, MAX_BATCH_FILES);
        setBatchNotice(ui.batchCapNotice(MAX_BATCH_FILES));
      }

      try {
        const newItems: ProcessedExifItem[] = [];
        for (const file of limitedFiles) {
          const buf = await file.arrayBuffer();
          const originalBytes = new Uint8Array(buf);
          const preReport = inspectImageExifMetadata(originalBytes);
          let mimeType =
            preReport.format === 'jpeg'
              ? 'image/jpeg'
              : preReport.format === 'png'
              ? 'image/png'
              : preReport.format === 'webp'
              ? 'image/webp'
              : file.type || 'image/png';

          let { result, orientationBaked } = await runScrubOnBytes(
            originalBytes,
            mimeType,
            preset,
            stripIccProfile
          );

          if (!result.lossless) {
            const reencoded = await cleanNonLosslessViaCanvas(file);
            if (reencoded) {
              mimeType = 'image/png';
              const afterReport = inspectImageExifMetadata(reencoded);
              result = {
                cleanedBytes: reencoded,
                originalBytes: originalBytes.length,
                cleanedSizeBytes: reencoded.length,
                savedBytes: Math.max(0, originalBytes.length - reencoded.length),
                lossless: false,
                removedSegments: ['Container Re-encode (PNG)'],
                removedKeys: result.beforeReport.fields.map((f) => f.key),
                keptKeys: [],
                orientationNeedsBake: false,
                beforeReport: result.beforeReport,
                afterReport,
              };
            }
          }

          const previewUrl = URL.createObjectURL(
            new Blob([toArrayBufferCopy(result.cleanedBytes)], { type: mimeType })
          );

          const defaultCustomKeys = getPresetKeysToRemove(
            result.beforeReport,
            preset === 'custom' ? 'social' : preset
          );

          newItems.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            fileName: file.name,
            mimeType,
            previewUrl,
            originalBytes,
            result,
            orientationBaked,
            customRemoveKeys: defaultCustomKeys,
          });
        }

        setItems((prev) => [...prev, ...newItems]);
        if (newItems.length > 0) {
          setSelectedId(newItems[0].id);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : t('تعذرت قراءة ملف الصورة.', 'Unable to inspect image file.')
        );
      } finally {
        setBusy(false);
      }
    },
    [cleanNonLosslessViaCanvas, preset, runScrubOnBytes, stripIccProfile, t, ui]
  );

  // Re-run lossless scrubbing whenever global preset or ICC toggle changes
  useEffect(() => {
    if (preset === 'custom') return;
    let cancelled = false;
    const rerun = async () => {
      const updatedList: ProcessedExifItem[] = [];
      for (const item of items) {
        if (!item.result.lossless) {
          updatedList.push(item);
          continue;
        }
        const { result, orientationBaked } = await runScrubOnBytes(
          item.originalBytes,
          item.mimeType,
          preset,
          stripIccProfile
        );
        const presetKeys = getPresetKeysToRemove(result.beforeReport, preset);
        updatedList.push({
          ...item,
          result,
          orientationBaked,
          customRemoveKeys: presetKeys,
        });
      }
      if (!cancelled) {
        setItems((prev) => (prev.length === updatedList.length ? updatedList : prev));
      }
    };
    if (items.length > 0) {
      void rerun();
    }
    return () => {
      cancelled = true;
    };
    // Intentionally depend on preset and stripIccProfile only to avoid loops on items updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, stripIccProfile]);

  const handleToggleField = useCallback(
    async (item: ProcessedExifItem, fieldKey: string) => {
      const baseKeys =
        preset === 'custom'
          ? item.customRemoveKeys
          : getPresetKeysToRemove(item.result.beforeReport, preset);
      const nextSet = new Set(baseKeys);
      if (nextSet.has(fieldKey)) {
        nextSet.delete(fieldKey);
      } else {
        nextSet.add(fieldKey);
      }
      const nextKeys = Array.from(nextSet);

      if (preset !== 'custom') {
        setScrubOptions({ stripIccProfile, preset: 'custom' }, { immediate: true });
      }

      const { result, orientationBaked } = await runScrubOnBytes(
        item.originalBytes,
        item.mimeType,
        'custom',
        stripIccProfile,
        nextKeys
      );

      setItems((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? { ...it, result, orientationBaked, customRemoveKeys: nextKeys }
            : it
        )
      );
    },
    [preset, runScrubOnBytes, setScrubOptions, stripIccProfile]
  );

  const handleSelectAllFields = useCallback(
    async (item: ProcessedExifItem, removeAll: boolean) => {
      const nextKeys = removeAll ? item.result.beforeReport.fields.map((f) => f.key) : [];
      if (preset !== 'custom') {
        setScrubOptions({ stripIccProfile, preset: 'custom' }, { immediate: true });
      }
      const { result, orientationBaked } = await runScrubOnBytes(
        item.originalBytes,
        item.mimeType,
        'custom',
        stripIccProfile,
        nextKeys
      );
      setItems((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? { ...it, result, orientationBaked, customRemoveKeys: nextKeys }
            : it
        )
      );
    },
    [preset, runScrubOnBytes, setScrubOptions, stripIccProfile]
  );

  const loadSampleCanvas = useCallback(async (): Promise<HTMLCanvasElement> => {
    const resp = await fetch('/src/assets/images/sample_architecture_photo_1797357888687.jpg');
    const blob = await resp.blob();
    const imgUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Sample load error'));
        el.src = imgUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(1000, img.naturalWidth || 800);
      canvas.height = Math.round(
        canvas.width * ((img.naturalHeight || 600) / (img.naturalWidth || 800))
      );
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas;
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  }, []);

  const loadSampleExifImage = useCallback(async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const canvas = await loadSampleCanvas();
      const jpegWithExif = buildSyntheticExifJpegSample(canvas);
      if (!jpegWithExif) throw new Error('Could not synthesize EXIF sample');
      const sampleFile = new File(
        [toArrayBufferCopy(jpegWithExif)],
        'sample-photo-with-gps-exif.jpg',
        { type: 'image/jpeg' }
      );
      await processFiles([sampleFile]);
    } catch {
      setErrorMsg(t('تعذر تحميل صورة العينة.', 'Failed to load EXIF sample photo.'));
    } finally {
      setBusy(false);
    }
  }, [loadSampleCanvas, processFiles, t]);

  const loadSampleAiImage = useCallback(async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const canvas = await loadSampleCanvas();
      const pngWithAi = buildSyntheticAiC2paPngSample(canvas);
      if (!pngWithAi) throw new Error('Could not synthesize AI/C2PA sample');
      const sampleFile = new File(
        [toArrayBufferCopy(pngWithAi)],
        'sample-ai-c2pa-metadata.png',
        { type: 'image/png' }
      );
      await processFiles([sampleFile]);
    } catch {
      setErrorMsg(t('تعذر تحميل عينة AI.', 'Failed to load AI/C2PA sample image.'));
    } finally {
      setBusy(false);
    }
  }, [loadSampleCanvas, processFiles, t]);

  const handleDownloadAllZip = useCallback(async () => {
    if (items.length === 0) return;
    const entries: ZipEntryInput[] = items.map((item) => ({
      name: deriveCleanedName(item.fileName, item.mimeType),
      data: item.result.cleanedBytes,
    }));
    const zipBytes = buildZipArchive(entries);
    downloadUint8Array(zipBytes, 'application/zip', 'cleaned-images-no-exif.zip');
  }, [items]);

  const buildAuditItems = useCallback((): ScrubAuditFileItem[] => {
    return items.map((item) => {
      const afterKeys = new Set(item.result.afterReport.fields.map((f) => f.key));
      const removedFields = item.result.beforeReport.fields
        .filter((f) => !afterKeys.has(f.key))
        .map((f) => ({ key: f.key, group: f.group, value: f.value }));
      return {
        fileName: item.fileName,
        formatLabel: item.result.beforeReport.formatLabel,
        originalBytes: item.result.originalBytes,
        cleanedSizeBytes: item.result.cleanedSizeBytes,
        savedBytes: item.result.savedBytes,
        lossless: item.result.lossless,
        beforeRiskScore: item.result.beforeReport.riskScore,
        afterRiskScore: item.result.afterReport.riskScore,
        beforeAiSources: item.result.beforeReport.aiSources,
        removedSegments: item.result.removedSegments,
        removedFields,
        remainingFieldCount: item.result.afterReport.fields.length,
      };
    });
  }, [items]);

  const handleExportJson = useCallback(() => {
    const json = buildScrubAuditJsonReport(buildAuditItems());
    downloadBlob(
      new Blob([json], { type: 'application/json;charset=utf-8' }),
      'privacy-audit-report.json'
    );
  }, [buildAuditItems]);

  const handleExportHtml = useCallback(() => {
    const html = buildScrubAuditHtmlReport(buildAuditItems(), {
      reportTitle: ui.auditReportTitle,
      generatedLabel: ui.auditGeneratedLabel,
      privacyNote: ui.privacyNote,
      fileLabel: 'File',
      riskBeforeAfterLabel: ui.riskGaugeTitle,
      sizeDeltaLabel: 'Size',
      remainingLabel: ui.afterLabel,
      removedFieldsLabel: ui.auditRemovedLabel,
      noFieldsRemovedLabel: ui.auditNoneRemoved,
      aiDetectedLabel: ui.aiBannerTitle,
      printLabel: ui.auditPrintLabel,
      dir: isRtl ? 'rtl' : 'ltr',
    });
    downloadBlob(
      new Blob([html], { type: 'text/html;charset=utf-8' }),
      'privacy-audit-report.html'
    );
  }, [buildAuditItems, isRtl, ui]);

  const activeItem = items.find((it) => it.id === selectedId) ?? items[0] ?? null;

  const activeSelectedKeysSet = useMemo(() => {
    if (!activeItem) return new Set<string>();
    const list =
      preset === 'custom'
        ? activeItem.customRemoveKeys
        : getPresetKeysToRemove(activeItem.result.beforeReport, preset);
    return new Set(list);
  }, [activeItem, preset]);

  const handleOpenShareCard = useCallback(async () => {
    if (!activeItem) return;
    setCardBusy(true);
    setCardModalOpen(true);
    try {
      const afterKeys = new Set(activeItem.result.afterReport.fields.map((f) => f.key));
      const removedCount = activeItem.result.beforeReport.fields.filter(
        (f) => !afterKeys.has(f.key)
      ).length;
      const aiRemoved =
        (activeItem.result.beforeReport.hasAiTrace || activeItem.result.beforeReport.hasC2pa) &&
        !activeItem.result.afterReport.hasAiTrace &&
        !activeItem.result.afterReport.hasC2pa;

      const blob = await renderPrivacyResultCardBlob({
        title: ui.shareCardTitle,
        subtitle: ui.shareCardSubtitle,
        beforeScore: activeItem.result.beforeReport.riskScore,
        afterScore: activeItem.result.afterReport.riskScore,
        removedCount,
        aiRemoved,
        aiBadgeText: ui.shareCardAiBadge,
        removedCountLabel: ui.shareCardRemovedLabel,
        brandFooter: ui.shareCardFooter,
      });
      if (cardPreviewUrl) URL.revokeObjectURL(cardPreviewUrl);
      const nextUrl = URL.createObjectURL(blob);
      setCardBlob(blob);
      setCardPreviewUrl(nextUrl);
    } catch {
      setErrorMsg(t('تعذر إنشاء بطاقة النتيجة.', 'Failed to generate result card.'));
      setCardModalOpen(false);
    } finally {
      setCardBusy(false);
    }
  }, [activeItem, cardPreviewUrl, t, ui]);

  const handleShareCardNative = useCallback(async () => {
    if (!cardBlob) return;
    const file = new File([cardBlob], 'privacy-scrub-result.png', { type: 'image/png' });
    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
    };
    if (nav.share && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({
          files: [file],
          title: ui.shareCardTitle,
          text: ui.shareCardSubtitle,
        });
        return;
      } catch {
        // User cancelled or share unavailable — fall through to PNG download
      }
    }
    downloadBlob(cardBlob, 'privacy-scrub-result.png');
  }, [cardBlob, ui]);

  const presetItems: Array<{ id: Exclude<ScrubPresetId, 'custom'>; label: string }> = [
    { id: 'social', label: ui.presetSocial },
    { id: 'gps-only', label: ui.presetGpsOnly },
    { id: 'ai-keep-copyright', label: ui.presetAiKeepCopyright },
    { id: 'nuclear', label: ui.presetNuclear },
  ];

  const afterFieldKeys = useMemo(() => {
    if (!activeItem) return new Set<string>();
    return new Set(activeItem.result.afterReport.fields.map((f) => f.key));
  }, [activeItem]);

  return (
    <div className="space-y-6" dir={isRtl ? 'rtl' : 'ltr'}>
      {/* Dropzone & Controls */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const dropped = Array.from(e.dataTransfer.files || []);
          void processFiles(dropped);
        }}
        className={`rounded-2xl border-2 border-dashed p-6 md:p-8 text-center transition-colors ${
          isDragging
            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/40'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
        }`}
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--purple-panel)] text-[var(--accent-text)]">
          <EyeOff className="h-6 w-6" />
        </div>
        <h2 className="mt-3 text-lg font-bold text-[var(--text-primary)]">
          {t(
            'فحص وإزالة بيانات الصور وآثار الذكاء الاصطناعي (EXIF / GPS / C2PA)',
            'Inspect & Scrub EXIF, GPS, C2PA & AI Traces'
          )}
        </h2>
        <p className="mx-auto mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
          {ui.privacyNote} · {ui.maxBatchLabel}
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <UploadSourceMenu
            multiple
            size="lg"
            primaryLabelAr="إضافة صور للفحص والتنظيف"
            primaryLabelEn="Select Photos to Clean"
            onFilesSelected={(files) => void processFiles(files)}
            onError={(msg) => setErrorMsg(msg)}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void loadSampleExifImage()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
            <span>{t('تجربة صورة تحوي EXIF وGPS', 'Try Sample Photo with GPS & EXIF')}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void loadSampleAiImage()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-orange-500/40 bg-orange-500/10 px-4 py-2 text-sm font-semibold text-orange-300 hover:bg-orange-500/20 disabled:opacity-50"
          >
            <ShieldAlert className="h-4 w-4 text-orange-400" />
            <span>{ui.tryAiSampleBtn}</span>
          </button>
        </div>

        {/* Smart Presets Bar */}
        <div className="mx-auto mt-5 max-w-3xl">
          <p className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
            {ui.presetsTitle}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {presetItems.map((p) => {
              const active = preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreset(p.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)] text-white'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
            {preset === 'custom' && (
              <span className="rounded-lg border border-purple-500/40 bg-purple-500/15 px-3 py-1.5 text-xs font-semibold text-purple-300">
                {ui.presetCustom}
              </span>
            )}
          </div>
        </div>

        <label className="mt-4 inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={stripIccProfile}
            onChange={(e) => setStripIccProfile(e.target.checked)}
            className="h-4 w-4 rounded border-[var(--border-subtle)] accent-[var(--btn-primary)]"
          />
          <span>
            {t(
              'حذف ملف تعريف الألوان (ICC Profile) أيضاً لتقليص الحجم لأقصى حد',
              'Also strip embedded ICC Color Profile for smallest file size'
            )}
          </span>
        </label>
      </div>

      {batchNotice && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs font-medium text-amber-300">
          <Info className="h-4 w-4 shrink-0" />
          <span>{batchNotice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-400">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {items.length > 0 && activeItem && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* File Queue Sidebar */}
          <div className="space-y-3 lg:sticky lg:top-[72px] lg:col-span-4 lg:self-start">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                {t(`الصور المعالجة (${items.length})`, `Processed Photos (${items.length})`)}
              </h3>
              <div className="flex items-center gap-2">
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void handleDownloadAllZip()}
                    className="inline-flex items-center gap-1.5 rounded-lg brand-gradient px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    <span>{t('تنزيل الكل ZIP', 'ZIP')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setItems([]);
                    setSelectedId(null);
                    setBatchNotice(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t('مسح', 'Clear')}</span>
                </button>
              </div>
            </div>

            {/* Audit Report Export Buttons */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <FileCode2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>{ui.exportJsonReport}</span>
              </button>
              <button
                type="button"
                onClick={handleExportHtml}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>{ui.exportHtmlReport}</span>
              </button>
            </div>

            <div className="max-h-[520px] space-y-2.5 overflow-y-auto pe-1">
              {items.map((item) => {
                const isSelected = item.id === activeItem.id;
                const beforeScore = item.result.beforeReport.riskScore;
                const afterScore = item.result.afterReport.riskScore;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`flex w-full items-center gap-3 rounded-xl border p-3 text-start transition-colors ${
                      isSelected
                        ? 'border-[var(--btn-primary)] bg-[var(--bg-elevated)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <img
                      src={item.previewUrl}
                      alt={item.fileName}
                      className="h-12 w-12 shrink-0 rounded-lg border border-[var(--border-subtle)] object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                        {item.fileName}
                      </p>
                      <div
                        className="mt-1 flex flex-wrap items-center gap-2 font-mono-tabular text-xs text-[var(--text-secondary)]"
                        dir="ltr"
                      >
                        <span>{formatBytes(item.result.originalBytes)}</span>
                        <span>→</span>
                        <span className="font-semibold text-emerald-500">
                          {formatBytes(item.result.cleanedSizeBytes)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-xs">
                        <span
                          dir="ltr"
                          className={`font-mono-tabular font-bold ${getRiskColorClass(
                            item.result.afterReport.riskLevel
                          )}`}
                        >
                          {beforeScore}% → {afterScore}%
                        </span>
                        {(item.result.beforeReport.hasAiTrace ||
                          item.result.beforeReport.hasC2pa) && (
                          <span className="rounded border border-orange-500/40 bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-bold text-orange-300">
                            {ui.groupAiBadge}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Detailed Inspection & Download Panel */}
          <div className="space-y-5 lg:col-span-8">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
                <div className="flex items-center gap-3">
                  <FileImage className="h-5 w-5 text-[var(--accent-text)]" />
                  <div>
                    <h3 className="text-base font-bold text-[var(--text-primary)]">
                      {activeItem.fileName}
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {activeItem.result.beforeReport.formatLabel} ·{' '}
                      {activeItem.result.lossless
                        ? t('تنظيف ثنائي بدون فقدان جودة (Lossless)', 'Lossless Binary Scrub')
                        : t('إعادة تصدير نظيف (PNG)', 'Clean PNG Re-encode')}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleOpenShareCard()}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    <Share2 className="h-4 w-4 text-[var(--accent-text)]" />
                    <span>{ui.shareCardBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadUint8Array(
                        activeItem.result.cleanedBytes,
                        activeItem.mimeType,
                        deriveCleanedName(activeItem.fileName, activeItem.mimeType)
                      )
                    }
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg brand-gradient px-5 py-2 text-sm font-bold text-white hover:opacity-90"
                  >
                    <Download className="h-4 w-4" />
                    <span>{t('تنزيل الصورة النظيفة', 'Download Clean Photo')}</span>
                  </button>
                </div>
              </div>

              {/* Verify-After-Clean Badge */}
              <div
                className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs font-semibold ${
                  activeItem.result.afterReport.fields.length === 0
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-sky-500/40 bg-sky-500/10 text-sky-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>
                    {activeItem.result.afterReport.fields.length === 0
                      ? ui.verifyCleanTitle
                      : ui.verifyRemainingTitle(activeItem.result.afterReport.fields.length)}
                  </span>
                </div>
                <span className="font-mono-tabular" dir="ltr">
                  {formatBytes(activeItem.result.savedBytes)} saved
                </span>
              </div>

              {/* Privacy Risk Score Gauge (0-100 Before/After) */}
              <div className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {ui.riskGaugeTitle}
                  </span>
                  <span
                    dir="ltr"
                    className="font-mono-tabular text-xs font-bold text-[var(--text-secondary)]"
                  >
                    {activeItem.result.beforeReport.riskScore}% →{' '}
                    <span className={getRiskColorClass(activeItem.result.afterReport.riskLevel)}>
                      {activeItem.result.afterReport.riskScore}%
                    </span>
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">{ui.riskBefore}</span>
                      <span
                        className={`font-bold ${getRiskColorClass(
                          activeItem.result.beforeReport.riskLevel
                        )}`}
                      >
                        <span dir="ltr" className="font-mono-tabular">
                          {activeItem.result.beforeReport.riskScore}/100
                        </span>{' '}
                        · {getRiskLevelLabel(activeItem.result.beforeReport.riskLevel)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${getRiskBarClass(
                          activeItem.result.beforeReport.riskLevel
                        )}`}
                        style={{ width: `${Math.max(activeItem.result.beforeReport.riskScore, 2)}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">{ui.riskAfter}</span>
                      <span
                        className={`font-bold ${getRiskColorClass(
                          activeItem.result.afterReport.riskLevel
                        )}`}
                      >
                        <span dir="ltr" className="font-mono-tabular">
                          {activeItem.result.afterReport.riskScore}/100
                        </span>{' '}
                        · {getRiskLevelLabel(activeItem.result.afterReport.riskLevel)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${getRiskBarClass(
                          activeItem.result.afterReport.riskLevel
                        )}`}
                        style={{ width: `${Math.max(activeItem.result.afterReport.riskScore, 2)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* AI-Generated / C2PA Detection Banner */}
              {(activeItem.result.beforeReport.hasAiTrace ||
                activeItem.result.beforeReport.hasC2pa) && (
                <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-orange-500/40 bg-orange-500/10 p-3.5 text-xs leading-relaxed text-orange-200">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-orange-400" />
                  <div>
                    <p className="font-bold text-orange-300">{ui.aiBannerTitle}</p>
                    <p className="mt-0.5">
                      {ui.aiBannerBody(
                        activeItem.result.beforeReport.aiSources.join(' · ') || 'C2PA / AI'
                      )}
                    </p>
                  </div>
                </div>
              )}

              {/* GPS Warning Banner (coordinates only, zero network calls) */}
              {activeItem.result.beforeReport.hasGps && (
                <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    {t(
                      'تم اكتشاف إحداثيات الموقع الجغرافي (GPS) المخفية داخل الصورة.',
                      'Hidden GPS location coordinates were detected inside this photo.'
                    )}
                    {(() => {
                      const gpsField = activeItem.result.beforeReport.fields.find(
                        (f) => f.key === 'GPSCoordinates'
                      );
                      return gpsField ? (
                        <strong className="ms-2 font-mono-tabular text-amber-300" dir="ltr">
                          {gpsField.value}
                        </strong>
                      ) : null;
                    })()}
                  </span>
                </div>
              )}

              {/* Orientation Baked Notice */}
              {activeItem.orientationBaked && (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-purple-500/35 bg-purple-500/10 p-3 text-xs text-purple-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-purple-300" />
                  <span>{ui.orientationBakedNote}</span>
                </div>
              )}

              {/* Preview + Interactive Per-Field Table */}
              <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-12">
                <div className="md:col-span-5">
                  <p className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
                    {t('معاينة النسخة النظيفة', 'Cleaned Photo Preview')}
                  </p>
                  <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                    <img
                      src={activeItem.previewUrl}
                      alt={activeItem.fileName}
                      className="max-h-64 w-full object-contain"
                    />
                  </div>
                  {activeItem.result.removedSegments.length > 0 && (
                    <div className="mt-3 text-xs text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {t('المقاطع المحذوفة: ', 'Removed Segments: ')}
                      </span>
                      <span className="font-mono-tabular" dir="ltr">
                        {activeItem.result.removedSegments.join(' · ')}
                      </span>
                    </div>
                  )}
                  <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
                    <HistoryControls
                      canUndo={canUndoScrub}
                      canRedo={canRedoScrub}
                      onUndo={undoScrubOptions}
                      onRedo={redoScrubOptions}
                      onReset={() =>
                        resetScrubOptions({ stripIccProfile: false, preset: 'social' })
                      }
                      historyCount={scrubHistoryCount}
                      futureCount={scrubFutureCount}
                      compact
                    />
                  </div>
                </div>

                <div className="md:col-span-7">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[var(--text-secondary)]">
                      {t(
                        `الحقول المكتشفة (${activeItem.result.beforeReport.fields.length})`,
                        `Detected Fields (${activeItem.result.beforeReport.fields.length})`
                      )}
                    </p>
                    {activeItem.result.beforeReport.fields.length > 0 &&
                      activeItem.result.lossless && (
                        <div className="flex items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => void handleSelectAllFields(activeItem, true)}
                            className="font-semibold text-[var(--accent-text)] hover:underline"
                          >
                            {ui.selectAllFields}
                          </button>
                          <span className="text-[var(--border-subtle)]">|</span>
                          <button
                            type="button"
                            onClick={() => void handleSelectAllFields(activeItem, false)}
                            className="font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
                          >
                            {ui.deselectAllFields}
                          </button>
                        </div>
                      )}
                  </div>

                  {activeItem.result.beforeReport.fields.length === 0 ? (
                    <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 text-sm text-[var(--text-secondary)]">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                      <span>{ui.verifyCleanTitle}</span>
                    </div>
                  ) : (
                    <div className="max-h-80 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] divide-y divide-[var(--border-subtle)]">
                      {activeItem.result.beforeReport.fields.map((field) => {
                        const isRemoved = !afterFieldKeys.has(field.key);
                        const isChecked = activeSelectedKeysSet.has(field.key) || isRemoved;
                        const isCoordinateOrValueLtr =
                          field.group === 'gps' ||
                          field.group === 'datetime' ||
                          field.key === 'BodySerialNumber';
                        return (
                          <label
                            key={field.key}
                            className="flex cursor-pointer items-start gap-3 px-3.5 py-2.5 text-xs hover:bg-[var(--bg-elevated)]/60"
                          >
                            {activeItem.result.lossless && (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => void handleToggleField(activeItem, field.key)}
                                className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--border-subtle)] accent-[var(--btn-primary)]"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {t(field.labelAr, field.labelEn)}
                                </span>
                                {(field.group === 'ai' ||
                                  field.group === 'c2pa' ||
                                  field.group === 'gps') && (
                                  <span
                                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${getGroupBadgeClass(
                                      field.group
                                    )}`}
                                  >
                                    {field.group === 'ai'
                                      ? ui.groupAiBadge
                                      : field.group === 'c2pa'
                                      ? ui.groupC2paBadge
                                      : ui.groupGpsBadge}
                                  </span>
                                )}
                              </div>
                              <p
                                className="mt-0.5 truncate font-mono-tabular text-[var(--text-secondary)]"
                                dir={isCoordinateOrValueLtr ? 'ltr' : undefined}
                              >
                                {field.value}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold ${
                                isRemoved
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : 'bg-amber-500/15 text-amber-300'
                              }`}
                            >
                              {isRemoved ? ui.fieldRemovedBadge : ui.fieldKeptBadge}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Shareable Result Card Modal */}
      {cardModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setCardModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {ui.shareCardTitle}
              </h3>
              <button
                type="button"
                aria-label={ui.closeLabel}
                onClick={() => setCardModalOpen(false)}
                className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {cardBusy || !cardPreviewUrl ? (
              <div className="flex h-56 items-center justify-center rounded-xl bg-[var(--bg-page)] text-sm text-[var(--text-secondary)]">
                {t('جاري إنشاء البطاقة...', 'Rendering result card...')}
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                <img
                  src={cardPreviewUrl}
                  alt={ui.shareCardTitle}
                  className="h-auto w-full object-contain"
                />
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCardModalOpen(false)}
                className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {ui.closeLabel}
              </button>
              <button
                type="button"
                disabled={!cardBlob}
                onClick={() => {
                  if (cardBlob) downloadBlob(cardBlob, 'privacy-scrub-result.png');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{ui.downloadCardBtn}</span>
              </button>
              <button
                type="button"
                disabled={!cardBlob}
                onClick={() => void handleShareCardNative()}
                className="inline-flex items-center gap-1.5 rounded-lg brand-gradient px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>{ui.nativeShareBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
