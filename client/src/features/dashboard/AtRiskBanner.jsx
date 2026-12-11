import { Link } from 'react-router-dom';
import { Badge, Button } from '../../components';

export function AtRiskBanner({
  atRiskReport = [],
  onDropNiceToKnow,
  onAcceptRisk,
  working = false,
}) {
  if (!atRiskReport || atRiskReport.length === 0) return null;

  const totalHoursShort = atRiskReport.reduce((sum, item) => sum + Number(item.hoursShort || 0), 0);

  return (
    <section
      className="sp-glass-amber rounded-card p-5 stack-3"
      role="alert"
      aria-label="At-risk topics overflow warning"
    >
      <div className="row-between">
        <div>
          <h2 style={{ marginBottom: 0 }}>At-risk study trail overflow</h2>
          <p className="text-xs text-muted" style={{ marginBottom: 0 }}>
            {atRiskReport.length} topic(s) exceed available hours before revision windows by{' '}
            <strong className="mono">{totalHoursShort.toFixed(1)} hours</strong>.
          </p>
        </div>
        <Badge tone="warning">Action needed</Badge>
      </div>

      <ul className="divider-list text-xs">
        {atRiskReport.slice(0, 4).map((item) => (
          <li key={item.topicId} className="row-between">
            <span>
              <strong>{item.topicTitle}</strong> ({item.subjectName}, {item.importance})
            </span>
            <span className="mono font-semibold">{item.hoursShort}h short</span>
          </li>
        ))}
      </ul>

      <div className="row-wrap">
        <Link to="/app/settings" className="sp-btn sp-btn--sm">
          Extend daily hours
        </Link>
        <Button size="sm" onClick={onDropNiceToKnow} loading={working}>
          Drop nice-to-know topics
        </Button>
        <Button size="sm" variant="ghost" onClick={onAcceptRisk}>
          Accept risk
        </Button>
      </div>
    </section>
  );
}
