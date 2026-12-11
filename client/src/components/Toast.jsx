import { createContext, useCallback, useContext, useState } from 'react';
import * as RadixToast from '@radix-ui/react-toast';
import { Button } from './Button';
import './Toast.css';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  // Mark closed first so the exit animation can play, then drop it.
  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.map((item) => (item.id === id ? { ...item, open: false } : item)));
    setTimeout(() => setToasts((prev) => prev.filter((item) => item.id !== id)), 260);
  }, []);

  const addToast = useCallback((message, type = 'info', durationMs = 4000, action = null) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((prev) => [...prev, { id, message, type, durationMs, action }]);
    return id;
  }, []);

  const toast = {
    info: (msg, opts = {}) => addToast(msg, 'info', opts.durationMs ?? 4000, opts.action),
    success: (msg, opts = {}) => addToast(msg, 'success', opts.durationMs ?? 4000, opts.action),
    warning: (msg, opts = {}) => addToast(msg, 'warning', opts.durationMs ?? 4500, opts.action),
    error: (msg, opts = {}) => addToast(msg, 'error', opts.durationMs ?? 6000, opts.action),
  };

  return (
    <ToastContext.Provider value={toast}>
      <RadixToast.Provider swipeDirection="right">
        {children}
        {toasts.map((item) => (
          <RadixToast.Root
            key={item.id}
            open={item.open !== false}
            duration={item.durationMs}
            style={{ "--toast-dur": `${item.durationMs}ms` }}
            onOpenChange={(open) => {
              if (!open) dismissToast(item.id);
            }}
            className={`sp-toast sp-toast--${item.type}`}
            role="status"
          >
            <RadixToast.Description>{item.message}</RadixToast.Description>
            <span className="sp-toast__bar" aria-hidden="true" />
            {item.action && (
              <RadixToast.Action asChild altText={item.action.label}>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    item.action.onClick();
                    dismissToast(item.id);
                  }}
                >
                  {item.action.label}
                </Button>
              </RadixToast.Action>
            )}
            <RadixToast.Close asChild>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => dismissToast(item.id)}
                aria-label="Dismiss notification"
              >
                Dismiss
              </Button>
            </RadixToast.Close>
          </RadixToast.Root>
        ))}
        <RadixToast.Viewport className="sp-toast-region" aria-live="polite" />
      </RadixToast.Provider>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
