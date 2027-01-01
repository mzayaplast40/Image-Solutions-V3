import type {
  CleaningRecipe,
  CleaningRecipeStep,
  ColumnOutlier,
  ColumnProfile,
  ColumnTopValue,
  ColumnType,
  RecipeActionType,
  TextCaseTarget,
} from './csvCleanerTypes.ts';
import {
  normalizeArabicDigits,
  normalizeArabicText,
  normalizePhoneNumberE164,
  parseFlexibleDate,
  validateEgyptianNationalId,
  validateEmail,
  validateIban,
  validateSaudiNationalId,
  validateUrl,
} from './arabicTextAndPhone.ts';

const ARABIC_COMPOUND_PREFIXES = [
  'عبد ',
  'ابو ',
  'أبو ',
  'ام ',
  'أم ',
  'ابن ',
  'بن ',
  'آل ',
  'نور ',
  'سيف ',
  'شمس ',
  'بدر ',
  'علاء ',
  'جمال ',
  'صلاح ',
  'حسام ',
];

/** Detects primary data type of an individual string cell */
export function detectCellType(val: string): ColumnType {
  const trimmed = val.trim();
  if (!trimmed) return 'empty';

  const western = normalizeArabicDigits(trimmed);

  // Boolean check
  const lower = western.toLowerCase();
  if (['true', 'false', 'yes', 'no', 'نعم', 'لا'].includes(lower)) {
    return 'boolean';
  }

  // Integer
  if (/^-?\d{1,15}$/.test(western)) {
    // Check if national ID
    if (western.length === 14 && validateEgyptianNationalId(western).valid) {
      return 'national_id_eg';
    }
    if (western.length === 10 && validateSaudiNationalId(western)) {
      return 'national_id_sa';
    }
    return 'integer';
  }

  // Decimal
  if (/^-?\d+\.\d+$/.test(western)) {
    return 'decimal';
  }

  // IBAN
  if (/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/i.test(western) && validateIban(western)) {
    return 'iban';
  }

  // Email
  if (validateEmail(trimmed)) {
    return 'email';
  }

  // URL
  if (validateUrl(trimmed)) {
    return 'url';
  }

  // Phone (starts with + or contains 8-15 digits with phone punctuation)
  const phoneDigits = western.replace(/\D/g, '');
  if (
    (trimmed.startsWith('+') || /^00\d/.test(trimmed) || /^(05|01)\d/.test(western)) &&
    phoneDigits.length >= 8 &&
    phoneDigits.length <= 15
  ) {
    return 'phone';
  }

  // Date
  if (parseFlexibleDate(trimmed) !== null) {
    return 'date';
  }

  return 'text';
}

/** Analyzes and generates detailed profile metrics for all columns */
export function profileColumns(headers: string[], rows: string[][]): ColumnProfile[] {
  const numCols = headers.length;
  const numRows = rows.length;

  return headers.map((headerName, colIdx) => {
    let nonEmptyCount = 0;
    const valueCounts = new Map<string, number>();
    const typeCounts = new Map<ColumnType, number>();

    for (let r = 0; r < numRows; r++) {
      const cell = String(rows[r]?.[colIdx] ?? '').trim();
      if (cell.length > 0) {
        nonEmptyCount++;
        valueCounts.set(cell, (valueCounts.get(cell) ?? 0) + 1);
        const t = detectCellType(cell);
        typeCounts.set(t, (typeCounts.get(t) ?? 0) + 1);
      }
    }

    const nullCount = numRows - nonEmptyCount;
    const nullPercentage = numRows > 0 ? Math.round((nullCount / numRows) * 1000) / 10 : 0;
    const uniqueCount = valueCounts.size;
    const uniquePercentage =
      nonEmptyCount > 0 ? Math.round((uniqueCount / nonEmptyCount) * 1000) / 10 : 0;

    // Inferred type based on plurality among non-empty cells
    let inferredType: ColumnType = 'empty';
    let maxTypeCount = 0;
    for (const [t, count] of typeCounts.entries()) {
      if (count > maxTypeCount) {
        maxTypeCount = count;
        inferredType = t;
      }
    }

    // Top frequent values (up to 5)
    const sortedEntries = Array.from(valueCounts.entries()).sort((a, b) => b[1] - a[1]);
    const topValues: ColumnTopValue[] = sortedEntries.slice(0, 5).map(([val, count]) => ({
      value: val.length > 35 ? `${val.slice(0, 32)}...` : val,
      count,
      percent: nonEmptyCount > 0 ? Math.round((count / nonEmptyCount) * 1000) / 10 : 0,
    }));

    // Outlier & Format validation check
    const outliers: ColumnOutlier[] = [];
    let invalidFormatCount = 0;

    if (inferredType !== 'text' && inferredType !== 'empty') {
      for (let r = 0; r < numRows; r++) {
        const cell = String(rows[r]?.[colIdx] ?? '').trim();
        if (!cell) continue;

        const cellType = detectCellType(cell);
        if (cellType !== inferredType) {
          invalidFormatCount++;
          if (outliers.length < 5) {
            outliers.push({
              rowIndex: r + 1,
              value: cell,
              reason: `Expected ${inferredType}, got ${cellType}`,
            });
          }
        }
      }
    }

    return {
      columnIndex: colIdx,
      headerName: headerName || `Column ${colIdx + 1}`,
      inferredType,
      totalCount: numRows,
      nonEmptyCount,
      nullCount,
      nullPercentage,
      uniqueCount,
      uniquePercentage,
      topValues,
      outliers,
      invalidFormatCount,
    };
  });
}

/** Formats a text cell into target letter case */
export function applyTextCase(text: string, targetCase: TextCaseTarget): string {
  if (!text) return '';
  switch (targetCase) {
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'title':
      return text
        .split(' ')
        .map((word) =>
          word.length > 0 ? word[0].toUpperCase() + word.slice(1).toLowerCase() : ''
        )
        .join(' ');
    case 'sentence':
      return text.length > 0 ? text[0].toUpperCase() + text.slice(1).toLowerCase() : '';
    default:
      return text;
  }
}

/** Splits a full Arabic or English name into First Name and Last Name */
export function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const clean = fullName.replace(/\s+/g, ' ').trim();
  if (!clean) return { firstName: '', lastName: '' };

  const parts = clean.split(' ');
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };

  // Check compound Arabic prefixes
  for (const prefix of ARABIC_COMPOUND_PREFIXES) {
    if (clean.toLowerCase().startsWith(prefix)) {
      const remaining = clean.slice(prefix.length).trim();
      const subParts = remaining.split(' ');
      const compoundFirst = `${prefix.trim()} ${subParts[0]}`;
      const rest = subParts.slice(1).join(' ');
      return { firstName: compoundFirst, lastName: rest };
    }
  }

  const firstName = parts[0];
  const lastName = parts.slice(1).join(' ');
  return { firstName, lastName };
}

/** Applies a single recipe step to headers and rows, returning new immutable copies */
export function applyRecipeStep(
  headers: string[],
  rows: string[][],
  step: CleaningRecipeStep
): { headers: string[]; rows: string[][] } {
  if (!step.enabled) {
    return { headers, rows };
  }

  const newHeaders = [...headers];
  let newRows = rows.map((r) => [...r]);

  switch (step.action) {
    case 'trim_whitespace': {
      newRows = newRows.map((r) =>
        r.map((cell, cIdx) => {
          if (step.targetColumnIndices.includes(cIdx)) {
            return String(cell ?? '')
              .replace(/[\u200B-\u200D\uFEFF]/g, '')
              .replace(/\s+/g, ' ')
              .trim();
          }
          return cell;
        })
      );
      break;
    }

    case 'change_case': {
      const targetCase = step.params.textCase ?? 'title';
      newRows = newRows.map((r) =>
        r.map((cell, cIdx) => {
          if (step.targetColumnIndices.includes(cIdx)) {
            return applyTextCase(String(cell ?? ''), targetCase);
          }
          return cell;
        })
      );
      break;
    }

    case 'standardize_dates': {
      const targetFmt = step.params.dateFormat ?? 'YYYY-MM-DD';
      newRows = newRows.map((r) =>
        r.map((cell, cIdx) => {
          if (step.targetColumnIndices.includes(cIdx)) {
            const d = parseFlexibleDate(cell);
            if (!d) return cell;
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            if (targetFmt === 'DD/MM/YYYY') return `${day}/${m}/${y}`;
            if (targetFmt === 'MM/DD/YYYY') return `${m}/${day}/${y}`;
            return `${y}-${m}-${day}`;
          }
          return cell;
        })
      );
      break;
    }

    case 'split_name': {
      const colIdx = step.targetColumnIndices[0];
      if (colIdx === undefined || colIdx >= newHeaders.length) break;

      const firstNameHeader = `${newHeaders[colIdx]} (First)`;
      const lastNameHeader = `${newHeaders[colIdx]} (Last)`;
      newHeaders.splice(colIdx + 1, 0, firstNameHeader, lastNameHeader);

      newRows = newRows.map((r) => {
        const copy = [...r];
        const val = String(copy[colIdx] ?? '');
        const { firstName, lastName } = splitFullName(val);
        copy.splice(colIdx + 1, 0, firstName, lastName);
        return copy;
      });
      break;
    }

    case 'split_column': {
      const colIdx = step.targetColumnIndices[0];
      if (colIdx === undefined || colIdx >= newHeaders.length) break;
      const delimiter = step.params.delimiter || ',';

      let maxSplits = 1;
      for (const r of newRows) {
        const val = String(r[colIdx] ?? '');
        const count = val.split(delimiter).length;
        if (count > maxSplits) maxSplits = count;
      }

      const addedHeaders: string[] = [];
      for (let i = 1; i <= maxSplits; i++) {
        addedHeaders.push(`${newHeaders[colIdx]} Part ${i}`);
      }
      newHeaders.splice(colIdx + 1, 0, ...addedHeaders);

      newRows = newRows.map((r) => {
        const copy = [...r];
        const val = String(copy[colIdx] ?? '');
        const parts = val.split(delimiter).map((p) => p.trim());
        while (parts.length < maxSplits) parts.push('');
        copy.splice(colIdx + 1, 0, ...parts);
        return copy;
      });
      break;
    }

    case 'merge_columns': {
      if (step.targetColumnIndices.length < 2) break;
      const separator = step.params.mergeSeparator ?? ' ';
      const newColName = step.params.newColumnNames?.[0] ?? 'Merged Column';
      newHeaders.push(newColName);

      newRows = newRows.map((r) => {
        const copy = [...r];
        const mergedVal = step.targetColumnIndices
          .map((idx) => String(copy[idx] ?? '').trim())
          .filter(Boolean)
          .join(separator);
        copy.push(mergedVal);
        return copy;
      });
      break;
    }

    case 'fill_blanks': {
      const fillVal = step.params.fillValue ?? '';
      newRows = newRows.map((r) =>
        r.map((cell, cIdx) => {
          if (step.targetColumnIndices.includes(cIdx)) {
            if (cell === null || cell === undefined || String(cell).trim() === '') {
              return fillVal;
            }
          }
          return cell;
        })
      );
      break;
    }

    case 'regex_replace': {
      const findPattern = step.params.regexFind;
      if (!findPattern) break;
      const replaceStr = step.params.regexReplace ?? '';
      const flags = step.params.regexFlags ?? 'g';
      try {
        const re = new RegExp(findPattern, flags);
        newRows = newRows.map((r) =>
          r.map((cell, cIdx) => {
            if (step.targetColumnIndices.includes(cIdx)) {
              return String(cell ?? '').replace(re, replaceStr);
            }
            return cell;
          })
        );
      } catch {
        // Invalid regex pattern ignored
      }
      break;
    }

    case 'drop_column': {
      const dropSet = new Set(step.targetColumnIndices);
      const remainingHeaders = newHeaders.filter((_, idx) => !dropSet.has(idx));
      const remainingRows = newRows.map((r) => r.filter((_, idx) => !dropSet.has(idx)));
      return { headers: remainingHeaders, rows: remainingRows };
    }

    case 'normalize_arabic': {
      const opts = step.params.arabicOptions ?? {};
      newRows = newRows.map((r) =>
        r.map((cell, cIdx) => {
          if (step.targetColumnIndices.includes(cIdx)) {
            return normalizeArabicText(String(cell ?? ''), opts);
          }
          return cell;
        })
      );
      break;
    }

    case 'normalize_phone': {
      const countryCode = step.params.phoneCountryCode ?? 'SA';
      newRows = newRows.map((r) =>
        r.map((cell, cIdx) => {
          if (step.targetColumnIndices.includes(cIdx)) {
            return normalizePhoneNumberE164(String(cell ?? ''), countryCode);
          }
          return cell;
        })
      );
      break;
    }
  }

  return { headers: newHeaders, rows: newRows };
}

/** Sequentially applies an entire recipe to a table */
export function applyRecipe(
  headers: string[],
  rows: string[][],
  recipe: CleaningRecipe
): { headers: string[]; rows: string[][] } {
  let currentHeaders = [...headers];
  let currentRows = rows.map((r) => [...r]);

  for (const step of recipe.steps) {
    if (step.enabled) {
      const res = applyRecipeStep(currentHeaders, currentRows, step);
      currentHeaders = res.headers;
      currentRows = res.rows;
    }
  }

  return { headers: currentHeaders, rows: currentRows };
}

/** Serializes a recipe to JSON string */
export function exportRecipeToJson(recipe: CleaningRecipe): string {
  return JSON.stringify(recipe, null, 2);
}

/** Parses and validates a recipe JSON string */
export function importRecipeFromJson(jsonStr: string): CleaningRecipe | null {
  try {
    const parsed = JSON.parse(jsonStr) as Record<string, unknown>;
    if (parsed.version === 1 && Array.isArray(parsed.steps)) {
      return parsed as unknown as CleaningRecipe;
    }
    return null;
  } catch {
    return null;
  }
}
