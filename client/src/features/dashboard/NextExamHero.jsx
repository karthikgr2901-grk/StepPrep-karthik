import { Link } from 'react-router-dom';
import { Flag } from '@phosphor-icons/react';
import { Badge, Button, EmptyState, GlassSurface, SkeletonCard } from '../../components';

function formatCountdownDaysHours(examDateKey) {
  if (!examDateKey) return 'No date';
  const target = new Date(`${examDateKey}T09:00:00`);
  const diffMs = target.getTime() - Date.now();
  if (diffMs <= 0) return 'Exam day reached';
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return `${days}d ${String(hours).padStart(2, '0')}h`;
}

export function NextExamHero({
  loading,
  error,
  onRetry,
  nextExam,
  readiness,
  units = [],
  topics = [],
}) {
  if (loading) return <SkeletonCard lines={5} />;
  if (error) {
    return (
      <EmptyState
        title="Could not load next exam"
        description={error}
        action={<Button onClick={onRetry}>Retry</Button>}
      />
    );
  }

  if (!nextExam) {
    return (
      <EmptyState
        title="No upcoming exam scheduled"
        description="Add your first exam to anchor your study trail, stepped ascent progress, and readiness ring."
        action={
          <Link to="/app/exams" className="sp-btn sp-btn--primary">
            Add first exam
          </Link>
        }
      />
    );
  }

  const subjectId = nextExam.subject?._id || nextExam.subject;
  const subUnits = units.filter((u) => String(u.subject) === String(subjectId));
  const subTopics = topics.filter((t) => String(t.subject?._id || t.subject) === String(subjectId));

  // Build stepped ascent milestones (one step per unit, or 4 steps across topics if no units)
  const steps =
    subUnits.length > 0
      ? subUnits.map((u) => {
          const uTopics = subTopics.filter((t) => String(t.unit?._id || t.unit) === String(u._id));
          const doneCount = uTopics.filter((t) => t.status === 'studied' || t.status === 'revised').length;
          const pct = uTopics.length > 0 ? Math.round((doneCount / uTopics.length) * 100) : 0;
          return { id: u._id, label: u.title, pct, total: uTopics.length, done: doneCount };
        })
      : [];

  const score = readiness?.readinessScore ?? 0;
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (score / 100) * circumference;

  // Determine missing input and single highest-impact action when readiness is 0
  let zeroReason = '';
  let zeroAction = null;
  if (score === 0) {
    if (subTopics.length === 0) {
      zeroReason = 'No syllabus topics have been added for this subject yet.';
      zeroAction = { label: 'Add syllabus topics', to: `/app/subjects/${subjectId}` };
    } else if ((readiness?.inputs?.weightedCoverage || 0) === 0) {
      zeroReason = 'No topics are marked studied yet, and no mock tests have been logged.';
      zeroAction = { label: 'Mark studied topics', to: `/app/subjects/${subjectId}` };
    } else {
      zeroReason = 'No mock tests or revision sessions are completed yet.';
      zeroAction = { label: 'Log a mock test', to: '/app/tests' };
    }
  }

  return (
    <GlassSurface level="dense" className="p-6 stack-4 h-full flex flex-col justify-between">
      <div className="row-between items-start">
        <div className="stack-1">
          <div className="row-wrap">
            <Badge tone="accent">
              <span className={`sp-color-dot sp-color-dot--${nextExam.subject?.colorTag || 'teal'}`} />
              <span>{nextExam.subject?.name || 'Subject'}</span>
            </Badge>
            <Badge tone="warning">
              <Flag size={13} weight="duotone" aria-hidden="true" />
              <span className="mono">{formatCountdownDaysHours(nextExam.dateKey)}</span>
            </Badge>
          </div>
          <h2 className="text-xl font-serif" style={{ marginBottom: 0 }}>
            <Link to={`/app/exams/${nextExam._id}`} className="no-underline text-ink-strong hover:text-accent">
              {nextExam.title}
            </Link>
          </h2>
          <p className="text-xs text-muted mono" style={{ marginBottom: 0 }}>
            {nextExam.dateKey} at {nextExam.startTime} | Target {nextExam.targetMarks}/{nextExam.maxMarks} marks
          </p>
        </div>

        <div className="flex items-center gap-3">
          <svg width="92" height="92" viewBox="0 0 92 92" aria-label={`Readiness ${score} out of 100`}>
            <circle
              cx="46"
              cy="46"
              r={radius}
              fill="none"
              stroke="var(--border)"
              strokeWidth="8"
            />
            <circle
              cx="46"
              cy="46"
              r={radius}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 46 46)"
            />
            <text
              x="46"
              y="44"
              textAnchor="middle"
              className="mono"
              fill="var(--ink-strong)"
              fontSize="16"
              fontWeight="600"
            >
              {score}
            </text>
            <text
              x="46"
              y="58"
              textAnchor="middle"
              fill="var(--muted)"
              fontSize="10"
            >
              / 100
            </text>
          </svg>
        </div>
      </div>

      {/* Stepped ascent progress bar (one step per unit) */}
      <div className="stack-2">
        <div className="row-between text-xs">
          <span className="font-medium text-ink-strong">Stepped ascent by unit</span>
          <span className="text-muted mono">{subTopics.length} topics total</span>
        </div>
        {steps.length === 0 ? (
          <div className="subtle-panel text-xs text-muted">
            Add syllabus units to see unit-by-unit ascent steps.
          </div>
        ) : (
          <div
            className="grid gap-2"
            style={{ gridTemplateColumns: `repeat(${Math.min(6, steps.length)}, minmax(0, 1fr))` }}
          >
            {steps.map((step, idx) => (
              <div key={step.id} className="subtle-panel" style={{ padding: '8px 10px' }}>
                <div className="text-xs font-medium truncate" title={step.label}>
                  {idx + 1}. {step.label}
                </div>
                <div
                  className="mt-1.5 h-2 rounded-chip overflow-hidden"
                  style={{ backgroundColor: 'var(--border)' }}
                >
                  <div
                    className="h-full"
                    style={{ width: `${step.pct}%`, backgroundColor: 'var(--accent)' }}
                  />
                </div>
                <div className="text-[11px] text-muted mono mt-1">
                  {step.done}/{step.total} studied
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Four readiness factors or explicit 0-readiness guidance */}
      {score === 0 ? (
        <div className="subtle-panel row-between">
          <div className="text-xs">
            <strong>Readiness is 0/100:</strong> {zeroReason}
          </div>
          {zeroAction && (
            <Link to={zeroAction.to} className="sp-btn sp-btn--primary sp-btn--sm">
              {zeroAction.label}
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="subtle-panel">
            <div className="text-muted">Syllabus coverage</div>
            <div className="mono font-semibold">{readiness?.inputs?.weightedCoverage ?? 0}%</div>
          </div>
          <div className="subtle-panel">
            <div className="text-muted">Topic confidence</div>
            <div className="mono font-semibold">{readiness?.inputs?.weightedConfidence ?? 0}%</div>
          </div>
          <div className="subtle-panel">
            <div className="text-muted">Recent test scores</div>
            <div className="mono font-semibold">{readiness?.inputs?.recentTestPerformance ?? 0}%</div>
          </div>
          <div className="subtle-panel">
            <div className="text-muted">Revision completion</div>
            <div className="mono font-semibold">{readiness?.inputs?.revisionCompletion ?? 0}%</div>
          </div>
        </div>
      )}
    </GlassSurface>
  );
}
