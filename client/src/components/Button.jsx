import { forwardRef, useEffect, useRef, useState } from 'react';
import './Button.css';

/**
 * Liquid glass button. The click action runs on the native `click` event (i.e. on release).
 * If onClick returns a promise, the button shows an inline spinner (width stays fixed), then a check on
 * success or a shake on error. Press ripple and cursor highlight are added globally by liquidGlass.js.
 */
export const Button = forwardRef(function Button(
  {
    variant = 'default',
    size = 'md',
    type = 'button',
    loading = false,
    disabled = false,
    className = '',
    onClick,
    children,
    ...rest
  },
  ref
) {
  const [state, setState] = useState('idle'); // idle | loading | success | error
  const alive = useRef(true);
  const timer = useRef(null);
  useEffect(
    () => () => {
      alive.current = false;
      clearTimeout(timer.current);
    },
    []
  );

  const busy = loading || state === 'loading';
  const showState = busy || state === 'success';

  const handleClick = (e) => {
    const result = onClick?.(e);
    if (result && typeof result.then === 'function') {
      setState('loading');
      result.then(
        () => {
          if (!alive.current) return;
          setState('success');
          timer.current = setTimeout(() => alive.current && setState('idle'), 900);
        },
        () => {
          if (!alive.current) return;
          setState('error');
          timer.current = setTimeout(() => alive.current && setState('idle'), 420);
        }
      );
    }
  };

  const classes = [
    'sp-btn',
    variant !== 'default' ? `sp-btn--${variant}` : '',
    size !== 'md' ? `sp-btn--${size}` : '',
    state === 'error' ? 'sp-btn--shake' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      ref={ref}
      type={type}
      className={classes}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onClick={onClick ? handleClick : undefined}
      {...rest}
    >
      {showState ? (
        <>
          <span style={{ visibility: 'hidden', display: 'inline-flex', alignItems: 'center', gap: 'inherit' }}>{children}</span>
          <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }} aria-hidden="true">
            {busy ? (
              <span className="sp-btn__spinner" />
            ) : (
              <svg className="sp-btn__check" viewBox="0 0 24 24">
                <path d="M5 13l4 4L19 7" />
              </svg>
            )}
          </span>
          <span className="sr-only">{busy ? 'Working' : 'Done'}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
});
