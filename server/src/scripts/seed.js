const bcrypt = require('bcryptjs');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Subject = require('../models/Subject');
const Exam = require('../models/Exam');
const Unit = require('../models/Unit');
const Topic = require('../models/Topic');
const Plan = require('../models/Plan');
const Session = require('../models/Session');
const Note = require('../models/Note');
const Flashcard = require('../models/Flashcard');
const TestAttempt = require('../models/TestAttempt');
const QuestionLog = require('../models/QuestionLog');
const StudyLog = require('../models/StudyLog');
const { generatePlan } = require('../services/plannerService');
const { parseDateString, todayDateKey, addDaysKey } = require('../utils/dateUtils');

const DEMO_EMAIL = 'demo@stepprep.local';
const DEMO_PASSWORD = 'StepPrepDemo2026!';

async function seedDemoData() {
  const existing = await User.findOne({ email: DEMO_EMAIL });
  if (existing) {
    return { email: DEMO_EMAIL, password: DEMO_PASSWORD, alreadyExisted: true };
  }

  const todayKey = todayDateKey();
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const user = await User.create({
    name: 'Ananya Verma',
    email: DEMO_EMAIL,
    passwordHash,
    gradeOrCourse: 'B.Tech Computer Science, Semester 4',
    goal: 'Score 85+ in Linear Algebra and Algorithms finals with a full 7-day revision window',
    availability: { mon: 3, tue: 3, wed: 3, thu: 3, fri: 3, sat: 5, sun: 3 },
    sessionLength: 50,
    breakLength: 10,
    preferredTime: 'evening',
    onboardingCompleted: true,
  });

  const [subMath, subAlgo] = await Subject.create([
    { user: user._id, name: 'Linear Algebra', code: 'MATH204', colorTag: 'teal', order: 0 },
    { user: user._id, name: 'Algorithms & Data Structures', code: 'CS202', colorTag: 'ochre', order: 1 },
  ]);

  const [examMath, examAlgo] = await Exam.create([
    {
      user: user._id,
      subject: subMath._id,
      title: 'MATH204 End Semester Examination',
      type: 'final',
      date: parseDateString(addDaysKey(todayKey, 16)),
      startTime: '09:30',
      durationMin: 180,
      maxMarks: 100,
      targetMarks: 85,
      revisionDays: 4,
    },
    {
      user: user._id,
      subject: subAlgo._id,
      title: 'CS202 End Semester Examination',
      type: 'final',
      date: parseDateString(addDaysKey(todayKey, 20)),
      startTime: '14:00',
      durationMin: 180,
      maxMarks: 100,
      targetMarks: 88,
      revisionDays: 5,
    },
  ]);

  const [uMath1, uAlgo1] = await Unit.create([
    { user: user._id, subject: subMath._id, title: 'Unit 1: Vector Spaces & Eigenvalues', order: 0 },
    { user: user._id, subject: subAlgo._id, title: 'Unit 1: Trees & Graphs', order: 0 },
  ]);

  const tVec = await Topic.create({
    user: user._id,
    subject: subMath._id,
    unit: uMath1._id,
    title: 'Matrix Row Reduction & Rank',
    estimatedHours: 2,
    difficulty: 2,
    weightage: 15,
    importance: 'must-know',
    status: 'studied',
    confidence: 4,
    order: 0,
    lastStudiedAt: parseDateString(addDaysKey(todayKey, -3)),
  });

  const tBasis = await Topic.create({
    user: user._id,
    subject: subMath._id,
    unit: uMath1._id,
    title: 'Vector Spaces & Linear Independence',
    estimatedHours: 2.5,
    difficulty: 3,
    weightage: 20,
    importance: 'must-know',
    status: 'not_started',
    confidence: 3,
    prerequisites: [tVec._id],
    order: 1,
  });

  const tEigen = await Topic.create({
    user: user._id,
    subject: subMath._id,
    unit: uMath1._id,
    title: 'Eigenvalues, Eigenvectors & Diagonalization',
    estimatedHours: 3,
    difficulty: 4,
    weightage: 30,
    importance: 'must-know',
    status: 'not_started',
    confidence: 2,
    prerequisites: [tBasis._id],
    order: 2,
  });

  const tRecursion = await Topic.create({
    user: user._id,
    subject: subAlgo._id,
    unit: uAlgo1._id,
    title: 'Asymptotic Analysis & Recurrence Relations',
    estimatedHours: 2,
    difficulty: 2,
    weightage: 15,
    importance: 'must-know',
    status: 'studied',
    confidence: 5,
    order: 0,
    lastStudiedAt: parseDateString(addDaysKey(todayKey, -2)),
  });

  const tGraphs = await Topic.create({
    user: user._id,
    subject: subAlgo._id,
    unit: uAlgo1._id,
    title: 'BFS, DFS & Topological Sort',
    estimatedHours: 2.5,
    difficulty: 3,
    weightage: 25,
    importance: 'must-know',
    status: 'not_started',
    confidence: 3,
    prerequisites: [tRecursion._id],
    order: 1,
  });

  const tShortest = await Topic.create({
    user: user._id,
    subject: subAlgo._id,
    unit: uAlgo1._id,
    title: 'Dijkstra & Bellman-Ford Shortest Paths',
    estimatedHours: 3,
    difficulty: 4,
    weightage: 25,
    importance: 'must-know',
    status: 'not_started',
    confidence: 2,
    prerequisites: [tGraphs._id],
    order: 2,
  });

  const allTopics = [tVec, tBasis, tEigen, tRecursion, tGraphs, tShortest];
  const planData = generatePlan({
    user: user.toObject(),
    exams: [examMath.toObject(), examAlgo.toObject()],
    subjects: [subMath.toObject(), subAlgo.toObject()],
    topics: allTopics.map((t) => t.toObject()),
    startDateKey: todayKey,
    version: 1,
  });

  const plan = await Plan.create({
    user: user._id,
    version: 1,
    generatedAt: new Date(),
    paramsSnapshot: { startDateKey: todayKey },
    atRiskReport: planData.atRiskReport,
    workloadWarnings: planData.workloadWarnings,
    isActive: true,
  });

  const createdSessions = await Session.insertMany(
    planData.sessions.map((s) => ({
      user: user._id,
      plan: plan._id,
      exam: s.exam,
      subject: s.subject,
      topic: s.topic,
      type: s.type,
      date: parseDateString(s.dateKey),
      dateKey: s.dateKey,
      startTime: s.startTime,
      durationMin: s.durationMin,
      status: 'planned',
      locked: false,
      notes: s.notes || '',
    }))
  );

  await Note.create([
    {
      user: user._id,
      subject: subMath._id,
      topic: tEigen._id,
      title: 'Characteristic Polynomial & Trace Rules',
      bodyMarkdown:
        '# Eigenvalue Checks\n- Sum of eigenvalues equals matrix **trace**\n- Product of eigenvalues equals **determinant**\n- Solve `det(A - lambda*I) = 0` first.',
      tags: ['formula', 'high-yield'],
      pinned: true,
    },
    {
      user: user._id,
      subject: subAlgo._id,
      topic: tShortest._id,
      title: 'Shortest Path Algorithm Comparison',
      bodyMarkdown:
        '# Choosing the Algorithm\n- Unweighted graph: use **BFS** in `O(V + E)`\n- Non-negative weights: use **Dijkstra**\n- Negative edges: use **Bellman-Ford**.',
      tags: ['fact', 'complexity'],
      pinned: true,
    },
  ]);

  await Flashcard.create([
    {
      user: user._id,
      topic: tEigen._id,
      front: 'When is an n x n matrix diagonalizable?',
      back: 'When it has n linearly independent eigenvectors (all geometric multiplicities equal algebraic multiplicities).',
    },
    {
      user: user._id,
      topic: tGraphs._id,
      front: 'Which graphs admit a topological ordering?',
      back: 'Only Directed Acyclic Graphs (DAGs). Any directed cycle prevents a topological sort.',
    },
  ]);

  await TestAttempt.create([
    {
      user: user._id,
      subject: subMath._id,
      exam: examMath._id,
      title: 'MATH204 Unit Quiz 1',
      kind: 'class',
      date: parseDateString(addDaysKey(todayKey, -7)),
      marksObtained: 19,
      totalMarks: 25,
      durationMin: 45,
      topicBreakdown: [{ topic: tVec._id, correct: 8, incorrect: 2, marks: 19 }],
      remarks: 'Good row reduction speed; watch sign errors in determinants.',
    },
    {
      user: user._id,
      subject: subMath._id,
      exam: examMath._id,
      title: 'MATH204 Mock Paper 1',
      kind: 'mock',
      date: parseDateString(addDaysKey(todayKey, -2)),
      marksObtained: 72,
      totalMarks: 100,
      durationMin: 150,
      topicBreakdown: [
        { topic: tVec._id, correct: 9, incorrect: 1, marks: 25 },
        { topic: tEigen._id, correct: 3, incorrect: 5, marks: 15 },
      ],
      remarks: 'Need extra practice on diagonalization proofs.',
    },
  ]);

  await QuestionLog.create([
    {
      user: user._id,
      topic: tEigen._id,
      source: '2024 End-Term Paper',
      attempted: 10,
      correct: 4,
      date: parseDateString(addDaysKey(todayKey, -1)),
    },
  ]);

  if (createdSessions.length > 0) {
    await StudyLog.create([
      {
        user: user._id,
        session: createdSessions[0]._id,
        topic: tVec._id,
        minutes: 55,
        date: parseDateString(addDaysKey(todayKey, -2)),
      },
      {
        user: user._id,
        session: createdSessions[0]._id,
        topic: tRecursion._id,
        minutes: 50,
        date: parseDateString(addDaysKey(todayKey, -1)),
      },
    ]);
  }

  return { email: DEMO_EMAIL, password: DEMO_PASSWORD, alreadyExisted: false };
}

if (require.main === module) {
  connectDB()
    .then(() => seedDemoData())
    .then((info) => {
      console.log('Seed complete:', info);
      return disconnectDB();
    })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = {
  seedDemoData,
  DEMO_EMAIL,
  DEMO_PASSWORD,
};
