import { useMemo } from 'react';
import { addDays, format, subDays } from 'date-fns';
import { Button, EmptyState, GlassSurface, SkeletonCard } from '../../components';

export function ConsistencyCard({ loading, error, onRetry, heatmap = [], streakDays = 0 }) {
  const cells = useMemo(() => {
    const map = new Map(heatmap.map((h) => [h.dateKey, h]));
    const start = subDays(new Date(), 83); // 12 weeks = 84 days
    return Array.from({ length: 84 }).map((_, idx) => {
      const d = addDays(start, idx);
      const dk = format(d, 'yyyy-MM-dd');
      const entry = map.get(dk);
      return { dateKey: dk, minutes: entry?.minutes || 0 };
    });
  }, [heatmap]);

  if (loading) return <SkeletonCard lines={4} />;
  if (error) {
    return (
      <EmptyState
        title="Could not load study consistency"
        description={error}
        action={<Button onClick={onRetry}>Retry</Button>}
      />
    );
  }

  return (
    <GlassSurface level="base" className="p-5 stack-3 h-full flex flex-col justify-between">
      <div className="row-between">
        <h2 style={{ marginBottom: 0 }}>Consistency (12 weeks)</h2>
        <span className="mono text-sm font-semibold text-accent">
          {streakDays} day streak
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
          gap: '4px',
        }}
        aria-label="12-week study consistency heatmap"
      >
        {cells.map((cell) => {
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
                height: '16px',
                backgroundColor: bg,
                border: '1px solid var(--border)',
                borderRadius: '3px',
              }}
            />
          );
        })}
      </div>

      <p className="text-xs text-muted" style={{ marginBottom: 0 }}>
        {heatmap.length === 0
          ? 'Complete a study session in Today to start logging daily study blocks.'
          : `${heatmap.length} active study day(s) recorded.`}
      </p>
    </GlassSurface>
  );
}
