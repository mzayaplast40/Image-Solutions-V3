export type SignatureTemplateId =
  | 'executive'
  | 'accent-bar'
  | 'minimal'
  | 'card-header'
  | 'compact-badge';

export type AvatarShape = 'circle' | 'rounded' | 'square';
export type SignatureDirection = 'auto' | 'rtl' | 'ltr';

export interface EmailSignatureSocials {
  linkedin: string;
  x: string;
  instagram: string;
  whatsapp: string;
  youtube: string;
  github: string;
  facebook: string;
}

export interface EmailSignatureState {
  templateId: SignatureTemplateId;
  direction: SignatureDirection;
  fullName: string;
  jobTitle: string;
  company: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  avatarUrl: string; // HTTPS URL or compact Data URI
  avatarShape: AvatarShape;
  accentColor: string;
  fontFamily: string;
  ctaLabel: string;
  ctaUrl: string;
  disclaimer: string;
  socials: EmailSignatureSocials;
}

export const SIGNATURE_TEMPLATES: Array<{
  id: SignatureTemplateId;
  labelAr: string;
  labelEn: string;
}> = [
  { id: 'executive', labelAr: 'تنفيذي مقسّم', labelEn: 'Executive Split' },
  { id: 'accent-bar', labelAr: 'شريط جانبي بارز', labelEn: 'Accent Bar' },
  { id: 'minimal', labelAr: 'بسيط أنيق', labelEn: 'Clean Minimal' },
  { id: 'card-header', labelAr: 'بطاقة برأس ملون', labelEn: 'Card Header' },
  { id: 'compact-badge', labelAr: 'مضغوط للردود', labelEn: 'Compact Reply' },
];

export const EMAIL_SAFE_FONTS = [
  { id: 'tahoma', label: 'Tahoma / Cairo', value: 'Tahoma, Arial, sans-serif' },
  { id: 'arial', label: 'Arial Clean', value: 'Arial, Helvetica, sans-serif' },
  { id: 'segoe', label: 'Segoe UI (Outlook)', value: '"Segoe UI", Arial, sans-serif' },
  { id: 'verdana', label: 'Verdana Wide', value: 'Verdana, Geneva, sans-serif' },
  { id: 'georgia', label: 'Georgia Serif', value: 'Georgia, "Times New Roman", serif' },
];

const SOCIAL_META: Array<{
  key: keyof EmailSignatureSocials;
  label: string;
  color: string;
  prefix: string;
}> = [
  { key: 'linkedin', label: 'in', color: '#0a66c2', prefix: 'https://linkedin.com/in/' },
  { key: 'x', label: '𝕏', color: '#111827', prefix: 'https://x.com/' },
  { key: 'instagram', label: 'IG', color: '#e1306c', prefix: 'https://instagram.com/' },
  { key: 'whatsapp', label: 'WA', color: '#16a34a', prefix: 'https://wa.me/' },
  { key: 'youtube', label: 'YT', color: '#dc2626', prefix: 'https://youtube.com/' },
  { key: 'github', label: 'GH', color: '#24292f', prefix: 'https://github.com/' },
  { key: 'facebook', label: 'f', color: '#1877f2', prefix: 'https://facebook.com/' },
];

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeUrl(raw: string, fallbackPrefix = 'https://'): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(https?:|mailto:|tel:)/i.test(trimmed)) return trimmed;
  if (fallbackPrefix === 'https://wa.me/') {
    const digits = trimmed.replace(/[^\d]/g, '');
    return digits ? `https://wa.me/${digits}` : '';
  }
  return `${fallbackPrefix}${trimmed.replace(/^@/, '')}`;
}

export function isSignatureRtl(state: EmailSignatureState): boolean {
  if (state.direction === 'rtl') return true;
  if (state.direction === 'ltr') return false;
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(
    `${state.fullName} ${state.jobTitle} ${state.company} ${state.address}`
  );
}

function avatarRadius(shape: AvatarShape): string {
  if (shape === 'circle') return '50%';
  if (shape === 'rounded') return '12px';
  return '0px';
}

function buildSocialRowHtml(state: EmailSignatureState, align: 'left' | 'right'): string {
  const items = SOCIAL_META.filter((m) => state.socials[m.key].trim().length > 0);
  if (items.length === 0) return '';

  const cells = items
    .map((m) => {
      const href = esc(normalizeUrl(state.socials[m.key], m.prefix));
      return `<td style="padding:0 5px 0 0;"><a href="${href}" target="_blank" rel="noopener noreferrer" style="display:inline-block;width:24px;height:24px;line-height:24px;text-align:center;border-radius:6px;background-color:${m.color};color:#ffffff;font-size:11px;font-weight:700;font-family:Arial,sans-serif;text-decoration:none;">${m.label}</a></td>`;
    })
    .join('');

  return `<table cellpadding="0" cellspacing="0" border="0" style="margin-top:8px;${align === 'right' ? 'margin-left:auto;' : ''}"><tr>${cells}</tr></table>`;
}

function buildContactLinesHtml(state: EmailSignatureState, rtl: boolean): string {
  const parts: string[] = [];
  const labelStyle = `color:${state.accentColor};font-weight:700;`;
  const linkStyle = 'color:#334155;text-decoration:none;';
  const sep = `<span style="color:#cbd5e1;padding:0 6px;">|</span>`;

  const row1: string[] = [];
  if (state.phone.trim()) {
    row1.push(
      `<a href="tel:${esc(state.phone.replace(/[^\d+]/g, ''))}" style="${linkStyle}"><span style="${labelStyle}">T:</span> <span dir="ltr">${esc(state.phone.trim())}</span></a>`
    );
  }
  if (state.email.trim()) {
    row1.push(
      `<a href="mailto:${esc(state.email.trim())}" style="${linkStyle}"><span style="${labelStyle}">E:</span> ${esc(state.email.trim())}</a>`
    );
  }
  if (row1.length > 0) parts.push(`<div style="margin:2px 0;">${row1.join(sep)}</div>`);

  const row2: string[] = [];
  if (state.website.trim()) {
    const cleanWeb = state.website.trim().replace(/^https?:\/\//i, '').replace(/\/$/, '');
    const href = esc(normalizeUrl(state.website));
    row2.push(
      `<a href="${href}" target="_blank" rel="noopener noreferrer" style="color:${state.accentColor};text-decoration:none;font-weight:600;">${esc(cleanWeb)}</a>`
    );
  }
  if (state.address.trim()) {
    row2.push(`<span style="color:#64748b;">${esc(state.address.trim())}</span>`);
  }
  if (row2.length > 0) parts.push(`<div style="margin:2px 0;">${row2.join(sep)}</div>`);

  return `<div style="font-size:12px;line-height:1.6;color:#334155;text-align:${rtl ? 'right' : 'left'};margin-top:6px;">${parts.join('')}</div>`;
}

function buildCtaHtml(state: EmailSignatureState): string {
  if (!state.ctaLabel.trim() || !state.ctaUrl.trim()) return '';
  const href = esc(normalizeUrl(state.ctaUrl));
  return `<div style="margin-top:10px;"><a href="${href}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:6px 14px;border-radius:6px;background-color:${esc(state.accentColor)};color:#ffffff;font-size:12px;font-weight:700;text-decoration:none;font-family:${esc(state.fontFamily)};">${esc(state.ctaLabel.trim())}</a></div>`;
}

function buildDisclaimerHtml(state: EmailSignatureState, rtl: boolean): string {
  if (!state.disclaimer.trim()) return '';
  return `<div style="margin-top:10px;padding-top:8px;border-top:1px solid #e2e8f0;font-size:10px;line-height:1.5;color:#94a3b8;max-width:520px;text-align:${rtl ? 'right' : 'left'};">${esc(state.disclaimer.trim())}</div>`;
}

function buildAvatarImgHtml(state: EmailSignatureState, size: number): string {
  if (!state.avatarUrl.trim()) return '';
  return `<img src="${esc(state.avatarUrl.trim())}" alt="${esc(state.fullName.trim() || 'Avatar')}" width="${size}" height="${size}" style="display:block;width:${size}px;height:${size}px;object-fit:cover;border-radius:${avatarRadius(state.avatarShape)};border:2px solid ${esc(state.accentColor)};" />`;
}

export function buildEmailSignatureHtml(state: EmailSignatureState): string {
  const rtl = isSignatureRtl(state);
  const dir = rtl ? 'rtl' : 'ltr';
  const align: 'left' | 'right' = rtl ? 'right' : 'left';
  const accent = esc(state.accentColor);
  const font = esc(state.fontFamily);
  const name = esc(state.fullName.trim() || 'Your Name');
  const roleLine = [state.jobTitle.trim(), state.company.trim()]
    .filter(Boolean)
    .map(esc)
    .join(' · ');

  const contactHtml = buildContactLinesHtml(state, rtl);
  const socialsHtml = buildSocialRowHtml(state, align);
  const ctaHtml = buildCtaHtml(state);
  const disclaimerHtml = buildDisclaimerHtml(state, rtl);
  const hasAvatar = Boolean(state.avatarUrl.trim());

  let inner = '';

  if (state.templateId === 'executive') {
    const avatarCell = hasAvatar
      ? `<td valign="top" style="padding-${rtl ? 'left' : 'right'}:14px;">${buildAvatarImgHtml(state, 78)}</td>`
      : '';
    inner = `
<table cellpadding="0" cellspacing="0" border="0" dir="${dir}" style="font-family:${font};color:#0f172a;border-collapse:collapse;">
  <tr>
    ${avatarCell}
    <td valign="top" style="border-${rtl ? 'right' : 'left'}:3px solid ${accent};padding-${rtl ? 'right' : 'left'}:14px;">
      <div style="font-size:17px;font-weight:700;color:#0f172a;line-height:1.3;">${name}</div>
      ${roleLine ? `<div style="font-size:13px;font-weight:600;color:${accent};margin-top:2px;">${roleLine}</div>` : ''}
      ${contactHtml}
      ${socialsHtml}
      ${ctaHtml}
    </td>
  </tr>
</table>
${disclaimerHtml}`.trim();
  } else if (state.templateId === 'accent-bar') {
    const avatarCell = hasAvatar
      ? `<td valign="top" style="padding-${rtl ? 'right' : 'left'}:14px;">${buildAvatarImgHtml(state, 68)}</td>`
      : '';
    inner = `
<table cellpadding="0" cellspacing="0" border="0" dir="${dir}" style="font-family:${font};color:#0f172a;border-collapse:collapse;border-${rtl ? 'right' : 'left'}:5px solid ${accent};padding:4px 0;">
  <tr>
    <td valign="top" style="padding-${rtl ? 'right' : 'left'}:14px;">
      <div style="font-size:18px;font-weight:800;color:#0f172a;line-height:1.25;">${name}</div>
      ${roleLine ? `<div style="font-size:13px;color:#475569;margin-top:2px;">${roleLine}</div>` : ''}
      ${contactHtml}
      ${socialsHtml}
      ${ctaHtml}
    </td>
    ${avatarCell}
  </tr>
</table>
${disclaimerHtml}`.trim();
  } else if (state.templateId === 'minimal') {
    inner = `
<table cellpadding="0" cellspacing="0" border="0" dir="${dir}" style="font-family:${font};color:#0f172a;border-collapse:collapse;max-width:480px;">
  <tr>
    <td style="text-align:${align};">
      <div style="font-size:16px;font-weight:700;color:#0f172a;">${name}</div>
      ${roleLine ? `<div style="font-size:12px;color:#64748b;margin-top:2px;">${roleLine}</div>` : ''}
      <div style="height:2px;width:48px;background-color:${accent};margin:8px ${rtl ? '0 8px auto' : '0 8px 0'};"></div>
      ${contactHtml}
      ${socialsHtml}
      ${ctaHtml}
    </td>
  </tr>
</table>
${disclaimerHtml}`.trim();
  } else if (state.templateId === 'card-header') {
    const avatarCell = hasAvatar
      ? `<td valign="middle" width="60" style="padding-${rtl ? 'left' : 'right'}:12px;">${buildAvatarImgHtml(state, 54)}</td>`
      : '';
    inner = `
<table cellpadding="0" cellspacing="0" border="0" dir="${dir}" style="font-family:${font};border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;border-collapse:separate;max-width:460px;background-color:#ffffff;">
  <tr>
    <td style="background-color:${accent};padding:12px 16px;">
      <table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;">
        <tr>
          ${avatarCell}
          <td valign="middle" style="text-align:${align};">
            <div style="font-size:16px;font-weight:700;color:#ffffff;line-height:1.25;">${name}</div>
            ${roleLine ? `<div style="font-size:12px;color:rgba(255,255,255,0.9);margin-top:2px;">${roleLine}</div>` : ''}
          </td>
        </tr>
      </table>
    </td>
  </tr>
  <tr>
    <td style="padding:10px 16px 14px 16px;background-color:#ffffff;">
      ${contactHtml}
      ${socialsHtml}
      ${ctaHtml}
    </td>
  </tr>
</table>
${disclaimerHtml}`.trim();
  } else {
    // compact-badge
    const avatarCell = hasAvatar
      ? `<td valign="middle" style="padding-${rtl ? 'left' : 'right'}:10px;">${buildAvatarImgHtml(state, 44)}</td>`
      : '';
    inner = `
<table cellpadding="0" cellspacing="0" border="0" dir="${dir}" style="font-family:${font};color:#0f172a;border-collapse:collapse;">
  <tr>
    ${avatarCell}
    <td valign="middle" style="text-align:${align};">
      <div style="font-size:14px;font-weight:700;color:#0f172a;">${name}${roleLine ? ` <span style="color:#94a3b8;font-weight:400;">—</span> <span style="color:${accent};font-weight:600;font-size:12px;">${roleLine}</span>` : ''}</div>
      ${contactHtml}
      ${socialsHtml}
    </td>
  </tr>
</table>
${disclaimerHtml}`.trim();
  }

  return inner;
}

export function buildEmailSignaturePlainText(state: EmailSignatureState): string {
  const lines: string[] = [];
  if (state.fullName.trim()) lines.push(state.fullName.trim());
  const role = [state.jobTitle.trim(), state.company.trim()].filter(Boolean).join(' · ');
  if (role) lines.push(role);
  if (state.phone.trim()) lines.push(`T: ${state.phone.trim()}`);
  if (state.email.trim()) lines.push(`E: ${state.email.trim()}`);
  if (state.website.trim()) lines.push(state.website.trim());
  if (state.address.trim()) lines.push(state.address.trim());
  return lines.join('\n');
}

export async function compressAvatarFileToDataUri(file: File, maxSize = 180): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(maxSize / Math.max(1, img.naturalWidth), maxSize / Math.max(1, img.naturalHeight), 1);
      const w = Math.max(1, Math.round(img.naturalWidth * ratio));
      const h = Math.max(1, Math.round(img.naturalHeight * ratio));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
      }
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load avatar image'));
    };
    img.src = url;
  });
}
