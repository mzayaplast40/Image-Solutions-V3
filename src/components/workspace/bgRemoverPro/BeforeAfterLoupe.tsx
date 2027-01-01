import type { CSSProperties } from 'react';

interface BeforeAfterLoupeProps {
  visible: boolean;
  /** Pointer X in rendered element coordinates (0..width). */
  x: number;
  /** Pointer Y in rendered element coordinates (0..height). */
  y: number;
  /** Rendered element width in CSS px. */
  width: number;
  /** Rendered element height in CSS px. */
  height: number;
  originalSrc: string;
  cutoutSrc: string;
  originalLabel: string;
  cutoutLabel: string;
  zoom?: number;
  lensSize?: number;
}

/**
 * Circular 3× magnifier loupe comparing the original image (left half)
 * against the cutout composite (right half) right under the cursor.
 */
export function BeforeAfterLoupe({
  visible,
  x,
  y,
  width,
  height,
  originalSrc,
  cutoutSrc,
  originalLabel,
  cutoutLabel,
  zoom = 3,
  lensSize = 156,
}: BeforeAfterLoupeProps) {
  if (!visible || width <= 0 || height <= 0) return null;

  const half = lensSize / 2;
  const clampedX = Math.max(0, Math.min(width, x));
  const clampedY = Math.max(0, Math.min(height, y));
  const bgW = width * zoom;
  const bgH = height * zoom;
  const bgX = half - clampedX * zoom;
  const bgY = half - clampedY * zoom;

  const containerStyle: CSSProperties = {
    width: lensSize,
    height: lensSize,
    left: clampedX - half,
    top: clampedY - half,
  };

  const layerBase: CSSProperties = {
    backgroundSize: `${bgW}px ${bgH}px`,
    backgroundPosition: `${bgX}px ${bgY}px`,
    backgroundRepeat: 'no-repeat',
  };

  return (
    <div
      dir="ltr"
      style={containerStyle}
      className="pointer-events-none absolute z-30 overflow-hidden rounded-full border-2 border-white shadow-2xl ring-2 ring-black/35"
    >
      {/* Checkerboard base for transparent cutout */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(45deg, rgba(148,163,184,0.35) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.35) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.35) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.35) 75%)',
          backgroundSize: '14px 14px',
          backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0',
        }}
      />
      {/* Cutout right half */}
      <div
        className="absolute inset-0"
        style={{
          ...layerBase,
          backgroundImage: `url(${cutoutSrc})`,
        }}
      />
      {/* Original left half */}
      <div
        className="absolute inset-0"
        style={{
          ...layerBase,
          backgroundImage: `url(${originalSrc})`,
          clipPath: 'inset(0 50% 0 0)',
        }}
      />
      {/* Split divider */}
      <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-white shadow" />
      <span className="absolute bottom-2 left-2 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-bold text-white">
        {originalLabel}
      </span>
      <span className="absolute right-2 bottom-2 rounded bg-emerald-600/90 px-1.5 py-0.5 text-[9px] font-bold text-white">
        {cutoutLabel}
      </span>
    </div>
  );
}
