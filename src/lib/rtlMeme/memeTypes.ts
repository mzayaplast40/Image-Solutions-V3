export type MemeLayoutMode =
  | 'impact-macro'
  | 'caption-bar'
  | 'lower-third'
  | 'free-canvas'
  | 'two-panel'
  | 'three-reaction'
  | 'four-tier'
  | 'fake-tweet'
  | 'fake-chat';

export type MemeFontKey =
  | 'auto'
  | 'cairo'
  | 'tajawal'
  | 'nastaliq'
  | 'anton'
  | 'caption-sans';

export type MemeTextDirection = 'auto' | 'rtl' | 'ltr';

export type MemeTextAlign = 'start' | 'center' | 'end';

export type MemeAspectPreset = 'auto' | '1:1' | '4:5' | '9:16';

export type MemeScriptKind = 'arabic' | 'urdu' | 'latin';

export interface MemeTextLayer {
  id: string;
  label: string;
  text: string;
  /** Normalized center X (0..1) of canvas */
  x: number;
  /** Normalized center Y (0..1) of canvas */
  y: number;
  /** Normalized max box width (0.15..0.96) */
  widthRatio: number;
  /** Normalized max box height (0.06..0.65) */
  heightRatio: number;
  rotationDeg: number;
  fontSizeMin: number;
  fontSizeMax: number;
  fontKey: MemeFontKey;
  fontWeight: 600 | 700 | 800;
  direction: MemeTextDirection;
  align: MemeTextAlign;
  uppercaseLatin: boolean;
  fillColor: string;
  fillGradientEnabled: boolean;
  fillGradientEnd: string;
  strokeColor: string;
  strokeWidth: number;
  shadowBlur: number;
  shadowColor: string;
  glowEnabled: boolean;
  glowColor: string;
  boxBgEnabled: boolean;
  boxBgColor: string;
  boxBgOpacity: number;
  autoFit: boolean;
}

export type MemeStickerKind = 'emoji' | 'speech-bubble' | 'cutout';

export type SpeechTailDirection = 'bottom-right' | 'bottom-left' | 'bottom-center' | 'none';

export interface MemeStickerLayer {
  id: string;
  kind: MemeStickerKind;
  x: number;
  y: number;
  widthRatio: number;
  heightRatio: number;
  rotationDeg: number;
  emoji?: string;
  bubbleText?: string;
  bubbleBgColor?: string;
  bubbleTextColor?: string;
  bubbleBorderColor?: string;
  tailDir?: SpeechTailDirection;
  cutoutId?: string;
}

export interface FakeSocialConfig {
  kind: 'tweet' | 'chat';
  displayName: string;
  handle: string;
  timestamp: string;
  body: string;
  darkCard: boolean;
  verified: boolean;
  rtlMirror: boolean;
  avatarInitials: string;
  avatarBgColor: string;
  avatarImageId?: string;
  likesCount: string;
  repostsCount: string;
  chatSenderLabel: string;
}

export interface CaptionBarConfig {
  text: string;
  bgColor: string;
  textColor: string;
  fontKey: MemeFontKey;
  align: MemeTextAlign;
}

export interface MemePanelSlot {
  slotIndex: number;
  imageId?: string;
  fit: 'cover' | 'contain';
  zoom: number;
  offsetX: number;
  offsetY: number;
}

export interface MemeDocumentState {
  layoutMode: MemeLayoutMode;
  aspectPreset: MemeAspectPreset;
  canvasBgColor: string;
  blankWidth: number;
  blankHeight: number;
  panelGapPx: number;
  panelDividerColor: string;
  captionBar: CaptionBarConfig;
  fakeSocial: FakeSocialConfig;
  panels: MemePanelSlot[];
  textLayers: MemeTextLayer[];
  stickerLayers: MemeStickerLayer[];
  selectedLayerId: string | null;
  selectedLayerKind: 'text' | 'sticker' | null;
  showSafeZones: boolean;
  showWatermark: boolean;
}

export interface HitBoxGeometry {
  layerId: string;
  layerKind: 'text' | 'sticker';
  cx: number;
  cy: number;
  width: number;
  height: number;
  rotationRad: number;
  resizeHandle: { x: number; y: number };
  rotateHandle: { x: number; y: number };
}

export interface MemeRenderResult {
  width: number;
  height: number;
  captionBarHeight: number;
  hitBoxes: HitBoxGeometry[];
  resolvedFontSizes: Record<string, number>;
}
