import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import {
  Badge,
  Button,
  EmptyState,
  GlassSurface,
  Input,
  Modal,
  Select,
  SkeletonLines,
  Textarea,
  useToast,
} from '../components';
import { plansApi } from '../api/plansApi';
import { notesApi } from '../api/notesApi';
import { useAuth } from '../features/auth/AuthContext';
import { notifyDataChanged } from '../features/reminders/RemindersContext';
import { FocusTimer } from '../features/timer/FocusTimer';

export default function TodayPage() {
  const { user } = useAuth();
  const toast = useToast();
  const todayKey = format(new Date(), 'yyyy-MM-dd');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [sessions, setSessions] = useState([]);
  const [missedCount, setMissedCount] = useState(0);
  const [activeSession, setActiveSession] = useState(null);
  const [topicNotes, setTopicNotes] = useState([]);
  const [elapsedMinutes, setElapsedMinutes] = useState(null);
  const [timerMinimized, setTimerMinimized] = useState(false);

  const [completeModalSession, setCompleteModalSession] = useState(null);
  const [completeOutcome, setCompleteOutcome] = useState('done');
  const [completeConfidence, setCompleteConfidence] = useState(4);
  const [completeMinutes, setCompleteMinutes] = useState(50);
  const [completeNotes, setCompleteNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadToday = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [planData, sessData] = await Promise.all([
        plansApi.getActive(),
        plansApi.listSessions({ from: todayKey, to: todayKey }),
      ]);
      const list = sessData.sessions || [];
      setSessions(list);
      setMissedCount(planData.missedCount || 0);
      if (list.length > 0) {
        setActiveSession((prev) => list.find((s) => s._id === prev?._id) || list[0]);
      } else {
        setActiveSession(null);
      }
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [todayKey]);

  useEffect(() => {
    loadToday();
  }, [loadToday]);

  useEffect(() => {
    if (!activeSession) {
      setTopicNotes([]);
      return;
    }
    const topicId = activeSession.topic?._id || activeSession.topic;
    const subjectId = activeSession.subject?._id || activeSession.subject;
    notesApi
      .list({ subject: subjectId, limit: 20 })
      .then((data) => {
        const all = data.notes || [];
        const relevant = all.filter(
          (n) => !n.topic || (n.topic?._id || n.topic) === topicId
        );
        setTopicNotes(relevant);
      })
      .catch(() => setTopicNotes([]));
  }, [activeSession]);

  const handleRescheduleMissed = async () => {
    try {
      const res = await plansApi.reschedule();
      toast.success(`Rescheduled ${res.rescheduledCount} topic(s)`);
      await loadToday();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openCompleteModal = (session, outcome = 'done') => {
    setCompleteModalSession(session);
    setCompleteOutcome(outcome);
    setCompleteConfidence(session.topic?.confidence || 4);
    setCompleteMinutes(elapsedMinutes || session.durationMin || 50);
    setCompleteNotes(session.notes || '');
  };

  const handleCompleteSubmit = async (e) => {
    e.preventDefault();
    if (!completeModalSession) return;
    setSubmitting(true);
    try {
      await plansApi.completeSession(completeModalSession._id, {
        actualMinutes: Number(completeMinutes),
        confidence: Number(completeConfidence),
        notes: completeNotes,
        outcome: completeOutcome,
      });
      toast.success(
        completeOutcome === 'need_more_time'
          ? 'Session logged and extra study time added to topic'
          : 'Session marked done'
      );
      setCompleteModalSession(null);
      await loadToday();
      notifyDataChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSkip = async (sessionId) => {
    try {
      await plansApi.patchSession(sessionId, { status: 'skipped' });
      toast.info('Session skipped');
      await loadToday();
      notifyDataChanged();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (loading) {
    return (
      <div className="surface-panel surface-panel--dense">
        <SkeletonLines count={6} />
      </div>
    );
  }

  if (loadError) {
    return (
      <EmptyState
        title="Could not load today's sessions"
        description={loadError}
        action={
          <Button variant="primary" onClick={loadToday}>
            Retry
          </Button>
        }
      />
    );
  }

  const doneCount = sessions.filter((s) => s.status === 'done').length;

  return (
    <div className="stack-6" style={{ paddingBottom: '120px' }}>
      <div className="row-between">
        <div>
          <h1>Today ({todayKey})</h1>
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            Single-column study queue with stepped day progress, inline notes, and docked focus timer.
          </p>
        </div>
        <Link to="/app/plan" className="sp-btn">
          Full study plan
        </Link>
      </div>

      {/* Stepped bar progress through the day */}
      {sessions.length > 0 && (
        <GlassSurface level="dense" className="p-4 stack-2">
          <div className="row-between text-xs">
            <strong>Day ascent progress</strong>
            <span className="mono text-muted">
              {doneCount} of {sessions.length} session(s) done
            </span>
          </div>
          <div
            className="grid gap-2"
            style={{ gridTemplateColumns: `repeat(${sessions.length}, minmax(0, 1fr))` }}
          >
            {sessions.map((s) => (
              <div
                key={s._id}
                title={`${s.topic?.title || 'Session'}: ${s.status}`}
                className="h-2.5 rounded-chip border border-border"
                style={{
                  backgroundColor:
                    s.status === 'done'
                      ? 'var(--accent)'
                      : s.status === 'skipped'
                        ? 'var(--amber)'
                        : 'var(--bg-subtle)',
                }}
              />
            ))}
          </div>
        </GlassSurface>
      )}

      {missedCount > 0 && (
        <section className="sp-glass-amber rounded-card p-4 row-between">
          <span className="text-sm">
            You have <strong>{missedCount}</strong> missed session(s) from earlier days.
          </span>
          <Button size="sm" variant="primary" onClick={handleRescheduleMissed}>
            Reschedule missed sessions
          </Button>
        </section>
      )}

      {sessions.length === 0 ? (
        <EmptyState
          title="No sessions scheduled for today"
          description="Generate a plan or view your upcoming week in the Study Plan page."
          action={
            <Link to="/app/plan" className="sp-btn sp-btn--primary">
              Go to Study Plan
            </Link>
          }
        />
      ) : (
        <div className="stack-4" style={{ maxWidth: '820px' }}>
          <GlassSurface level="dense" className="p-5 stack-3">
            <h2>Today's queue ({sessions.length})</h2>
            <ul className="divider-list">
              {sessions.map((s) => {
                const isSelected = activeSession?._id === s._id;
                return (
                  <li
                    key={s._id}
                    className="stack-2 rounded-control"
                    style={{
                      backgroundColor: isSelected ? 'var(--bg-subtle)' : 'transparent',
                      padding: '12px',
                    }}
                  >
                    <div className="row-between">
                      <button
                        type="button"
                        onClick={() => setActiveSession(s)}
                        className="text-left font-semibold text-ink-strong bg-transparent border-0 p-0 cursor-pointer"
                      >
                        {s.topic?.title || 'Topic'}
                      </button>
                      <div className="row">
                        <Badge tone={s.type === 'learn' ? 'neutral' : 'accent'}>{s.type}</Badge>
                        <Badge
                          tone={
                            s.status === 'done'
                              ? 'success'
                              : s.status === 'skipped'
                                ? 'warning'
                                : 'neutral'
                          }
                        >
                          {s.status}
                        </Badge>
                      </div>
                    </div>

                    <div className="text-xs text-muted mono">
                      {s.startTime} | {s.durationMin}m | {s.subject?.name}
                    </div>

                    {s.status === 'planned' && (
                      <div className="row-wrap">
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => openCompleteModal(s, 'done')}
                        >
                          Mark done
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => openCompleteModal(s, 'need_more_time')}
                        >
                          Need more time
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handleSkip(s._id)}>
                          Skip
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </GlassSurface>

          <GlassSurface level="dense" className="p-5 stack-3">
            <div className="row-between">
              <h3 style={{ marginBottom: 0 }}>
                Session notes: {activeSession?.topic?.title || 'Select a session'}
              </h3>
              <Link to="/app/notes" className="text-xs">
                All notes
              </Link>
            </div>
            {topicNotes.length === 0 ? (
              <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
                No notes attached to this topic or subject yet.
              </p>
            ) : (
              <ul className="divider-list text-sm">
                {topicNotes.map((n) => (
                  <li key={n._id} className="row-between">
                    <Link to={`/app/notes/${n._id}`}>{n.title}</Link>
                    {n.pinned && <Badge tone="accent">Pinned</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </GlassSurface>
        </div>
      )}

      {/* Docked glass focus timer: bottom-right on desktop, compact bottom sheet above mobile tab bar */}
      <div
        className="fixed right-3 left-3 md:left-auto md:right-6 bottom-[78px] md:bottom-6 md:w-[320px] z-30"
      >
        <div className="stack-1">
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setTimerMinimized((m) => !m)}
            >
              {timerMinimized ? 'Show focus timer' : 'Minimize timer'}
            </Button>
          </div>
          {!timerMinimized && (
            <FocusTimer
              compact
              defaultStudyMin={user?.sessionLength || 50}
              defaultBreakMin={user?.breakLength || 10}
              onElapsedChange={(mins) => setElapsedMinutes(mins)}
            />
          )}
        </div>
      </div>

      <Modal
        isOpen={Boolean(completeModalSession)}
        onClose={() => setCompleteModalSession(null)}
        title={
          completeOutcome === 'need_more_time'
            ? 'Log progress and add study time'
            : 'Complete study session'
        }
      >
        <form onSubmit={handleCompleteSubmit} className="stack-4">
          <div className="text-sm font-medium">
            {completeModalSession?.topic?.title}
          </div>
          <Input
            label="Actual minutes studied"
            type="number"
            min={1}
            max={600}
            value={completeMinutes}
            onChange={(e) => setCompleteMinutes(e.target.value)}
          />
          <Select
            label="Updated confidence (1 to 5)"
            value={completeConfidence}
            onChange={(e) => setCompleteConfidence(Number(e.target.value))}
            options={[1, 2, 3, 4, 5].map((n) => ({
              value: n,
              label: `Confidence ${n} / 5`,
            }))}
          />
          <Textarea
            label="Session notes (optional)"
            value={completeNotes}
            onChange={(e) => setCompleteNotes(e.target.value)}
            placeholder="Key takeaways or questions to revisit"
          />
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <Button onClick={() => setCompleteModalSession(null)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {completeOutcome === 'need_more_time' ? 'Log and add 1 hour' : 'Mark topic studied'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
