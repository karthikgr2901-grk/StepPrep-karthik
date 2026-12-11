import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, GlassSurface, Input, Select, useToast } from '../components';
import { useAuth } from '../features/auth/AuthContext';
import { subjectsApi } from '../api/subjectsApi';
import { examsApi } from '../api/examsApi';

const DAYS = [
  { key: 'mon', label: 'Monday' },
  { key: 'tue', label: 'Tuesday' },
  { key: 'wed', label: 'Wednesday' },
  { key: 'thu', label: 'Thursday' },
  { key: 'fri', label: 'Friday' },
  { key: 'sat', label: 'Saturday' },
  { key: 'sun', label: 'Sunday' },
];

const STEPS = [
  { num: 1, title: 'Profile and goal', desc: 'Your name, course, and target.' },
  { num: 2, title: 'Weekly availability', desc: 'Hours per weekday.' },
  { num: 3, title: 'Session rhythm', desc: 'Block length and preferred window.' },
  { num: 4, title: 'First exam', desc: 'Anchor your study trail.' },
];

export default function OnboardingPage() {
  const { user, updateProfile } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [name, setName] = useState(user?.name || '');
  const [gradeOrCourse, setGradeOrCourse] = useState(user?.gradeOrCourse || '');
  const [goal, setGoal] = useState(user?.goal || '');
  const [availability, setAvailability] = useState(
    user?.availability || { mon: 3, tue: 3, wed: 3, thu: 3, fri: 3, sat: 4, sun: 2 }
  );
  const [preferredTime, setPreferredTime] = useState(user?.preferredTime || 'evening');
  const [sessionLength, setSessionLength] = useState(user?.sessionLength || 50);
  const [breakLength, setBreakLength] = useState(user?.breakLength || 10);
  const [firstSubject, setFirstSubject] = useState('');
  const [firstExamTitle, setFirstExamTitle] = useState('');
  const [firstExamDate, setFirstExamDate] = useState('');

  const totalWeeklyHours = DAYS.reduce((sum, d) => sum + (Number(availability[d.key]) || 0), 0);

  const handleNext = () => {
    setFormError('');
    if (step === 1 && name.trim().length < 2) {
      setFormError('Please enter your name (at least 2 characters).');
      return;
    }
    if (step === 2 && totalWeeklyHours <= 0) {
      setFormError('Set at least 1 study hour per week so a plan can be scheduled.');
      return;
    }
    setStep((prev) => Math.min(4, prev + 1));
  };

  const handleComplete = async (destination = '/app/exams') => {
    setSaving(true);
    setFormError('');
    try {
      await updateProfile({
        name: name.trim(),
        gradeOrCourse: gradeOrCourse.trim(),
        goal: goal.trim(),
        availability: Object.fromEntries(
          DAYS.map((d) => [d.key, Number(availability[d.key]) || 0])
        ),
        preferredTime,
        sessionLength: Number(sessionLength),
        breakLength: Number(breakLength),
        onboardingCompleted: true,
      });

      if (firstSubject.trim() && firstExamTitle.trim() && firstExamDate) {
        const subRes = await subjectsApi.create({ name: firstSubject.trim(), colorTag: 'teal' });
        await examsApi.create({
          subject: subRes.subject._id,
          title: firstExamTitle.trim(),
          type: 'midterm',
          date: firstExamDate,
          startTime: '09:00',
          durationMin: 180,
          maxMarks: 100,
          targetMarks: 80,
        });
      }

      toast.success('Study profile saved');
      navigate(destination, { replace: true });
    } catch (err) {
      setFormError(err.message);
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container" style={{ maxWidth: '920px', paddingTop: '40px', paddingBottom: '48px' }}>
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Vertical step trail on the left */}
        <GlassSurface level="base" className="md:col-span-4 p-5 stack-4 rounded-panel">
          <div>
            <div className="text-xs text-muted mono">STEP {step} OF 4</div>
            <h1 className="text-xl" style={{ marginBottom: 0 }}>Study trail setup</h1>
          </div>

          <ol className="stack-3" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {STEPS.map((item) => {
              const isDone = item.num < step;
              const isCurrent = item.num === step;
              return (
                <li
                  key={item.num}
                  className="flex items-start gap-3"
                  style={{ opacity: isDone || isCurrent ? 1 : 0.65 }}
                >
                  <span
                    className="mono text-xs flex items-center justify-center shrink-0 rounded-full border"
                    style={{
                      width: '26px',
                      height: '26px',
                      backgroundColor: isCurrent
                        ? 'var(--accent)'
                        : isDone
                          ? 'var(--success-tint)'
                          : 'var(--bg-subtle)',
                      color: isCurrent ? 'var(--accent-ink)' : 'var(--ink-strong)',
                      borderColor: isCurrent ? 'var(--accent)' : 'var(--border-strong)',
                      fontWeight: 600,
                    }}
                  >
                    {item.num}
                  </span>
                  <div>
                    <div className="text-sm font-semibold">{item.title}</div>
                    <div className="text-xs text-muted">{item.desc}</div>
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="subtle-panel text-xs mono">
            Weekly capacity: {totalWeeklyHours} hrs/week
          </div>
        </GlassSurface>

        {/* Glass-dense form on the right */}
        <GlassSurface level="dense" className="md:col-span-8 p-6 stack-6 rounded-panel">
          {formError && (
            <div className="subtle-panel text-sm text-danger" role="alert">
              {formError}
            </div>
          )}

          {step === 1 && (
            <div className="stack-4">
              <h2>Profile and exam goal</h2>
              <Input
                label="Full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
              />
              <Input
                label="Grade, degree, or exam track"
                value={gradeOrCourse}
                onChange={(e) => setGradeOrCourse(e.target.value)}
                placeholder="e.g. Grade 12 Science, B.Tech Semester 4, GATE CS"
              />
              <Input
                label="Target goal"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="e.g. Complete syllabus 7 days before finals with 85+ marks"
              />
            </div>
          )}

          {step === 2 && (
            <div className="stack-4">
              <h2>Daily study hours by weekday</h2>
              <p className="text-sm text-muted">
                Set how many hours you can reliably study on each day of the week.
              </p>
              <div className="grid-2">
                {DAYS.map((day) => (
                  <Input
                    key={day.key}
                    label={day.label}
                    type="number"
                    min={0}
                    max={16}
                    step={0.5}
                    value={availability[day.key]}
                    onChange={(e) =>
                      setAvailability((prev) => ({ ...prev, [day.key]: Number(e.target.value) }))
                    }
                  />
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="stack-4">
              <h2>Session rhythm and preferred time</h2>
              <Select
                label="Preferred study window"
                value={preferredTime}
                onChange={(e) => setPreferredTime(e.target.value)}
                options={[
                  { value: 'morning', label: 'Morning (07:00 start)' },
                  { value: 'afternoon', label: 'Afternoon (13:00 start)' },
                  { value: 'evening', label: 'Evening (17:00 start)' },
                  { value: 'night', label: 'Night (20:00 start)' },
                ]}
              />
              <div className="grid-2">
                <Input
                  label="Session length (minutes)"
                  type="number"
                  min={15}
                  max={180}
                  value={sessionLength}
                  onChange={(e) => setSessionLength(Number(e.target.value))}
                />
                <Input
                  label="Break length (minutes)"
                  type="number"
                  min={5}
                  max={60}
                  value={breakLength}
                  onChange={(e) => setBreakLength(Number(e.target.value))}
                />
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="stack-4">
              <h2>Add your first exam (optional)</h2>
              <div className="subtle-panel stack-2 text-sm">
                <div><strong>Student:</strong> {name} ({gradeOrCourse || 'General'})</div>
                <div><strong>Goal:</strong> {goal || 'Not specified'}</div>
                <div>
                  <strong>Weekly capacity:</strong>{' '}
                  <span className="mono">{totalWeeklyHours} hours</span> ({sessionLength}m sessions,{' '}
                  {breakLength}m breaks, {preferredTime})
                </div>
              </div>
              <div className="grid-2">
                <Input
                  label="First subject name"
                  value={firstSubject}
                  onChange={(e) => setFirstSubject(e.target.value)}
                  placeholder="e.g. Calculus"
                />
                <Input
                  label="Exam title"
                  value={firstExamTitle}
                  onChange={(e) => setFirstExamTitle(e.target.value)}
                  placeholder="e.g. Midterm 1"
                />
              </div>
              <Input
                label="Exam date"
                type="date"
                value={firstExamDate}
                onChange={(e) => setFirstExamDate(e.target.value)}
                hint="Leave blank if you prefer to add exams on the next screen."
              />
            </div>
          )}

          <div className="row-between" style={{ paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
            <Button
              variant="default"
              onClick={() => setStep((prev) => Math.max(1, prev - 1))}
              disabled={step === 1 || saving}
            >
              Back
            </Button>
            <div className="row-wrap">
              {step < 4 ? (
                <Button variant="primary" onClick={handleNext}>
                  Continue
                </Button>
              ) : (
                <>
                  <Button
                    variant="default"
                    loading={saving}
                    onClick={() => handleComplete('/app')}
                  >
                    Save and go to Dashboard
                  </Button>
                  <Button
                    variant="primary"
                    loading={saving}
                    onClick={() => handleComplete('/app/exams')}
                  >
                    Save and add first exam
                  </Button>
                </>
              )}
            </div>
          </div>
        </GlassSurface>
      </div>
    </div>
  );
}
