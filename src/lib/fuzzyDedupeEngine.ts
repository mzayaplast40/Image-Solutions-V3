import type {
  DedupeKeepStrategy,
  DedupeMatchMode,
  DuplicateCluster,
  EnhancedCleanOptions,
  FuzzyAlgorithm,
} from './csvCleanerTypes.ts';
import { normalizeArabicDigits, normalizeArabicText, normalizePhoneNumberE164 } from './arabicTextAndPhone.ts';

/** Computes Levenshtein edit distance between two strings */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let v0 = new Array<number>(b.length + 1);
  let v1 = new Array<number>(b.length + 1);

  for (let i = 0; i <= b.length; i++) v0[i] = i;

  for (let i = 0; i < a.length; i++) {
    v1[0] = i + 1;
    for (let j = 0; j < b.length; j++) {
      const cost = a[i] === b[j] ? 0 : 1;
      v1[j + 1] = Math.min(v1[j] + 1, v0[j + 1] + 1, v0[j] + cost);
    }
    const temp = v0;
    v0 = v1;
    v1 = temp;
  }

  return v0[b.length];
}

/** Computes normalized Levenshtein similarity score between 0.0 and 1.0 */
export function levenshteinSimilarity(a: string, b: string): number {
  if (a === b) return 1.0;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1.0;
  const dist = levenshteinDistance(a, b);
  return Math.max(0, 1.0 - dist / maxLen);
}

/** Computes Jaro-Winkler similarity score between 0.0 and 1.0 */
export function jaroWinklerSimilarity(s1: string, s2: string): number {
  if (s1 === s2) return 1.0;
  const len1 = s1.length;
  const len2 = s2.length;
  if (len1 === 0 || len2 === 0) return 0.0;

  const matchDistance = Math.floor(Math.max(len1, len2) / 2) - 1;
  const s1Matches = new Array<boolean>(len1).fill(false);
  const s2Matches = new Array<boolean>(len2).fill(false);

  let matches = 0;
  for (let i = 0; i < len1; i++) {
    const start = Math.max(0, i - matchDistance);
    const end = Math.min(i + matchDistance + 1, len2);
    for (let j = start; j < end; j++) {
      if (s2Matches[j] || s1[i] !== s2[j]) continue;
      s1Matches[i] = true;
      s2Matches[j] = true;
      matches++;
      break;
    }
  }

  if (matches === 0) return 0.0;

  let transpositions = 0;
  let k = 0;
  for (let i = 0; i < len1; i++) {
    if (!s1Matches[i]) continue;
    while (!s2Matches[k]) k++;
    if (s1[i] !== s2[k]) transpositions++;
    k++;
  }

  const jaro =
    (matches / len1 + matches / len2 + (matches - transpositions / 2) / matches) / 3.0;

  // Winkler prefix scale (up to 4 chars)
  let prefix = 0;
  const maxPrefix = Math.min(4, Math.min(len1, len2));
  for (let i = 0; i < maxPrefix; i++) {
    if (s1[i] === s2[i]) prefix++;
    else break;
  }

  return Math.min(1.0, jaro + prefix * 0.1 * (1.0 - jaro));
}

/** Computes similarity between two normalized strings using chosen algorithm */
export function computeSimilarity(
  a: string,
  b: string,
  algo: FuzzyAlgorithm
): number {
  if (a === b) return 1.0;
  return algo === 'jaro_winkler'
    ? jaroWinklerSimilarity(a, b)
    : levenshteinSimilarity(a, b);
}

/** Builds comparison key for a row based on selected columns and normalization */
export function buildRowComparisonKey(
  row: string[],
  keyColumns: number[] | 'all',
  options: Pick<
    EnhancedCleanOptions,
    | 'trimAndCollapseWhitespace'
    | 'arabicNormalization'
    | 'normalizePhoneNumbers'
    | 'defaultPhoneCountry'
    | 'matchMode'
  >
): string {
  const indices =
    keyColumns === 'all'
      ? Array.from({ length: row.length }, (_, i) => i)
      : keyColumns.length > 0
      ? keyColumns
      : [0];

  const tokens = indices.map((idx) => {
    let val = String(row[idx] ?? '');
    if (options.trimAndCollapseWhitespace) {
      val = val.replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
    }
    if (options.arabicNormalization) {
      val = normalizeArabicText(val, options.arabicNormalization);
    }
    if (options.normalizePhoneNumbers) {
      // If looks like phone number, normalize
      const digitsOnly = normalizeArabicDigits(val).replace(/\D/g, '');
      if (digitsOnly.length >= 7 && digitsOnly.length <= 15) {
        val = normalizePhoneNumberE164(val, options.defaultPhoneCountry);
      }
    }
    if (options.matchMode !== 'exact') {
      val = val.toLowerCase();
    }
    return val;
  });

  return tokens.join('\u0001');
}

/** Generates blocking prefixes to index candidate rows for O(N) fuzzy clustering */
function getBlockingKeys(key: string): string[] {
  if (!key) return ['__EMPTY__'];
  const clean = key.replace(/[\u0001\s]/g, '');
  if (clean.length < 3) return [clean];

  // Primary prefix (first 3 characters) + Soundex/Length bucket
  const primary = clean.slice(0, 3);
  const secondary = `${clean[0]}_len${Math.floor(clean.length / 4)}`;
  return [primary, secondary];
}

/** Detects duplicate clusters across rows using exact or blocked fuzzy comparisons */
export function findDuplicateClusters(
  rows: string[][],
  options: EnhancedCleanOptions,
  onProgress?: (processed: number, total: number) => void
): DuplicateCluster[] {
  const total = rows.length;
  if (total <= 1) return [];

  // Pre-compute comparison keys for all rows
  const keys = new Array<string>(total);
  for (let i = 0; i < total; i++) {
    keys[i] = buildRowComparisonKey(rows[i], options.keyColumns, options);
  }

  const clusters: DuplicateCluster[] = [];
  const assigned = new Array<boolean>(total).fill(false);

  if (options.matchMode !== 'fuzzy') {
    // Exact or Case/Whitespace Insensitive: Hash Map lookup O(N)
    const map = new Map<string, number[]>();
    for (let i = 0; i < total; i++) {
      const k = keys[i];
      if (!k.trim()) continue; // skip blank keys from clustering
      const existing = map.get(k);
      if (existing) {
        existing.push(i);
      } else {
        map.set(k, [i]);
      }
    }

    let clusterCounter = 1;
    for (const [keyVal, indices] of map.entries()) {
      if (indices.length > 1) {
        clusters.push({
          clusterId: `cluster-${clusterCounter++}`,
          representativeIndex: indices[0],
          rowIndices: indices,
          similarityScore: 1.0,
          matchKeySample: keyVal.replace(/\u0001/g, ' | '),
          selectedResolution: options.keepStrategy,
        });
      }
    }
    return clusters;
  }

  // Fuzzy matching with blocking index
  const blocks = new Map<string, number[]>();
  for (let i = 0; i < total; i++) {
    const k = keys[i];
    if (!k.trim()) continue;
    const bKeys = getBlockingKeys(k);
    for (const bk of bKeys) {
      const list = blocks.get(bk);
      if (list) list.push(i);
      else blocks.set(bk, [i]);
    }
  }

  const threshold = options.similarityThreshold;
  let clusterCounter = 1;

  for (let i = 0; i < total; i++) {
    if (i % 250 === 0 && onProgress) {
      onProgress(i, total);
    }

    if (assigned[i]) continue;
    const keyA = keys[i];
    if (!keyA.trim()) continue;

    // Collect candidates from matching blocks
    const candidateSet = new Set<number>();
    const bKeys = getBlockingKeys(keyA);
    for (const bk of bKeys) {
      const blockMembers = blocks.get(bk);
      if (blockMembers) {
        for (const idx of blockMembers) {
          if (idx > i && !assigned[idx]) {
            candidateSet.add(idx);
          }
        }
      }
    }

    const matchedIndices = [i];
    let totalScore = 1.0;

    for (const j of candidateSet) {
      const keyB = keys[j];
      const sim = computeSimilarity(keyA, keyB, options.fuzzyAlgorithm);
      if (sim >= threshold) {
        matchedIndices.push(j);
        assigned[j] = true;
        totalScore += sim;
      }
    }

    if (matchedIndices.length > 1) {
      assigned[i] = true;
      const avgScore = totalScore / matchedIndices.length;
      clusters.push({
        clusterId: `fuzzy-cluster-${clusterCounter++}`,
        representativeIndex: i,
        rowIndices: matchedIndices,
        similarityScore: Math.round(avgScore * 100) / 100,
        matchKeySample: keyA.replace(/\u0001/g, ' | '),
        selectedResolution: options.keepStrategy,
      });
    }
  }

  return clusters;
}

/** Resolves a duplicate cluster into a single retained row based on strategy */
export function resolveClusterRow(
  allRows: string[][],
  clusterIndices: number[],
  strategy: DedupeKeepStrategy
): { keptRow: string[]; removedRows: string[][] } {
  if (clusterIndices.length <= 1) {
    return {
      keptRow: allRows[clusterIndices[0]] ?? [],
      removedRows: [],
    };
  }

  if (strategy === 'first') {
    const keptIdx = clusterIndices[0];
    const keptRow = allRows[keptIdx];
    const removedRows = clusterIndices.slice(1).map((idx) => allRows[idx]);
    return { keptRow, removedRows };
  }

  if (strategy === 'last') {
    const keptIdx = clusterIndices[clusterIndices.length - 1];
    const keptRow = allRows[keptIdx];
    const removedRows = clusterIndices.slice(0, -1).map((idx) => allRows[idx]);
    return { keptRow, removedRows };
  }

  if (strategy === 'most_complete') {
    let bestIdx = clusterIndices[0];
    let bestScore = -1;
    let bestLength = -1;

    for (const idx of clusterIndices) {
      const row = allRows[idx];
      let nonNullCount = 0;
      let totalChars = 0;
      for (const cell of row) {
        const trimmed = String(cell ?? '').trim();
        if (trimmed.length > 0) {
          nonNullCount++;
          totalChars += trimmed.length;
        }
      }

      if (nonNullCount > bestScore || (nonNullCount === bestScore && totalChars > bestLength)) {
        bestScore = nonNullCount;
        bestLength = totalChars;
        bestIdx = idx;
      }
    }

    const keptRow = allRows[bestIdx];
    const removedRows = clusterIndices.filter((idx) => idx !== bestIdx).map((idx) => allRows[idx]);
    return { keptRow, removedRows };
  }

  // merge_fields: merge non-empty cell values across all duplicates in cluster
  const maxCols = clusterIndices.reduce(
    (max, idx) => Math.max(max, (allRows[idx] ?? []).length),
    0
  );

  const mergedRow = new Array<string>(maxCols).fill('');
  for (let c = 0; c < maxCols; c++) {
    for (const idx of clusterIndices) {
      const cell = String(allRows[idx]?.[c] ?? '').trim();
      if (cell.length > 0) {
        mergedRow[c] = cell;
        break;
      }
    }
  }

  const removedRows = clusterIndices.map((idx) => allRows[idx]);
  return { keptRow: mergedRow, removedRows };
}
