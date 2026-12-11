import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { addDays, format } from 'date-fns';
import { GlassSurface } from '../components';
import { PlanViewer } from '../features/planner/PlanViewer';

export default function LandingPage() {
  const sampleData = useMemo(() => {
    const today = new Date();
    const day0 = format(today, 'yyyy-MM-dd');
    const day1 = format(addDays(today, 1), 'yyyy-MM-dd');
    const day2 = format(addDays(today, 2), 'yyyy-MM-dd');
    const day3 = format(addDays(today, 3), 'yyyy-MM-dd');
    const day4 = format(addDays(today, 4), 'yyyy-MM-dd');

    return {
      initialDate: day0,
      sessions: [
        {
          _id: 'demo-1',
          dateKey: day0,
          startTime: '17:00',
          durationMin: 50,
          type: 'learn',
          status: 'done',
          topic: { title: 'Limits & Continuity (Prerequisite)' },
          subject: { name: 'Calculus' },
          notes: 'Completed foundation block',
        },
        {
          _id: 'demo-2',
          dateKey: day0,
          startTime: '18:00',
          durationMin: 50,
          type: 'learn',
          status: 'planned',
          topic: { title: 'Asymptotic Analysis' },
          subject: { name: 'Algorithms' },
          notes: 'Interleaved second subject',
        },
        {
          _id: 'demo-3',
          dateKey: day1,
          startTime: '17:00',
          durationMin: 50,
          type: 'learn',
          status: 'planned',
          topic: { title: 'Differentiation Rules (Unlocked)' },
          subject: { name: 'Calculus' },
          notes: 'Scheduled only after Limits',
        },
        {
          _id: 'demo-4',
          dateKey: day2,
          startTime: '17:00',
          durationMin: 30,
          type: 'revise',
          status: 'planned',
          topic: { title: 'Limits & Continuity' },
          subject: { name: 'Calculus' },
          notes: 'Spaced revision (+1d/+3d)',
        },
        {
          _id: 'demo-5',
          dateKey: day3,
          startTime: '17:00',
          durationMin: 50,
          type: 'learn',
          status: 'planned',
          topic: { title: 'Graph BFS & Topological Sort' },
          subject: { name: 'Algorithms' },
          notes: 'Depends on Asymptotic Analysis',
        },
        {
          _id: 'demo-6',
          dateKey: day4,
          startTime: '17:00',
          durationMin: 30,
          type: 'final-revise',
          status: 'planned',
          topic: { title: 'Differentiation Rules' },
          subject: { name: 'Calculus' },
          notes: 'Light revision only. Review exam-day checklist.',
        },
      ],
    };
  }, []);

  return (
    <div className="container stack-8" style={{ paddingTop: '48px', paddingBottom: '48px' }}>
      <section className="stack-4" style={{ maxWidth: '760px' }}>
        <h1>Plan every exam around prerequisites, daily hours, and a reserved revision window.</h1>
        <p className="text-muted">
          StepPrep turns your exam dates, syllabus topics, and topic dependencies into a
          day-by-day study schedule that never places advanced topics before basics, reserves final
          days for revision, and tracks mock test readiness.
        </p>
        <div className="row-wrap">
          <Link to="/register" className="sp-btn sp-btn--primary sp-btn--lg">
            Create account
          </Link>
          <Link to="/login" className="sp-btn sp-btn--lg">
            Log in
          </Link>
          <Link to="/overview" className="sp-btn sp-btn--ghost sp-btn--lg">
            Project Overview
          </Link>
        </div>
      </section>

      <GlassSurface level="base" className="p-6 stack-4 rounded-panel">
        <div className="row-between">
          <div>
            <h2 style={{ marginBottom: 0 }}>Interactive sample study plan</h2>
            <p className="text-xs text-muted" style={{ marginBottom: 0 }}>
              Rendered by the planner component using read-only sample data. Switch between Week,
              Calendar, and Agenda views.
            </p>
          </div>
          <span className="text-xs text-muted mono">READ-ONLY DEMO</span>
        </div>
        <PlanViewer
          sessions={sampleData.sessions}
          initialDate={sampleData.initialDate}
          readOnly
        />
      </GlassSurface>

      <GlassSurface level="dense" className="p-6 stack-4 rounded-card">
        <h2>How it works</h2>
        <ol className="stack-2 text-sm" style={{ paddingLeft: '20px', marginBottom: 0 }}>
          <li>Add your subjects, exam dates, target marks, and weekly study hours.</li>
          <li>Enter or import your syllabus from pasted text, PDF, TXT, or DOCX files.</li>
          <li>Mark topics you have already studied and define prerequisite dependencies.</li>
          <li>Generate a deterministic schedule that respects prerequisites and reserves revision days.</li>
          <li>Study from the Today view with the focus timer and attached Markdown notes.</li>
          <li>Review spaced flashcards and the last-24-hours high-yield sheet before each exam.</li>
          <li>Log mock test and past-paper scores to track weak topics and exam readiness.</li>
          <li>Reschedule missed sessions automatically or inspect at-risk overflow warnings.</li>
        </ol>
      </GlassSurface>
    </div>
  );
}
