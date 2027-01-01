import {
  HARD_CAP_TARGET_PASSES,
  TARGET_SIZE_PRESETS_KB,
  type BatchCsvRow,
  type CompressPdfProConfig,
  type PdfColorMode,
  type TargetSearchAttempt,
} from './types.ts';

export interface SearchCandidate {
  dpi: number;
  quality: number;
  colorMode: PdfColorMode;
}

export function resolveTargetBytes(config: CompressPdfProConfig): number | null {
  if (config.targetSizePreset === 'none') return null;
  if (config.targetSizePreset === 'custom') {
    const kb = Number(config.customTargetKb);
    if (!Number.isFinite(kb) || kb <= 0) return null;
    return Math.round(kb * 1024);
  }
  return TARGET_SIZE_PRESETS_KB[config.targetSizePreset] * 1024;
}

/**
 * Generates up to `maxPasses` (hard-capped at 8) ordered compression candidates
 * moving smoothly from gentle quality to aggressive downsampling/grayscale/mono.
 */
export function buildTargetSearchSchedule(
  baseConfig: CompressPdfProConfig,
  maxPasses = HARD_CAP_TARGET_PASSES
): SearchCandidate[] {
  const cap = Math.max(1, Math.min(HARD_CAP_TARGET_PASSES, Math.round(maxPasses)));
  const startDpi = Math.max(72, Math.min(300, Math.round(baseConfig.targetDpi)));
  const startQ = Math.max(0.3, Math.min(0.95, baseConfig.jpegQuality));

  const ladder: SearchCandidate[] = [
    { dpi: startDpi, quality: startQ, colorMode: baseConfig.colorMode },
    { dpi: Math.min(startDpi, 180), quality: Math.min(startQ, 0.72), colorMode: baseConfig.colorMode },
    { dpi: Math.min(startDpi, 150), quality: Math.min(startQ, 0.62), colorMode: baseConfig.colorMode },
    { dpi: Math.min(startDpi, 120), quality: Math.min(startQ, 0.52), colorMode: baseConfig.colorMode },
    { dpi: Math.min(startDpi, 100), quality: 0.44, colorMode: baseConfig.colorMode },
    { dpi: 96, quality: 0.38, colorMode: baseConfig.colorMode === 'color' ? 'grayscale' : baseConfig.colorMode },
    { dpi: 80, quality: 0.32, colorMode: 'grayscale' },
    { dpi: 72, quality: 0.28, colorMode: baseConfig.colorMode === 'mono-threshold' ? 'mono-threshold' : 'grayscale' },
  ];

  // Deduplicate identical candidates while keeping order
  const seen = new Set<string>();
  const unique: SearchCandidate[] = [];
  for (const c of ladder) {
    const key = `${c.dpi}-${c.quality.toFixed(2)}-${c.colorMode}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(c);
    if (unique.length >= cap) break;
  }

  return unique;
}

export async function runIterativeTargetSearch<TResult extends { bytes: Uint8Array }>(params: {
  targetBytes: number;
  schedule: SearchCandidate[];
  executePass: (candidate: SearchCandidate, passNumber: number) => Promise<TResult>;
}): Promise<{
  best: TResult;
  attempts: TargetSearchAttempt[];
  targetMet: boolean;
}> {
  const attempts: TargetSearchAttempt[] = [];
  let bestResult: TResult | null = null;
  let targetMet = false;

  for (let i = 0; i < params.schedule.length; i += 1) {
    const candidate = params.schedule[i];
    const passNumber = i + 1;
    const result = await params.executePass(candidate, passNumber);
    const outBytes = result.bytes.byteLength;
    const met = outBytes <= params.targetBytes;

    attempts.push({
      pass: passNumber,
      dpi: candidate.dpi,
      quality: candidate.quality,
      colorMode: candidate.colorMode,
      outputBytes: outBytes,
      metTarget: met,
    });

    if (!bestResult || outBytes < bestResult.bytes.byteLength) {
      bestResult = result;
    }

    if (met) {
      targetMet = true;
      break;
    }
  }

  if (!bestResult) {
    throw new Error('Target search requires at least one candidate pass.');
  }

  return { best: bestResult, attempts, targetMet };
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an RFC 4180 CSV savings report for batch PDF compression runs.
 */
export function buildBatchCsvReport(rows: BatchCsvRow[]): string {
  const header = [
    'File Name',
    'Status',
    'Original Bytes',
    'Output Bytes',
    'Saved Bytes',
    'Saved %',
    'Pages Before',
    'Pages After',
    'Images Compressed',
    'Text Preserved',
    'Target Met',
    'Error',
  ];

  const lines = [header.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.fileName,
        r.status,
        r.originalBytes,
        r.outputBytes,
        r.savedBytes,
        r.savedPercent.toFixed(1),
        r.pagesBefore,
        r.pagesAfter,
        r.imagesCompressed,
        r.textPreserved ? 'YES' : 'NO',
        r.targetMet === null ? 'N/A' : r.targetMet ? 'YES' : 'NO',
        r.errorMessage ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}`;
}
