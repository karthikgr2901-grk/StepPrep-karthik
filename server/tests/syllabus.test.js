const request = require('supertest');
const app = require('../src/app');

describe('Syllabus, Units, Topics, and Prerequisite Graph API', () => {
  it('parses syllabus text, confirms units/topics, rejects cycles with topic names, and bulk updates status', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send({
      name: 'Meera Nair',
      email: 'meera@example.com',
      password: 'password123',
    });

    const subRes = await agent.post('/api/v1/subjects').send({
      name: 'Calculus',
      code: 'MATH101',
      colorTag: 'teal',
    });
    const subjectId = subRes.body.data.subject._id;

    // Parse pasted syllabus text
    const parseRes = await agent.post('/api/v1/syllabus/parse').send({
      text: `Unit 1: Limits and Derivatives
1. Limits and Continuity
2. Differentiation Rules
3. Integration Basics`,
    });
    expect(parseRes.status).toBe(200);
    expect(parseRes.body.data.draft.units).toHaveLength(1);
    expect(parseRes.body.data.draft.units[0].topics).toHaveLength(3);

    // Confirm syllabus into DB
    const confirmRes = await agent.post('/api/v1/syllabus/confirm').send({
      subject: subjectId,
      units: parseRes.body.data.draft.units,
    });
    expect(confirmRes.status).toBe(201);
    const topics = confirmRes.body.data.topics;
    expect(topics).toHaveLength(3);

    const [t1, t2, t3] = topics;

    // Valid prerequisites: t2 depends on t1, t3 depends on t2
    const p1 = await agent
      .put(`/api/v1/topics/${t2._id}/prerequisites`)
      .send({ prerequisites: [t1._id] });
    expect(p1.status).toBe(200);

    const p2 = await agent
      .put(`/api/v1/topics/${t3._id}/prerequisites`)
      .send({ prerequisites: [t2._id] });
    expect(p2.status).toBe(200);

    // Cycle: t1 depends on t3 -> cycle t1 -> t3 -> t2 -> t1
    const cycleRes = await agent
      .put(`/api/v1/topics/${t1._id}/prerequisites`)
      .send({ prerequisites: [t3._id] });
    expect(cycleRes.status).toBe(422);
    expect(cycleRes.body.error.code).toBe('PREREQUISITE_CYCLE');
    expect(cycleRes.body.error.message).toContain('Limits and Continuity');
    expect(cycleRes.body.error.message).toContain('Integration Basics');

    // Graph endpoint returns suggestions & edges
    const graphRes = await agent.get(`/api/v1/subjects/${subjectId}/graph`);
    expect(graphRes.status).toBe(200);
    expect(graphRes.body.data.edges).toHaveLength(2);

    // Bulk status update
    const bulkRes = await agent.patch('/api/v1/topics/bulk-status').send({
      topicIds: [t1._id, t2._id],
      status: 'studied',
      confidence: 4,
    });
    expect(bulkRes.status).toBe(200);
    expect(bulkRes.body.data.modifiedCount).toBe(2);
  });
});
