import { useEffect, useRef, useState } from 'react';
import { FLIP_MS } from './storyMachine';
import { Blank, PAGE_CONTENT } from './pages';

/** Leaves for each layout. Each leaf has a front and (in spread mode) a back page. */
export function leavesFor(mode) {
  if (mode === 'single') return PAGE_CONTENT.map((_, i) => ({ front: i, back: null }));
  return [0, 1, 2, 3].map((i) => ({ front: i * 2, back: i * 2 + 1 }));
}

function Face({ index, side }) {
  const Content = index == null ? Blank : PAGE_CONTENT[index];
  const isCover = index === 0;
  return (
    <div className={`nb-face nb-face--${side}`}>
      <div className={`nb-face__in ${isCover ? 'is-cover' : 'is-paper'}`}>
        <Content />
        {!isCover && <span className="nb-face__shade" aria-hidden="true" />}
        {!isCover && <span className="nb-face__grain" aria-hidden="true" />}
      </div>
      <span className="nb-face__sweep" aria-hidden="true" />
    </div>
  );
}

/**
 * CSS 3D notebook. Leaves rotate about the spine (rotateY 0 -> -180deg); only transform and opacity animate.
 * No ancestor of the 3D context uses overflow:hidden (Safari flattens preserve-3d in that case).
 */
export function Notebook({ state, dispatch, reduced, dissolving }) {
  const { k, to, phase, mode } = state;
  const leaves = leavesFor(mode);
  const N = leaves.length;
  const visualK = to ?? k;
  const flipping = phase === 'flippingForward' || phase === 'flippingBack';
  const movingIndex = phase === 'flippingForward' ? k : phase === 'flippingBack' ? to : -1;
  const closed = mode === 'spread' && visualK === 0;
  const [peek, setPeek] = useState(null); // 'next' | 'prev' | null
  const drag = useRef(null);
  const suppress = useRef(false);

  // Flip bookkeeping: settle the state machine when the CSS transition has had time to finish.
  useEffect(() => {
    if (!flipping) return undefined;
    const id = setTimeout(() => dispatch({ type: 'FLIP_END' }), (reduced ? 240 : FLIP_MS) + 40);
    return () => clearTimeout(id);
  }, [flipping, to, reduced, dispatch]);

  useEffect(() => {
    if (phase !== 'idle' && phase !== 'atPage') setPeek(null);
  }, [phase]);

  const onPointerDown = (e) => {
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onPointerUp = (e) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      suppress.current = true;
      setTimeout(() => {
        suppress.current = false;
      }, 0);
      dispatch({ type: dx < 0 ? 'NEXT' : 'PREV' });
    }
  };

  const onHitMove = (e, side) => {
    if (reduced || (phase !== 'idle' && phase !== 'atPage')) return;
    const r = e.currentTarget.getBoundingClientRect();
    const nearBottom = e.clientY > r.bottom - r.height * 0.28;
    const nearEdge = side === 'next' ? e.clientX > r.right - r.width * 0.36 : e.clientX < r.left + r.width * 0.36;
    const next = nearBottom && nearEdge ? side : null;
    if (next !== peek) setPeek(next);
  };

  const hit = (dir) => (e) => {
    if (suppress.current) return;
    e.stopPropagation();
    dispatch({ type: dir === 'next' ? 'NEXT' : 'PREV' });
  };

  const atEnd = (phase === 'atPage') && (mode === 'single' ? k === N - 1 : k === N);
  const topRightIndex = visualK; // first unflipped leaf
  const topLeftIndex = visualK - 1; // last flipped leaf

  return (
    <div
      className="nb"
      data-mode={mode}
      data-closed={closed}
      data-flipping={flipping}
      data-dissolve={dissolving ? 'true' : undefined}
      data-reduced={reduced ? 'true' : undefined}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        drag.current = null;
      }}
    >
      <div className="nb__shadow" aria-hidden="true" />
      <div className="nb__shift">
        <div className="nb__board" aria-hidden="true" />
        <div className="nb__block nb__block--l" aria-hidden="true" />
        <div className="nb__block nb__block--r" aria-hidden="true" />
        <div className="nb__endpaper" aria-hidden="true">
          <span className="nb-face__grain" />
        </div>

        <div className="nb__leaves">
          {leaves.map((leaf, i) => {
            const flipped = i < visualK;
            const moving = i === movingIndex;
            const z = moving ? N + 3 : flipped ? i + 1 : N - i;
            const cls = [
              'nb-leaf',
              flipped && 'is-flipped',
              moving && 'is-turning',
              moving && phase === 'flippingBack' && 'is-back',
              !flipping && peek === 'next' && i === topRightIndex && 'is-peek-next',
              !flipping && peek === 'prev' && i === topLeftIndex && 'is-peek-prev',
              // a tiny stagger so a reset "riffles" through the pages instead of snapping
            ]
              .filter(Boolean)
              .join(' ');
            // Pages that are far from the action are hidden from the accessibility tree and from paint where possible.
            const visibleFront = !flipped || moving;
            return (
              <div key={i} className={cls} style={{ zIndex: z }}>
                <div aria-hidden={!(visibleFront || mode === 'single')} className="nb-leaf__face nb-leaf__face--front">
                  <Face index={leaf.front} side="front" />
                </div>
                <div aria-hidden={!(flipped || moving)} className="nb-leaf__face nb-leaf__face--back">
                  <Face index={leaf.back} side="back" />
                </div>
              </div>
            );
          })}
        </div>

        <div className="nb__spine" aria-hidden="true" />
      </div>

      {atEnd && (
        <button type="button" className="nb__turn" onClick={() => dispatch({ type: 'NEXT' })}>
          Turn the page <span aria-hidden="true">→</span>
        </button>
      )}

      <div
        className="nb__hit nb__hit--prev"
        aria-hidden="true"
        onClick={hit('prev')}
        onPointerMove={(e) => onHitMove(e, 'prev')}
        onPointerLeave={() => setPeek(null)}
      />
      <div
        className="nb__hit nb__hit--next"
        aria-hidden="true"
        onClick={hit('next')}
        onPointerMove={(e) => onHitMove(e, 'next')}
        onPointerLeave={() => setPeek(null)}
      />

      <div className="nb__particles" aria-hidden="true">
        {Array.from({ length: 26 }).map((_, i) => (
          <i
            key={i}
            style={{
              '--x': `${(i * 37) % 100}%`,
              '--y': `${(i * 53) % 100}%`,
              '--dx': `${((i * 29) % 60) - 30}px`,
              '--dy': `${-30 - ((i * 17) % 70)}px`,
              '--d': `${(i % 7) * 60}ms`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
