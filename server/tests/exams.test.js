const request = require('supertest');
const app = require('../src/app');

async function createAuthedAgent(email, name = 'Student') {
  const agent = request.agent(app);
  await agent.post('/api/v1/auth/register').send({
    name,
    email,
    password: 'password123',
  });
  return agent;
}

describe('Subjects and Exams API', () => {
  it('supports CRUD, clash warnings, past-date confirmation, and ownership isolation', async () => {
    const userA = await createAuthedAgent('a@example.com', 'User A');
    const userB = await createAuthedAgent('b@example.com', 'User B');

    // Create subjects for User A
    const subRes = await userA.post('/api/v1/subjects').send({
      name: 'Linear Algebra',
      code: 'MATH201',
      colorTag: 'teal',
    });
    expect(subRes.status).toBe(201);
    const subjectId = subRes.body.data.subject._id;

    // User B cannot access User A's subject
    const isolatedSub = await userB.get(`/api/v1/subjects/${subjectId}`);
    expect(isolatedSub.status).toBe(404);

    // Past exam date requires confirmation
    const pastRes = await userA.post('/api/v1/exams').send({
      subject: subjectId,
      title: 'Past Quiz',
      type: 'unit test',
      date: '2020-01-10',
      startTime: '09:00',
      durationMin: 60,
      maxMarks: 25,
      targetMarks: 20,
    });
    expect(pastRes.status).toBe(422);
    expect(pastRes.body.error.code).toBe('PAST_DATE_CONFIRMATION_REQUIRED');

    // Future exams with time clash
    const exam1 = await userA.post('/api/v1/exams').send({
      subject: subjectId,
      title: 'Midterm Paper 1',
      type: 'midterm',
      date: '2027-03-15',
      startTime: '09:00',
      durationMin: 120,
      maxMarks: 100,
      targetMarks: 85,
    });
    expect(exam1.status).toBe(201);

    const exam2 = await userA.post('/api/v1/exams').send({
      subject: subjectId,
      title: 'Midterm Paper 2',
      type: 'midterm',
      date: '2027-03-15',
      startTime: '10:00',
      durationMin: 90,
      maxMarks: 100,
      targetMarks: 80,
    });
    expect(exam2.status).toBe(201);
    expect(exam2.body.data.warnings.some((w) => w.kind === 'clash')).toBe(true);

    // User B cannot delete User A's exam
    const isolatedExam = await userB.delete(`/api/v1/exams/${exam1.body.data.exam._id}`);
    expect(isolatedExam.status).toBe(404);

    // Deleting subject cascades to exams
    const delSub = await userA.delete(`/api/v1/subjects/${subjectId}`);
    expect(delSub.status).toBe(200);

    const listExamsAfter = await userA.get('/api/v1/exams');
    expect(listExamsAfter.status).toBe(200);
    expect(listExamsAfter.body.data.exams).toHaveLength(0);
  });
});
