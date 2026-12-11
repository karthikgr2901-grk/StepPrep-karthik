import { Link } from 'react-router-dom';
import { Badge, Button, EmptyState, GlassSurface, SkeletonCard } from '../../components';

export function WeakTopicsCard({
  loading,
  error,
  onRetry,
  weakAreas = [],
  onAddExtraRevision,
  adding = false,
}) {
  if (loading) return <SkeletonCard lines={4} />;
  if (error) {
    return (
      <EmptyState
        title="Could not load weak topics"
        description={error}
        action={<Button onClick={onRetry}>Retry</Button>}
      />
    );
  }

  const topFive = weakAreas.slice(0, 5);

  return (
    <GlassSurface level="dense" className="p-5 stack-3 h-full flex flex-col justify-between">
      <div className="row-between">
        <h2 style={{ marginBottom: 0 }}>Weak topics</h2>
        <Link to="/app/analytics" className="text-xs">
          Analytics
        </Link>
      </div>

      {topFive.length === 0 ? (
        <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
          Log mock tests or topic confidence ratings to surface weak areas.
        </p>
      ) : (
        <>
          <ul className="divider-list text-xs">
            {topFive.map((w) => (
              <li key={w.topicId} className="row-between">
                <div className="min-w-0">
                  <div className="font-medium text-sm truncate">{w.title}</div>
                  <div className="text-muted">{w.subjectName}</div>
                </div>
                <div className="row shrink-0 mono">
                  <span>{w.accuracyPct}%</span>
                  <Badge tone={w.label === 'weak' ? 'danger' : 'warning'}>
                    {w.confidence}/5
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
          <Button
            size="sm"
            variant="primary"
            loading={adding}
            onClick={() => onAddExtraRevision(topFive.map((w) => w.topicId))}
          >
            Add extra revision
          </Button>
        </>
      )}
    </GlassSurface>
  );
}
