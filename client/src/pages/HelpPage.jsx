import { Link } from 'react-router-dom';
import { GlassSurface } from '../components';

export default function HelpPage() {
  return (
    <div className="container" style={{ maxWidth: '68ch', paddingTop: '32px', paddingBottom: '48px' }}>
      <GlassSurface level="dense" className="p-6 stack-4 rounded-panel">
        <h1>Help & Quick Guide</h1>
        <p className="text-sm text-muted">
          Common workflows for planning exams and managing revisions in StepPrep.
        </p>

        <h2>1. Importing a syllabus and setting prerequisites</h2>
        <p className="text-sm">
          Open any subject from the Exams page, click <strong>Import syllabus</strong>, and paste
          numbered or bulleted outlines or upload a PDF, TXT, or DOCX file. Review the parsed draft
          before saving. Use <strong>Prerequisites</strong> on any topic to require foundational
          topics first; StepPrep rejects cycles automatically.
        </p>

        <h2>2. Handling overflow and missed sessions</h2>
        <p className="text-sm">
          If required topic hours exceed available hours before your revision window, the Study Plan
          page shows an At-Risk Report with exact hours short. Missed sessions are detected and can
          be moved forward with one click via <strong>Reschedule missed sessions</strong>.
        </p>

        <h2>3. Exporting and backups</h2>
        <p className="text-sm">
          In Settings you can download your study schedule as an <code>.ics</code> calendar file,
          a printable <code>.pdf</code> plan, or a full <code>.json</code> export of your account.
        </p>

        <div className="row-wrap">
          <Link to="/overview" className="sp-btn sp-btn--primary">
            Project Overview & Rubric
          </Link>
          <Link to="/terms" className="sp-btn">
            Terms of Service
          </Link>
          <Link to="/privacy" className="sp-btn">
            Privacy Policy
          </Link>
        </div>
      </GlassSurface>
    </div>
  );
}
