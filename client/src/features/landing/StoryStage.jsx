import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ArrowCounterClockwise, CaretLeft, CaretRight, FastForward } from '@phosphor-icons/react';
import { Button } from '../../components';
import { Notebook } from './Notebook';
import { Tablet } from './Tablet';
import { FEATURE_TABS } from './demoData';
import { initialState, pageLabel, storyReducer } from './storyMachine';
import './notebook.css';
import './story.css';

// The handwriting font is only needed by the notebook, so it loads with this lazy chunk instead of the page.
if (typeof document !== 'undefined' && !document.getElementById('sp-caveat-font')) {
  const l = document.createElement('link');
  l.id = 'sp-caveat-font';
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Caveat:wght@500;700&display=swap';
  document.head.appendChild(l);
}

const MOBILE_QUERY = '(max-width: 767px)';
const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

function useMedia(query) {
  const [match, setMatch] = useState(() => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false));
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, [query]);
  return match;
}

function supports3d() {
  try {
    return CSS.supports('transform-style', 'preserve-3d') && CSS.supports('backface-visibility', 'hidden');
  } catch {
    return false;
  }
}

/** Timeline (ms) of the book -> tablet transformation (about 2 s). */
const T_FORWARD = { glow: 0, leather: 520, boot: 1300, live: 1800, end: 2050 };
const T_REVERSE = { boot: 0, leather: 450, book: 950, end: 1650 };
const T_REDUCED = { glow: 0, leather: 0, boot: 0, live: 120, end: 200 };

export default function StoryStage() {
  const reducedPref = useMedia(REDUCED_QUERY);
  const small = useMedia(MOBILE_QUERY);
  const ok3d = useMemo(supports3d, []);
  const reduced = reducedPref || !ok3d;
  const mode = small || reduced ? 'single' : 'spread';

  const [state, dispatch] = useReducer(storyReducer, null, () =>
    initialState({ mode: small || reduced ? 'single' : 'spread', startOnTablet: reduced })
  );
  const [bookGone, setBookGone] = useState(reduced);
  const [dissolving, setDissolving] = useState(false);
  const [tStage, setTStage] = useState(reduced ? 'live' : 'hidden');
  const [tab, setTab] = useState(0);
  const [cycle, setCycle] = useState(0);
  const [inView, setInView] = useState(true);
  const [docHidden, setDocHidden] = useState(false);
  const [scale, setScale] = useState(1);
  const rootRef = useRef(null);
  const stageRef = useRef(null);
  const timers = useRef([]);

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const at = (ms, fn) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => clearTimers, []);

  // Keep the layout mode in the machine (a resize mid-animation settles safely on the cover).
  useEffect(() => {
    dispatch({ type: 'SET_MODE', mode });
  }, [mode]);

  // Drive the visual timeline from the machine phase.
  const { phase } = state;
  useEffect(() => {
    clearTimers();
    if (phase === 'transformingToTablet') {
      const t = reduced ? T_REDUCED : T_FORWARD;
      setDissolving(true);
      at(t.leather, () => {
        setBookGone(true);
        setTStage('leather');
      });
      at(t.boot, () => setTStage('boot'));
      at(t.live, () => setTStage('live'));
      at(t.end, () => {
        setDissolving(false);
        dispatch({ type: 'TRANSFORM_END' });
      });
    } else if (phase === 'reversingToBook') {
      const t = reduced ? { boot: 0, leather: 0, book: 0, end: 200 } : T_REVERSE;
      at(t.boot, () => setTStage('boot'));
      at(t.leather, () => setTStage('leather'));
      at(t.book, () => {
        setBookGone(false);
        setTStage('hidden');
      });
      at(t.end, () => dispatch({ type: 'REVERSE_END' }));
    } else if (phase === 'tabletDemo') {
      setDissolving(false);
      setBookGone(true);
      setTStage('live');
    } else if (phase === 'idle' || phase === 'atPage') {
      setBookGone(false);
      setTStage('hidden');
    }
    return clearTimers;
  }, [phase, reduced]);

  // Scale the fixed-size tablet to the stage width.
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const design = mode === 'single' ? 760 : 1000;
    const ro = new ResizeObserver(([entry]) => setScale(Math.min(1.08, entry.contentRect.width / design)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);

  // Pause looping animations while off-screen or in a background tab.
  useEffect(() => {
    const el = rootRef.current;
    let io;
    if (el && 'IntersectionObserver' in window) {
      io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.05 });
      io.observe(el);
    }
    const onVis = () => setDocHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => {
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // "Start planning" in the hero flips the first page.
  useEffect(() => {
    const start = () => dispatch({ type: 'NEXT' });
    window.addEventListener('sp:start-story', start);
    if (window.__spStartStory) {
      window.__spStartStory = false;
      const id = setTimeout(start, 700);
      return () => {
        clearTimeout(id);
        window.removeEventListener('sp:start-story', start);
      };
    }
    return () => window.removeEventListener('sp:start-story', start);
  }, []);

  const onKeyDown = useCallback((e) => {
    if (e.target.closest?.('[role="tablist"], input, textarea, select')) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      dispatch({ type: 'NEXT' });
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      dispatch({ type: 'PREV' });
    }
  }, []);

  const changeTab = useCallback((i) => {
    setTab(i);
    setCycle((c) => c + 1);
  }, []);

  const inBook = phase === 'idle' || phase === 'atPage' || phase === 'flippingForward' || phase === 'flippingBack';
  const inTablet = phase === 'tabletDemo';
  const busy = phase === 'transformingToTablet' || phase === 'reversingToBook';
  const paused = !inView || docHidden;
  const label = pageLabel(state);
  const atFirst = state.k === 0 && !state.to;

  const focusCreate = () => {
    const link = document.querySelector('.sp-public-nav a[href="/register"]');
    if (link) {
      link.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
      link.focus({ preventScroll: true });
    }
  };

  return (
    <section
      ref={rootRef}
      id="story"
      className="story"
      data-mode={mode}
      data-paused={paused ? 'true' : 'false'}
      aria-label="From notebook to StepPrep"
    >
      <div className="story__bar" role="group" aria-label="Story">
        <p className="story__kicker">
          <span>Before: planning exams by hand</span>
          <span aria-hidden="true">{'→'}</span>
          <strong>Now: StepPrep plans it for you</strong>
        </p>
      </div>

      <div
        className="story__shell"
        tabIndex={0}
        role="region"
        aria-roledescription={inBook ? 'notebook' : 'app demo'}
        aria-label={inBook ? 'Exam planning notebook. Use the arrow keys or the buttons to turn pages.' : 'StepPrep app demo'}
        onKeyDown={onKeyDown}
      >
        <div className="story__desk" aria-hidden="true" />
        <div
          ref={stageRef}
          className="story__stage"
          data-mode={mode}
          data-tablet={tStage !== 'hidden' ? 'true' : 'false'}
          data-phase={phase}
          style={{ '--tb-scale': scale }}
        >
          <div className="story__glow" aria-hidden="true" data-on={dissolving ? 'true' : 'false'} />
          <div className="story__grid" aria-hidden="true" data-on={dissolving ? 'true' : 'false'} />
          <div className="story__book" data-gone={bookGone ? 'true' : 'false'}>
            <Notebook state={state} dispatch={dispatch} reduced={reduced} dissolving={dissolving} />
          </div>
          <Tablet stage={tStage} active={tab} cycle={cycle} onChange={changeTab} paused={paused} reduced={reduced} />
        </div>
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {inBook ? label : inTablet ? 'App demo' : ''}
      </p>

      {inBook || busy ? (
        <div className="story__controls">
          <Button onClick={() => dispatch({ type: 'PREV' })} disabled={atFirst || busy} aria-label="Previous page">
            <CaretLeft size={16} weight="bold" aria-hidden="true" /> Previous
          </Button>
          <span className="story__page mono" aria-hidden="true">
            {label}
          </span>
          <Button variant="primary" onClick={() => dispatch({ type: 'NEXT' })} disabled={busy} aria-label={state.k >= (mode === 'single' ? 7 : 4) ? 'Turn the last page' : 'Next page'}>
            Next <CaretRight size={16} weight="bold" aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => dispatch({ type: 'SKIP' })} disabled={busy}>
            <FastForward size={14} aria-hidden="true" /> Skip to app demo
          </Button>
        </div>
      ) : (
        <div className="story__after">
          <p className="story__caption" aria-live="polite">
            <strong>{FEATURE_TABS[tab].label}.</strong> {FEATURE_TABS[tab].caption}
          </p>
          <div className="story__controls">
            <Button
              size="sm"
              onClick={() => dispatch({ type: reduced ? 'SHOW_STORY' : 'REPLAY' })}
              disabled={busy || (!ok3d && !reduced)}
            >
              <ArrowCounterClockwise size={14} aria-hidden="true" /> {reduced ? 'Show the notebook story' : 'Replay story'}
            </Button>
            <button type="button" className="story__cta" onClick={focusCreate}>
              Ready to try it? <span>Create your free account</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
