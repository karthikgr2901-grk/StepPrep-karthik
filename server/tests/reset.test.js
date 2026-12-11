const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const { Subject, Exam, Unit, Topic, Session, Plan, StudyLog, QuestionLog, Notification, Flashcard, TestAttempt, Note, LibraryItem } = Object.fromEntries(
  ['Subject', 'Exam', 'Unit', 'Topic', 'Session', 'Plan', 'StudyLog', 'QuestionLog', 'Notification', 'Flashcard', 'TestAttempt', 'Note', 'LibraryItem'].map((n) => [n, require(`../src/models/${n}`)])
);

async function seed(email = 'reset@example.com') {
  const agent = request.agent(app);
  const reg = await agent.post('/api/v1/auth/register').send({ name: 'Reset Tester', email, password: 'password123' });
  const user = reg.body.data.user._id;
  const mk = async (name) => {
    const subject = await Subject.create({ user, name, code: name.slice(0, 3).toUpperCase() });
    const unit = await Unit.create({ user, subject: subject._id, title: 'Unit 1' });
    const topics = await Topic.insertMany([1, 2, 3].map((i) => ({ user, subject: subject._id, unit: unit._id, title: `${name} topic ${i}` })));
    const exam = await Exam.create({ user, subject: subject._id, title: `${name} exam`, type: 'final', date: new Date('2026-12-30'), startTime: '10:00', durationMin: 120, maxMarks: 100, targetMarks: 80 });
    return { subject, unit, topics, exam };
  };
  const a = await mk('Calculus');
  const b = await mk('Physics');
  const plan = await Plan.create({ user, version: 1, atRiskReport: [{ topicId: String(a.topics[0]._id), topicTitle: 't', subjectId: String(a.subject._id), hoursShort: 1, reason: 'r' }] });
  await Session.insertMany(
    [a, b].flatMap((x) => x.topics.map((t) => ({ user, plan: plan._id, exam: x.exam._id, subject: x.subject._id, topic: t._id, date: new Date('2026-12-20'), dateKey: '2026-12-20', durationMin: 45 })))
  );
  await StudyLog.create({ user, topic: a.topics[0]._id, minutes: 30, date: new Date() });
  await QuestionLog.create({ user, topic: a.topics[0]._id, source: 'book', attempted: 10, correct: 7, date: new Date() });
  await Notification.create({ user, type: 'daily_sessions', dedupeKey: 'k1', message: 'Study today' });
  await Flashcard.create({ user, topic: a.topics[0]._id, front: 'f', back: 'b' });
  await TestAttempt.create({ user, subject: a.subject._id, exam: a.exam._id, title: 'Mock 1', date: new Date(), marksObtained: 40, totalMarks: 50, topicBreakdown: [{ topic: a.topics[0]._id, correct: 3, incorrect: 1, marks: 3 }] });
  await Note.create({ user, subject: a.subject._id, topic: a.topics[0]._id, title: 'My note', bodyMarkdown: 'hello' });
  await LibraryItem.create({ user, kind: 'file', type: 'Timetable', category: 'document', title: 'tt', originalName: 'tt.pdf', storedName: 'x.pdf', mime: 'application/pdf', ext: '.pdf', size: 10, subject: a.subject._id });
  return { agent, user, a, b };
}

const counts = async () => ({
  subjects: await Subject.countDocuments(),
  exams: await Exam.countDocuments(),
  units: await Unit.countDocuments(),
  topics: await Topic.countDocuments(),
  sessions: await Session.countDocuments(),
  plans: await Plan.countDocuments(),
  studyLogs: await StudyLog.countDocuments(),
  notifications: await Notification.countDocuments(),
  flashcards: await Flashcard.countDocuments(),
  tests: await TestAttempt.countDocuments(),
  notes: await Note.countDocuments(),
  library: await LibraryItem.countDocuments(),
});

describe('Reset and start fresh', () => {
  it('previews exact counts and lists what is kept', async () => {
    const { agent } = await seed();
    const res = await agent.get('/api/v1/reset/preview?scope=everything');
    expect(res.status).toBe(200);
    expect(res.body.data.counts).toMatchObject({ subjects: 2, exams: 2, topics: 6, sessions: 6 });
    expect(res.body.data.kept).toMatchObject({ flashcards: 1, tests: 1, notes: 1, libraryItems: 1 });
  });

  it('"Clear exam timetable" deletes exams and their generated plan only', async () => {
    const { agent } = await seed();
    const res = await agent.post('/api/v1/reset').send({ scope: 'exams', confirm: true });
    expect(res.status).toBe(200);
    const c = await counts();
    expect(c).toMatchObject({ exams: 0, sessions: 0, plans: 0, notifications: 0, subjects: 2, topics: 6, units: 2, flashcards: 1, tests: 1, notes: 1, library: 1 });
    expect((await TestAttempt.findOne()).exam).toBeNull();
  });

  it('"Clear syllabus" removes topics and their sessions but keeps subjects, exams, notes and flashcards', async () => {
    const { agent, a } = await seed();
    const res = await agent.post('/api/v1/reset').send({ scope: 'syllabus', confirm: true });
    expect(res.status).toBe(200);
    const c = await counts();
    expect(c).toMatchObject({ topics: 0, units: 0, sessions: 0, studyLogs: 0, subjects: 2, exams: 2, flashcards: 1, tests: 1, notes: 1 });
    expect(await QuestionLog.countDocuments()).toBe(0);
    expect((await Flashcard.findOne()).topic).toBeNull();
    expect((await Note.findOne()).topic).toBeNull();
    expect((await TestAttempt.findOne()).topicBreakdown).toHaveLength(0);
    expect((await Plan.findOne()).atRiskReport).toHaveLength(0);
    expect(String((await Note.findOne()).subject)).toBe(String(a.subject._id));
  });

  it('syllabus of a single subject leaves the other subject alone', async () => {
    const { agent, a, b } = await seed();
    await agent.post('/api/v1/reset').send({ scope: 'syllabus', subjectId: String(a.subject._id), confirm: true });
    expect(await Topic.countDocuments({ subject: a.subject._id })).toBe(0);
    expect(await Topic.countDocuments({ subject: b.subject._id })).toBe(3);
    expect(await Session.countDocuments({ subject: b.subject._id })).toBe(3);
  });

  it('"Delete subject and its syllabus" removes just that subject and detaches notes', async () => {
    const { agent, a } = await seed();
    const res = await agent.post('/api/v1/reset').send({ scope: 'subject', subjectId: String(a.subject._id), confirm: true });
    expect(res.status).toBe(200);
    const c = await counts();
    expect(c).toMatchObject({ subjects: 1, exams: 1, topics: 3, sessions: 3, notes: 1, library: 1, flashcards: 1, tests: 1 });
    expect((await Note.findOne()).subject).toBeNull();
    expect((await LibraryItem.findOne()).subject).toBeNull();
  });

  it('"Reset everything" needs the word RESET and keeps account, library, notes, flashcards and tests', async () => {
    const { agent } = await seed();
    const refused = await agent.post('/api/v1/reset').send({ scope: 'everything', confirm: 'nope' });
    expect(refused.status).toBe(400);
    expect(await Subject.countDocuments()).toBe(2);
    const res = await agent.post('/api/v1/reset').send({ scope: 'everything', confirm: 'RESET' });
    expect(res.status).toBe(200);
    const c = await counts();
    expect(c).toMatchObject({ subjects: 0, exams: 0, topics: 0, units: 0, sessions: 0, plans: 0, studyLogs: 0, notifications: 0, flashcards: 1, tests: 1, notes: 1, library: 1 });
    expect((await agent.get('/api/v1/auth/me')).status).toBe(200);
    const tests = await TestAttempt.findOne();
    expect(tests.subject).toBeNull();
  });

  it('optionally deletes flashcards and test history too', async () => {
    const { agent } = await seed();
    await agent.post('/api/v1/reset').send({ scope: 'everything', confirm: 'RESET', includeLearning: true });
    const c = await counts();
    expect(c).toMatchObject({ flashcards: 0, tests: 0, notes: 1, library: 1 });
  });

  it('undo restores everything exactly, and expired or foreign batches are refused', async () => {
    const { agent } = await seed();
    const before = await counts();
    const res = await agent.post('/api/v1/reset').send({ scope: 'everything', confirm: 'RESET', includeLearning: true });
    expect(await counts()).not.toEqual(before);
    const undo = await agent.post('/api/v1/reset/undo').send({ batchId: res.body.data.batchId });
    expect(undo.status).toBe(200);
    expect(await counts()).toEqual(before);
    expect((await Flashcard.findOne()).topic).not.toBeNull();

    const other = request.agent(app);
    await other.post('/api/v1/auth/register').send({ name: 'Other', email: 'other@example.com', password: 'password123' });
    const res2 = await agent.post('/api/v1/reset').send({ scope: 'exams', confirm: true });
    expect((await other.post('/api/v1/reset/undo').send({ batchId: res2.body.data.batchId })).status).toBe(404);
    await mongoose.connection.collection('resetbatches').updateOne({ _id: new mongoose.Types.ObjectId(res2.body.data.batchId) }, { $set: { createdAt: new Date(Date.now() - 60000) } });
    expect((await agent.post('/api/v1/reset/undo').send({ batchId: res2.body.data.batchId })).status).toBe(410);
  });

  it('only touches the signed-in student', async () => {
    const { agent } = await seed();
    const other = await seed('second@example.com');
    await agent.post('/api/v1/reset').send({ scope: 'everything', confirm: 'RESET' });
    expect(await Subject.countDocuments({ user: other.user })).toBe(2);
    expect(await Exam.countDocuments({ user: other.user })).toBe(2);
  });

  it('exports a JSON backup of what would be deleted', async () => {
    const { agent } = await seed();
    const res = await agent.get('/api/v1/reset/backup?scope=everything');
    expect(res.status).toBe(200);
    expect(res.body.data.data.Subject).toHaveLength(2);
    expect(res.body.data.data.Topic).toHaveLength(6);
  });
});
