import { forwardRef, useEffect, useState } from 'react';

function detectChromium() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Chrome|Chromium|Edg/i.test(ua) && !/Firefox|FxiOS/i.test(ua);
}

export function useBackdropSupport() {
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof CSS === 'undefined' || !CSS.supports) {
      setSupported(false);
      return;
    }
    const ok =
      CSS.supports('backdrop-filter', 'blur(1px)') ||
      CSS.supports('-webkit-backdrop-filter', 'blur(1px)');
    setSupported(ok);

    if (ok && detectChromium()) {
      document.documentElement.setAttribute('data-refract', 'true');
    } else {
      document.documentElement.setAttribute('data-refract', 'false');
    }
  }, []);

  return supported;
}

export const GlassSurface = forwardRef(function GlassSurface(
  {
    as: Component = 'div',
    level = 'base',
    refract = false,
    interactive = false,
    className = '',
    children,
    ...rest
  },
  ref
) {
  const backdropSupported = useBackdropSupport();

  const levelClass =
    level === 'clear' ? 'sp-glass-clear' : level === 'dense' ? 'sp-glass-dense' : 'sp-glass';

  const classes = [
    levelClass,
    refract && backdropSupported ? 'sp-glass-refract' : '',
    interactive ? 'sp-glass-interactive' : '',
    !backdropSupported ? 'glass-fallback' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Component ref={ref} className={classes} {...rest}>
      {children}
    </Component>
  );
});
