import type { Language, ToolDefinition } from '../types/tools.ts';
import {
  CATEGORY_TRANSLATIONS,
  TOOL_STATUS_LABELS,
  type NonArEnLang,
} from './toolCatalogCategories.ts';
import { TOOL_CATALOG_ES_FR_DE_PT } from './toolCatalogEsFrDePt.ts';
import { TOOL_CATALOG_RU_TR_HI } from './toolCatalogRuTrHi.ts';
import { TOOL_CATALOG_ZH_JA_KO } from './toolCatalogZhJaKo.ts';
import { TOOL_CATALOG_IT_BN_ID } from './toolCatalogItBnId.ts';
import { TOOL_CATALOG_UR } from './toolCatalogUr.ts';
import { DIAGRAM_STUDIO_SEO_BY_LANG } from './diagramStudioStrings.ts';
import { AI_CAPTION_STUDIO_SEO } from './aiCaptionStudioStrings.ts';

export { TOOL_STATUS_LABELS } from './toolCatalogCategories.ts';

const ALL_NON_AR_EN_TOOLS: Record<NonArEnLang, Record<string, [string, string]>> = {
  ...TOOL_CATALOG_ES_FR_DE_PT,
  ...TOOL_CATALOG_RU_TR_HI,
  ...TOOL_CATALOG_ZH_JA_KO,
  ...TOOL_CATALOG_IT_BN_ID,
  ur: TOOL_CATALOG_UR,
};

export function getLocalizedCategory(
  categoryAr: string,
  categoryEn: string,
  lang: Language
): string {
  if (lang === 'ar') return categoryAr;
  if (lang === 'en') return categoryEn;
  return CATEGORY_TRANSLATIONS[lang]?.[categoryEn] ?? categoryEn;
}

export function getLocalizedTool(tool: ToolDefinition, lang: Language) {
  const statusLabels = TOOL_STATUS_LABELS[lang];
  const isAvailable = tool.status === 'available';
  const engineLabel =
    tool.engineLocation === 'server'
      ? statusLabels.serverEngine
      : statusLabels.localEngine;

  if (tool.id === 'diagram-studio' && DIAGRAM_STUDIO_SEO_BY_LANG[lang]) {
    const seoLoc = DIAGRAM_STUDIO_SEO_BY_LANG[lang];
    return {
      name: seoLoc.name,
      shortDesc: seoLoc.description,
      category: getLocalizedCategory(tool.categoryAr, tool.categoryEn, lang),
      statusLabel: isAvailable ? statusLabels.active : statusLabels.comingSoon,
      engineLabel,
    };
  }

  if (tool.id === 'ai-caption-studio' && AI_CAPTION_STUDIO_SEO[lang]) {
    const capLoc = AI_CAPTION_STUDIO_SEO[lang];
    return {
      name: capLoc.h1,
      shortDesc: capLoc.shortDesc,
      category: getLocalizedCategory(tool.categoryAr, tool.categoryEn, lang),
      statusLabel: isAvailable ? statusLabels.active : statusLabels.comingSoon,
      engineLabel,
    };
  }

  if (lang === 'ar') {
    return {
      name: tool.nameAr,
      shortDesc: tool.shortDescAr,
      category: tool.categoryAr,
      statusLabel: isAvailable ? statusLabels.active : statusLabels.comingSoon,
      engineLabel,
    };
  }

  if (lang === 'en') {
    return {
      name: tool.nameEn,
      shortDesc: tool.shortDescEn,
      category: tool.categoryEn,
      statusLabel: isAvailable ? statusLabels.active : statusLabels.comingSoon,
      engineLabel,
    };
  }

  const pair = ALL_NON_AR_EN_TOOLS[lang]?.[tool.id];
  return {
    name: pair?.[0] ?? tool.nameEn,
    shortDesc: pair?.[1] ?? tool.shortDescEn,
    category: getLocalizedCategory(tool.categoryAr, tool.categoryEn, lang),
    statusLabel: isAvailable ? statusLabels.active : statusLabels.comingSoon,
    engineLabel,
  };
}
