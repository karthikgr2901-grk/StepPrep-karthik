import { Link } from 'react-router-dom';
import { Badge, Button, EmptyState, GlassSurface, SkeletonCard } from '../../components';

export function RevisionDueCard({ loading, error, onRetry, sessions = [], todayKey, tomorrowKey }) {
  if (loading) return <SkeletonCard lines={4} />;
  if (error) {
    return (
      <EmptyState
        title="Could not load revision queue"
        description={error}
        action={<Button onClick={onRetry}>Retry</Button>}
      />
    );
  }

  const dueItems = sessions
    .filter(
      (s) =>
        (s.type === 'revise' || s.type === 'final-revise') &&
        s.status === 'planned' &&
        (s.dateKey === todayKey || s.dateKey === tomorrowKey)
    )
    .slice(0, 5);

  return (
    <GlassSurface level="base" className="p-5 stack-3 h-full">
      <div className="row-between">
        <h2 style={{ marginBottom: 0 }}>Revision due</h2>
        <Link to="/app/revision" className="text-xs">
          Revision hub
        </Link>
      </div>

      {dueItems.length === 0 ? (
        <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
          No spaced revisions due today or tomorrow.
        </p>
      ) : (
        <ul className="divider-list text-xs">
          {dueItems.map((item) => (
            <li key={item._id} className="row-between">
              <div className="min-w-0">
                <div className="font-medium text-sm truncate">{item.topic?.title || 'Topic'}</div>
                <div className="text-muted mono">
                  {item.dateKey === todayKey ? 'Today' : 'Tomorrow'} {item.startTime} | {item.subject?.name}
                </div>
              </div>
              <Badge tone={item.type === 'final-revise' ? 'warning' : 'accent'}>
                {item.type}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </GlassSurface>
  );
}
