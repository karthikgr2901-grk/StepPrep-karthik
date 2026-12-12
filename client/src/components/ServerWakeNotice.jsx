import { useEffect, useState } from 'react';

/** Friendly notice while the (free-tier) API is waking up, instead of a blank page. */
export function ServerWakeNotice() {
  const [waking, setWaking] = useState(null);
  useEffect(() => {
    const onWake = (e) => setWaking(e.detail?.waking ? e.detail : null);
    window.addEventListener('sp:api-waking', onWake);
    return () => window.removeEventListener('sp:api-waking', onWake);
  }, []);
  if (!waking) return null;
  return (
    <div className="sp-wake" role="status" aria-live="polite">
      <span className="sp-wake__dot" aria-hidden="true" />
      Waking up the server&hellip; attempt {waking.attempt} of {waking.max}. This can take up to a minute the first time.
    </div>
  );
}
