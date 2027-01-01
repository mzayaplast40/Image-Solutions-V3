import { type ChangeEvent, useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  Download,
  Play,
  Sparkles,
  FileText,
  Sliders,
  Palette,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Copy,
  Upload,
  Crown,
  Check,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { PITCH_DECK_UI, type PitchDeckUiStrings } from '../../i18n/pitchDeckStrings.ts';
import { isRtlLanguage } from '../../i18n/languages.ts';
import {
  type DeckModel,
  type DeckThemeId,
  type ExecutiveTemplate,
  type ExecutiveTemplateId,
  type SlideModel,
  PITCH_DECK_THEMES,
  EXECUTIVE_TEMPLATES,
  SAMPLE_STARTUP_DECK,
  parseMarkdownOutlineToDeck,
} from '../../lib/pitchDeckEngine.ts';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getTemplateLabel(id: ExecutiveTemplateId, ui: PitchDeckUiStrings): string {
  switch (id) {
    case 'medical-clinic':
      return ui.tplMedicalClinic;
    case 'ecommerce-growth':
      return ui.tplEcommerceGrowth;
    case 'educational-course':
      return ui.tplEducationalCourse;
    case 'real-estate-portfolio':
      return ui.tplRealEstatePortfolio;
    case 'saas-roadmap-2027':
      return ui.tplSaasRoadmap2027;
    case 'gov-ngo-proposal':
      return ui.tplGovNgoProposal;
    case 'startup-pitch':
      return ui.tplStartupPitch;
    case 'sales-deck':
      return ui.tplSalesDeck;
  }
}

function getThemeLabel(id: DeckThemeId, ui: PitchDeckUiStrings): string {
  switch (id) {
    case 'royal-gold':
      return ui.themeRoyalGold;
    case 'emerald-gulf':
      return ui.themeEmeraldGulf;
    case 'nordic-minimalist':
      return ui.themeNordicMinimalist;
    case 'cyber-neon':
      return ui.themeCyberNeon;
    case 'terracotta-creative':
      return ui.themeTerracottaCreative;
    case 'medical-teal':
      return ui.themeMedicalTeal;
    case 'obsidian-crimson':
      return ui.themeObsidianCrimson;
    case 'sapphire-sovereign':
      return ui.themeSapphireSovereign;
    case 'modern-dark':
      return ui.themeModernDark;
    case 'clean-light':
      return ui.themeCleanLight;
    case 'executive':
      return ui.themeExecutive;
    case 'vibrant':
      return ui.themeVibrant;
    case 'sunset':
      return ui.themeSunset;
    case 'emerald':
      return ui.themeEmerald;
  }
}

export function PitchDeckGeneratorWorkbench() {
  const { lang } = useApp();
  const isRtl = isRtlLanguage(lang);
  const ui = PITCH_DECK_UI[lang] || PITCH_DECK_UI.en;

  const [deck, setDeck] = useState<DeckModel>(SAMPLE_STARTUP_DECK);
  const [activeSlideIndex, setActiveSlideIndex] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<'outline' | 'editor' | 'themes' | 'export' | 'ai'>('editor');
  const [outlineLang, setOutlineLang] = useState<'ar' | 'en'>(isRtl ? 'ar' : 'en');
  const [outlineText, setOutlineText] = useState<string>(
    isRtl ? EXECUTIVE_TEMPLATES[6].outlineAr : EXECUTIVE_TEMPLATES[6].outlineEn
  );
  const [aiPrompt, setAiPrompt] = useState<string>('');
  const [isAiLoading, setIsAiLoading] = useState<boolean>(false);
  const [isExportingPptx, setIsExportingPptx] = useState<boolean>(false);
  const [isPresenting, setIsPresenting] = useState<boolean>(false);

  const safeIndex = Math.min(Math.max(0, activeSlideIndex), Math.max(0, deck.slides.length - 1));
  const currentSlide = deck.slides[safeIndex] || deck.slides[0];
  const currentTheme = PITCH_DECK_THEMES.find((t) => t.id === deck.theme) || PITCH_DECK_THEMES[0];
  const luxuryThemes = PITCH_DECK_THEMES.filter((t) => t.isLuxury);
  const classicThemes = PITCH_DECK_THEMES.filter((t) => !t.isLuxury);

  useEffect(() => {
    setOutlineLang(isRtl ? 'ar' : 'en');
  }, [isRtl]);

  useEffect(() => {
    if (!isPresenting) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPresenting(false);
      } else if (e.key === 'ArrowRight') {
        setActiveSlideIndex((i) =>
          isRtl ? Math.max(0, i - 1) : Math.min(deck.slides.length - 1, i + 1)
        );
      } else if (e.key === 'ArrowLeft') {
        setActiveSlideIndex((i) =>
          isRtl ? Math.min(deck.slides.length - 1, i + 1) : Math.max(0, i - 1)
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPresenting, isRtl, deck.slides.length]);

  const handleSelectTheme = (themeId: DeckThemeId) => {
    setDeck((prev) => ({ ...prev, theme: themeId, updatedAt: Date.now() }));
  };

  const handleApplyTemplate = (tpl: ExecutiveTemplate) => {
    const rawOutline = outlineLang === 'ar' ? tpl.outlineAr : tpl.outlineEn;
    const title = outlineLang === 'ar' ? tpl.titleAr : tpl.titleEn;
    setOutlineText(rawOutline);
    const parsed = parseMarkdownOutlineToDeck(rawOutline, title, tpl.suggestedTheme);
    setDeck(parsed);
    setActiveSlideIndex(0);
    setActiveTab('editor');
  };

  const handleImportOutlineFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    if (text.trim()) {
      setOutlineText(text);
      const baseTitle = file.name.replace(/\.(md|txt|markdown)$/i, '') || deck.title;
      const parsed = parseMarkdownOutlineToDeck(text, baseTitle, deck.theme);
      setDeck(parsed);
      setActiveSlideIndex(0);
      setActiveTab('editor');
    }
    e.target.value = '';
  };

  const handleUpdateSlideTitle = (title: string) => {
    setDeck((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      slides: prev.slides.map((s, idx) => (idx === safeIndex ? { ...s, title } : s)),
    }));
  };

  const handleUpdateSlideNotes = (notes: string) => {
    setDeck((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      slides: prev.slides.map((s, idx) => (idx === safeIndex ? { ...s, notes } : s)),
    }));
  };

  const handleUpdateElementContent = (elementId: string, content: string) => {
    setDeck((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      slides: prev.slides.map((s, idx) =>
        idx === safeIndex
          ? {
              ...s,
              elements: s.elements.map((el) => (el.id === elementId ? { ...el, content } : el)),
            }
          : s
      ),
    }));
  };

  const handleAddBullet = () => {
    const now = Date.now();
    setDeck((prev) => ({
      ...prev,
      updatedAt: now,
      slides: prev.slides.map((s, idx) =>
        idx === safeIndex
          ? {
              ...s,
              elements: [
                ...s.elements,
                {
                  id: `el-${now}`,
                  type: 'bullet',
                  content: isRtl ? 'نقطة رئيسية جديدة' : 'New key highlight',
                },
              ],
            }
          : s
      ),
    }));
  };

  const handleRemoveElement = (elementId: string) => {
    setDeck((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      slides: prev.slides.map((s, idx) =>
        idx === safeIndex
          ? { ...s, elements: s.elements.filter((el) => el.id !== elementId) }
          : s
      ),
    }));
  };

  const handleAddSlide = () => {
    const now = Date.now();
    const newSlide: SlideModel = {
      id: `slide-${now}`,
      layout: 'bullets',
      title: isRtl ? 'شريحة جديدة' : 'New Slide',
      elements: [
        {
          id: `el-${now}-2`,
          type: 'bullet',
          content: isRtl ? 'أضف الفكرة الرئيسية هنا.' : 'Key bullet point or highlight.',
        },
      ],
    };
    setDeck((prev) => ({
      ...prev,
      updatedAt: now,
      slides: [...prev.slides, newSlide],
    }));
    setActiveSlideIndex(deck.slides.length);
  };

  const handleDuplicateSlide = (index: number) => {
    const target = deck.slides[index];
    if (!target) return;
    const now = Date.now();
    const copy: SlideModel = {
      ...target,
      id: `slide-${now}`,
      title: `${target.title} (${isRtl ? 'نسخة' : 'Copy'})`,
      elements: target.elements.map((el, i) => ({ ...el, id: `el-${now}-${i}` })),
    };
    const nextSlides = [...deck.slides];
    nextSlides.splice(index + 1, 0, copy);
    setDeck((prev) => ({
      ...prev,
      updatedAt: now,
      slides: nextSlides,
    }));
    setActiveSlideIndex(index + 1);
  };

  const handleDeleteSlide = (index: number) => {
    if (deck.slides.length <= 1) return;
    setDeck((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      slides: prev.slides.filter((_, i) => i !== index),
    }));
    setActiveSlideIndex(Math.max(0, index - 1));
  };

  const handleExportPptx = async () => {
    if (isExportingPptx) return;
    setIsExportingPptx(true);
    try {
      const pptxModule = await import('pptxgenjs');
      const PptxGen = pptxModule.default;
      const pptx = new PptxGen();
      pptx.layout = 'LAYOUT_16x9';

      for (const slideModel of deck.slides) {
        const slide = pptx.addSlide();
        slide.background = { color: currentTheme.bgHex };
        slide.addText(slideModel.title, {
          x: 0.8,
          y: 0.7,
          w: '85%',
          h: 1.0,
          fontSize: 30,
          bold: true,
          fontFace: currentTheme.pptFontFace,
          color: currentTheme.titleHex,
          rtlMode: isRtl,
        });

        let yPos = 1.9;
        for (const el of slideModel.elements) {
          if (el.type === 'bullet' || el.type === 'kpi' || el.type === 'text') {
            slide.addText(`• ${el.content}`, {
              x: 1.0,
              y: yPos,
              w: '80%',
              h: 0.55,
              fontSize: 18,
              fontFace: currentTheme.pptFontFace,
              color: currentTheme.bodyHex,
              rtlMode: isRtl,
            });
            yPos += 0.65;
          } else if (el.type === 'subtitle') {
            slide.addText(el.content, {
              x: 0.8,
              y: 1.65,
              w: '85%',
              h: 0.7,
              fontSize: 20,
              fontFace: currentTheme.pptFontFace,
              color: currentTheme.bodyHex,
              rtlMode: isRtl,
            });
            yPos = Math.max(yPos, 2.5);
          }
        }
        if (slideModel.notes?.trim()) {
          slide.addNotes(slideModel.notes);
        }
      }

      await pptx.writeFile({ fileName: `${deck.title.replace(/\s+/g, '_')}.pptx` });
    } finally {
      setIsExportingPptx(false);
    }
  };

  const handleExportHtml = () => {
    const html = `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}" dir="${isRtl ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(deck.title)}</title>
<style>
body { font-family: ${currentTheme.bodyFontCss}; background: #09090b; color: #f4f4f5; margin: 0; padding: 40px; display: flex; flex-direction: column; gap: 48px; align-items: center; }
.slide { width: 960px; max-width: 100%; min-height: 540px; background: #${currentTheme.bgHex}; color: #${currentTheme.titleHex}; border: 1px solid #${currentTheme.accentHex}44; border-radius: 16px; padding: 60px; box-sizing: border-box; display: flex; flex-direction: column; justify-content: center; box-shadow: 0 20px 40px rgba(0,0,0,0.45); }
h1 { font-family: ${currentTheme.displayFontCss}; font-size: 40px; margin: 0 0 20px 0; color: #${currentTheme.titleHex}; }
p, li { font-size: 21px; color: #${currentTheme.bodyHex}; line-height: 1.6; }
ul { padding-inline-start: 24px; margin: 0; }
li::marker { color: #${currentTheme.accentHex}; }
</style>
</head>
<body>
<h1>${escapeHtml(deck.title)}</h1>
${deck.slides
  .map(
    (s) => `
<div class="slide">
  <h1>${escapeHtml(s.title)}</h1>
  <ul>
    ${s.elements.map((e) => `<li>${escapeHtml(e.content)}</li>`).join('')}
  </ul>
</div>
`
  )
  .join('')}
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${deck.title.toLowerCase().replace(/\s+/g, '-')}-deck.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const PrevIcon = isRtl ? ChevronRight : ChevronLeft;
  const NextIcon = isRtl ? ChevronLeft : ChevronRight;

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-sm">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{ui.badge}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-600 dark:text-amber-300">
              <Crown className="h-3.5 w-3.5" />
              <span>{getThemeLabel(currentTheme.id, ui)}</span>
            </span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">{ui.title}</h1>
          <p className="text-xs text-[var(--text-secondary)] sm:text-sm">{ui.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('outline')}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--btn-primary)] cursor-pointer"
          >
            <FileText className="h-4 w-4 text-[var(--accent-text)]" />
            <span>{ui.tabOutline}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsPresenting(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--btn-primary)] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--btn-primary-hover)] cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>{ui.presentBtn}</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] pb-3">
        {(
          [
            { key: 'editor', label: ui.tabEditor, icon: Sliders },
            { key: 'outline', label: ui.tabOutline, icon: FileText },
            { key: 'themes', label: ui.tabThemes, icon: Palette },
            { key: 'export', label: ui.tabExport, icon: Download },
            { key: 'ai', label: ui.tabAi, icon: Sparkles },
          ] as const
        ).map(({ key: tabKey, label, icon: Icon }) => {
          const active = activeTab === tabKey;
          return (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      {activeTab === 'editor' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Slide Thumbnail Rail */}
          <div className="space-y-3 lg:col-span-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                {ui.slidesCountLabel} ({deck.slides.length})
              </h3>
              <button
                type="button"
                onClick={handleAddSlide}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{ui.addSlideBtn}</span>
              </button>
            </div>

            <div className="max-h-[540px] space-y-2 overflow-y-auto pe-1">
              {deck.slides.map((s, idx) => {
                const isSelected = safeIndex === idx;
                return (
                  <div
                    key={s.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiveSlideIndex(idx)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveSlideIndex(idx);
                      }
                    }}
                    className={`group relative flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-3 transition ${
                      isSelected
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/60 shadow-sm'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-page)] font-mono text-[11px] font-bold text-[var(--text-secondary)]">
                        {idx + 1}
                      </span>
                      <span className="truncate text-xs font-semibold text-[var(--text-primary)]">{s.title}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                      <button
                        type="button"
                        aria-label={ui.duplicateSlideBtn}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDuplicateSlide(idx);
                        }}
                        className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      {deck.slides.length > 1 && (
                        <button
                          type="button"
                          aria-label={ui.deleteSlideBtn}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteSlide(idx);
                          }}
                          className="rounded-lg p-1 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Canvas & Inspector */}
          <div className="space-y-4 lg:col-span-9">
            {/* Instant 1-Click Quick Luxury Theme Bar */}
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
              <span className="text-xs font-bold text-[var(--text-secondary)] me-1">{ui.quickThemeLabel}</span>
              {luxuryThemes.map((preset) => {
                const active = deck.theme === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectTheme(preset.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)] shadow-xs'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:border-[var(--btn-primary)]/50'
                    }`}
                  >
                    <span className="flex items-center -space-x-1 rtl:space-x-reverse">
                      <span
                        className="h-3 w-3 rounded-full border border-white/30"
                        style={{ backgroundColor: preset.swatches[0] }}
                      />
                      <span
                        className="h-3 w-3 rounded-full border border-white/30"
                        style={{ backgroundColor: preset.swatches[1] }}
                      />
                    </span>
                    <span>{getThemeLabel(preset.id, ui)}</span>
                  </button>
                );
              })}
            </div>

            {/* Live Slide Preview Canvas */}
            <div
              className={`aspect-video w-full rounded-2xl border p-8 sm:p-12 flex flex-col justify-center shadow-2xl transition-colors ${currentTheme.bgClass}`}
              style={{ fontFamily: currentTheme.bodyFontCss }}
            >
              <div className="mb-4 flex items-center justify-between gap-2">
                <span className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-[11px] font-bold ${currentTheme.badgeClass}`}>
                  {safeIndex + 1} / {deck.slides.length}
                </span>
              </div>
              <h2
                className={`text-2xl sm:text-3xl font-extrabold tracking-tight mb-6 ${currentTheme.textClass}`}
                style={{ fontFamily: currentTheme.displayFontCss }}
              >
                {currentSlide.title}
              </h2>
              <ul className="space-y-3">
                {currentSlide.elements.map((el) => (
                  <li key={el.id} className={`text-base sm:text-lg flex items-start gap-3 ${currentTheme.subTextClass}`}>
                    <span className={`mt-2 h-2 w-2 rounded-full shrink-0 ${currentTheme.bulletDotClass}`} />
                    <span>{el.content}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Slide Content & Notes Inspector */}
            <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <input
                type="text"
                value={currentSlide.title}
                onChange={(e) => handleUpdateSlideTitle(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2.5 text-sm font-bold text-[var(--text-primary)]"
                placeholder="Slide Title..."
              />

              <div className="space-y-2">
                {currentSlide.elements.map((el) => (
                  <div key={el.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={el.content}
                      onChange={(e) => handleUpdateElementContent(el.id, e.target.value)}
                      className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs text-[var(--text-primary)]"
                    />
                    <button
                      type="button"
                      aria-label={ui.deleteSlideBtn}
                      onClick={() => handleRemoveElement(el.id)}
                      className="rounded-lg border border-[var(--border-subtle)] p-2 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={handleAddBullet}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{ui.addBulletBtn}</span>
                </button>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]">
                  {ui.notesLabel}
                </label>
                <textarea
                  rows={2}
                  value={currentSlide.notes ?? ''}
                  onChange={(e) => handleUpdateSlideNotes(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs text-[var(--text-primary)]"
                  placeholder={ui.notesLabel}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'outline' && (
        <div className="space-y-6">
          {/* Executive Templates Library */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">{ui.templatesHeading}</h3>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{ui.templatesSubheading}</p>
              </div>
              <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
                <button
                  type="button"
                  onClick={() => setOutlineLang('ar')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    outlineLang === 'ar'
                      ? 'bg-[var(--btn-primary)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {ui.outlineLangAr}
                </button>
                <button
                  type="button"
                  onClick={() => setOutlineLang('en')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    outlineLang === 'en'
                      ? 'bg-[var(--btn-primary)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {ui.outlineLangEn}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {EXECUTIVE_TEMPLATES.map((tpl) => {
                const tplTheme = PITCH_DECK_THEMES.find((t) => t.id === tpl.suggestedTheme) || PITCH_DECK_THEMES[0];
                const title = getTemplateLabel(tpl.id, ui);
                const subtitle = outlineLang === 'ar' ? tpl.subtitleAr : tpl.subtitleEn;
                return (
                  <div
                    key={tpl.id}
                    className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 transition hover:border-[var(--btn-primary)]/60"
                  >
                    <div className="space-y-2.5">
                      <div className={`rounded-xl border px-3 py-2.5 ${tplTheme.bgClass}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase opacity-80">
                            {getThemeLabel(tpl.suggestedTheme, ui)}
                          </span>
                          <span className="flex items-center gap-1">
                            {tplTheme.swatches.map((hex) => (
                              <span
                                key={hex}
                                className="h-2.5 w-2.5 rounded-full border border-white/40"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </span>
                        </div>
                        <div
                          className={`mt-2 text-xs font-bold line-clamp-1 ${tplTheme.textClass}`}
                          style={{ fontFamily: tplTheme.displayFontCss }}
                        >
                          {outlineLang === 'ar' ? tpl.titleAr : tpl.titleEn}
                        </div>
                      </div>

                      <h4 className="text-sm font-bold text-[var(--text-primary)]">{title}</h4>
                      <p className="text-xs leading-relaxed text-[var(--text-secondary)] line-clamp-2">
                        {subtitle}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleApplyTemplate(tpl)}
                      className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--btn-primary)] px-3 py-2 text-xs font-bold text-white hover:bg-[var(--btn-primary-hover)] cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{ui.applyTemplateBtn}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Markdown / Text Outline Editor */}
          <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">{ui.importMdBtn}</h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {isRtl
                    ? 'الصق الهيكل أو نص Markdown أدناه. استخدم # لعنوان العرض، ## لعناوين الشرائح، و - للنقاط.'
                    : 'Paste your outline or Markdown below. Use # for deck title, ## for slide headings, and - for bullets.'}
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--btn-primary)]">
                <Upload className="h-3.5 w-3.5" />
                <span>{ui.importFileBtn}</span>
                <input
                  type="file"
                  accept=".md,.txt,.markdown"
                  onChange={(e) => void handleImportOutlineFile(e)}
                  className="sr-only"
                />
              </label>
            </div>
            <textarea
              rows={12}
              dir="auto"
              value={outlineText}
              onChange={(e) => setOutlineText(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 font-mono text-xs text-[var(--text-primary)]"
            />
            <button
              type="button"
              onClick={() => {
                const newDeck = parseMarkdownOutlineToDeck(outlineText, deck.title, deck.theme);
                setDeck(newDeck);
                setActiveSlideIndex(0);
                setActiveTab('editor');
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--btn-primary)] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--btn-primary-hover)] cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              <span>{ui.buildDeckBtn}</span>
            </button>
          </div>
        </div>
      )}

      {activeTab === 'themes' && (
        <div className="space-y-8">
          {/* 8 Curated Luxury Themes */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Crown className="h-4 w-4 text-amber-500" />
              <h3 className="text-base font-bold text-[var(--text-primary)]">{ui.luxuryThemesHeading}</h3>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {luxuryThemes.map((preset) => {
                const selected = deck.theme === preset.id;
                const label = getThemeLabel(preset.id, ui);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectTheme(preset.id)}
                    className={`flex flex-col items-start gap-3 rounded-2xl border p-4 text-start transition cursor-pointer ${
                      selected
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/40 shadow-md'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--btn-primary)]/50'
                    }`}
                  >
                    <div
                      className={`aspect-video w-full rounded-xl border p-4 flex flex-col justify-between ${preset.bgClass}`}
                      style={{ fontFamily: preset.bodyFontCss }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${preset.badgeClass}`}>
                          LUXURY
                        </span>
                        <span className="flex items-center gap-1">
                          {preset.swatches.map((hex) => (
                            <span
                              key={hex}
                              className="h-2.5 w-2.5 rounded-full border border-white/40"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </span>
                      </div>
                      <div>
                        <div
                          className={`text-sm font-bold line-clamp-1 ${preset.textClass}`}
                          style={{ fontFamily: preset.displayFontCss }}
                        >
                          {label}
                        </div>
                        <div className={`mt-1 text-[11px] ${preset.subTextClass}`}>16:9 · {preset.pptFontFace}</div>
                      </div>
                    </div>
                    <div className="flex w-full items-center justify-between text-xs font-bold text-[var(--text-primary)]">
                      <span className="truncate">{label}</span>
                      {selected && (
                        <span className="inline-flex items-center gap-1 text-[var(--accent-text)]">
                          <Check className="h-3.5 w-3.5" />
                          <span>{ui.activeLabel}</span>
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6 Classic Themes */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-[var(--text-secondary)]">{ui.classicThemesHeading}</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {classicThemes.map((preset) => {
                const selected = deck.theme === preset.id;
                const label = getThemeLabel(preset.id, ui);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectTheme(preset.id)}
                    className={`flex flex-col items-start gap-3 rounded-2xl border p-4 text-start transition cursor-pointer ${
                      selected
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/40 shadow-md'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--btn-primary)]/50'
                    }`}
                  >
                    <div className={`aspect-video w-full rounded-xl border p-4 flex flex-col justify-center ${preset.bgClass}`}>
                      <div className={`text-sm font-bold ${preset.textClass}`}>{label}</div>
                      <div className={`mt-1 text-xs ${preset.subTextClass}`}>16:9 Slide Preview</div>
                    </div>
                    <div className="flex w-full items-center justify-between text-xs font-bold text-[var(--text-primary)]">
                      <span>{label}</span>
                      {selected && <span className="text-[var(--accent-text)]">{ui.activeLabel}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'export' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">{ui.pptxCardTitle}</h3>
            <p className="text-xs text-[var(--text-secondary)]">{ui.pptxCardDesc}</p>
            <button
              type="button"
              disabled={isExportingPptx}
              onClick={() => void handleExportPptx()}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--btn-primary)] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--btn-primary-hover)] disabled:opacity-50 w-full justify-center cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{isExportingPptx ? ui.exportingLabel : ui.exportPptxBtn}</span>
            </button>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">{ui.htmlCardTitle}</h3>
            <p className="text-xs text-[var(--text-secondary)]">{ui.htmlCardDesc}</p>
            <button
              type="button"
              onClick={handleExportHtml}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--btn-primary)] w-full justify-center cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{ui.exportHtmlBtn}</span>
            </button>
          </div>
        </div>
      )}

      {activeTab === 'ai' && (
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">{ui.tabAi}</h3>
          <p className="text-xs text-[var(--text-secondary)]">{ui.aiNotice}</p>
          <input
            type="text"
            placeholder={ui.aiPromptLabel}
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-xs text-[var(--text-primary)]"
          />
          <button
            type="button"
            onClick={() => {
              if (!aiPrompt.trim()) return;
              setIsAiLoading(true);
              window.setTimeout(() => {
                const outline = isRtl
                  ? `# ${aiPrompt}\n## نظرة عامة والمشكلة\n- تحديد الفرصة السوقية بدقة\n- معالجة التحديات التشغيلية\n## الحل والقيمة المضافة\n- تنفيذ سريع قابل للقياس\n- نتائج واضحة للعملاء والشركاء\n## المؤشرات والخطوات القادمة\n- خارطة تنفيذ خلال 90 يوماً`
                  : `# ${aiPrompt}\n## Overview & Opportunity\n- Clear problem statement and strategic context\n- Underserved customer segment\n## Solution & Key Advantages\n- Measurable execution roadmap\n- Differentiated operational edge\n## Metrics & Next Steps\n- 90-day rollout milestones`;
                const generated = parseMarkdownOutlineToDeck(outline, aiPrompt, deck.theme);
                setOutlineText(outline);
                setDeck(generated);
                setActiveSlideIndex(0);
                setIsAiLoading(false);
                setActiveTab('editor');
              }, 250);
            }}
            disabled={isAiLoading}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--btn-primary)] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[var(--btn-primary-hover)] disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            <span>{isAiLoading ? ui.generatingLabel : ui.aiGenerateBtn}</span>
          </button>
        </div>
      )}

      {/* Fullscreen Presenter Mode Modal */}
      {isPresenting && (
        <div
          className={`fixed inset-0 z-50 flex flex-col p-6 sm:p-10 ${currentTheme.bgClass}`}
          style={{ fontFamily: currentTheme.bodyFontCss }}
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <span className="font-mono text-sm opacity-75">
              {safeIndex + 1} / {deck.slides.length}
            </span>
            <button
              type="button"
              aria-label="Close presentation"
              onClick={() => setIsPresenting(false)}
              className="rounded-xl bg-white/10 p-2 hover:bg-white/20 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-12 text-center">
            <h1
              className={`text-3xl sm:text-5xl font-extrabold tracking-tight mb-8 ${currentTheme.textClass}`}
              style={{ fontFamily: currentTheme.displayFontCss }}
            >
              {currentSlide.title}
            </h1>
            <ul className="space-y-4 max-w-2xl text-start">
              {currentSlide.elements.map((el) => (
                <li key={el.id} className={`text-lg sm:text-2xl flex items-start gap-4 ${currentTheme.subTextClass}`}>
                  <span className={`mt-2.5 h-3 w-3 rounded-full shrink-0 ${currentTheme.bulletDotClass}`} />
                  <span>{el.content}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-center justify-between border-t border-white/10 pt-4">
            <button
              type="button"
              disabled={safeIndex <= 0}
              onClick={() => setActiveSlideIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-bold disabled:opacity-40 cursor-pointer"
            >
              <PrevIcon className="h-4 w-4" />
              <span>{ui.previousBtn}</span>
            </button>
            <button
              type="button"
              disabled={safeIndex >= deck.slides.length - 1}
              onClick={() => setActiveSlideIndex((i) => Math.min(deck.slides.length - 1, i + 1))}
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-bold disabled:opacity-40 cursor-pointer"
            >
              <span>{ui.nextBtn}</span>
              <NextIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
