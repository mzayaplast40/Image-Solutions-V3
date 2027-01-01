import React, { useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  Copy,
  Eye,
  EyeOff,
  Folder,
  GripVertical,
  Image as ImageIcon,
  Lock,
  Shapes,
  Smile,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import {
  BLEND_MODES,
  type AlignMode,
  type LayerMaskShape,
  type StudioBlendMode,
  type StudioLayer,
} from '../../../lib/designStudioPro/types';
import { normalizeZIndices } from '../../../lib/designStudioPro/studioMath';
import type { DesignStudioProUiStrings } from '../../../i18n/stageI9Strings';

interface LayersPanelProps {
  layers: StudioLayer[];
  selectedIds: string[];
  onSelect: (id: string, additive: boolean) => void;
  onUpdateLayer: (id: string, patch: Partial<StudioLayer>) => void;
  onReorderDrag: (draggedId: string, targetId: string, position: 'above' | 'below') => void;
  onAlign: (mode: AlignMode) => void;
  onDistribute: (axis: 'horizontal' | 'vertical') => void;
  onGroupSelected: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  strings: DesignStudioProUiStrings;
  isRtl: boolean;
}

function LayerTypeIcon({ type }: { type: StudioLayer['type'] }) {
  if (type === 'text') return <Type className="h-3.5 w-3.5 text-sky-400" />;
  if (type === 'image') return <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />;
  if (type === 'shape') return <Shapes className="h-3.5 w-3.5 text-amber-400" />;
  if (type === 'sticker') return <Smile className="h-3.5 w-3.5 text-pink-400" />;
  return <Folder className="h-3.5 w-3.5 text-violet-400" />;
}

const MASK_SHAPES: readonly LayerMaskShape[] = ['none', 'rect', 'rounded', 'ellipse', 'circle', 'diamond'];

export const LayersPanel: React.FC<LayersPanelProps> = ({
  layers,
  selectedIds,
  onSelect,
  onUpdateLayer,
  onReorderDrag,
  onAlign,
  onDistribute,
  onGroupSelected,
  onDuplicateSelected,
  onDeleteSelected,
  strings,
  isRtl,
}) => {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const displayList = normalizeZIndices(layers).reverse(); // Topmost layer first
  const primary = layers.find((l) => l.id === selectedIds[0]) ?? null;

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-3">
      {/* Alignment & Multi-select Toolbar */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/70 p-2.5">
        <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-[var(--text-secondary)]">
          <span>{strings.alignLabel}</span>
          {selectedIds.length >= 2 && (
            <button
              type="button"
              onClick={onGroupSelected}
              className="rounded border border-[var(--btn-primary)]/50 bg-[var(--purple-panel)]/35 px-2 py-0.5 text-[10px] font-bold text-[var(--accent-text)]"
            >
              {strings.groupSelectedBtn}
            </button>
          )}
        </div>
        <div className="grid grid-cols-6 gap-1">
          {([
            { mode: 'left', icon: AlignStartHorizontal },
            { mode: 'center-h', icon: AlignCenterHorizontal },
            { mode: 'right', icon: AlignEndHorizontal },
            { mode: 'top', icon: AlignStartVertical },
            { mode: 'center-v', icon: AlignCenterVertical },
            { mode: 'bottom', icon: AlignEndVertical },
          ] as const).map(({ mode, icon: Icon }) => (
            <button
              key={mode}
              type="button"
              disabled={selectedIds.length === 0}
              onClick={() => onAlign(mode)}
              className="flex h-7 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-text)] disabled:opacity-40"
              aria-label={mode}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          ))}
        </div>
        <div className="mt-1.5 flex gap-1.5">
          <button
            type="button"
            disabled={selectedIds.length < 3}
            onClick={() => onDistribute('horizontal')}
            className="flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 text-[10px] font-semibold text-[var(--text-secondary)] disabled:opacity-40"
          >
            {strings.distributeHBtn}
          </button>
          <button
            type="button"
            disabled={selectedIds.length < 3}
            onClick={() => onDistribute('vertical')}
            className="flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 text-[10px] font-semibold text-[var(--text-secondary)] disabled:opacity-40"
          >
            {strings.distributeVBtn}
          </button>
        </div>
      </div>

      {/* Selected Layer Blend / Opacity / Mask Controls */}
      {primary ? (
        <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/70 p-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-bold text-[var(--text-primary)]">{primary.name}</span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={onDuplicateSelected}
                className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                aria-label={strings.duplicateBtn}
              >
                <Copy className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={onDeleteSelected}
                className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-rose-400"
                aria-label={strings.deleteLayerBtn}
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>

          <div>
            <div className="mb-0.5 flex justify-between text-[11px]">
              <span className="text-[var(--text-secondary)]">{strings.opacityLabel}</span>
              <span dir="ltr" className="font-mono-tabular font-bold text-[var(--accent-text)]">
                {Math.round(primary.opacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={primary.opacity}
              onChange={(e) => onUpdateLayer(primary.id, { opacity: Number(e.target.value) })}
              className="w-full accent-[#C209C1]"
            />
          </div>

          <label className="block space-y-1 text-[11px]">
            <span className="text-[var(--text-secondary)]">{strings.blendModeLabel}</span>
            <select
              value={primary.blendMode}
              onChange={(e) => onUpdateLayer(primary.id, { blendMode: e.target.value as StudioBlendMode })}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
            >
              {BLEND_MODES.map((bm) => (
                <option key={bm.id} value={bm.id}>
                  {isRtl ? bm.labelAr : bm.labelEn}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--text-secondary)]">{strings.maskLabel}</span>
              <label className="inline-flex items-center gap-1 text-[10px]">
                <input
                  type="checkbox"
                  checked={primary.mask.invert}
                  onChange={(e) =>
                    onUpdateLayer(primary.id, { mask: { ...primary.mask, invert: e.target.checked } })
                  }
                  className="accent-[#C209C1]"
                />
                {strings.maskInvertLabel}
              </label>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {MASK_SHAPES.map((shape) => (
                <button
                  key={shape}
                  type="button"
                  onClick={() => onUpdateLayer(primary.id, { mask: { ...primary.mask, shape } })}
                  className={`rounded border px-1.5 py-1 text-[10px] font-semibold capitalize ${
                    primary.mask.shape === shape
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/50 text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  {shape}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-2.5 text-center text-[11px] text-[var(--text-secondary)]">
          {strings.noSelectionHint}
        </p>
      )}

      {/* Drag-Reorderable Layers List */}
      <div className="max-h-64 space-y-1.5 overflow-y-auto pe-0.5">
        {displayList.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--text-secondary)]">{strings.layersEmpty}</p>
        ) : (
          displayList.map((layer) => {
            const isSelected = selectedIds.includes(layer.id);
            return (
              <div
                key={layer.id}
                draggable
                onDragStart={() => setDraggedId(layer.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggedId && draggedId !== layer.id) {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const pos = e.clientY < rect.top + rect.height / 2 ? 'above' : 'below';
                    onReorderDrag(draggedId, layer.id, pos);
                  }
                  setDraggedId(null);
                }}
                onClick={(e) => onSelect(layer.id, e.shiftKey || e.metaKey || e.ctrlKey)}
                className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs transition ${
                  layer.parentId ? 'ms-4' : ''
                } ${
                  isSelected
                    ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/40 text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)]/75 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab opacity-50" />
                <LayerTypeIcon type={layer.type} />
                <span className="min-w-0 flex-1 truncate font-medium">{layer.name}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdateLayer(layer.id, { visible: !layer.visible });
                  }}
                  className="p-0.5 hover:text-[var(--accent-text)]"
                  aria-label="Toggle visibility"
                >
                  {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 opacity-45" />}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdateLayer(layer.id, { locked: !layer.locked });
                  }}
                  className="p-0.5 hover:text-[var(--accent-text)]"
                  aria-label="Toggle lock"
                >
                  {layer.locked ? <Lock className="h-3.5 w-3.5 text-amber-400" /> : <Unlock className="h-3.5 w-3.5 opacity-45" />}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
