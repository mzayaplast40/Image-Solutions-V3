import { Calculator, Cpu, ExternalLink } from 'lucide-react';
import type { Language } from '../../types/tools.ts';

export interface SisterPlatformCopy {
  ecosystemLabel: string;
  functivoCalcTitle: string;
  functivoCalcDesc: string;
  functivoHubTitle: string;
  functivoNetwork: string;
  functivoHubDesc: string;
}

export const FUNCTIVO_CALC_URL = 'https://functivo.com';

export const SISTER_PLATFORMS_STRINGS: Record<Language, SisterPlatformCopy> = {
  ar: {
    ecosystemLabel: 'منظومة Functivo الرقمية',
    functivoCalcTitle: 'Functivo Calculators – منصة الحاسبات العالمية',
    functivoCalcDesc: '300+ حاسبة مالية وصحية وعلمية وهندسية دقيقة متاحة بـ 12 لغة.',
    functivoHubTitle: 'Functivo Knowledge Hub – موسوعة الأجهزة العالمية',
    functivoNetwork: 'شبكة Functivo',
    functivoHubDesc: 'دليل ومقارنات ومواصفات شاملة للأجهزة والهواتف الذكية.',
  },
  en: {
    ecosystemLabel: 'Part of the Functivo ecosystem',
    functivoCalcTitle: 'Functivo Calculators',
    functivoCalcDesc: '300+ accurate financial, health, scientific, and engineering calculators in 12 languages.',
    functivoHubTitle: 'Functivo Knowledge Hub',
    functivoNetwork: 'Functivo Network',
    functivoHubDesc: 'Comprehensive specs, guides, and side-by-side comparisons for smartphones and devices.',
  },
  es: {
    ecosystemLabel: 'Parte del ecosistema Functivo',
    functivoCalcTitle: 'Functivo Calculators',
    functivoCalcDesc: '300+ calculadoras financieras, de salud, científicas e ingeniería en 12 idiomas.',
    functivoHubTitle: 'Functivo Knowledge Hub',
    functivoNetwork: 'Red Functivo',
    functivoHubDesc: 'Especificaciones, guías y comparativas de smartphones y dispositivos.',
  },
  fr: {
    ecosystemLabel: 'Écosystème numérique Functivo',
    functivoCalcTitle: 'Functivo Calculators',
    functivoCalcDesc: '300+ calculatrices financières, santé, scientifiques et techniques en 12 langues.',
    functivoHubTitle: 'Functivo Knowledge Hub',
    functivoNetwork: 'Réseau Functivo',
    functivoHubDesc: 'Fiches techniques, guides et comparatifs complets pour smartphones et appareils.',
  },
  de: {
    ecosystemLabel: 'Teil des Functivo-Ökosystems',
    functivoCalcTitle: 'Functivo Calculators',
    functivoCalcDesc: '300+ präzise Finanz-, Gesundheits-, Wissenschafts- und Ingenieurrechner in 12 Sprachen.',
    functivoHubTitle: 'Functivo Knowledge Hub',
    functivoNetwork: 'Functivo-Netzwerk',
    functivoHubDesc: 'Technische Daten, Ratgeber und Vergleiche für Smartphones und Geräte.',
  },
  pt: {
    ecosystemLabel: 'Parte do ecossistema Functivo',
    functivoCalcTitle: 'Functivo Calculators',
    functivoCalcDesc: '300+ calculadoras financeiras, de saúde, científicas e de engenharia em 12 idiomas.',
    functivoHubTitle: 'Functivo Knowledge Hub',
    functivoNetwork: 'Rede Functivo',
    functivoHubDesc: 'Especificações, guias e comparativos completos de smartphones e dispositivos.',
  },
  ru: {
    ecosystemLabel: 'Часть экосистемы Functivo',
    functivoCalcTitle: 'Functivo Calculators',
    functivoCalcDesc: '300+ точных финансовых, медицинских, научных и инженерных калькуляторов на 12 языках.',
    functivoHubTitle: 'Functivo Knowledge Hub',
    functivoNetwork: 'Сеть Functivo',
    functivoHubDesc: 'Подробные характеристики, руководства и сравнения смартфонов и устройств.',
  },
  zh: {
    ecosystemLabel: 'Functivo 数字生态系统',
    functivoCalcTitle: 'Functivo Calculators',
    functivoCalcDesc: '300+ 款精准的金融、健康、科学与工程计算器，支持 12 种语言。',
    functivoHubTitle: 'Functivo Knowledge Hub',
    functivoNetwork: 'Functivo 网络',
    functivoHubDesc: '全面的智能手机与设备参数、指南和对比百科。',
  },
  ja: {
    ecosystemLabel: 'Functivo エコシステム',
    functivoCalcTitle: 'Functivo Calculators',
    functivoCalcDesc: '12言語に対応した300+種類の金融・健康・科学・工学計算機。',
    functivoHubTitle: 'Functivo Knowledge Hub',
    functivoNetwork: 'Functivo ネットワーク',
    functivoHubDesc: 'スマートフォンやデバイスの詳細スペック・ガイド・比較情報。',
  },
  ko: {
    ecosystemLabel: 'Functivo 생태계',
    functivoCalcTitle: 'Functivo Calculators',
    functivoCalcDesc: '12개 언어로 제공되는 300+개의 정밀 금융·건강·과학·공학 계산기.',
    functivoHubTitle: 'Functivo Knowledge Hub',
    functivoNetwork: 'Functivo 네트워크',
    functivoHubDesc: '스마트폰과 기기의 상세 스펙, 가이드, 비교 백과사전.',
  },
  hi: {
    ecosystemLabel: 'Functivo डिजिटल इकोसिस्टम',
    functivoCalcTitle: 'Functivo Calculators',
    functivoCalcDesc: '12 भाषाओं में 300+ सटीक वित्तीय, स्वास्थ्य, वैज्ञानिक और इंजीनियरिंग कैलकुलेटर।',
    functivoHubTitle: 'Functivo Knowledge Hub',
    functivoNetwork: 'Functivo नेटवर्क',
    functivoHubDesc: 'स्मार्टफ़ोन और उपकरणों की विस्तृत जानकारी, गाइड और तुलना।',
  },
  tr: {
    ecosystemLabel: 'Functivo ekosisteminin parçası',
    functivoCalcTitle: 'Functivo Calculators',
    functivoCalcDesc: '12 dilde 300+ hassas finans, sağlık, bilim ve mühendislik hesaplayıcısı.',
    functivoHubTitle: 'Functivo Knowledge Hub',
    functivoNetwork: 'Functivo Ağı',
    functivoHubDesc: 'Akıllı telefonlar ve cihazlar için kapsamlı özellikler, rehberler ve karşılaştırmalar.',
  },
  it: {
    ecosystemLabel: 'Parte dell’ecosistema Functivo',
    functivoCalcTitle: 'Functivo Calculators',
    functivoCalcDesc: '300+ calcolatrici finanziarie, sanitarie, scientifiche e ingegneristiche in 12 lingue.',
    functivoHubTitle: 'Functivo Knowledge Hub',
    functivoNetwork: 'Rete Functivo',
    functivoHubDesc: 'Specifiche complete, guide e confronti per smartphone e dispositivi.',
  },
  bn: {
    ecosystemLabel: 'Functivo ডিজিটাল ইকোসিস্টেমের অংশ',
    functivoCalcTitle: 'Functivo Calculators',
    functivoCalcDesc: '১২টি ভাষায় ৩০০+টি নির্ভুল আর্থিক, স্বাস্থ্য, বৈজ্ঞানিক ও প্রকৌশল ক্যালকুলেটর।',
    functivoHubTitle: 'Functivo Knowledge Hub',
    functivoNetwork: 'Functivo নেটওয়ার্ক',
    functivoHubDesc: 'স্মার্টফোন ও ডিভাইসের বিস্তারিত স্পেসিফিকেশন, গাইড ও তুলনা।',
  },
  id: {
    ecosystemLabel: 'Bagian dari ekosistem Functivo',
    functivoCalcTitle: 'Functivo Calculators',
    functivoCalcDesc: '300+ kalkulator keuangan, kesehatan, ilmiah, dan teknik akurat dalam 12 bahasa.',
    functivoHubTitle: 'Functivo Knowledge Hub',
    functivoNetwork: 'Jaringan Functivo',
    functivoHubDesc: 'Spesifikasi lengkap, panduan, dan perbandingan smartphone serta perangkat.',
  },
  ur: {
    ecosystemLabel: 'Functivo ڈیجیٹل ایکو سسٹم کا حصہ',
    functivoCalcTitle: 'Functivo Calculators',
    functivoCalcDesc: '12 زبانوں میں 300+ درست مالیاتی، صحت، سائنسی اور انجینئرنگ کیلکولیٹرز۔',
    functivoHubTitle: 'Functivo Knowledge Hub',
    functivoNetwork: 'Functivo نیٹ ورک',
    functivoHubDesc: 'اسمارٹ فونز اور آلات کی مکمل خصوصیات، رہنما اور تقابلی معلومات۔',
  },
};

interface SisterPlatformsGridProps {
  lang: Language;
  heading: string;
  headingId?: string;
  cardSurfaceClass?: string;
}

export function SisterPlatformsGrid({
  lang,
  heading,
  headingId = 'sister-platforms-heading',
  cardSurfaceClass = 'bg-[var(--bg-page)]',
}: SisterPlatformsGridProps) {
  const copy = SISTER_PLATFORMS_STRINGS[lang];

  return (
    <section aria-labelledby={headingId} className="w-full">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 id={headingId} className="text-sm font-bold text-[var(--text-primary)]">
          {heading}
        </h3>
        <span className="text-xs text-[var(--text-secondary)]">{copy.ecosystemLabel}</span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <a
          href={FUNCTIVO_CALC_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={`group flex items-start gap-4 rounded-xl border border-[var(--border-subtle)] ${cardSurfaceClass} p-4 transition-colors hover:border-[var(--btn-primary)] hover:bg-[var(--bg-elevated)]`}
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500 text-white shadow-sm">
            <Calculator className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-text)]">
                {copy.functivoCalcTitle}
              </span>
              <ExternalLink
                className="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-colors group-hover:text-[var(--accent-text)]"
                aria-hidden="true"
              />
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              {copy.functivoCalcDesc}
            </p>
            <span
              dir="ltr"
              className="mt-2 inline-block font-mono-tabular text-[11px] font-semibold text-[var(--accent-text)]"
            >
              functivo.com
            </span>
          </div>
        </a>

        <a
          href="https://functivo.com/hub"
          target="_blank"
          rel="noopener noreferrer"
          className={`group flex items-start gap-4 rounded-xl border border-[var(--border-subtle)] ${cardSurfaceClass} p-4 transition-colors hover:border-[var(--btn-primary)] hover:bg-[var(--bg-elevated)]`}
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-600 to-indigo-500 text-white shadow-sm">
            <Cpu className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-text)]">
                {copy.functivoHubTitle}
              </span>
              <ExternalLink
                className="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-colors group-hover:text-[var(--accent-text)]"
                aria-hidden="true"
              />
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              {copy.functivoHubDesc}
            </p>
            <span
              dir="ltr"
              className="mt-2 inline-block font-mono-tabular text-[11px] font-semibold text-[var(--accent-text)]"
            >
              functivo.com/hub
            </span>
          </div>
        </a>
      </div>
    </section>
  );
}
