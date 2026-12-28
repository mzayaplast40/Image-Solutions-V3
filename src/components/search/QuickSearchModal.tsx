import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUpLeft,
  ArrowUpRight,
  Clock,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  Moon,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Type,
  Workflow,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { EXCELLENCE_STRINGS } from '../../i18n/excellenceStrings.ts';
import { emitToast } from '../../lib/toastBus.ts';
import { readLocalImpact, resetLocalImpact } from '../../lib/localImpactStore.ts';
import { getToolSeoHref } from '../../config/seo-tools-config.ts';
import { extractLangPrefix, getLanguageMeta } from '../../i18n/languages.ts';
import { getLocalizedTool } from '../../i18n/toolCatalogTranslations.ts';
import { searchTools } from '../../lib/search.ts';
import { TOOLS } from '../../registry/tools.ts';
import type { Language, SectionId, ToolDefinition } from '../../types/tools.ts';
import { ColorDesignSectionIcon } from '../icons/ColorDesignIcons.tsx';
import { NeumorphicSearchInput } from './NeumorphicSearchInput.tsx';

const QUICK_POPULAR_IDS = [
  'compress-image',
  'resize-image',
  'convert-image',
  'remove-solid-background',
  'compress-pdf',
  'merge-pdf',
  'pdf-editor',
  'word-pdf-converter',
];

const QUICK_SEARCH_EVENT = 'image-solutions:open-quick-search';

const SECTION_ICONS: Record<SectionId, typeof ImageIcon> = {
  image: ImageIcon,
  pdf: FileText,
  file: FolderKanban,
  text: Type,
  excel: FileSpreadsheet,
  'color-design': ImageIcon,
};

interface QuickSearchLabels {
  resultsCount: (n: number) => string;
  favoritesRecentPopular: string;
  popularTools: string;
  emptyTitle: (q: string) => string;
  emptyHint: string;
  navHint: string;
  openHint: string;
  closeHint: string;
  quickJumpHint: string;
}

const PALETTE_LABELS: Record<Language, QuickSearchLabels> = {
  ar: {
    resultsCount: (n) => `نتائج البحث (${n})`,
    favoritesRecentPopular: 'المفضلة والأخيرة والأكثر استخداماً',
    popularTools: 'الأدوات الشائعة',
    emptyTitle: (q) => `لا توجد أدوات مطابقة لـ «${q}»`,
    emptyHint: 'جرّب كلمات مثل: تصغير، ازالة خلفية، ضغط، قص، تحويل، PDF، ألوان',
    navHint: 'للتنقل',
    openHint: 'للفتح',
    closeHint: 'للإغلاق',
    quickJumpHint: 'قفز سريع',
  },
  en: {
    resultsCount: (n) => `Search results (${n})`,
    favoritesRecentPopular: 'Favorites, Recent & Popular',
    popularTools: 'Popular Tools',
    emptyTitle: (q) => `No tools matched "${q}"`,
    emptyHint: 'Try keywords like: compress, resize, remove bg, crop, convert, PDF, colors',
    navHint: 'Navigate',
    openHint: 'Open',
    closeHint: 'Close',
    quickJumpHint: 'Quick jump',
  },
  es: {
    resultsCount: (n) => `Resultados (${n})`,
    favoritesRecentPopular: 'Favoritas, recientes y populares',
    popularTools: 'Herramientas populares',
    emptyTitle: (q) => `Sin herramientas para "${q}"`,
    emptyHint: 'Prueba: comprimir, redimensionar, convertir, PDF, colores',
    navHint: 'Navegar',
    openHint: 'Abrir',
    closeHint: 'Cerrar',
    quickJumpHint: 'Acceso rápido',
  },
  fr: {
    resultsCount: (n) => `Résultats (${n})`,
    favoritesRecentPopular: 'Favoris, récents et populaires',
    popularTools: 'Outils populaires',
    emptyTitle: (q) => `Aucun outil trouvé pour « ${q} »`,
    emptyHint: 'Essayez : compresser, redimensionner, convertir, PDF, couleurs',
    navHint: 'Naviguer',
    openHint: 'Ouvrir',
    closeHint: 'Fermer',
    quickJumpHint: 'Accès rapide',
  },
  de: {
    resultsCount: (n) => `Suchergebnisse (${n})`,
    favoritesRecentPopular: 'Favoriten, zuletzt & beliebt',
    popularTools: 'Beliebte Tools',
    emptyTitle: (q) => `Keine Tools für „${q}“ gefunden`,
    emptyHint: 'Versuche: komprimieren, skalieren, konvertieren, PDF, Farben',
    navHint: 'Navigieren',
    openHint: 'Öffnen',
    closeHint: 'Schließen',
    quickJumpHint: 'Schnellwahl',
  },
  it: {
    resultsCount: (n) => `Risultati (${n})`,
    favoritesRecentPopular: 'Preferiti, recenti e popolari',
    popularTools: 'Strumenti popolari',
    emptyTitle: (q) => `Nessuno strumento per "${q}"`,
    emptyHint: 'Prova: comprimi, ridimensiona, converti, PDF, colori',
    navHint: 'Naviga',
    openHint: 'Apri',
    closeHint: 'Chiudi',
    quickJumpHint: 'Scelta rapida',
  },
  pt: {
    resultsCount: (n) => `Resultados (${n})`,
    favoritesRecentPopular: 'Favoritas, recentes e populares',
    popularTools: 'Ferramentas populares',
    emptyTitle: (q) => `Nenhuma ferramenta para "${q}"`,
    emptyHint: 'Tente: comprimir, redimensionar, converter, PDF, cores',
    navHint: 'Navegar',
    openHint: 'Abrir',
    closeHint: 'Fechar',
    quickJumpHint: 'Acesso rápido',
  },
  ru: {
    resultsCount: (n) => `Результаты (${n})`,
    favoritesRecentPopular: 'Избранное, недавние и популярные',
    popularTools: 'Популярные инструменты',
    emptyTitle: (q) => `Ничего не найдено для «${q}»`,
    emptyHint: 'Попробуйте: сжать, размер, конвертер, PDF, цвета',
    navHint: 'Навигация',
    openHint: 'Открыть',
    closeHint: 'Закрыть',
    quickJumpHint: 'Быстрый переход',
  },
  zh: {
    resultsCount: (n) => `搜索结果 (${n})`,
    favoritesRecentPopular: '收藏、最近与常用',
    popularTools: '热门工具',
    emptyTitle: (q) => `未找到与“${q}”匹配的工具`,
    emptyHint: '试试：压缩、调整大小、转换、PDF、颜色',
    navHint: '切换',
    openHint: '打开',
    closeHint: '关闭',
    quickJumpHint: '快捷打开',
  },
  ja: {
    resultsCount: (n) => `検索結果 (${n})`,
    favoritesRecentPopular: 'お気に入り・最近・人気',
    popularTools: '人気のツール',
    emptyTitle: (q) => `「${q}」に一致するツールはありません`,
    emptyHint: '例：圧縮、リサイズ、変換、PDF、色',
    navHint: '移動',
    openHint: '開く',
    closeHint: '閉じる',
    quickJumpHint: 'クイック選択',
  },
  ko: {
    resultsCount: (n) => `검색 결과 (${n})`,
    favoritesRecentPopular: '즐겨찾기 · 최근 · 인기',
    popularTools: '인기 도구',
    emptyTitle: (q) => `"${q}"에 맞는 도구가 없습니다`,
    emptyHint: '예: 압축, 크기 조정, 변환, PDF, 색상',
    navHint: '이동',
    openHint: '열기',
    closeHint: '닫기',
    quickJumpHint: '빠른 실행',
  },
  hi: {
    resultsCount: (n) => `खोज परिणाम (${n})`,
    favoritesRecentPopular: 'पसंदीदा, हाल ही के और लोकप्रिय',
    popularTools: 'लोकप्रिय टूल',
    emptyTitle: (q) => `"${q}" के लिए कोई टूल नहीं मिला`,
    emptyHint: 'आज़माएँ: कंप्रेस, रीसाइज़, PDF, कन्वर्ट, रंग',
    navHint: 'नेविगेट',
    openHint: 'खोलें',
    closeHint: 'बंद करें',
    quickJumpHint: 'त्वरित खोलें',
  },
  bn: {
    resultsCount: (n) => `অনুসন্ধান ফলাফল (${n})`,
    favoritesRecentPopular: 'পছন্দসই, সাম্প্রতিক ও জনপ্রিয়',
    popularTools: 'জনপ্রিয় টুলস',
    emptyTitle: (q) => `"${q}" এর জন্য কোনো টুল পাওয়া যায়নি`,
    emptyHint: 'চেষ্টা করুন: compress, resize, PDF, convert, colors',
    navHint: 'নেভিগেট',
    openHint: 'খুলুন',
    closeHint: 'বন্ধ করুন',
    quickJumpHint: 'দ্রুত খুলুন',
  },
  tr: {
    resultsCount: (n) => `Sonuçlar (${n})`,
    favoritesRecentPopular: 'Favoriler, Son Kullanılanlar ve Popüler',
    popularTools: 'Popüler Araçlar',
    emptyTitle: (q) => `"${q}" ile eşleşen araç bulunamadı`,
    emptyHint: 'Dene: sıkıştır, boyutlandır, dönüştür, PDF, renkler',
    navHint: 'Gezin',
    openHint: 'Aç',
    closeHint: 'Kapat',
    quickJumpHint: 'Hızlı aç',
  },
  id: {
    resultsCount: (n) => `Hasil pencarian (${n})`,
    favoritesRecentPopular: 'Favorit, Terbaru & Populer',
    popularTools: 'Alat Populer',
    emptyTitle: (q) => `Tidak ada alat untuk "${q}"`,
    emptyHint: 'Coba: kompres, ubah ukuran, konversi, PDF, warna',
    navHint: 'Navigasi',
    openHint: 'Buka',
    closeHint: 'Tutup',
    quickJumpHint: 'Pintasan',
  },
  ur: {
    resultsCount: (n) => `تلاش کے نتائج (${n})`,
    favoritesRecentPopular: 'پسندیدہ، حالیہ اور مقبول',
    popularTools: 'مقبول ٹولز',
    emptyTitle: (q) => `«${q}» کے لیے کوئی ٹول نہیں ملا`,
    emptyHint: 'آزمائیں: کمپریس، سائز، کراپ، کنورٹ، PDF، رنگ',
    navHint: 'منتقل ہوں',
    openHint: 'کھولیں',
    closeHint: 'بند کریں',
    quickJumpHint: 'فوری رسائی',
  },
};

export function openQuickSearchModal() {
  window.dispatchEvent(new CustomEvent(QUICK_SEARCH_EVENT));
}

function renderSectionBadge(section: SectionId) {
  if (section === 'color-design') {
    return <ColorDesignSectionIcon className="h-8 w-8 shrink-0 drop-shadow-sm" />;
  }
  const Icon = SECTION_ICONS[section];
  return (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--purple-panel)] text-[var(--accent-text)]">
      <Icon className="h-4 w-4" aria-hidden="true" />
    </div>
  );
}

export function QuickSearchModal() {
  const {
    lang,
    t,
    ui,
    theme,
    toggleTheme,
    favoriteToolIds,
    recentToolIds,
    clearRecentTools,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const activeLangPrefix = extractLangPrefix(location.pathname);
  const isRtl = getLanguageMeta(lang).dir === 'rtl';
  const labels = PALETTE_LABELS[lang] ?? PALETTE_LABELS.en;
  const eco = EXCELLENCE_STRINGS[lang];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => {
          const next = !prev;
          if (next) {
            setQuery('');
            setActiveIndex(0);
          }
          return next;
        });
      } else if (e.key === 'Escape' && open) {
        e.preventDefault();
        setOpen(false);
      }
    };

    const onCustomOpen = () => {
      setOpen(true);
      setQuery('');
      setActiveIndex(0);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(QUICK_SEARCH_EVENT, onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(QUICK_SEARCH_EVENT, onCustomOpen);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(id);
  }, [open]);

  const toolById = useMemo(() => new Map(TOOLS.map((tool) => [tool.id, tool])), []);
  const favoriteSet = useMemo(() => new Set(favoriteToolIds), [favoriteToolIds]);

  const displayedTools = useMemo<ToolDefinition[]>(() => {
    if (query.trim()) {
      return searchTools(query, { onlyAvailable: true, limit: 9 }).map((r) => r.tool);
    }
    const seen = new Set<string>();
    const list: ToolDefinition[] = [];
    for (const id of favoriteToolIds) {
      const tool = toolById.get(id);
      if (tool && tool.status === 'available' && !seen.has(tool.id)) {
        seen.add(tool.id);
        list.push(tool);
      }
    }
    for (const id of recentToolIds) {
      const tool = toolById.get(id);
      if (tool && tool.status === 'available' && !seen.has(tool.id)) {
        seen.add(tool.id);
        list.push(tool);
      }
    }
    for (const id of QUICK_POPULAR_IDS) {
      const tool = toolById.get(id);
      if (tool && tool.status === 'available' && !seen.has(tool.id)) {
        seen.add(tool.id);
        list.push(tool);
      }
    }
    return list.slice(0, 9);
  }, [query, favoriteToolIds, recentToolIds, toolById]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  if (!open) return null;

  const ArrowIcon = isRtl ? ArrowUpLeft : ArrowUpRight;

  const quickCommands = useMemo(() => {
    const impact = readLocalImpact();
    const list: Array<{
      id: string;
      label: string;
      keywords: string;
      icon: typeof Moon;
      run: () => void;
    }> = [
      {
        id: 'toggle-theme',
        label: theme === 'dark' ? eco.cmdToggleThemeLight : eco.cmdToggleThemeDark,
        keywords: 'theme dark light mode مظهر ليلي نهاري داكن فاتح',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => {
          toggleTheme();
          emitToast(eco.cmdThemeSwitchedToast, 'amber');
        },
      },
      {
        id: 'go-workflows',
        label: eco.cmdGoWorkflows,
        keywords: 'workflow recipes مسارات عمل جاهزة',
        icon: Workflow,
        run: () => {
          const homePath = activeLangPrefix ? `/${activeLangPrefix}` : '/';
          navigate(homePath);
          window.setTimeout(() => {
            document.getElementById('quick-workflows-heading')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 160);
        },
      },
      {
        id: 'go-search',
        label: eco.cmdGoSearch,
        keywords: 'search all بحث الكل',
        icon: Search,
        run: () => {
          navigate(activeLangPrefix ? `/${activeLangPrefix}/search` : '/search');
        },
      },
    ];
    if (recentToolIds.length > 0) {
      list.push({
        id: 'clear-history',
        label: eco.cmdClearHistory,
        keywords: 'clear history recent مسح سجل اخيرة',
        icon: Trash2,
        run: () => clearRecentTools(),
      });
    }
    if (impact.filesProcessed > 0) {
      list.push({
        id: 'reset-impact',
        label: eco.cmdResetImpact,
        keywords: 'reset stats impact counter تصفير عداد احصاءات',
        icon: RotateCcw,
        run: () => {
          resetLocalImpact();
          emitToast(eco.impactResetToast, 'accent');
        },
      });
    }
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.keywords.toLowerCase().includes(q)
    );
  }, [theme, eco, activeLangPrefix, navigate, recentToolIds.length, clearRecentTools, query, toggleTheme, open]);

  const handleSelect = (tool: ToolDefinition) => {
    setOpen(false);
    setQuery('');
    navigate(getToolSeoHref(tool, activeLangPrefix));
  };

  const handleRunCommand = (run: () => void) => {
    setOpen(false);
    setQuery('');
    run();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-9]$/.test(e.key)) {
      const idx = Number(e.key) - 1;
      const targetTool = displayedTools[idx];
      if (targetTool) {
        e.preventDefault();
        handleSelect(targetTool);
        return;
      }
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (displayedTools.length === 0) return;
      setActiveIndex((prev) => (prev + 1) % displayedTools.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (displayedTools.length === 0) return;
      setActiveIndex((prev) => (prev - 1 + displayedTools.length) % displayedTools.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = displayedTools[activeIndex];
      if (chosen) {
        handleSelect(chosen);
      } else if (quickCommands.length > 0) {
        handleRunCommand(quickCommands[0].run);
      } else if (query.trim()) {
        const searchBase = activeLangPrefix ? `/${activeLangPrefix}/search` : '/search';
        setOpen(false);
        navigate(`${searchBase}?q=${encodeURIComponent(query.trim())}`);
      }
    }
  };

  const hasPersonal = favoriteToolIds.length > 0 || recentToolIds.length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('البحث السريع في الأدوات', 'Quick Tool Search')}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[10vh] backdrop-blur-xs"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Row */}
        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5">
          <NeumorphicSearchInput
            ref={inputRef}
            size="lg"
            autoFocus
            value={query}
            onChange={setQuery}
            onKeyDown={handleInputKeyDown}
            ariaLabel={ui.searchPlaceholder || t('البحث السريع في الأدوات', 'Quick Tool Search')}
            clearLabel={t('مسح البحث', 'Clear search')}
          />
        </div>

        {/* Results */}
        <div className="max-h-[58vh] overflow-y-auto p-2">
          <div className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-[var(--text-secondary)]">
            {query.trim() ? (
              <>
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                <span>{labels.resultsCount(displayedTools.length)}</span>
              </>
            ) : (
              <>
                <Clock className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                <span>{hasPersonal ? labels.favoritesRecentPopular : labels.popularTools}</span>
              </>
            )}
          </div>

          {displayedTools.length > 0 ? (
            <ul className="space-y-1">
              {displayedTools.map((tool, idx) => {
                const isSelected = idx === activeIndex;
                const isFav = favoriteSet.has(tool.id);
                const localizedTool = getLocalizedTool(tool, lang);
                const visibleFormats = tool.supportedInputFormats.slice(0, 3);
                const extraFormatCount = Math.max(0, tool.supportedInputFormats.length - visibleFormats.length);
                return (
                  <li key={tool.id}>
                    <button
                      ref={(el) => {
                        itemRefs.current[idx] = el;
                      }}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelect(tool)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--purple-panel)]/55 text-[var(--text-primary)]'
                          : 'hover:bg-[var(--bg-surface)] text-[var(--text-primary)]'
                      }`}
                    >
                      {renderSectionBadge(tool.section)}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold">{localizedTool.name}</span>
                          {isFav && (
                            <Star
                              className="h-3.5 w-3.5 fill-amber-400 text-amber-400"
                              aria-hidden="true"
                            />
                          )}
                          <span className="text-[11px] text-[var(--text-secondary)]">·</span>
                          <span className="text-[11px] font-medium text-[var(--accent-text)]">
                            {localizedTool.category}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                          {localizedTool.shortDesc}
                        </p>
                        {visibleFormats.length > 0 && (
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            {visibleFormats.map((fmt) => (
                              <span
                                key={fmt}
                                dir="ltr"
                                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold uppercase text-[var(--text-secondary)]"
                              >
                                {fmt}
                              </span>
                            ))}
                            {extraFormatCount > 0 && (
                              <span
                                dir="ltr"
                                className="font-mono-tabular text-[10px] font-semibold text-[var(--text-secondary)]"
                              >
                                +{extraFormatCount}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {idx < 9 && (
                          <kbd
                            dir="ltr"
                            className="hidden sm:inline-flex items-center rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-[var(--text-secondary)]"
                          >
                            Alt+{idx + 1}
                          </kbd>
                        )}
                        <ArrowIcon className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : quickCommands.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {labels.emptyTitle(query)}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{labels.emptyHint}</p>
            </div>
          ) : null}

          {/* Command Palette Quick Actions */}
          {quickCommands.length > 0 && (
            <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
              <div className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold text-[var(--text-secondary)]">
                <Sparkles className="h-3.5 w-3.5 text-[var(--nav-hover-gold)]" aria-hidden="true" />
                <span>{eco.cmdSectionTitle}</span>
              </div>
              <div className="mt-1 grid grid-cols-1 gap-1 sm:grid-cols-2">
                {quickCommands.map((cmd) => {
                  const Icon = cmd.icon;
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      onClick={() => handleRunCommand(cmd.run)}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-transparent px-3 py-2 text-start text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--nav-hover-gold)]/45 hover:bg-[var(--bg-surface)] hover:text-[var(--nav-hover-gold)]"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
                      <span className="truncate">{cmd.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-[11px] text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-1.5 py-0.5 font-mono-tabular font-semibold">
                ↑↓
              </kbd>{' '}
              {labels.navHint}
            </span>
            <span>
              <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-1.5 py-0.5 font-mono-tabular font-semibold">
                ↵
              </kbd>{' '}
              {labels.openHint}
            </span>
            <span className="hidden sm:inline">
              <kbd
                dir="ltr"
                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-1.5 py-0.5 font-mono-tabular font-semibold"
              >
                Alt+1–9
              </kbd>{' '}
              {labels.quickJumpHint}
            </span>
            <span>
              <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-1.5 py-0.5 font-mono-tabular font-semibold">
                ESC
              </kbd>{' '}
              {labels.closeHint}
            </span>
          </div>
          <span dir="ltr" className="font-mono-tabular">
            Ctrl + K / ⌘K
          </span>
        </div>
      </div>
    </div>
  );
}
