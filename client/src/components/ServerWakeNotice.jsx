import { useEffect, useState } from 'react';

/** Friendly notice while the (free-tier) API is waking up, instead of a blank page. */
export function ServerWakeNotice() {
  const [waking, setWaking] = useState(false);
  useEffect(() => {
    const onWake = (e) => setWaking(Boolean(e.detail?.waking));
    window.addEventListener('sp:api-waking', onWake);
    return () => window.removeEventListener('sp:api-waking', onWake);
  }, []);
  if (!waking) return null;
  return (
    <div className="sp-wake" role="status" aria-live="polite">
      <span className="sp-wake__dot" aria-hidden="true" />
      Waking up the server&hellip; this can take up to a minute the first time. Retrying automatically.
    </div>
  );
}
