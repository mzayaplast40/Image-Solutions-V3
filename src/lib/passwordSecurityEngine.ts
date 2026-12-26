import {
  analyzePasswordStrength,
  cryptoRandomInt,
  formatCrackDurationAr,
  formatCrackDurationEn,
  PASSPHRASE_WORDS,
  SIMILAR_CHARS,
  type PasswordStrengthReport,
} from './passwordEngine.ts';

export type SecurityGenMode = 'password' | 'passphrase' | 'pin';
export type PassphraseCase = 'lower' | 'title' | 'upper';

export interface AdvancedPasswordOptions {
  length: number; // 8..128
  includeUppercase: boolean;
  includeLowercase: boolean;
  includeNumbers: boolean;
  includeSymbols: boolean;
  customSymbols: string;
  excludeSimilar: boolean;
  avoidAmbiguousSymbols: boolean;
}

export interface AdvancedPassphraseOptions {
  wordCount: number; // 4..10
  separator: string;
  wordCase: PassphraseCase;
  includeNumber: boolean;
  includeSymbol: boolean;
}

export interface PinOptions {
  length: number; // 4..12
  avoidSequential: boolean;
}

export interface CompositionBreakdown {
  length: number;
  uppercase: number;
  lowercase: number;
  digits: number;
  symbols: number;
  other: number;
  uniqueChars: number;
  shannonBitsPerChar: number;
  shannonTotalBits: number;
}

export interface PatternFinding {
  id: string;
  severity: 'warn' | 'info';
  labelAr: string;
  labelEn: string;
}

export interface CrackScenario {
  id: 'online' | 'offline-gpu' | 'cluster';
  rateLabel: string;
  titleAr: string;
  titleEn: string;
  seconds: number;
  timeAr: string;
  timeEn: string;
}

export interface DeepPasswordAnalysis extends PasswordStrengthReport {
  composition: CompositionBreakdown;
  findings: PatternFinding[];
  scenarios: CrackScenario[];
}

export interface LocalHashBundle {
  sha1: string;
  sha256: string;
  sha512: string;
  saltHex: string;
  saltedSha256: string;
}

const DEFAULT_SYMBOLS = '!@#$%^&*()-_=+[]{}';
const SAFE_SYMBOLS = '!@#$%^&*';
const KEYBOARD_WALKS = [
  'qwerty', 'qwert', 'asdfg', 'asdf', 'zxcvb', 'zxcv', '12345', '23456',
  '34567', '45678', '56789', '09876', '98765', '87654', 'poiuy', 'lkjhg',
];

function stripSimilarChars(str: string): string {
  return Array.from(str)
    .filter((ch) => !SIMILAR_CHARS.has(ch))
    .join('');
}

function shuffleSecure<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = cryptoRandomInt(i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function generateAdvancedPassword(opts: AdvancedPasswordOptions): string {
  const length = Math.max(8, Math.min(128, Math.round(opts.length)));
  const filter = opts.excludeSimilar ? stripSimilarChars : (s: string) => s;
  const groups: string[] = [];

  if (opts.includeUppercase) groups.push(filter('ABCDEFGHIJKLMNOPQRSTUVWXYZ'));
  if (opts.includeLowercase) groups.push(filter('abcdefghijklmnopqrstuvwxyz'));
  if (opts.includeNumbers) groups.push(filter('0123456789'));
  if (opts.includeSymbols) {
    const rawSym = opts.avoidAmbiguousSymbols
      ? SAFE_SYMBOLS
      : (opts.customSymbols.trim() || DEFAULT_SYMBOLS);
    const cleanedSym = Array.from(new Set(Array.from(rawSym))).join('');
    if (cleanedSym.length > 0) groups.push(cleanedSym);
  }

  const activeGroups = groups.filter((g) => g.length > 0);
  if (activeGroups.length === 0) {
    throw new Error('Select at least one character set');
  }

  const combined = activeGroups.join('');
  const chars: string[] = [];

  for (const g of activeGroups) {
    if (chars.length < length) {
      chars.push(g[cryptoRandomInt(g.length)]);
    }
  }
  while (chars.length < length) {
    chars.push(combined[cryptoRandomInt(combined.length)]);
  }
  return shuffleSecure(chars).join('');
}

export function generateAdvancedPassphrase(opts: AdvancedPassphraseOptions): string {
  const count = Math.max(4, Math.min(10, Math.round(opts.wordCount)));
  const words: string[] = [];

  for (let i = 0; i < count; i += 1) {
    let w = PASSPHRASE_WORDS[cryptoRandomInt(PASSPHRASE_WORDS.length)];
    if (opts.wordCase === 'title') w = w.charAt(0).toUpperCase() + w.slice(1);
    else if (opts.wordCase === 'upper') w = w.toUpperCase();
    words.push(w);
  }

  if (opts.includeNumber) {
    words.push(String(cryptoRandomInt(900) + 100));
  }
  const joined = words.join(opts.separator);
  if (opts.includeSymbol) {
    const sym = SAFE_SYMBOLS[cryptoRandomInt(SAFE_SYMBOLS.length)];
    return `${joined}${sym}`;
  }
  return joined;
}

export function generateCryptoPin(opts: PinOptions): string {
  const length = Math.max(4, Math.min(12, Math.round(opts.length)));
  const digits: string[] = [];
  let safety = 0;
  while (digits.length < length && safety < 200) {
    safety += 1;
    const d = String(cryptoRandomInt(10));
    if (opts.avoidSequential && digits.length > 0) {
      const prev = Number(digits[digits.length - 1]);
      const curr = Number(d);
      if (curr === prev || Math.abs(curr - prev) === 1) continue;
    }
    digits.push(d);
  }
  while (digits.length < length) digits.push(String(cryptoRandomInt(10)));
  return digits.join('');
}

export function generateSecurityBatch(
  count: number,
  mode: SecurityGenMode,
  pwOpts: AdvancedPasswordOptions,
  ppOpts: AdvancedPassphraseOptions,
  pinOpts: PinOptions
): string[] {
  const safeCount = Math.max(1, Math.min(20, Math.round(count)));
  const out: string[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    if (mode === 'passphrase') out.push(generateAdvancedPassphrase(ppOpts));
    else if (mode === 'pin') out.push(generateCryptoPin(pinOpts));
    else out.push(generateAdvancedPassword(pwOpts));
  }
  return out;
}

export function computeComposition(password: string): CompositionBreakdown {
  let uppercase = 0;
  let lowercase = 0;
  let digits = 0;
  let symbols = 0;
  let other = 0;
  const freq = new Map<string, number>();

  for (const ch of Array.from(password)) {
    freq.set(ch, (freq.get(ch) ?? 0) + 1);
    if (/[A-Z]/.test(ch)) uppercase += 1;
    else if (/[a-z]/.test(ch)) lowercase += 1;
    else if (/[0-9]/.test(ch)) digits += 1;
    else if (/[\x21-\x2F\x3A-\x40\x5B-\x60\x7B-\x7E]/.test(ch)) symbols += 1;
    else other += 1;
  }

  const len = Array.from(password).length;
  let shannon = 0;
  if (len > 0) {
    for (const count of freq.values()) {
      const p = count / len;
      shannon -= p * Math.log2(p);
    }
  }
  return {
    length: len,
    uppercase,
    lowercase,
    digits,
    symbols,
    other,
    uniqueChars: freq.size,
    shannonBitsPerChar: Math.round(shannon * 100) / 100,
    shannonTotalBits: Math.round(shannon * len * 10) / 10,
  };
}

function secondsForRate(entropyBits: number, guessesPerSecond: number): number {
  if (entropyBits <= 0) return 0;
  if (entropyBits > 130) return Number.POSITIVE_INFINITY;
  return Math.pow(2, Math.max(0, entropyBits - 1)) / guessesPerSecond;
}

export function analyzePasswordDeep(password: string): DeepPasswordAnalysis {
  const base = analyzePasswordStrength(password);
  const composition = computeComposition(password);
  const findings: PatternFinding[] = [];
  const lower = password.toLowerCase();

  if (password) {
    const walkHit = KEYBOARD_WALKS.find((w) => lower.includes(w));
    if (walkHit) {
      findings.push({
        id: 'walk',
        severity: 'warn',
        labelAr: `تم رصد تسلسل لوحة مفاتيح شائع: "${walkHit}"`,
        labelEn: `Common keyboard sequence detected: "${walkHit}"`,
      });
    }
    if (/(?:19[5-9]\d|20[0-3]\d)/.test(password)) {
      findings.push({
        id: 'year',
        severity: 'warn',
        labelAr: 'تحتوي على سنة محتملة (مثل 1995 أو 2026) يسهل تخمينها.',
        labelEn: 'Contains a likely calendar year (e.g. 1995 or 2026).',
      });
    }
    if (/(.)\1{2,}/.test(password)) {
      findings.push({
        id: 'repeat',
        severity: 'warn',
        labelAr: 'يوجد تكرار متتالٍ لنفس الحرف (3 مرات أو أكثر).',
        labelEn: 'Contains 3+ repeated consecutive characters.',
      });
    }
    if (composition.uniqueChars <= Math.max(2, Math.floor(composition.length * 0.45)) && composition.length >= 8) {
      findings.push({
        id: 'diversity',
        severity: 'warn',
        labelAr: 'تنوع الأحرف الفريدة منخفض مقارنة بطول كلمة المرور.',
        labelEn: 'Low unique character diversity relative to password length.',
      });
    }
    if (composition.length >= 16 && findings.length === 0) {
      findings.push({
        id: 'solid',
        severity: 'info',
        labelAr: 'لا توجد أنماط ضعيفة معروفة — طول ممتاز وتوزيع عشوائي جيد.',
        labelEn: 'No weak patterns detected — strong length and random distribution.',
      });
    }
  }

  const scenarios: CrackScenario[] = [
    {
      id: 'online',
      rateLabel: '100 / sec',
      titleAr: 'هجوم إلكتروني مقيد (Online)',
      titleEn: 'Online Throttled Attack',
      seconds: secondsForRate(base.entropyBits, 100),
      timeAr: formatCrackDurationAr(secondsForRate(base.entropyBits, 100)),
      timeEn: formatCrackDurationEn(secondsForRate(base.entropyBits, 100)),
    },
    {
      id: 'offline-gpu',
      rateLabel: '10¹⁰ / sec',
      titleAr: 'هجوم محلي ببطاقة GPU سريعة',
      titleEn: 'Fast Offline GPU Rig',
      seconds: secondsForRate(base.entropyBits, 1e10),
      timeAr: formatCrackDurationAr(secondsForRate(base.entropyBits, 1e10)),
      timeEn: formatCrackDurationEn(secondsForRate(base.entropyBits, 1e10)),
    },
    {
      id: 'cluster',
      rateLabel: '10¹² / sec',
      titleAr: 'عنقود GPU ضخم (Massive Rig)',
      titleEn: 'Massive GPU Cluster',
      seconds: secondsForRate(base.entropyBits, 1e12),
      timeAr: formatCrackDurationAr(secondsForRate(base.entropyBits, 1e12)),
      timeEn: formatCrackDurationEn(secondsForRate(base.entropyBits, 1e12)),
    },
  ];

  return {
    ...base,
    composition,
    findings,
    scenarios,
  };
}

function bufferToHex(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function generateRandomSaltHex(byteLen = 16): string {
  const bytes = new Uint8Array(byteLen);
  globalThis.crypto.getRandomValues(bytes);
  return bufferToHex(bytes.buffer);
}

export async function computeLocalHashes(text: string, saltHex?: string): Promise<LocalHashBundle> {
  const enc = new TextEncoder();
  const data = enc.encode(text);
  const salt = saltHex || generateRandomSaltHex(16);
  const saltedData = enc.encode(`${salt}:${text}`);

  const [h1, h256, h512, hSalted] = await Promise.all([
    globalThis.crypto.subtle.digest('SHA-1', data),
    globalThis.crypto.subtle.digest('SHA-256', data),
    globalThis.crypto.subtle.digest('SHA-512', data),
    globalThis.crypto.subtle.digest('SHA-256', saltedData),
  ]);

  return {
    sha1: bufferToHex(h1),
    sha256: bufferToHex(h256),
    sha512: bufferToHex(h512),
    saltHex: salt,
    saltedSha256: bufferToHex(hSalted),
  };
}
