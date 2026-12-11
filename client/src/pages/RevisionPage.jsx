import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, EmptyState, SkeletonLines, Table, useToast } from '../components';
import { plansApi } from '../api/plansApi';
import { syllabusApi } from '../api/syllabusApi';
import { notesApi } from '../api/notesApi';
import { examsApi } from '../api/examsApi';

export default function RevisionPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [sessions, setSessions] = useState([]);
  const [topics, setTopics] = useState([]);
  const [notes, setNotes] = useState([]);
  const [exams, setExams] = useState([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [planRes, topicRes, noteRes, examRes] = await Promise.all([
        plansApi.getActive(),
        syllabusApi.listTopics({ limit: 200 }),
        notesApi.list({ limit: 100 }),
        examsApi.list({ limit: 50 }),
      ]);
      setSessions(planRes.sessions || []);
      setTopics(topicRes.topics || []);
      setNotes(noteRes.notes || []);
      setExams(examRes.exams || []);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const revisionSessions = useMemo(
    () => sessions.filter((s) => s.type === 'revise' || s.type === 'final-revise'),
    [sessions]
  );

  const rankedRevisionTopics = useMemo(() => {
    return topics
      .filter((t) => t.status === 'studied' || t.status === 'revised')
      .map((t) => {
        const confNorm = (Number(t.confidence || 3) - 1) / 4;
        const revScore = Number(((1 - confNorm) * Number(t.weightage || 1)).toFixed(2));
        return { ...t, revScore };
      })
      .sort((a, b) => b.revScore - a.revScore);
  }, [topics]);

  // Last 24 hours sheet: only high-yield (must-know or weightage >= 15) topics & pinned/formula notes
  const last24Topics = useMemo(
    () =>
      topics
        .filter((t) => t.importance === 'must-know' || Number(t.weightage || 0) >= 15)
        .sort((a, b) => Number(b.weightage || 0) - Number(a.weightage || 0)),
    [topics]
  );

  const last24Notes = useMemo(
    () =>
      notes.filter(
        (n) =>
          n.pinned ||
          (n.tags || []).some((tag) => /formula|fact|sheet|high-yield/i.test(tag))
      ),
    [notes]
  );

  const handleScheduleExtra = async (topicId) => {
    try {
      await plansApi.addExtraRevision([topicId]);
      toast.success('Added extra revision session');
      await loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (loading) {
    return (
      <div className="surface-panel">
        <SkeletonLines count={6} />
      </div>
    );
  }

  if (loadError) {
    return (
      <EmptyState
        title="Could not load revision hub"
        description={loadError}
        action={
          <Button variant="primary" onClick={loadData}>
            Retry
          </Button>
        }
      />
    );
  }

  const columns = [
    {
      key: 'title',
      header: 'Studied topic',
      render: (row) => (
        <div>
          <div className="font-medium">{row.title}</div>
          <div className="text-xs text-muted">{row.subject?.name}</div>
        </div>
      ),
    },
    {
      key: 'confidence',
      header: 'Confidence',
      render: (row) => <span className="mono">{row.confidence} / 5</span>,
    },
    {
      key: 'weightage',
      header: 'Weightage',
      render: (row) => <span className="mono">{row.weightage}</span>,
    },
    {
      key: 'revScore',
      header: 'Revision priority',
      render: (row) => <span className="mono">{row.revScore}</span>,
    },
    {
      key: 'action',
      header: 'Action',
      render: (row) => (
        <Button size="sm" onClick={() => handleScheduleExtra(row._id)}>
          Add revision slot
        </Button>
      ),
    },
  ];

  return (
    <div className="stack-6">
      <div className="row-between">
        <div>
          <h1>Revision Engine & Last 24 Hours Sheet</h1>
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            Spaced revisions (+1, +3, +7, +14 days), final revision windows, and high-yield formula sheets.
          </p>
        </div>
        <Link to="/app/flashcards" className="sp-btn sp-btn--primary">
          Review flashcards
        </Link>
      </div>

      <section className="sp-glass-amber rounded-card p-5 stack-3">
        <div className="row-between">
          <h2 style={{ marginBottom: 0 }}>Final ascent: Last 24 hours high-yield sheet</h2>
          <Badge tone="warning">Final ascent</Badge>
        </div>
        <p className="text-xs text-muted" style={{ marginBottom: 0 }}>
          Lists only must-know or high-weightage topics and pinned, formula, or fact notes.
        </p>

        <div className="grid-2">
          <div className="subtle-panel stack-2">
            <h3>High-yield topics ({last24Topics.length})</h3>
            {last24Topics.length === 0 ? (
              <p className="text-sm text-muted">Mark key syllabus topics as must-know to include them here.</p>
            ) : (
              <ul className="divider-list text-sm">
                {last24Topics.map((t) => (
                  <li key={t._id} className="row-between">
                    <span>
                      {t.title} <span className="text-xs text-muted">({t.subject?.name})</span>
                    </span>
                    <span className="mono text-xs">{t.weightage}m</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="subtle-panel stack-2">
            <h3>Formula and pinned notes ({last24Notes.length})</h3>
            {last24Notes.length === 0 ? (
              <p className="text-sm text-muted">Pin a note or tag it "formula" or "fact" to keep it on this sheet.</p>
            ) : (
              <ul className="divider-list text-sm">
                {last24Notes.map((n) => (
                  <li key={n._id} className="row-between">
                    <Link to={`/app/notes/${n._id}`}>{n.title}</Link>
                    <span className="text-xs text-muted">{n.subject?.name}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <section className="stack-3">
        <h2>Studied topics ranked for revision</h2>
        <Table
          columns={columns}
          rows={rankedRevisionTopics}
          emptyText="Mark topics as studied or complete learning sessions to rank them for revision."
        />
      </section>

      <section className="surface-panel stack-3">
        <h2>Scheduled spaced and final revision sessions ({revisionSessions.length})</h2>
        {revisionSessions.length === 0 ? (
          <p className="text-sm text-muted">
            No revision sessions scheduled yet. Generate a study plan once topics are studied or scheduled.
          </p>
        ) : (
          <ul className="divider-list text-sm">
            {revisionSessions.slice(0, 20).map((s) => (
              <li key={s._id} className="row-between">
                <div>
                  <span className="mono text-xs">{s.dateKey} {s.startTime}</span>{' '}
                  <strong>{s.topic?.title}</strong>{' '}
                  <span className="text-muted">({s.subject?.name})</span>
                  {s.notes && <div className="text-xs text-muted">{s.notes}</div>}
                </div>
                <Badge tone={s.type === 'final-revise' ? 'warning' : 'accent'}>
                  {s.type}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </section>

      {exams.length > 0 && (
        <section className="surface-panel stack-2">
          <h2>Exam-day checklists</h2>
          <ul className="divider-list text-sm">
            {exams.map((ex) => {
              const doneCount = (ex.checklist || []).filter((i) => i.done).length;
              const totalCount = (ex.checklist || []).length;
              return (
                <li key={ex._id} className="row-between">
                  <Link to={`/app/exams/${ex._id}`}>{ex.title}</Link>
                  <span className="mono text-xs">
                    {doneCount} / {totalCount} ready ({ex.dateKey})
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
