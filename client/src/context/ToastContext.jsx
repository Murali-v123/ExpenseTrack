import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertCircle, Info, RotateCcw, X } from 'lucide-react';

const ToastContext = createContext(null);

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback(({ message, type = 'info', undoAction = null, duration = 5000 }) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 5);

    const newToast = {
      id,
      message,
      type,
      undoAction,
      duration,
    };

    setToasts((prev) => [...prev, newToast]);

    if (duration > 0) {
      setTimeout(() => {
        setToasts((current) => current.filter((t) => t.id !== id));
      }, duration);
    }
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const showSuccess = useCallback((message, duration = 4000) => {
    addToast({ message, type: 'success', duration });
  }, [addToast]);

  const showError = useCallback((message, duration = 5000) => {
    addToast({ message, type: 'error', duration });
  }, [addToast]);

  const showUndo = useCallback((message, onUndo, duration = 6000) => {
    addToast({ message, type: 'undo', undoAction: onUndo, duration });
  }, [addToast]);

  return (
    <ToastContext.Provider
      value={{
        addToast,
        removeToast,
        showSuccess,
        showError,
        showUndo,
      }}
    >
      {children}

      {/* Floating Toast Container */}
      <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
        {toasts.map((toast) => {
          const isUndo = toast.type === 'undo';
          const isSuccess = toast.type === 'success';
          const isError = toast.type === 'error';

          return (
            <div
              key={toast.id}
              className={`pointer-events-auto p-3.5 rounded-xl border shadow-xl flex items-center justify-between gap-3 text-xs animate-in slide-in-from-bottom-5 duration-200 ${
                isError
                  ? 'bg-[var(--color-danger-surface)] border-[var(--color-expense)]/30 text-[var(--color-expense-muted)]'
                  : isSuccess
                  ? 'bg-[var(--color-success-bg)] border-[var(--color-success)]/30 text-[var(--color-income)]'
                  : 'bg-[var(--color-surface-card)] border-[var(--color-border-muted)] text-[var(--color-text)]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {isSuccess ? (
                  <CheckCircle2 className="w-4 h-4 text-[var(--color-success)] shrink-0" />
                ) : isError ? (
                  <AlertCircle className="w-4 h-4 text-[var(--color-expense)] shrink-0" />
                ) : (
                  <Info className="w-4 h-4 text-[var(--color-savings-muted)] shrink-0" />
                )}
                <span className="truncate">{toast.message}</span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isUndo && toast.undoAction && (
                  <button
                    onClick={() => {
                      toast.undoAction();
                      removeToast(toast.id);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] font-semibold text-xs transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Undo</span>
                  </button>
                )}
                <button
                  onClick={() => removeToast(toast.id)}
                  className="p-1 rounded text-[var(--color-text-muted)] hover:text-white transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};
