const Plan = require('../models/Plan');
const Session = require('../models/Session');
const Topic = require('../models/Topic');
const Subject = require('../models/Subject');
const Exam = require('../models/Exam');
const TestAttempt = require('../models/TestAttempt');
const QuestionLog = require('../models/QuestionLog');
const StudyLog = require('../models/StudyLog');
const { sendSuccess } = require('../utils/apiResponse');
const { todayDateKey, addDaysKey } = require('../utils/dateUtils');
const { computeExamReadiness } = require('../services/readinessService');

async function getOverview(req, res, next) {
  try {
    const userId = req.userId;
    const activePlan = await Plan.findOne({ user: userId, isActive: true });

    const sessionMatch = activePlan ? { user: userId, plan: activePlan._id } : { user: userId };

    const [adherenceAgg, coverageAgg, heatmapAgg] = await Promise.all([
      Session.aggregate([
        { $match: sessionMatch },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Topic.aggregate([
        { $match: { user: userId } },
        {
          $lookup: {
            from: 'subjects',
            localField: 'subject',
            foreignField: '_id',
            as: 'subjectDoc',
          },
        },
        { $unwind: '$subjectDoc' },
        {
          $group: {
            _id: '$subject',
            subjectName: { $first: '$subjectDoc.name' },
            colorTag: { $first: '$subjectDoc.colorTag' },
            totalTopics: { $sum: 1 },
            studiedTopics: {
              $sum: { $cond: [{ $in: ['$status', ['studied', 'revised']] }, 1, 0] },
            },
            revisedTopics: {
              $sum: { $cond: [{ $eq: ['$status', 'revised'] }, 1, 0] },
            },
            totalWeight: { $sum: '$weightage' },
            studiedWeight: {
              $sum: {
                $cond: [{ $in: ['$status', ['studied', 'revised']] }, '$weightage', 0],
              },
            },
          },
        },
        { $sort: { subjectName: 1 } },
      ]),
      StudyLog.aggregate([
        { $match: { user: userId } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
            minutes: { $sum: '$minutes' },
            sessions: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const statusCounts = { planned: 0, done: 0, missed: 0, skipped: 0 };
    for (const row of adherenceAgg) {
      statusCounts[row._id] = row.count;
    }
    const totalSessions = Object.values(statusCounts).reduce((a, b) => a + b, 0);
    const adherence = {
      ...statusCounts,
      total: totalSessions,
      donePct: totalSessions ? Math.round((statusCounts.done / totalSessions) * 100) : 0,
      missedPct: totalSessions ? Math.round((statusCounts.missed / totalSessions) * 100) : 0,
      skippedPct: totalSessions ? Math.round((statusCounts.skipped / totalSessions) * 100) : 0,
    };

    const syllabusCoverage = coverageAgg.map((row) => ({
      subjectId: String(row._id),
      subjectName: row.subjectName,
      colorTag: row.colorTag,
      totalTopics: row.totalTopics,
      studiedTopics: row.studiedTopics,
      revisedTopics: row.revisedTopics,
      weightedCoveragePct:
        row.totalWeight > 0
          ? Math.round((row.studiedWeight / row.totalWeight) * 100)
          : row.totalTopics > 0
            ? Math.round((row.studiedTopics / row.totalTopics) * 100)
            : 0,
    }));

    // Calculate current study streak from StudyLog heatmap
    const studiedDaysSet = new Set(heatmapAgg.map((d) => d._id));
    let streakDays = 0;
    let cursor = todayDateKey();
    if (!studiedDaysSet.has(cursor)) {
      cursor = addDaysKey(cursor, -1);
    }
    while (studiedDaysSet.has(cursor)) {
      streakDays += 1;
      cursor = addDaysKey(cursor, -1);
    }

    return sendSuccess(res, {
      adherence,
      syllabusCoverage,
      heatmap: heatmapAgg.map((h) => ({ dateKey: h._id, minutes: h.minutes, sessions: h.sessions })),
      streakDays,
    });
  } catch (err) {
    return next(err);
  }
}

async function getScores(req, res, next) {
  try {
    const userId = req.userId;

    const [trendAgg, examPerfAgg, exams] = await Promise.all([
      TestAttempt.aggregate([
        { $match: { user: userId } },
        {
          $lookup: {
            from: 'subjects',
            localField: 'subject',
            foreignField: '_id',
            as: 'subjectDoc',
          },
        },
        { $unwind: '$subjectDoc' },
        {
          $project: {
            subjectId: '$subject',
            subjectName: '$subjectDoc.name',
            title: '$title',
            kind: '$kind',
            dateKey: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
            marksObtained: '$marksObtained',
            totalMarks: '$totalMarks',
            pct: {
              $round: [
                { $multiply: [{ $divide: ['$marksObtained', '$totalMarks'] }, 100] },
                1,
              ],
            },
          },
        },
        { $sort: { dateKey: 1 } },
      ]),
      TestAttempt.aggregate([
        { $match: { user: userId } },
        {
          $group: {
            _id: '$subject',
            avgPct: {
              $avg: { $multiply: [{ $divide: ['$marksObtained', '$totalMarks'] }, 100] },
            },
            latestPct: {
              $last: { $multiply: [{ $divide: ['$marksObtained', '$totalMarks'] }, 100] },
            },
            attempts: { $sum: 1 },
          },
        },
      ]),
      Exam.find({ user: userId }).populate('subject', 'name').sort({ date: 1 }).lean(),
    ]);

    const perfBySubject = new Map(examPerfAgg.map((p) => [String(p._id), p]));

    const examComparison = exams.map((ex) => {
      const sid = String(ex.subject?._id || ex.subject);
      const perf = perfBySubject.get(sid);
      const targetPct = ex.maxMarks > 0 ? Math.round((ex.targetMarks / ex.maxMarks) * 100) : 80;
      return {
        examId: String(ex._id),
        examTitle: ex.title,
        subjectName: ex.subject?.name || '',
        targetPct,
        averagePct: perf ? Math.round(perf.avgPct) : 0,
        attempts: perf ? perf.attempts : 0,
      };
    });

    return sendSuccess(res, {
      scoreTrend: trendAgg,
      examComparison,
    });
  } catch (err) {
    return next(err);
  }
}

async function getTopicsAnalytics(req, res, next) {
  try {
    const userId = req.userId;

    const [topics, testTopicAgg, questionTopicAgg] = await Promise.all([
      Topic.find({ user: userId }).populate('subject', 'name colorTag').lean(),
      TestAttempt.aggregate([
        { $match: { user: userId } },
        { $unwind: '$topicBreakdown' },
        {
          $group: {
            _id: '$topicBreakdown.topic',
            correct: { $sum: '$topicBreakdown.correct' },
            incorrect: { $sum: '$topicBreakdown.incorrect' },
          },
        },
      ]),
      QuestionLog.aggregate([
        { $match: { user: userId } },
        {
          $group: {
            _id: '$topic',
            attempted: { $sum: '$attempted' },
            correct: { $sum: '$correct' },
          },
        },
      ]),
    ]);

    const testMap = new Map(testTopicAgg.map((r) => [String(r._id), r]));
    const qMap = new Map(questionTopicAgg.map((r) => [String(r._id), r]));

    const topicPerformance = topics.map((t) => {
      const tid = String(t._id);
      const tStats = testMap.get(tid);
      const qStats = qMap.get(tid);

      const testTotal = tStats ? tStats.correct + tStats.incorrect : 0;
      const testCorrect = tStats ? tStats.correct : 0;
      const qTotal = qStats ? qStats.attempted : 0;
      const qCorrect = qStats ? qStats.correct : 0;

      const totalAttempted = testTotal + qTotal;
      const totalCorrect = testCorrect + qCorrect;

      // Fallback accuracy proxy from self-rated confidence if no question/test breakdown yet
      const accuracy =
        totalAttempted > 0
          ? totalCorrect / totalAttempted
          : Math.max(0.2, Math.min(0.95, Number(t.confidence || 3) / 5));

      const accuracyPct = Math.round(accuracy * 100);
      let label = 'medium';
      if (accuracyPct < 60 || Number(t.confidence || 3) <= 2) {
        label = 'weak';
      } else if (accuracyPct >= 80 && Number(t.confidence || 3) >= 4) {
        label = 'strong';
      }

      const weakRankScore = Number((Number(t.weightage || 1) * (1 - accuracy)).toFixed(2));

      return {
        topicId: tid,
        title: t.title,
        subjectName: t.subject?.name || '',
        status: t.status,
        confidence: t.confidence,
        weightage: t.weightage,
        attempted: totalAttempted,
        accuracyPct,
        label,
        weakRankScore,
      };
    });

    const weakAreas = topicPerformance
      .filter((item) => item.label === 'weak' || item.weakRankScore > 0)
      .sort((a, b) => b.weakRankScore - a.weakRankScore)
      .slice(0, 10);

    return sendSuccess(res, {
      topicPerformance,
      weakAreas,
    });
  } catch (err) {
    return next(err);
  }
}

async function getTimeAnalytics(req, res, next) {
  try {
    const userId = req.userId;
    const activePlan = await Plan.findOne({ user: userId, isActive: true });
    const sessionMatch = activePlan ? { user: userId, plan: activePlan._id } : { user: userId };

    const [plannedAgg, actualAgg, subjects] = await Promise.all([
      Session.aggregate([
        { $match: sessionMatch },
        {
          $group: {
            _id: {
              subject: '$subject',
              week: { $dateToString: { format: '%G-W%V', date: '$date' } },
            },
            plannedMinutes: { $sum: '$durationMin' },
          },
        },
      ]),
      StudyLog.aggregate([
        { $match: { user: userId } },
        {
          $lookup: {
            from: 'topics',
            localField: 'topic',
            foreignField: '_id',
            as: 'topicDoc',
          },
        },
        { $unwind: '$topicDoc' },
        {
          $group: {
            _id: {
              subject: '$topicDoc.subject',
              week: { $dateToString: { format: '%G-W%V', date: '$date' } },
            },
            actualMinutes: { $sum: '$minutes' },
          },
        },
      ]),
      Subject.find({ user: userId }).lean(),
    ]);

    const subjectNameMap = new Map(subjects.map((s) => [String(s._id), s.name]));
    const bucketMap = new Map();

    for (const row of plannedAgg) {
      const sid = String(row._id.subject);
      const key = `${sid}::${row._id.week}`;
      bucketMap.set(key, {
        subjectId: sid,
        subjectName: subjectNameMap.get(sid) || 'Subject',
        week: row._id.week,
        plannedHours: Number((row.plannedMinutes / 60).toFixed(2)),
        actualHours: 0,
      });
    }

    for (const row of actualAgg) {
      const sid = String(row._id.subject);
      const key = `${sid}::${row._id.week}`;
      const existing = bucketMap.get(key) || {
        subjectId: sid,
        subjectName: subjectNameMap.get(sid) || 'Subject',
        week: row._id.week,
        plannedHours: 0,
        actualHours: 0,
      };
      existing.actualHours = Number((row.actualMinutes / 60).toFixed(2));
      bucketMap.set(key, existing);
    }

    const weeklyComparison = [...bucketMap.values()].sort((a, b) =>
      a.week.localeCompare(b.week) || a.subjectName.localeCompare(b.subjectName)
    );

    return sendSuccess(res, { weeklyComparison });
  } catch (err) {
    return next(err);
  }
}

async function getReadiness(req, res, next) {
  try {
    const userId = req.userId;
    const activePlan = await Plan.findOne({ user: userId, isActive: true });

    const [exams, topics, tests, revSessions] = await Promise.all([
      Exam.find({ user: userId }).populate('subject', 'name colorTag').sort({ date: 1 }).lean(),
      Topic.find({ user: userId }).lean(),
      TestAttempt.find({ user: userId }).lean(),
      activePlan
        ? Session.find({
            user: userId,
            plan: activePlan._id,
            type: { $in: ['revise', 'final-revise'] },
          }).lean()
        : Promise.resolve([]),
    ]);

    const examsReadiness = exams.map((exam) => {
      const sid = String(exam.subject?._id || exam.subject);
      const subTopics = topics.filter((t) => String(t.subject) === sid);
      const subTests = tests.filter(
        (ta) => String(ta.subject) === sid || (ta.exam && String(ta.exam) === String(exam._id))
      );
      const subRevSessions = revSessions.filter((s) => String(s.subject) === sid);

      return computeExamReadiness({
        exam,
        topics: subTopics,
        testAttempts: subTests,
        revisionSessions: subRevSessions,
      });
    });

    return sendSuccess(res, { exams: examsReadiness });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getOverview,
  getScores,
  getTopicsAnalytics,
  getTimeAnalytics,
  getReadiness,
};
