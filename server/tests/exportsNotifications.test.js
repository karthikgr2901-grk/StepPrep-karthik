const request = require('supertest');
const app = require('../src/app');

describe('Notifications and Exports API', () => {
  it('generates reminders, marks notification read, and exports .ics and .pdf', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send({
      name: 'Devika Menon',
      email: 'devika@example.com',
      password: 'password123',
    });

    const sub = await agent.post('/api/v1/subjects').send({ name: 'Biology', colorTag: 'moss' });
    const subjectId = sub.body.data.subject._id;
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    await agent.post('/api/v1/exams').send({
      subject: subjectId,
      title: 'Bio Midterm',
      type: 'midterm',
      date: tomorrow,
      startTime: '09:00',
      durationMin: 120,
      maxMarks: 100,
      targetMarks: 80,
    });

    const unit = await agent.post('/api/v1/units').send({ subject: subjectId, title: 'Unit 1' });
    await agent.post('/api/v1/topics').send({
      subject: subjectId,
      unit: unit.body.data.unit._id,
      title: 'Cell Division',
      estimatedHours: 1,
    });

    await agent.post('/api/v1/plans/generate').send({});

    // Notifications sync
    const notifRes = await agent.get('/api/v1/notifications');
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.notifications.length).toBeGreaterThanOrEqual(1);

    const firstId = notifRes.body.data.notifications[0]._id;
    const readRes = await agent.patch(`/api/v1/notifications/${firstId}/read`);
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.notification.readAt).toBeTruthy();

    // ICS export
    const icsRes = await agent.get('/api/v1/calendar.ics');
    expect(icsRes.status).toBe(200);
    expect(icsRes.headers['content-type']).toContain('text/calendar');
    expect(icsRes.text).toContain('BEGIN:VCALENDAR');
    expect(icsRes.text).toContain('Bio Midterm');

    // PDF export
    const pdfRes = await agent.get('/api/v1/plans/export.pdf');
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
  });
});
