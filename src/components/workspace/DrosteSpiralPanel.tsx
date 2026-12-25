import React, { useRef, useState } from 'react';
import {
  Crosshair,
  Infinity as InfinityIcon,
  Layers,
  Minus,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { DROSTE_UI_STRINGS } from '../../i18n/drosteSpiralStrings.ts';
import {
  DEFAULT_DROSTE_CONFIG,
  DROSTE_PRESETS,
  applyDrostePreset,
  clampDrosteConfig,
  type DrosteAntiAliasing,
  type DrosteBlendMode,
  type DrostePresetId,
  type DrosteSpiralConfig,
} from '../../lib/drosteSpiralEngine.ts';

interface DrosteSpiralPanelProps {
  config: DrosteSpiralConfig;
  onChange: (next: DrosteSpiralConfig) => void;
}

export function DrosteSpiralPanel({ config, onChange }: DrosteSpiralPanelProps) {
  const { lang } = useApp();
  const s = DROSTE_UI_STRINGS[lang] ?? DROSTE_UI_STRINGS.en;

  const update = (patch: Partial<DrosteSpiralConfig>) => {
    onChange(clampDrosteConfig({ ...config, ...patch, presetId: patch.presetId ?? null }));
  };

  const applyPreset = (id: DrostePresetId) => {
    onChange(applyDrostePreset(id, false, config));
  };

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
      {/* Header & Enable Toggle */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <InfinityIcon className="h-4 w-4 shrink-0 text-[var(--accent-text)]" />
            <h4 className="truncate text-sm font-bold text-[var(--text-primary)]">{s.panelTitle}</h4>
          </div>
          <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-secondary)]">
            {s.panelSubtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            onChange(
              clampDrosteConfig({
                ...config,
                enabled: !config.enabled,
              })
            )
          }
          className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
            config.enabled
              ? 'bg-rose-600 text-white hover:bg-rose-700'
              : 'brand-gradient text-white hover:opacity-95'
          }`}
        >
          {config.enabled ? s.disableToggle : s.enableToggle}
        </button>
      </div>

      {/* 4 One-Click Presets (clicking enables Droste automatically) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            {s.presetsGroup}
          </span>
          <span className="font-mono-tabular text-[10px] text-emerald-600 dark:text-emerald-400">
            {s.localBadge}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {DROSTE_PRESETS.map((preset) => {
            const active = config.enabled && config.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`min-h-[34px] rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'brand-gradient border-transparent text-white shadow-sm'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                {s.presets[preset.id]}
              </button>
            );
          })}
        </div>
      </div>

      {config.enabled && (
        <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
          {/* 1. Nested Copy Settings */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text-primary)]">
                <Crosshair className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                {s.nestedGroup}
              </span>
              <button
                type="button"
                onClick={() => update({ centerX: 50, centerY: 50 })}
                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                {s.centerBtn}
              </button>
            </div>

            <p className="rounded-lg bg-[var(--bg-card)] px-2 py-1 text-[10px] text-[var(--text-secondary)]">
              {s.dragCenterHint}
            </p>

            {/* Inner Scale % */}
            <SliderRow
              label={s.innerScaleLabel}
              value={config.innerScalePct}
              unit="%"
              min={10}
              max={85}
              onChange={(v) => update({ innerScalePct: v })}
            />

            {/* Center X & Y */}
            <div className="grid grid-cols-2 gap-2">
              <SliderRow
                label={s.centerXLabel}
                value={config.centerX}
                unit="%"
                min={0}
                max={100}
                step={0.5}
                onChange={(v) => update({ centerX: v })}
              />
              <SliderRow
                label={s.centerYLabel}
                value={config.centerY}
                unit="%"
                min={0}
                max={100}
                step={0.5}
                onChange={(v) => update({ centerY: v })}
              />
            </div>

            {/* Twist per level (deg) */}
            <SliderRow
              label={s.twistLabel}
              value={config.twistDeg}
              unit="°"
              min={-180}
              max={180}
              onChange={(v) => update({ twistDeg: v })}
            />
          </div>

          {/* 2. Spiral Shape Settings */}
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text-primary)]">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              {s.spiralGroup}
            </span>

            {/* Strands (-6..+6) */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-primary)]">{s.strandsLabel}</span>
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="-"
                    onClick={() => update({ strands: Math.max(-6, config.strands - 1) })}
                    className="flex h-5 w-5 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="font-mono-tabular min-w-[28px] text-center text-xs font-bold text-[var(--accent-text)]">
                    {config.strands > 0 ? `+${config.strands}` : config.strands}
                  </span>
                  <button
                    type="button"
                    aria-label="+"
                    onClick={() => update({ strands: Math.min(6, config.strands + 1) })}
                    className="flex h-5 w-5 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={-6}
                max={6}
                step={1}
                value={config.strands}
                onChange={(e) => update({ strands: Number(e.target.value) })}
                className="w-full accent-[#C209C1]"
              />
              <p className="text-[10px] text-[var(--text-secondary)]">{s.strandsNote}</p>
            </div>

            {/* Infinite Zoom % */}
            <SliderRow
              label={s.zoomLabel}
              value={config.zoomPct}
              unit="%"
              min={-200}
              max={200}
              onChange={(v) => update({ zoomPct: v })}
            />

            {/* Global Rotation (deg) */}
            <SliderRow
              label={s.globalRotationLabel}
              value={config.globalRotationDeg}
              unit="°"
              min={-180}
              max={180}
              onChange={(v) => update({ globalRotationDeg: v })}
            />
          </div>

          {/* 3. Blend Mode */}
          <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text-primary)]">
              <Layers className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              {s.blendGroup}
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'above', label: s.blendAbove },
                  { id: 'behind', label: s.blendBehind },
                ] as Array<{ id: DrosteBlendMode; label: string }>
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => update({ blendMode: mode.id })}
                  className={`min-h-[34px] rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                    config.blendMode === mode.id
                      ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)] text-white'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            {config.blendMode === 'behind' && (
              <p className="text-[10px] text-[var(--text-secondary)]">{s.blendBehindHint}</p>
            )}
          </div>

          {/* 4. Anti-Aliasing & Reset */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                {s.antiAliasingLabel}
              </span>
              <div className="inline-flex overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                {([1, 2, 4] as DrosteAntiAliasing[]).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => update({ antiAliasing: level })}
                    className={`min-w-[38px] px-2 py-1 text-[11px] font-bold transition-colors ${
                      config.antiAliasing === level
                        ? 'brand-gradient text-white'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    {level}x
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onChange({ ...DEFAULT_DROSTE_CONFIG, enabled: true })}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {s.resetBtn}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function SliderRow({
  label,
  value,
  unit,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between gap-1 text-[11px]">
        <span className="truncate font-semibold text-[var(--text-primary)]">{label}</span>
        <span className="font-mono-tabular shrink-0 text-[var(--accent-text)]">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#C209C1]"
      />
    </div>
  );
}

/**
 * Interactive pointer-draggable vortex center handle drawn over the preview canvas.
 */
export function DrosteCenterOverlay({
  stageRef,
  centerX,
  centerY,
  onChange,
  onDragStateChange,
}: {
  stageRef: React.RefObject<HTMLDivElement | null>;
  centerX: number;
  centerY: number;
  onChange: (xPct: number, yPct: number) => void;
  onDragStateChange?: (dragging: boolean) => void;
}) {
  const { lang } = useApp();
  const s = DROSTE_UI_STRINGS[lang] ?? DROSTE_UI_STRINGS.en;
  const draggingRef = useRef(false);
  const [dragging, setDragging] = useState(false);

  const updateFromEvent = (e: React.PointerEvent) => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    onChange(Math.round(xPct * 10) / 10, Math.round(yPct * 10) / 10);
  };

  return (
    <div
      dir="ltr"
      className="pointer-events-none absolute inset-0 z-20"
    >
      {/* Subtle crosshair guide lines while dragging */}
      {dragging && (
        <>
          <div
            className="pointer-events-none absolute top-0 bottom-0 w-px bg-white/70 shadow"
            style={{ left: `${centerX}%` }}
          />
          <div
            className="pointer-events-none absolute left-0 right-0 h-px bg-white/70 shadow"
            style={{ top: `${centerY}%` }}
          />
        </>
      )}

      <button
        type="button"
        title={s.dragHandleLabel}
        aria-label={s.dragHandleLabel}
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          draggingRef.current = true;
          setDragging(true);
          onDragStateChange?.(true);
          (e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
          updateFromEvent(e);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          e.preventDefault();
          updateFromEvent(e);
        }}
        onPointerUp={(e) => {
          if (!draggingRef.current) return;
          draggingRef.current = false;
          setDragging(false);
          onDragStateChange?.(false);
          try {
            (e.currentTarget as HTMLButtonElement).releasePointerCapture(e.pointerId);
          } catch {
            // ignore release error if pointer already lost capture
          }
        }}
        onPointerCancel={() => {
          if (!draggingRef.current) return;
          draggingRef.current = false;
          setDragging(false);
          onDragStateChange?.(false);
        }}
        style={{
          left: `${centerX}%`,
          top: `${centerY}%`,
          transform: 'translate(-50%, -50%)',
        }}
        className={`pointer-events-auto absolute flex h-8 w-8 touch-none items-center justify-center rounded-full border-2 border-white bg-[#C209C1]/80 text-white shadow-[0_0_0_2px_rgba(0,0,0,0.45),0_4px_14px_rgba(0,0,0,0.35)] transition-transform ${
          dragging ? 'scale-115 cursor-grabbing ring-4 ring-white/40' : 'cursor-grab hover:scale-110'
        }`}
      >
        <Crosshair className="h-4 w-4" />
      </button>
    </div>
  );
}
