import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, EmptyState, SkeletonLines, useToast } from '../components';
import { plansApi } from '../api/plansApi';
import { examsApi } from '../api/examsApi';
import { syllabusApi } from '../api/syllabusApi';
import { useAuth } from '../features/auth/AuthContext';
import { PlanViewer } from '../features/planner/PlanViewer';

export default function PlanPage() {
  const { user, updateProfile } = useAuth();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [working, setWorking] = useState(false);
  const [plan, setPlan] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [exams, setExams] = useState([]);
  const [atRiskReport, setAtRiskReport] = useState([]);
  const [workloadWarnings, setWorkloadWarnings] = useState([]);
  const [missedCount, setMissedCount] = useState(0);
  const [acceptedRiskVersion, setAcceptedRiskVersion] = useState(null);

  const loadActivePlan = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [data, exRes] = await Promise.all([
        plansApi.getActive(),
        examsApi.list({ limit: 50 }).catch(() => ({ exams: [] })),
      ]);
      setPlan(data.plan);
      setSessions(data.sessions || []);
      setExams(exRes.exams || []);
      setAtRiskReport(data.atRiskReport || []);
      setWorkloadWarnings(data.workloadWarnings || []);
      setMissedCount(data.missedCount || 0);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadActivePlan();
  }, [loadActivePlan]);

  const handleGenerate = async () => {
    setWorking(true);
    try {
      const data = await plansApi.generate();
      setPlan(data.plan);
      setSessions(data.sessions || []);
      setAtRiskReport(data.atRiskReport || []);
      setWorkloadWarnings(data.workloadWarnings || []);
      setMissedCount(0);
      setAcceptedRiskVersion(null);
      toast.success(`Generated study plan v${data.plan.version}`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setWorking(false);
    }
  };

  const handleReschedule = async () => {
    setWorking(true);
    try {
      const data = await plansApi.reschedule();
      setPlan(data.plan);
      setSessions(data.sessions || []);
      setAtRiskReport(data.atRiskReport || []);
      setWorkloadWarnings(data.workloadWarnings || []);
      setMissedCount(0);
      toast.success(`Rescheduled ${data.rescheduledCount} affected topic(s)`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setWorking(false);
    }
  };

  const handleMoveSession = async (sessionId, nextDateKey) => {
    try {
      const data = await plansApi.patchSession(sessionId, { date: nextDateKey, locked: true });
      setSessions((prev) => prev.map((s) => (s._id === sessionId ? data.session : s)));
      setWorkloadWarnings(data.workloadWarnings || []);
      toast.success(`Moved session to ${nextDateKey} and locked`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleToggleLock = async (sessionId, locked) => {
    try {
      const data = await plansApi.patchSession(sessionId, { locked });
      setSessions((prev) => prev.map((s) => (s._id === sessionId ? data.session : s)));
      toast.success(locked ? 'Session locked' : 'Session unlocked');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleToggleDayOff = async (dateKey, makeDayOff) => {
    const current = user?.blackoutDates || [];
    const next = makeDayOff
      ? [...new Set([...current, dateKey])]
      : current.filter((d) => d !== dateKey);
    try {
      await updateProfile({ blackoutDates: next });
      toast.success(makeDayOff ? `Marked ${dateKey} as day off. Regenerate to reflow.` : `Removed day off on ${dateKey}`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDropNiceToKnow = async () => {
    const niceIds = atRiskReport
      .filter((item) => item.importance === 'nice-to-know')
      .map((item) => item.topicId);
    if (niceIds.length === 0) {
      toast.info('No nice-to-know topics in the at-risk list.');
      return;
    }
    setWorking(true);
    try {
      await syllabusApi.bulkStatus({ topicIds: niceIds, status: 'studied', confidence: 3 });
      await handleGenerate();
      toast.success('Excluded at-risk nice-to-know topics from learning queue and regenerated plan');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setWorking(false);
    }
  };

  if (loading) {
    return (
      <div className="surface-panel">
        <SkeletonLines count={6} />
      </div>
    );
  }

  if (loadError) {
    return (
      <EmptyState
        title="Could not load study plan"
        description={loadError}
        action={
          <Button variant="primary" onClick={loadActivePlan}>
            Retry
          </Button>
        }
      />
    );
  }

  const showAtRisk = atRiskReport.length > 0 && acceptedRiskVersion !== plan?.version;

  return (
    <div className="stack-6">
      <div className="row-between">
        <div>
          <h1>Study Plan</h1>
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            {plan
              ? `Plan v${plan.version}, generated ${new Date(plan.generatedAt).toLocaleString()}`
              : 'Generate a prerequisite-ordered study and revision schedule.'}
          </p>
        </div>
        <div className="row-wrap">
          {missedCount > 0 && (
            <Button variant="danger" loading={working} onClick={handleReschedule}>
              Reschedule {missedCount} missed session(s)
            </Button>
          )}
          <Button variant="primary" loading={working} onClick={handleGenerate}>
            {plan ? 'Regenerate plan' : 'Generate plan'}
          </Button>
        </div>
      </div>

      {workloadWarnings.length > 0 && (
        <section
          className="surface-panel stack-2"
          style={{ borderColor: 'var(--warning)', backgroundColor: 'var(--warning-tint)' }}
        >
          <h2 style={{ marginBottom: 0 }}>Workload guard</h2>
          <ul className="divider-list text-sm">
            {workloadWarnings.map((msg, i) => (
              <li key={i}>{msg}</li>
            ))}
          </ul>
        </section>
      )}

      {showAtRisk && (
        <section
          className="surface-panel stack-3"
          style={{ borderColor: 'var(--danger)', backgroundColor: 'var(--danger-tint)' }}
          role="alert"
        >
          <div className="row-between">
            <h2 style={{ marginBottom: 0 }}>
              At-risk topics ({atRiskReport.length})
            </h2>
            <Badge tone="danger">Capacity overflow</Badge>
          </div>
          <p className="text-sm">
            Required hours exceed available learning slots before your exam revision windows.
          </p>
          <ul className="divider-list text-sm">
            {atRiskReport.map((item) => (
              <li key={item.topicId} className="row-between">
                <div>
                  <strong>{item.topicTitle}</strong>{' '}
                  <span className="text-muted">({item.subjectName}, {item.importance})</span>
                  <div className="text-xs text-muted">{item.reason}</div>
                </div>
                <span className="mono text-danger">{item.hoursShort}h short</span>
              </li>
            ))}
          </ul>
          <div className="row-wrap">
            <Link to="/app/settings" className="sp-btn sp-btn--sm">
              Extend daily hours in Settings
            </Link>
            <Button size="sm" onClick={handleDropNiceToKnow} disabled={working}>
              Drop nice-to-know topics
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setAcceptedRiskVersion(plan?.version)}
            >
              Accept risk
            </Button>
          </div>
        </section>
      )}

      <PlanViewer
        sessions={sessions}
        exams={exams}
        blackoutDates={user?.blackoutDates || []}
        onMoveSession={handleMoveSession}
        onToggleLock={handleToggleLock}
        onToggleDayOff={handleToggleDayOff}
      />
    </div>
  );
}
