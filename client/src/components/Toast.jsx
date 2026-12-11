import { createContext, useCallback, useContext, useState } from 'react';
import * as RadixToast from '@radix-ui/react-toast';
import { Button } from './Button';
import './Toast.css';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const addToast = useCallback((message, type = 'info', durationMs = 4000) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((prev) => [...prev, { id, message, type, durationMs }]);
    return id;
  }, []);

  const toast = {
    info: (msg) => addToast(msg, 'info', 4000),
    success: (msg) => addToast(msg, 'success', 4000),
    warning: (msg) => addToast(msg, 'warning', 4500),
    error: (msg) => addToast(msg, 'error', 6000),
  };

  return (
    <ToastContext.Provider value={toast}>
      <RadixToast.Provider swipeDirection="right">
        {children}
        {toasts.map((item) => (
          <RadixToast.Root
            key={item.id}
            open
            duration={item.durationMs}
            onOpenChange={(open) => {
              if (!open) dismissToast(item.id);
            }}
            className={`sp-toast sp-toast--${item.type}`}
            role="status"
          >
            <RadixToast.Description>{item.message}</RadixToast.Description>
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
