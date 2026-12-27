import { useEffect, useState } from 'react';
import { CheckCircle2, Sparkles, Star, X } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { POLISH_STRINGS } from '../../i18n/polishStrings.ts';
import { TOAST_EVENT_NAME, type ToastPayload, type ToastTone } from '../../lib/toastBus.ts';

interface ActiveToast {
  id: string;
  message: string;
  tone: ToastTone;
}

export function ToastContainer() {
  const { lang } = useApp();
  const copy = POLISH_STRINGS[lang];
  const [toasts, setToasts] = useState<ActiveToast[]>([]);

  useEffect(() => {
    const timers = new Map<string, number>();

    const handleToast = (event: Event) => {
      const detail = (event as CustomEvent<ToastPayload>).detail;
      if (!detail || !detail.message) return;
      const id = detail.id ?? `t-${Date.now()}`;
      const tone: ToastTone = detail.tone ?? 'accent';
      const duration = detail.durationMs ?? 3200;

      setToasts((prev) => [...prev.slice(-2), { id, message: detail.message, tone }]);

      const timer = window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
        timers.delete(id);
      }, duration);
      timers.set(id, timer);
    };

    window.addEventListener(TOAST_EVENT_NAME, handleToast);
    return () => {
      window.removeEventListener(TOAST_EVENT_NAME, handleToast);
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  if (toasts.length === 0) return null;

  const dismiss = (id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed bottom-20 end-4 z-[70] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 sm:bottom-6 sm:end-6 print:hidden"
    >
      {toasts.map((toast) => {
        const toneClasses =
          toast.tone === 'amber'
            ? 'border-amber-500/45 shadow-[0_10px_28px_-10px_rgba(245,158,11,0.45)]'
            : toast.tone === 'success'
            ? 'border-emerald-500/45 shadow-[0_10px_28px_-10px_rgba(16,185,129,0.4)]'
            : 'border-[var(--btn-primary)]/50 shadow-[0_10px_28px_-10px_rgba(194,9,193,0.45)]';

        const Icon =
          toast.tone === 'amber' ? Star : toast.tone === 'success' ? CheckCircle2 : Sparkles;

        const iconColor =
          toast.tone === 'amber'
            ? 'text-amber-500 dark:text-amber-400'
            : toast.tone === 'success'
            ? 'text-emerald-500 dark:text-emerald-400'
            : 'text-[var(--nav-active-color)]';

        return (
          <div
            key={toast.id}
            role="status"
            className={`toast-enter pointer-events-auto flex items-center gap-2.5 rounded-xl border bg-[var(--bg-surface)]/95 px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)] backdrop-blur-md ${toneClasses}`}
          >
            <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
            <span className="min-w-0 flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label={copy.toastDismiss}
              className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
