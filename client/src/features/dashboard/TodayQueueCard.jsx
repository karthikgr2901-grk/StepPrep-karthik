import { Link } from 'react-router-dom';
import { Badge, Button, EmptyState, GlassSurface, SkeletonCard } from '../../components';

export function TodayQueueCard({
  loading,
  error,
  onRetry,
  sessions = [],
  onStartSession,
  onGeneratePlan,
  generating = false,
}) {
  if (loading) return <SkeletonCard lines={4} />;
  if (error) {
    return (
      <EmptyState
        title="Could not load today's queue"
        description={error}
        action={<Button onClick={onRetry}>Retry</Button>}
      />
    );
  }

  return (
    <GlassSurface level="base" className="p-5 stack-3 h-full flex flex-col justify-between">
      <div className="row-between">
        <h2 style={{ marginBottom: 0 }}>Today's queue</h2>
        <Link to="/app/today" className="text-xs">
          Full view
        </Link>
      </div>

      {sessions.length === 0 ? (
        <div className="subtle-panel stack-3">
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            No study sessions scheduled for today.
          </p>
          <div className="row-wrap">
            <Button size="sm" variant="primary" loading={generating} onClick={onGeneratePlan}>
              Generate plan
            </Button>
            <Link to="/app/plan" className="sp-btn sp-btn--sm">
              Open planner
            </Link>
          </div>
        </div>
      ) : (
        <ul className="divider-list text-sm">
          {sessions.slice(0, 4).map((s) => (
            <li key={s._id} className="row-between">
              <div className="min-w-0">
                <div className="font-medium truncate">{s.topic?.title || 'Study topic'}</div>
                <div className="text-xs text-muted mono">
                  {s.startTime} | {s.durationMin}m | {s.subject?.name}
                </div>
              </div>
              {s.status === 'planned' ? (
                <Button size="sm" variant="primary" onClick={() => onStartSession(s)}>
                  Start
                </Button>
              ) : (
                <Badge tone={s.status === 'done' ? 'success' : 'warning'}>{s.status}</Badge>
              )}
            </li>
          ))}
        </ul>
      )}
    </GlassSurface>
  );
}
