import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ImagePlus,
  Mail,
  Moon,
  Share2,
  Sparkles,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  EMAIL_SAFE_FONTS,
  SIGNATURE_TEMPLATES,
  buildEmailSignatureHtml,
  buildEmailSignaturePlainText,
  compressAvatarFileToDataUri,
  type AvatarShape,
  type EmailSignatureSocials,
  type EmailSignatureState,
  type SignatureDirection,
  type SignatureTemplateId,
} from '../../lib/emailSignatureEngine.ts';
import { sanitizePreviewHtml } from '../../lib/previewSanitizer.ts';

const BRAND_COLORS = ['#7c3aed', '#0ea5e9', '#059669', '#dc2626', '#d97706', '#0f172a', '#db2777'];

export function EmailSignatureGeneratorWorkbench() {
  const { lang, t } = useApp();
  const isAr = lang === 'ar';
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);

  const [state, setState] = useState<EmailSignatureState>(() => ({
    templateId: 'executive',
    direction: 'auto',
    fullName: isAr ? 'أحمد منصور' : 'Sarah Johnson',
    jobTitle: isAr ? 'مدير التصميم الرقمي' : 'Head of Digital Design',
    company: isAr ? 'استوديو حلول الصور' : 'Image Solutions Studio',
    phone: '+20 100 555 0198',
    email: 'hello@imagesolutions.app',
    website: 'https://imagesolutions.app',
    address: isAr ? 'القاهرة · دبي' : 'London · Dubai',
    avatarUrl: '',
    avatarShape: 'circle',
    accentColor: '#7c3aed',
    fontFamily: EMAIL_SAFE_FONTS[0].value,
    ctaLabel: isAr ? 'احجز استشارة سريعة' : 'Book a Quick Call',
    ctaUrl: 'https://imagesolutions.app',
    disclaimer: isAr
      ? 'هذه الرسالة سرية ومخصصة للمستلم المقصود فقط.'
      : 'This email is confidential and intended solely for the named recipient.',
    socials: {
      linkedin: 'imagesolutions',
      x: 'imagesolutions',
      instagram: '',
      whatsapp: '+201005550198',
      youtube: '',
      github: '',
      facebook: '',
    },
  }));

  const [activeTab, setActiveTab] = useState<'info' | 'design' | 'social'>('info');
  const [previewClient, setPreviewClient] = useState<'gmail' | 'outlook' | 'apple'>('gmail');
  const [previewDark, setPreviewDark] = useState(false);
  const [copiedRich, setCopiedRich] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showCode, setShowCode] = useState(false);

  const signatureHtml = useMemo(
    () => sanitizePreviewHtml(buildEmailSignatureHtml(state)),
    [state]
  );
  const signaturePlain = useMemo(() => buildEmailSignaturePlainText(state), [state]);

  const update = <K extends keyof EmailSignatureState>(key: K, value: EmailSignatureState[K]) => {
    setState((prev) => ({ ...prev, [key]: value }));
  };

  const updateSocial = (key: keyof EmailSignatureSocials, value: string) => {
    setState((prev) => ({ ...prev, socials: { ...prev.socials, [key]: value } }));
  };

  const handleAvatarFile = async (file?: File) => {
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const dataUri = await compressAvatarFileToDataUri(file, 180);
      update('avatarUrl', dataUri);
    } catch {
      // ignore invalid image
    }
  };

  const handleCopyRichSignature = async () => {
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([signatureHtml], { type: 'text/html' }),
            'text/plain': new Blob([signaturePlain], { type: 'text/plain' }),
          }),
        ]);
      } else if (previewContainerRef.current) {
        const range = document.createRange();
        range.selectNodeContents(previewContainerRef.current);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
        document.execCommand('copy');
        sel?.removeAllRanges();
      }
      setCopiedRich(true);
      setTimeout(() => setCopiedRich(false), 2200);
    } catch {
      // fallback copy via DOM selection
      if (previewContainerRef.current) {
        const range = document.createRange();
        range.selectNodeContents(previewContainerRef.current);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
        document.execCommand('copy');
        sel?.removeAllRanges();
        setCopiedRich(true);
        setTimeout(() => setCopiedRich(false), 2200);
      }
    }
  };

  const handleCopyHtmlCode = async () => {
    await navigator.clipboard.writeText(signatureHtml);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleDownloadHtml = () => {
    const doc = `<!doctype html><html><head><meta charset="utf-8" /></head><body>${signatureHtml}</body></html>`;
    const blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'email-signature.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  return (
    <div className="space-y-6">
      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {SIGNATURE_TEMPLATES.map((tpl) => {
            const active = state.templateId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => update('templateId', tpl.id as SignatureTemplateId)}
                className={`rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/70 text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isAr ? tpl.labelAr : tpl.labelEn}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyHtmlCode}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            {copiedCode ? <Check className="h-4 w-4 text-emerald-500" /> : <Code2 className="h-4 w-4 text-[var(--accent-text)]" />}
            <span>{copiedCode ? t('تم نسخ الكود', 'HTML Copied') : t('نسخ كود HTML', 'Copy HTML')}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <Download className="h-4 w-4 text-[var(--accent-text)]" />
            <span>.html</span>
          </button>
          <button
            type="button"
            onClick={handleCopyRichSignature}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl brand-gradient px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer"
          >
            {copiedRich ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span>{copiedRich ? t('تم النسخ — الصقه الآن في بريدك!', 'Copied! Paste in Mail') : t('نسخ التوقيع المنسق', 'Copy Rich Signature')}</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form Controls */}
        <div className="lg:col-span-5 space-y-4">
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5">
            {([
              { id: 'info', label: t('البيانات', 'Details'), icon: User },
              { id: 'design', label: t('التصميم', 'Design'), icon: Sparkles },
              { id: 'social', label: t('السوشيال', 'Social'), icon: Share2 },
            ] as const).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold cursor-pointer ${
                  activeTab === id ? 'brand-gradient text-white shadow-sm' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-page)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3.5">
            {activeTab === 'info' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">{t('الاسم الكامل', 'Full Name')}</span>
                    <input
                      type="text"
                      value={state.fullName}
                      onChange={(e) => update('fullName', e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">{t('المسمى الوظيفي', 'Job Title')}</span>
                    <input
                      type="text"
                      value={state.jobTitle}
                      onChange={(e) => update('jobTitle', e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">{t('الشركة / المؤسسة', 'Company / Team')}</span>
                  <input
                    type="text"
                    value={state.company}
                    onChange={(e) => update('company', e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">{t('رقم الهاتف', 'Phone')}</span>
                    <input
                      type="text"
                      dir="ltr"
                      value={state.phone}
                      onChange={(e) => update('phone', e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">{t('البريد الإلكتروني', 'Email')}</span>
                    <input
                      type="email"
                      dir="ltr"
                      value={state.email}
                      onChange={(e) => update('email', e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">{t('الموقع الإلكتروني', 'Website')}</span>
                    <input
                      type="text"
                      dir="ltr"
                      value={state.website}
                      onChange={(e) => update('website', e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">{t('المدينة / العنوان', 'Location')}</span>
                    <input
                      type="text"
                      value={state.address}
                      onChange={(e) => update('address', e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">{t('نص زر الدعوة (اختياري)', 'CTA Button Label')}</span>
                    <input
                      type="text"
                      value={state.ctaLabel}
                      onChange={(e) => update('ctaLabel', e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">{t('رابط الزر (CTA URL)', 'CTA Link')}</span>
                    <input
                      type="text"
                      dir="ltr"
                      value={state.ctaUrl}
                      onChange={(e) => update('ctaUrl', e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    />
                  </label>
                </div>
              </>
            )}

            {activeTab === 'design' && (
              <>
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t('الصورة الشخصية أو الشعار', 'Photo or Company Logo')}
                  </span>
                  <div className="flex items-center gap-3">
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleAvatarFile(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--btn-primary)]/50 bg-[var(--purple-panel)]/30 px-3 py-2.5 text-xs font-bold text-[var(--accent-text)] cursor-pointer hover:bg-[var(--purple-panel)]/55"
                    >
                      <ImagePlus className="h-4 w-4" />
                      <span>{t('رفع صورة محلياً', 'Upload Image')}</span>
                    </button>
                    {state.avatarUrl && (
                      <button
                        type="button"
                        onClick={() => update('avatarUrl', '')}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    dir="ltr"
                    value={state.avatarUrl.startsWith('data:') ? '' : state.avatarUrl}
                    onChange={(e) => update('avatarUrl', e.target.value)}
                    placeholder={t('أو الصق رابط صورة HTTPS مباشر (مفضّل لـ Outlook)', 'Or paste direct HTTPS image URL')}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                    {t('شكل الصورة الرمزية', 'Avatar Shape')}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {([
                      { id: 'circle', label: t('دائري', 'Circle') },
                      { id: 'rounded', label: t('حواف ناعمة', 'Rounded') },
                      { id: 'square', label: t('مربع', 'Square') },
                    ] as const).map((shape) => (
                      <button
                        key={shape.id}
                        type="button"
                        onClick={() => update('avatarShape', shape.id as AvatarShape)}
                        className={`rounded-xl border py-2 text-xs font-bold cursor-pointer ${
                          state.avatarShape === shape.id
                            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/70 text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {shape.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                    {t('لون الهوية (Accent Color)', 'Brand Accent Color')}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {BRAND_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => update('accentColor', hex)}
                        aria-label={hex}
                        className={`h-8 w-8 rounded-full border-2 transition-transform cursor-pointer ${
                          state.accentColor === hex ? 'scale-110 border-white ring-2 ring-[var(--btn-primary)]' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    <input
                      type="color"
                      value={state.accentColor}
                      onChange={(e) => update('accentColor', e.target.value)}
                      className="h-8 w-10 cursor-pointer rounded border-0 bg-transparent"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">{t('الخط المتوافق مع البريد', 'Email-Safe Font')}</span>
                    <select
                      value={state.fontFamily}
                      onChange={(e) => update('fontFamily', e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      {EMAIL_SAFE_FONTS.map((f) => (
                        <option key={f.id} value={f.value}>{f.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">{t('اتجاه التوقيع', 'Direction')}</span>
                    <select
                      value={state.direction}
                      onChange={(e) => update('direction', e.target.value as SignatureDirection)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      <option value="auto">{t('تلقائي', 'Auto')}</option>
                      <option value="rtl">{t('عربي (RTL)', 'RTL')}</option>
                      <option value="ltr">{t('إنجليزي (LTR)', 'LTR')}</option>
                    </select>
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">{t('ملاحظة السرية / تذييل (اختياري)', 'Confidentiality Footer')}</span>
                  <textarea
                    rows={2}
                    value={state.disclaimer}
                    onChange={(e) => update('disclaimer', e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                </label>
              </>
            )}

            {activeTab === 'social' && (
              <div className="space-y-2.5">
                {([
                  { key: 'linkedin', label: 'LinkedIn', placeholder: 'username or full URL' },
                  { key: 'x', label: 'X / Twitter', placeholder: '@username or full URL' },
                  { key: 'instagram', label: 'Instagram', placeholder: '@username' },
                  { key: 'whatsapp', label: 'WhatsApp', placeholder: '+201005550198' },
                  { key: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@channel' },
                  { key: 'github', label: 'GitHub', placeholder: 'username' },
                  { key: 'facebook', label: 'Facebook', placeholder: 'page or username' },
                ] as const).map((item) => (
                  <label key={item.key} className="block space-y-1">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">{item.label}</span>
                    <input
                      type="text"
                      dir="ltr"
                      value={state.socials[item.key]}
                      onChange={(e) => updateSocial(item.key, e.target.value)}
                      placeholder={item.placeholder}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Live Inbox Preview */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
            <div className="flex items-center gap-1.5">
              {([
                { id: 'gmail', label: 'Gmail' },
                { id: 'outlook', label: 'Outlook' },
                { id: 'apple', label: 'Apple Mail' },
              ] as const).map((client) => (
                <button
                  key={client.id}
                  type="button"
                  onClick={() => setPreviewClient(client.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    previewClient === client.id
                      ? 'brand-gradient text-white'
                      : 'bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {client.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCode((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
              >
                <Code2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>{showCode ? t('إخفاء HTML', 'Hide HTML') : t('عرض HTML', 'View HTML')}</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewDark((d) => !d)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
              >
                {previewDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-indigo-500" />}
                <span>{previewDark ? t('خلفية بيضاء', 'Light') : t('خلفية داكنة', 'Dark')}</span>
              </button>
            </div>
          </div>

          {/* Realistic Email Client Window */}
          <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] shadow-lg">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-[var(--accent-text)]" />
                <span className="font-bold text-[var(--text-primary)]">
                  {previewClient === 'gmail' ? 'Gmail — Compose' : previewClient === 'outlook' ? 'Outlook — New Message' : 'Apple Mail — Draft'}
                </span>
              </div>
              <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                {t('متوافق مع جداول البريد 100%', 'Table-Safe Email HTML')}
              </span>
            </div>

            <div className={`p-6 sm:p-8 transition-colors ${previewDark ? 'bg-[#1a1d24] text-slate-200' : 'bg-white text-slate-800'}`}>
              <div className={`mb-5 space-y-1 border-b pb-4 text-xs ${previewDark ? 'border-slate-700 text-slate-400' : 'border-slate-200 text-slate-500'}`}>
                <div><strong>{t('إلى:', 'To:')}</strong> client@company.com</div>
                <div><strong>{t('الموضوع:', 'Subject:')}</strong> {t('متابعة تفاصيل المشروع القادم', 'Follow-up on upcoming project details')}</div>
              </div>

              <p className={`mb-6 text-sm leading-relaxed ${previewDark ? 'text-slate-300' : 'text-slate-600'}`}>
                {t('أهلاً بك، أرفق لك ملخص الخطوات القادمة ويسعدني تواصلك في أي وقت.', 'Hi there, please find the next steps below and feel free to reach out anytime.')}
              </p>

              {/* Signature Render Container */}
              <div className={`overflow-x-auto rounded-xl p-4 ${previewDark ? 'bg-white/95' : 'bg-transparent'}`}>
                <div
                  ref={previewContainerRef}
                  dangerouslySetInnerHTML={{ __html: signatureHtml }}
                />
              </div>
            </div>
          </div>

          {showCode && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <pre
                dir="ltr"
                className="max-h-[260px] overflow-auto rounded-xl bg-[#0b0d14] p-4 font-mono-tabular text-[11px] leading-relaxed text-slate-200"
              >
                <code>{signatureHtml}</code>
              </pre>
            </div>
          )}

          {/* Quick Paste Guide */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs text-[var(--text-secondary)] space-y-1.5">
            <p className="font-bold text-[var(--text-primary)]">
              {t('طريقة اللصق الفوري في بريدك (بدون خبرة برمجية):', 'How to paste directly into your email app:')}
            </p>
            <p>
              <strong>Gmail:</strong> {t('الإعدادات ← عرض جميع الإعدادات ← التوقيع ← الصق باستخدام Ctrl+V.', 'Settings → See all settings → Signature → Press Ctrl+V.')}
            </p>
            <p>
              <strong>Outlook:</strong> {t('الإعدادات ← البريد ← إنشاء وردّ ← التوقيع ← لصق.', 'Settings → Mail → Compose and reply → Signature → Paste.')}
            </p>
            <p>
              <strong>Apple Mail:</strong> {t('الإعدادات ← التوقيعات ← ألغِ خيار مطابقة الخط الافتراضي ← لصق.', 'Settings → Signatures → Uncheck match default font → Paste.')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
