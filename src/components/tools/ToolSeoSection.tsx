import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ChevronDown, HelpCircle, Layers, ShieldCheck, Sparkles, Tag } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  SEO_TOOLS_CONFIG,
  getSeoToolBySlug,
  type SeoToolConfigEntry,
} from '../../config/seo-tools-config.ts';
import { AdSlot } from '../ads/AdSlot.tsx';
import { isAdExcludedTool } from '../../config/adsConfig.ts';
import { buildLocalizedToolFaqs, isRtlLanguage } from '../../i18n/languages.ts';
import { getLocalizedTool } from '../../i18n/toolCatalogTranslations.ts';
import { PHASE3_STRINGS } from '../../i18n/phase3ViralAndSeoStrings.ts';
import { DIAGRAM_STUDIO_SEO_BY_LANG } from '../../i18n/diagramStudioStrings.ts';
import { AI_CAPTION_STUDIO_SEO } from '../../i18n/aiCaptionStudioStrings.ts';
import { TOOLS } from '../../registry/tools.ts';
import type { Language, ToolDefinition } from '../../types/tools.ts';

interface ToolSeoSectionProps {
  seoConfig: SeoToolConfigEntry;
  tool: ToolDefinition;
  /** Preserve localized language prefix (e.g. /ar, /en, /es, /fr, /de, /pt, /it, /ru, /zh, /ja, /ko, /hi, /bn, /tr, /id, /ur) */
  langPrefix?: Language;
}

export function ToolSeoSection({ seoConfig, tool, langPrefix }: ToolSeoSectionProps) {
  const { lang, ui } = useApp();
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const locale = lang === 'ar' ? seoConfig.ar : seoConfig.en;
  const diagramSeo = tool.id === 'diagram-studio' ? DIAGRAM_STUDIO_SEO_BY_LANG[lang] : undefined;
  const captionSeo = tool.id === 'ai-caption-studio' ? AI_CAPTION_STUDIO_SEO[lang] : undefined;
  const isRichLocale = lang === 'ar' || lang === 'en' || Boolean(diagramSeo) || Boolean(captionSeo);
  const locTool = getLocalizedTool(tool, lang);
  const displayName = captionSeo
    ? captionSeo.h1
    : diagramSeo
      ? diagramSeo.name
      : isRichLocale
        ? locale.name
        : locTool.name;
  const displayH1 = captionSeo
    ? captionSeo.h1
    : diagramSeo
      ? diagramSeo.h1
      : isRichLocale
        ? locale.h1
        : locTool.name;
  const displayIntro = captionSeo
    ? captionSeo.shortDesc
    : diagramSeo
      ? diagramSeo.intro
      : isRichLocale
        ? locale.intro
        : locTool.shortDesc;
  const displayDescription = captionSeo
    ? captionSeo.metaDescription
    : diagramSeo
      ? diagramSeo.description
      : locale.description;
  const displayKeywords = captionSeo
    ? captionSeo.keywords
    : diagramSeo
      ? diagramSeo.keywords
      : locale.keywords;
  const faqs = captionSeo
    ? captionSeo.faqs.map((f) => ({ question: f.q, answer: f.a }))
    : diagramSeo
      ? buildLocalizedToolFaqs(tool, lang).length > 0 && lang !== 'ar' && lang !== 'en'
        ? buildLocalizedToolFaqs(tool, lang)
        : locale.faqs
      : lang === 'ar' || lang === 'en'
        ? locale.faqs
        : buildLocalizedToolFaqs(tool, lang);
  const ArrowIcon = isRtlLanguage(lang) ? ArrowLeft : ArrowRight;

  const buildHref = (slug: string) => (langPrefix ? `/${langPrefix}/${slug}` : `/${slug}`);

  const relatedEntries = seoConfig.relatedSlugs
    .map((relSlug) => getSeoToolBySlug(relSlug))
    .filter((entry): entry is SeoToolConfigEntry => Boolean(entry));

  const rootParentSlug = seoConfig.parentSlug ?? seoConfig.slug;
  const parentEntry = seoConfig.parentSlug ? getSeoToolBySlug(seoConfig.parentSlug) : undefined;
  const siblingSubRoutes = Object.values(SEO_TOOLS_CONFIG).filter(
    (entry) => entry.parentSlug === rootParentSlug && entry.slug !== seoConfig.slug
  );

  const resolveEntryName = (entry: SeoToolConfigEntry): string => {
    if (lang === 'ar') return entry.ar.name;
    if (lang === 'en') return entry.en.name;
    const matchedTool = TOOLS.find((cand) => cand.id === entry.toolId);
    return matchedTool ? getLocalizedTool(matchedTool, lang).name : entry.en.name;
  };

  const backToLabelByLang: Record<Exclude<Language, 'ar' | 'en'>, (name: string) => string> = {
    es: (n) => `Volver a ${n}`,
    fr: (n) => `Retour à ${n}`,
    de: (n) => `Zurück zu ${n}`,
    pt: (n) => `Voltar para ${n}`,
    ru: (n) => `Назад к ${n}`,
    zh: (n) => `返回 ${n}`,
    ja: (n) => `${n} に戻る`,
    ko: (n) => `${n}(으)로 돌아가기`,
    hi: (n) => `${n} पर वापस जाएँ`,
    tr: (n) => `${n} aracına dön`,
    it: (n) => `Torna a ${n}`,
    bn: (n) => `${n}-এ ফিরে যান`,
    id: (n) => `Kembali ke ${n}`,
    ur: (n) => `${n} پر واپس جائیں`,
  };

  const relatedModesLabelByLang: Record<Exclude<Language, 'ar' | 'en'>, string> = {
    es: 'Modos y accesos directos relacionados:',
    fr: 'Modes et raccourcis associés :',
    de: 'Zugehörige Modi & Schnellzugriffe:',
    pt: 'Modos e atalhos relacionados:',
    ru: 'Связанные режимы и переходы:',
    zh: '相关模式与快捷入口：',
    ja: '関連モード・ショートカット：',
    ko: '관련 모드 및 바로가기:',
    hi: 'संबंधित मोड और शॉर्टकट:',
    tr: 'İlgili modlar ve kısayollar:',
    it: 'Modalità e scorciatoie correlate:',
    bn: 'সম্পর্কিত মোড ও শর্টকাট:',
    id: 'Mode & pintasan terkait:',
    ur: 'متعلقہ موڈز اور شارٹ کٹس:',
  };

  const localizedStepsByLang: Record<Exclude<Language, 'ar' | 'en'>, string[]> = {
    es: [
      `Abre o arrastra tu archivo dentro de ${displayName}.`,
      `Ajusta las opciones disponibles y revisa la vista previa al instante.`,
      `Descarga o copia el resultado final en segundos sin instalar nada.`,
    ],
    fr: [
      `Importez ou déposez votre fichier dans ${displayName}.`,
      `Réglez les paramètres souhaités et vérifiez l’aperçu en temps réel.`,
      `Téléchargez ou copiez le résultat final instantanément sans logiciel.`,
    ],
    de: [
      `Laden Sie Ihre Datei in ${displayName} hoch oder ziehen Sie sie hinein.`,
      `Passen Sie die gewünschten Optionen an und prüfen Sie die Live-Vorschau.`,
      `Laden Sie das fertige Ergebnis sofort ohne Installation herunter.`,
    ],
    pt: [
      `Selecione ou arraste seu arquivo para ${displayName}.`,
      `Ajuste as opções disponíveis e confira a prévia em tempo real.`,
      `Baixe ou copie o resultado final em segundos sem instalar nada.`,
    ],
    ru: [
      `Загрузите или перетащите файл в рабочую область ${displayName}.`,
      `Настройте нужные параметры и проверьте предпросмотр в реальном времени.`,
      `Мгновенно скачайте или скопируйте готовый результат без установки программ.`,
    ],
    zh: [
      `将文件上传或拖入 ${displayName} 工作区。`,
      `根据需要调整参数并实时预览效果。`,
      `无需安装软件，即可在几秒内下载或复制结果。`,
    ],
    ja: [
      `ファイルを ${displayName} にアップロードまたはドラッグします。`,
      `オプションを調整し、リアルタイムのプレビューを確認します。`,
      `ソフト不要で、数秒以内に結果をダウンロード・コピーできます。`,
    ],
    ko: [
      `파일을 ${displayName} 작업 영역에 업로드하거나 끌어다 놓으세요.`,
      `원하는 옵션을 조정하고 실시간 미리보기를 확인하세요.`,
      `별도 설치 없이 몇 초 만에 결과를 다운로드하거나 복사하세요.`,
    ],
    hi: [
      `अपनी फ़ाइल को ${displayName} में अपलोड या ड्रैग करें।`,
      `उपलब्ध विकल्प सेट करें और तुरंत लाइव प्रीव्यू देखें।`,
      `बिना किसी सॉफ़्टवेयर के परिणाम तुरंत डाउनलोड या कॉपी करें।`,
    ],
    tr: [
      `Dosyanızı ${displayName} çalışma alanına yükleyin veya sürükleyin.`,
      `Mevcut seçenekleri ayarlayın ve önizlemeyi anında kontrol edin.`,
      `Program kurmadan sonucu saniyeler içinde indirin veya kopyalayın.`,
    ],
    it: [
      `Carica o trascina il tuo file all’interno di ${displayName}.`,
      `Regola le opzioni disponibili e controlla subito l’anteprima.`,
      `Scarica o copia il risultato finale in pochi secondi senza installazioni.`,
    ],
    bn: [
      `আপনার ফাইল ${displayName}-এ আপলোড বা ড্র্যাগ করুন।`,
      `প্রয়োজনীয় অপশনগুলো সাজিয়ে তাৎক্ষণিক প্রিভিউ দেখুন।`,
      `কোনো সফটওয়্যার ছাড়াই কয়েক সেকেন্ডে ফলাফল ডাউনলোড বা কপি করুন।`,
    ],
    id: [
      `Unggah atau seret file Anda ke dalam ${displayName}.`,
      `Sesuaikan opsi yang tersedia dan periksa pratinjau secara instan.`,
      `Unduh atau salin hasil akhir dalam hitungan detik tanpa instalasi.`,
    ],
    ur: [
      `اپنی فائل کو ${displayName} میں منتخب کریں یا ڈریگ کریں۔`,
      `دستیاب اختیارات ترتیب دیں اور فوری پیش نظارہ دیکھیں۔`,
      `بغیر کسی انسٹالیشن کے چند سیکنڈ میں حتمی نتیجہ ڈاؤن لوڈ یا کاپی کریں۔`,
    ],
  };

  const displaySteps = diagramSeo
    ? diagramSeo.steps
    : isRichLocale
      ? locale.steps
      : localizedStepsByLang[lang];

  return (
    <article className="mt-12 space-y-12 border-t border-[var(--border-subtle)] pt-10">
      {/* H1 & Intro Block */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 md:p-8">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--accent-text)]">
          <Sparkles className="h-4 w-4" />
          <span>{locTool.category}</span>
          {parentEntry && (
            <>
              <span aria-hidden="true">·</span>
              <Link to={buildHref(parentEntry.slug)} className="hover:underline">
                {lang === 'ar'
                  ? `العودة إلى ${parentEntry.ar.name}`
                  : lang === 'en'
                    ? `Back to ${parentEntry.en.name}`
                    : backToLabelByLang[lang](resolveEntryName(parentEntry))}
              </Link>
            </>
          )}
        </div>

        <h1 className="mt-3 text-2xl md:text-4xl font-bold leading-tight text-[var(--text-primary)]">
          {displayH1}
        </h1>

        <p className="mt-4 max-w-4xl text-base md:text-lg leading-relaxed text-[var(--text-secondary)]">
          {displayIntro}
        </p>

        {isRichLocale && (
          <p className="mt-2.5 max-w-4xl text-sm leading-relaxed text-[var(--text-secondary)]">
            {displayDescription}
          </p>
        )}

        {/* Top 5 Keywords (only for full ar/en SEO configs to avoid mixing English into other locales) */}
        {isRichLocale && (
          <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
              <Tag className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              {ui.keywordsLabel}
            </span>
            {displayKeywords.map((kw) => (
              <span
                key={kw}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]"
              >
                {kw}
              </span>
            ))}
          </div>
        )}

        {/* Sub-route & bidirectional mode links */}
        {(parentEntry || siblingSubRoutes.length > 0) && (
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-4">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
              <Layers className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              {lang === 'ar'
                ? 'أوضاع التحويل والعمل المرتبطة:'
                : lang === 'en'
                  ? 'Direct conversion & mode shortcuts:'
                  : relatedModesLabelByLang[lang]}
            </span>
            {parentEntry && (
              <Link
                to={buildHref(parentEntry.slug)}
                className="rounded-md border border-[var(--btn-primary)]/40 bg-[var(--purple-panel)]/40 px-3 py-1 text-xs font-semibold text-[var(--accent-text)] hover:bg-[var(--purple-panel)]"
              >
                {resolveEntryName(parentEntry)}
              </Link>
            )}
            {siblingSubRoutes.map((sub) => (
              <Link
                key={sub.slug}
                to={buildHref(sub.slug)}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)] hover:text-[var(--accent-text)]"
              >
                {resolveEntryName(sub)}
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* AdSense-Ready Slot above How-to Guide & FAQ (renders nothing while ADS_ENABLED is false) */}
      {!isAdExcludedTool(tool.id) && (
        <AdSlot slotName="toolGuideTop" format="auto" />
      )}

      {/* 3 Numbered Steps */}
      <section aria-labelledby="seo-steps-heading">
        <h2 id="seo-steps-heading" className="text-2xl font-bold text-[var(--text-primary)]">
          {ui.stepsHeading(displayName)}
        </h2>
        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-3">
          {displaySteps.map((stepText, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--purple-panel)] font-mono-tabular text-sm font-bold text-[var(--accent-text)]">
                0{idx + 1}
              </div>
              <p className="mt-4 text-sm md:text-base leading-relaxed text-[var(--text-primary)]">
                {stepText}
              </p>
            </div>
          ))}
        </div>

        {tool.engineLocation === 'browser' && (
          <div className="mt-5 flex flex-col gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  {(PHASE3_STRINGS[lang]?.seo ?? PHASE3_STRINGS.en.seo).howItWorksPrivateTitle}
                </h3>
                <p className="mt-1 max-w-3xl text-xs md:text-sm leading-relaxed text-[var(--text-secondary)]">
                  {(PHASE3_STRINGS[lang]?.seo ?? PHASE3_STRINGS.en.seo).howItWorksPrivateDesc}
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center self-start rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              {(PHASE3_STRINGS[lang]?.seo ?? PHASE3_STRINGS.en.seo).zeroUploadBadge}
            </span>
          </div>
        )}
      </section>

      {/* FAQ Accordion */}
      <section aria-labelledby="seo-faq-heading">
        <div className="flex items-center gap-2.5">
          <HelpCircle className="h-6 w-6 text-[var(--accent-text)]" />
          <div>
            <h2 id="seo-faq-heading" className="text-2xl font-bold text-[var(--text-primary)]">
              {ui.faqTitle(displayName)}
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{ui.faqSubtitle}</p>
          </div>
        </div>

        <div className="mt-5 space-y-3">
          {faqs.map((faq, idx) => {
            const isOpen = openFaqIndex === idx;
            const panelId = `seo-faq-panel-${seoConfig.slug}-${idx}`;
            const btnId = `seo-faq-btn-${seoConfig.slug}-${idx}`;
            return (
              <div
                key={idx}
                className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-colors"
              >
                <h3>
                  <button
                    id={btnId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-start text-base font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-[var(--accent-text)] transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </h3>
                {isOpen && (
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={btnId}
                    className="border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/60 px-5 py-4 text-sm md:text-base leading-relaxed text-[var(--text-secondary)]"
                  >
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Related Tools Internal Linking */}
      {relatedEntries.length > 0 && (
        <section aria-labelledby="seo-related-heading">
          <h2 id="seo-related-heading" className="text-2xl font-bold text-[var(--text-primary)]">
            {ui.relatedTools}
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-3">
            {relatedEntries.map((rel) => {
              const relLocale = lang === 'ar' ? rel.ar : rel.en;
              const relTool = !isRichLocale ? TOOLS.find((cand) => cand.id === rel.toolId) : undefined;
              const relLoc = relTool ? getLocalizedTool(relTool, lang) : null;
              return (
                <Link
                  key={rel.slug}
                  to={buildHref(rel.slug)}
                  className="group flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition-colors hover:border-[var(--btn-primary)] hover:bg-[var(--bg-elevated)]"
                >
                  <div>
                    <h3 className="text-lg font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-text)]">
                      {relLoc ? relLoc.name : relLocale.name}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {relLoc ? relLoc.shortDesc : relLocale.intro}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center gap-1.5 text-xs font-bold text-[var(--accent-text)]">
                    <span>{ui.openTool}</span>
                    <ArrowIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </article>
  );
}
