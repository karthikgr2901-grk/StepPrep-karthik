import { forwardRef, useCallback, useEffect, useRef } from 'react';
import { GlassSurface } from './ui/Glass';
import './TiltCard.css';

function canTilt() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return (
    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Apple-TV style tilt card for CLICKABLE cards only.
 * - `as` can be 'div' (gets role=button + keyboard support when onClick is set), 'a', 'button' or a Link component.
 * - `maxTilt` is the maximum rotation in degrees on each axis.
 */
export const TiltCard = forwardRef(function TiltCard(
  {
    as: Component = 'div',
    level = 'base',
    maxTilt = 9,
    className = '',
    children,
    onClick,
    onKeyDown,
    onPointerMove,
    onPointerLeave,
    onPointerEnter,
    ...rest
  },
  forwardedRef
) {
  const elRef = useRef(null);
  const frame = useRef(0);
  const tiltOn = useRef(false);

  const setRefs = useCallback(
    (node) => {
      elRef.current = node;
      if (typeof forwardedRef === 'function') forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    },
    [forwardedRef]
  );

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const handleEnter = (e) => {
    tiltOn.current = e.pointerType === 'mouse' && canTilt();
    elRef.current?.classList.toggle('tilt-card--tracking', tiltOn.current);
    onPointerEnter?.(e);
  };

  const handleMove = (e) => {
    onPointerMove?.(e);
    if (!tiltOn.current || !elRef.current) return;
    const el = elRef.current;
    const { clientX, clientY } = e;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      const px = (clientX - r.left) / r.width;
      const py = (clientY - r.top) / r.height;
      const dx = Math.max(-1, Math.min(1, (px - 0.5) * 2));
      const dy = Math.max(-1, Math.min(1, (py - 0.5) * 2));
      el.style.setProperty('--tilt-ry', `${(dx * maxTilt).toFixed(2)}deg`);
      el.style.setProperty('--tilt-rx', `${(-dy * maxTilt).toFixed(2)}deg`);
      el.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
      el.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
    });
  };

  const handleLeave = (e) => {
    cancelAnimationFrame(frame.current);
    tiltOn.current = false;
    const el = elRef.current;
    if (el) {
      el.classList.remove('tilt-card--tracking');
      el.style.removeProperty('--tilt-rx');
      el.style.removeProperty('--tilt-ry');
    }
    onPointerLeave?.(e);
  };

  const isNative = Component === 'a' || Component === 'button' || typeof Component !== 'string';
  const a11y = {};
  if (!isNative && onClick) {
    a11y.role = 'button';
    a11y.tabIndex = 0;
  }
  const handleKey = (e) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || isNative || !onClick) return;
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick(e);
    }
  };

  const classes = ['tilt-card', className].filter(Boolean).join(' ');

  return (
    <GlassSurface
      as={Component}
      level={level}
      ref={setRefs}
      className={classes}
      onClick={onClick}
      onKeyDown={handleKey}
      onPointerEnter={handleEnter}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      {...a11y}
      {...rest}
    >
      {children}
    </GlassSurface>
  );
});
