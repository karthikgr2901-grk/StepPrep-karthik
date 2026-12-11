const mongoose = require('mongoose');
const Exam = require('../models/Exam');
const Subject = require('../models/Subject');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/apiResponse');
const { parseDateString, toDateKey, todayDateKey, diffDays } = require('../utils/dateUtils');
const { detectExamWarnings } = require('../services/examService');

function formatExam(examDoc) {
  const obj = examDoc.toObject ? examDoc.toObject() : examDoc;
  const dateKey = toDateKey(obj.date);
  const daysLeft = diffDays(dateKey, todayDateKey());
  return {
    ...obj,
    dateKey,
    daysLeft,
  };
}

async function listExams(req, res, next) {
  try {
    const { page, limit } = req.query;
    const skip = (page - 1) * limit;

    const [exams, allUserExams, total] = await Promise.all([
      Exam.find({ user: req.userId })
        .populate('subject', 'name code colorTag')
        .sort({ date: 1, startTime: 1 })
        .skip(skip)
        .limit(limit),
      Exam.find({ user: req.userId }).select('title date startTime durationMin'),
      Exam.countDocuments({ user: req.userId }),
    ]);

    const warnings = detectExamWarnings(allUserExams);

    return sendSuccess(res, {
      exams: exams.map(formatExam),
      warnings,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    return next(err);
  }
}

async function createExam(req, res, next) {
  try {
    const subject = await Subject.findOne({ _id: req.body.subject, user: req.userId });
    if (!subject) {
      return next(new ApiError(404, 'Subject not found', null, 'SUBJECT_NOT_FOUND'));
    }

    const today = todayDateKey();
    if (req.body.date < today && !req.body.confirmPastDate) {
      return next(
        new ApiError(
          422,
          'Exam date is in the past. Please confirm if you want to record a past exam.',
          { date: req.body.date },
          'PAST_DATE_CONFIRMATION_REQUIRED'
        )
      );
    }

    const exam = await Exam.create({
      user: req.userId,
      subject: subject._id,
      title: req.body.title,
      type: req.body.type,
      date: parseDateString(req.body.date),
      startTime: req.body.startTime,
      durationMin: req.body.durationMin,
      maxMarks: req.body.maxMarks,
      targetMarks: req.body.targetMarks,
      revisionDays: req.body.revisionDays ?? null,
      checklist: req.body.checklist,
    });

    await exam.populate('subject', 'name code colorTag');
    const allExams = await Exam.find({ user: req.userId }).select('title date startTime durationMin');
    const warnings = detectExamWarnings(allExams);

    return sendSuccess(res, { exam: formatExam(exam), warnings }, 201);
  } catch (err) {
    return next(err);
  }
}

async function getExam(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid exam id', null, 'INVALID_ID'));
    }
    const exam = await Exam.findOne({ _id: req.params.id, user: req.userId }).populate(
      'subject',
      'name code colorTag'
    );
    if (!exam) {
      return next(new ApiError(404, 'Exam not found', null, 'NOT_FOUND'));
    }
    return sendSuccess(res, { exam: formatExam(exam) });
  } catch (err) {
    return next(err);
  }
}

async function updateExam(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid exam id', null, 'INVALID_ID'));
    }

    const existing = await Exam.findOne({ _id: req.params.id, user: req.userId });
    if (!existing) {
      return next(new ApiError(404, 'Exam not found', null, 'NOT_FOUND'));
    }

    if (req.body.subject) {
      const subject = await Subject.findOne({ _id: req.body.subject, user: req.userId });
      if (!subject) {
        return next(new ApiError(404, 'Subject not found', null, 'SUBJECT_NOT_FOUND'));
      }
    }

    const nextMax = req.body.maxMarks ?? existing.maxMarks;
    const nextTarget = req.body.targetMarks ?? existing.targetMarks;
    if (nextTarget > nextMax) {
      return next(
        new ApiError(400, 'Target marks cannot exceed maximum marks', null, 'VALIDATION_ERROR')
      );
    }

    if (req.body.date && req.body.date < todayDateKey() && !req.body.confirmPastDate) {
      return next(
        new ApiError(
          422,
          'Exam date is in the past. Please confirm if you want to save a past exam date.',
          { date: req.body.date },
          'PAST_DATE_CONFIRMATION_REQUIRED'
        )
      );
    }

    const updates = { ...req.body };
    delete updates.confirmPastDate;
    if (updates.date) {
      updates.date = parseDateString(updates.date);
    }

    Object.assign(existing, updates);
    await existing.save();
    await existing.populate('subject', 'name code colorTag');

    const allExams = await Exam.find({ user: req.userId }).select('title date startTime durationMin');
    const warnings = detectExamWarnings(allExams);

    return sendSuccess(res, { exam: formatExam(existing), warnings });
  } catch (err) {
    return next(err);
  }
}

async function deleteExam(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid exam id', null, 'INVALID_ID'));
    }
    const exam = await Exam.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!exam) {
      return next(new ApiError(404, 'Exam not found', null, 'NOT_FOUND'));
    }
    if (mongoose.models.Session) {
      await mongoose.models.Session.deleteMany({ user: req.userId, exam: exam._id });
    }
    return sendSuccess(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listExams,
  createExam,
  getExam,
  updateExam,
  deleteExam,
};
