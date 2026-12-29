import type { PassportPresetId } from './passportPhotoEngine.ts';

/**
 * Safely read a URL query parameter without throwing in SSR or non-browser contexts.
 */
export function readUrlQueryParam(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const val = params.get(key);
    return val ? val.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Update URL query parameters in-place using history.replaceState so users can
 * share exact tool configurations without full page reloads or scroll jumps.
 */
export function setUrlQueryParams(updates: Record<string, string | null | undefined>): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    let changed = false;
    for (const [k, v] of Object.entries(updates)) {
      if (v === null || v === undefined || v === '') {
        if (url.searchParams.has(k)) {
          url.searchParams.delete(k);
          changed = true;
        }
      } else if (url.searchParams.get(k) !== v) {
        url.searchParams.set(k, v);
        changed = true;
      }
    }
    if (changed) {
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }
  } catch {
    // Ignore history API errors inside restricted sandboxed iframes
  }
}

/**
 * Build a clean shareable recipe URL preserving origin, pathname, and target query params.
 */
export function buildPresetShareUrl(params: Record<string, string | null | undefined>): string {
  if (typeof window === 'undefined') return '';
  try {
    const url = new URL(window.location.href);
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== null && v !== undefined && v !== '') {
        next.set(k, v);
      }
    }
    const qs = next.toString();
    return `${url.origin}${url.pathname}${qs ? `?${qs}` : ''}`;
  } catch {
    return '';
  }
}

/**
 * Parse a KB preset query parameter like `?preset=100kb`, `?target=50`, or `?kb=200`.
 */
export function parseTargetKbFromUrl(): number | null {
  const raw = readUrlQueryParam('preset') ?? readUrlQueryParam('target') ?? readUrlQueryParam('kb');
  if (!raw) return null;
  const match = raw.toLowerCase().match(/^(\d+(?:\.\d+)?)\s*(kb)?$/);
  if (!match) return null;
  const value = Math.round(Number(match[1]));
  if (!Number.isFinite(value) || value < 5 || value > 20000) return null;
  return value;
}

/**
 * Friendly country slugs for shareable Passport Photo recipe links (e.g., `?country=saudi`).
 */
export const COUNTRY_TO_PRESET_ID: Record<string, PassportPresetId> = {
  egypt: 'egypt-4x6',
  eg: 'egypt-4x6',
  'egypt-4x6': 'egypt-4x6',
  saudi: 'saudi-4x6',
  ksa: 'saudi-4x6',
  'saudi-4x6': 'saudi-4x6',
  absher: 'saudi-absher',
  'saudi-absher': 'saudi-absher',
  uae: 'uae-43x55',
  emirates: 'uae-43x55',
  'uae-43x55': 'uae-43x55',
  'uae-id': 'uae-id',
  iraq: 'iraq-35x45',
  iq: 'iraq-35x45',
  'iraq-35x45': 'iraq-35x45',
  schengen: 'saudi-eu',
  eu: 'saudi-eu',
  europe: 'saudi-eu',
  'saudi-eu': 'saudi-eu',
  us: 'us-visa',
  usa: 'us-visa',
  'us-visa': 'us-visa',
  uk: 'uk-passport',
  'uk-passport': 'uk-passport',
  canada: 'canada-visa',
  ca: 'canada-visa',
  'canada-visa': 'canada-visa',
  cv: 'cv-square',
  'cv-square': 'cv-square',
};

export const PRESET_ID_TO_COUNTRY_SLUG: Record<PassportPresetId, string> = {
  'egypt-4x6': 'egypt',
  'saudi-4x6': 'saudi',
  'saudi-absher': 'absher',
  'uae-43x55': 'uae',
  'uae-id': 'uae-id',
  'iraq-35x45': 'iraq',
  'saudi-eu': 'schengen',
  'us-visa': 'us',
  'uk-passport': 'uk',
  'canada-visa': 'canada',
  'cv-square': 'cv',
};

export function parsePassportRecipeFromUrl(): { presetId: PassportPresetId | null; whiteBg: boolean } {
  const raw = (readUrlQueryParam('country') ?? readUrlQueryParam('preset') ?? '').toLowerCase();
  const presetId = raw ? (COUNTRY_TO_PRESET_ID[raw] ?? null) : null;
  const bg = (readUrlQueryParam('bg') ?? '').toLowerCase();
  const whiteBg = bg === 'white' || bg === 'ffffff' || bg === '1' || bg === 'true';
  return { presetId, whiteBg };
}
