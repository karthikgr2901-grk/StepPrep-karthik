const mongoose = require('mongoose');
const Unit = require('../models/Unit');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/apiResponse');

async function listUnits(req, res, next) {
  try {
    const filter = { user: req.userId };
    if (req.query.subject) {
      if (!mongoose.Types.ObjectId.isValid(req.query.subject)) {
        return next(new ApiError(400, 'Invalid subject id', null, 'INVALID_ID'));
      }
      filter.subject = req.query.subject;
    }

    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 100);
    const skip = (page - 1) * limit;

    const [units, total] = await Promise.all([
      Unit.find(filter).sort({ order: 1, createdAt: 1 }).skip(skip).limit(limit),
      Unit.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      units,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    return next(err);
  }
}

async function createUnit(req, res, next) {
  try {
    const subject = await Subject.findOne({ _id: req.body.subject, user: req.userId });
    if (!subject) {
      return next(new ApiError(404, 'Subject not found', null, 'NOT_FOUND'));
    }

    const count = await Unit.countDocuments({ user: req.userId, subject: subject._id });
    const unit = await Unit.create({
      user: req.userId,
      subject: subject._id,
      title: req.body.title,
      order: req.body.order ?? count,
    });

    return sendSuccess(res, { unit }, 201);
  } catch (err) {
    return next(err);
  }
}

async function updateUnit(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid unit id', null, 'INVALID_ID'));
    }
    const unit = await Unit.findOneAndUpdate(
      { _id: req.params.id, user: req.userId },
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!unit) {
      return next(new ApiError(404, 'Unit not found', null, 'NOT_FOUND'));
    }
    return sendSuccess(res, { unit });
  } catch (err) {
    return next(err);
  }
}

async function deleteUnit(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid unit id', null, 'INVALID_ID'));
    }
    const unit = await Unit.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!unit) {
      return next(new ApiError(404, 'Unit not found', null, 'NOT_FOUND'));
    }

    const deletedTopicIds = await Topic.find({ user: req.userId, unit: unit._id }).distinct('_id');
    await Topic.deleteMany({ user: req.userId, unit: unit._id });
    if (deletedTopicIds.length > 0) {
      await Topic.updateMany(
        { user: req.userId },
        { $pull: { prerequisites: { $in: deletedTopicIds } } }
      );
    }

    return sendSuccess(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listUnits,
  createUnit,
  updateUnit,
  deleteUnit,
};
