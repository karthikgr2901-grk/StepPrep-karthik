import { useCallback, useEffect, useMemo, useState } from 'react';
import { warmUpApi } from '../api/client';
import { Link } from 'react-router-dom';
import { DotsThree, Flag } from '@phosphor-icons/react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  DropdownRoot,
  DropdownTrigger,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
  Input,
  Modal,
  Segmented,
  Select,
  SkeletonLines,
  Table,
  useToast,
} from '../components';
import { subjectsApi } from '../api/subjectsApi';
import { examsApi } from '../api/examsApi';
import { TimetableWizard } from '../features/timetable/TimetableWizard';
import { ResetDialog } from '../features/reset/ResetDialog';
import { notifyDataChanged } from '../features/reminders/RemindersContext';
import './ExamsPage.css';
import '../features/reset/reset.css';

const COLOR_OPTIONS = [
  { value: 'teal', label: 'Deep Teal' },
  { value: 'ochre', label: 'Ochre' },
  { value: 'slate', label: 'Slate' },
  { value: 'moss', label: 'Moss' },
  { value: 'brick', label: 'Brick' },
  { value: 'umber', label: 'Umber' },
];

function formatCountdown(daysLeft) {
  if (daysLeft === 0) return { label: 'Today', tone: 'warning' };
  if (daysLeft === 1) return { label: 'Tomorrow', tone: 'warning' };
  if (daysLeft > 1) return { label: `${daysLeft} days left`, tone: daysLeft <= 7 ? 'warning' : 'accent' };
  return { label: `${Math.abs(daysLeft)} days ago`, tone: 'neutral' };
}

export default function ExamsPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [subjects, setSubjects] = useState([]);
  const [exams, setExams] = useState([]);
  const [viewMode, setViewMode] = useState('list');
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());
  const [timetableOpen, setTimetableOpen] = useState(false);

  // Subject modal state
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState(null);
  const [subjectForm, setSubjectForm] = useState({ name: '', code: '', colorTag: 'teal' });
  const [subjectSaving, setSubjectSaving] = useState(false);
  const [deleteSubjectTarget, setDeleteSubjectTarget] = useState(null);
  const [resetDialog, setResetDialog] = useState(null); // { scope, subject? }

  // Exam modal state
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState(null);
  const [examSaving, setExamSaving] = useState(false);
  const [examError, setExamError] = useState('');
  const [deleteExamTarget, setDeleteExamTarget] = useState(null);
  const [pastDateConfirmPayload, setPastDateConfirmPayload] = useState(null);
  const [examForm, setExamForm] = useState({
    subject: '',
    title: '',
    type: 'midterm',
    date: '',
    startTime: '09:00',
    durationMin: 180,
    maxMarks: 100,
    targetMarks: 80,
    revisionDays: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [subData, examData] = await Promise.all([
        subjectsApi.list({ limit: 100 }),
        examsApi.list({ limit: 100 }),
      ]);
      setSubjects(subData.subjects || []);
      setExams(examData.exams || []);
      notifyDataChanged();
    } catch (err) {
      setLoadError(err.message);
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    warmUpApi();
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openNewSubject = () => {
    setEditingSubject(null);
    setSubjectForm({ name: '', code: '', colorTag: 'teal' });
    setSubjectModalOpen(true);
  };

  const openEditSubject = (sub) => {
    setEditingSubject(sub);
    setSubjectForm({ name: sub.name, code: sub.code || '', colorTag: sub.colorTag || 'teal' });
    setSubjectModalOpen(true);
  };

  const handleSaveSubject = async (e) => {
    e.preventDefault();
    if (!subjectForm.name.trim()) {
      toast.error('Subject name is required');
      return;
    }
    setSubjectSaving(true);
    try {
      if (editingSubject) {
        await subjectsApi.update(editingSubject._id, subjectForm);
        toast.success('Subject updated');
      } else {
        await subjectsApi.create(subjectForm);
        toast.success('Subject added');
      }
      setSubjectModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubjectSaving(false);
    }
  };

  const handleDeleteSubject = async () => {
    if (!deleteSubjectTarget) return;
    try {
      await subjectsApi.remove(deleteSubjectTarget._id);
      toast.success('Subject and related records deleted');
      setDeleteSubjectTarget(null);
      await loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openNewExam = () => {
    setEditingExam(null);
    setExamError('');
    setExamForm({
      subject: subjects[0]?._id || '',
      title: '',
      type: 'midterm',
      date: format(new Date(), 'yyyy-MM-dd'),
      startTime: '09:00',
      durationMin: 180,
      maxMarks: 100,
      targetMarks: 80,
      revisionDays: '',
    });
    setExamModalOpen(true);
  };

  const openEditExam = (exam) => {
    setEditingExam(exam);
    setExamError('');
    setExamForm({
      subject: exam.subject?._id || exam.subject,
      title: exam.title,
      type: exam.type,
      date: exam.dateKey,
      startTime: exam.startTime || '09:00',
      durationMin: exam.durationMin || 180,
      maxMarks: exam.maxMarks || 100,
      targetMarks: exam.targetMarks ?? 80,
      revisionDays: exam.revisionDays ?? '',
    });
    setExamModalOpen(true);
  };

  const submitExamPayload = async (payload) => {
    setExamSaving(true);
    setExamError('');
    try {
      if (editingExam) {
        await examsApi.update(editingExam._id, payload);
        toast.success('Exam updated');
      } else {
        await examsApi.create(payload);
        toast.success('Exam added');
      }
      setExamModalOpen(false);
      setPastDateConfirmPayload(null);
      await loadData();
    } catch (err) {
      if (err.code === 'PAST_DATE_CONFIRMATION_REQUIRED') {
        setPastDateConfirmPayload(payload);
      } else {
        setExamError(err.message);
        toast.error(err.message);
      }
    } finally {
      setExamSaving(false);
    }
  };

  const handleSaveExam = async (e) => {
    e.preventDefault();
    if (!examForm.subject) {
      setExamError('Select or create a subject first.');
      return;
    }
    if (!examForm.title.trim()) {
      setExamError('Exam title is required.');
      return;
    }
    if (Number(examForm.targetMarks) > Number(examForm.maxMarks)) {
      setExamError('Target marks cannot exceed maximum marks.');
      return;
    }
    await submitExamPayload({
      subject: examForm.subject,
      title: examForm.title.trim(),
      type: examForm.type,
      date: examForm.date,
      startTime: examForm.startTime,
      durationMin: Number(examForm.durationMin),
      maxMarks: Number(examForm.maxMarks),
      targetMarks: Number(examForm.targetMarks),
      revisionDays: examForm.revisionDays === '' ? null : Number(examForm.revisionDays),
    });
  };

  const handleDeleteExam = async () => {
    if (!deleteExamTarget) return;
    try {
      await examsApi.remove(deleteExamTarget._id);
      toast.success('Exam deleted');
      setDeleteExamTarget(null);
      await loadData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(calendarMonth), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(calendarMonth), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [calendarMonth]);

  const examsByDate = useMemo(() => {
    const map = {};
    for (const exam of exams) {
      if (!map[exam.dateKey]) map[exam.dateKey] = [];
      map[exam.dateKey].push(exam);
    }
    return map;
  }, [exams]);

  const examColumns = [
    {
      key: 'title',
      header: 'Exam',
      render: (row) => (
        <div className="stack-1">
          <Link to={`/app/exams/${row._id}`} className="font-medium">
            {row.title}
          </Link>
          <div className="text-xs text-muted row">
            <span className={`sp-color-dot sp-color-dot--${row.subject?.colorTag || 'teal'}`} />
            <span>{row.subject?.name || 'Subject'}</span>
            <span>({row.type})</span>
          </div>
        </div>
      ),
    },
    {
      key: 'date',
      header: 'Date & Time',
      render: (row) => (
        <div className="mono text-xs">
          <div>{row.dateKey}</div>
          <div className="text-muted">
            {row.startTime} ({row.durationMin}m)
          </div>
        </div>
      ),
    },
    {
      key: 'countdown',
      header: 'Countdown',
      render: (row) => {
        const info = formatCountdown(row.daysLeft);
        return (
          <Badge tone={info.tone}>
            <Flag size={12} weight="duotone" aria-hidden="true" />
            <span>{info.label}</span>
          </Badge>
        );
      },
    },
    {
      key: 'marks',
      header: 'Target',
      render: (row) => (
        <span className="mono text-xs">
          {row.targetMarks} / {row.maxMarks}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="row-wrap">
          <Link to={`/app/subjects/${row.subject?._id || row.subject}`} className="sp-btn sp-btn--sm">
            Syllabus
          </Link>
          <Button size="sm" onClick={() => openEditExam(row)}>
            Edit
          </Button>
          <Button size="sm" variant="danger" onClick={() => setDeleteExamTarget(row)}>
            Delete
          </Button>
        </div>
      ),
    },
  ];

  const startFresh = subjects.length === 0 && exams.length === 0;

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
        title="Could not load exams"
        description={loadError}
        action={
          <Button variant="primary" onClick={loadData}>
            Retry
          </Button>
        }
      />
    );
  }

  return (
    <div className="stack-6">
      <div className="row-between">
        <div>
          <h1>Subjects & Exam Timetable</h1>
          <p className="text-sm text-muted" style={{ marginBottom: 0 }}>
            Manage your subjects, exam dates, clash alerts, and exam-day checklists.
          </p>
        </div>
        <div className="row-wrap">
          <Button onClick={openNewSubject}>Add subject</Button>
          <Button variant="primary" onClick={openNewExam} disabled={subjects.length === 0}>
            Add exam
          </Button>
          <Button variant="primary" onClick={() => setTimetableOpen(true)}>
            Upload timetable
          </Button>
          <DropdownRoot>
            <DropdownTrigger asChild>
              <Button aria-label="Reset options">
                <DotsThree size={20} weight="bold" aria-hidden="true" /> Reset
              </Button>
            </DropdownTrigger>
            <DropdownContent>
              <DropdownItem onSelect={() => setResetDialog({ scope: 'exams' })}>Clear exam timetable</DropdownItem>
              <DropdownItem onSelect={() => setResetDialog({ scope: 'syllabus' })}>Clear syllabus</DropdownItem>
              <DropdownSeparator />
              <DropdownItem className="text-danger" onSelect={() => setResetDialog({ scope: 'everything' })}>
                Reset everything for a fresh start
              </DropdownItem>
            </DropdownContent>
          </DropdownRoot>
        </div>
      </div>

      {startFresh && (
        <section className="surface-panel reset-start" aria-label="Start fresh">
          <h2 style={{ margin: 0 }}>Start fresh</h2>
          <p className="text-muted" style={{ margin: 0, maxWidth: 480 }}>
            Nothing is set up yet. Add your exam timetable first and StepPrep will build your subjects and exams from it.
          </p>
          <div className="reset-start__actions">
            <Button variant="primary" size="lg" onClick={() => setTimetableOpen(true)}>
              Upload timetable
            </Button>
            <Button size="lg" onClick={openNewSubject}>
              Add subject manually
            </Button>
          </div>
          <ol className="reset-steps">
            <li>
              <span className="reset-steps__n">1</span> Add your timetable
            </li>
            <li>
              <span className="reset-steps__n">2</span> Add the syllabus for each subject
            </li>
            <li>
              <span className="reset-steps__n">3</span> Generate your study plan
            </li>
          </ol>
        </section>
      )}

      <section className="surface-panel stack-3" style={startFresh ? { display: 'none' } : undefined}>
        <div className="row-between">
          <h2 style={{ marginBottom: 0 }}>Subjects ({subjects.length})</h2>
          <span className="text-xs text-muted">Open a subject to build its syllabus and prerequisites.</span>
        </div>
        {subjects.length === 0 ? (
          <EmptyState
            title="No subjects yet"
            description="Create your first subject so you can add exams and syllabus topics."
            action={
              <Button variant="primary" onClick={openNewSubject}>
                Add first subject
              </Button>
            }
          />
        ) : (
          <div className="sp-subject-strip">
            {subjects.map((sub) => (
              <div key={sub._id} className="sp-subject-chip">
                <span className={`sp-color-dot sp-color-dot--${sub.colorTag}`} />
                <Link to={`/app/subjects/${sub._id}`} className="font-medium">
                  {sub.name}
                </Link>
                {sub.code && <span className="text-xs text-muted mono">{sub.code}</span>}
                <Button size="sm" variant="ghost" onClick={() => openEditSubject(sub)}>
                  Edit
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setDeleteSubjectTarget(sub)}>
                  Delete
                </Button>
                <DropdownRoot>
                  <DropdownTrigger asChild>
                    <Button size="sm" variant="ghost" aria-label={`More options for ${sub.name}`}>
                      <DotsThree size={18} weight="bold" aria-hidden="true" />
                    </Button>
                  </DropdownTrigger>
                  <DropdownContent>
                    <DropdownItem onSelect={() => setResetDialog({ scope: 'subject', subject: sub })}>Delete subject and its syllabus</DropdownItem>
                  </DropdownContent>
                </DropdownRoot>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="stack-3" style={startFresh ? { display: 'none' } : undefined}>
        <div className="row-between">
          <h2 style={{ marginBottom: 0 }}>Exam timetable ({exams.length})</h2>
          <Segmented role="group" aria-label="Timetable view">
            <Button
              size="sm"
              variant={viewMode === 'list' ? 'primary' : 'default'}
              aria-pressed={viewMode === 'list'}
              onClick={() => setViewMode('list')}
            >
              List view
            </Button>
            <Button
              size="sm"
              variant={viewMode === 'calendar' ? 'primary' : 'default'}
              aria-pressed={viewMode === 'calendar'}
              onClick={() => setViewMode('calendar')}
            >
              Calendar view
            </Button>
          </Segmented>
        </div>

        {exams.length === 0 ? (
          <EmptyState
            title="No exams scheduled"
            description="Add an upcoming exam with target marks to anchor your study and revision windows."
            action={
              subjects.length > 0 && (
                <Button variant="primary" onClick={openNewExam}>
                  Add exam
                </Button>
              )
            }
          />
        ) : viewMode === 'list' ? (
          <Table columns={examColumns} rows={exams} />
        ) : (
          <div className="stack-3">
            <div className="row-between">
              <Button size="sm" onClick={() => setCalendarMonth((m) => subMonths(m, 1))}>
                Previous month
              </Button>
              <strong className="mono">{format(calendarMonth, 'MMMM yyyy')}</strong>
              <Button size="sm" onClick={() => setCalendarMonth((m) => addMonths(m, 1))}>
                Next month
              </Button>
            </div>

            <div className="sp-calendar-grid">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <div key={d} className="sp-cal-head">
                  {d}
                </div>
              ))}
              {calendarDays.map((day) => {
                const key = format(day, 'yyyy-MM-dd');
                const dayExams = examsByDate[key] || [];
                const muted = !isSameMonth(day, calendarMonth);
                return (
                  <div
                    key={key}
                    className={`sp-cal-cell ${muted ? 'sp-cal-cell--muted' : ''}`}
                  >
                    <span className="mono text-xs">{format(day, 'd')}</span>
                    {dayExams.map((ex) => (
                      <Link key={ex._id} to={`/app/exams/${ex._id}`} className="sp-cal-event">
                        {ex.startTime} {ex.title}
                      </Link>
                    ))}
                  </div>
                );
              })}
            </div>

            <div className="sp-calendar-agenda">
              {exams.map((ex) => (
                <div key={ex._id} className="surface-panel row-between">
                  <div>
                    <Link to={`/app/exams/${ex._id}`} className="font-medium">
                      {ex.title}
                    </Link>
                    <div className="text-xs text-muted mono">
                      {ex.dateKey} at {ex.startTime}
                    </div>
                  </div>
                  <Badge tone={formatCountdown(ex.daysLeft).tone}>
                    {formatCountdown(ex.daysLeft).label}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <TimetableWizard
        isOpen={timetableOpen}
        onClose={() => setTimetableOpen(false)}
        subjects={subjects}
        onImported={loadData}
        onAddManually={openNewExam}
      />

      <Modal
        isOpen={subjectModalOpen}
        onClose={() => setSubjectModalOpen(false)}
        title={editingSubject ? 'Edit subject' : 'Add subject'}
      >
        <form onSubmit={handleSaveSubject} className="stack-4">
          <Input
            label="Subject name"
            value={subjectForm.name}
            onChange={(e) => setSubjectForm((p) => ({ ...p, name: e.target.value }))}
            placeholder="e.g. Organic Chemistry"
          />
          <Input
            label="Course code (optional)"
            value={subjectForm.code}
            onChange={(e) => setSubjectForm((p) => ({ ...p, code: e.target.value }))}
            placeholder="e.g. CHEM202"
          />
          <Select
            label="Muted colour tag"
            value={subjectForm.colorTag}
            onChange={(e) => setSubjectForm((p) => ({ ...p, colorTag: e.target.value }))}
            options={COLOR_OPTIONS}
          />
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <Button onClick={() => setSubjectModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={subjectSaving}>
              Save subject
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={examModalOpen}
        onClose={() => setExamModalOpen(false)}
        title={editingExam ? 'Edit exam' : 'Add exam'}
      >
        <form onSubmit={handleSaveExam} className="stack-4">
          {examError && (
            <div className="subtle-panel text-sm text-danger" role="alert">
              {examError}
            </div>
          )}
          <Select
            label="Subject"
            value={examForm.subject}
            onChange={(e) => setExamForm((p) => ({ ...p, subject: e.target.value }))}
            options={subjects.map((s) => ({ value: s._id, label: s.name }))}
          />
          <Input
            label="Exam title"
            value={examForm.title}
            onChange={(e) => setExamForm((p) => ({ ...p, title: e.target.value }))}
            placeholder="e.g. Final Theory Examination"
          />
          <div className="grid-2">
            <Select
              label="Exam type"
              value={examForm.type}
              onChange={(e) => setExamForm((p) => ({ ...p, type: e.target.value }))}
              options={[
                { value: 'unit test', label: 'Unit test' },
                { value: 'midterm', label: 'Midterm' },
                { value: 'final', label: 'Final' },
                { value: 'entrance', label: 'Entrance' },
              ]}
            />
            <Input
              label="Exam date"
              type="date"
              value={examForm.date}
              onChange={(e) => setExamForm((p) => ({ ...p, date: e.target.value }))}
            />
          </div>
          <div className="grid-2">
            <Input
              label="Start time"
              type="time"
              value={examForm.startTime}
              onChange={(e) => setExamForm((p) => ({ ...p, startTime: e.target.value }))}
            />
            <Input
              label="Duration (minutes)"
              type="number"
              min={15}
              max={600}
              value={examForm.durationMin}
              onChange={(e) => setExamForm((p) => ({ ...p, durationMin: e.target.value }))}
            />
          </div>
          <div className="grid-2">
            <Input
              label="Maximum marks"
              type="number"
              min={1}
              max={1000}
              value={examForm.maxMarks}
              onChange={(e) => setExamForm((p) => ({ ...p, maxMarks: e.target.value }))}
            />
            <Input
              label="Target marks"
              type="number"
              min={0}
              max={1000}
              value={examForm.targetMarks}
              onChange={(e) => setExamForm((p) => ({ ...p, targetMarks: e.target.value }))}
            />
          </div>
          <Input
            label="Revision window days (optional override)"
            type="number"
            min={1}
            max={30}
            value={examForm.revisionDays}
            onChange={(e) => setExamForm((p) => ({ ...p, revisionDays: e.target.value }))}
            hint="Leave blank to use automatic 20 percent window (clamped 1 to 10 days)."
          />
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <Button onClick={() => setExamModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={examSaving}>
              Save exam
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(pastDateConfirmPayload)}
        onClose={() => setPastDateConfirmPayload(null)}
        onConfirm={() => submitExamPayload({ ...pastDateConfirmPayload, confirmPastDate: true })}
        title="Exam date is in the past"
        message="The selected exam date has already passed. Confirm if you want to save this as a past exam record."
        confirmLabel="Save past exam"
        loading={examSaving}
      />

      <ResetDialog
        isOpen={Boolean(resetDialog)}
        scope={resetDialog?.scope || 'exams'}
        subject={resetDialog?.subject || null}
        onClose={() => setResetDialog(null)}
        onDone={loadData}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteSubjectTarget)}
        onClose={() => setDeleteSubjectTarget(null)}
        onConfirm={handleDeleteSubject}
        title="Delete subject"
        message={`Delete "${deleteSubjectTarget?.name}" along with all of its exams, syllabus units, topics, notes, and scheduled sessions?`}
        confirmLabel="Delete subject"
        danger
      />

      <ConfirmDialog
        isOpen={Boolean(deleteExamTarget)}
        onClose={() => setDeleteExamTarget(null)}
        onConfirm={handleDeleteExam}
        title="Delete exam"
        message={`Delete "${deleteExamTarget?.title}"?`}
        confirmLabel="Delete exam"
        danger
      />
    </div>
  );
}
