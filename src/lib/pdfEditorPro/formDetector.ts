import type { ProFormFieldSpec } from './types.ts';

function isDark(data: Uint8ClampedArray, idx: number, threshold = 175): boolean {
  const r = data[idx];
  const g = data[idx + 1];
  const b = data[idx + 2];
  return r * 0.299 + g * 0.587 + b * 0.114 < threshold;
}

function overlapsExisting(
  candidate: { x: number; y: number; width: number; height: number },
  existing: ProFormFieldSpec[]
): boolean {
  for (const item of existing) {
    const b = item.box;
    const xOverlap = Math.min(candidate.x + candidate.width, b.x + b.width) - Math.max(candidate.x, b.x);
    const yOverlap = Math.min(candidate.y + candidate.height, b.y + b.height) - Math.max(candidate.y, b.y);
    if (xOverlap > 0.01 && yOverlap > 0.008) return true;
  }
  return false;
}

/**
 * Pure pixel-based detector for flat/scanned PDF forms.
 * Scans RGBA image data for:
 *  1. Long crisp horizontal blank lines (candidate text inputs).
 *  2. Small hollow square outlines (candidate checkboxes).
 */
export function detectFormFieldsOnImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  pageNumber: number
): ProFormFieldSpec[] {
  if (width < 40 || height < 40) return [];
  const results: ProFormFieldSpec[] = [];
  const minLinePx = Math.max(52, Math.round(width * 0.11));
  const fieldH = Math.max(16, Math.round(height * 0.026));

  // 1. Detect horizontal fill lines (skip top/bottom 4% margins)
  const yStart = Math.round(height * 0.05);
  const yEnd = Math.round(height * 0.95);
  let textIdx = 1;

  for (let y = yStart; y < yEnd; y += 3) {
    let runStart = -1;
    let runLen = 0;

    for (let x = 8; x < width - 8; x += 1) {
      const dark = isDark(data, (y * width + x) * 4);
      if (dark) {
        if (runStart === -1) runStart = x;
        runLen += 1;
      } else {
        if (runLen >= minLinePx && runLen <= width * 0.85) {
          // Ensure region directly above the line is mostly white (blank fill space)
          let blankSamples = 0;
          let totalSamples = 0;
          const sampleY = Math.max(0, y - Math.round(fieldH * 0.55));
          for (let sx = runStart + 4; sx < runStart + runLen - 4; sx += Math.max(3, Math.floor(runLen / 20))) {
            totalSamples += 1;
            if (!isDark(data, (sampleY * width + sx) * 4, 210)) blankSamples += 1;
          }
          if (totalSamples > 0 && blankSamples / totalSamples >= 0.72) {
            const box = {
              x: Math.max(0, runStart / width),
              y: Math.max(0, (y - fieldH) / height),
              width: Math.min(1 - runStart / width, runLen / width),
              height: Math.min(0.1, fieldH / height),
            };
            if (!overlapsExisting(box, results)) {
              results.push({
                id: `det-txt-p${pageNumber}-${textIdx}`,
                pageNumber,
                fieldType: 'text',
                name: `detected_field_${pageNumber}_${textIdx}`,
                defaultValue: '',
                checked: false,
                options: [],
                box,
                detected: true,
              });
              textIdx += 1;
            }
          }
        }
        runStart = -1;
        runLen = 0;
      }
    }
    if (results.length >= 24) break;
  }

  // 2. Detect small hollow square checkboxes (side ~ 1.2% .. 4.2% of width)
  const boxMin = Math.max(10, Math.round(width * 0.013));
  const boxMax = Math.max(boxMin + 4, Math.round(width * 0.042));
  let cbIdx = 1;

  for (let y = yStart; y < yEnd - boxMax; y += 1) {
    for (let x = Math.round(width * 0.03); x < width - Math.round(width * 0.03) - boxMax; x += 1) {
      if (!isDark(data, (y * width + x) * 4)) continue;
      // Measure top edge length
      let topLen = 0;
      while (x + topLen < width && topLen <= boxMax + 2 && isDark(data, (y * width + (x + topLen)) * 4)) {
        topLen += 1;
      }
      if (topLen < boxMin || topLen > boxMax) continue;

      const side = topLen;
      const bottomY = y + side - 1;
      const rightX = x + side - 1;
      if (bottomY >= height || rightX >= width) continue;

      // Verify bottom, left, right edges are mostly dark and center is mostly white
      let edgeHits = 0;
      let edgeChecks = 0;
      for (let k = 1; k < side - 1; k += Math.max(1, Math.floor(side / 6))) {
        edgeChecks += 3;
        if (isDark(data, (bottomY * width + (x + k)) * 4)) edgeHits += 1;
        if (isDark(data, ((y + k) * width + x) * 4)) edgeHits += 1;
        if (isDark(data, ((y + k) * width + rightX) * 4)) edgeHits += 1;
      }
      const cx = x + Math.floor(side / 2);
      const cy = y + Math.floor(side / 2);
      const centerWhite = !isDark(data, (cy * width + cx) * 4, 200);

      if (centerWhite && edgeChecks > 0 && edgeHits / edgeChecks >= 0.72) {
        const box = {
          x: x / width,
          y: y / height,
          width: side / width,
          height: side / height,
        };
        if (!overlapsExisting(box, results)) {
          results.push({
            id: `det-cb-p${pageNumber}-${cbIdx}`,
            pageNumber,
            fieldType: 'checkbox',
            name: `detected_check_${pageNumber}_${cbIdx}`,
            defaultValue: '',
            checked: false,
            options: [],
            box,
            detected: true,
          });
          cbIdx += 1;
        }
      }
      if (cbIdx > 12) break;
    }
    if (cbIdx > 12) break;
  }

  return results;
}
