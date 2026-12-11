const request = require('supertest');
const app = require('../src/app');

describe('Tests, QuestionLogs, and Analytics Aggregations', () => {
  it('computes overview, score trends, weak topics, planned vs actual time, and readiness', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send({
      name: 'Siddharth Rao',
      email: 'sid@example.com',
      password: 'password123',
    });

    const subRes = await agent.post('/api/v1/subjects').send({
      name: 'Operating Systems',
      code: 'CS401',
      colorTag: 'teal',
    });
    const subjectId = subRes.body.data.subject._id;

    const futureDate = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const examRes = await agent.post('/api/v1/exams').send({
      subject: subjectId,
      title: 'OS End Term',
      type: 'final',
      date: futureDate,
      startTime: '09:00',
      durationMin: 180,
      maxMarks: 100,
      targetMarks: 85,
    });
    const examId = examRes.body.data.exam._id;

    const unitRes = await agent.post('/api/v1/units').send({
      subject: subjectId,
      title: 'Unit 1: Memory',
    });
    const topicRes = await agent.post('/api/v1/topics').send({
      subject: subjectId,
      unit: unitRes.body.data.unit._id,
      title: 'Paging and Virtual Memory',
      estimatedHours: 2,
      weightage: 30,
      confidence: 2,
      status: 'studied',
    });
    const topicId = topicRes.body.data.topic._id;

    // Generate plan and complete a session
    const planRes = await agent.post('/api/v1/plans/generate').send({});
    expect(planRes.status).toBe(201);
    if (planRes.body.data.sessions.length > 0) {
      await agent.post(`/api/v1/sessions/${planRes.body.data.sessions[0]._id}/complete`).send({
        actualMinutes: 45,
        confidence: 3,
      });
    }

    // Log a test with topic breakdown
    const testRes = await agent.post('/api/v1/tests').send({
      subject: subjectId,
      exam: examId,
      title: 'Mock Test 1',
      kind: 'mock',
      date: new Date().toISOString().slice(0, 10),
      marksObtained: 64,
      totalMarks: 100,
      topicBreakdown: [{ topic: topicId, correct: 4, incorrect: 6, marks: 10 }],
    });
    expect(testRes.status).toBe(201);

    // Log past paper questions
    const qRes = await agent.post('/api/v1/questions').send({
      topic: topicId,
      source: '2024 Past Paper',
      attempted: 10,
      correct: 4,
      date: new Date().toISOString().slice(0, 10),
    });
    expect(qRes.status).toBe(201);

    // Check all 5 analytics endpoints
    const [ov, sc, tp, tm, rd] = await Promise.all([
      agent.get('/api/v1/analytics/overview'),
      agent.get('/api/v1/analytics/scores'),
      agent.get('/api/v1/analytics/topics'),
      agent.get('/api/v1/analytics/time'),
      agent.get('/api/v1/analytics/readiness'),
    ]);

    expect(ov.status).toBe(200);
    expect(ov.body.data.syllabusCoverage).toHaveLength(1);
    expect(ov.body.data.syllabusCoverage[0].weightedCoveragePct).toBe(100);

    expect(sc.status).toBe(200);
    expect(sc.body.data.scoreTrend).toHaveLength(1);
    expect(sc.body.data.examComparison[0].averagePct).toBe(64);

    expect(tp.status).toBe(200);
    expect(tp.body.data.topicPerformance[0].accuracyPct).toBe(40); // (4+4)/(10+10) = 40%
    expect(tp.body.data.topicPerformance[0].label).toBe('weak');
    expect(tp.body.data.weakAreas[0].topicId).toBe(topicId);

    expect(tm.status).toBe(200);
    expect(tm.body.data.weeklyComparison.length).toBeGreaterThanOrEqual(1);

    expect(rd.status).toBe(200);
    expect(rd.body.data.exams).toHaveLength(1);
    expect(rd.body.data.exams[0].readinessScore).toBeGreaterThan(0);
    expect(rd.body.data.exams[0].inputs.weightedCoverage).toBe(100);
    expect(rd.body.data.exams[0].predictedRange.isEstimate).toBe(true);
  });
});
