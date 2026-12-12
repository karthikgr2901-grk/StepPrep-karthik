import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react';

const ACTIVE = '[aria-pressed="true"], [aria-selected="true"], [data-state="active"], .sp-btn--primary';

/**
 * Segmented control / tab strip with a glass thumb that glides to the active option (transform only).
 * Works with any children that mark the active one via aria-pressed / aria-selected / data-state / primary variant.
 */
export const Segmented = forwardRef(function Segmented({ as: Tag = 'div', className = '', children, ...rest }, ref) {
  const holder = useRef(null);
  const thumb = useRef(null);
  useImperativeHandle(ref, () => holder.current);

  const place = useCallback(() => {
    const host = holder.current;
    const t = thumb.current;
    if (!host || !t) return;
    const active = host.querySelector(ACTIVE);
    if (!active || active === t) {
      t.style.opacity = '0';
      return;
    }
    const h = host.getBoundingClientRect();
    const a = active.getBoundingClientRect();
    // Rects include any ancestor scale() (e.g. the scaled tablet demo); convert back to layout pixels.
    const k = host.offsetWidth ? h.width / host.offsetWidth : 1;
    t.style.width = `${a.width / k}px`;
    t.style.height = `${a.height / k}px`;
    t.style.transform = `translate(${(a.left - h.left) / k - host.clientLeft}px, ${(a.top - h.top) / k - host.clientTop}px)`;
    t.style.opacity = '1';
  }, []);

  useLayoutEffect(() => {
    place();
  });

  useEffect(() => {
    const host = holder.current;
    if (!host) return undefined;
    const mo = new MutationObserver(place);
    mo.observe(host, { attributes: true, subtree: true, attributeFilter: ['aria-pressed', 'aria-selected', 'data-state', 'class'] });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null;
    ro?.observe(host);
    window.addEventListener('resize', place);
    return () => {
      mo.disconnect();
      ro?.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [place]);

  return (
    <Tag ref={holder} className={`sp-seg ${className}`} {...rest}>
      <span ref={thumb} className="sp-seg__thumb" aria-hidden="true" />
      {children}
    </Tag>
  );
});
