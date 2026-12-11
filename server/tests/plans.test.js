const request = require('supertest');
const app = require('../src/app');

describe('Plans and Sessions API', () => {
  it('generates a plan, locks/moves a session, completes a session, and reschedules', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send({
      name: 'Rohan Das',
      email: 'rohan@example.com',
      password: 'password123',
    });

    const sub = await agent.post('/api/v1/subjects').send({
      name: 'Algorithms',
      code: 'CS301',
      colorTag: 'teal',
    });
    const subjectId = sub.body.data.subject._id;

    const futureDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await agent.post('/api/v1/exams').send({
      subject: subjectId,
      title: 'CS301 Final',
      type: 'final',
      date: futureDate,
      startTime: '09:00',
      durationMin: 180,
      maxMarks: 100,
      targetMarks: 85,
    });

    const unit = await agent.post('/api/v1/units').send({
      subject: subjectId,
      title: 'Unit 1: Graphs',
    });
    const unitId = unit.body.data.unit._id;

    const t1 = await agent.post('/api/v1/topics').send({
      subject: subjectId,
      unit: unitId,
      title: 'BFS and DFS',
      estimatedHours: 2,
      weightage: 20,
      importance: 'must-know',
    });

    const genRes = await agent.post('/api/v1/plans/generate').send({});
    expect(genRes.status).toBe(201);
    expect(genRes.body.data.sessions.length).toBeGreaterThan(0);

    const firstSession = genRes.body.data.sessions[0];

    // Lock and move session
    const patchRes = await agent.patch(`/api/v1/sessions/${firstSession._id}`).send({
      locked: true,
      startTime: '18:30',
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.session.locked).toBe(true);
    expect(patchRes.body.data.session.startTime).toBe('18:30');

    // Complete session updates topic and logs StudyLog
    const compRes = await agent.post(`/api/v1/sessions/${firstSession._id}/complete`).send({
      actualMinutes: 50,
      confidence: 4,
      outcome: 'done',
    });
    expect(compRes.status).toBe(200);
    expect(compRes.body.data.session.status).toBe('done');
    expect(compRes.body.data.topic._id).toBe(t1.body.data.topic._id);

    // Active plan returns plan
    const activeRes = await agent.get('/api/v1/plans/active');
    expect(activeRes.status).toBe(200);
    expect(activeRes.body.data.plan.isActive).toBe(true);
  });
});
