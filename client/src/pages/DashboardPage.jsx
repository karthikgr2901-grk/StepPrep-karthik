import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { addDays } from 'date-fns';
import { useAuth } from '../features/auth/AuthContext';
import { examsApi } from '../api/examsApi';
import { plansApi } from '../api/plansApi';
import { syllabusApi } from '../api/syllabusApi';
import { analyticsApi } from '../api/analyticsApi';
import { notesApi } from '../api/notesApi';
import { apiClient, unwrap } from '../api/client';
import { GlassSurface, Modal, useToast } from '../components';
import { FocusTimer } from '../features/timer/FocusTimer';
import { NextExamHero } from '../features/dashboard/NextExamHero';
import { TodayQueueCard } from '../features/dashboard/TodayQueueCard';
import { ThisWeekCard } from '../features/dashboard/ThisWeekCard';
import { WeakTopicsCard } from '../features/dashboard/WeakTopicsCard';
import { RevisionDueCard } from '../features/dashboard/RevisionDueCard';
import { PrerequisiteTrailCard } from '../features/dashboard/PrerequisiteTrailCard';
import { ConsistencyCard } from '../features/dashboard/ConsistencyCard';
import { RecentNotesCard, UpcomingExamsCard } from '../features/dashboard/RecentListsRow';
import { AtRiskBanner } from '../features/dashboard/AtRiskBanner';

export default function DashboardPage() {
  const { user } = useAuth();
  const toast = useToast();

  const todayDate = new Date();
  const todayKey = format(todayDate, 'yyyy-MM-dd');
  const tomorrowKey = format(addDays(todayDate, 1), 'yyyy-MM-dd');
  const readableDate = format(todayDate, 'EEEE, MMMM d, yyyy');

  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState({});
  const [exams, setExams] = useState([]);
  const [planData, setPlanData] = useState({ plan: null, sessions: [], atRiskReport: [] });
  const [topics, setTopics] = useState([]);
  const [units, setUnits] = useState([]);
  const [overview, setOverview] = useState({ heatmap: [], streakDays: 0 });
  const [topicsStats, setTopicsStats] = useState({ weakAreas: [] });
  const [timeStats, setTimeStats] = useState({ weeklyComparison: [] });
  const [readinessList, setReadinessList] = useState([]);
  const [notes, setNotes] = useState([]);

  const [timerSession, setTimerSession] = useState(null);
  const [working, setWorking] = useState(false);
  const [dismissedRiskVersion, setDismissedRiskVersion] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    const nextErrors = {};

    const results = await Promise.allSettled([
      examsApi.list({ limit: 10 }),
      plansApi.getActive(),
      syllabusApi.listTopics({ limit: 200 }),
      apiClient.get('/units', { params: { limit: 100 } }).then(unwrap),
      analyticsApi.overview(),
      analyticsApi.topics(),
      analyticsApi.time(),
      analyticsApi.readiness(),
      notesApi.list({ limit: 10 }),
    ]);

    const [exR, plR, topR, unitR, ovR, tpR, tmR, rdR, ntR] = results;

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

    setErrors(nextErrors);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const upcomingExams = exams.filter((e) => e.daysLeft >= 0);
  const nextExam = upcomingExams[0] || exams[0] || null;
  const nextReadiness = nextExam
    ? readinessList.find((r) => r.examId === nextExam._id) || null
    : null;

  const todaySessions = (planData.sessions || []).filter((s) => s.dateKey === todayKey);

  const handleGeneratePlan = async () => {
    setWorking(true);
    try {
      await plansApi.generate();
      toast.success('Study plan generated');
      await loadDashboard();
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
      await loadDashboard();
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
      await loadDashboard();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setWorking(false);
    }
  };

  const headerSentence = nextExam
    ? `${nextExam.title} is in ${Math.max(0, nextExam.daysLeft)} day(s). You have ${todaySessions.length} session(s) today.`
    : null;

  const showAtRisk =
    (planData.atRiskReport || []).length > 0 &&
    dismissedRiskVersion !== planData.plan?.version;

  return (
    <div className="stack-6">
      <header className="stack-1">
        <div className="text-xs text-muted mono">{readableDate}</div>
        <h1 style={{ marginBottom: 0 }}>Welcome back, {user?.name || 'Student'}</h1>
        {headerSentence ? (
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            {headerSentence}
          </p>
        ) : (
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            No exam is scheduled yet. <Link to="/app/exams">Add your first exam</Link> to start
            your study trail.
          </p>
        )}
      </header>

      {showAtRisk && (
        <AtRiskBanner
          atRiskReport={planData.atRiskReport}
          onDropNiceToKnow={handleDropNiceToKnow}
          onAcceptRisk={() => setDismissedRiskVersion(planData.plan?.version)}
          working={working}
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="md:col-span-12 lg:col-span-8">
          <NextExamHero
            loading={loading}
            error={errors.exams || errors.readiness}
            onRetry={loadDashboard}
            nextExam={nextExam}
            readiness={nextReadiness}
            units={units}
            topics={topics}
          />
        </div>

        <div className="md:col-span-12 lg:col-span-4">
          <TodayQueueCard
            loading={loading}
            error={errors.plan}
            onRetry={loadDashboard}
            sessions={todaySessions}
            onStartSession={(s) => setTimerSession(s)}
            onGeneratePlan={handleGeneratePlan}
            generating={working}
          />
        </div>

        <div className="md:col-span-6 lg:col-span-4">
          <ThisWeekCard
            loading={loading}
            error={errors.time}
            onRetry={loadDashboard}
            weeklyComparison={timeStats.weeklyComparison || []}
          />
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
          <RevisionDueCard
            loading={loading}
            error={errors.plan}
            onRetry={loadDashboard}
            sessions={planData.sessions || []}
            todayKey={todayKey}
            tomorrowKey={tomorrowKey}
          />
        </div>

        <div className="md:col-span-12 lg:col-span-8">
          <PrerequisiteTrailCard
            loading={loading}
            error={errors.topics}
            onRetry={loadDashboard}
            topics={topics}
            sessions={planData.sessions || []}
          />
        </div>

        <div className="md:col-span-12 lg:col-span-4">
          <ConsistencyCard
            loading={loading}
            error={errors.overview}
            onRetry={loadDashboard}
            heatmap={overview.heatmap || []}
            streakDays={overview.streakDays || 0}
          />
        </div>

        <div className="md:col-span-6">
          <RecentNotesCard
            loading={loading}
            error={errors.notes}
            onRetry={loadDashboard}
            notes={notes}
          />
        </div>

        <div className="md:col-span-6">
          <UpcomingExamsCard
            loading={loading}
            error={errors.exams}
            onRetry={loadDashboard}
            exams={upcomingExams}
            readinessList={readinessList}
          />
        </div>
      </div>

      {/* Inline glass focus timer modal when starting a session from dashboard */}
      <Modal
        isOpen={Boolean(timerSession)}
        onClose={() => setTimerSession(null)}
        title={`Focus session: ${timerSession?.topic?.title || ''}`}
      >
        <div className="stack-4">
          <GlassSurface level="clear" refract className="p-4">
            <FocusTimer
              defaultStudyMin={timerSession?.durationMin || user?.sessionLength || 50}
              defaultBreakMin={user?.breakLength || 10}
            />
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
