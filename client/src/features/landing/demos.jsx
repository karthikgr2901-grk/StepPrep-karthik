import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Check, FileDoc, FilePdf, Notebook, Sparkle, UploadSimple } from '@phosphor-icons/react';
import { Badge } from '../../components';
import { PlanViewer } from '../planner/PlanViewer';
import { LiveCountdown } from '../dashboard/LiveCountdown';
import { SloganStrip } from '../dashboard/SloganStrip';
import { DEMO_FILES, DEMO_QUEUE, DEMO_TIMETABLE_ROWS, buildDemoPlan } from './demoData';
import './demos.css';

/** 1. Smart Plan: the real PlanViewer (read-only) on sample data, opened on the month calendar. */
export function DemoPlan() {
  const plan = useMemo(() => buildDemoPlan(), []);
  return (
    <div className="td-plan">
      <PlanViewer sessions={plan.sessions} exams={plan.exams} initialDate={plan.initialDate} initialView="calendar" readOnly />
    </div>
  );
}

/** 2. Exam Timetable: photo -> scan -> rows with real times -> "Imported". */
export function DemoTimetable({ reduced }) {
  const rows = DEMO_TIMETABLE_ROWS;
  const [n, setN] = useState(reduced ? rows.length : 0);
  const [scanning, setScanning] = useState(!reduced);
  const [done, setDone] = useState(Boolean(reduced));

  useEffect(() => {
    if (reduced) return undefined;
    const timers = [];
    timers.push(setTimeout(() => setScanning(false), 1300));
    rows.forEach((_, i) => timers.push(setTimeout(() => setN(i + 1), 1300 + i * 340)));
    timers.push(setTimeout(() => setDone(true), 1300 + rows.length * 340 + 300));
    return () => timers.forEach(clearTimeout);
  }, [reduced, rows]);

  return (
    <div className="td-tt">
      <div className="td-tt__photo" aria-hidden="true">
        <div className="td-tt__paper">
          <strong>CIE-II TIME TABLE</strong>
          <span>Fifth Semester</span>
          <div className="td-tt__lines">
            {Array.from({ length: 11 }).map((_, i) => (
              <i key={i} style={{ width: `${55 + ((i * 17) % 40)}%` }} />
            ))}
          </div>
          {scanning && <span className="td-tt__scan" />}
        </div>
        <span className="td-tt__cam">
          <UploadSimple size={14} aria-hidden="true" /> timetable.jpg
        </span>
      </div>
      <div className="td-tt__list" role="list" aria-label="Detected exams">
        <div className="td-tt__head">
          <strong>{scanning ? 'Reading your timetable…' : `Detected ${n} of ${rows.length} exams`}</strong>
          <Badge tone="accent">Real start and end times</Badge>
        </div>
        {rows.slice(0, n).map((r) => (
          <div key={r.code} className="td-tt__row" role="listitem">
            <span className="mono td-tt__code">{r.code}</span>
            <span className="td-tt__name">{r.name}</span>
            <span className="mono">{r.date}</span>
            <span className="mono td-tt__time">{r.time}</span>
            <span className="td-tt__src">From timetable</span>
          </div>
        ))}
        {done && (
          <div className="td-tt__done" role="status">
            <span className="td-tt__tick">
              <Check size={18} weight="bold" aria-hidden="true" />
            </span>
            Imported {rows.length} exams
          </div>
        )}
      </div>
    </div>
  );
}

/** 3. Dashboard: live countdown, today's queue, slogan, readiness. */
export function DemoDashboard() {
  const plan = useMemo(() => buildDemoPlan(), []);
  const exam = useMemo(
    () => ({
      _id: 'demo-exam',
      title: 'Calculus Final',
      dateKey: plan.examDateKey,
      startTime: '10:00',
      durationMin: 180,
      subject: { name: 'Calculus', colorTag: 'teal' },
    }),
    [plan.examDateKey]
  );
  const dateKey = format(new Date(), 'yyyy-MM-dd');
  return (
    <div className="td-dash">
      <div className="td-dash__ro">
        <LiveCountdown exams={[exam]} />
      </div>
      <div className="td-dash__grid">
        <section className="td-card">
          <h4>Today&rsquo;s queue</h4>
          <ul className="td-queue">
            {DEMO_QUEUE.map((q) => (
              <li key={q.title} className={q.done ? 'is-done' : ''}>
                <span className={`td-check ${q.done ? 'is-on' : ''}`} aria-hidden="true">
                  {q.done && <Check size={12} weight="bold" />}
                </span>
                <span className="mono td-queue__time">{q.time}</span>
                <span className="td-queue__title">{q.title}</span>
                <span className="text-xs text-muted">{q.subject}</span>
                <Badge tone={q.type === 'revise' ? 'accent' : 'neutral'}>{q.type}</Badge>
              </li>
            ))}
          </ul>
        </section>
        <section className="td-card td-ready">
          <h4>Readiness</h4>
          <div className="td-ring" role="img" aria-label="Readiness 72 percent">
            <svg viewBox="0 0 36 36" aria-hidden="true">
              <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--bg-subtle)" strokeWidth="3.4" />
              <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--accent)" strokeWidth="3.4" strokeLinecap="round" strokeDasharray="72 100" transform="rotate(-90 18 18)" />
            </svg>
            <strong>72%</strong>
          </div>
        </section>
      </div>
      <div className="td-dash__ro td-dash__slogan">
        <SloganStrip userId="demo" context="general" dateKey={dateKey} />
      </div>
    </div>
  );
}

const AI = [
  { name: 'ChatGPT', tone: '#10a37f' },
  { name: 'Gemini', tone: '#4b7bec' },
  { name: 'Claude', tone: '#d97757' },
  { name: 'Grok', tone: '#222a33' },
];

/** 4. Library and AI: files plus AI shortcut buttons. */
export function DemoLibrary() {
  return (
    <div className="td-lib">
      <div className="td-lib__files">
        {DEMO_FILES.map((f, i) => (
          <article key={f.name} className="td-file" style={{ '--i': i }}>
            <span className="td-file__icon" aria-hidden="true">
              {f.kind === 'pdf' ? <FilePdf size={30} weight="duotone" /> : f.kind === 'doc' ? <FileDoc size={30} weight="duotone" /> : <Notebook size={30} weight="duotone" />}
            </span>
            <div className="td-file__meta">
              <strong>{f.name}</strong>
              <span className="text-xs text-muted">{f.meta}</span>
            </div>
          </article>
        ))}
      </div>
      <div className="td-ask">
        <div className="td-ask__bar">
          <Sparkle size={16} weight="duotone" aria-hidden="true" />
          <span>Explain Laplace transforms in simple words…</span>
        </div>
        <div className="td-ask__apps">
          {AI.map((a) => (
            <span key={a.name} className="td-ai" style={{ '--tone': a.tone }}>
              <i aria-hidden="true">{a.name[0]}</i>
              {a.name}
            </span>
          ))}
        </div>
        <p className="text-xs text-muted" style={{ margin: 0 }}>
          Your question is copied and your assistant opens in a new tab.
        </p>
      </div>
    </div>
  );
}
