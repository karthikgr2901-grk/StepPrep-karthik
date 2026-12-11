const mongoose = require('mongoose');
const Session = require('../models/Session');
const Plan = require('../models/Plan');
const Topic = require('../models/Topic');
const StudyLog = require('../models/StudyLog');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/apiResponse');
const { parseDateString, todayDateKey, addDaysKey } = require('../utils/dateUtils');
const { computeWorkloadWarnings } = require('../services/plannerService');

async function listSessions(req, res, next) {
  try {
    const activePlan = await Plan.findOne({ user: req.userId, isActive: true });
    if (!activePlan) {
      return sendSuccess(res, {
        sessions: [],
        pagination: { page: 1, limit: 200, total: 0, pages: 1 },
      });
    }

    const filter = { user: req.userId, plan: activePlan._id };
    if (req.query.from || req.query.to) {
      filter.dateKey = {};
      if (req.query.from) filter.dateKey.$gte = req.query.from;
      if (req.query.to) filter.dateKey.$lte = req.query.to;
    }

    const { page, limit } = req.query;
    const skip = (page - 1) * limit;

    const [sessions, total] = await Promise.all([
      Session.find(filter)
        .populate('subject', 'name code colorTag')
        .populate('topic', 'title status confidence weightage importance')
        .populate('exam', 'title date startTime')
        .sort({ dateKey: 1, startTime: 1 })
        .skip(skip)
        .limit(limit),
      Session.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      sessions,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    return next(err);
  }
}

async function patchSession(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid session id', null, 'INVALID_ID'));
    }

    const session = await Session.findOne({ _id: req.params.id, user: req.userId });
    if (!session) {
      return next(new ApiError(404, 'Session not found', null, 'NOT_FOUND'));
    }

    if (req.body.status !== undefined) session.status = req.body.status;
    if (req.body.locked !== undefined) session.locked = req.body.locked;
    if (req.body.notes !== undefined) session.notes = req.body.notes;
    if (req.body.actualMinutes !== undefined) session.actualMinutes = req.body.actualMinutes;
    if (req.body.startTime !== undefined) session.startTime = req.body.startTime;
    if (req.body.date !== undefined) {
      session.dateKey = req.body.date;
      session.date = parseDateString(req.body.date);
    }

    await session.save();

    // Recompute workload guard warnings on active plan
    const plan = await Plan.findById(session.plan);
    if (plan) {
      const allSessions = await Session.find({ user: req.userId, plan: plan._id }).lean();
      const dateKeys = allSessions.map((s) => s.dateKey).sort();
      if (dateKeys.length > 0) {
        plan.workloadWarnings = computeWorkloadWarnings(
          allSessions,
          req.user.availability,
          dateKeys[0],
          dateKeys[dateKeys.length - 1]
        );
        await plan.save();
      }
    }

    await session.populate('subject', 'name code colorTag');
    await session.populate('topic', 'title status confidence weightage importance');
    await session.populate('exam', 'title date startTime');

    return sendSuccess(res, { session, workloadWarnings: plan?.workloadWarnings || [] });
  } catch (err) {
    return next(err);
  }
}

async function completeSession(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid session id', null, 'INVALID_ID'));
    }

    const session = await Session.findOne({ _id: req.params.id, user: req.userId });
    if (!session) {
      return next(new ApiError(404, 'Session not found', null, 'NOT_FOUND'));
    }

    const actualMinutes = req.body.actualMinutes ?? session.durationMin;
    const outcome = req.body.outcome || 'done';
    const now = new Date();

    session.actualMinutes = actualMinutes;
    if (req.body.notes !== undefined) session.notes = req.body.notes;
    session.status = 'done';
    await session.save();

    const topic = await Topic.findOne({ _id: session.topic, user: req.userId });
    if (topic) {
      if (req.body.confidence !== undefined) {
        topic.confidence = req.body.confidence;
      }
      if (outcome === 'need_more_time') {
        topic.status = 'in_progress';
        topic.estimatedHours = Number((topic.estimatedHours + 1).toFixed(2));
      } else if (session.type === 'revise' || session.type === 'final-revise') {
        topic.status = 'revised';
        topic.lastRevisedAt = now;
        topic.revisionCount = (topic.revisionCount || 0) + 1;
        if (!topic.lastStudiedAt) topic.lastStudiedAt = now;
      } else {
        topic.status = 'studied';
        topic.lastStudiedAt = now;
      }
      await topic.save();
    }

    const studyLog = await StudyLog.create({
      user: req.userId,
      session: session._id,
      topic: session.topic,
      minutes: actualMinutes,
      date: parseDateString(todayDateKey()),
    });

    await session.populate('subject', 'name code colorTag');
    await session.populate('topic', 'title status confidence weightage importance');
    await session.populate('exam', 'title date startTime');

    return sendSuccess(res, { session, topic, studyLog });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listSessions,
  patchSession,
  completeSession,
};
