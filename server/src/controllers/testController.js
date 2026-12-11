const mongoose = require('mongoose');
const TestAttempt = require('../models/TestAttempt');
const QuestionLog = require('../models/QuestionLog');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/apiResponse');
const { parseDateString, toDateKey } = require('../utils/dateUtils');

async function listTests(req, res, next) {
  try {
    const filter = { user: req.userId };
    if (req.query.subject && mongoose.Types.ObjectId.isValid(req.query.subject)) {
      filter.subject = req.query.subject;
    }

    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 50);
    const skip = (page - 1) * limit;

    const [tests, total] = await Promise.all([
      TestAttempt.find(filter)
        .populate('subject', 'name code colorTag')
        .populate('exam', 'title date targetMarks maxMarks')
        .populate('topicBreakdown.topic', 'title')
        .sort({ date: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit),
      TestAttempt.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      tests: tests.map((t) => ({ ...t.toObject(), dateKey: toDateKey(t.date) })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    return next(err);
  }
}

async function createTest(req, res, next) {
  try {
    const subject = await Subject.findOne({ _id: req.body.subject, user: req.userId });
    if (!subject) {
      return next(new ApiError(404, 'Subject not found', null, 'NOT_FOUND'));
    }

    const test = await TestAttempt.create({
      user: req.userId,
      subject: subject._id,
      exam: req.body.exam || null,
      title: req.body.title || `${subject.name} ${req.body.kind}`,
      kind: req.body.kind,
      date: parseDateString(req.body.date),
      marksObtained: req.body.marksObtained,
      totalMarks: req.body.totalMarks,
      durationMin: req.body.durationMin,
      topicBreakdown: req.body.topicBreakdown || [],
      remarks: req.body.remarks || '',
    });

    await test.populate('subject', 'name code colorTag');
    await test.populate('exam', 'title date targetMarks maxMarks');
    return sendSuccess(res, { test: { ...test.toObject(), dateKey: toDateKey(test.date) } }, 201);
  } catch (err) {
    return next(err);
  }
}

async function updateTest(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid test id', null, 'INVALID_ID'));
    }
    const existing = await TestAttempt.findOne({ _id: req.params.id, user: req.userId });
    if (!existing) {
      return next(new ApiError(404, 'Test attempt not found', null, 'NOT_FOUND'));
    }

    const nextObtained = req.body.marksObtained ?? existing.marksObtained;
    const nextTotal = req.body.totalMarks ?? existing.totalMarks;
    if (nextObtained > nextTotal) {
      return next(new ApiError(400, 'Marks obtained cannot exceed total marks', null, 'VALIDATION_ERROR'));
    }

    const updates = { ...req.body };
    if (updates.date) updates.date = parseDateString(updates.date);
    Object.assign(existing, updates);
    await existing.save();

    await existing.populate('subject', 'name code colorTag');
    await existing.populate('exam', 'title date targetMarks maxMarks');
    return sendSuccess(res, { test: { ...existing.toObject(), dateKey: toDateKey(existing.date) } });
  } catch (err) {
    return next(err);
  }
}

async function deleteTest(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid test id', null, 'INVALID_ID'));
    }
    const deleted = await TestAttempt.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!deleted) {
      return next(new ApiError(404, 'Test attempt not found', null, 'NOT_FOUND'));
    }
    return sendSuccess(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
}

async function listQuestions(req, res, next) {
  try {
    const filter = { user: req.userId };
    if (req.query.topic && mongoose.Types.ObjectId.isValid(req.query.topic)) {
      filter.topic = req.query.topic;
    }

    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 50);
    const skip = (page - 1) * limit;

    const [questions, total] = await Promise.all([
      QuestionLog.find(filter)
        .populate({
          path: 'topic',
          select: 'title subject',
          populate: { path: 'subject', select: 'name code colorTag' },
        })
        .sort({ date: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit),
      QuestionLog.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      questions: questions.map((q) => ({ ...q.toObject(), dateKey: toDateKey(q.date) })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    return next(err);
  }
}

async function createQuestion(req, res, next) {
  try {
    const topic = await Topic.findOne({ _id: req.body.topic, user: req.userId });
    if (!topic) {
      return next(new ApiError(404, 'Topic not found', null, 'NOT_FOUND'));
    }

    const log = await QuestionLog.create({
      user: req.userId,
      topic: topic._id,
      source: req.body.source,
      attempted: req.body.attempted,
      correct: req.body.correct,
      date: parseDateString(req.body.date),
    });

    await log.populate({
      path: 'topic',
      select: 'title subject',
      populate: { path: 'subject', select: 'name code colorTag' },
    });

    return sendSuccess(res, { question: { ...log.toObject(), dateKey: toDateKey(log.date) } }, 201);
  } catch (err) {
    return next(err);
  }
}

async function updateQuestion(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid question log id', null, 'INVALID_ID'));
    }
    const existing = await QuestionLog.findOne({ _id: req.params.id, user: req.userId });
    if (!existing) {
      return next(new ApiError(404, 'Question log not found', null, 'NOT_FOUND'));
    }

    const nextAtt = req.body.attempted ?? existing.attempted;
    const nextCor = req.body.correct ?? existing.correct;
    if (nextCor > nextAtt) {
      return next(new ApiError(400, 'Correct count cannot exceed attempted count', null, 'VALIDATION_ERROR'));
    }

    const updates = { ...req.body };
    if (updates.date) updates.date = parseDateString(updates.date);
    Object.assign(existing, updates);
    await existing.save();

    return sendSuccess(res, { question: { ...existing.toObject(), dateKey: toDateKey(existing.date) } });
  } catch (err) {
    return next(err);
  }
}

async function deleteQuestion(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid question log id', null, 'INVALID_ID'));
    }
    const deleted = await QuestionLog.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!deleted) {
      return next(new ApiError(404, 'Question log not found', null, 'NOT_FOUND'));
    }
    return sendSuccess(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listTests,
  createTest,
  updateTest,
  deleteTest,
  listQuestions,
  createQuestion,
  updateQuestion,
  deleteQuestion,
};
