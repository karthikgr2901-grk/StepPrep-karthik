import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowsClockwise, Heart } from '@phosphor-icons/react';
import { Button, Tooltip } from '../../components';
import { hashString, poolFor } from './slogans';
import './dashboard.css';

const ROTATE_MS = 30 * 1000;

function loadFavs(userId) {
  try {
    return JSON.parse(localStorage.getItem(`stepprep_fav_slogans_${userId}`) || '[]');
  } catch {
    return [];
  }
}

/** Bumps once per login session so each login starts on a different line. */
function sessionCounter() {
  try {
    if (!sessionStorage.getItem('stepprep_slogan_session')) {
      const next = Number(localStorage.getItem('stepprep_slogan_counter') || '0') + 1;
      localStorage.setItem('stepprep_slogan_counter', String(next));
      sessionStorage.setItem('stepprep_slogan_session', '1');
    }
    return Number(localStorage.getItem('stepprep_slogan_counter') || '0');
  } catch {
    return 0;
  }
}

export function SloganStrip({ userId, context, dateKey }) {
  const pool = useMemo(() => poolFor(context), [context]);
  const counter = useMemo(sessionCounter, []);
  const start = useMemo(() => hashString(`${dateKey}:${counter}:${context}`) % pool.length, [dateKey, counter, context, pool]);
  const [offset, setOffset] = useState(0);
  const [visible, setVisible] = useState(true);
  const [paused, setPaused] = useState(false);
  const [favs, setFavs] = useState(() => loadFavs(userId));
  const swapTimer = useRef(null);

  const index = (start + offset) % pool.length;
  const text = pool[index];

  const advance = useCallback(() => {
    setVisible(false);
    clearTimeout(swapTimer.current);
    swapTimer.current = setTimeout(() => {
      setOffset((o) => o + 1);
      setVisible(true);
    }, 220);
  }, []);

  useEffect(() => {
    if (paused) return undefined;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') advance();
    }, ROTATE_MS);
    return () => clearInterval(id);
  }, [paused, advance]);

  useEffect(() => () => clearTimeout(swapTimer.current), []);

  const isFav = favs.includes(text);
  const toggleFav = () => {
    const next = isFav ? favs.filter((f) => f !== text) : [...favs, text];
    setFavs(next);
    try {
      localStorage.setItem(`stepprep_fav_slogans_${userId}`, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div
      className="slogan-strip"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <p className={`slogan-strip__text ${visible ? '' : 'slogan-strip__text--hidden'}`} aria-live="off">
        “{text}”
      </p>
      <span className="row-wrap" style={{ gap: 4 }}>
        <Tooltip content={isFav ? 'Remove from favourites' : 'Save as favourite'} side="bottom">
          <Button size="sm" variant="ghost" onClick={toggleFav} aria-pressed={isFav} aria-label={isFav ? 'Remove quote from favourites' : 'Save quote as favourite'}>
            <Heart size={16} weight={isFav ? 'fill' : 'regular'} color={isFav ? 'var(--danger)' : 'currentColor'} aria-hidden="true" />
          </Button>
        </Tooltip>
        <Tooltip content="Next quote" side="bottom">
          <Button size="sm" variant="ghost" onClick={advance} aria-label="Show next quote">
            <ArrowsClockwise size={16} aria-hidden="true" />
          </Button>
        </Tooltip>
      </span>
    </div>
  );
}
