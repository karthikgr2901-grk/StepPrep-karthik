const Plan = require('../models/Plan');
const Session = require('../models/Session');
const Exam = require('../models/Exam');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/apiResponse');
const { parseDateString, todayDateKey, addDaysKey } = require('../utils/dateUtils');
const plannerService = require('../services/plannerService');

async function persistSessions(userId, planId, sessionItems) {
  if (!sessionItems || sessionItems.length === 0) return [];
  const docs = sessionItems.map((s) => ({
    user: userId,
    plan: planId,
    exam: s.exam || null,
    subject: s.subject,
    topic: s.topic,
    type: s.type,
    date: parseDateString(s.dateKey),
    dateKey: s.dateKey,
    startTime: s.startTime,
    durationMin: s.durationMin,
    status: s.status || 'planned',
    locked: Boolean(s.locked),
    actualMinutes: s.actualMinutes || 0,
    notes: s.notes || '',
  }));
  return Session.insertMany(docs);
}

async function detectAndAutoMarkMissed(userId, planId) {
  const todayKey = todayDateKey();
  await Session.updateMany(
    {
      user: userId,
      plan: planId,
      status: 'planned',
      dateKey: { $lt: todayKey },
    },
    { $set: { status: 'missed' } }
  );
}

async function generatePlan(req, res, next) {
  try {
    const startDateKey = req.body.startDate || todayDateKey();

    const [exams, subjects, topics, activePlan] = await Promise.all([
      Exam.find({ user: req.userId }).lean(),
      Subject.find({ user: req.userId }).lean(),
      Topic.find({ user: req.userId }).lean(),
      Plan.findOne({ user: req.userId, isActive: true }),
    ]);

    if (topics.length === 0) {
      return next(
        new ApiError(
          400,
          'Add at least one syllabus topic before generating a study plan',
          null,
          'NO_TOPICS'
        )
      );
    }

    const lockedSessions = activePlan
      ? await Session.find({
          user: req.userId,
          plan: activePlan._id,
          $or: [{ locked: true }, { status: 'done' }],
        }).lean()
      : [];

    const nextVersion = activePlan ? activePlan.version + 1 : 1;

    const result = plannerService.generatePlan({
      user: req.user.toObject ? req.user.toObject() : req.user,
      exams,
      subjects,
      topics,
      lockedSessions,
      startDateKey,
      version: nextVersion,
    });

    await Plan.updateMany({ user: req.userId, isActive: true }, { $set: { isActive: false } });

    const plan = await Plan.create({
      user: req.userId,
      version: result.version,
      generatedAt: new Date(),
      paramsSnapshot: {
        startDateKey,
        sessionLength: req.user.sessionLength,
        breakLength: req.user.breakLength,
        availability: req.user.availability,
        blackoutDates: req.user.blackoutDates,
      },
      atRiskReport: result.atRiskReport,
      workloadWarnings: result.workloadWarnings,
      isActive: true,
    });

    await persistSessions(req.userId, plan._id, result.sessions);
    const sessions = await Session.find({ user: req.userId, plan: plan._id })
      .populate('subject', 'name code colorTag')
      .populate('topic', 'title status confidence weightage importance')
      .populate('exam', 'title date startTime')
      .sort({ dateKey: 1, startTime: 1 });

    return sendSuccess(
      res,
      {
        plan,
        sessions,
        atRiskReport: plan.atRiskReport,
        workloadWarnings: plan.workloadWarnings,
      },
      201
    );
  } catch (err) {
    return next(err);
  }
}

async function getActivePlan(req, res, next) {
  try {
    const plan = await Plan.findOne({ user: req.userId, isActive: true });
    if (!plan) {
      return sendSuccess(res, {
        plan: null,
        sessions: [],
        atRiskReport: [],
        workloadWarnings: [],
        missedCount: 0,
      });
    }

    await detectAndAutoMarkMissed(req.userId, plan._id);

    const sessions = await Session.find({ user: req.userId, plan: plan._id })
      .populate('subject', 'name code colorTag')
      .populate('topic', 'title status confidence weightage importance')
      .populate('exam', 'title date startTime')
      .sort({ dateKey: 1, startTime: 1 });

    const missedCount = sessions.filter((s) => s.status === 'missed').length;

    return sendSuccess(res, {
      plan,
      sessions,
      atRiskReport: plan.atRiskReport || [],
      workloadWarnings: plan.workloadWarnings || [],
      missedCount,
    });
  } catch (err) {
    return next(err);
  }
}

async function rescheduleActivePlan(req, res, next) {
  try {
    const activePlan = await Plan.findOne({ user: req.userId, isActive: true });
    if (!activePlan) {
      return next(new ApiError(404, 'No active plan found to reschedule', null, 'NO_ACTIVE_PLAN'));
    }

    const todayKey = req.body?.startDate || todayDateKey();
    await detectAndAutoMarkMissed(req.userId, activePlan._id);

    const [exams, subjects, topics, existingSessions] = await Promise.all([
      Exam.find({ user: req.userId }).lean(),
      Subject.find({ user: req.userId }).lean(),
      Topic.find({ user: req.userId }).lean(),
      Session.find({ user: req.userId, plan: activePlan._id }).lean(),
    ]);

    const result = plannerService.rescheduleMissed({
      user: req.user.toObject ? req.user.toObject() : req.user,
      exams,
      subjects,
      topics,
      existingSessions,
      todayKey,
      version: activePlan.version + 1,
    });

    await Plan.updateMany({ user: req.userId, isActive: true }, { $set: { isActive: false } });
    const nextPlan = await Plan.create({
      user: req.userId,
      version: result.version,
      generatedAt: new Date(),
      paramsSnapshot: {
        ...activePlan.paramsSnapshot,
        rescheduledAt: todayKey,
      },
      atRiskReport: result.atRiskReport,
      workloadWarnings: result.workloadWarnings,
      isActive: true,
    });

    await persistSessions(req.userId, nextPlan._id, result.sessions);

    const sessions = await Session.find({ user: req.userId, plan: nextPlan._id })
      .populate('subject', 'name code colorTag')
      .populate('topic', 'title status confidence weightage importance')
      .populate('exam', 'title date startTime')
      .sort({ dateKey: 1, startTime: 1 });

    return sendSuccess(res, {
      plan: nextPlan,
      rescheduledCount: result.rescheduledCount,
      sessions,
      atRiskReport: nextPlan.atRiskReport,
      workloadWarnings: nextPlan.workloadWarnings,
    });
  } catch (err) {
    return next(err);
  }
}

async function getAtRiskReport(req, res, next) {
  try {
    const plan = await Plan.findOne({ user: req.userId, isActive: true });
    return sendSuccess(res, {
      atRiskReport: plan?.atRiskReport || [],
      workloadWarnings: plan?.workloadWarnings || [],
      planVersion: plan?.version || null,
    });
  } catch (err) {
    return next(err);
  }
}

async function addExtraRevision(req, res, next) {
  try {
    const { topicIds } = req.body;
    let plan = await Plan.findOne({ user: req.userId, isActive: true });
    if (!plan) {
      plan = await Plan.create({
        user: req.userId,
        version: 1,
        generatedAt: new Date(),
        isActive: true,
      });
    }

    const topics = await Topic.find({ _id: { $in: topicIds }, user: req.userId });
    if (topics.length === 0) {
      return next(new ApiError(404, 'No matching topics found', null, 'NOT_FOUND'));
    }

    const today = todayDateKey();
    const created = [];
    for (let i = 0; i < topics.length; i += 1) {
      const t = topics[i];
      const dateKey = addDaysKey(today, i + 1);
      const s = await Session.create({
        user: req.userId,
        plan: plan._id,
        subject: t.subject,
        topic: t._id,
        type: 'revise',
        date: parseDateString(dateKey),
        dateKey,
        startTime: '19:00',
        durationMin: Math.min(45, req.user.sessionLength || 45),
        status: 'planned',
        locked: true,
        notes: 'Extra weak-area revision session',
      });
      created.push(s);
    }

    return sendSuccess(res, { addedCount: created.length, sessions: created }, 201);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  generatePlan,
  getActivePlan,
  rescheduleActivePlan,
  getAtRiskReport,
  addExtraRevision,
  detectAndAutoMarkMissed,
};
