import type { ArabicNormalizationOptions, PhoneCountryConfig } from './csvCleanerTypes.ts';

export const SUPPORTED_PHONE_COUNTRIES: PhoneCountryConfig[] = [
  { countryCode: 'SA', dialCode: '+966', nameAr: 'المملكة العربية السعودية', nameEn: 'Saudi Arabia', nationalLength: [9], trunkPrefix: '0' },
  { countryCode: 'EG', dialCode: '+20', nameAr: 'مصر', nameEn: 'Egypt', nationalLength: [10], trunkPrefix: '0' },
  { countryCode: 'AE', dialCode: '+971', nameAr: 'الإمارات العربية المتحدة', nameEn: 'United Arab Emirates', nationalLength: [9], trunkPrefix: '0' },
  { countryCode: 'KW', dialCode: '+965', nameAr: 'الكويت', nameEn: 'Kuwait', nationalLength: [8], trunkPrefix: '' },
  { countryCode: 'QA', dialCode: '+974', nameAr: 'قطر', nameEn: 'Qatar', nationalLength: [8], trunkPrefix: '' },
  { countryCode: 'BH', dialCode: '+973', nameAr: 'البحرين', nameEn: 'Bahrain', nationalLength: [8], trunkPrefix: '' },
  { countryCode: 'OM', dialCode: '+968', nameAr: 'عُمان', nameEn: 'Oman', nationalLength: [8], trunkPrefix: '' },
  { countryCode: 'JO', dialCode: '+962', nameAr: 'الأردن', nameEn: 'Jordan', nationalLength: [9], trunkPrefix: '0' },
  { countryCode: 'IQ', dialCode: '+964', nameAr: 'العراق', nameEn: 'Iraq', nationalLength: [10], trunkPrefix: '0' },
  { countryCode: 'US', dialCode: '+1', nameAr: 'الولايات المتحدة / كندا', nameEn: 'USA / Canada', nationalLength: [10], trunkPrefix: '1' },
  { countryCode: 'GB', dialCode: '+44', nameAr: 'المملكة المتحدة', nameEn: 'United Kingdom', nationalLength: [10], trunkPrefix: '0' },
  { countryCode: 'TR', dialCode: '+90', nameAr: 'تركيا', nameEn: 'Turkey', nationalLength: [10], trunkPrefix: '0' },
];

const ARABIC_INDIC_MAP: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

/** Convert Eastern Arabic-Indic digits to Western 0-9 digits */
export function normalizeArabicDigits(text: string): string {
  if (!text) return '';
  return text.replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_INDIC_MAP[ch] ?? ch);
}

/** Removes Arabic diacritics / tashkeel */
export function stripTashkeel(text: string): string {
  if (!text) return '';
  return text.replace(/[\u064B-\u065F\u0670]/g, '');
}

/** Removes Arabic tatweel / kashida */
export function stripTatweel(text: string): string {
  if (!text) return '';
  return text.replace(/\u0640/g, '');
}

/** Unifies alef variations (أ, إ, آ, ٱ) into standard alef (ا) */
export function unifyAlefHamza(text: string): string {
  if (!text) return '';
  return text.replace(/[أإآٱ]/g, 'ا');
}

/** Unifies ya and alif maqsura (ى -> ي) */
export function unifyYaAlifMaqsura(text: string): string {
  if (!text) return '';
  return text.replace(/ى/g, 'ي');
}

/** Unifies ta marbuta and ha (ة -> ه) */
export function unifyTaMarbutaHa(text: string): string {
  if (!text) return '';
  return text.replace(/ة/g, 'ه');
}

export const DEFAULT_ARABIC_NORM_OPTIONS: ArabicNormalizationOptions = {
  removeTashkeel: true,
  removeTatweel: true,
  unifyAlefHamza: true,
  unifyYaAlifMaqsura: true,
  unifyTaMarbutaHa: true,
  normalizeArabicDigits: true,
};

/** Normalizes Arabic text according to specified options */
export function normalizeArabicText(
  text: string,
  options: Partial<ArabicNormalizationOptions> = {}
): string {
  if (!text) return '';
  const opts = { ...DEFAULT_ARABIC_NORM_OPTIONS, ...options };
  let res = text;

  if (opts.normalizeArabicDigits) res = normalizeArabicDigits(res);
  if (opts.removeTashkeel) res = stripTashkeel(res);
  if (opts.removeTatweel) res = stripTatweel(res);
  if (opts.unifyAlefHamza) res = unifyAlefHamza(res);
  if (opts.unifyYaAlifMaqsura) res = unifyYaAlifMaqsura(res);
  if (opts.unifyTaMarbutaHa) res = unifyTaMarbutaHa(res);

  return res;
}

/** Normalizes phone numbers to standard E.164 format (+XXXXXXXXXXX) */
export function normalizePhoneNumberE164(
  rawPhone: string,
  defaultCountryCode = 'SA'
): string {
  if (!rawPhone) return '';
  let cleaned = normalizeArabicDigits(rawPhone).trim();

  // Strip common punctuation like spaces, brackets, hyphens
  cleaned = cleaned.replace(/[\s\(\)\-\.\/_]/g, '');

  if (cleaned.startsWith('00')) {
    cleaned = '+' + cleaned.slice(2);
  }

  // If already starts with +, clean non-digits after +
  if (cleaned.startsWith('+')) {
    return '+' + cleaned.slice(1).replace(/\D/g, '');
  }

  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return '';

  const country = SUPPORTED_PHONE_COUNTRIES.find(
    (c) => c.countryCode.toUpperCase() === defaultCountryCode.toUpperCase()
  ) ?? SUPPORTED_PHONE_COUNTRIES[0];

  const dialDigits = country.dialCode.replace(/\D/g, '');

  // Check if digits already begin with dial digits (e.g. 966501234567)
  if (digits.startsWith(dialDigits)) {
    return '+' + digits;
  }

  // If starts with domestic trunk 0 (e.g. 0501234567 in SA -> +966501234567)
  if (country.trunkPrefix && digits.startsWith(country.trunkPrefix)) {
    return country.dialCode + digits.slice(country.trunkPrefix.length);
  }

  return country.dialCode + digits;
}

const EGYPT_GOVERNORATES: Record<string, string> = {
  '01': 'Cairo',
  '02': 'Alexandria',
  '03': 'Port Said',
  '04': 'Suez',
  '11': 'Damietta',
  '12': 'Dakahlia',
  '13': 'Sharkia',
  '14': 'Qalyubia',
  '15': 'Kafr El Sheikh',
  '16': 'Gharbia',
  '17': 'Monufia',
  '18': 'Beheira',
  '19': 'Ismailia',
  '21': 'Giza',
  '22': 'Beni Suef',
  '23': 'Fayoum',
  '24': 'Minya',
  '25': 'Assiut',
  '26': 'Sohag',
  '27': 'Qena',
  '28': 'Aswan',
  '29': 'Luxor',
  '31': 'Red Sea',
  '32': 'New Valley',
  '33': 'Matrouh',
  '34': 'North Sinai',
  '35': 'South Sinai',
  '88': 'Foreign born',
};

/** Validates an Egyptian 14-digit National ID with strict DOB & governorate verification */
export function validateEgyptianNationalId(idInput: string): {
  valid: boolean;
  birthDate?: string;
  governorate?: string;
  gender?: 'male' | 'female';
  reason?: string;
} {
  const digits = normalizeArabicDigits(idInput).replace(/\D/g, '');
  if (digits.length !== 14) {
    return { valid: false, reason: 'Must be exactly 14 digits' };
  }

  const centuryDigit = Number.parseInt(digits[0], 10);
  if (centuryDigit !== 2 && centuryDigit !== 3) {
    return { valid: false, reason: 'Invalid century code' };
  }

  const century = centuryDigit === 2 ? 1900 : 2000;
  const year = century + Number.parseInt(digits.slice(1, 3), 10);
  const month = Number.parseInt(digits.slice(3, 5), 10);
  const day = Number.parseInt(digits.slice(5, 7), 10);

  if (month < 1 || month > 12) {
    return { valid: false, reason: 'Invalid birth month' };
  }

  const maxDay = new Date(year, month, 0).getDate();
  if (day < 1 || day > maxDay) {
    return { valid: false, reason: 'Invalid birth day' };
  }

  const govCode = digits.slice(7, 9);
  const governorate = EGYPT_GOVERNORATES[govCode];
  if (!governorate) {
    return { valid: false, reason: 'Invalid governorate code' };
  }

  const genderDigit = Number.parseInt(digits[12], 10);
  const gender = genderDigit % 2 === 1 ? 'male' : 'female';
  const birthDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {
    valid: true,
    birthDate,
    governorate,
    gender,
  };
}

/** Validates Saudi National ID (10 digits starting with 1) or Iqama (starting with 2) via Luhn */
export function validateSaudiNationalId(idInput: string): boolean {
  const digits = normalizeArabicDigits(idInput).replace(/\D/g, '');
  if (digits.length !== 10) return false;
  const first = digits[0];
  if (first !== '1' && first !== '2') return false;

  let sum = 0;
  for (let i = 0; i < 10; i++) {
    let digit = Number.parseInt(digits[i], 10);
    if (i % 2 === 0) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

/** Validates UAE Emirates ID (15 digits beginning with 784) */
export function validateUaeEmiratesId(idInput: string): boolean {
  const digits = normalizeArabicDigits(idInput).replace(/\D/g, '');
  if (digits.length !== 15) return false;
  return digits.startsWith('784');
}

/** Validates international IBAN via ISO 7064 Mod 97-10 */
export function validateIban(ibanInput: string): boolean {
  const cleaned = ibanInput.replace(/[\s\-]/g, '').toUpperCase();
  if (cleaned.length < 15 || cleaned.length > 34) return false;
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]+$/.test(cleaned)) return false;

  // Move first 4 characters to end
  const rearranged = cleaned.slice(4) + cleaned.slice(0, 4);

  // Convert letters to digits (A=10, B=11, ..., Z=35)
  let numericStr = '';
  for (const ch of rearranged) {
    const code = ch.charCodeAt(0);
    if (code >= 65 && code <= 90) {
      numericStr += String(code - 55);
    } else {
      numericStr += ch;
    }
  }

  // Compute modulo 97 in chunks of 7 digits to prevent float overflow
  let remainder = 0;
  for (let i = 0; i < numericStr.length; i += 7) {
    const chunk = String(remainder) + numericStr.slice(i, i + 7);
    remainder = Number.parseInt(chunk, 10) % 97;
  }

  return remainder === 1;
}

/** Email validator conforming to RFC 5322 subset */
export function validateEmail(emailInput: string): boolean {
  if (!emailInput) return false;
  const re = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  return re.test(emailInput.trim());
}

/** URL validator */
export function validateUrl(urlInput: string): boolean {
  if (!urlInput) return false;
  try {
    const u = new URL(urlInput.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Attempts to parse multiple common date formats into Date */
export function parseFlexibleDate(dateInput: string): Date | null {
  if (!dateInput) return null;
  const trimmed = dateInput.trim();
  if (!trimmed) return null;

  // 1. ISO 8601 YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (isoMatch) {
    const y = Number.parseInt(isoMatch[1], 10);
    const m = Number.parseInt(isoMatch[2], 10) - 1;
    const d = Number.parseInt(isoMatch[3], 10);
    const date = new Date(y, m, d);
    if (date.getFullYear() === y && date.getMonth() === m && date.getDate() === d) {
      return date;
    }
  }

  // 2. DD/MM/YYYY or MM/DD/YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (dmyMatch) {
    const p1 = Number.parseInt(dmyMatch[1], 10);
    const p2 = Number.parseInt(dmyMatch[2], 10);
    const y = Number.parseInt(dmyMatch[3], 10);

    // Assume DD/MM/YYYY first if p1 <= 31 and p2 <= 12
    if (p2 <= 12 && p1 <= 31) {
      const date = new Date(y, p2 - 1, p1);
      if (date.getFullYear() === y && date.getMonth() === p2 - 1 && date.getDate() === p1) {
        return date;
      }
    }
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
