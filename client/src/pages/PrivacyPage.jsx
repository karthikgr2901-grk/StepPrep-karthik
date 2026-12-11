import { GlassSurface } from '../components';

export default function PrivacyPage() {
  return (
    <div className="container" style={{ maxWidth: '68ch', paddingTop: '32px', paddingBottom: '48px' }}>
      <GlassSurface level="dense" className="p-6 stack-4 rounded-panel">
        <h1>Privacy Policy</h1>
        <p className="text-sm text-muted">
          Effective date: December 2026. This policy describes exactly what StepPrep stores in its
          database and cookies.
        </p>
        <h2>1. Data stored in MongoDB</h2>
        <ul className="stack-2 text-sm" style={{ paddingLeft: '20px' }}>
          <li>
            <strong>Account and preferences:</strong> your name, email address, bcrypt password hash,
            grade or course, study goal, weekly weekday availability, blackout dates, session and
            break lengths, theme, density, and notification preferences.
          </li>
          <li>
            <strong>Academic records:</strong> subjects, exams, exam-day checklists, syllabus units
            and topics, topic prerequisite links, study plans, and scheduled study sessions.
          </li>
          <li>
            <strong>Study materials and logs:</strong> Markdown notes and uploaded PDF or image
            attachments, flashcards with spaced-repetition intervals, mock and class test attempts,
            past-paper question logs, study duration logs, and in-app notifications.
          </li>
        </ul>
        <h2>2. Authentication cookies</h2>
        <p className="text-sm">
          StepPrep uses httpOnly authentication cookies (<code>sp_access</code> and <code>sp_refresh</code>)
          solely to maintain your signed-in session. No third-party advertising trackers are used.
        </p>
        <h2>3. Data export and deletion</h2>
        <p className="text-sm" style={{ marginBottom: 0 }}>
          You can download all stored records as a JSON file or permanently erase your account and
          all linked collections from the Settings page.
        </p>
      </GlassSurface>
    </div>
  );
}
