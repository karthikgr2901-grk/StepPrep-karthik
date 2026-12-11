import { useEffect, useState } from 'react';

export function OfflineBanner() {
  const [offline, setOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        backgroundColor: 'var(--warning-tint)',
        borderBottom: '1px solid var(--warning)',
        color: 'var(--ink-strong)',
        padding: '8px 16px',
        fontSize: '14px',
        textAlign: 'center',
      }}
    >
      You appear to be offline. Changes cannot be saved until your connection returns.
    </div>
  );
}
