import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Globe,
  Laptop,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { DEVICE_MOCKUP_UI } from '../../i18n/stage3ToolsStrings.ts';
import {
  DEFAULT_DEVICE_MOCKUP_SETTINGS,
  MOCKUP_BG_PRESETS,
  drawSampleScreenSvgDataUrl,
  renderDeviceMockupCanvas,
  type DeviceMockupSettings,
  type MockupDeviceType,
} from '../../lib/deviceMockupEngine.ts';
import { consumeWorkflowHandoff } from '../../lib/workflowHandoff.ts';
import { UploadSourceMenu } from '../upload/UploadSourceMenu.tsx';
import { WorkflowHandoffBar } from './WorkflowHandoffBar.tsx';
import { ZoomPanViewport } from './ZoomPanViewport.tsx';

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = src;
  });
}

function canvasToPngFile(canvas: HTMLCanvasElement, filename: string): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Canvas export failed'));
          return;
        }
        resolve(new File([blob], filename, { type: 'image/png' }));
      },
      'image/png',
      1
    );
  });
}

export function DeviceMockupStudioWorkbench() {
  const { lang } = useApp();
  const s = DEVICE_MOCKUP_UI[lang] ?? DEVICE_MOCKUP_UI.en;

  const [settings, setSettings] = useState<DeviceMockupSettings>(DEFAULT_DEVICE_MOCKUP_SETTINGS);
  const [imageSrc, setImageSrc] = useState<string>(() => drawSampleScreenSvgDataUrl('iphone'));
  const [isCustomImage, setIsCustomImage] = useState(false);
  const [sourceName, setSourceName] = useState('sample-screen');
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const objectUrlRef = useRef<string | null>(null);

  const handleFilesSelected = useCallback((files: File[]) => {
    const file = files[0];
    if (!file) return;
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setErrorMsg(null);
    setSourceName(file.name.replace(/\.[^.]+$/, '') || 'device-mockup');
    setIsCustomImage(true);
    setImageSrc(url);
  }, []);

  // Consume workflow handoff from another tool if present
  useEffect(() => {
    const handoff = consumeWorkflowHandoff('image', 'device-mockup-studio');
    if (handoff && handoff.files.length > 0) {
      handleFilesSelected(handoff.files);
    }
  }, [handleFilesSelected]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  // Decode current image src
  useEffect(() => {
    let active = true;
    loadImageElement(imageSrc)
      .then((img) => {
        if (active) setLoadedImg(img);
      })
      .catch(() => {
        if (active) setErrorMsg('Could not decode image.');
      });
    return () => {
      active = false;
    };
  }, [imageSrc]);

  // Re-render live preview
  useEffect(() => {
    if (!loadedImg || !previewCanvasRef.current) return;
    renderDeviceMockupCanvas(previewCanvasRef.current, loadedImg, settings, 1100);
  }, [loadedImg, settings]);

  const handleDeviceChange = (device: MockupDeviceType) => {
    setSettings((prev) => ({
      ...prev,
      device,
      canvasWidth: device === 'iphone' ? 1400 : 1600,
      canvasHeight: device === 'iphone' ? 1400 : 1120,
    }));
    if (!isCustomImage) {
      setImageSrc(drawSampleScreenSvgDataUrl(device));
    }
  };

  const handleLoadSample = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setIsCustomImage(false);
    setSourceName(`sample-${settings.device}`);
    setErrorMsg(null);
    setImageSrc(drawSampleScreenSvgDataUrl(settings.device));
  };

  const buildFullResCanvas = (): HTMLCanvasElement | null => {
    if (!loadedImg) return null;
    const out = document.createElement('canvas');
    renderDeviceMockupCanvas(out, loadedImg, settings);
    return out;
  };

  const handleDownloadPng = async () => {
    const out = buildFullResCanvas();
    if (!out) return;
    setExporting(true);
    try {
      const file = await canvasToPngFile(out, `${sourceName}-${settings.device}-mockup.png`);
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setExporting(false);
    }
  };

  const getExportFiles = async (): Promise<File[]> => {
    const out = buildFullResCanvas();
    if (!out) return [];
    const file = await canvasToPngFile(out, `${sourceName}-${settings.device}-mockup.png`);
    return [file];
  };

  const deviceOptions: Array<{
    id: MockupDeviceType;
    label: string;
    icon: typeof Smartphone;
  }> = [
    { id: 'iphone', label: s.iphone, icon: Smartphone },
    { id: 'macbook', label: s.macbook, icon: Laptop },
    { id: 'ipad', label: s.ipad, icon: Tablet },
    { id: 'browser', label: s.browser, icon: Globe },
  ];

  const isTransparent = settings.bgPreset === 'transparent';

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-[var(--text-primary)]">{s.heading}</h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{s.subheading}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <UploadSourceMenu
            onFilesSelected={handleFilesSelected}
            onError={setErrorMsg}
            primaryLabelAr={s.uploadBtn}
            primaryLabelEn={s.uploadBtn}
          />
          <button
            type="button"
            onClick={handleLoadSample}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{s.loadSample}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-500">
          {errorMsg}
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Controls Sidebar */}
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:col-span-4">
          {/* Device Frame */}
          <div>
            <p className="mb-2 text-xs font-bold text-[var(--text-primary)]">{s.deviceLabel}</p>
            <div className="grid grid-cols-2 gap-2">
              {deviceOptions.map((opt) => {
                const Icon = opt.icon;
                const active = settings.device === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleDeviceChange(opt.id)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/70 text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Frame Color or Browser URL */}
          {settings.device === 'browser' ? (
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[var(--text-primary)]">
                {s.browserUrl}
              </label>
              <input
                type="text"
                dir="ltr"
                value={settings.browserUrl}
                onChange={(e) => setSettings((prev) => ({ ...prev, browserUrl: e.target.value }))}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)]"
                placeholder="https://your-product.com"
              />
            </div>
          ) : (
            <div>
              <p className="mb-2 text-xs font-bold text-[var(--text-primary)]">{s.frameColor}</p>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['space-black', s.spaceBlack, '#27272a'],
                    ['titanium-silver', s.titaniumSilver, '#d4d4d8'],
                    ['midnight-blue', s.midnightBlue, '#1e293b'],
                  ] as const
                ).map(([id, label, swatch]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSettings((prev) => ({ ...prev, frameColor: id }))}
                    className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-[10px] font-semibold cursor-pointer ${
                      settings.frameColor === id
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/50 text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <span
                      className="h-4 w-4 rounded-full border border-white/30"
                      style={{ backgroundColor: swatch }}
                    />
                    <span className="truncate max-w-full">{label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Background Presets */}
          <div>
            <p className="mb-2 text-xs font-bold text-[var(--text-primary)]">{s.background}</p>
            <div className="grid grid-cols-4 gap-2">
              {MOCKUP_BG_PRESETS.map((preset) => {
                const active = settings.bgPreset === preset.id;
                const bgCss = preset.isTransparent
                  ? 'repeating-conic-gradient(#cbd5e1 0% 25%, #f8fafc 0% 50%) 50% / 10px 10px'
                  : `linear-gradient(${preset.angleDeg}deg, ${preset.stops.join(', ')})`;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={s.bgLabels[preset.id] ?? preset.labelEn}
                    onClick={() => setSettings((prev) => ({ ...prev, bgPreset: preset.id }))}
                    className={`group flex flex-col items-center gap-1 rounded-lg border p-1 cursor-pointer ${
                      active
                        ? 'border-[var(--btn-primary)] ring-2 ring-[var(--btn-primary)]/40'
                        : 'border-[var(--border-subtle)] hover:border-[var(--text-secondary)]'
                    }`}
                  >
                    <span className="h-7 w-full rounded-md" style={{ background: bgCss }} />
                    <span className="w-full truncate text-center text-[9px] font-medium text-[var(--text-secondary)]">
                      {s.bgLabels[preset.id] ?? preset.labelEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3D Tilt & Transform Sliders */}
          <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
            {(
              [
                ['tiltX', s.tiltX, -24, 24, '°'],
                ['tiltY', s.tiltY, -24, 24, '°'],
                ['rotateZ', s.rotateZ, -15, 15, '°'],
                ['scale', s.scale, 65, 105, '%'],
                ['shadowStrength', s.shadow, 0, 100, '%'],
              ] as const
            ).map(([key, label, min, max, unit]) => (
              <div key={key}>
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[var(--text-secondary)]">{label}</span>
                  <span className="font-mono font-bold text-[var(--text-primary)]">
                    {settings[key]}
                    {unit}
                  </span>
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  value={settings[key]}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                  }
                  className="w-full accent-[var(--btn-primary)]"
                />
              </div>
            ))}

            <label className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer">
              <span>{s.glare}</span>
              <input
                type="checkbox"
                checked={settings.glare}
                onChange={(e) => setSettings((prev) => ({ ...prev, glare: e.target.checked }))}
                className="h-4 w-4 accent-[var(--btn-primary)]"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() =>
              setSettings({
                ...DEFAULT_DEVICE_MOCKUP_SETTINGS,
                device: settings.device,
                canvasWidth: settings.canvasWidth,
                canvasHeight: settings.canvasHeight,
              })
            }
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{s.reset}</span>
          </button>
        </div>

        {/* Live Preview & Export */}
        <div className="flex flex-col gap-4 lg:col-span-8">
          <ZoomPanViewport
            requireHandForSinglePointer={false}
            resetKey={`${settings.device}-${settings.canvasWidth}x${settings.canvasHeight}-${Boolean(loadedImg)}`}
            viewportClassName={`flex min-h-[380px] flex-1 items-center justify-center rounded-2xl border border-[var(--border-subtle)] ${
              isTransparent
                ? 'bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:16px_16px] bg-slate-100 dark:bg-slate-900'
                : 'bg-[var(--bg-page)]'
            }`}
            contentClassName="flex items-center justify-center p-4"
          >
            <canvas
              ref={previewCanvasRef}
              className="max-h-[540px] w-auto max-w-full rounded-xl shadow-xl"
            />
          </ZoomPanViewport>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
              <span>{s.localNote}</span>
            </div>
            <button
              type="button"
              disabled={!loadedImg || exporting}
              onClick={() => void handleDownloadPng()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg brand-gradient px-5 text-xs font-bold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{exporting ? s.exporting : s.downloadPng}</span>
            </button>
          </div>

          <WorkflowHandoffBar
            kind="image"
            getFiles={getExportFiles}
            sourceLabel={s.heading}
          />
        </div>
      </div>
    </div>
  );
}
