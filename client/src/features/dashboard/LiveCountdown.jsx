import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CaretLeft, CaretRight, CornersOut, X } from '@phosphor-icons/react';
import { Button, TiltCard, Tooltip } from '../../components';
import './dashboard.css';

const DAY = 86400000;

export function examStartMs(exam) {
  const [y, m, d] = String(exam.dateKey || '').split('-').map(Number);
  if (!y || !m || !d) return NaN;
  const hasTime = /^\d{2}:\d{2}$/.test(exam.startTime || '');
  const [hh, mm] = (hasTime ? exam.startTime : '09:00').split(':').map(Number);
  // Local wall-clock time of the exam, so daylight-saving shifts are handled by the Date object.
  return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
}

function examEndMs(exam) {
  return examStartMs(exam) + (Number(exam.durationMin) || 180) * 60000;
}

/** Ticks once per second only while the tab is visible, and resyncs instantly when it becomes visible again. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let id = null;
    const start = () => {
      if (id) return;
      setNow(Date.now());
      id = setInterval(() => setNow(Date.now()), 1000);
    };
    const stop = () => {
      clearInterval(id);
      id = null;
    };
    const onVis = () => (document.visibilityState === 'visible' ? start() : stop());
    onVis();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);
  return now;
}

function split(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

function urgencyOf(msLeft) {
  if (msLeft < DAY) return { key: 'red', label: 'Final stretch' };
  if (msLeft < 7 * DAY) return { key: 'orange', label: 'Getting close' };
  if (msLeft <= 14 * DAY) return { key: 'amber', label: 'Coming up' };
  return { key: 'calm', label: 'Plenty of time' };
}

function Unit({ value, label, big = false }) {
  const [bounce, setBounce] = useState(false);
  const text = String(value).padStart(2, '0');
  const trigger = () => {
    setBounce(true);
    setTimeout(() => setBounce(false), 350);
  };
  return (
    <div className={`cd-unit ${big ? 'cd-unit--big' : ''} ${bounce ? 'cd-unit--bounce' : ''}`} onPointerDown={trigger} onMouseEnter={trigger}>
      <div className="cd-unit__digits" aria-hidden="true">
        {text.split('').map((ch, i) => (
          // key on the digit so a change re-triggers the slide animation
          <span key={`${i}-${ch}`} className="cd-digit">
            {ch}
          </span>
        ))}
      </div>
      <div className="cd-unit__label">{label}</div>
    </div>
  );
}

function Digits({ parts, big }) {
  return (
    <div className="cd-digits" aria-live="off">
      <Unit value={parts.days} label="Days" big={big} />
      <span className="cd-sep" aria-hidden="true">:</span>
      <Unit value={parts.hours} label="Hours" big={big} />
      <span className="cd-sep" aria-hidden="true">:</span>
      <Unit value={parts.minutes} label="Minutes" big={big} />
      <span className="cd-sep" aria-hidden="true">:</span>
      <Unit value={parts.seconds} label="Seconds" big={big} />
    </div>
  );
}

function FocusMode({ exam, onClose, children }) {
  const closeRef = useRef(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="cd-focus" role="dialog" aria-modal="true" aria-label={`Focus mode: ${exam.title}`}>
      <button ref={closeRef} type="button" className="sp-btn cd-focus__close" onClick={onClose} aria-label="Exit focus mode">
        <X size={18} aria-hidden="true" /> Exit
      </button>
      <div className="cd-focus__inner">
        <p className="cd-focus__subject">{exam.subject?.name}</p>
        <h2 className="cd-focus__title">{exam.title}</h2>
        {children}
      </div>
    </div>
  );
}

export function LiveCountdown({ exams = [], planStartMs, loading = false }) {
  const navigate = useNavigate();
  const now = useNow();
  const [selectedId, setSelectedId] = useState('');
  const [focusOpen, setFocusOpen] = useState(false);
  const [justCompleted, setJustCompleted] = useState('');
  const [srText, setSrText] = useState('');
  const lastActive = useRef(null);

  const upcoming = useMemo(
    () =>
      exams
        .map((e) => ({ exam: e, start: examStartMs(e), end: examEndMs(e) }))
        .filter((x) => Number.isFinite(x.start) && x.end > now)
        .sort((a, b) => a.start - b.start),
    // `now` only matters when an exam crosses its end time, so this is cheap enough to recompute each second.
    [exams, now]
  );

  const active = upcoming.find((x) => x.exam._id === selectedId) || upcoming[0] || null;

  // When the shown exam ends, say "Completed. Well done!" for a moment and move on to the next one.
  useEffect(() => {
    const prev = lastActive.current;
    if (prev && !upcoming.some((x) => x.exam._id === prev.exam._id)) {
      setJustCompleted(prev.exam.title);
      setSelectedId('');
      const t = setTimeout(() => setJustCompleted(''), 8000);
      lastActive.current = active;
      return () => clearTimeout(t);
    }
    lastActive.current = active;
    return undefined;
  }, [upcoming, active]);

  // Screen-reader summary: updated once a minute (the digits themselves are aria-live="off").
  useEffect(() => {
    if (!active) {
      setSrText('');
      return undefined;
    }
    const update = () => {
      const left = active.start - Date.now();
      if (left <= 0) {
        setSrText(`${active.exam.title} is in progress.`);
        return;
      }
      const p = split(left);
      setSrText(`${p.days} days, ${p.hours} hours and ${p.minutes} minutes until ${active.exam.title}.`);
    };
    update();
    const id = setInterval(update, 60000);
    return () => clearInterval(id);
  }, [active?.exam._id, active?.start]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <div className="cd-card cd-card--calm" style={{ minHeight: 190 }} aria-busy="true" />;

  if (!active) {
    return (
      <div className="cd-card cd-card--calm cd-empty">
        <div>
          <h2 style={{ marginBottom: 4 }}>{exams.length ? 'All exams completed. Well done!' : 'No upcoming exam'}</h2>
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            {justCompleted ? `${justCompleted}: Completed. Well done!` : 'Add an exam to start the live countdown.'}
          </p>
        </div>
        <Link to="/app/exams" className="sp-btn sp-btn--primary sp-btn--lg">
          Add your first exam
        </Link>
      </div>
    );
  }

  const { exam, start, end } = active;
  const inProgress = now >= start && now < end;
  const msLeft = Math.max(0, start - now);
  const parts = split(msLeft);
  const urgency = inProgress ? { key: 'red', label: 'Exam in progress' } : urgencyOf(msLeft);
  const beganAt = planStartMs && planStartMs < start ? planStartMs : start - 30 * DAY;
  const elapsedPct = Math.round(Math.min(1, Math.max(0, (now - beganAt) / (start - beganAt))) * 100);
  const timeNotSet = !/^\d{2}:\d{2}$/.test(exam.startTime || '');
  const idx = upcoming.findIndex((x) => x.exam._id === exam._id);
  const go = (delta) => {
    const next = upcoming[(idx + delta + upcoming.length) % upcoming.length];
    setSelectedId(next.exam._id);
  };
  const stop = (fn) => (e) => {
    e.stopPropagation();
    fn(e);
  };

  const whenLabel = new Date(start).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  return (
    <>
      <TiltCard
        level="dense"
        maxTilt={4.5}
        className={`cd-card cd-card--${urgency.key}`}
        onClick={() => navigate(`/app/exams/${exam._id}`)}
        aria-label={`${exam.title} countdown. Open exam details.`}
      >
        <div className="cd-head">
          <div style={{ minWidth: 0 }}>
            <div className="cd-badges">
              <span className="cd-pill">{urgency.label}</span>
              {exam.subject?.name && (
                <span className="cd-subject">
                  <span className={`sp-color-dot sp-color-dot--${exam.subject?.colorTag || 'teal'}`} /> {exam.subject.name}
                </span>
              )}
            </div>
            <h2 className="cd-title">{exam.title}</h2>
            <p className="cd-when mono">
              {whenLabel}
              {timeNotSet ? ' (time not set)' : ''}
            </p>
          </div>
          <div className="row-wrap" onClick={(e) => e.stopPropagation()}>
            {upcoming.length > 1 && (
              <>
                <Tooltip content="Previous exam" side="bottom">
                  <Button size="sm" variant="ghost" onClick={stop(() => go(-1))} aria-label="Previous exam">
                    <CaretLeft size={16} aria-hidden="true" />
                  </Button>
                </Tooltip>
                <Tooltip content="Next exam" side="bottom">
                  <Button size="sm" variant="ghost" onClick={stop(() => go(1))} aria-label="Next exam">
                    <CaretRight size={16} aria-hidden="true" />
                  </Button>
                </Tooltip>
              </>
            )}
            <Button size="sm" onClick={stop(() => setFocusOpen(true))}>
              <CornersOut size={16} aria-hidden="true" /> Focus mode
            </Button>
          </div>
        </div>

        {justCompleted && (
          <p className="cd-done" role="status">
            {justCompleted}: Completed. Well done!
          </p>
        )}

        {inProgress ? (
          <p className="cd-progress-text">Exam in progress. Stay calm and do your best.</p>
        ) : (
          <Digits parts={parts} />
        )}
        <span className="sr-only" role="status" aria-live="polite">
          {srText}
        </span>

        <div className="cd-bar" aria-label={`${elapsedPct}% of your prep time has passed`}>
          <div className="cd-bar__fill" style={{ width: `${elapsedPct}%` }} />
        </div>
        <div className="row-between text-xs cd-foot">
          <span>{elapsedPct}% of your prep time elapsed</span>
          {upcoming.length > 1 && (
            <span className="cd-chips" onClick={(e) => e.stopPropagation()}>
              {upcoming.slice(0, 6).map((x) => (
                <button
                  key={x.exam._id}
                  type="button"
                  className="sp-chip-btn"
                  aria-pressed={x.exam._id === exam._id}
                  onClick={stop(() => setSelectedId(x.exam._id))}
                >
                  {x.exam.title}
                </button>
              ))}
            </span>
          )}
        </div>
      </TiltCard>

      {focusOpen && (
        <FocusMode exam={exam} onClose={() => setFocusOpen(false)}>
          {inProgress ? <p className="cd-progress-text cd-progress-text--big">Exam in progress</p> : <Digits parts={parts} big />}
          <p className="cd-focus__note">{urgency.label}. {whenLabel}</p>
        </FocusMode>
      )}
    </>
  );
}
