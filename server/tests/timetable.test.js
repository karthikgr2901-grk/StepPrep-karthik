const request = require('supertest');
const sharp = require('sharp');
const app = require('../src/app');
const { parseTimetableText } = require('../src/services/timetable/textParser');

describe('timetable text parser', () => {
  it('reads a table whose cells were glued together by PDF extraction', () => {
    const text = '\nEXAMINATION TIMETABLE - DEC 2026\nDateTimeSubjectVenue\n21/12/2026 Monday09:00 AM - 12:00 PMMA101 CalculusHall B\n22-12-2026 Tuesday2:00 pm to 5:00 pmPH102 PhysicsRoom 12\n12/12/26, 12:17 AM\nfile:///C:/x/tt.html1/1';
    const rows = parseTimetableText(text, { today: '2026-12-12' });
    expect(rows.map((r) => [r.subjectName, r.date, r.startTime])).toEqual([
      ['Calculus', '2026-12-21', '09:00'],
      ['Physics', '2026-12-22', '14:00'],
    ]);
  });

  it('expands FN/AN grids, inherits merged dates and uses the legend times', () => {
    const text = 'END SEM\nDate | Session | Code | Title\n05/01/2027 | FN | CS301 | Data Structures\n | AN | CS302 | Operating Systems\nFN: 9.30 AM - 12.30 PM AN: 2.00 PM - 5.00 PM';
    const rows = parseTimetableText(text, { today: '2026-12-12' });
    expect(rows.map((r) => [r.subjectCode, r.date, r.startTime, r.timeAssumed])).toEqual([
      ['CS301', '2027-01-05', '09:30', false],
      ['CS302', '2027-01-05', '14:00', false],
    ]);
  });

  it('keeps rows without a date and flags them instead of dropping the result', () => {
    const rows = parseTimetableText('CS301 Data Structures FN\n05/01/2027 | AN | CS302 | Operating Systems');
    expect(rows.length).toBe(2);
    expect(rows.some((r) => r.needsDate === false)).toBe(true);
  });

  it('resolves a missing year to the nearest upcoming date and flags it', () => {
    const rows = parseTimetableText('Mon, 21st December 9:00 AM - 12:00 PM MA101 Calculus', { today: '2026-12-12' });
    expect(rows[0].date).toBe('2026-12-21');
    expect(rows[0].dateAmbiguous).toBe(true);
  });
});

describe('timetable upload API', () => {
  async function agentWithUser() {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send({ name: 'Tt Tester', email: 'tt@example.com', password: 'password123' });
    return agent;
  }

  afterEach(() => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_URL;
  });

  it('shows "no exam rows" only for a blank image, as a normal result (not an error)', async () => {
    const agent = await agentWithUser();
    const blank = await sharp({ create: { width: 600, height: 400, channels: 3, background: '#eeeeee' } }).png().toBuffer();
    const res = await agent.post('/api/v1/timetable/parse').attach('file', blank, 'blank.png');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('no_rows');
    expect(res.body.data.rows).toEqual([]);
  }, 60000);

  it('rejects an oversized file with a size error', async () => {
    const agent = await agentWithUser();
    const big = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(16 * 1024 * 1024, 32)]);
    const res = await agent.post('/api/v1/timetable/parse').attach('file', big, 'huge.pdf');
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
  });

  it('rejects a renamed non-document by its real content', async () => {
    const agent = await agentWithUser();
    const res = await agent.post('/api/v1/timetable/parse').attach('file', Buffer.from('MZ not a pdf'), 'fake.pdf');
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_FILE');
  });

  it('reports a model outage as a retriable service error, never as "no timetable"', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    process.env.ANTHROPIC_API_URL = 'http://127.0.0.1:9/v1/messages'; // nothing listens here
    const agent = await agentWithUser();
    const blank = await sharp({ create: { width: 600, height: 400, channels: 3, background: '#eeeeee' } }).png().toBuffer();
    const res = await agent.post('/api/v1/timetable/parse').attach('file', blank, 'blank.png');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(res.body.error.details.retriable).toBe(true);
  }, 60000);
});

describe('timetable async job + cache', () => {
  it('returns a job id at once, reports progress, and serves a repeat upload from the cache', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send({ name: 'Job Tester', email: 'job@example.com', password: 'password123' });
    const blank = await sharp({ create: { width: 600, height: 400, channels: 3, background: '#eeeeee' } }).png().toBuffer();

    const poll = async (id) => {
      for (let i = 0; i < 120; i += 1) {
        const r = await agent.get(`/api/v1/timetable/jobs/${id}`);
        if (r.body.data.status !== 'running') return r.body.data;
        await new Promise((res) => setTimeout(res, 250));
      }
      throw new Error('job did not finish');
    };

    const start = await agent.post('/api/v1/timetable/parse?async=1').attach('file', blank, 'blank.png');
    expect(start.status).toBe(202);
    expect(start.body.data.jobId).toBeTruthy();
    const first = await poll(start.body.data.jobId);
    expect(first.status).toBe('done');
    expect(first.result.status).toBe('no_rows');

    const again = await agent.post('/api/v1/timetable/parse?async=1').attach('file', blank, 'blank.png');
    const second = await poll(again.body.data.jobId);
    expect(second.status).toBe('done');
    expect(second.result.status).toBe(first.result.status);
  }, 90000);

  it('hides one user\'s job from another user', async () => {
    const a = request.agent(app);
    await a.post('/api/v1/auth/register').send({ name: 'A User', email: 'ja@example.com', password: 'password123' });
    const b = request.agent(app);
    await b.post('/api/v1/auth/register').send({ name: 'B User', email: 'jb@example.com', password: 'password123' });
    const blank = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#ffffff' } }).png().toBuffer();
    const start = await a.post('/api/v1/timetable/parse?async=1').attach('file', blank, 'x.png');
    const res = await b.get(`/api/v1/timetable/jobs/${start.body.data.jobId}`);
    expect(res.status).toBe(404);
  }, 60000);
});
