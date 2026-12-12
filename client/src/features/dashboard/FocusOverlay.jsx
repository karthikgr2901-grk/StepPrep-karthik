import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from '@phosphor-icons/react';
import { hashString, poolFor } from './slogans';
import './focus.css';

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;

function enterFullscreen(el) {
  try {
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    const result = req?.call(el);
    // Rejected or unsupported (e.g. iOS Safari): the fixed overlay is the fallback, silently.
    if (result && typeof result.catch === 'function') result.catch(() => {});
  } catch {
    // ignore
  }
}

function leaveFullscreen() {
  try {
    if (!fsElement()) return;
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    const result = exit?.call(document);
    if (result && typeof result.catch === 'function') result.catch(() => {});
  } catch {
    // ignore
  }
}

/**
 * Full-screen focus mode. Rendered in a portal on document.body, so no transformed, filtered or backdrop-filtered
 * ancestor (tilt cards, glass panels) can turn position:fixed into a box relative to the card.
 * `requestFullscreen` is called from an effect that runs synchronously inside the opening click's task, which keeps
 * the user-gesture activation alive in current browsers.
 */
export function FocusOverlay({ exam, label, returnFocusRef, onClose, children }) {
  const rootRef = useRef(null);
  const closeRef = useRef(null);
  const closing = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const slogan = useRef(null);
  if (!slogan.current) {
    const pool = poolFor('calm');
    slogan.current = pool[hashString(`${exam._id}:${new Date().toDateString()}`) % pool.length];
  }

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    setLeaving(true);
    leaveFullscreen();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setTimeout(onClose, reduce ? 0 : 220);
  };
  const closeRefFn = useRef(close);
  closeRefFn.current = close;

  useEffect(() => {
    const root = rootRef.current;
    const opener = returnFocusRef?.current || document.activeElement;
    enterFullscreen(root);
    closeRef.current?.focus({ preventScroll: true });

    const html = document.documentElement;
    const prevBody = document.body.style.overflow;
    const prevHtml = html.style.overflow;
    document.body.style.overflow = 'hidden';
    html.style.overflow = 'hidden';

    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRefFn.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const nodes = [...root.querySelectorAll(FOCUSABLE)].filter((n) => !n.disabled && n.offsetParent !== null);
      if (!nodes.length) {
        e.preventDefault();
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !root.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    };
    // Esc in real full screen is consumed by the browser and only fires fullscreenchange: close with it.
    const onFsChange = () => {
      if (!fsElement() && !closing.current && root.dataset.wasFs === 'true') closeRefFn.current();
      root.dataset.wasFs = fsElement() ? 'true' : 'false';
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);

    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      document.body.style.overflow = prevBody;
      html.style.overflow = prevHtml;
      leaveFullscreen();
      (returnFocusRef?.current || opener)?.focus?.({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <div
      ref={rootRef}
      className={`cd-focus ${leaving ? 'is-leaving' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <button
        ref={closeRef}
        type="button"
        className="sp-btn cd-focus__close"
        onClick={close}
        aria-label="Exit focus mode"
      >
        <X size={18} aria-hidden="true" /> Exit
      </button>
      <div className="cd-focus__inner">
        <p className="cd-focus__subject">{exam.subject?.name}</p>
        <h2 className="cd-focus__title">{exam.title}</h2>
        {children}
        <p className="cd-focus__slogan">&ldquo;{slogan.current}&rdquo;</p>
      </div>
    </div>,
    document.body
  );
}
