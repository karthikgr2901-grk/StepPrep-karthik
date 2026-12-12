import { Suspense, lazy, useEffect, useState } from 'react';
import { ArrowDown } from '@phosphor-icons/react';
import { Button, GlassSurface } from '../components';
import './LandingPage.css';

// The notebook and tablet (3D CSS, demo screens, planner) load after the hero has painted.
const StoryStage = lazy(() => import('../features/landing/StoryStage'));

function StoryPlaceholder() {
  return <div className="landing-story__ph" aria-hidden="true" />;
}

export default function LandingPage() {
  const [loadStory, setLoadStory] = useState(false);

  useEffect(() => {
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 120));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const id = idle(() => setLoadStory(true), { timeout: 800 });
    return () => cancel(id);
  }, []);

  const startPlanning = () => {
    setLoadStory(true);
    window.__spStartStory = true;
    document.getElementById('story')?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'center',
    });
    window.dispatchEvent(new CustomEvent('sp:start-story'));
    setTimeout(() => {
      window.__spStartStory = false;
    }, 2500);
  };

  return (
    <div className="container stack-8 landing" style={{ paddingTop: '48px', paddingBottom: '48px' }}>
      <section className="stack-4 landing__hero">
        <h1>Plan every exam around prerequisites, daily hours, and a reserved revision window.</h1>
        <p className="text-muted">
          StepPrep turns your exam dates, syllabus topics, and topic dependencies into a day-by-day study schedule
          that never places advanced topics before basics, reserves final days for revision, and tracks mock test
          readiness.
        </p>
        <div className="row-wrap">
          <Button variant="primary" size="lg" onClick={startPlanning}>
            Start planning <ArrowDown size={18} weight="bold" aria-hidden="true" />
          </Button>
        </div>
      </section>

      <div className="landing-story">
        {loadStory ? (
          <Suspense fallback={<StoryPlaceholder />}>
            <StoryStage />
          </Suspense>
        ) : (
          <StoryPlaceholder />
        )}
      </div>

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
