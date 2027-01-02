import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Cloud,
  FileCheck2,
  FlaskConical,
  HardDrive,
  Info,
  Maximize2,
  Minimize2,
  ShieldCheck,
  Star,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';
import { PWA_STRINGS } from '../i18n/pwaStrings.ts';
import { ECOSYSTEM_STRINGS } from '../i18n/ecosystemStrings.ts';
import { POLISH_STRINGS } from '../i18n/polishStrings.ts';
import { EXCELLENCE_STRINGS } from '../i18n/excellenceStrings.ts';
import { PHASE3_STRINGS } from '../i18n/phase3ViralAndSeoStrings.ts';
import { emitToast } from '../lib/toastBus.ts';
import { detectSampleKind, generateSampleFileForTool } from '../lib/sampleFileGenerator.ts';
import { ShareToolMenu } from '../components/workspace/ShareToolMenu.tsx';
import { MediaWorkspaceShell } from '../components/workspace/MediaWorkspaceShell.tsx';
import { NextStepChainingBar } from '../components/workspace/NextStepChainingBar.tsx';
import type { WorkbenchTab } from '../components/workspace/ImageWorkbench.tsx';

const AiImageGenerator = lazy(() =>
  import('../components/workspace/AiImageGenerator.tsx').then((m) => ({ default: m.AiImageGenerator }))
);
const Base64ImageWorkbench = lazy(() =>
  import('../components/workspace/Base64ImageWorkbench.tsx').then((m) => ({ default: m.Base64ImageWorkbench }))
);
const BatchWorkbench = lazy(() =>
  import('../components/workspace/BatchWorkbench.tsx').then((m) => ({ default: m.BatchWorkbench }))
);
const CollageWorkbench = lazy(() =>
  import('../components/workspace/CollageWorkbench.tsx').then((m) => ({ default: m.CollageWorkbench }))
);
const ColorExtractorWorkbench = lazy(() =>
  import('../components/workspace/ColorExtractorWorkbench.tsx').then((m) => ({ default: m.ColorExtractorWorkbench }))
);
const ConvertWorkbench = lazy(() =>
  import('../components/workspace/ConvertWorkbench.tsx').then((m) => ({ default: m.ConvertWorkbench }))
);
const ExifRemoverWorkbench = lazy(() =>
  import('../components/workspace/ExifRemoverWorkbench.tsx').then((m) => ({ default: m.ExifRemoverWorkbench }))
);
const FaviconGeneratorWorkbench = lazy(() =>
  import('../components/workspace/FaviconGeneratorWorkbench.tsx').then((m) => ({ default: m.FaviconGeneratorWorkbench }))
);
const GridSplitterWorkbench = lazy(() =>
  import('../components/workspace/GridSplitterWorkbench.tsx').then((m) => ({ default: m.GridSplitterWorkbench }))
);
const AudioVisualizerWorkbench = lazy(() =>
  import('../components/workspace/AudioVisualizerWorkbench.tsx').then((m) => ({
    default: m.AudioVisualizerWorkbench,
  }))
);
const LutGraderWorkbench = lazy(() =>
  import('../components/workspace/LutGraderWorkbench.tsx').then((m) => ({
    default: m.LutGraderWorkbench,
  }))
);
const FacePlateAnonymizerWorkbench = lazy(() =>
  import('../components/workspace/FacePlateAnonymizerWorkbench.tsx').then((m) => ({
    default: m.FacePlateAnonymizerWorkbench,
  }))
);
const LongScreenshotStitcherWorkbench = lazy(() =>
  import('../components/workspace/LongScreenshotStitcherWorkbench.tsx').then((m) => ({
    default: m.LongScreenshotStitcherWorkbench,
  }))
);
const SvgVectorizerWorkbench = lazy(() =>
  import('../components/workspace/SvgVectorizerWorkbench.tsx').then((m) => ({
    default: m.SvgVectorizerWorkbench,
  }))
);
const Parallax3dWorkbench = lazy(() =>
  import('../components/workspace/Parallax3dWorkbench.tsx').then((m) => ({
    default: m.Parallax3dWorkbench,
  }))
);
const ImageCompareWorkbench = lazy(() =>
  import('../components/workspace/ImageCompareWorkbench.tsx').then((m) => ({ default: m.ImageCompareWorkbench }))
);
const ImageToLinkWorkbench = lazy(() =>
  import('../components/workspace/ImageToLinkWorkbench.tsx').then((m) => ({ default: m.ImageToLinkWorkbench }))
);
const ImageWorkbench = lazy(() =>
  import('../components/workspace/ImageWorkbench.tsx').then((m) => ({ default: m.ImageWorkbench }))
);
const QrCodeLogoWorkbench = lazy(() =>
  import('../components/workspace/QrCodeLogoWorkbench.tsx').then((m) => ({ default: m.QrCodeLogoWorkbench }))
);
const ShadowMockupWorkbench = lazy(() =>
  import('../components/workspace/ShadowMockupWorkbench.tsx').then((m) => ({ default: m.ShadowMockupWorkbench }))
);
const SiteImageAuditWorkbench = lazy(() =>
  import('../components/workspace/SiteImageAuditWorkbench.tsx').then((m) => ({ default: m.SiteImageAuditWorkbench }))
);
const EcommerceProductStudioWorkbench = lazy(() =>
  import('../components/workspace/EcommerceProductStudioWorkbench.tsx').then((m) => ({
    default: m.EcommerceProductStudioWorkbench,
  }))
);
const SketchAndPixelWorkbench = lazy(() =>
  import('../components/workspace/SketchAndPixelWorkbench.tsx').then((m) => ({ default: m.SketchAndPixelWorkbench }))
);
const SolidBgRemoverWorkbench = lazy(() =>
  import('../components/workspace/SolidBgRemoverWorkbench.tsx').then((m) => ({ default: m.SolidBgRemoverWorkbench }))
);
const PdfPagesWorkbench = lazy(() =>
  import('../components/workspace/PdfPagesWorkbench.tsx').then((m) => ({ default: m.PdfPagesWorkbench }))
);
const PdfImagesWorkbench = lazy(() =>
  import('../components/workspace/PdfImagesWorkbench.tsx').then((m) => ({ default: m.PdfImagesWorkbench }))
);
const PdfOptimizeWorkbench = lazy(() =>
  import('../components/workspace/PdfOptimizeWorkbench.tsx').then((m) => ({ default: m.PdfOptimizeWorkbench }))
);
const PdfEditorWorkbench = lazy(() =>
  import('../components/workspace/PdfEditorWorkbench.tsx').then((m) => ({ default: m.PdfEditorWorkbench }))
);
const PdfExtractWorkbench = lazy(() =>
  import('../components/workspace/PdfExtractWorkbench.tsx').then((m) => ({ default: m.PdfExtractWorkbench }))
);
const PdfSecurityWorkbench = lazy(() =>
  import('../components/workspace/PdfSecurityWorkbench.tsx').then((m) => ({ default: m.PdfSecurityWorkbench }))
);
const PdfOfficeWorkbench = lazy(() =>
  import('../components/workspace/PdfOfficeWorkbench.tsx').then((m) => ({ default: m.PdfOfficeWorkbench }))
);
const FileSimpleWorkbench = lazy(() =>
  import('../components/workspace/FileSimpleWorkbench.tsx').then((m) => ({ default: m.FileSimpleWorkbench }))
);
const FileOfficeWorkbench = lazy(() =>
  import('../components/workspace/FileOfficeWorkbench.tsx').then((m) => ({ default: m.FileOfficeWorkbench }))
);
const FileStage3Workbench = lazy(() =>
  import('../components/workspace/FileStage3Workbench.tsx').then((m) => ({ default: m.FileStage3Workbench }))
);
const FileStage4Workbench = lazy(() =>
  import('../components/workspace/FileStage4Workbench.tsx').then((m) => ({ default: m.FileStage4Workbench }))
);
const TextSolutionsWorkbench = lazy(() =>
  import('../components/workspace/TextSolutionsWorkbench.tsx').then((m) => ({ default: m.TextSolutionsWorkbench }))
);
const TextStage2Workbench = lazy(() =>
  import('../components/workspace/TextStage2Workbench.tsx').then((m) => ({ default: m.TextStage2Workbench }))
);
const FlattenPdfWorkbench = lazy(() =>
  import('../components/workspace/FlattenPdfWorkbench.tsx').then((m) => ({ default: m.FlattenPdfWorkbench }))
);
const JsonToolWorkbench = lazy(() =>
  import('../components/workspace/JsonToolWorkbench.tsx').then((m) => ({ default: m.JsonToolWorkbench }))
);
const PasswordToolWorkbench = lazy(() =>
  import('../components/workspace/PasswordToolWorkbench.tsx').then((m) => ({ default: m.PasswordToolWorkbench }))
);
const QrBarcodeReaderWorkbench = lazy(() =>
  import('../components/workspace/QrBarcodeReaderWorkbench.tsx').then((m) => ({ default: m.QrBarcodeReaderWorkbench }))
);
const RegexTesterWorkbench = lazy(() =>
  import('../components/workspace/RegexTesterWorkbench.tsx').then((m) => ({ default: m.RegexTesterWorkbench }))
);
const UnixTimestampWorkbench = lazy(() =>
  import('../components/workspace/UnixTimestampWorkbench.tsx').then((m) => ({ default: m.UnixTimestampWorkbench }))
);
const FakeDataGeneratorWorkbench = lazy(() =>
  import('../components/workspace/FakeDataGeneratorWorkbench.tsx').then((m) => ({ default: m.FakeDataGeneratorWorkbench }))
);
const InvoiceQuoteWorkbench = lazy(() =>
  import('../components/workspace/InvoiceQuoteWorkbench.tsx').then((m) => ({ default: m.InvoiceQuoteWorkbench }))
);
const CvResumeBuilderWorkbench = lazy(() =>
  import('../components/workspace/CvResumeBuilderWorkbench.tsx').then((m) => ({ default: m.CvResumeBuilderWorkbench }))
);
const CsvListCleanerWorkbench = lazy(() =>
  import('../components/workspace/CsvListCleanerWorkbench.tsx').then((m) => ({ default: m.CsvListCleanerWorkbench }))
);
const LiveMarkdownWorkbench = lazy(() =>
  import('../components/workspace/LiveMarkdownWorkbench.tsx').then((m) => ({ default: m.LiveMarkdownWorkbench }))
);
const VideoToAudioWorkbench = lazy(() =>
  import('../components/workspace/VideoToAudioWorkbench.tsx').then((m) => ({ default: m.VideoToAudioWorkbench }))
);
const UrlJwtInspectorWorkbench = lazy(() =>
  import('../components/workspace/UrlJwtInspectorWorkbench.tsx').then((m) => ({ default: m.UrlJwtInspectorWorkbench }))
);
const WhatsAppStickerWorkbench = lazy(() =>
  import('../components/workspace/WhatsAppStickerWorkbench.tsx').then((m) => ({ default: m.WhatsAppStickerWorkbench }))
);
const PhotoColorizerWorkbench = lazy(() =>
  import('../components/workspace/PhotoColorizerWorkbench.tsx').then((m) => ({ default: m.PhotoColorizerWorkbench }))
);
const PassportPhotoWorkbench = lazy(() =>
  import('../components/workspace/PassportPhotoWorkbench.tsx').then((m) => ({ default: m.PassportPhotoWorkbench }))
);
const ImagesToGifWorkbench = lazy(() =>
  import('../components/workspace/ImagesToGifWorkbench.tsx').then((m) => ({ default: m.ImagesToGifWorkbench }))
);
const SignatureMakerWorkbench = lazy(() =>
  import('../components/workspace/SignatureMakerWorkbench.tsx').then((m) => ({ default: m.SignatureMakerWorkbench }))
);
const AudioTrimmerWorkbench = lazy(() =>
  import('../components/workspace/AudioTrimmerWorkbench.tsx').then((m) => ({ default: m.AudioTrimmerWorkbench }))
);
const TearOffFlyerWorkbench = lazy(() =>
  import('../components/workspace/TearOffFlyerWorkbench.tsx').then((m) => ({ default: m.TearOffFlyerWorkbench }))
);
const ExcelTableStudioWorkbench = lazy(() =>
  import('../components/workspace/ExcelTableStudioWorkbench.tsx').then((m) => ({ default: m.ExcelTableStudioWorkbench }))
);
const NameIdSorterWorkbench = lazy(() =>
  import('../components/workspace/NameIdSorterWorkbench.tsx').then((m) => ({ default: m.NameIdSorterWorkbench }))
);
const DuplicateComparatorWorkbench = lazy(() =>
  import('../components/workspace/DuplicateComparatorWorkbench.tsx').then((m) => ({ default: m.DuplicateComparatorWorkbench }))
);
const ArabicNameSplitterWorkbench = lazy(() =>
  import('../components/workspace/ArabicNameSplitterWorkbench.tsx').then((m) => ({ default: m.ArabicNameSplitterWorkbench }))
);
const SheetSplitterMergerWorkbench = lazy(() =>
  import('../components/workspace/SheetSplitterMergerWorkbench.tsx').then((m) => ({ default: m.SheetSplitterMergerWorkbench }))
);
const SmartTextDiffWorkbench = lazy(() =>
  import('../components/workspace/SmartTextDiffWorkbench.tsx').then((m) => ({ default: m.SmartTextDiffWorkbench }))
);
const SlugHashtagSeoWorkbench = lazy(() =>
  import('../components/workspace/SlugHashtagSeoWorkbench.tsx').then((m) => ({ default: m.SlugHashtagSeoWorkbench }))
);
const BulkTextTransformerWorkbench = lazy(() =>
  import('../components/workspace/BulkTextTransformerWorkbench.tsx').then((m) => ({ default: m.BulkTextTransformerWorkbench }))
);
const ProQrScannerWorkbench = lazy(() =>
  import('../components/workspace/ProQrScannerWorkbench.tsx').then((m) => ({ default: m.ProQrScannerWorkbench }))
);
const PitchDeckGeneratorWorkbench = lazy(() =>
  import('../components/workspace/PitchDeckGeneratorWorkbench.tsx').then((m) => ({ default: m.PitchDeckGeneratorWorkbench }))
);
const DiagramStudioWorkbench = lazy(() =>
  import('../tools/diagram-studio/DiagramStudioWorkbench.tsx').then((m) => ({ default: m.DiagramStudioWorkbench }))
);
const AiCaptionStudioWorkbench = lazy(() =>
  import('../tools/ai-caption-studio/AiCaptionStudioWorkbench.tsx').then((m) => ({ default: m.AiCaptionStudioWorkbench }))
);
const AiBackgroundRemoverWorkbench = lazy(() =>
  import('../components/workspace/AiBackgroundRemoverWorkbench.tsx').then((m) => ({ default: m.AiBackgroundRemoverWorkbench }))
);
const TextBehindSubjectWorkbench = lazy(() =>
  import('../components/workspace/TextBehindSubjectWorkbench.tsx').then((m) => ({ default: m.TextBehindSubjectWorkbench }))
);
const BarcodeGenScannerWorkbench = lazy(() =>
  import('../components/workspace/BarcodeGenScannerWorkbench.tsx').then((m) => ({ default: m.BarcodeGenScannerWorkbench }))
);
const ScreenRecorderWorkbench = lazy(() =>
  import('../components/workspace/ScreenRecorderWorkbench.tsx').then((m) => ({ default: m.ScreenRecorderWorkbench }))
);
const VideoTrimmerResizerWorkbench = lazy(() =>
  import('../components/workspace/VideoTrimmerResizerWorkbench.tsx').then((m) => ({
    default: m.VideoTrimmerResizerWorkbench,
  }))
);
const DeviceMockupStudioWorkbench = lazy(() =>
  import('../components/workspace/DeviceMockupStudioWorkbench.tsx').then((m) => ({
    default: m.DeviceMockupStudioWorkbench,
  }))
);
const SmartImageOcrWorkbench = lazy(() =>
  import('../components/workspace/SmartImageOcrWorkbench.tsx').then((m) => ({
    default: m.SmartImageOcrWorkbench,
  }))
);
const ReceiptScannerWorkbench = lazy(() =>
  import('../components/workspace/ReceiptScannerWorkbench.tsx').then((m) => ({
    default: m.ReceiptScannerWorkbench,
  }))
);
const PixelArtMosaicWorkbench = lazy(() =>
  import('../components/workspace/PixelArtMosaicWorkbench.tsx').then((m) => ({
    default: m.PixelArtMosaicWorkbench,
  }))
);
const ExcelToChartsWorkbench = lazy(() =>
  import('../components/workspace/ExcelToChartsWorkbench.tsx').then((m) => ({
    default: m.ExcelToChartsWorkbench,
  }))
);
const TableBuilderWorkbench = lazy(() =>
  import('../components/workspace/TableBuilderWorkbench.tsx').then((m) => ({
    default: m.TableBuilderWorkbench,
  }))
);
const FontInspectorWorkbench = lazy(() =>
  import('../components/workspace/FontInspectorWorkbench.tsx').then((m) => ({
    default: m.FontInspectorWorkbench,
  }))
);
const PdfTableSplitterWorkbench = lazy(() =>
  import('../components/workspace/PdfTableSplitterWorkbench.tsx').then((m) => ({
    default: m.PdfTableSplitterWorkbench,
  }))
);
const EdgeDetectionWorkbench = lazy(() =>
  import('../components/workspace/EdgeDetectionWorkbench.tsx').then((m) => ({
    default: m.EdgeDetectionWorkbench,
  }))
);
const ConvolutionKernelWorkbench = lazy(() =>
  import('../components/workspace/ConvolutionKernelWorkbench.tsx').then((m) => ({
    default: m.ConvolutionKernelWorkbench,
  }))
);
const VideoMergerWorkbench = lazy(() =>
  import('../components/workspace/VideoMergerWorkbench.tsx').then((m) => ({
    default: m.VideoMergerWorkbench,
  }))
);

const DrosteEffectWorkbench = lazy(() =>
  import('../components/workspace/DrosteEffectWorkbench.tsx').then((m) => ({
    default: m.DrosteEffectWorkbench,
  }))
);

const InfiniteZoomWorkbench = lazy(() =>
  import('../components/workspace/InfiniteZoomWorkbench.tsx').then((m) => ({
    default: m.InfiniteZoomWorkbench,
  }))
);
const WebsiteImageAnalyzerWorkbench = lazy(() =>
  import('../components/workspace/WebsiteImageAnalyzerWorkbench.tsx').then((m) => ({
    default: m.WebsiteImageAnalyzerWorkbench,
  }))
);
const ObjectRemoverWorkbench = lazy(() =>
  import('../components/workspace/ObjectRemoverWorkbench.tsx').then((m) => ({
    default: m.ObjectRemoverWorkbench,
  }))
);
const ImageUpscalerWorkbench = lazy(() =>
  import('../components/workspace/ImageUpscalerWorkbench.tsx').then((m) => ({
    default: m.ImageUpscalerWorkbench,
  }))
);
const VideoToUrlWorkbench = lazy(() =>
  import('../components/workspace/VideoToUrlWorkbench.tsx').then((m) => ({
    default: m.VideoToUrlWorkbench,
  }))
);
const SocialQuoteMakerWorkbench = lazy(() =>
  import('../components/workspace/SocialQuoteMakerWorkbench.tsx').then((m) => ({
    default: m.SocialQuoteMakerWorkbench,
  }))
);
const RtlMemeGeneratorWorkbench = lazy(() =>
  import('../components/workspace/RtlMemeGeneratorWorkbench.tsx').then((m) => ({
    default: m.RtlMemeGeneratorWorkbench,
  }))
);
const AsciiBrailleWorkbench = lazy(() =>
  import('../components/workspace/AsciiBrailleWorkbench.tsx').then((m) => ({
    default: m.AsciiBrailleWorkbench,
  }))
);
const RetroDitherGlitchWorkbench = lazy(() =>
  import('../components/workspace/RetroDitherGlitchWorkbench.tsx').then((m) => ({
    default: m.RetroDitherGlitchWorkbench,
  }))
);
const StegoWatermarkWorkbench = lazy(() =>
  import('../components/workspace/StegoWatermarkWorkbench.tsx').then((m) => ({
    default: m.StegoWatermarkWorkbench,
  }))
);
const OgPreviewGeneratorWorkbench = lazy(() =>
  import('../components/workspace/OgPreviewGeneratorWorkbench.tsx').then((m) => ({
    default: m.OgPreviewGeneratorWorkbench,
  }))
);
const IdCardA4MergerWorkbench = lazy(() =>
  import('../components/workspace/IdCardA4MergerWorkbench.tsx').then((m) => ({
    default: m.IdCardA4MergerWorkbench,
  }))
);
const EmailSignatureGeneratorWorkbench = lazy(() =>
  import('../components/workspace/EmailSignatureGeneratorWorkbench.tsx').then((m) => ({
    default: m.EmailSignatureGeneratorWorkbench,
  }))
);
const SeoSitemapRobotsWorkbench = lazy(() =>
  import('../components/workspace/SeoSitemapRobotsWorkbench.tsx').then((m) => ({
    default: m.SeoSitemapRobotsWorkbench,
  }))
);
const CodeFormatterMinifierWorkbench = lazy(() =>
  import('../components/workspace/CodeFormatterMinifierWorkbench.tsx').then((m) => ({
    default: m.CodeFormatterMinifierWorkbench,
  }))
);
const PdfAssetsExtractorWorkbench = lazy(() =>
  import('../components/workspace/PdfAssetsExtractorWorkbench.tsx').then((m) => ({
    default: m.PdfAssetsExtractorWorkbench,
  }))
);
const PasswordGeneratorAnalyzerWorkbench = lazy(() =>
  import('../components/workspace/PasswordGeneratorAnalyzerWorkbench.tsx').then((m) => ({
    default: m.PasswordGeneratorAnalyzerWorkbench,
  }))
);
const FaviconAppIconWorkbench = lazy(() =>
  import('../components/workspace/FaviconAppIconWorkbench.tsx').then((m) => ({
    default: m.FaviconAppIconWorkbench,
  }))
);
const ColorBlindnessSimulatorWorkbench = lazy(() =>
  import('../components/workspace/ColorBlindnessSimulatorWorkbench.tsx').then((m) => ({
    default: m.ColorBlindnessSimulatorWorkbench,
  }))
);
const ColorContrastWorkbench = lazy(() =>
  import('../components/workspace/ColorContrastWorkbench.tsx').then((m) => ({ default: m.ColorContrastWorkbench }))
);
const ImageColorPickerWorkbench = lazy(() =>
  import('../components/workspace/ImageColorPickerWorkbench.tsx').then((m) => ({ default: m.ImageColorPickerWorkbench }))
);
const ColorPaletteGeneratorWorkbench = lazy(() =>
  import('../components/workspace/ColorPaletteGeneratorWorkbench.tsx').then((m) => ({ default: m.ColorPaletteGeneratorWorkbench }))
);
const CssGradientGeneratorWorkbench = lazy(() =>
  import('../components/workspace/CssGradientGeneratorWorkbench.tsx').then((m) => ({ default: m.CssGradientGeneratorWorkbench }))
);
const ColorWheelMeaningsWorkbench = lazy(() =>
  import('../components/workspace/ColorWheelMeaningsWorkbench.tsx').then((m) => ({ default: m.ColorWheelMeaningsWorkbench }))
);
const ColorConverterShadesWorkbench = lazy(() =>
  import('../components/workspace/ColorConverterShadesWorkbench.tsx').then((m) => ({ default: m.ColorConverterShadesWorkbench }))
);
const MeshGradientGlassWorkbench = lazy(() =>
  import('../components/workspace/MeshGradientGlassWorkbench.tsx').then((m) => ({ default: m.MeshGradientGlassWorkbench }))
);
const ColorMixerMatcherWorkbench = lazy(() =>
  import('../components/workspace/ColorMixerMatcherWorkbench.tsx').then((m) => ({ default: m.ColorMixerMatcherWorkbench }))
);
const UiThemeGeneratorWorkbench = lazy(() =>
  import('../components/workspace/UiThemeGeneratorWorkbench.tsx').then((m) => ({ default: m.UiThemeGeneratorWorkbench }))
);
const ColorReplacerDuotoneWorkbench = lazy(() =>
  import('../components/workspace/ColorReplacerDuotoneWorkbench.tsx').then((m) => ({ default: m.ColorReplacerDuotoneWorkbench }))
);
import {
  ColorConverterIcon,
  ColorMixerIcon,
  ColorReplacerIcon,
  ColorWheelIcon,
  ContrastCheckerIcon,
  GradientGeneratorIcon,
  ImageColorPickerIcon,
  MeshGradientIcon,
  PaletteGeneratorIcon,
  UiThemeGeneratorIcon,
} from '../components/icons/ColorDesignIcons.tsx';
import {
  AnimatedGifMakerIcon,
  CarouselSplitterIcon,
  FaviconGeneratorIcon,
  KenBurnsMotionIcon,
} from '../components/icons/ImageToolIcons.tsx';
import {
  BgPatternIcon,
  BoxShadowIcon,
} from '../components/icons/DesignStudioExtraIcons.tsx';
import {
  ArabicNameSplitterIcon,
  DuplicateComparatorIcon,
  NameIdSorterIcon,
  SheetSplitterMergerIcon,
} from '../components/icons/ExcelToolIcons.tsx';
import {
  BulkListTransformerIcon,
  SlugSeoOptimizerIcon,
  SmartTextDiffIcon,
} from '../components/icons/TextToolIcons.tsx';
import {
  BarcodeStudioIcon,
  ProQrStudioIcon,
} from '../components/icons/ProCodeToolIcons.tsx';
import {
  AiBgRemoverStudioIcon,
  VideoCompressorAudioIcon,
} from '../components/icons/Stage2ToolIcons.tsx';
import { ScreenRecorderStudioIcon } from '../components/icons/ScreenRecorderIcon.tsx';
import { VideoTrimmerResizerIcon } from '../components/icons/VideoTrimmerIcon.tsx';
const BoxShadowNeumorphismWorkbench = lazy(() =>
  import('../components/workspace/BoxShadowNeumorphismWorkbench.tsx').then((m) => ({
    default: m.BoxShadowNeumorphismWorkbench,
  }))
);
const BgPatternGeneratorWorkbench = lazy(() =>
  import('../components/workspace/BgPatternGeneratorWorkbench.tsx').then((m) => ({
    default: m.BgPatternGeneratorWorkbench,
  }))
);
const CarouselSplitterWorkbench = lazy(() =>
  import('../components/workspace/CarouselSplitterWorkbench.tsx').then((m) => ({
    default: m.CarouselSplitterWorkbench,
  }))
);
const KenBurnsMotionWorkbench = lazy(() =>
  import('../components/workspace/KenBurnsMotionWorkbench.tsx').then((m) => ({
    default: m.KenBurnsMotionWorkbench,
  }))
);
import { FaqOppositeGrid } from '../components/tools/FaqOppositeGrid.tsx';
import { ToolBeforeAfterShowcase } from '../components/tools/ToolBeforeAfterShowcase.tsx';
import { ToolCard } from '../components/tools/ToolCard.tsx';
import { ToolSeoSection } from '../components/tools/ToolSeoSection.tsx';
import {
  getSeoToolBySlug,
  getSeoToolByToolId,
  getToolSeoHref,
} from '../config/seo-tools-config.ts';
import { AdSlot } from '../components/ads/AdSlot.tsx';
import { isAdExcludedTool } from '../config/adsConfig.ts';
import { getLocalizedSection, isRtlLanguage } from '../i18n/languages.ts';
import { getLocalizedTool, TOOL_STATUS_LABELS } from '../i18n/toolCatalogTranslations.ts';
import { DIAGRAM_STUDIO_SEO_BY_LANG } from '../i18n/diagramStudioStrings.ts';
import { AI_CAPTION_STUDIO_SEO } from '../i18n/aiCaptionStudioStrings.ts';
import { applyPageSeo, buildToolStructuredData } from '../lib/seo.ts';
import { SECTIONS, TOOLS, getToolBySlug } from '../registry/tools.ts';
import type { Language } from '../types/tools.ts';

interface ToolPageProps {
  forcedLang?: Language;
}

export function ToolPage({ forcedLang }: ToolPageProps = {}) {
  const { sectionId, slug } = useParams<{ sectionId?: string; slug: string }>();
  const {
    lang,
    setLang,
    t,
    ui,
    isFavorite,
    toggleFavorite,
    recordRecentTool,
    pendingDroppedFile,
    setPendingDroppedFile,
    consumePendingDroppedFile,
    setActiveToolId,
  } = useApp();
  const isOnline = useOnlineStatus();
  const pwaCopy = PWA_STRINGS[lang];
  const ecoCopy = ECOSYSTEM_STRINGS[lang];
  const polishCopy = POLISH_STRINGS[lang];
  const excellenceCopy = EXCELLENCE_STRINGS[lang];
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);

  useEffect(() => {
    if (!focusMode) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setFocusMode(false);
        emitToast(polishCopy.toastFocusExited, 'accent');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [focusMode, polishCopy.toastFocusExited]);

  useEffect(() => {
    setFocusMode(false);
  }, [slug]);

  useEffect(() => {
    if (forcedLang && forcedLang !== lang) {
      setLang(forcedLang);
    }
  }, [forcedLang, lang, setLang]);

  const directSeoConfig = slug ? getSeoToolBySlug(slug) : undefined;
  const tool = directSeoConfig
    ? TOOLS.find((candidate) => candidate.id === directSeoConfig.toolId)
    : sectionId && slug
    ? getToolBySlug(sectionId, slug)
    : slug
    ? TOOLS.find((candidate) => candidate.slug === slug)
    : undefined;

  const seoConfig = directSeoConfig ?? (tool ? getSeoToolByToolId(tool.id) : undefined);
  const section = tool ? SECTIONS.find((s) => s.id === tool.section) : undefined;

  useEffect(() => {
    if (tool && section && typeof window !== 'undefined') {
      const effectiveLang = forcedLang ?? lang;
      const seoLocale = seoConfig ? (effectiveLang === 'ar' ? seoConfig.ar : seoConfig.en) : null;
      const canonicalPath = seoConfig
        ? forcedLang
          ? `/${forcedLang}/${seoConfig.slug}`
          : `/${seoConfig.slug}`
        : `/tools/${tool.section}/${tool.slug}`;

      const locTool = getLocalizedTool(tool, effectiveLang);
      const diagramSeo = tool.id === 'diagram-studio' ? DIAGRAM_STUDIO_SEO_BY_LANG[effectiveLang] : undefined;
      const captionSeo = tool.id === 'ai-caption-studio' ? AI_CAPTION_STUDIO_SEO[effectiveLang] : undefined;
      const pageTitle = captionSeo
        ? captionSeo.title
        : diagramSeo
          ? diagramSeo.title
          : effectiveLang === 'ar' || effectiveLang === 'en'
            ? seoLocale
              ? seoLocale.title
              : t(tool.seo.titleAr, tool.seo.titleEn)
            : `${locTool.name} | ${ui.brandTitle}`;
      const pageDescription = captionSeo
        ? captionSeo.metaDescription
        : diagramSeo
          ? diagramSeo.description
          : effectiveLang === 'ar' || effectiveLang === 'en'
            ? seoLocale
              ? seoLocale.description
              : t(tool.seo.descriptionAr, tool.seo.descriptionEn)
            : `${locTool.shortDesc} — ${locTool.engineLabel}. ${ui.inputFormats}: ${tool.supportedInputFormats.join(', ')}.`;

      const pageKeywords = captionSeo
        ? captionSeo.keywords
        : diagramSeo
          ? diagramSeo.keywords
          : effectiveLang === 'ar' || effectiveLang === 'en'
            ? seoLocale
              ? seoLocale.keywords
              : undefined
            : [locTool.name, locTool.category, ui.brandTitle];

      applyPageSeo({
        title: pageTitle,
        description: pageDescription,
        keywords: pageKeywords,
        canonicalPath,
        lang: effectiveLang,
        robots: 'index, follow',
        structuredData: buildToolStructuredData(
          tool,
          section,
          effectiveLang,
          window.location.origin,
          seoConfig,
          forcedLang
        ),
      });
    } else if (typeof window !== 'undefined') {
      applyPageSeo({
        title: t('الأداة غير موجودة | Image Solutions – حلول الصور', 'Tool Not Found | Image Solutions'),
        description: t('تعذّر العثور على صفحة الأداة المطلوبة.', 'The requested tool page could not be found.'),
        canonicalPath: sectionId && slug ? `/tools/${sectionId}/${slug}` : slug ? `/${slug}` : '/',
        lang,
        robots: 'noindex, follow',
      });
    }
  }, [tool, section, seoConfig, forcedLang, lang, t, ui, sectionId, slug]);

  useEffect(() => {
    if (tool && tool.status === 'available') {
      recordRecentTool(tool.id);
      setActiveToolId(tool.id);
    } else {
      setActiveToolId(null);
    }
    return () => {
      setActiveToolId(null);
    };
  }, [tool, recordRecentTool, setActiveToolId]);

  useEffect(() => {
    if (!pendingDroppedFile || !tool) return;
    let cancelled = false;
    let attempts = 0;

    const tryAttachFile = () => {
      if (cancelled) return;
      const container = workspaceRef.current;
      const input = container?.querySelector<HTMLInputElement>('input[type="file"]');
      if (input && typeof DataTransfer !== 'undefined') {
        const file = consumePendingDroppedFile();
        if (file) {
          const dt = new DataTransfer();
          dt.items.add(file);
          input.files = dt.files;
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return;
      }
      attempts += 1;
      if (attempts < 25) {
        window.setTimeout(tryAttachFile, 120);
      }
    };

    const timer = window.setTimeout(tryAttachFile, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pendingDroppedFile, tool, consumePendingDroppedFile]);

  if (!tool || !section) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 py-16 text-center md:px-8">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">
          {t('الأداة غير موجودة', 'Tool Not Found')}
        </h1>
        <Link
          to="/"
          className="mt-4 inline-flex rounded-lg brand-gradient px-5 py-2.5 text-sm font-semibold text-white"
        >
          {t('العودة للرئيسية', 'Back to Home')}
        </Link>
      </div>
    );
  }

  const relatedTools = tool.relatedToolIds
    .map((id) => TOOLS.find((candidate) => candidate.id === id))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const seoLocale =
    seoConfig && (lang === 'ar' || lang === 'en')
      ? lang === 'ar'
        ? seoConfig.ar
        : seoConfig.en
      : null;
  const localizedTool = getLocalizedTool(tool, lang);
  const statusLabels = TOOL_STATUS_LABELS[lang];

  const renderWorkspace = () => {
    if (tool.status !== 'available') {
      return (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
          <Clock className="mx-auto h-10 w-10 text-amber-500" />
          <h2 className="mt-4 text-xl font-bold text-[var(--text-primary)]">
            {t('هذه الأداة قيد التخطيط والجدولة', 'This tool is scheduled on our roadmap')}
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
            {t(tool.longDescAr, tool.longDescEn)}
          </p>
          <p className="mt-3 text-xs text-[var(--text-secondary)]">
            {t(
              'التزامًا بمعايير الجودة، لا نعرض أزرارًا شكلية لأداة قبل بناء محركها الحقيقي واختباره.',
              'Following our quality standards, we never present mock buttons for unbuilt engines.'
            )}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/sections/image"
              className="inline-flex min-h-[42px] items-center rounded-lg brand-gradient px-5 py-2 text-sm font-semibold text-white"
            >
              {t('استكشف أدوات الصور النشطة الآن', 'Explore Active Image Tools')}
            </Link>
            {tool.categoryEn === 'Upcoming AI Tools' && (
              <Link
                to="/ai-governance"
                className="inline-flex min-h-[42px] items-center rounded-lg border border-[var(--btn-primary)] bg-[var(--bg-page)] px-5 py-2 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--bg-elevated)]"
              >
                {t('عرض مصفوفة قرارات الذكاء الاصطناعي والتراخيص', 'View AI Governance & Licensing Matrix')}
              </Link>
            )}
            {(() => {
              const firstActiveRelated = relatedTools.find((r) => r.status === 'available');
              if (!firstActiveRelated) return null;
              return (
                <Link
                  to={getToolSeoHref(firstActiveRelated, forcedLang)}
                  className="inline-flex min-h-[42px] items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-5 py-2 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                >
                  {t(
                    `جرّب البديل المتاح: ${firstActiveRelated.nameAr}`,
                    `Try Active Tool: ${firstActiveRelated.nameEn}`
                  )}
                </Link>
              );
            })()}
          </div>
        </div>
      );
    }

    if (tool.workbenchMode === 'batch') {
      return <BatchWorkbench />;
    }

    if (tool.workbenchMode === 'collage') {
      return <CollageWorkbench />;
    }

    if (tool.workbenchMode === 'convert') {
      return (
        <ConvertWorkbench
          initialTargetFormat={seoConfig?.workbenchPreset?.targetFormat}
          sourceFormatHint={seoConfig?.workbenchPreset?.sourceFormatHint}
        />
      );
    }

    if (tool.workbenchMode === 'ai-generate') {
      return <AiImageGenerator />;
    }

    if (tool.workbenchMode === 'exif-remove') {
      return <ExifRemoverWorkbench />;
    }

    if (tool.workbenchMode === 'color-extract') {
      return <ColorExtractorWorkbench />;
    }

    if (tool.workbenchMode === 'favicon-gen') {
      return <FaviconGeneratorWorkbench />;
    }

    if (tool.workbenchMode === 'solid-bg-remove') {
      return <SolidBgRemoverWorkbench />;
    }

    if (tool.workbenchMode === 'shadow-mockup') {
      return <ShadowMockupWorkbench />;
    }

    if (tool.workbenchMode === 'grid-splitter') {
      return <GridSplitterWorkbench />;
    }

    if (tool.workbenchMode === 'carousel-splitter') {
      return <CarouselSplitterWorkbench />;
    }

    if (tool.workbenchMode === 'ken-burns-motion') {
      return <KenBurnsMotionWorkbench />;
    }

    if (tool.workbenchMode === 'sketch-pixel') {
      return <SketchAndPixelWorkbench />;
    }

    if (tool.workbenchMode === 'qr-logo') {
      return <QrCodeLogoWorkbench />;
    }

    if (tool.workbenchMode === 'image-compare') {
      return <ImageCompareWorkbench />;
    }

    if (tool.workbenchMode === 'image-base64') {
      return <Base64ImageWorkbench />;
    }

    if (tool.workbenchMode === 'site-image-audit') {
      return <SiteImageAuditWorkbench />;
    }

    if (tool.workbenchMode === 'image-to-link') {
      return <ImageToLinkWorkbench />;
    }

    if (tool.workbenchMode === 'pdf-merge') {
      return <PdfPagesWorkbench initialTab="merge" />;
    }

    if (tool.workbenchMode === 'pdf-split') {
      return <PdfPagesWorkbench initialTab="split" />;
    }

    if (tool.workbenchMode === 'pdf-organize') {
      return <PdfPagesWorkbench initialTab="organize" />;
    }

    if (tool.workbenchMode === 'images-to-pdf') {
      return <PdfImagesWorkbench initialTab="images-to-pdf" />;
    }

    if (tool.workbenchMode === 'pdf-to-images') {
      return <PdfImagesWorkbench initialTab="pdf-to-images" />;
    }

    if (tool.workbenchMode === 'pdf-compress') {
      return <PdfOptimizeWorkbench initialTab="compress" />;
    }

    if (tool.workbenchMode === 'pdf-stamp-crop') {
      return <PdfOptimizeWorkbench initialTab="stamp-crop" />;
    }

    if (tool.workbenchMode === 'pdf-editor') {
      return <PdfEditorWorkbench initialTab="edit" />;
    }

    if (tool.workbenchMode === 'pdf-sign') {
      return <PdfEditorWorkbench initialTab="sign" />;
    }

    if (tool.workbenchMode === 'pdf-extract-search') {
      return <PdfExtractWorkbench initialTab="search" />;
    }

    if (tool.workbenchMode === 'pdf-extract-tables') {
      return <PdfExtractWorkbench initialTab="tables" />;
    }

    if (tool.workbenchMode === 'pdf-protect-unlock') {
      return <PdfSecurityWorkbench initialTab="protect" />;
    }

    if (tool.workbenchMode === 'pdf-redact-clean') {
      return <PdfSecurityWorkbench initialTab="redact" />;
    }

    if (tool.workbenchMode === 'pdf-compare') {
      return <PdfSecurityWorkbench initialTab="compare" />;
    }

    if (tool.workbenchMode === 'pdf-office-word') {
      return (
        <PdfOfficeWorkbench
          initialPair={seoConfig?.workbenchPreset?.pdfOfficePair ?? 'word'}
          initialDirection={seoConfig?.workbenchPreset?.pdfOfficeDirection ?? 'office-to-pdf'}
        />
      );
    }

    if (tool.workbenchMode === 'pdf-office-excel') {
      return (
        <PdfOfficeWorkbench
          initialPair={seoConfig?.workbenchPreset?.pdfOfficePair ?? 'excel'}
          initialDirection={seoConfig?.workbenchPreset?.pdfOfficeDirection ?? 'office-to-pdf'}
        />
      );
    }

    if (tool.workbenchMode === 'pdf-office-ppt-html') {
      return (
        <PdfOfficeWorkbench
          initialPair={seoConfig?.workbenchPreset?.pdfOfficePair ?? 'powerpoint'}
          initialDirection={seoConfig?.workbenchPreset?.pdfOfficeDirection ?? 'office-to-pdf'}
        />
      );
    }

    if (tool.workbenchMode === 'file-csv-json') {
      return <FileSimpleWorkbench initialMode="csv-json" />;
    }

    if (tool.workbenchMode === 'file-txt-markdown') {
      return <FileSimpleWorkbench initialMode="txt-markdown" />;
    }

    if (tool.workbenchMode === 'file-metadata') {
      return <FileSimpleWorkbench initialMode="metadata" />;
    }

    if (tool.workbenchMode === 'file-office-pdf') {
      return <FileOfficeWorkbench initialMode="office-pdf-images" />;
    }

    if (tool.workbenchMode === 'file-opendocument') {
      return <FileOfficeWorkbench initialMode="opendocument" />;
    }

    if (tool.workbenchMode === 'file-csv-xlsx') {
      return <FileOfficeWorkbench initialMode="csv-xlsx" />;
    }

    if (tool.workbenchMode === 'file-archive-manager') {
      return <FileStage3Workbench initialMode="archive-manager" />;
    }

    if (tool.workbenchMode === 'file-epub-converter') {
      return <FileStage3Workbench initialMode="epub-converter" />;
    }

    if (tool.workbenchMode === 'file-data-formats') {
      return <FileStage3Workbench initialMode="data-formats" />;
    }

    if (tool.workbenchMode === 'file-sql-converter') {
      return <FileStage4Workbench initialMode="sql-converter" />;
    }

    if (tool.workbenchMode === 'file-subtitle-converter') {
      return <FileStage4Workbench initialMode="subtitle-converter" />;
    }

    if (tool.workbenchMode === 'file-hash-compare') {
      return (
        <FileStage4Workbench
          initialMode="hash-compare"
          initialHashSubMode={seoConfig?.workbenchPreset?.fileStage4SubMode ?? 'checksum'}
        />
      );
    }

    if (tool.workbenchMode === 'text-word-counter') {
      return <TextSolutionsWorkbench mode="word-counter" />;
    }

    if (tool.workbenchMode === 'text-cleaner') {
      return <TextSolutionsWorkbench mode="text-cleaner" />;
    }

    if (tool.workbenchMode === 'text-diff') {
      return <TextSolutionsWorkbench mode="text-diff" />;
    }

    if (tool.workbenchMode === 'text-case') {
      return <TextSolutionsWorkbench mode="text-case" />;
    }

    if (tool.workbenchMode === 'text-ocr') {
      return <TextStage2Workbench mode="ocr" />;
    }

    if (tool.workbenchMode === 'text-lorem') {
      return <TextStage2Workbench mode="lorem" />;
    }

    if (tool.workbenchMode === 'text-codec') {
      return <TextStage2Workbench mode="codec" />;
    }

    if (tool.workbenchMode === 'text-extractor') {
      return <TextStage2Workbench mode="extractor" />;
    }

    if (tool.workbenchMode === 'pdf-flatten') {
      return <FlattenPdfWorkbench />;
    }

    if (tool.workbenchMode === 'json-formatter') {
      return <JsonToolWorkbench />;
    }

    if (tool.workbenchMode === 'file-password-generator') {
      return <PasswordToolWorkbench />;
    }

    if (tool.workbenchMode === 'qr-barcode-reader') {
      return <QrBarcodeReaderWorkbench />;
    }

    if (tool.workbenchMode === 'text-regex-tester') {
      return <RegexTesterWorkbench />;
    }

    if (tool.workbenchMode === 'file-unix-timestamp') {
      return <UnixTimestampWorkbench />;
    }

    if (tool.workbenchMode === 'file-fake-data') {
      return <FakeDataGeneratorWorkbench />;
    }

    if (tool.workbenchMode === 'pdf-invoice-quote') {
      return <InvoiceQuoteWorkbench />;
    }

    if (tool.workbenchMode === 'pdf-cv-builder') {
      return <CvResumeBuilderWorkbench />;
    }

    if (tool.workbenchMode === 'file-csv-list-cleaner') {
      return <CsvListCleanerWorkbench />;
    }

    if (tool.workbenchMode === 'text-live-markdown') {
      return <LiveMarkdownWorkbench />;
    }

    if (tool.workbenchMode === 'file-video-to-audio') {
      return <VideoToAudioWorkbench />;
    }

    if (tool.workbenchMode === 'text-url-jwt-inspector') {
      return <UrlJwtInspectorWorkbench />;
    }

    if (tool.workbenchMode === 'image-whatsapp-sticker') {
      return <WhatsAppStickerWorkbench />;
    }

    if (tool.workbenchMode === 'image-photo-colorizer') {
      return <PhotoColorizerWorkbench />;
    }

    if (tool.workbenchMode === 'image-passport-photo') {
      return <PassportPhotoWorkbench />;
    }

    if (tool.workbenchMode === 'image-gif-maker') {
      return <ImagesToGifWorkbench />;
    }

    if (tool.workbenchMode === 'image-signature-maker') {
      return <SignatureMakerWorkbench />;
    }

    if (tool.workbenchMode === 'file-audio-trimmer') {
      return <AudioTrimmerWorkbench />;
    }

    if (tool.workbenchMode === 'image-tear-off-flyer') {
      return <TearOffFlyerWorkbench />;
    }

    if (tool.workbenchMode === 'excel-table-studio') {
      return <ExcelTableStudioWorkbench />;
    }

    if (tool.workbenchMode === 'name-id-sorter') {
      return <NameIdSorterWorkbench />;
    }

    if (tool.workbenchMode === 'excel-duplicate-comparator') {
      return <DuplicateComparatorWorkbench />;
    }

    if (tool.workbenchMode === 'arabic-name-splitter') {
      return <ArabicNameSplitterWorkbench />;
    }

    if (tool.workbenchMode === 'excel-sheet-splitter-merger') {
      return <SheetSplitterMergerWorkbench />;
    }

    if (tool.workbenchMode === 'smart-text-diff-similarity') {
      return <SmartTextDiffWorkbench />;
    }

    if (tool.workbenchMode === 'slug-hashtag-seo-optimizer') {
      return <SlugHashtagSeoWorkbench />;
    }

    if (tool.workbenchMode === 'bulk-text-list-transformer') {
      return <BulkTextTransformerWorkbench />;
    }

    if (tool.workbenchMode === 'pro-qr-generator-scanner') {
      return <ProQrScannerWorkbench />;
    }

    if (tool.workbenchMode === 'barcode-generator-scanner') {
      return <BarcodeGenScannerWorkbench />;
    }

    if (tool.workbenchMode === 'pitch-deck-generator') {
      return <PitchDeckGeneratorWorkbench />;
    }

    if (tool.workbenchMode === 'diagram-studio') {
      return <DiagramStudioWorkbench lang={lang} />;
    }

    if (tool.workbenchMode === 'ai-caption-studio') {
      return <AiCaptionStudioWorkbench lang={lang} isRtl={isRtlLanguage(lang)} />;
    }

    if (tool.workbenchMode === 'ai-background-remover') {
      return <AiBackgroundRemoverWorkbench />;
    }

    if (tool.workbenchMode === 'text-behind-subject') {
      return <TextBehindSubjectWorkbench />;
    }

    if (tool.workbenchMode === 'screen-audio-webcam-recorder') {
      return <ScreenRecorderWorkbench />;
    }

    if (tool.workbenchMode === 'video-trimmer-aspect-resizer') {
      return <VideoTrimmerResizerWorkbench />;
    }

    if (tool.workbenchMode === 'device-mockup-studio') {
      return <DeviceMockupStudioWorkbench />;
    }

    if (tool.workbenchMode === 'smart-image-ocr-docx') {
      return <SmartImageOcrWorkbench />;
    }

    if (tool.workbenchMode === 'receipt-document-scanner') {
      return <ReceiptScannerWorkbench />;
    }

    if (tool.workbenchMode === 'pixel-art-mosaic-studio') {
      return <PixelArtMosaicWorkbench />;
    }

    if (tool.workbenchMode === 'excel-to-charts-dashboard') {
      return <ExcelToChartsWorkbench />;
    }

    if (tool.workbenchMode === 'markdown-ascii-table-builder') {
      return <TableBuilderWorkbench />;
    }

    if (tool.workbenchMode === 'font-inspector-previewer') {
      return <FontInspectorWorkbench />;
    }

    if (tool.workbenchMode === 'pdf-table-splitter-xlsx') {
      return <PdfTableSplitterWorkbench />;
    }

    if (tool.workbenchMode === 'edge-detection-line-art') {
      return <EdgeDetectionWorkbench />;
    }

    if (tool.workbenchMode === 'convolution-kernel-lab') {
      return <ConvolutionKernelWorkbench />;
    }

    if (tool.workbenchMode === 'video-merger-joiner') {
      return <VideoMergerWorkbench />;
    }

    if (tool.workbenchMode === 'video-to-url') {
      return <VideoToUrlWorkbench />;
    }

    if (tool.workbenchMode === 'social-quote-maker') {
      return <SocialQuoteMakerWorkbench />;
    }

    if (tool.workbenchMode === 'rtl-meme-generator') {
      return <RtlMemeGeneratorWorkbench />;
    }

    if (tool.workbenchMode === 'ascii-braille-art') {
      return <AsciiBrailleWorkbench />;
    }

    if (tool.workbenchMode === 'retro-dither-halftone-glitch') {
      return <RetroDitherGlitchWorkbench />;
    }

    if (tool.workbenchMode === 'steganography-invisible-watermark') {
      return <StegoWatermarkWorkbench />;
    }

    if (tool.workbenchMode === 'audio-visualizer-audiogram') {
      return <AudioVisualizerWorkbench />;
    }

    if (tool.workbenchMode === 'lut-film-color-grader') {
      return <LutGraderWorkbench />;
    }

    if (tool.workbenchMode === 'face-plate-anonymizer') {
      return <FacePlateAnonymizerWorkbench />;
    }

    if (tool.workbenchMode === 'long-screenshot-stitcher') {
      return <LongScreenshotStitcherWorkbench />;
    }

    if (tool.workbenchMode === 'image-to-svg-vectorizer') {
      return <SvgVectorizerWorkbench />;
    }

    if (tool.workbenchMode === 'photo-3d-parallax-depth') {
      return <Parallax3dWorkbench />;
    }

    if (tool.workbenchMode === 'og-preview-generator') {
      return <OgPreviewGeneratorWorkbench />;
    }

    if (tool.workbenchMode === 'id-card-a4-merger') {
      return <IdCardA4MergerWorkbench />;
    }

    if (tool.workbenchMode === 'email-signature-generator') {
      return <EmailSignatureGeneratorWorkbench />;
    }

    if (tool.workbenchMode === 'seo-sitemap-robots-generator') {
      return <SeoSitemapRobotsWorkbench />;
    }

    if (tool.workbenchMode === 'code-formatter-minifier') {
      return <CodeFormatterMinifierWorkbench />;
    }

    if (tool.workbenchMode === 'pdf-assets-extractor') {
      return <PdfAssetsExtractorWorkbench />;
    }

    if (tool.workbenchMode === 'password-generator-analyzer') {
      return <PasswordGeneratorAnalyzerWorkbench />;
    }

    if (tool.workbenchMode === 'favicon-app-icon-generator') {
      return <FaviconAppIconWorkbench />;
    }

    if (tool.workbenchMode === 'color-blindness-simulator') {
      return <ColorBlindnessSimulatorWorkbench />;
    }

    if (tool.workbenchMode === 'droste-effect-generator') {
      return <DrosteEffectWorkbench />;
    }

    if (tool.workbenchMode === 'infinite-zoom-animation') {
      return <InfiniteZoomWorkbench />;
    }

    if (tool.workbenchMode === 'website-image-analyzer') {
      return <WebsiteImageAnalyzerWorkbench />;
    }

    if (tool.workbenchMode === 'remove-object') {
      return <ObjectRemoverWorkbench />;
    }

    if (tool.workbenchMode === 'upscale-image') {
      return <ImageUpscalerWorkbench />;
    }

    if (tool.workbenchMode === 'ecommerce-product-photo-studio') {
      return <EcommerceProductStudioWorkbench />;
    }

    if (tool.workbenchMode === 'color-contrast-checker') {
      return <ColorContrastWorkbench />;
    }

    if (tool.workbenchMode === 'image-color-picker') {
      return <ImageColorPickerWorkbench />;
    }

    if (tool.workbenchMode === 'color-palette-generator') {
      return <ColorPaletteGeneratorWorkbench />;
    }

    if (tool.workbenchMode === 'css-gradient-generator') {
      return <CssGradientGeneratorWorkbench />;
    }

    if (tool.workbenchMode === 'color-wheel-meanings') {
      return <ColorWheelMeaningsWorkbench />;
    }

    if (tool.workbenchMode === 'color-converter-shades') {
      return <ColorConverterShadesWorkbench />;
    }

    if (tool.workbenchMode === 'mesh-gradient-glass') {
      return <MeshGradientGlassWorkbench />;
    }

    if (tool.workbenchMode === 'color-mixer-matcher') {
      return <ColorMixerMatcherWorkbench />;
    }

    if (tool.workbenchMode === 'ui-theme-generator') {
      return <UiThemeGeneratorWorkbench />;
    }

    if (tool.workbenchMode === 'color-replacer-duotone') {
      return <ColorReplacerDuotoneWorkbench />;
    }

    if (tool.workbenchMode === 'box-shadow-neumorphism') {
      return <BoxShadowNeumorphismWorkbench />;
    }

    if (tool.workbenchMode === 'svg-background-pattern') {
      return <BgPatternGeneratorWorkbench />;
    }

    return <ImageWorkbench initialTab={(tool.workbenchMode as WorkbenchTab) ?? 'resize'} />;
  };

  const homeHref = forcedLang ? `/${forcedLang}` : '/';
  const sectionHref = forcedLang ? `/${forcedLang}/sections/${section.id}` : `/sections/${section.id}`;

  return (
    <div
      className="mx-auto max-w-[1520px] px-4 py-8 md:px-6 md:py-9"
    >
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
        <Link to={homeHref} className="hover:text-[var(--text-primary)] hover:underline">
          {ui.homeBreadcrumb}
        </Link>
        <span>/</span>
        <Link to={sectionHref} className="hover:text-[var(--text-primary)] hover:underline">
          {getLocalizedSection(section, lang).name}
        </Link>
        <span>/</span>
        <span className="font-semibold text-[var(--text-primary)]">
          {seoLocale ? seoLocale.name : localizedTool.name}
        </span>
      </nav>

      {/* Tool Heading & Summary Specs */}
      <header className="mb-6">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
          <span className="font-semibold text-[var(--accent-text)]">{localizedTool.category}</span>
          <span aria-hidden="true">·</span>
          <span>
            {tool.engineLocation === 'upcoming'
              ? localizedTool.statusLabel
              : localizedTool.engineLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">
            {t(`آخر تحقق: ${tool.lastVerified}`, `Verified: ${tool.lastVerified}`)}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {tool.iconName === 'ColorContrastCustom' && (
              <ContrastCheckerIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'ImageColorPickerCustom' && (
              <ImageColorPickerIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'PaletteGeneratorCustom' && (
              <PaletteGeneratorIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'GradientGeneratorCustom' && (
              <GradientGeneratorIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'ColorWheelCustom' && (
              <ColorWheelIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'ColorConverterCustom' && (
              <ColorConverterIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'MeshGradientCustom' && (
              <MeshGradientIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'ColorMixerCustom' && (
              <ColorMixerIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'UiThemeGeneratorCustom' && (
              <UiThemeGeneratorIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'ColorReplacerCustom' && (
              <ColorReplacerIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'AnimatedGifCustom' && (
              <AnimatedGifMakerIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'FaviconGeneratorCustom' && (
              <FaviconGeneratorIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'CarouselSplitterCustom' && (
              <CarouselSplitterIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'KenBurnsMotionCustom' && (
              <KenBurnsMotionIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'BoxShadowCustom' && (
              <BoxShadowIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'BgPatternCustom' && (
              <BgPatternIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'NameIdSorterCustom' && (
              <NameIdSorterIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'DuplicateComparatorCustom' && (
              <DuplicateComparatorIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'ArabicNameSplitterCustom' && (
              <ArabicNameSplitterIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'SheetSplitterMergerCustom' && (
              <SheetSplitterMergerIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'SmartTextDiffCustom' && (
              <SmartTextDiffIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'SlugSeoOptimizerCustom' && (
              <SlugSeoOptimizerIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'BulkListTransformerCustom' && (
              <BulkListTransformerIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'ProQrStudioCustom' && (
              <ProQrStudioIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'BarcodeStudioCustom' && (
              <BarcodeStudioIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'AiBgRemoverStudioCustom' && (
              <AiBgRemoverStudioIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'VideoCompressorAudioCustom' && (
              <VideoCompressorAudioIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'ScreenRecorderStudioCustom' && (
              <ScreenRecorderStudioIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {tool.iconName === 'VideoTrimmerResizerCustom' && (
              <VideoTrimmerResizerIcon className="h-11 w-11 shrink-0 drop-shadow-sm" />
            )}
            {seoConfig && seoLocale ? (
              <p className="text-2xl md:text-3xl font-bold text-[var(--text-primary)]">
                {seoLocale.name}
              </p>
            ) : (
              <h1 className="text-3xl md:text-4xl font-bold text-[var(--text-primary)]">
                {localizedTool.name}
              </h1>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => toggleFavorite(tool.id)}
              aria-pressed={isFavorite(tool.id)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                isFavorite(tool.id)
                  ? 'border-amber-400/50 bg-amber-400/15 text-amber-400 hover:bg-amber-400/25'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-amber-400/50 hover:text-amber-400'
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${isFavorite(tool.id) ? 'fill-amber-400' : ''}`} />
              <span>{isFavorite(tool.id) ? statusLabels.favRemove : statusLabels.favSave}</span>
            </button>
            <ShareToolMenu
              title={seoLocale ? seoLocale.name : localizedTool.name}
              shareText={
                lang === 'ar'
                  ? `جرّب أداة «${seoLocale ? seoLocale.name : tool.nameAr}» المجانية محلياً في المتصفح`
                  : `${seoLocale ? seoLocale.name : localizedTool.name} — ${localizedTool.shortDesc}`
              }
              compact
              className="shrink-0"
            />
            {tool.status === 'available' && detectSampleKind(tool) && (
              <button
                type="button"
                disabled={sampleLoading}
                onClick={() => {
                  if (sampleLoading) return;
                  setSampleLoading(true);
                  void generateSampleFileForTool(tool)
                    .then((file) => {
                      if (!file) return;
                      setPendingDroppedFile(file);
                      emitToast(excellenceCopy.sampleLoadedToast(file.name), 'success');
                    })
                    .catch(() => {
                      // Ignore unexpected canvas/pdf errors gracefully
                    })
                    .finally(() => setSampleLoading(false));
                }}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-700 transition-all hover:border-[var(--nav-hover-gold)] hover:text-[var(--nav-hover-gold)] disabled:opacity-60 dark:text-emerald-300 print:hidden"
              >
                <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {sampleLoading
                    ? excellenceCopy.sampleLoadingLabel
                    : excellenceCopy.sampleBtnLabel}
                </span>
              </button>
            )}
            {tool.status === 'available' && !focusMode && (
              <button
                type="button"
                onClick={() => {
                  setFocusMode(true);
                  emitToast(polishCopy.toastFocusEntered, 'amber');
                }}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--btn-primary)]/45 bg-[var(--purple-panel)]/55 px-3 py-1.5 text-xs font-bold text-[var(--accent-text)] transition-all hover:border-[var(--nav-hover-gold)] hover:text-[var(--nav-hover-gold)] hover:shadow-[0_0_12px_rgba(245,158,11,0.3)] print:hidden"
              >
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{polishCopy.focusEnterLabel}</span>
              </button>
            )}
          </div>
        </div>
        {/* Global Client-Side Privacy Badge */}
        {tool.engineLocation === 'browser' ? (
          <div className="mt-3.5 inline-flex max-w-full items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/8 px-3.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>{ui.privacyBadgeFull}</span>
          </div>
        ) : tool.engineLocation === 'server' ? (
          <div className="mt-3.5 space-y-2.5">
            <div className="inline-flex max-w-full items-center gap-2 rounded-lg border border-sky-500/25 bg-sky-500/8 px-3.5 py-2 text-xs font-semibold text-sky-700 dark:text-sky-300">
              <Cloud className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <span>{ui.cloudBadgeFull}</span>
            </div>
            {!isOnline && (
              <div
                role="alert"
                className="flex max-w-3xl items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200"
              >
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <div>
                  <p className="font-bold">{pwaCopy.cloudOfflineTitle}</p>
                  <p className="mt-0.5 leading-relaxed opacity-90">{pwaCopy.cloudOfflineDesc}</p>
                </div>
              </div>
            )}
          </div>
        ) : null}

        <p className="mt-3 max-w-3xl text-base leading-relaxed text-[var(--text-secondary)]">
          {seoLocale ? seoLocale.intro : lang === 'ar' ? tool.longDescAr : lang === 'en' ? tool.longDescEn : localizedTool.shortDesc}
        </p>

        {/* Clear Structured Formats & Limits Summary Strip */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
              <FileCheck2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>{ui.inputFormats}</span>
            </div>
            <p className="mt-1 font-mono-tabular text-xs font-bold text-[var(--text-primary)]">
              {tool.supportedInputFormats.join(' · ')}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
              <FileCheck2 className="h-3.5 w-3.5 text-emerald-500" />
              <span>{ui.outputFormats}</span>
            </div>
            <p className="mt-1 font-mono-tabular text-xs font-bold text-[var(--text-primary)]">
              {tool.supportedOutputFormats.join(' · ')}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
              <HardDrive className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>{ui.maxFileLimit}</span>
            </div>
            <p className="mt-1 font-mono-tabular text-xs font-bold text-[var(--text-primary)]">
              {tool.id === 'screen-audio-webcam-recorder'
                ? t('غير محدود (ذاكرة الجهاز)', 'Unlimited (Browser Memory)')
                : tool.maxFileSizeMB > 0
                ? t(`${tool.maxFileSizeMB} ميجابايت للملف`, `${tool.maxFileSizeMB} MB per file`)
                : t('إدخال نصي (حتى 2000 حرف)', 'Text prompt (up to 2000 chars)')}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              <span>{ui.executionPrivacy}</span>
            </div>
            <p className="mt-1 text-xs font-bold text-[var(--text-primary)]">
              {tool.engineLocation === 'browser'
                ? ui.localEngine
                : tool.engineLocation === 'server'
                ? ui.serverEngine
                : t('قيد الجدولة في خارطة الطريق', 'Scheduled Roadmap Tool')}
            </p>
          </div>
        </div>
      </header>

      {/* Dropped File Ready Banner (shown if a workbench didn't auto-consume immediately) */}
      {pendingDroppedFile && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--btn-primary)]/35 bg-[var(--purple-panel)]/50 px-4 py-3 text-xs">
          <div className="flex min-w-0 items-center gap-2 font-semibold text-[var(--text-primary)]">
            <Upload className="h-4 w-4 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
            <span className="truncate">
              {ecoCopy.chainedBannerPrefix}{' '}
              <span dir="ltr" className="font-mono-tabular">
                {pendingDroppedFile.name}
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPendingDroppedFile(null)}
            aria-label={ecoCopy.dismissLabel}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Workspace / Upload Area */}
      <div
        ref={workspaceRef}
        className={
          focusMode
            ? 'fixed inset-0 z-[60] overflow-y-auto bg-[var(--bg-page)] px-4 pb-10 pt-3 sm:px-6 md:px-10'
            : ''
        }
      >
      {focusMode && (
        <div className="sticky top-0 z-20 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--btn-primary)]/40 bg-[var(--bg-nav)]/95 px-4 py-2.5 shadow-[0_6px_24px_-12px_rgba(194,9,193,0.45)] backdrop-blur-md">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-[var(--nav-active-color)]">
              {seoLocale ? seoLocale.name : localizedTool.name}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">{polishCopy.focusEscHint}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setFocusMode(false);
              emitToast(polishCopy.toastFocusExited, 'accent');
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--nav-hover-gold)]/55 bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold text-[var(--nav-hover-gold)] transition-colors hover:bg-[var(--bg-elevated)]"
          >
            <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{polishCopy.focusExitLabel}</span>
          </button>
        </div>
      )}
      <Suspense
        fallback={
          <div
            role="status"
            aria-live="polite"
            className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center"
          >
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--border-subtle)] border-t-[var(--btn-primary)]" />
            <p className="text-sm font-medium text-[var(--text-secondary)]">
              {t('جاري تحميل مساحة عمل الأداة...', 'Loading tool workspace...')}
            </p>
          </div>
        }
      >
        {tool.status === 'available' && tool.section !== 'excel' ? (
          <MediaWorkspaceShell
            tool={tool}
            toolTitle={seoLocale ? seoLocale.name : localizedTool.name}
            lang={lang}
            forcedLang={forcedLang}
            navOnly={
              tool.id === 'smart-text-diff-similarity' ||
              tool.id === 'slug-hashtag-seo-optimizer' ||
              tool.id === 'bulk-text-list-transformer' ||
              tool.id === 'pro-qr-generator-scanner' ||
              tool.id === 'barcode-generator-scanner' ||
              tool.id === 'remove-background' ||
              tool.id === 'video-to-audio' ||
              tool.id === 'screen-audio-webcam-recorder' ||
              tool.id === 'video-trimmer-aspect-resizer' ||
              tool.id === 'device-mockup-studio' ||
              tool.id === 'smart-image-ocr-docx' ||
              tool.id === 'receipt-document-scanner' ||
              tool.id === 'pixel-art-mosaic-studio' ||
              tool.id === 'excel-to-charts-dashboard' ||
              tool.id === 'markdown-ascii-table-builder' ||
              tool.id === 'font-inspector-previewer' ||
              tool.id === 'pdf-table-splitter-xlsx' ||
              tool.id === 'edge-detection-line-art' ||
              tool.id === 'convolution-kernel-lab' ||
              tool.id === 'video-merger-joiner' ||
              tool.id === 'droste-effect-generator' ||
              tool.id === 'infinite-zoom-animation' ||
              tool.id === 'website-image-analyzer' ||
              tool.id === 'remove-object' ||
              tool.id === 'upscale-image' ||
              tool.id === 'ecommerce-product-photo-studio' ||
              tool.id === 'video-to-url' ||
              tool.id === 'social-quote-maker' ||
              tool.id === 'rtl-meme-generator' ||
              tool.id === 'ascii-braille-art' ||
              tool.id === 'retro-dither-halftone-glitch' ||
              tool.id === 'steganography-invisible-watermark' ||
              tool.id === 'audio-visualizer-audiogram' ||
              tool.id === 'lut-film-color-grader' ||
              tool.id === 'face-plate-anonymizer' ||
              tool.id === 'long-screenshot-stitcher' ||
              tool.id === 'image-to-svg-vectorizer' ||
              tool.id === 'photo-3d-parallax-depth' ||
              tool.id === 'og-preview-generator' ||
              tool.id === 'id-card-a4-merger' ||
              tool.id === 'email-signature-generator' ||
              tool.id === 'seo-sitemap-robots-generator' ||
              tool.id === 'code-formatter-minifier' ||
              tool.id === 'pdf-assets-extractor' ||
              tool.id === 'password-generator-analyzer' ||
              tool.id === 'favicon-app-icon-generator' ||
              tool.id === 'color-blindness-simulator' ||
              tool.id === 'pitch-deck-generator' ||
              tool.id === 'diagram-studio' ||
              tool.id === 'ai-caption-studio'
            }
          >
            {renderWorkspace()}
          </MediaWorkspaceShell>
        ) : (
          renderWorkspace()
        )}
      </Suspense>
      </div>

      {/* Smart Tool Chaining: Suggested Next Step */}
      {tool.status === 'available' && (
        <NextStepChainingBar sourceTool={tool} langPrefix={forcedLang} />
      )}

      {/* Interactive Before & After Example (for active tools) */}
      <ToolBeforeAfterShowcase tool={tool} />

      {/* AdSense-Ready Slot (renders nothing while ADS_ENABLED is false; hidden in AI/batch tools & print) */}
      {!isAdExcludedTool(tool.id) && (
        <AdSlot slotName="workspaceBottom" format="horizontal" className="mt-10" />
      )}

      {seoConfig ? (
        <ToolSeoSection seoConfig={seoConfig} tool={tool} langPrefix={forcedLang} />
      ) : (
        <>
          {/* Legacy Steps, Features, Limitations (for tools pending Batch 2 & 3) */}
          {tool.status === 'available' ? (
            <>
            <section className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  {t('طريقة الاستخدام خطوة بخطوة', 'Step-by-Step Guide')}
                </h2>
                <ol className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {(lang === 'ar' ? tool.stepsAr : tool.stepsEn).map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="font-mono-tabular font-bold text-[var(--accent-text)]">
                        {idx + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  {t('المميزات الفعلية', 'Key Capabilities')}
                </h2>
                <ul className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {(lang === 'ar' ? tool.featuresAr : tool.featuresEn).map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  {t('الصيغ والقيود الحالية', 'Formats & Limitations')}
                </h2>
                <div className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                  <p className="font-mono-tabular text-xs text-[var(--text-primary)]">
                    {t('الإخراج:', 'Output:')} {tool.supportedOutputFormats.join(' · ')}
                  </p>
                  {(lang === 'ar' ? tool.limitationsAr : tool.limitationsEn).map((lim, idx) => (
                    <div key={idx} className="flex items-start gap-2.5">
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-text)]" />
                      <span>{lim}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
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
            </>
          ) : (
            <section className="mt-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                {t('تفاصيل المرحلة والقيود الحالية', 'Roadmap Stage & Limitations')}
              </h2>
              <div className="mt-3 space-y-2 text-sm text-[var(--text-secondary)]">
                {(lang === 'ar' ? tool.limitationsAr : tool.limitationsEn).map((lim, idx) => (
                  <div key={idx} className="flex items-start gap-2.5">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-text)]" />
                    <span>{lim}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 10 Opposite-Box FAQs */}
          <FaqOppositeGrid faqs={tool.faqs} toolNameAr={tool.nameAr} toolNameEn={tool.nameEn} />

          {/* Related Tools */}
          {relatedTools.length > 0 && (
            <section className="mt-14">
              <h2 className="text-2xl font-bold text-[var(--text-primary)]">
                {ui.relatedTools}
              </h2>
              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {relatedTools.map((rel) => (
                  <ToolCard key={rel.id} tool={rel} langPrefix={forcedLang} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
