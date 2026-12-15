import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';

export type ToastTone = 'warning' | 'error' | 'info';

export interface ToastData {
  readonly id: number;
  readonly message: string;
  readonly tone?: ToastTone;
}

export interface ToastProps {
  /** 要顯示的提示內容；為 null 時不渲染 */
  readonly toast: ToastData | null;
  /** 關閉提示的回呼（點擊關閉按鈕或自動逾時觸發） */
  readonly onClose: () => void;
  /** 自動關閉時間（毫秒）；設為 null 或 <= 0 則不自動關閉（預設 2400） */
  readonly durationMs?: number | null;
  /** 額外定位或樣式類別 */
  readonly className?: string;
}

const TONE_CLASSES: Readonly<Record<ToastTone, string>> = {
  warning: 'border-amber-400/85 text-amber-200',
  error: 'border-red-400/85 text-red-200',
  info: 'border-sky-400/85 text-sky-200',
};

const CLOSE_BUTTON_CLASSES: Readonly<Record<ToastTone, string>> = {
  warning: 'text-amber-200/80 hover:bg-amber-400/20 hover:text-amber-100',
  error: 'text-red-200/80 hover:bg-red-400/20 hover:text-red-100',
  info: 'text-sky-200/80 hover:bg-sky-400/20 hover:text-sky-100',
};

/**
 * 通用浮動 Toast 提示元件，支援自動關閉與手動點擊關閉。
 */
export function Toast({ toast, onClose, durationMs = 2400, className = '' }: ToastProps) {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!toast || durationMs === null || durationMs <= 0) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      onCloseRef.current();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [toast, durationMs]);

  if (!toast) {
    return null;
  }

  const tone: ToastTone = toast.tone ?? 'warning';

  return (
    <div
      key={toast.id}
      role="alert"
      aria-live="polite"
      className={`z-[70] flex w-max max-w-[calc(100vw-2rem)] items-center gap-2 rounded-lg border bg-slate-950/95 py-1.5 pr-2 pl-3 text-xs shadow-[0_6px_20px_rgba(0,0,0,0.75)] ${TONE_CLASSES[tone]} ${className}`}
    >
      <span>{toast.message}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="關閉提示"
        className={`inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded ${CLOSE_BUTTON_CLASSES[tone]}`}
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
