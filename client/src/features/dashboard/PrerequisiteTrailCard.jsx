import { Link } from 'react-router-dom';
import { Badge, Button, EmptyState, GlassSurface, SkeletonCard } from '../../components';

export function PrerequisiteTrailCard({ loading, error, onRetry, topics = [], sessions = [] }) {
  if (loading) return <SkeletonCard lines={4} />;
  if (error) {
    return (
      <EmptyState
        title="Could not load prerequisite trail"
        description={error}
        action={<Button onClick={onRetry}>Retry</Button>}
      />
    );
  }

  const topicMap = new Map(topics.map((t) => [t._id, t]));

  // Order topics by plan session order first, then fallback to topic order
  const orderedIds = [];
  const seen = new Set();
  for (const s of sessions) {
    const tid = s.topic?._id || s.topic;
    if (tid && !seen.has(tid) && topicMap.has(tid)) {
      seen.add(tid);
      orderedIds.push(tid);
    }
  }
  for (const t of topics) {
    if (!seen.has(t._id)) {
      seen.add(t._id);
      orderedIds.push(t._id);
    }
  }

  const trailTopics = orderedIds.slice(0, 6).map((id) => {
    const t = topicMap.get(id);
    const prereqs = (t.prerequisites || []).map((pid) => topicMap.get(pid)).filter(Boolean);
    const isDone = t.status === 'studied' || t.status === 'revised';
    const allPrereqsDone = prereqs.every((p) => p.status === 'studied' || p.status === 'revised');
    const state = isDone ? 'done' : allPrereqsDone ? 'ready' : 'locked';
    return { ...t, prereqTitles: prereqs.map((p) => p.title), state };
  });

  return (
    <GlassSurface level="base" className="p-5 stack-4 h-full">
      <div className="row-between">
        <div>
          <h2 style={{ marginBottom: 0 }}>Prerequisite trail</h2>
          <p className="text-xs text-muted" style={{ marginBottom: 0 }}>
            Next waypoints along your study order. Foundational topics unlock dependent steps.
          </p>
        </div>
        <Link to="/app/plan" className="text-xs">
          Full plan
        </Link>
      </div>

      {trailTopics.length === 0 ? (
        <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
          Add syllabus topics and prerequisites to see your connected study trail.
        </p>
      ) : (
        <div className="relative">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {trailTopics.map((wp, idx) => {
              const tone =
                wp.state === 'done' ? 'success' : wp.state === 'ready' ? 'accent' : 'warning';
              return (
                <div key={wp._id} className="subtle-panel stack-2 relative">
                  <div className="row-between">
                    <span className="mono text-xs text-muted">Step {idx + 1}</span>
                    <Badge tone={tone}>{wp.state}</Badge>
                  </div>
                  <Link
                    to={`/app/subjects/${wp.subject?._id || wp.subject}`}
                    className="text-sm font-semibold text-ink-strong no-underline hover:underline"
                  >
                    {wp.title}
                  </Link>
                  <div className="text-xs text-muted">
                    {wp.prereqTitles.length > 0
                      ? `Unlocks after: ${wp.prereqTitles.join(', ')}`
                      : 'Root waypoint (no prerequisites)'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </GlassSurface>
  );
}
