import { useCallback, useRef, useState } from 'react';

import type { ToastData, ToastTone } from './Toast.tsx';

/**
 * 管理單一 Toast 顯示、重設與關閉狀態的 Hook。
 */
export function useToast() {
  const [toast, setToast] = useState<ToastData | null>(null);
  const nextIdRef = useRef(0);

  const showToast = useCallback((message: string, tone: ToastTone = 'warning') => {
    nextIdRef.current += 1;
    setToast({ id: nextIdRef.current, message, tone });
  }, []);

  const clearToast = useCallback(() => {
    setToast(null);
  }, []);

  return { toast, showToast, clearToast } as const;
}
