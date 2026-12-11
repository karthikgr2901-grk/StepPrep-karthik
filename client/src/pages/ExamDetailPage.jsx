import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Flag } from '@phosphor-icons/react';
import { Badge, Button, EmptyState, GlassSurface, Input, SkeletonLines, useToast } from '../components';
import { examsApi } from '../api/examsApi';
import { analyticsApi } from '../api/analyticsApi';
import { syllabusApi } from '../api/syllabusApi';

export default function ExamDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exam, setExam] = useState(null);
  const [readiness, setReadiness] = useState(null);
  const [linkedTopics, setLinkedTopics] = useState([]);
  const [newItemText, setNewItemText] = useState('');
  const [savingChecklist, setSavingChecklist] = useState(false);

  const loadExam = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await examsApi.get(id);
      const ex = data.exam;
      setExam(ex);

      const subjectId = ex.subject?._id || ex.subject;
      const [rdRes, topRes] = await Promise.all([
        analyticsApi.readiness().catch(() => ({ exams: [] })),
        syllabusApi.listTopics({ subject: subjectId, limit: 100 }).catch(() => ({ topics: [] })),
      ]);
      setReadiness((rdRes.exams || []).find((r) => r.examId === ex._id) || null);
      setLinkedTopics(topRes.topics || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadExam();
  }, [loadExam]);

  const saveChecklist = async (nextChecklist) => {
    setSavingChecklist(true);
    try {
      const clean = nextChecklist.map((item) => ({
        text: item.text,
        done: Boolean(item.done),
      }));
      const data = await examsApi.update(exam._id, { checklist: clean });
      setExam(data.exam);
      toast.success('Exam checklist saved');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingChecklist(false);
    }
  };

  const handleToggle = (index) => {
    const next = exam.checklist.map((item, idx) =>
      idx === index ? { ...item, done: !item.done } : item
    );
    saveChecklist(next);
  };

  const handleAddItem = (e) => {
    e.preventDefault();
    if (!newItemText.trim()) return;
    const next = [...(exam.checklist || []), { text: newItemText.trim(), done: false }];
    setNewItemText('');
    saveChecklist(next);
  };

  const handleRemoveItem = (index) => {
    const next = exam.checklist.filter((_, idx) => idx !== index);
    saveChecklist(next);
  };

  if (loading) {
    return (
      <div className="surface-panel surface-panel--dense">
        <SkeletonLines count={5} />
      </div>
    );
  }

  if (error || !exam) {
    return (
      <EmptyState
        title="Exam not found"
        description={error || 'This exam may have been deleted.'}
        action={
          <Link to="/app/exams" className="sp-btn sp-btn--primary">
            Back to exams
          </Link>
        }
      />
    );
  }

  const subjectId = exam.subject?._id || exam.subject;

  return (
    <div className="stack-6">
      <div className="row-between">
        <div>
          <div className="text-xs text-muted">
            <Link to="/app/exams">Exams</Link> / {exam.subject?.name || 'Subject'}
          </div>
          <h1 style={{ marginBottom: 0 }}>{exam.title}</h1>
        </div>
        <div className="row-wrap">
          <Link to={`/app/subjects/${subjectId}`} className="sp-btn">
            Open subject syllabus
          </Link>
          <Link to="/app/plan" className="sp-btn sp-btn--primary">
            View study plan
          </Link>
        </div>
      </div>

      <div className="grid-2">
        <GlassSurface level="dense" className="p-5 stack-4">
          <div className="row-between">
            <h2 style={{ marginBottom: 0 }}>Exam & readiness</h2>
            <Badge tone={exam.daysLeft <= 7 ? 'warning' : 'accent'}>
              <Flag size={13} weight="duotone" aria-hidden="true" />
              <span className="mono">
                {exam.daysLeft >= 0 ? `${exam.daysLeft}d left` : `${Math.abs(exam.daysLeft)}d ago`}
              </span>
            </Badge>
          </div>
          <div className="text-sm">
            <span className="text-muted">Date:</span>{' '}
            <span className="mono">{exam.dateKey}</span> at <span className="mono">{exam.startTime}</span> ({exam.durationMin} min)
          </div>
          <div className="text-sm">
            <span className="text-muted">Target marks:</span>{' '}
            <span className="mono">{exam.targetMarks} / {exam.maxMarks}</span> ({exam.type})
          </div>

          {readiness && (
            <div className="subtle-panel stack-2 text-xs">
              <div className="row-between">
                <strong>Readiness score</strong>
                <span className="mono font-semibold text-sm">{readiness.readinessScore} / 100</span>
              </div>
              <div>{readiness.explanation}</div>
              <div className="mono text-muted">
                Coverage {readiness.inputs.weightedCoverage}% | Confidence {readiness.inputs.weightedConfidence}% |
                Tests {readiness.inputs.recentTestPerformance}% | Revision {readiness.inputs.revisionCompletion}%
              </div>
            </div>
          )}
        </GlassSurface>

        <GlassSurface level="dense" className="p-5 stack-4">
          <div>
            <h2>Exam-day checklist</h2>
            <p className="text-xs text-muted" style={{ marginBottom: 0 }}>
              Verify hall ticket, stationery, and logistics before exam morning.
            </p>
          </div>

          <ul className="divider-list">
            {(exam.checklist || []).map((item, idx) => (
              <li key={item._id || idx} className="row-between">
                <label className="row text-sm" style={{ cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(item.done)}
                    disabled={savingChecklist}
                    onChange={() => handleToggle(idx)}
                  />
                  <span style={{ textDecoration: item.done ? 'line-through' : 'none' }}>
                    {item.text}
                  </span>
                </label>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={savingChecklist}
                  onClick={() => handleRemoveItem(idx)}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>

          <form onSubmit={handleAddItem} className="row">
            <div style={{ flex: 1 }}>
              <Input
                aria-label="New checklist item"
                placeholder="Add checklist item (e.g. Scientific calculator)"
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={savingChecklist || !newItemText.trim()}>
              Add
            </Button>
          </form>
        </GlassSurface>
      </div>

      <GlassSurface level="dense" className="p-5 stack-3">
        <div className="row-between">
          <h2 style={{ marginBottom: 0 }}>Linked syllabus topics ({linkedTopics.length})</h2>
          <Link to={`/app/subjects/${subjectId}`} className="text-xs">
            Edit syllabus & prerequisites
          </Link>
        </div>
        {linkedTopics.length === 0 ? (
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            No syllabus topics added for {exam.subject?.name} yet.
          </p>
        ) : (
          <ul className="divider-list text-sm">
            {linkedTopics.map((t) => (
              <li key={t._id} className="row-between">
                <span>{t.title}</span>
                <div className="row mono text-xs">
                  <span>{t.weightage} marks</span>
                  <Badge tone={t.status === 'studied' || t.status === 'revised' ? 'success' : 'neutral'}>
                    {t.status.replace('_', ' ')}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </GlassSurface>
    </div>
  );
}
