const request = require('supertest');
const app = require('../src/app');

describe('Notes and Flashcards API', () => {
  it('supports note CRUD, search, pinning, and flashcard spaced repetition review', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send({
      name: 'Kavya Iyer',
      email: 'kavya@example.com',
      password: 'password123',
    });

    const subRes = await agent.post('/api/v1/subjects').send({
      name: 'Organic Chemistry',
      code: 'CHEM201',
      colorTag: 'moss',
    });
    const subjectId = subRes.body.data.subject._id;

    const unitRes = await agent.post('/api/v1/units').send({
      subject: subjectId,
      title: 'Unit 1: Alkanes',
    });
    const topicRes = await agent.post('/api/v1/topics').send({
      subject: subjectId,
      unit: unitRes.body.data.unit._id,
      title: 'Isomerism',
    });
    const topicId = topicRes.body.data.topic._id;

    // Create and search notes
    const noteRes = await agent.post('/api/v1/notes').send({
      subject: subjectId,
      topic: topicId,
      title: 'Structural Isomers Formula Sheet',
      bodyMarkdown: '# Key Rule\nCount carbon chain length first.',
      tags: ['formula', 'high-yield'],
      pinned: true,
    });
    expect(noteRes.status).toBe(201);

    const searchRes = await agent.get('/api/v1/notes?q=Isomers&pinned=true');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.notes).toHaveLength(1);

    // Create and review flashcard
    const fcRes = await agent.post('/api/v1/flashcards').send({
      topic: topicId,
      front: 'What is structural isomerism?',
      back: 'Same molecular formula, different connectivity.',
    });
    expect(fcRes.status).toBe(201);

    const revRes = await agent
      .post(`/api/v1/flashcards/${fcRes.body.data.flashcard._id}/review`)
      .send({ quality: 4 });
    expect(revRes.status).toBe(200);
    expect(revRes.body.data.flashcard.intervalDays).toBeGreaterThanOrEqual(4);
  });
});
