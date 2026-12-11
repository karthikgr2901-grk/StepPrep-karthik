import { GlassSurface } from '../components';

export default function TermsPage() {
  return (
    <div className="container" style={{ maxWidth: '68ch', paddingTop: '32px', paddingBottom: '48px' }}>
      <GlassSurface level="dense" className="p-6 stack-4 rounded-panel">
        <h1>Terms of Service</h1>
        <p className="text-sm text-muted">
          Effective date: December 2026. StepPrep is provided free of charge as a student exam
          planning and study tracking application.
        </p>
        <h2>1. Acceptable use</h2>
        <p className="text-sm">
          You may use StepPrep to organize your personal exam timetable, syllabi, notes, flashcards,
          and mock test scores. Do not upload unlawful content or attempt to disrupt service
          availability.
        </p>
        <h2>2. Study estimates and readiness scores</h2>
        <p className="text-sm">
          Readiness scores and predicted exam score ranges are estimates computed from your logged
          syllabus coverage, confidence ratings, revision completion, and mock test history. They
          are study aids, not guarantees of exam outcomes.
        </p>
        <h2>3. Account control</h2>
        <p className="text-sm" style={{ marginBottom: 0 }}>
          You can export all your records as JSON or permanently delete your account and all
          associated data at any time from Settings.
        </p>
      </GlassSurface>
    </div>
  );
}
