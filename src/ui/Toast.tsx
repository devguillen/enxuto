import { useCallback, useEffect, useRef, useState } from 'react';

export interface ToastMessage {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
  tone?: 'normal' | 'erro';
}

export function useToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const counter = useRef(0);
  const show = useCallback((text: string, options: Omit<ToastMessage, 'id' | 'text'> = {}) => {
    counter.current += 1;
    setToast({ id: counter.current, text, ...options });
  }, []);
  const dismiss = useCallback(() => setToast(null), []);
  return { toast, show, dismiss };
}

export function Toast({ toast, onDismiss }: { toast: ToastMessage | null; onDismiss: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, toast.action ? 7000 : toast.tone === 'erro' ? 8000 : 3500);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 lg:bottom-8">
      {toast && (
        <div
          key={toast.id}
          role={toast.tone === 'erro' ? 'alert' : 'status'}
          className={`pointer-events-auto flex max-w-lg items-center gap-4 rounded-[3px] px-5 py-3.5 text-[0.95rem] shadow-folha-alta ${
            toast.tone === 'erro' ? 'bg-erro text-white' : 'bg-tinta text-papel'
          }`}
        >
          <span>{toast.text}</span>
          {toast.action && (
            <button
              type="button"
              className="shrink-0 font-bold underline-offset-4 hover:underline"
              onClick={() => {
                toast.action?.run();
                onDismiss();
              }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
