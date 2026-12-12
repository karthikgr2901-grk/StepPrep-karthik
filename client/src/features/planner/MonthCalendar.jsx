import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CaretLeft, CaretRight, Flag } from '@phosphor-icons/react';
import { Badge, Button, PopoverContent, PopoverRoot, PopoverTrigger } from '../../components';
import './MonthCalendar.css';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TAGS = ['teal', 'ochre', 'slate', 'moss', 'brick', 'umber'];
const MAX_CHIPS = 3;

function tagFor(session) {
  const given = session.subject?.colorTag;
  if (given && TAGS.includes(given)) return given;
  const name = session.subject?.name || session.subjectName || 'x';
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return TAGS[h % TAGS.length];
}

const titleOf = (s) => s.topic?.title || s.topicTitle || 'Study topic';
const subjectOf = (s) => s.subject?.name || s.subjectName || 'Subject';

function typeTone(type) {
  if (type === 'final-revise') return 'warning';
  if (type === 'revise') return 'accent';
  return 'neutral';
}

function typeLabel(type) {
  if (type === 'final-revise') return 'revise';
  return type || 'learn';
}

/**
 * Real month grid. Styling lives in MonthCalendar.css and is imported here, so it ships with the component on every
 * route (landing demo and Study Plan). Responsiveness uses container queries so it also works when the calendar is
 * rendered inside a scaled device mock-up.
 */
export function MonthCalendar({
  anchorDate,
  onAnchorChange,
  sessionsByDate,
  ascentDateMap,
  examsByDate,
  blackoutSet,
  readOnly = false,
  dropTargetKey,
  onDragOverDay,
  onDragLeaveDay,
  onDropOnDay,
}) {
  const reduce = useReducedMotion();
  const [selectedKey, setSelectedKey] = useState(() => format(anchorDate, 'yyyy-MM-dd'));
  const [focusKey, setFocusKey] = useState(() => format(anchorDate, 'yyyy-MM-dd'));
  const [selectedSession, setSelectedSession] = useState(null);
  const [dir, setDir] = useState(1);
  const gridRef = useRef(null);
  const pendingFocus = useRef(false);
  const today = useMemo(() => new Date(), []);

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(anchorDate), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(anchorDate), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [anchorDate]);

  const weeks = useMemo(() => {
    const out = [];
    for (let i = 0; i < days.length; i += 7) out.push(days.slice(i, i + 7));
    return out;
  }, [days]);

  // Keep the roving focus target inside the visible month grid.
  useEffect(() => {
    const keys = days.map((d) => format(d, 'yyyy-MM-dd'));
    if (!keys.includes(focusKey)) {
      const first = format(startOfMonth(anchorDate), 'yyyy-MM-dd');
      setFocusKey(first);
    }
  }, [days, anchorDate, focusKey]);

  useEffect(() => {
    if (!pendingFocus.current) return;
    pendingFocus.current = false;
    const el = gridRef.current?.querySelector(`[data-day="${focusKey}"]`);
    el?.focus();
  }, [focusKey, anchorDate]);

  const changeMonth = useCallback(
    (delta) => {
      setDir(delta);
      onAnchorChange(delta > 0 ? addMonths(anchorDate, 1) : subMonths(anchorDate, 1));
    },
    [anchorDate, onAnchorChange]
  );

  const moveFocus = (day, offsetDays) => {
    const next = addDays(day, offsetDays);
    pendingFocus.current = true;
    if (!isSameMonth(next, anchorDate)) {
      setDir(next > anchorDate ? 1 : -1);
      onAnchorChange(next);
    }
    setFocusKey(format(next, 'yyyy-MM-dd'));
  };

  const onKeyDown = (e, day) => {
    const map = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in map) {
      e.preventDefault();
      moveFocus(day, map[e.key]);
    } else if (e.key === 'Home') {
      e.preventDefault();
      moveFocus(day, -((day.getDay() + 6) % 7));
    } else if (e.key === 'End') {
      e.preventDefault();
      moveFocus(day, 6 - ((day.getDay() + 6) % 7));
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      const delta = e.key === 'PageDown' ? 1 : -1;
      pendingFocus.current = true;
      setDir(delta);
      const target = delta > 0 ? addMonths(day, 1) : subMonths(day, 1);
      onAnchorChange(target);
      setFocusKey(format(target, 'yyyy-MM-dd'));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      selectDay(format(day, 'yyyy-MM-dd'));
    }
  };

  const selectDay = (key, session = null) => {
    setSelectedKey(key);
    setFocusKey(key);
    setSelectedSession(session ? session._id : null);
  };

  const selectedList = sessionsByDate[selectedKey] || [];
  const selectedDay = parseISO(selectedKey);
  const selectedExam = examsByDate.get(selectedKey);
  const selectedAscent = ascentDateMap.get(selectedKey);

  return (
    <div className="sp-mc" data-testid="month-calendar">
      <div className="sp-mc__bar">
        <Button size="sm" onClick={() => changeMonth(-1)} aria-label="Previous month">
          <CaretLeft size={14} weight="bold" aria-hidden="true" /> <span className="sp-mc__btn-text">Previous</span>
        </Button>
        <h3 className="sp-mc__title" aria-live="polite">
          {format(anchorDate, 'MMMM yyyy')}
        </h3>
        <Button size="sm" onClick={() => changeMonth(1)} aria-label="Next month">
          <span className="sp-mc__btn-text">Next</span> <CaretRight size={14} weight="bold" aria-hidden="true" />
        </Button>
      </div>

      <div className="sp-mc__body">
        <div className="sp-mc__clip">
          <AnimatePresence mode="popLayout" initial={false} custom={dir}>
            <motion.div
              key={format(anchorDate, 'yyyy-MM')}
              custom={dir}
              initial={reduce ? { opacity: 0 } : { opacity: 0, x: dir * 36 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, x: dir * -36 }}
              transition={{ duration: reduce ? 0.12 : 0.26, ease: [0.2, 0.8, 0.2, 1] }}
              className="sp-mc__grid-wrap"
            >
              <div
                ref={gridRef}
                role="grid"
                aria-label={`${format(anchorDate, 'MMMM yyyy')} study calendar`}
                aria-rowcount={weeks.length + 1}
                aria-colcount={7}
                className="sp-mc__grid"
              >
                <div role="row" className="sp-mc__row sp-mc__row--head">
                  {WEEKDAYS.map((d) => (
                    <div key={d} role="columnheader" className="sp-mc__head">
                      {d}
                    </div>
                  ))}
                </div>
                {weeks.map((week) => (
                  <div role="row" className="sp-mc__row" key={format(week[0], 'yyyy-MM-dd')}>
                    {week.map((day) => {
                      const key = format(day, 'yyyy-MM-dd');
                      const list = sessionsByDate[key] || [];
                      const exam = examsByDate.get(key);
                      const ascent = ascentDateMap.get(key);
                      const off = blackoutSet.has(key);
                      const muted = !isSameMonth(day, anchorDate);
                      const isToday = isSameDay(day, today);
                      const label = `${format(day, 'EEEE d MMMM')}, ${list.length} ${
                        list.length === 1 ? 'session' : 'sessions'
                      }${exam ? `, exam: ${exam}` : ''}${ascent ? ', final ascent revision window' : ''}${
                        off ? ', day off' : ''
                      }`;
                      const cls = [
                        'sp-mc__cell',
                        muted && 'is-muted',
                        isToday && 'is-today',
                        exam && 'is-exam',
                        !exam && ascent && 'is-ascent',
                        off && 'is-off',
                        key === selectedKey && 'is-selected',
                        dropTargetKey === key && 'is-drop',
                      ]
                        .filter(Boolean)
                        .join(' ');
                      return (
                        <div
                          key={key}
                          role="gridcell"
                          data-day={key}
                          aria-label={label}
                          aria-selected={key === selectedKey}
                          tabIndex={key === focusKey ? 0 : -1}
                          className={cls}
                          onClick={() => selectDay(key)}
                          onKeyDown={(e) => onKeyDown(e, day)}
                          onFocus={() => setFocusKey(key)}
                          onDragOver={(e) => onDragOverDay?.(e, key)}
                          onDragLeave={() => onDragLeaveDay?.(key)}
                          onDrop={() => onDropOnDay?.(key)}
                        >
                          <div className="sp-mc__cell-top">
                            <span className="sp-mc__date">{format(day, 'd')}</span>
                            {exam ? (
                              <span className="sp-mc__flag" title={`Exam: ${exam}`}>
                                <Flag size={12} weight="fill" aria-hidden="true" />
                                <span className="sp-mc__flag-text">Exam</span>
                              </span>
                            ) : ascent ? (
                              <span className="sp-mc__ascent" title={`Revision window for ${ascent}`}>
                                Final ascent
                              </span>
                            ) : null}
                          </div>

                          <ul className="sp-mc__chips">
                            {list.slice(0, MAX_CHIPS).map((s) => (
                              <li key={s._id}>
                                <button
                                  type="button"
                                  tabIndex={-1}
                                  className={`sp-mc__chip sp-mc__chip--${tagFor(s)} ${
                                    s.status === 'done' ? 'is-done' : ''
                                  } ${s.status === 'missed' ? 'is-missed' : ''}`}
                                  title={`${s.startTime} ${titleOf(s)} (${subjectOf(s)})`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    selectDay(key, s);
                                  }}
                                  draggable={!readOnly}
                                  onDragStart={(e) => e.dataTransfer?.setData('text/plain', s._id)}
                                >
                                  <span className="sp-mc__time">{s.startTime}</span>
                                  <span className="sp-mc__chip-title">{titleOf(s)}</span>
                                  <span className={`sp-mc__type sp-mc__type--${typeLabel(s.type)}`}>
                                    {typeLabel(s.type)}
                                  </span>
                                </button>
                              </li>
                            ))}
                          </ul>

                          {list.length > 0 && (
                            <div className="sp-mc__dots" aria-hidden="true">
                              {list.slice(0, 3).map((s) => (
                                <i key={s._id} className={`sp-mc__dot sp-mc__chip--${tagFor(s)}`} />
                              ))}
                            </div>
                          )}

                          {list.length > MAX_CHIPS && (
                            <PopoverRoot>
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  tabIndex={-1}
                                  className="sp-mc__more"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  +{list.length - MAX_CHIPS} more
                                </button>
                              </PopoverTrigger>
                              <PopoverContent align="start" className="sp-mc__pop">
                                <strong className="text-sm">{format(day, 'EEEE d MMMM')}</strong>
                                <ul className="sp-mc__pop-list">
                                  {list.map((s) => (
                                    <li key={s._id}>
                                      <span className="mono text-xs">{s.startTime}</span>
                                      <span className="sp-mc__pop-title">{titleOf(s)}</span>
                                      <Badge tone={typeTone(s.type)}>{typeLabel(s.type)}</Badge>
                                    </li>
                                  ))}
                                </ul>
                              </PopoverContent>
                            </PopoverRoot>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        <aside className="sp-mc__panel sp-glass-dense" aria-label={`Sessions on ${format(selectedDay, 'EEEE d MMMM')}`}>
          <div className="sp-mc__panel-head">
            <strong>{format(selectedDay, 'EEEE, d MMM')}</strong>
            <span className="text-xs text-muted">
              {selectedList.length} {selectedList.length === 1 ? 'session' : 'sessions'}
            </span>
          </div>
          {selectedExam && (
            <div className="sp-mc__panel-exam">
              <Flag size={14} weight="fill" aria-hidden="true" /> Exam: {selectedExam}
            </div>
          )}
          {!selectedExam && selectedAscent && (
            <div className="sp-mc__panel-asc">Final ascent: revision window for {selectedAscent}</div>
          )}
          {selectedList.length === 0 ? (
            <p className="text-sm text-muted" style={{ margin: 0 }}>
              Rest or open slot.
            </p>
          ) : (
            <ul className="sp-mc__panel-list">
              {selectedList.map((s) => (
                <li
                  key={s._id}
                  className={`sp-mc__panel-item sp-mc__chip--${tagFor(s)} ${
                    selectedSession === s._id ? 'is-open' : ''
                  }`}
                >
                  <div className="row-between">
                    <span className="mono text-xs">
                      {s.startTime} ({s.durationMin}m)
                    </span>
                    <Badge tone={typeTone(s.type)}>{typeLabel(s.type)}</Badge>
                  </div>
                  <div className="font-medium text-sm">{titleOf(s)}</div>
                  <div className="text-xs text-muted">{subjectOf(s)}</div>
                  {s.notes && <div className="text-xs text-muted">{s.notes}</div>}
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
