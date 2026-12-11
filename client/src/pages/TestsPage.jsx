import { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  Select,
  SkeletonLines,
  Table,
  TabsContent,
  TabsList,
  TabsRoot,
  TabsTrigger,
  Textarea,
  useToast,
} from '../components';
import { testsApi } from '../api/testsApi';
import { subjectsApi } from '../api/subjectsApi';
import { examsApi } from '../api/examsApi';
import { syllabusApi } from '../api/syllabusApi';

export default function TestsPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [tab, setTab] = useState('tests');

  const [tests, setTests] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [exams, setExams] = useState([]);
  const [topics, setTopics] = useState([]);

  // Test modal
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [editingTest, setEditingTest] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [testForm, setTestForm] = useState({
    subject: '',
    exam: '',
    title: '',
    kind: 'mock',
    date: format(new Date(), 'yyyy-MM-dd'),
    marksObtained: 70,
    totalMarks: 100,
    durationMin: 60,
    remarks: '',
    topicBreakdown: [],
  });

  // Question log modal
  const [qModalOpen, setQModalOpen] = useState(false);
  const [qForm, setQForm] = useState({
    topic: '',
    source: '',
    attempted: 10,
    correct: 7,
    date: format(new Date(), 'yyyy-MM-dd'),
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [testRes, qRes, subRes, exRes, topRes] = await Promise.all([
        testsApi.list({ limit: 100 }),
        testsApi.listQuestions({ limit: 100 }),
        subjectsApi.list({ limit: 100 }),
        examsApi.list({ limit: 100 }),
        syllabusApi.listTopics({ limit: 200 }),
      ]);
      setTests(testRes.tests || []);
      setQuestions(qRes.questions || []);
      setSubjects(subRes.subjects || []);
      setExams(exRes.exams || []);
      setTopics(topRes.topics || []);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openNewTest = () => {
    setEditingTest(null);
    setTestForm({
      subject: subjects[0]?._id || '',
      exam: '',
      title: '',
      kind: 'mock',
      date: format(new Date(), 'yyyy-MM-dd'),
      marksObtained: 70,
      totalMarks: 100,
      durationMin: 60,
      remarks: '',
      topicBreakdown: [],
    });
    setTestModalOpen(true);
  };

  const openEditTest = (test) => {
    setEditingTest(test);
    setTestForm({
      subject: test.subject?._id || test.subject,
      exam: test.exam?._id || test.exam || '',
      title: test.title || '',
      kind: test.kind || 'mock',
      date: test.dateKey,
      marksObtained: test.marksObtained,
      totalMarks: test.totalMarks,
      durationMin: test.durationMin || 60,
      remarks: test.remarks || '',
      topicBreakdown: (test.topicBreakdown || []).map((b) => ({
        topic: b.topic?._id || b.topic,
        correct: b.correct,
        incorrect: b.incorrect,
        marks: b.marks,
      })),
    });
    setTestModalOpen(true);
  };

  const handleSaveTest = async (e) => {
    e.preventDefault();
    if (!testForm.subject) {
      toast.error('Select a subject');
      return;
    }
    if (Number(testForm.marksObtained) > Number(testForm.totalMarks)) {
      toast.error('Marks obtained cannot exceed total marks');
      return;
    }
    const payload = {
      ...testForm,
      exam: testForm.exam || null,
      marksObtained: Number(testForm.marksObtained),
      totalMarks: Number(testForm.totalMarks),
      durationMin: Number(testForm.durationMin),
      topicBreakdown: testForm.topicBreakdown.filter((b) => b.topic),
    };

    try {
      if (editingTest) {
        await testsApi.update(editingTest._id, payload);
        toast.success('Test attempt updated');
      } else {
        await testsApi.create(payload);
        toast.success('Test attempt logged');
      }
      setTestModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleSaveQuestion = async (e) => {
    e.preventDefault();
    if (!qForm.topic || !qForm.source.trim()) {
      toast.error('Select a topic and enter a source');
      return;
    }
    if (Number(qForm.correct) > Number(qForm.attempted)) {
      toast.error('Correct count cannot exceed attempted count');
      return;
    }
    try {
      await testsApi.createQuestion({
        ...qForm,
        attempted: Number(qForm.attempted),
        correct: Number(qForm.correct),
      });
      toast.success('Question log added');
      setQModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === 'test') {
        await testsApi.remove(deleteTarget.id);
        toast.success('Test attempt deleted');
      } else {
        await testsApi.removeQuestion(deleteTarget.id);
        toast.success('Question log deleted');
      }
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const subjectTopics = topics.filter(
    (t) => (t.subject?._id || t.subject) === testForm.subject
  );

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
        title="Could not load test history"
        description={loadError}
        action={
          <Button variant="primary" onClick={loadData}>
            Retry
          </Button>
        }
      />
    );
  }

  const testColumns = [
    {
      key: 'title',
      header: 'Test',
      render: (row) => (
        <div>
          <div className="font-medium">{row.title || row.subject?.name}</div>
          <div className="text-xs text-muted">
            {row.subject?.name} ({row.kind})
          </div>
        </div>
      ),
    },
    {
      key: 'dateKey',
      header: 'Date',
      render: (row) => <span className="mono text-xs">{row.dateKey}</span>,
    },
    {
      key: 'score',
      header: 'Score',
      render: (row) => {
        const pct = Math.round((row.marksObtained / Math.max(1, row.totalMarks)) * 100);
        return (
          <div className="mono text-xs">
            {row.marksObtained} / {row.totalMarks} ({pct}%)
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="row-wrap">
          <Button size="sm" onClick={() => openEditTest(row)}>
            Edit
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => setDeleteTarget({ kind: 'test', id: row._id, label: row.title })}
          >
            Delete
          </Button>
        </div>
      ),
    },
  ];

  const questionColumns = [
    {
      key: 'topic',
      header: 'Topic',
      render: (row) => (
        <div>
          <div className="font-medium">{row.topic?.title || 'Topic'}</div>
          <div className="text-xs text-muted">{row.topic?.subject?.name}</div>
        </div>
      ),
    },
    { key: 'source', header: 'Source' },
    {
      key: 'accuracy',
      header: 'Accuracy',
      render: (row) => (
        <span className="mono text-xs">
          {row.correct} / {row.attempted} (
          {Math.round((row.correct / Math.max(1, row.attempted)) * 100)}%)
        </span>
      ),
    },
    {
      key: 'dateKey',
      header: 'Date',
      render: (row) => <span className="mono text-xs">{row.dateKey}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <Button
          size="sm"
          variant="danger"
          onClick={() => setDeleteTarget({ kind: 'question', id: row._id, label: row.source })}
        >
          Delete
        </Button>
      ),
    },
  ];

  return (
    <div className="stack-6">
      <div className="row-between">
        <div>
          <h1>Test Scores & Past Questions</h1>
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            Log mock tests, class tests, and past-paper question sets to feed analytics and readiness.
          </p>
        </div>
        <div className="row-wrap">
          <Button
            variant="default"
            disabled={topics.length === 0}
            onClick={() => {
              setQForm({
                topic: topics[0]?._id || '',
                source: '',
                attempted: 10,
                correct: 7,
                date: format(new Date(), 'yyyy-MM-dd'),
              });
              setQModalOpen(true);
            }}
          >
            Log past questions
          </Button>
          <Button variant="primary" disabled={subjects.length === 0} onClick={openNewTest}>
            Log test score
          </Button>
        </div>
      </div>

      <TabsRoot value={tab} onValueChange={setTab} className="stack-4">
        <TabsList>
          <TabsTrigger value="tests">Tests ({tests.length})</TabsTrigger>
          <TabsTrigger value="questions">Past-paper questions ({questions.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="tests">
          <Table
            columns={testColumns}
            rows={tests}
            emptyText="No test scores logged yet. Click 'Log test score' to record your first mock or class test."
          />
        </TabsContent>
        <TabsContent value="questions">
          <Table
            columns={questionColumns}
            rows={questions}
            emptyText="No past-paper question logs yet. Click 'Log past questions' to track topic accuracy."
          />
        </TabsContent>
      </TabsRoot>

      <Modal
        isOpen={testModalOpen}
        onClose={() => setTestModalOpen(false)}
        title={editingTest ? 'Edit test score' : 'Log test score'}
        wide
      >
        <form onSubmit={handleSaveTest} className="stack-4">
          <div className="grid-2">
            <Select
              label="Subject"
              value={testForm.subject}
              onChange={(e) =>
                setTestForm((p) => ({ ...p, subject: e.target.value, topicBreakdown: [] }))
              }
              options={subjects.map((s) => ({ value: s._id, label: s.name }))}
            />
            <Select
              label="Linked exam (optional)"
              value={testForm.exam}
              onChange={(e) => setTestForm((p) => ({ ...p, exam: e.target.value }))}
              options={[
                { value: '', label: 'None' },
                ...exams.map((ex) => ({ value: ex._id, label: ex.title })),
              ]}
            />
          </div>
          <div className="grid-2">
            <Input
              label="Test title"
              value={testForm.title}
              onChange={(e) => setTestForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g. Full Mock Paper 2"
            />
            <Select
              label="Kind"
              value={testForm.kind}
              onChange={(e) => setTestForm((p) => ({ ...p, kind: e.target.value }))}
              options={[
                { value: 'mock', label: 'Mock test' },
                { value: 'class', label: 'Class test' },
                { value: 'final', label: 'Real exam' },
              ]}
            />
          </div>
          <div className="grid-2">
            <Input
              label="Date"
              type="date"
              value={testForm.date}
              onChange={(e) => setTestForm((p) => ({ ...p, date: e.target.value }))}
            />
            <Input
              label="Duration (minutes)"
              type="number"
              min={5}
              max={600}
              value={testForm.durationMin}
              onChange={(e) => setTestForm((p) => ({ ...p, durationMin: e.target.value }))}
            />
          </div>
          <div className="grid-2">
            <Input
              label="Marks obtained"
              type="number"
              min={0}
              value={testForm.marksObtained}
              onChange={(e) => setTestForm((p) => ({ ...p, marksObtained: e.target.value }))}
            />
            <Input
              label="Total marks"
              type="number"
              min={1}
              value={testForm.totalMarks}
              onChange={(e) => setTestForm((p) => ({ ...p, totalMarks: e.target.value }))}
            />
          </div>

          <div className="subtle-panel stack-2">
            <div className="row-between">
              <strong className="text-sm">Optional per-topic breakdown</strong>
              <Button
                size="sm"
                disabled={subjectTopics.length === 0}
                onClick={() =>
                  setTestForm((p) => ({
                    ...p,
                    topicBreakdown: [
                      ...p.topicBreakdown,
                      { topic: subjectTopics[0]?._id || '', correct: 0, incorrect: 0, marks: 0 },
                    ],
                  }))
                }
              >
                Add topic row
              </Button>
            </div>
            {testForm.topicBreakdown.map((row, idx) => (
              <div key={idx} className="row-wrap">
                <Select
                  aria-label="Breakdown topic"
                  value={row.topic}
                  onChange={(e) => {
                    const next = [...testForm.topicBreakdown];
                    next[idx] = { ...row, topic: e.target.value };
                    setTestForm((p) => ({ ...p, topicBreakdown: next }));
                  }}
                  options={subjectTopics.map((t) => ({ value: t._id, label: t.title }))}
                />
                <Input
                  aria-label="Correct count"
                  type="number"
                  min={0}
                  value={row.correct}
                  onChange={(e) => {
                    const next = [...testForm.topicBreakdown];
                    next[idx] = { ...row, correct: Number(e.target.value) };
                    setTestForm((p) => ({ ...p, topicBreakdown: next }));
                  }}
                  hint="correct"
                />
                <Input
                  aria-label="Incorrect count"
                  type="number"
                  min={0}
                  value={row.incorrect}
                  onChange={(e) => {
                    const next = [...testForm.topicBreakdown];
                    next[idx] = { ...row, incorrect: Number(e.target.value) };
                    setTestForm((p) => ({ ...p, topicBreakdown: next }));
                  }}
                  hint="wrong"
                />
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setTestForm((p) => ({
                      ...p,
                      topicBreakdown: p.topicBreakdown.filter((_, i) => i !== idx),
                    }))
                  }
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>

          <Textarea
            label="Remarks (optional)"
            value={testForm.remarks}
            onChange={(e) => setTestForm((p) => ({ ...p, remarks: e.target.value }))}
          />
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <Button onClick={() => setTestModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">
              Save test
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={qModalOpen} onClose={() => setQModalOpen(false)} title="Log past-paper questions">
        <form onSubmit={handleSaveQuestion} className="stack-4">
          <Select
            label="Topic"
            value={qForm.topic}
            onChange={(e) => setQForm((p) => ({ ...p, topic: e.target.value }))}
            options={topics.map((t) => ({
              value: t._id,
              label: `${t.title} (${t.subject?.name || ''})`,
            }))}
          />
          <Input
            label="Source"
            value={qForm.source}
            onChange={(e) => setQForm((p) => ({ ...p, source: e.target.value }))}
            placeholder="e.g. 2024 Final Paper Q1-Q12"
          />
          <div className="grid-2">
            <Input
              label="Attempted"
              type="number"
              min={1}
              value={qForm.attempted}
              onChange={(e) => setQForm((p) => ({ ...p, attempted: e.target.value }))}
            />
            <Input
              label="Correct"
              type="number"
              min={0}
              value={qForm.correct}
              onChange={(e) => setQForm((p) => ({ ...p, correct: e.target.value }))}
            />
          </div>
          <Input
            label="Date"
            type="date"
            value={qForm.date}
            onChange={(e) => setQForm((p) => ({ ...p, date: e.target.value }))}
          />
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <Button onClick={() => setQModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">
              Save log
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete entry"
        message={`Delete "${deleteTarget?.label || 'entry'}"?`}
        confirmLabel="Delete"
        danger
      />
    </div>
  );
}
