import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowClockwise,
  CalendarCheck,
  CheckCircle,
  ClockCountdown,
  Fire,
  Flag,
  Timer,
  Warning,
  Target,
  ListChecks,
  Medal,
} from '@phosphor-icons/react';
import {
  Badge,
  Button,
  DropdownContent,
  DropdownItem,
  DropdownRoot,
  DropdownTrigger,
  EmptyState,
  GlassSurface,
  Modal,
  SkeletonCard,
  TiltCard,
} from '../../components';
import './dashboard.css';

/* ================= Today's queue ================= */
export function TodayQueue({ loading, error, onRetry, sessions = [], onStartSession, onGeneratePlan, generating }) {
  if (loading) return <SkeletonCard lines={4} />;
  if (error) {
    return <EmptyState title="Could not load today's queue" description={error} action={<Button onClick={onRetry}>Retry</Button>} />;
  }
  const ordered = [...sessions].sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)));
  const done = ordered.filter((s) => s.status === 'done').length;
  const pct = ordered.length ? Math.round((done / ordered.length) * 100) : 0;

  return (
    <GlassSurface level="base" className="dash-panel">
      <div className="row-between">
        <h3 style={{ marginBottom: 0 }}>Today’s queue</h3>
        <Link to="/app/today" className="text-xs">
          Full view
        </Link>
      </div>

      {ordered.length === 0 ? (
        <div className="subtle-panel stack-3">
          <p className="text-sm" style={{ marginBottom: 0 }}>
            A clear day. Use it to get ahead, or enjoy the break. You have earned it.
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
        <>
          <div>
            <div className="row-between text-xs text-muted" style={{ marginBottom: 6 }}>
              <span>
                {done} of {ordered.length} done
              </span>
              <span>{pct}%</span>
            </div>
            <div className="dash-progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Today's progress">
              <span style={{ width: `${pct}%` }} />
            </div>
          </div>
          <ul className="stack-2" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {ordered.map((s) => {
              const isDone = s.status === 'done';
              const open = () => (s.status === 'planned' ? onStartSession(s) : undefined);
              return (
                <li key={s._id}>
                  <TiltCard
                    level="clear"
                    maxTilt={5}
                    className={`q-item ${isDone ? 'q-item--done' : ''}`}
                    onClick={open}
                    aria-label={`${s.topic?.title || 'Study topic'} at ${s.startTime}`}
                  >
                    <div className="q-item__main">
                      {isDone ? (
                        <CheckCircle size={22} weight="fill" color="var(--success)" aria-label="Completed" />
                      ) : (
                        <span className={`sp-color-dot sp-color-dot--${s.subject?.colorTag || 'teal'}`} aria-hidden="true" />
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div className="font-medium" style={{ overflowWrap: 'anywhere', textDecoration: isDone ? 'line-through' : 'none' }}>
                          {s.topic?.title || 'Study topic'}
                        </div>
                        <div className="text-xs text-muted mono">
                          {s.startTime} · {s.durationMin} min · {s.subject?.name}
                        </div>
                      </div>
                    </div>
                    {s.status === 'planned' ? (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={(e) => {
                          e.stopPropagation();
                          onStartSession(s);
                        }}
                      >
                        Start
                      </Button>
                    ) : (
                      !isDone && <Badge tone="warning">{s.status}</Badge>
                    )}
                  </TiltCard>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </GlassSurface>
  );
}

/* ================= Reminders ================= */
const KIND_ICON = {
  exam: Flag,
  revision: ArrowClockwise,
  overdue: Warning,
  deadline: CalendarCheck,
};

function ReminderRow({ r, onOpen }) {
  const Icon = KIND_ICON[r.kind] || ClockCountdown;
  return (
    <TiltCard
      as={Link}
      to={r.link}
      level="clear"
      maxTilt={5}
      className={`r-item r-item--${r.priority} ${r.unread ? '' : 'r-item--read'}`}
      onClick={() => onOpen(r.id)}
    >
      {r.unread && <span className="r-dot" aria-label="Unread" />}
      <Icon size={20} weight="duotone" aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
      <div style={{ minWidth: 0 }}>
        <div className="r-item__title">{r.title}</div>
        <div className="text-xs text-muted">{r.detail}</div>
      </div>
    </TiltCard>
  );
}

export function RemindersPanel({ reminders, loaded, error, unreadCount, onRead, onRetry }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? reminders : reminders.slice(0, 5);

  return (
    <GlassSurface level="base" className="dash-panel">
      <div className="row-between">
        <h3 style={{ marginBottom: 0 }}>
          Reminders and important info {unreadCount > 0 && <Badge tone="warning">{unreadCount} new</Badge>}
        </h3>
        <Link to="/app/settings" className="text-xs">
          View all
        </Link>
      </div>
      {!loaded ? (
        <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
          Loading reminders…
        </p>
      ) : error && reminders.length === 0 ? (
        <div className="subtle-panel stack-2">
          <p className="text-sm text-danger" style={{ marginBottom: 0 }}>
            {error}
          </p>
          <Button size="sm" onClick={onRetry}>
            Retry
          </Button>
        </div>
      ) : reminders.length === 0 ? (
        <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
          You are all caught up. Nothing is due soon.
        </p>
      ) : (
        <>
          <div className="stack-2" role="list">
            {shown.map((r) => (
              <div role="listitem" key={r.id}>
                <ReminderRow r={r} onOpen={onRead} />
              </div>
            ))}
          </div>
          {reminders.length > 5 && (
            <Button size="sm" variant="ghost" onClick={() => setExpanded((v) => !v)}>
              {expanded ? 'Show less' : `Show more (${reminders.length - 5})`}
            </Button>
          )}
        </>
      )}
    </GlassSurface>
  );
}

/* ================= Quick stats ================= */
export function QuickStats({ loading, streakDays, hoursStudied, hoursTarget, topicsDone, topicsTotal, avgScore }) {
  if (loading) return <SkeletonCard lines={4} />;
  const tiles = [
    { to: '/app/analytics', icon: Fire, value: `${streakDays} day${streakDays === 1 ? '' : 's'}`, label: 'Study streak' },
    {
      to: '/app/analytics',
      icon: Timer,
      value: `${hoursStudied.toFixed(1)} / ${hoursTarget.toFixed(0)} h`,
      label: 'This week vs target',
    },
    { to: '/app/analytics', icon: ListChecks, value: `${topicsDone} / ${topicsTotal}`, label: 'Topics completed' },
    { to: '/app/tests', icon: Medal, value: avgScore === null ? 'No tests yet' : `${avgScore}%`, label: 'Avg mock test score' },
  ];
  return (
    <GlassSurface level="base" className="dash-panel">
      <h3 style={{ marginBottom: 0 }}>Quick stats</h3>
      <div className="stat-grid">
        {tiles.map((t) => {
          const Icon = t.icon;
          return (
            <TiltCard key={t.label} as={Link} to={t.to} level="clear" maxTilt={7} className="stat-tile" aria-label={`${t.label}: ${t.value}`}>
              <Icon size={20} weight="duotone" color="var(--accent)" aria-hidden="true" />
              <span className="stat-tile__value" style={{ fontSize: t.value.length > 9 ? 16 : undefined }}>
                {t.value}
              </span>
              <span className="stat-tile__label">{t.label}</span>
            </TiltCard>
          );
        })}
      </div>
    </GlassSurface>
  );
}

/* ================= Exam readiness ================= */
function Ring({ score, size = 64 }) {
  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  return (
    <svg className="rd-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Readiness ${score} out of 100`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth="6" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c - (Math.min(100, score) / 100) * c}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="54%" textAnchor="middle" fontSize="15" fontWeight="600" fill="var(--ink-strong)">
        {score}
      </text>
    </svg>
  );
}

export function ExamReadiness({ loading, exams, readinessList, topics, units }) {
  const [openId, setOpenId] = useState('');
  if (loading) return <SkeletonCard lines={3} />;
  if (exams.length === 0) {
    return (
      <GlassSurface level="base" className="dash-panel">
        <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
          No upcoming exams yet. <Link to="/app/exams">Add an exam</Link> to see its readiness here.
        </p>
      </GlassSurface>
    );
  }

  const open = exams.find((e) => e._id === openId);
  let steps = [];
  if (open) {
    const sid = String(open.subject?._id || open.subject);
    const subTopics = topics.filter((t) => String(t.subject?._id || t.subject) === sid);
    steps = units
      .filter((u) => String(u.subject) === sid)
      .map((u) => {
        const ut = subTopics.filter((t) => String(t.unit?._id || t.unit) === String(u._id));
        const doneN = ut.filter((t) => t.status === 'studied' || t.status === 'revised').length;
        return { id: u._id, label: u.title, done: doneN, total: ut.length, pct: ut.length ? Math.round((doneN / ut.length) * 100) : 0 };
      });
  }

  return (
    <div className="stack-3">
      <div className="rd-scroll" role="list" aria-label="Upcoming exams">
        {exams.slice(0, 10).map((e) => {
          const sid = String(e.subject?._id || e.subject);
          const rd = readinessList.find((r) => r.examId === e._id);
          const subTopics = topics.filter((t) => String(t.subject?._id || t.subject) === sid);
          const studied = subTopics.filter((t) => t.status === 'studied' || t.status === 'revised').length;
          const isOpen = openId === e._id;
          return (
            <div role="listitem" key={e._id}>
              <TiltCard
                level="base"
                className={`rd-card ${isOpen ? 'rd-card--open' : ''}`}
                onClick={() => setOpenId(isOpen ? '' : e._id)}
                aria-expanded={isOpen}
                aria-label={`${e.title} readiness. ${isOpen ? 'Hide' : 'Show'} unit progress`}
              >
                <div style={{ minWidth: 0 }}>
                  <div className="text-xs row" style={{ gap: 6 }}>
                    <span className={`sp-color-dot sp-color-dot--${e.subject?.colorTag || 'teal'}`} />
                    <span className="text-muted">{e.subject?.name}</span>
                  </div>
                  <div className="font-semibold" style={{ overflowWrap: 'anywhere' }}>
                    {e.title}
                  </div>
                  <div className="text-xs text-muted mono">
                    {e.dateKey} · {e.daysLeft === 0 ? 'today' : `${e.daysLeft} d`}
                  </div>
                </div>
                <Ring score={rd?.readinessScore ?? 0} />
                <div className="text-xs text-muted" style={{ gridColumn: '1 / -1' }}>
                  {studied} of {subTopics.length} topics studied
                </div>
                <Link
                  to="/app/plan"
                  className="sp-btn sp-btn--sm"
                  style={{ gridColumn: '1 / -1' }}
                  onClick={(ev) => ev.stopPropagation()}
                >
                  Open plan
                </Link>
              </TiltCard>
            </div>
          );
        })}
      </div>

      {open && (
        <GlassSurface level="dense" className="dash-panel" aria-live="polite">
          <div className="row-between">
            <strong>Stepped ascent: {open.title}</strong>
            <Button size="sm" variant="ghost" onClick={() => setOpenId('')}>
              Collapse
            </Button>
          </div>
          {steps.length === 0 ? (
            <p className="text-xs text-muted" style={{ marginBottom: 0 }}>
              Add syllabus units to see unit-by-unit progress.
            </p>
          ) : (
            <div className="rd-units">
              {steps.map((s, i) => (
                <div key={s.id} className="rd-unit-row">
                  <span style={{ overflowWrap: 'anywhere' }}>
                    {i + 1}. {s.label}
                  </span>
                  <div className="dash-progress" role="progressbar" aria-valuenow={s.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${s.label} progress`}>
                    <span style={{ width: `${s.pct}%` }} />
                  </div>
                  <span className="mono text-muted">
                    {s.done}/{s.total}
                  </span>
                </div>
              ))}
            </div>
          )}
        </GlassSurface>
      )}
    </div>
  );
}

/* ================= At-risk alert (compact, dismissible) ================= */
export function AtRiskStrip({ report = [], onDropNiceToKnow, onDismiss, working }) {
  const [listOpen, setListOpen] = useState(false);
  if (!report.length) return null;
  const totalShort = report.reduce((s, i) => s + Number(i.hoursShort || 0), 0);

  return (
    <>
      <div className="risk-strip" role="alert">
        <span className="row text-sm">
          <Target size={20} weight="duotone" aria-hidden="true" />
          <span>
            <strong>
              {report.length} topic{report.length === 1 ? '' : 's'}
            </strong>{' '}
            need more time before revision.
          </span>
        </span>
        <span className="row-wrap">
          <DropdownRoot>
            <DropdownTrigger asChild>
              <Button size="sm" variant="primary" loading={working}>
                Fix this
              </Button>
            </DropdownTrigger>
            <DropdownContent>
              <DropdownItem asChild>
                <Link to="/app/settings" className="no-underline text-ink-strong block w-full">
                  Extend daily hours
                </Link>
              </DropdownItem>
              <DropdownItem onSelect={onDropNiceToKnow}>Drop nice-to-know topics</DropdownItem>
              <DropdownItem onSelect={onDismiss}>Accept risk</DropdownItem>
            </DropdownContent>
          </DropdownRoot>
          <Button size="sm" onClick={() => setListOpen(true)}>
            View topics
          </Button>
          <Button size="sm" variant="ghost" onClick={onDismiss} aria-label="Dismiss at-risk alert">
            Dismiss
          </Button>
        </span>
      </div>

      <Modal isOpen={listOpen} onClose={() => setListOpen(false)} title="Topics that need more time" wide>
        <p className="text-sm text-muted">
          Together these are about <strong className="mono">{totalShort.toFixed(1)} hours</strong> short before revision windows begin.
        </p>
        <ul className="divider-list text-sm">
          {report.map((item) => (
            <li key={item.topicId} className="row-between">
              <span>
                <strong>{item.topicTitle}</strong> ({item.subjectName}, {item.importance})
              </span>
              <span className="mono font-semibold">{item.hoursShort}h short</span>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}
