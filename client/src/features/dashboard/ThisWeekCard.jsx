import { useState } from 'react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button, EmptyState, GlassSurface, SkeletonCard, Table } from '../../components';

export function ThisWeekCard({ loading, error, onRetry, weeklyComparison = [] }) {
  const [asTable, setAsTable] = useState(false);

  if (loading) return <SkeletonCard lines={4} />;
  if (error) {
    return (
      <EmptyState
        title="Could not load weekly hours"
        description={error}
        action={<Button onClick={onRetry}>Retry</Button>}
      />
    );
  }

  const totalPlanned = weeklyComparison.reduce((s, r) => s + Number(r.plannedHours || 0), 0);
  const totalActual = weeklyComparison.reduce((s, r) => s + Number(r.actualHours || 0), 0);

  const rows = weeklyComparison.map((r, i) => ({
    id: `${r.week}-${r.subjectId}-${i}`,
    label: `${r.subjectName} (${r.week})`,
    plannedHours: r.plannedHours,
    actualHours: r.actualHours,
  }));

  return (
    <GlassSurface level="dense" className="p-5 stack-3 h-full">
      <div className="row-between">
        <h2 style={{ marginBottom: 0 }}>This week</h2>
        {rows.length > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setAsTable((v) => !v)}>
            {asTable ? 'Chart' : 'View as table'}
          </Button>
        )}
      </div>

      <p className="text-xs text-muted mono" style={{ marginBottom: 0 }}>
        Planned {totalPlanned.toFixed(1)}h vs actual {totalActual.toFixed(1)}h logged.
      </p>

      {rows.length === 0 ? (
        <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
          Generate a plan and complete sessions to compare planned vs actual hours.
        </p>
      ) : asTable ? (
        <Table
          columns={[
            { key: 'label', header: 'Subject' },
            { key: 'plannedHours', header: 'Planned', render: (r) => <span className="mono">{r.plannedHours}h</span> },
            { key: 'actualHours', header: 'Actual', render: (r) => <span className="mono">{r.actualHours}h</span> },
          ]}
          rows={rows}
          rowKey="id"
        />
      ) : (
        <div style={{ width: '100%', height: 150 }} aria-label="Planned versus actual study hours">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={rows}>
              <XAxis dataKey="label" hide />
              <YAxis width={28} tick={{ fontSize: 11, fill: 'var(--muted)' }} />
              <Tooltip />
              <Area
                type="monotone"
                dataKey="plannedHours"
                name="Planned (h)"
                stroke="var(--tag-slate)"
                fill="var(--accent-tint)"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="actualHours"
                name="Actual (h)"
                stroke="var(--accent)"
                fill="var(--success-tint)"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </GlassSurface>
  );
}
