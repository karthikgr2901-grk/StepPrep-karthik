import { Link } from 'react-router-dom';
import { Badge, Button, EmptyState, GlassSurface, SkeletonCard } from '../../components';

export function RecentNotesCard({ loading, error, onRetry, notes = [] }) {
  if (loading) return <SkeletonCard lines={4} />;
  if (error) {
    return (
      <EmptyState
        title="Could not load notes"
        description={error}
        action={<Button onClick={onRetry}>Retry</Button>}
      />
    );
  }

  return (
    <GlassSurface level="dense" className="p-5 stack-3 h-full">
      <div className="row-between">
        <h2 style={{ marginBottom: 0 }}>Recent notes</h2>
        <Link to="/app/notes" className="text-xs">
          All notes
        </Link>
      </div>

      {notes.length === 0 ? (
        <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
          No notes created yet. <Link to="/app/notes">Write your first note</Link>.
        </p>
      ) : (
        <ul className="divider-list text-sm">
          {notes.slice(0, 4).map((note) => (
            <li key={note._id} className="row-between">
              <div className="min-w-0">
                <Link to={`/app/notes/${note._id}`} className="font-medium truncate block">
                  {note.title}
                </Link>
                <div className="text-xs text-muted">
                  {note.subject?.name}
                  {note.topic?.title ? ` / ${note.topic.title}` : ''}
                </div>
              </div>
              {note.pinned && <Badge tone="accent">Pinned</Badge>}
            </li>
          ))}
        </ul>
      )}
    </GlassSurface>
  );
}

export function UpcomingExamsCard({ loading, error, onRetry, exams = [], readinessList = [] }) {
  if (loading) return <SkeletonCard lines={4} />;
  if (error) {
    return (
      <EmptyState
        title="Could not load exams"
        description={error}
        action={<Button onClick={onRetry}>Retry</Button>}
      />
    );
  }

  return (
    <GlassSurface level="dense" className="p-5 stack-3 h-full">
      <div className="row-between">
        <h2 style={{ marginBottom: 0 }}>Upcoming exams</h2>
        <Link to="/app/exams" className="text-xs">
          Timetable
        </Link>
      </div>

      {exams.length === 0 ? (
        <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
          No exams scheduled yet. <Link to="/app/exams">Add an exam</Link>.
        </p>
      ) : (
        <ul className="divider-list text-sm">
          {exams.slice(0, 4).map((ex) => {
            const rd = readinessList.find((r) => r.examId === ex._id);
            return (
              <li key={ex._id} className="row-between">
                <div className="min-w-0">
                  <Link to={`/app/exams/${ex._id}`} className="font-medium truncate block">
                    {ex.title}
                  </Link>
                  <div className="text-xs text-muted mono">
                    {ex.dateKey} | {ex.daysLeft >= 0 ? `${ex.daysLeft}d left` : 'Past'}
                  </div>
                </div>
                {rd && (
                  <Badge tone={rd.readinessScore >= 75 ? 'success' : 'accent'}>
                    <span className="mono">{rd.readinessScore}/100</span>
                  </Badge>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </GlassSurface>
  );
}
