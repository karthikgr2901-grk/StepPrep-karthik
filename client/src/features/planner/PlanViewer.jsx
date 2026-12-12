import { useMemo, useState } from 'react';
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from 'date-fns';
import { Flag } from '@phosphor-icons/react';
import { Badge, Button, EmptyState, GlassSurface, Segmented } from '../../components';
import { MonthCalendar } from './MonthCalendar';
import './PlanViewer.css';

function typeTone(type) {
  if (type === 'final-revise') return 'warning';
  if (type === 'revise') return 'accent';
  return 'neutral';
}

function statusTone(status) {
  if (status === 'done') return 'success';
  if (status === 'missed') return 'danger';
  if (status === 'skipped') return 'warning';
  return 'neutral';
}

export function PlanViewer({
  sessions = [],
  exams = [],
  blackoutDates = [],
  readOnly = false,
  initialDate = null,
  initialView = 'week',
  onMoveSession,
  onToggleLock,
  onToggleDayOff,
}) {
  const [view, setView] = useState(initialView);
  const [anchorDate, setAnchorDate] = useState(() => {
    if (initialDate) return parseISO(initialDate);
    if (sessions.length > 0 && sessions[0].dateKey) {
      return parseISO(sessions[0].dateKey);
    }
    return new Date();
  });
  const [draggedSessionId, setDraggedSessionId] = useState(null);
  const [dropTargetKey, setDropTargetKey] = useState(null);

  const blackoutSet = useMemo(() => new Set(blackoutDates || []), [blackoutDates]);

  // Compute "Final ascent" revision window dates from exams or final-revise/revise bands
  const ascentDateMap = useMemo(() => {
    const map = new Map();
    for (const ex of exams || []) {
      if (!ex.dateKey) continue;
      const revDays = Number(ex.revisionDays || 4);
      const exDate = parseISO(ex.dateKey);
      for (let i = 1; i <= revDays; i += 1) {
        const dk = format(subDays(exDate, i), 'yyyy-MM-dd');
        map.set(dk, ex.title);
      }
    }
    for (const s of sessions) {
      if (s.type === 'final-revise' && !map.has(s.dateKey)) {
        map.set(s.dateKey, 'Exam revision');
      }
    }
    return map;
  }, [exams, sessions]);

  const examsByDate = useMemo(() => {
    const map = new Map();
    for (const ex of exams || []) if (ex.dateKey) map.set(ex.dateKey, ex.title || 'Exam');
    return map;
  }, [exams]);

  const sessionsByDate = useMemo(() => {
    const map = {};
    for (const s of sessions) {
      const dk = s.dateKey;
      if (!map[dk]) map[dk] = [];
      map[dk].push(s);
    }
    Object.values(map).forEach((list) =>
      list.sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)))
    );
    return map;
  }, [sessions]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(anchorDate, { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end: addDays(start, 6) });
  }, [anchorDate]);

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(anchorDate), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(anchorDate), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [anchorDate]);

  const sortedDateKeys = useMemo(
    () => Object.keys(sessionsByDate).sort(),
    [sessionsByDate]
  );

  const draggedSession = useMemo(
    () => sessions.find((s) => s._id === draggedSessionId) || null,
    [sessions, draggedSessionId]
  );

  const handleDropOnDay = (dateKey) => {
    setDropTargetKey(null);
    if (readOnly || !draggedSessionId || !onMoveSession) return;
    onMoveSession(draggedSessionId, dateKey);
    setDraggedSessionId(null);
  };

  if (sessions.length === 0) {
    return (
      <EmptyState
        title="No sessions scheduled yet"
        description="Add subjects and syllabus topics, then generate your study plan."
      />
    );
  }

  return (
    <div className="stack-4 sp-pv">
      <div className="row-between">
        <Segmented role="group" aria-label="Plan view">
          <Button
            size="sm"
            variant={view === 'week' ? 'primary' : 'default'}
            aria-pressed={view === 'week'}
            onClick={() => setView('week')}
          >
            Week view
          </Button>
          <Button
            size="sm"
            variant={view === 'calendar' ? 'primary' : 'default'}
            aria-pressed={view === 'calendar'}
            onClick={() => setView('calendar')}
          >
            Calendar view
          </Button>
          <Button
            size="sm"
            variant={view === 'agenda' ? 'primary' : 'default'}
            aria-pressed={view === 'agenda'}
            onClick={() => setView('agenda')}
          >
            Agenda view
          </Button>
        </Segmented>

        {view === 'week' && (
          <div className="row">
            <Button
              size="sm"
              onClick={() =>
                setAnchorDate((d) => (view === 'week' ? addDays(d, -7) : subMonths(d, 1)))
              }
            >
              Previous
            </Button>
            <span className="mono text-sm">
              {view === 'week'
                ? `Week of ${format(weekDays[0], 'MMM d, yyyy')}`
                : format(anchorDate, 'MMMM yyyy')}
            </span>
            <Button
              size="sm"
              onClick={() =>
                setAnchorDate((d) => (view === 'week' ? addDays(d, 7) : addMonths(d, 1)))
              }
            >
              Next
            </Button>
          </div>
        )}
      </div>

      {draggedSession && !readOnly && (
        <GlassSurface level="clear" className="px-4 py-2 text-xs row-between">
          <span>
            Dragging: <strong>{draggedSession.topic?.title || 'Session'}</strong>. Drop onto any
            target day to move and lock.
          </span>
          <Button size="sm" variant="ghost" onClick={() => { setDraggedSessionId(null); setDropTargetKey(null); }}>
            Cancel
          </Button>
        </GlassSurface>
      )}

      {view === 'week' && (
        <div className="sp-plan-week">
          {weekDays.map((day) => {
            const dk = format(day, 'yyyy-MM-dd');
            const daySessions = sessionsByDate[dk] || [];
            const isOff = blackoutSet.has(dk);
            const ascentExam = ascentDateMap.get(dk);
            const isDropTarget = dropTargetKey === dk;

            return (
              <div
                key={dk}
                className={`sp-plan-day ${isOff ? 'sp-plan-day--off' : ''} ${
                  ascentExam ? 'sp-plan-day--ascent' : ''
                } ${isDropTarget ? 'sp-plan-day--drop-target' : ''}`}
                onDragOver={(e) => {
                  if (!readOnly) {
                    e.preventDefault();
                    if (dropTargetKey !== dk) setDropTargetKey(dk);
                  }
                }}
                onDragLeave={() => {
                  if (dropTargetKey === dk) setDropTargetKey(null);
                }}
                onDrop={() => handleDropOnDay(dk)}
              >
                <div className="sp-plan-day__head">
                  <div>
                    <div className="text-xs font-semibold">{format(day, 'EEE')}</div>
                    <div className="mono text-xs text-muted">{format(day, 'MMM d')}</div>
                  </div>
                  {!readOnly && onToggleDayOff && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onToggleDayOff(dk, !isOff)}
                    >
                      {isOff ? 'Restore' : 'Day off'}
                    </Button>
                  )}
                </div>

                {ascentExam && (
                  <div className="sp-ascent-band" title={`Revision window for ${ascentExam}`}>
                    <Flag size={11} weight="duotone" aria-hidden="true" />
                    <span>Final ascent</span>
                  </div>
                )}

                {isOff ? (
                  <div className="text-xs text-muted">Marked as day off.</div>
                ) : daySessions.length === 0 ? (
                  <div className="text-xs text-muted">Rest or open slot.</div>
                ) : (
                  daySessions.map((s) => (
                    <div
                      key={s._id}
                      className={`sp-session-card ${
                        s.status === 'done'
                          ? 'sp-session-card--done'
                          : s.status === 'missed'
                            ? 'sp-session-card--missed'
                            : ''
                      }`}
                      draggable={!readOnly}
                      onDragStart={() => setDraggedSessionId(s._id)}
                      onDragEnd={() => {
                        setDraggedSessionId(null);
                        setDropTargetKey(null);
                      }}
                    >
                      <div className="row-between">
                        <span className="mono text-muted">
                          {s.startTime} ({s.durationMin}m)
                        </span>
                        <Badge tone={typeTone(s.type)}>{s.type}</Badge>
                      </div>
                      <div className="font-medium">
                        {s.topic?.title || s.topicTitle || 'Study Topic'}
                      </div>
                      <div className="text-muted">
                        {s.subject?.name || s.subjectName || 'Subject'}
                      </div>
                      {s.notes && <div className="text-muted">{s.notes}</div>}

                      {!readOnly && (
                        <div className="row-between" style={{ paddingTop: '4px' }}>
                          <Badge tone={statusTone(s.status)}>{s.status}</Badge>
                          <div className="row">
                            {onToggleLock && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => onToggleLock(s._id, !s.locked)}
                              >
                                {s.locked ? 'Unlock' : 'Lock'}
                              </Button>
                            )}
                            {onMoveSession && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  onMoveSession(s._id, format(addDays(day, 1), 'yyyy-MM-dd'))
                                }
                              >
                                +1d
                              </Button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      )}

      {view === 'calendar' && (
        <MonthCalendar
          anchorDate={anchorDate}
          onAnchorChange={setAnchorDate}
          sessionsByDate={sessionsByDate}
          ascentDateMap={ascentDateMap}
          examsByDate={examsByDate}
          blackoutSet={blackoutSet}
          readOnly={readOnly}
          dropTargetKey={dropTargetKey}
          onDragOverDay={(e, dk) => {
            if (!readOnly) {
              e.preventDefault();
              if (dropTargetKey !== dk) setDropTargetKey(dk);
            }
          }}
          onDragLeaveDay={(dk) => {
            if (dropTargetKey === dk) setDropTargetKey(null);
          }}
          onDropOnDay={handleDropOnDay}
        />
      )}

      {view === 'agenda' && (
        <div className="stack-3">
          {sortedDateKeys.map((dk) => (
            <GlassSurface key={dk} level="dense" className="p-4 stack-2">
              <div className="row-between">
                <div className="row-wrap">
                  <h3 className="mono" style={{ marginBottom: 0 }}>
                    {dk} ({format(parseISO(dk), 'EEEE')})
                  </h3>
                  {ascentDateMap.has(dk) && (
                    <span className="sp-ascent-band">Final ascent</span>
                  )}
                </div>
                <span className="text-xs text-muted mono">
                  {sessionsByDate[dk].reduce((sum, s) => sum + Number(s.durationMin || 0), 0)} min
                </span>
              </div>
              <ul className="divider-list">
                {sessionsByDate[dk].map((s) => (
                  <li key={s._id} className="row-between text-sm">
                    <div className="row-wrap">
                      <span className="mono text-xs">{s.startTime}</span>
                      <span className="font-medium">{s.topic?.title || s.topicTitle}</span>
                      <span className="text-xs text-muted">
                        ({s.subject?.name || s.subjectName})
                      </span>
                      <Badge tone={typeTone(s.type)}>{s.type}</Badge>
                      <Badge tone={statusTone(s.status)}>{s.status}</Badge>
                    </div>
                    {!readOnly && (
                      <div className="row">
                        <span className="mono text-xs text-muted">{s.durationMin}m</span>
                        {onToggleLock && (
                          <Button
                            size="sm"
                            onClick={() => onToggleLock(s._id, !s.locked)}
                          >
                            {s.locked ? 'Unlock' : 'Lock'}
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </GlassSurface>
          ))}
        </div>
      )}
    </div>
  );
}
