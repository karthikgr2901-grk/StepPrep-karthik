import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { addDays, endOfWeek, format, startOfWeek, subDays } from 'date-fns';
import { useAuth } from '../features/auth/AuthContext';
import { examsApi } from '../api/examsApi';
import { plansApi } from '../api/plansApi';
import { syllabusApi } from '../api/syllabusApi';
import { analyticsApi } from '../api/analyticsApi';
import { notesApi } from '../api/notesApi';
import { apiClient, unwrap } from '../api/client';
import { Button, GlassSurface, Modal, useToast } from '../components';
import { FocusTimer } from '../features/timer/FocusTimer';
import { useReminders, notifyDataChanged } from '../features/reminders/RemindersContext';
import { LiveCountdown } from '../features/dashboard/LiveCountdown';
import { SloganStrip } from '../features/dashboard/SloganStrip';
import { sloganContext } from '../features/dashboard/slogans';
import {
  AtRiskStrip,
  ExamReadiness,
  QuickStats,
  RemindersPanel,
  TodayQueue,
} from '../features/dashboard/DashboardPanels';
import { ThisWeekCard } from '../features/dashboard/ThisWeekCard';
import { WeakTopicsCard } from '../features/dashboard/WeakTopicsCard';
import { RevisionDueCard } from '../features/dashboard/RevisionDueCard';
import { PrerequisiteTrailCard } from '../features/dashboard/PrerequisiteTrailCard';
import { ConsistencyCard } from '../features/dashboard/ConsistencyCard';
import { RecentNotesCard, UpcomingExamsCard } from '../features/dashboard/RecentListsRow';
import '../features/dashboard/dashboard.css';

function greeting(date) {
  const h = date.getHours();
  if (h < 5) return 'Good evening';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardPage() {
  const { user } = useAuth();
  const toast = useToast();
  const { reminders, unreadCount, loaded: remindersLoaded, error: remindersError, markRead, refresh: refreshReminders } = useReminders();

  const todayDate = new Date();
  const todayKey = format(todayDate, 'yyyy-MM-dd');
  const yesterdayKey = format(subDays(todayDate, 1), 'yyyy-MM-dd');
  const tomorrowKey = format(addDays(todayDate, 1), 'yyyy-MM-dd');
  const readableDate = format(todayDate, 'EEEE, MMMM d, yyyy');
  const firstName = (user?.name || 'Student').trim().split(/\s+/)[0];

  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState({});
  const [exams, setExams] = useState([]);
  const [planData, setPlanData] = useState({ plan: null, sessions: [], atRiskReport: [] });
  const [topics, setTopics] = useState([]);
  const [units, setUnits] = useState([]);
  const [overview, setOverview] = useState({ heatmap: [], streakDays: 0 });
  const [topicsStats, setTopicsStats] = useState({ weakAreas: [] });
  const [timeStats, setTimeStats] = useState({ weeklyComparison: [] });
  const [scores, setScores] = useState({ scoreTrend: [] });
  const [readinessList, setReadinessList] = useState([]);
  const [notes, setNotes] = useState([]);

  const [timerSession, setTimerSession] = useState(null);
  const [working, setWorking] = useState(false);
  const [dismissedRiskVersion, setDismissedRiskVersion] = useState(null);
  const [showMore, setShowMore] = useState(false);

  const loadDashboard = useCallback(async () => {
    const nextErrors = {};

    const results = await Promise.allSettled([
      examsApi.list({ limit: 100 }),
      plansApi.getActive(),
      syllabusApi.listTopics({ limit: 200 }),
      apiClient.get('/units', { params: { limit: 100 } }).then(unwrap),
      analyticsApi.overview(),
      analyticsApi.topics(),
      analyticsApi.time(),
      analyticsApi.readiness(),
      notesApi.list({ limit: 10 }),
      Promise.resolve().then(() => analyticsApi.scores()),
    ]);

    const [exR, plR, topR, unitR, ovR, tpR, tmR, rdR, ntR, scR] = results;

    if (exR.status === 'fulfilled') setExams(exR.value.exams || []);
    else nextErrors.exams = exR.reason?.message || 'Failed to load exams';

    if (plR.status === 'fulfilled') setPlanData(plR.value);
    else nextErrors.plan = plR.reason?.message || 'Failed to load study plan';

    if (topR.status === 'fulfilled') setTopics(topR.value.topics || []);
    else nextErrors.topics = topR.reason?.message || 'Failed to load topics';

    if (unitR.status === 'fulfilled') setUnits(unitR.value.units || []);

    if (ovR.status === 'fulfilled') setOverview(ovR.value);
    else nextErrors.overview = ovR.reason?.message || 'Failed to load consistency';

    if (tpR.status === 'fulfilled') setTopicsStats(tpR.value);
    else nextErrors.weak = tpR.reason?.message || 'Failed to load weak topics';

    if (tmR.status === 'fulfilled') setTimeStats(tmR.value);
    else nextErrors.time = tmR.reason?.message || 'Failed to load weekly hours';

    if (rdR.status === 'fulfilled') setReadinessList(rdR.value.exams || []);
    else nextErrors.readiness = rdR.reason?.message || 'Failed to load readiness';

    if (ntR.status === 'fulfilled') setNotes(ntR.value.notes || []);
    else nextErrors.notes = ntR.reason?.message || 'Failed to load notes';

    if (scR.status === 'fulfilled') setScores(scR.value);

    setErrors(nextErrors);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadDashboard();
    const onChanged = () => loadDashboard();
    window.addEventListener('stepprep:data-changed', onChanged);
    return () => window.removeEventListener('stepprep:data-changed', onChanged);
  }, [loadDashboard]);

  const upcomingExams = useMemo(() => exams.filter((e) => e.daysLeft >= 0), [exams]);
  const sessions = planData.sessions || [];
  const todaySessions = sessions.filter((s) => s.dateKey === todayKey);

  // ----- context for slogans -----
  const nextDays = upcomingExams[0]?.daysLeft ?? null;
  const missedYesterday = sessions.some((s) => s.dateKey === yesterdayKey && s.status !== 'done');
  const sloganCtx = sloganContext({ daysToExam: nextDays, missedYesterday });

  // ----- quick stats from real data -----
  const stats = useMemo(() => {
    const weekStart = format(startOfWeek(todayDate, { weekStartsOn: 1 }), 'yyyy-MM-dd');
    const weekEnd = format(endOfWeek(todayDate, { weekStartsOn: 1 }), 'yyyy-MM-dd');
    const studiedMin = (overview.heatmap || [])
      .filter((h) => h.dateKey >= weekStart && h.dateKey <= weekEnd)
      .reduce((sum, h) => sum + Number(h.minutes || 0), 0);
    const plannedMin = sessions
      .filter((s) => s.dateKey >= weekStart && s.dateKey <= weekEnd)
      .reduce((sum, s) => sum + Number(s.durationMin || 0), 0);
    const availability = user?.availability ? Object.values(user.availability).reduce((a, b) => a + Number(b || 0), 0) : 0;
    const topicsDone = topics.filter((t) => t.status === 'studied' || t.status === 'revised').length;
    const trend = scores.scoreTrend || [];
    const avg = trend.length ? Math.round(trend.reduce((s, r) => s + Number(r.pct || 0), 0) / trend.length) : null;
    return {
      hoursStudied: studiedMin / 60,
      hoursTarget: plannedMin > 0 ? plannedMin / 60 : availability,
      topicsDone,
      topicsTotal: topics.length,
      avgScore: avg,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overview, sessions, topics, scores, user, todayKey]);

  const planStartMs = planData.plan?.createdAt ? Date.parse(planData.plan.createdAt) : undefined;

  const refreshAll = async () => {
    await loadDashboard();
    notifyDataChanged();
  };

  const handleGeneratePlan = async () => {
    setWorking(true);
    try {
      await plansApi.generate();
      toast.success('Study plan generated');
      await refreshAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setWorking(false);
    }
  };

  const handleAddExtraRevision = async (topicIds) => {
    if (!topicIds.length) return;
    setWorking(true);
    try {
      const res = await plansApi.addExtraRevision(topicIds);
      toast.success(`Scheduled ${res.addedCount} extra revision session(s)`);
      await refreshAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setWorking(false);
    }
  };

  const handleDropNiceToKnow = async () => {
    const niceIds = (planData.atRiskReport || [])
      .filter((item) => item.importance === 'nice-to-know')
      .map((item) => item.topicId);
    if (!niceIds.length) {
      toast.info('No nice-to-know topics in the at-risk list.');
      return;
    }
    setWorking(true);
    try {
      await syllabusApi.bulkStatus({ topicIds: niceIds, status: 'studied', confidence: 3 });
      await plansApi.generate();
      toast.success('Updated nice-to-know topics and regenerated plan');
      await refreshAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setWorking(false);
    }
  };

  const showAtRisk = (planData.atRiskReport || []).length > 0 && dismissedRiskVersion !== planData.plan?.version;

  return (
    <div className="stack-6">
      {/* Row 1: hero strip */}
      <header className="dash-hero">
        <div className="text-xs text-muted mono">{readableDate}</div>
        <h1 style={{ marginBottom: 0 }}>
          {greeting(todayDate)}, {firstName}
        </h1>
        {user?.slogansEnabled !== false && <SloganStrip userId={user?._id || user?.id} context={sloganCtx} dateKey={todayKey} />}
      </header>

      {/* Row 2: live countdown */}
      <section aria-labelledby="dash-countdown">
        <h2 id="dash-countdown" className="dash-label">
          Exam countdown
        </h2>
        <LiveCountdown exams={exams} planStartMs={planStartMs} loading={loading} />
        {errors.exams && (
          <p className="text-xs text-danger" role="alert">
            {errors.exams} <Button size="sm" variant="ghost" onClick={loadDashboard}>Retry</Button>
          </p>
        )}
      </section>

      {/* Row 3: queue, reminders, quick stats */}
      <section aria-labelledby="dash-today">
        <h2 id="dash-today" className="dash-label">
          Today
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <TodayQueue
            loading={loading}
            error={errors.plan}
            onRetry={loadDashboard}
            sessions={todaySessions}
            onStartSession={(s) => setTimerSession(s)}
            onGeneratePlan={handleGeneratePlan}
            generating={working}
          />
          <RemindersPanel
            reminders={reminders}
            loaded={remindersLoaded}
            error={remindersError}
            unreadCount={unreadCount}
            onRead={markRead}
            onRetry={refreshReminders}
          />
          <QuickStats
            loading={loading}
            streakDays={overview.streakDays || 0}
            hoursStudied={stats.hoursStudied}
            hoursTarget={stats.hoursTarget}
            topicsDone={stats.topicsDone}
            topicsTotal={stats.topicsTotal}
            avgScore={stats.avgScore}
          />
        </div>
      </section>

      {/* Row 4: exam readiness */}
      <section aria-labelledby="dash-readiness">
        <h2 id="dash-readiness" className="dash-label">
          Exam readiness
        </h2>
        <ExamReadiness loading={loading} exams={upcomingExams} readinessList={readinessList} topics={topics} units={units} />
      </section>

      {/* Row 5: at-risk alert (only when relevant) */}
      {showAtRisk && (
        <AtRiskStrip
          report={planData.atRiskReport}
          onDropNiceToKnow={handleDropNiceToKnow}
          onDismiss={() => setDismissedRiskVersion(planData.plan?.version)}
          working={working}
        />
      )}

      {/* Everything else is still here, tucked away so the page stays calm */}
      <section aria-labelledby="dash-more">
        <div className="row-between">
          <h2 id="dash-more" className="dash-label" style={{ marginBottom: 0 }}>
            More insights
          </h2>
          <Button size="sm" onClick={() => setShowMore((v) => !v)} aria-expanded={showMore}>
            {showMore ? 'Hide' : 'Show weekly hours, weak topics, trail and more'}
          </Button>
        </div>
        {showMore && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6" style={{ marginTop: 16 }}>
            <div className="md:col-span-6 lg:col-span-4">
              <ThisWeekCard loading={loading} error={errors.time} onRetry={loadDashboard} weeklyComparison={timeStats.weeklyComparison || []} />
            </div>
            <div className="md:col-span-6 lg:col-span-4">
              <WeakTopicsCard
                loading={loading}
                error={errors.weak}
                onRetry={loadDashboard}
                weakAreas={topicsStats.weakAreas || []}
                onAddExtraRevision={handleAddExtraRevision}
                adding={working}
              />
            </div>
            <div className="md:col-span-12 lg:col-span-4">
              <RevisionDueCard loading={loading} error={errors.plan} onRetry={loadDashboard} sessions={sessions} todayKey={todayKey} tomorrowKey={tomorrowKey} />
            </div>
            <div className="md:col-span-12 lg:col-span-8">
              <PrerequisiteTrailCard loading={loading} error={errors.topics} onRetry={loadDashboard} topics={topics} sessions={sessions} />
            </div>
            <div className="md:col-span-12 lg:col-span-4">
              <ConsistencyCard loading={loading} error={errors.overview} onRetry={loadDashboard} heatmap={overview.heatmap || []} streakDays={overview.streakDays || 0} />
            </div>
            <div className="md:col-span-6">
              <RecentNotesCard loading={loading} error={errors.notes} onRetry={loadDashboard} notes={notes} />
            </div>
            <div className="md:col-span-6">
              <UpcomingExamsCard loading={loading} error={errors.exams} onRetry={loadDashboard} exams={upcomingExams} readinessList={readinessList} />
            </div>
          </div>
        )}
      </section>

      {/* Inline glass focus timer modal when starting a session from dashboard */}
      <Modal isOpen={Boolean(timerSession)} onClose={() => setTimerSession(null)} title={`Focus session: ${timerSession?.topic?.title || ''}`}>
        <div className="stack-4">
          <GlassSurface level="clear" refract className="p-4">
            <FocusTimer defaultStudyMin={timerSession?.durationMin || user?.sessionLength || 50} defaultBreakMin={user?.breakLength || 10} />
          </GlassSurface>
          <div className="row-between text-xs text-muted">
            <span>{timerSession?.subject?.name}</span>
            <Link to="/app/today">Open full Today view to log completion</Link>
          </div>
        </div>
      </Modal>
    </div>
  );
}
