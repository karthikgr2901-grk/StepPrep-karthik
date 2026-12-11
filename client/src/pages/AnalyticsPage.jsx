import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { addDays, format, subDays } from 'date-fns';
import { Badge, Button, EmptyState, GlassSurface, SkeletonLines, Table, useToast } from '../components';
import { analyticsApi } from '../api/analyticsApi';
import { plansApi } from '../api/plansApi';

function ChartSection({ title, summaryText, isEmpty, emptySentence, tableColumns, tableRows, children }) {
  const [asTable, setAsTable] = useState(false);

  return (
    <GlassSurface level="dense" className="p-5 stack-3">
      <div className="row-between">
        <div>
          <h2 style={{ marginBottom: 0 }}>{title}</h2>
          <p className="text-xs text-muted" style={{ marginBottom: 0 }}>
            {summaryText}
          </p>
        </div>
        {!isEmpty && (
          <Button size="sm" onClick={() => setAsTable((v) => !v)}>
            {asTable ? 'View as chart' : 'View as table'}
          </Button>
        )}
      </div>

      {isEmpty ? (
        <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
          {emptySentence}
        </p>
      ) : asTable ? (
        <Table columns={tableColumns} rows={tableRows} rowKey="id" />
      ) : (
        <div style={{ width: '100%', height: 260 }} aria-label={summaryText}>
          {children}
        </div>
      )}
    </GlassSurface>
  );
}

export default function AnalyticsPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [overview, setOverview] = useState(null);
  const [scores, setScores] = useState(null);
  const [topicsData, setTopicsData] = useState(null);
  const [timeData, setTimeData] = useState(null);
  const [readiness, setReadiness] = useState(null);
  const [schedulingWeak, setSchedulingWeak] = useState(false);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [ov, sc, tp, tm, rd] = await Promise.all([
        analyticsApi.overview(),
        analyticsApi.scores(),
        analyticsApi.topics(),
        analyticsApi.time(),
        analyticsApi.readiness(),
      ]);
      setOverview(ov);
      setScores(sc);
      setTopicsData(tp);
      setTimeData(tm);
      setReadiness(rd);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const heatmapCells = useMemo(() => {
    const map = new Map((overview?.heatmap || []).map((h) => [h.dateKey, h]));
    const start = subDays(new Date(), 41); // 6 weeks (42 days)
    return Array.from({ length: 42 }).map((_, idx) => {
      const d = addDays(start, idx);
      const dk = format(d, 'yyyy-MM-dd');
      const entry = map.get(dk);
      return {
        dateKey: dk,
        minutes: entry?.minutes || 0,
      };
    });
  }, [overview]);

  const handleAddExtraWeakRevision = async () => {
    const weakIds = (topicsData?.weakAreas || []).slice(0, 5).map((w) => w.topicId);
    if (weakIds.length === 0) return;
    setSchedulingWeak(true);
    try {
      const res = await plansApi.addExtraRevision(weakIds);
      toast.success(`Added ${res.addedCount} extra revision session(s) for weak topics`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSchedulingWeak(false);
    }
  };

  if (loading) {
    return (
      <div className="surface-panel">
        <SkeletonLines count={8} />
      </div>
    );
  }

  if (loadError) {
    return (
      <EmptyState
        title="Could not load analytics"
        description={loadError}
        action={
          <Button variant="primary" onClick={loadAnalytics}>
            Retry
          </Button>
        }
      />
    );
  }

  const scoreTrendRows = (scores?.scoreTrend || []).map((r, i) => ({ ...r, id: i }));
  const examCompRows = (scores?.examComparison || []).map((r, i) => ({ ...r, id: i }));
  const timeRows = (timeData?.weeklyComparison || []).map((r, i) => ({
    ...r,
    id: i,
    label: `${r.week} ${r.subjectName}`,
  }));

  const adherence = overview?.adherence || { donePct: 0, missedPct: 0, skippedPct: 0, total: 0 };

  return (
    <div className="stack-6">
      <div>
        <h1>Performance Analytics</h1>
        <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
          MongoDB-aggregated readiness, test score trends, weak-area detection, and study consistency.
        </p>
      </div>

      <section className="surface-panel stack-3">
        <h2>Exam readiness and estimated score range</h2>
        {!readiness?.exams?.length ? (
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            Add an exam and syllabus topics to compute your readiness score.
          </p>
        ) : (
          <div className="grid-2">
            {readiness.exams.map((ex) => (
              <div key={ex.examId} className="subtle-panel stack-2">
                <div className="row-between">
                  <strong>{ex.examTitle}</strong>
                  <Badge tone={ex.readinessScore >= 75 ? 'success' : ex.readinessScore >= 50 ? 'warning' : 'danger'}>
                    <span className="mono">{ex.readinessScore} / 100</span>
                  </Badge>
                </div>
                <p className="text-xs text-muted" style={{ marginBottom: 0 }}>
                  {ex.explanation}
                </p>
                <div className="text-xs mono">
                  Coverage {ex.inputs.weightedCoverage}% | Confidence {ex.inputs.weightedConfidence}% |
                  Tests {ex.inputs.recentTestPerformance}% | Revision {ex.inputs.revisionCompletion}%
                </div>
                <div className="text-xs">
                  Estimated score range (estimate only, not a guarantee):{' '}
                  <strong className="mono">
                    {ex.predictedRange.low} to {ex.predictedRange.high} / {ex.predictedRange.maxMarks}
                  </strong>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid-2">
        <ChartSection
          title="Score trend over time"
          summaryText={
            scoreTrendRows.length
              ? `${scoreTrendRows.length} test attempt(s) plotted by percentage score.`
              : 'No test score trend available yet.'
          }
          isEmpty={scoreTrendRows.length === 0}
          emptySentence="Log a mock or class test on the Tests page to track your score trend."
          tableColumns={[
            { key: 'dateKey', header: 'Date' },
            { key: 'subjectName', header: 'Subject' },
            { key: 'title', header: 'Test' },
            { key: 'pct', header: 'Score (%)', render: (r) => <span className="mono">{r.pct}%</span> },
          ]}
          tableRows={scoreTrendRows}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={scoreTrendRows}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="dateKey" tick={{ fontSize: 12, fill: 'var(--muted)' }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: 'var(--muted)' }} />
              <Tooltip />
              <Line type="monotone" dataKey="pct" name="Score (%)" stroke="var(--accent)" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </ChartSection>

        <ChartSection
          title="Per-exam average vs target"
          summaryText={
            examCompRows.length
              ? `Compares average test percentage against target percentage across ${examCompRows.length} exam(s).`
              : 'No exams to compare yet.'
          }
          isEmpty={examCompRows.length === 0}
          emptySentence="Add an exam and log test attempts to compare performance against targets."
          tableColumns={[
            { key: 'examTitle', header: 'Exam' },
            { key: 'averagePct', header: 'Average (%)', render: (r) => <span className="mono">{r.averagePct}%</span> },
            { key: 'targetPct', header: 'Target (%)', render: (r) => <span className="mono">{r.targetPct}%</span> },
          ]}
          tableRows={examCompRows}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={examCompRows}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="examTitle" tick={{ fontSize: 12, fill: 'var(--muted)' }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: 'var(--muted)' }} />
              <Tooltip />
              <Bar dataKey="averagePct" name="Average (%)" fill="var(--accent)" />
              <Bar dataKey="targetPct" name="Target (%)" fill="var(--amber)" />
            </BarChart>
          </ResponsiveContainer>
        </ChartSection>
      </div>

      <ChartSection
        title="Weekly study time: planned vs actual hours"
        summaryText={
          timeRows.length
            ? `Shows planned vs logged actual study hours across ${timeRows.length} subject-week entries.`
            : 'No planned or logged study hours yet.'
        }
        isEmpty={timeRows.length === 0}
        emptySentence="Generate a study plan and complete sessions to compare planned vs actual hours."
        tableColumns={[
          { key: 'week', header: 'Week' },
          { key: 'subjectName', header: 'Subject' },
          { key: 'plannedHours', header: 'Planned (h)', render: (r) => <span className="mono">{r.plannedHours}</span> },
          { key: 'actualHours', header: 'Actual (h)', render: (r) => <span className="mono">{r.actualHours}</span> },
        ]}
        tableRows={timeRows}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={timeRows}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
            <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'var(--muted)' }} />
            <YAxis tick={{ fontSize: 12, fill: 'var(--muted)' }} />
            <Tooltip />
            <Bar dataKey="plannedHours" name="Planned (h)" fill="var(--tag-slate)" />
            <Bar dataKey="actualHours" name="Actual (h)" fill="var(--success)" />
          </BarChart>
        </ResponsiveContainer>
      </ChartSection>

      <div className="grid-2">
        <section className="surface-panel stack-3">
          <h2>Plan adherence and syllabus coverage</h2>
          <div className="subtle-panel text-sm mono">
            Sessions ({adherence.total}): Done {adherence.donePct}% | Missed {adherence.missedPct}% | Skipped {adherence.skippedPct}%
          </div>
          {!overview?.syllabusCoverage?.length ? (
            <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
              Add syllabus topics to measure weighted marks coverage by subject.
            </p>
          ) : (
            <ul className="divider-list text-sm">
              {overview.syllabusCoverage.map((sc) => (
                <li key={sc.subjectId} className="row-between">
                  <span>{sc.subjectName}</span>
                  <span className="mono text-xs">
                    {sc.studiedTopics}/{sc.totalTopics} topics ({sc.weightedCoveragePct}% by marks)
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="surface-panel stack-3">
          <div className="row-between">
            <h2 style={{ marginBottom: 0 }}>Study consistency (last 42 days)</h2>
            <span className="mono text-sm">Streak: {overview?.streakDays || 0} day(s)</span>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
              gap: '4px',
            }}
            aria-label="42-day study consistency heatmap"
          >
            {heatmapCells.map((cell) => {
              const bg =
                cell.minutes >= 90
                  ? 'var(--accent)'
                  : cell.minutes > 0
                    ? 'var(--accent-tint)'
                    : 'var(--bg-subtle)';
              return (
                <div
                  key={cell.dateKey}
                  title={`${cell.dateKey}: ${cell.minutes} minutes`}
                  style={{
                    height: '22px',
                    backgroundColor: bg,
                    border: '1px solid var(--border)',
                    borderRadius: '2px',
                  }}
                />
              );
            })}
          </div>
          <p className="text-xs text-muted" style={{ marginBottom: 0 }}>
            Darker cells indicate 90+ minutes logged; shaded cells indicate any completed study block.
          </p>
        </section>
      </div>

      <section className="surface-panel stack-3">
        <div className="row-between">
          <div>
            <h2 style={{ marginBottom: 0 }}>Weak-area list (ranked by weightage x error rate)</h2>
            <p className="text-xs text-muted" style={{ marginBottom: 0 }}>
              Prioritizes high-weightage topics with low test accuracy or low self-rated confidence.
            </p>
          </div>
          {(topicsData?.weakAreas?.length || 0) > 0 && (
            <Button variant="primary" loading={schedulingWeak} onClick={handleAddExtraWeakRevision}>
              Add extra revision for these topics
            </Button>
          )}
        </div>

        <Table
          columns={[
            { key: 'title', header: 'Topic' },
            { key: 'subjectName', header: 'Subject' },
            { key: 'accuracyPct', header: 'Accuracy', render: (r) => <span className="mono">{r.accuracyPct}%</span> },
            { key: 'confidence', header: 'Confidence', render: (r) => <span className="mono">{r.confidence}/5</span> },
            {
              key: 'label',
              header: 'Status',
              render: (r) => (
                <Badge tone={r.label === 'weak' ? 'danger' : r.label === 'strong' ? 'success' : 'warning'}>
                  {r.label}
                </Badge>
              ),
            },
          ]}
          rows={topicsData?.topicPerformance || []}
          rowKey="topicId"
          emptyText="Add syllabus topics and test/question logs to populate topic-wise performance."
        />
      </section>
    </div>
  );
}
