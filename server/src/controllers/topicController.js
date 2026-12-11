const mongoose = require('mongoose');
const Topic = require('../models/Topic');
const Unit = require('../models/Unit');
const Subject = require('../models/Subject');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/apiResponse');
const { detectCycleWithNames, buildSuggestedPrerequisites } = require('../services/graphService');

async function listTopics(req, res, next) {
  try {
    const filter = { user: req.userId };
    if (req.query.subject) {
      if (!mongoose.Types.ObjectId.isValid(req.query.subject)) {
        return next(new ApiError(400, 'Invalid subject id', null, 'INVALID_ID'));
      }
      filter.subject = req.query.subject;
    }

    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 200);
    const skip = (page - 1) * limit;

    const [topics, total] = await Promise.all([
      Topic.find(filter)
        .populate('unit', 'title order')
        .populate('subject', 'name code colorTag')
        .sort({ order: 1, createdAt: 1 })
        .skip(skip)
        .limit(limit),
      Topic.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      topics,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    return next(err);
  }
}

async function createTopic(req, res, next) {
  try {
    const [subject, unit] = await Promise.all([
      Subject.findOne({ _id: req.body.subject, user: req.userId }),
      Unit.findOne({ _id: req.body.unit, user: req.userId }),
    ]);

    if (!subject || !unit) {
      return next(new ApiError(404, 'Subject or unit not found', null, 'NOT_FOUND'));
    }

    if (req.body.prerequisites?.length) {
      const validCount = await Topic.countDocuments({
        _id: { $in: req.body.prerequisites },
        user: req.userId,
      });
      if (validCount !== req.body.prerequisites.length) {
        return next(new ApiError(400, 'One or more prerequisite topics were not found', null, 'INVALID_PREREQ'));
      }
    }

    const count = await Topic.countDocuments({ user: req.userId, unit: unit._id });
    const now = new Date();
    const isStudied = req.body.status === 'studied' || req.body.status === 'revised';

    const topic = await Topic.create({
      user: req.userId,
      subject: subject._id,
      unit: unit._id,
      title: req.body.title,
      estimatedHours: req.body.estimatedHours,
      difficulty: req.body.difficulty,
      weightage: req.body.weightage,
      importance: req.body.importance,
      status: req.body.status,
      confidence: req.body.confidence,
      prerequisites: req.body.prerequisites,
      order: req.body.order ?? count,
      lastStudiedAt: isStudied ? now : null,
      lastRevisedAt: req.body.status === 'revised' ? now : null,
      revisionCount: req.body.status === 'revised' ? 1 : 0,
    });

    return sendSuccess(res, { topic }, 201);
  } catch (err) {
    return next(err);
  }
}

async function updateTopic(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid topic id', null, 'INVALID_ID'));
    }

    const existing = await Topic.findOne({ _id: req.params.id, user: req.userId });
    if (!existing) {
      return next(new ApiError(404, 'Topic not found', null, 'NOT_FOUND'));
    }

    if (req.body.unit) {
      const unit = await Unit.findOne({ _id: req.body.unit, user: req.userId });
      if (!unit) {
        return next(new ApiError(404, 'Target unit not found', null, 'NOT_FOUND'));
      }
    }

    const updates = { ...req.body };
    if (updates.status && updates.status !== existing.status) {
      const now = new Date();
      if (updates.status === 'studied' && !existing.lastStudiedAt) {
        updates.lastStudiedAt = now;
      }
      if (updates.status === 'revised') {
        updates.lastRevisedAt = now;
        updates.revisionCount = (existing.revisionCount || 0) + 1;
        if (!existing.lastStudiedAt) updates.lastStudiedAt = now;
      }
    }

    Object.assign(existing, updates);
    await existing.save();

    return sendSuccess(res, { topic: existing });
  } catch (err) {
    return next(err);
  }
}

async function deleteTopic(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid topic id', null, 'INVALID_ID'));
    }
    const topic = await Topic.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!topic) {
      return next(new ApiError(404, 'Topic not found', null, 'NOT_FOUND'));
    }
    await Topic.updateMany({ user: req.userId }, { $pull: { prerequisites: topic._id } });
    return sendSuccess(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
}

async function bulkUpdateStatus(req, res, next) {
  try {
    const { topicIds, status, confidence } = req.body;
    const now = new Date();
    const setFields = { status };
    if (confidence !== undefined) setFields.confidence = confidence;
    if (status === 'studied' || status === 'revised') setFields.lastStudiedAt = now;
    if (status === 'revised') setFields.lastRevisedAt = now;

    const result = await Topic.updateMany(
      { _id: { $in: topicIds }, user: req.userId },
      { $set: setFields }
    );

    return sendSuccess(res, { modifiedCount: result.modifiedCount });
  } catch (err) {
    return next(err);
  }
}

async function updatePrerequisites(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid topic id', null, 'INVALID_ID'));
    }

    const topic = await Topic.findOne({ _id: req.params.id, user: req.userId });
    if (!topic) {
      return next(new ApiError(404, 'Topic not found', null, 'NOT_FOUND'));
    }

    const uniquePrereqs = [...new Set(req.body.prerequisites)];
    if (uniquePrereqs.length > 0) {
      const found = await Topic.countDocuments({
        _id: { $in: uniquePrereqs },
        user: req.userId,
      });
      if (found !== uniquePrereqs.length) {
        return next(new ApiError(400, 'One or more prerequisite topics not found', null, 'INVALID_PREREQ'));
      }
    }

    const allUserTopics = await Topic.find({ user: req.userId }).select('title prerequisites');
    const cycleNames = detectCycleWithNames(allUserTopics, topic._id, uniquePrereqs);
    if (cycleNames) {
      return next(
        new ApiError(
          422,
          `Prerequisite cycle detected: ${cycleNames.join(' -> ')}`,
          { cycle: cycleNames },
          'PREREQUISITE_CYCLE'
        )
      );
    }

    topic.prerequisites = uniquePrereqs;
    await topic.save();

    return sendSuccess(res, { topic });
  } catch (err) {
    return next(err);
  }
}

async function getSubjectGraph(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid subject id', null, 'INVALID_ID'));
    }

    const subject = await Subject.findOne({ _id: req.params.id, user: req.userId });
    if (!subject) {
      return next(new ApiError(404, 'Subject not found', null, 'NOT_FOUND'));
    }

    const [units, topics] = await Promise.all([
      Unit.find({ user: req.userId, subject: subject._id }).sort({ order: 1, createdAt: 1 }),
      Topic.find({ user: req.userId, subject: subject._id }).sort({ order: 1, createdAt: 1 }),
    ]);

    const edges = [];
    for (const t of topics) {
      for (const prereqId of t.prerequisites || []) {
        edges.push({
          from: prereqId.toString(),
          to: t._id.toString(),
        });
      }
    }

    const suggestions = buildSuggestedPrerequisites(topics);

    return sendSuccess(res, {
      subject,
      units,
      topics,
      edges,
      suggestions,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listTopics,
  createTopic,
  updateTopic,
  deleteTopic,
  bulkUpdateStatus,
  updatePrerequisites,
  getSubjectGraph,
};
