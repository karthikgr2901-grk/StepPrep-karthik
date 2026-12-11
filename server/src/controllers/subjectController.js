const mongoose = require('mongoose');
const Subject = require('../models/Subject');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/apiResponse');
const { deleteSubjectCascade } = require('../services/cascadeService');

async function listSubjects(req, res, next) {
  try {
    const { page, limit } = req.query;
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      Subject.find({ user: req.userId }).sort({ order: 1, createdAt: 1 }).skip(skip).limit(limit),
      Subject.countDocuments({ user: req.userId }),
    ]);

    return sendSuccess(res, {
      subjects: items,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    return next(err);
  }
}

async function createSubject(req, res, next) {
  try {
    const count = await Subject.countDocuments({ user: req.userId });
    const subject = await Subject.create({
      user: req.userId,
      name: req.body.name,
      code: req.body.code,
      colorTag: req.body.colorTag,
      order: req.body.order ?? count,
    });
    return sendSuccess(res, { subject }, 201);
  } catch (err) {
    return next(err);
  }
}

async function getSubject(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid subject id', null, 'INVALID_ID'));
    }
    const subject = await Subject.findOne({ _id: req.params.id, user: req.userId });
    if (!subject) {
      return next(new ApiError(404, 'Subject not found', null, 'NOT_FOUND'));
    }
    return sendSuccess(res, { subject });
  } catch (err) {
    return next(err);
  }
}

async function updateSubject(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid subject id', null, 'INVALID_ID'));
    }
    const subject = await Subject.findOneAndUpdate(
      { _id: req.params.id, user: req.userId },
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!subject) {
      return next(new ApiError(404, 'Subject not found', null, 'NOT_FOUND'));
    }
    return sendSuccess(res, { subject });
  } catch (err) {
    return next(err);
  }
}

async function deleteSubject(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid subject id', null, 'INVALID_ID'));
    }
    const subject = await Subject.findOne({ _id: req.params.id, user: req.userId });
    if (!subject) {
      return next(new ApiError(404, 'Subject not found', null, 'NOT_FOUND'));
    }

    await deleteSubjectCascade(req.userId, subject._id);
    await Subject.deleteOne({ _id: subject._id, user: req.userId });

    return sendSuccess(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listSubjects,
  createSubject,
  getSubject,
  updateSubject,
  deleteSubject,
};
