import { addDays, format } from 'date-fns';

const SUBJECTS = [
  { name: 'Calculus', colorTag: 'teal' },
  { name: 'Algorithms', colorTag: 'ochre' },
  { name: 'Physics', colorTag: 'slate' },
  { name: 'Electronics', colorTag: 'moss' },
];

const TOPICS = [
  ['Limits & Continuity', 'Asymptotic Analysis', 'Kinematics', 'Diode Circuits'],
  ['Differentiation Rules', 'Sorting & Divide-and-Conquer', 'Newton’s Laws', 'Transistor Biasing'],
  ['Integration Basics', 'Graph BFS & DFS', 'Work & Energy', 'Op-Amp Basics'],
  ['Series & Convergence', 'Dynamic Programming', 'Waves & Optics', 'Digital Logic'],
  ['Laplace Transforms', 'Greedy Algorithms', 'Thermodynamics', 'Timing & Flip-Flops'],
];

/** Sample plan: prerequisites first, a busy day (for "+N more"), revision window and two exam days. */
export function buildDemoPlan(now = new Date()) {
  const key = (n) => format(addDays(now, n), 'yyyy-MM-dd');
  const sessions = [];
  let id = 0;
  const add = (day, startTime, durationMin, type, subjectIdx, topicIdx, status = 'planned', notes = '') => {
    const s = SUBJECTS[subjectIdx];
    sessions.push({
      _id: `demo-${(id += 1)}`,
      dateKey: key(day),
      startTime,
      durationMin,
      type,
      status,
      topic: { title: TOPICS[Math.min(topicIdx, TOPICS.length - 1)][subjectIdx] },
      subject: s,
      notes,
    });
  };

  for (let d = 0; d <= 13; d += 1) {
    if (d % 7 === 6) continue; // a rest day each week
    add(d, '17:00', 50, 'learn', d % 4, Math.floor(d / 4), d === 0 ? 'done' : 'planned', d === 0 ? 'Completed foundation block' : 'Scheduled after its prerequisite');
    add(d, '18:00', 50, 'learn', (d + 1) % 4, Math.floor(d / 4), 'planned', 'Interleaved second subject');
  }
  // one busy day to show the "+N more" popover
  [['09:00', 0], ['11:00', 1], ['15:00', 2], ['19:30', 3]].forEach(([t, s]) => add(5, t, 40, 'revise', s, 1, 'planned', 'Spaced revision (+1d / +3d)'));
  add(9, '16:00', 60, 'test', 0, 2, 'planned', 'Timed mock test');
  for (let d = 14; d <= 16; d += 1) {
    add(d, '17:00', 40, 'final-revise', d % 2, 2, 'planned', 'Light revision only');
    add(d, '18:00', 30, 'final-revise', (d + 1) % 4, 3, 'planned', 'Review exam-day checklist');
  }

  const exams = [
    { dateKey: key(17), title: 'Calculus Final', revisionDays: 3 },
    { dateKey: key(20), title: 'Algorithms Final', revisionDays: 2 },
  ];
  return { sessions, exams, initialDate: key(10), examDateKey: key(17) };
}

export const DEMO_QUEUE = [
  { time: '17:00', title: 'Differentiation Rules', subject: 'Calculus', type: 'learn', done: true },
  { time: '18:00', title: 'Sorting & Divide-and-Conquer', subject: 'Algorithms', type: 'learn', done: false },
  { time: '19:15', title: 'Limits & Continuity', subject: 'Calculus', type: 'revise', done: false },
];

export const DEMO_TIMETABLE_ROWS = [
  { code: 'MA101', name: 'Engineering Mathematics', date: 'Mon 21 Dec', time: '10:00 – 12:00' },
  { code: 'CS102', name: 'Data Structures', date: 'Mon 21 Dec', time: '14:00 – 16:00' },
  { code: 'PH103', name: 'Applied Physics', date: 'Tue 22 Dec', time: '14:00 – 16:00' },
  { code: 'EC104', name: 'Digital Electronics', date: 'Wed 23 Dec', time: '10:00 – 12:00' },
  { code: 'CS105', name: 'Operating Systems', date: 'Thu 24 Dec', time: '14:00 – 16:00' },
  { code: 'CS106', name: 'Computer Networks', date: 'Fri 25 Dec', time: '10:00 – 12:00' },
];

export const DEMO_FILES = [
  { name: 'Unit 2 handwritten notes.pdf', meta: 'Calculus · 2.4 MB', kind: 'pdf' },
  { name: 'Sorting cheat-sheet.md', meta: 'Algorithms · 6 KB', kind: 'note' },
  { name: 'Previous year papers.pdf', meta: 'Physics · 5.1 MB', kind: 'pdf' },
  { name: 'Lab viva questions.docx', meta: 'Electronics · 180 KB', kind: 'doc' },
  { name: 'Formula sheet.pdf', meta: 'Calculus · 640 KB', kind: 'pdf' },
  { name: 'Revision checklist.md', meta: 'All subjects · 3 KB', kind: 'note' },
];

export const FEATURE_TABS = [
  {
    id: 'plan',
    label: 'Smart Plan',
    caption: 'Sessions are auto-placed around prerequisites, with a revision window reserved before every exam.',
  },
  {
    id: 'timetable',
    label: 'Exam Timetable',
    caption: 'Upload a photo or PDF of your timetable. StepPrep reads every exam with its real start and end time.',
  },
  {
    id: 'dashboard',
    label: 'Dashboard',
    caption: 'A live countdown, today’s queue and a nudge to keep you going, all in one place.',
  },
  {
    id: 'library',
    label: 'Library & AI',
    caption: 'Keep notes and PDFs together and jump to your favourite AI assistant when you are stuck.',
  },
];
