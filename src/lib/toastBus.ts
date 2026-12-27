export type ToastTone = 'accent' | 'amber' | 'success';

export interface ToastPayload {
  id?: string;
  message: string;
  tone?: ToastTone;
  durationMs?: number;
}

export const TOAST_EVENT_NAME = 'image-solutions:toast';

export function emitToast(message: string, tone: ToastTone = 'accent', durationMs = 3200): void {
  if (typeof window === 'undefined' || !message) return;
  const detail: ToastPayload = {
    id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    message,
    tone,
    durationMs,
  };
  window.dispatchEvent(new CustomEvent<ToastPayload>(TOAST_EVENT_NAME, { detail }));
}
