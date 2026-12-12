const fs = require('fs');
const path = require('path');
const { readTimetable } = require('../src/services/timetableService');
const { validateRows, lev1 } = require('../src/services/timetable/validate');

const FILE = path.join(__dirname, 'fixtures', 'v-sem-cie-ii-tt.pdf');

const D21 = '2026-12-21';
const D22 = '2026-12-22';
const D23 = '2026-12-23';
const D24 = '2026-12-24';
const AM = ['10:00', '12:00'];
const PM = ['14:00', '16:00'];
const EXPECTED = [
  [D21, AM, 'BEFMK506', 'Economics and Financial Management'],
  [D21, PM, 'BDRSA501', 'Design of Reinforced Concrete Structures'],
  [D21, PM, 'BVLDC501', 'VLSI Design'],
  [D21, PM, 'BDBME501', 'Data Base Management System'],
  [D21, PM, 'BICMG501', 'Intelligent Computing - Artificial Intelligence and Machine Learning'],
  [D21, PM, 'BMLGH501', 'Machine Learning'],
  [D21, PM, 'BAINB501', 'Artificial Intelligence Concepts and Practice'],
  [D21, PM, 'BAIMI501', 'Artificial Intelligence and Machine Learning'],
  [D21, PM, 'BDMED501', 'Design of Machine Elements'],
  [D22, PM, 'BGTEA502', 'Geotechnical Engineering'],
  [D22, PM, 'BDSPC502', 'Digital Signal Processing'],
  [D22, PM, 'BOWJE502', 'Oops with Java'],
  [D22, PM, 'BDCNI502', 'Data Communication & Networking'],
  [D22, PM, 'BACNF502', 'AI for Computer Networks'],
  [D22, PM, 'BCNSB502', 'Computer Networks and Security'],
  [D22, PM, 'BKOMD502', 'Kinematics and Dynamics of Machines'],
  [D23, PM, 'BIEHA503', 'Irrigation Engineering and Hydraulic Structures'],
  [D23, PM, 'BDIPC503', 'Digital Image Processing'],
  [D23, PM, 'BCCTE503', 'Communication & Coding Techniques'],
  [D23, PM, 'BTOCI503', 'Theory of Computation'],
  [D23, PM, 'BIDAB503', 'Intelligent Data Analytics'],
  [D23, PM, 'BIAEG503', 'IOT System Architecture and Embedded Computing'],
  [D23, PM, 'BDTID503', 'Digital Twin and Engineering Innovation'],
  [D24, AM, 'BBFEK506', 'Biology for Engineers'],
  [D24, PM, 'BSWMA515C', 'Solid Waste Management'],
  [D24, PM, 'BPEVC515A', 'Power Electronics & EV Technology'],
  [D24, PM, 'BIOTC515B', 'Industrial IoT'],
  [D24, PM, 'BSYVC515D', 'System Verilog'],
  [D24, PM, 'BBDAE515C', 'Big Data Analytics'],
  [D24, PM, 'BDMWI515A', 'Data Mining and Data Warehousing'],
  [D24, PM, 'BCSOI515C', 'Cyber Security Operation'],
  [D24, PM, 'BPEGI515D', 'Prompt Engineering'],
  [D24, PM, 'BDEMH515A', 'Data Engineering & MLOps'],
  [D24, PM, 'BDSPH515C', 'Data Security & Privacy'],
  [D24, PM, 'BCOVB515A', 'Computer Vision'],
  [D24, PM, 'BIDAB515', 'Intelligent Data Analytics'],
  [D24, PM, 'BSTQB515A', 'Software Testing and Quality Assurance'],
  [D24, PM, 'BEHVD515C', 'Electric and Hybrid Vehicles'],
];

const maybe = fs.existsSync(FILE) ? describe : describe.skip;

maybe('V Sem CIE II scanned timetable (real sample)', () => {
  let result;
  let ms;
  beforeAll(async () => {
    const t0 = Date.now();
    result = await readTimetable({ filePath: FILE, nameExt: '.pdf', dateOrder: 'DMY', today: '2026-12-12', reqId: 'cie' });
    ms = Date.now() - t0;
  }, 120000);

  it('returns exactly 38 rows with the right dates, times and codes', () => {
    expect(EXPECTED).toHaveLength(38);
    expect(result.rows).toHaveLength(38);
    const got = result.rows.map((r) => [r.date, [r.startTime, r.endTime], r.subjectCode, r.subjectName]);
    expect(got).toEqual(EXPECTED);
  });

  it('every row is 120 minutes with times read from the document', () => {
    for (const r of result.rows) {
      expect(r.durationMin).toBe(120);
      expect(r.timeAssumed).toBe(false);
      expect(r.timeSource).toBe('document');
      expect(r.date.startsWith('2026-')).toBe(true);
    }
  });

  it('creates no rows from the header or footer', () => {
    const junk = /atria|institution|bengaluru|principal|coordinator|continuous internal|time table/i;
    for (const r of result.rows) expect(junk.test(r.subjectName)).toBe(false);
  });

  it('keeps both "Intelligent Data Analytics" rows (different codes and days)', () => {
    const ida = result.rows.filter((r) => r.subjectName === 'Intelligent Data Analytics');
    expect(ida.map((r) => `${r.subjectCode}@${r.date}`)).toEqual(['BIDAB503@2026-12-23', 'BIDAB515@2026-12-24']);
  });

  it('reaches the review step quickly when warm', () => {
    expect(ms).toBeLessThan(15000); // ~3.5 s locally; generous for slow CI machines
  });
});

describe('validation and repair', () => {
  it('fixes a one-character code slip using the PDF text layer as a hint only', () => {
    const rows = [{ subjectCode: 'BOWIJE502', date: '2026-12-22', confidence: 0.9 }];
    validateRows(rows, { hintTexts: ['... BOWJE502 Oops with Java'] });
    expect(rows[0].subjectCode).toBe('BOWJE502');
  });

  it('never replaces a code that already appears in the hint', () => {
    const rows = [{ subjectCode: 'BDSPC502', date: '2026-12-22' }];
    validateRows(rows, { hintTexts: ['BDSPC502 BDSPH502'] });
    expect(rows[0].subjectCode).toBe('BDSPC502');
  });

  it('flags a weekday that does not match the date', () => {
    const rows = [
      { subjectCode: 'BEFMK506', date: '2026-12-21', weekday: 'Monday', confidence: 0.9 },
      { subjectCode: 'BGTEA502', date: '2026-12-22', weekday: 'Monday', confidence: 0.9 },
    ];
    validateRows(rows);
    expect(rows[0].weekdayMismatch).toBeUndefined();
    expect(rows[1].weekdayMismatch).toBe(true);
  });

  it('lev1 detects single insertions, deletions and substitutions', () => {
    expect(lev1('ABC', 'ABXC')).toBe(true);
    expect(lev1('ABCD', 'ABD')).toBe(true);
    expect(lev1('ABC', 'ABD')).toBe(true);
    expect(lev1('ABC', 'AXD')).toBe(false);
  });
});
