import { createContext, useContext, useState, useCallback, useMemo, useRef } from 'react';

const ToastContext = createContext(null);

let toastSeq = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, closing: true } : t)));
    const existing = timersRef.current.get(id);
    if (existing) window.clearTimeout(existing);
    const removeTimer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
      timersRef.current.delete(id);
    }, 180);
    timersRef.current.set(id, removeTimer);
  }, []);

  const notify = useCallback(
    (message, type = 'success') => {
      toastSeq += 1;
      const id = toastSeq;
      setToasts((prev) => [...prev.slice(-3), { id, message, type, closing: false }]);
      const autoTimer = window.setTimeout(() => {
        dismiss(id);
      }, 3600);
      timersRef.current.set(id, autoTimer);
    },
    [dismiss]
  );

  const toast = useMemo(
    () => ({
      success: (msg) => notify(msg, 'success'),
      error: (msg) => notify(msg, 'error'),
      info: (msg) => notify(msg, 'info'),
    }),
    [notify]
  );

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      <div
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0"
        aria-live="polite"
      >
        {toasts.map((item) => {
          const iconClass =
            item.type === 'error'
              ? 'bi-exclamation-circle text-rose-600 dark:text-rose-400'
              : item.type === 'info'
                ? 'bi-info-circle text-blue-600 dark:text-blue-400'
                : 'bi-check-circle text-emerald-600 dark:text-emerald-400';

          return (
            <div
              key={item.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 shadow-lg dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 ${
                item.closing ? 'anim-toast-out' : 'anim-toast'
              }`}
              role="status"
            >
              <i className={`bi ${iconClass} mt-0.5 shrink-0`} aria-hidden="true" />
              <span className="flex-1 leading-snug">{item.message}</span>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0"
                aria-label="Dismiss notification"
              >
                <i className="bi bi-x-lg text-xs" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
