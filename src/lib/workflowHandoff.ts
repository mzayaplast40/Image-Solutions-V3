export type WorkflowKind = 'image' | 'pdf' | 'data' | 'video';

export interface WorkflowHandoffPayload {
  kind: WorkflowKind;
  files: File[];
  sourceLabel?: string;
  createdAt: number;
}

export interface WorkflowTarget {
  toolId: string;
  slug: string;
  kind: WorkflowKind;
  labelAr: string;
  labelEn: string;
}

export const IMAGE_HANDOFF_TARGETS: readonly WorkflowTarget[] = [
  { toolId: 'compress-image', slug: 'compress-image', kind: 'image', labelAr: 'ضغط الصورة', labelEn: 'Compress' },
  { toolId: 'convert-image', slug: 'image-converter', kind: 'image', labelAr: 'تحويل الصيغة (WebP/PNG/JPG)', labelEn: 'Convert Format' },
  { toolId: 'resize-image', slug: 'resize-image', kind: 'image', labelAr: 'تغيير الحجم', labelEn: 'Resize' },
  { toolId: 'favicon-generator', slug: 'favicon-generator', kind: 'image', labelAr: 'إنشاء Favicon', labelEn: 'Favicon' },
  { toolId: 'images-to-pdf', slug: 'images-to-pdf', kind: 'image', labelAr: 'إدراج في PDF', labelEn: 'Add to PDF' },
  { toolId: 'remove-solid-background', slug: 'remove-solid-background', kind: 'image', labelAr: 'إزالة الخلفية', labelEn: 'Remove Background' },
  { toolId: 'device-mockup-studio', slug: 'device-mockup-studio', kind: 'image', labelAr: 'صانع الموك اب 3D', labelEn: '3D Mockup' },
  { toolId: 'droste-effect-generator', slug: 'droste-effect-generator', kind: 'image', labelAr: 'مولد تأثير دروستي PiP', labelEn: 'Droste Effect PiP' },
  { toolId: 'infinite-zoom-animation', slug: 'infinite-zoom-animation', kind: 'image', labelAr: 'التكبير اللانهائي المتحرك', labelEn: 'Infinite Zoom Loop' },
  { toolId: 'image-color-picker', slug: 'image-color-picker', kind: 'image', labelAr: 'منتقي الألوان', labelEn: 'Color Picker' },
] as const;

export const PDF_HANDOFF_TARGETS: readonly WorkflowTarget[] = [
  { toolId: 'compress-pdf', slug: 'compress-pdf', kind: 'pdf', labelAr: 'ضغط PDF', labelEn: 'Compress PDF' },
  { toolId: 'merge-pdf', slug: 'merge-pdf', kind: 'pdf', labelAr: 'دمج PDF', labelEn: 'Merge PDF' },
  { toolId: 'pdf-editor', slug: 'pdf-editor', kind: 'pdf', labelAr: 'محرر PDF', labelEn: 'PDF Editor' },
  { toolId: 'word-pdf-converter', slug: 'word-pdf-converter', kind: 'pdf', labelAr: 'تحويل إلى Word', labelEn: 'Convert to Word' },
  { toolId: 'pdf-to-images', slug: 'pdf-to-images', kind: 'pdf', labelAr: 'تحويل إلى صور', labelEn: 'PDF to Images' },
] as const;

export const DATA_HANDOFF_TARGETS: readonly WorkflowTarget[] = [
  { toolId: 'csv-json-converter', slug: 'csv-json-converter', kind: 'data', labelAr: 'محول CSV / JSON', labelEn: 'CSV / JSON' },
  { toolId: 'excel-table-studio', slug: 'excel-table-studio', kind: 'data', labelAr: 'استوديو Excel', labelEn: 'Excel Studio' },
  { toolId: 'json-formatter-validator', slug: 'json-formatter-validator', kind: 'data', labelAr: 'منسّق JSON', labelEn: 'JSON Formatter' },
  { toolId: 'data-format-converter', slug: 'data-format-converter', kind: 'data', labelAr: 'تحويل صيغ البيانات', labelEn: 'Data Converter' },
  { toolId: 'file-metadata-inspector', slug: 'file-metadata-inspector', kind: 'data', labelAr: 'فحص الملف', labelEn: 'Inspect File' },
] as const;

export const VIDEO_HANDOFF_TARGETS: readonly WorkflowTarget[] = [
  {
    toolId: 'video-trimmer-aspect-resizer',
    slug: 'video-trimmer-aspect-resizer',
    kind: 'video',
    labelAr: 'مُقطّع ومُغيّر أبعاد الفيديو',
    labelEn: 'Video Trimmer & Resizer',
  },
  {
    toolId: 'video-to-audio',
    slug: 'video-to-audio',
    kind: 'video',
    labelAr: 'ضغط الفيديو واستخراج الصوت',
    labelEn: 'Video Compressor & Audio',
  },
  {
    toolId: 'video-merger-joiner',
    slug: 'video-merger-joiner',
    kind: 'video',
    labelAr: 'دامج مقاطع الفيديو السريع',
    labelEn: 'Video Merger & Joiner',
  },
  {
    toolId: 'video-to-url',
    slug: 'video-to-url',
    kind: 'video',
    labelAr: 'محوّل الفيديو إلى رابط وتضمين HTML5',
    labelEn: 'Video to URL & HTML5 Embed',
  },
] as const;

// Smart next-step priority chains per source tool slug
const IMAGE_WORKFLOW_CHAINS: Record<string, string[]> = {
  'compress-image': ['image-converter', 'resize-image', 'favicon-generator', 'images-to-pdf', 'remove-solid-background', 'image-color-picker'],
  'image-converter': ['compress-image', 'favicon-generator', 'images-to-pdf', 'resize-image', 'remove-solid-background', 'image-color-picker'],
  'jpg-to-webp': ['compress-image', 'favicon-generator', 'images-to-pdf', 'resize-image', 'image-color-picker'],
  'webp-to-jpg': ['compress-image', 'favicon-generator', 'images-to-pdf', 'resize-image', 'image-color-picker'],
  'resize-image': ['compress-image', 'image-converter', 'favicon-generator', 'images-to-pdf', 'remove-solid-background', 'image-color-picker'],
  'ai-image-generator': ['compress-image', 'resize-image', 'image-converter', 'favicon-generator', 'remove-solid-background', 'images-to-pdf'],
  'remove-solid-background': ['compress-image', 'favicon-generator', 'resize-image', 'image-converter', 'images-to-pdf', 'image-color-picker'],
  'remove-background': ['compress-image', 'favicon-generator', 'resize-image', 'image-converter', 'images-to-pdf', 'image-color-picker'],
  'favicon-generator': ['compress-image', 'resize-image', 'image-converter', 'images-to-pdf', 'image-color-picker'],
  'edge-detection-line-art': ['remove-solid-background', 'images-to-pdf', 'device-mockup-studio', 'compress-image', 'image-converter', 'resize-image'],
  'convolution-kernel-lab': ['compress-image', 'image-converter', 'resize-image', 'device-mockup-studio', 'images-to-pdf', 'remove-solid-background'],
  'droste-effect-generator': ['remove-solid-background', 'device-mockup-studio', 'compress-image', 'image-converter', 'resize-image', 'images-to-pdf'],
  'infinite-zoom-animation': ['remove-solid-background', 'device-mockup-studio', 'compress-image', 'image-converter', 'resize-image', 'images-to-pdf'],
};

const PDF_WORKFLOW_CHAINS: Record<string, string[]> = {
  'compress-pdf': ['merge-pdf', 'pdf-editor', 'word-pdf-converter', 'pdf-to-images'],
  'merge-pdf': ['compress-pdf', 'pdf-editor', 'word-pdf-converter', 'pdf-to-images'],
  'pdf-editor': ['compress-pdf', 'merge-pdf', 'word-pdf-converter', 'pdf-to-images'],
  'images-to-pdf': ['compress-pdf', 'merge-pdf', 'pdf-editor', 'word-pdf-converter'],
  'word-pdf-converter': ['compress-pdf', 'merge-pdf', 'pdf-editor', 'pdf-to-images'],
};

export function getContextualWorkflowTargets(
  kind: WorkflowKind,
  currentSlug: string,
  maxVisible = kind === 'image' ? 6 : 5
): WorkflowTarget[] {
  const baseTargets =
    kind === 'pdf'
      ? PDF_HANDOFF_TARGETS
      : kind === 'data'
      ? DATA_HANDOFF_TARGETS
      : kind === 'video'
      ? VIDEO_HANDOFF_TARGETS
      : IMAGE_HANDOFF_TARGETS;

  const preferredOrder =
    kind === 'image'
      ? IMAGE_WORKFLOW_CHAINS[currentSlug]
      : kind === 'pdf'
      ? PDF_WORKFLOW_CHAINS[currentSlug]
      : undefined;

  const ordered = preferredOrder
    ? [...baseTargets].sort((a, b) => {
        const ia = preferredOrder.indexOf(a.slug);
        const ib = preferredOrder.indexOf(b.slug);
        return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
      })
    : [...baseTargets];

  return ordered
    .filter((item) => item.slug !== currentSlug && item.toolId !== currentSlug)
    .slice(0, maxVisible);
}

// In-memory store avoids sessionStorage's 5 MB cap for large images, PDFs, and data files.
const pendingHandoffs = new Map<string, WorkflowHandoffPayload>();

export function setWorkflowHandoff(
  targetSlug: string,
  kind: WorkflowKind,
  files: File[],
  sourceLabel?: string
): void {
  if (!files.length) return;
  const payload: WorkflowHandoffPayload = {
    kind,
    files: [...files],
    sourceLabel,
    createdAt: Date.now(),
  };
  pendingHandoffs.set(targetSlug, payload);
  pendingHandoffs.set(`__kind__:${kind}`, payload);
}

export function consumeWorkflowHandoff(
  kind: WorkflowKind,
  preferredSlug?: string
): WorkflowHandoffPayload | null {
  const bySlug = preferredSlug ? pendingHandoffs.get(preferredSlug) : undefined;
  if (bySlug) {
    pendingHandoffs.delete(preferredSlug!);
    if (pendingHandoffs.get(`__kind__:${kind}`) === bySlug) {
      pendingHandoffs.delete(`__kind__:${kind}`);
    }
    return bySlug;
  }

  const byKind = pendingHandoffs.get(`__kind__:${kind}`);
  if (byKind) {
    pendingHandoffs.delete(`__kind__:${kind}`);
    for (const [k, v] of pendingHandoffs.entries()) {
      if (v === byKind) pendingHandoffs.delete(k);
    }
    return byKind;
  }

  return null;
}

export function uint8ArrayToPdfFile(bytes: Uint8Array, filename: string): File {
  const cleanName = filename.trim().toLowerCase().endsWith('.pdf')
    ? filename.trim()
    : `${filename.trim() || 'output'}.pdf`;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy.buffer], cleanName, { type: 'application/pdf' });
}

export function textToDataFile(content: string, filename: string, mimeType: string): File {
  const cleanName = filename.trim() || 'output.txt';
  return new File([content], cleanName, { type: mimeType });
}
