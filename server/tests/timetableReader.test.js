const request = require('supertest');
const app = require('../src/app');
const fx = require('./helpers/ttFixtures');

const report = [];
const note = (name, expected, got) => report.push({ fixture: name, expected, extracted: got });

async function agentWithUser(email) {
  const agent = request.agent(app);
  await agent.post('/api/v1/auth/register').send({ name: 'Reader Tester', email, password: 'password123' });
  return agent;
}
const parse = (agent, buf, name) => agent.post('/api/v1/timetable/parse?today=2026-12-12').attach('file', buf, name);

function dayBlocks(startDay, perDay, slotsPerDay, offset) {
  // Builds `perDay` subjects per slot over consecutive days; first slot of each day is the morning slot.
  const days = [];
  let o = offset;
  for (let d = 0; d < startDay.count; d += 1) {
    const slots = [];
    for (let s = 0; s < slotsPerDay; s += 1) {
      slots.push({ time: s === 0 ? '10:00 AM to 12:00 PM' : '2:00 PM to 4:00 PM', subjects: fx.subjectsFor(perDay, o) });
      o += perDay;
    }
    days.push({ date: `${String(startDay.first + d).padStart(2, '0')}.12.2026\n(Day)`, slots });
  }
  return days;
}

afterAll(() => {
  console.log('\nTimetable reader fixtures: expected vs extracted\n' + report.map((r) => `  ${r.fixture.padEnd(52)} expected ${String(r.expected).padStart(3)}  extracted ${String(r.extracted).padStart(3)}`).join('\n'));
});

describe('timetable reader fixtures', () => {
  jest.setTimeout(240000);

  it('1. reads every page of a multi-page scanned PDF (24 exams over 3 pages)', async () => {
    const pages = [];
    for (let p = 0; p < 3; p += 1) pages.push(await fx.renderTablePage({ days: dayBlocks({ first: 14 + p * 2, count: 2 }, 2, 2, p * 8) }));
    const agent = await agentWithUser('r1@example.com');
    const res = await parse(agent, fx.imagesToPdf(pages), 'multi.pdf');
    expect(res.status).toBe(200);
    const rows = res.body.data.rows;
    note('multi-page scanned PDF, 3 pages x 8', 24, rows.length);
    expect(rows).toHaveLength(24);
    expect(new Set(rows.map((r) => r.page))).toEqual(new Set([1, 2, 3]));
    expect(rows.every((r) => r.timeSource === 'document')).toBe(true);
  });

  it('2. takes FN/AN session times from the legend', async () => {
    const pdf = fx.textPdf([
      'End Semester Examination Time Table',
      'FN: 9.30 AM - 12.30 PM     AN: 2.00 PM - 5.00 PM',
      'Date | Session | Subject',
      '21/12/2026 | FN | MA101 Calculus',
      '21/12/2026 | AN | PH102 Physics',
      '22/12/2026 | FN | CS103 Data Structures',
      '22/12/2026 | AN | EC104 Electronics',
    ]);
    const agent = await agentWithUser('r2@example.com');
    const res = await parse(agent, pdf, 'grid.pdf');
    const rows = res.body.data.rows;
    note('FN/AN grid with legend', 4, rows.length);
    expect(rows).toHaveLength(4);
    const by = Object.fromEntries(rows.map((r) => [r.subjectCode, r]));
    expect(by.MA101.startTime).toBe('09:30');
    expect(by.MA101.endTime).toBe('12:30');
    expect(by.PH102.startTime).toBe('14:00');
    expect(by.PH102.endTime).toBe('17:00');
    expect(by.MA101.timeSource).toBe('legend');
  });

  it('3. keeps explicit start and end times from a list timetable exactly', async () => {
    const pdf = fx.textPdf([
      'Internal Assessment Schedule',
      '21/12/2026 | 10:00 AM - 01:00 PM | MA101 Calculus',
      '22/12/2026 | 2.00 to 5.00 pm | PH102 Physics',
      '23/12/2026 | 09:15 - 11:45 | CS103 Data Structures',
    ]);
    const agent = await agentWithUser('r3@example.com');
    const res = await parse(agent, pdf, 'list.pdf');
    const rows = res.body.data.rows;
    note('list with explicit start-end times', 3, rows.length);
    expect(rows).toHaveLength(3);
    const by = Object.fromEntries(rows.map((r) => [r.subjectCode, r]));
    expect([by.MA101.startTime, by.MA101.endTime, by.MA101.durationMin]).toEqual(['10:00', '13:00', 180]);
    expect([by.PH102.startTime, by.PH102.endTime, by.PH102.durationMin]).toEqual(['14:00', '17:00', 180]);
    expect([by.CS103.startTime, by.CS103.endTime, by.CS103.durationMin]).toEqual(['09:15', '11:45', 150]);
    expect(rows.every((r) => r.timeSource === 'document')).toBe(true);
  });

  it('4. never turns an institution header or a signature into an exam (angled photo)', async () => {
    const photo = await fx.renderTablePage({ days: dayBlocks({ first: 21, count: 2 }, 3, 1, 0), tiltDeg: 1.1 });
    const agent = await agentWithUser('r4@example.com');
    const res = await parse(agent, photo, 'IMG_2041.jpg');
    const rows = res.body.data.rows;
    note('angled photo with AUTONOMOUS INSTITUTION header', 6, rows.length);
    expect(rows).toHaveLength(6);
    expect(rows.some((r) => /autonomous|institution|institute|principal|coordinator/i.test(r.subjectName))).toBe(false);
    expect(rows.every((r) => r.startTime === '10:00' && r.endTime === '12:00')).toBe(true);
  });

  it('5. tags rows with their branch so groups are never merged', async () => {
    const pdf = fx.textPdf([
      'Branch: CSE',
      '21/12/2026 | 10:00 AM - 01:00 PM | CS101 Algorithms',
      '22/12/2026 | 10:00 AM - 01:00 PM | CS102 Databases',
      'Branch: ECE',
      '21/12/2026 | 10:00 AM - 01:00 PM | EC101 Circuits',
      '22/12/2026 | 10:00 AM - 01:00 PM | EC102 Signals',
    ]);
    const agent = await agentWithUser('r5@example.com');
    const res = await parse(agent, pdf, 'branches.pdf');
    const rows = res.body.data.rows;
    note('two branches (CSE, ECE)', 4, rows.length);
    expect(rows).toHaveLength(4);
    expect(rows.filter((r) => r.group === 'CSE')).toHaveLength(2);
    expect(rows.filter((r) => r.group === 'ECE')).toHaveLength(2);
  });

  it('6. a 60-row timetable is not truncated', async () => {
    const lines = ['Semester Examination Schedule'];
    const expected = [];
    for (let i = 0; i < 60; i += 1) {
      const day = 14 + Math.floor(i / 4);
      const [code, name] = fx.subjectsFor(1, i)[0];
      const uniqueCode = `${code.slice(0, 4)}${String(100 + i)}`;
      lines.push(`${String(day).padStart(2, '0')}/12/2026 | ${i % 2 ? '2:00 PM - 4:00 PM' : '10:00 AM - 12:00 PM'} | ${uniqueCode} ${name} ${i}`);
      expected.push(uniqueCode);
    }
    const agent = await agentWithUser('r6@example.com');
    const res = await parse(agent, fx.textPdf(lines), 'sixty.pdf');
    const rows = res.body.data.rows;
    note('long timetable, 60 rows over 2 text pages', 60, rows.length);
    expect(rows).toHaveLength(60);
  });
});
