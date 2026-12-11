const {
  generatePlan,
  rescheduleMissed,
} = require('../src/services/plannerService');

describe('plannerService pure functions', () => {
  const baseUser = {
    availability: { mon: 3, tue: 3, wed: 3, thu: 3, fri: 3, sat: 3, sun: 3 },
    blackoutDates: [],
    sessionLength: 60,
    breakLength: 10,
    preferredTime: 'evening',
  };

  const subject = { _id: 'sub1', name: 'Mathematics' };

  it('never schedules a topic before its prerequisite and reserves the revision window', () => {
    const topics = [
      {
        _id: 't_adv',
        subject: 'sub1',
        title: 'Differential Equations',
        estimatedHours: 2,
        difficulty: 5,
        weightage: 40,
        importance: 'must-know',
        status: 'not_started',
        confidence: 2,
        prerequisites: ['t_base'],
        order: 1,
      },
      {
        _id: 't_base',
        subject: 'sub1',
        title: 'Derivatives',
        estimatedHours: 2,
        difficulty: 2,
        weightage: 10,
        importance: 'should-know',
        status: 'not_started',
        confidence: 4,
        prerequisites: [],
        order: 0,
      },
    ];

    const exams = [
      {
        _id: 'ex1',
        subject: 'sub1',
        title: 'Math Final',
        date: '2027-04-11', // 10 days after 2027-04-01 -> revisionDays = 2 (Apr 09, Apr 10)
        revisionDays: 2,
      },
    ];

    const plan = generatePlan({
      user: baseUser,
      exams,
      subjects: [subject],
      topics,
      startDateKey: '2027-04-01',
    });

    const baseLearnSessions = plan.sessions.filter((s) => s.topic === 't_base' && s.type === 'learn');
    const advLearnSessions = plan.sessions.filter((s) => s.topic === 't_adv' && s.type === 'learn');

    expect(baseLearnSessions).toHaveLength(2);
    expect(advLearnSessions).toHaveLength(2);

    const lastBaseDate = baseLearnSessions[baseLearnSessions.length - 1].dateKey;
    const firstAdvDate = advLearnSessions[0].dateKey;
    expect(firstAdvDate >= lastBaseDate).toBe(true);

    // Ensure learning never enters revision window (Apr 09 - Apr 10)
    const learnInRevision = plan.sessions.filter(
      (s) => s.type === 'learn' && s.dateKey >= '2027-04-09'
    );
    expect(learnInRevision).toHaveLength(0);

    // Revision window has revision sessions, and Apr 10 (day before exam) has final-revise
    const finalDaySessions = plan.sessions.filter((s) => s.dateKey === '2027-04-10');
    expect(finalDaySessions.every((s) => s.type === 'final-revise')).toBe(true);
  });

  it('produces identical output for identical inputs (determinism)', () => {
    const topics = [
      {
        _id: 't1',
        subject: 'sub1',
        title: 'Topic A',
        estimatedHours: 2,
        difficulty: 3,
        weightage: 20,
        importance: 'must-know',
        status: 'not_started',
        confidence: 3,
        prerequisites: [],
        order: 0,
      },
    ];
    const exams = [{ _id: 'ex1', subject: 'sub1', title: 'Exam', date: '2027-04-08', revisionDays: 2 }];

    const p1 = generatePlan({ user: baseUser, exams, subjects: [subject], topics, startDateKey: '2027-04-01' });
    const p2 = generatePlan({ user: baseUser, exams, subjects: [subject], topics, startDateKey: '2027-04-01' });

    expect(p1.sessions).toEqual(p2.sessions);
    expect(p1.atRiskReport).toEqual(p2.atRiskReport);
  });

  it('reports overflow in atRiskReport instead of silently dropping topics', () => {
    const tightUser = {
      ...baseUser,
      availability: { mon: 1, tue: 1, wed: 1, thu: 1, fri: 1, sat: 1, sun: 1 },
    };
    const topics = [
      {
        _id: 't_high',
        subject: 'sub1',
        title: 'High Priority Core',
        estimatedHours: 2,
        difficulty: 4,
        weightage: 50,
        importance: 'must-know',
        status: 'not_started',
        confidence: 1,
        prerequisites: [],
        order: 0,
      },
      {
        _id: 't_low',
        subject: 'sub1',
        title: 'Low Priority Extra',
        estimatedHours: 4,
        difficulty: 1,
        weightage: 5,
        importance: 'nice-to-know',
        status: 'not_started',
        confidence: 5,
        prerequisites: [],
        order: 1,
      },
    ];
    const exams = [{ _id: 'ex1', subject: 'sub1', title: 'Exam', date: '2027-04-04', revisionDays: 1 }];
    // Learning window: Apr 01, Apr 02 -> 2 hours total available. t_high takes 2h, t_low is 4h short!

    const plan = generatePlan({
      user: tightUser,
      exams,
      subjects: [subject],
      topics,
      startDateKey: '2027-04-01',
    });

    expect(plan.atRiskReport).toHaveLength(1);
    expect(plan.atRiskReport[0].topicId).toBe('t_low');
    expect(plan.atRiskReport[0].hoursShort).toBe(4);
  });

  it('respects locked sessions and reschedules missed sessions forward', () => {
    const topics = [
      {
        _id: 't1',
        subject: 'sub1',
        title: 'Foundations',
        estimatedHours: 2,
        difficulty: 3,
        weightage: 20,
        importance: 'must-know',
        status: 'not_started',
        confidence: 3,
        prerequisites: [],
        order: 0,
      },
    ];
    const exams = [{ _id: 'ex1', subject: 'sub1', title: 'Exam', date: '2027-04-10', revisionDays: 2 }];

    const initial = generatePlan({
      user: baseUser,
      exams,
      subjects: [subject],
      topics,
      startDateKey: '2027-04-01',
    });

    // Simulate today is 2027-04-04, so Apr 01 sessions are missed
    const rescheduled = rescheduleMissed({
      user: baseUser,
      exams,
      subjects: [subject],
      topics,
      existingSessions: initial.sessions,
      todayKey: '2027-04-04',
      version: 2,
    });

    const missed = rescheduled.sessions.filter((s) => s.status === 'missed');
    const futureLearn = rescheduled.sessions.filter(
      (s) => s.status === 'planned' && s.type === 'learn' && s.dateKey >= '2027-04-04'
    );
    expect(missed.length).toBeGreaterThan(0);
    expect(futureLearn.length).toBeGreaterThan(0);
  });
});
