const mongoose = require('mongoose');
const Flashcard = require('../models/Flashcard');
const Topic = require('../models/Topic');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/apiResponse');

async function listFlashcards(req, res, next) {
  try {
    const filter = { user: req.userId };
    if (req.query.topic) {
      if (!mongoose.Types.ObjectId.isValid(req.query.topic)) {
        return next(new ApiError(400, 'Invalid topic id', null, 'INVALID_ID'));
      }
      filter.topic = req.query.topic;
    }
    if (req.query.dueOnly === 'true') {
      filter.dueDate = { $lte: new Date() };
    }

    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 100);
    const skip = (page - 1) * limit;

    const [flashcards, total] = await Promise.all([
      Flashcard.find(filter)
        .populate({
          path: 'topic',
          select: 'title subject',
          populate: { path: 'subject', select: 'name code colorTag' },
        })
        .sort({ dueDate: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Flashcard.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      flashcards,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    return next(err);
  }
}

async function createFlashcard(req, res, next) {
  try {
    const topic = await Topic.findOne({ _id: req.body.topic, user: req.userId });
    if (!topic) {
      return next(new ApiError(404, 'Topic not found', null, 'NOT_FOUND'));
    }

    const flashcard = await Flashcard.create({
      user: req.userId,
      topic: topic._id,
      front: req.body.front,
      back: req.body.back,
    });
    await flashcard.populate({
      path: 'topic',
      select: 'title subject',
      populate: { path: 'subject', select: 'name code colorTag' },
    });

    return sendSuccess(res, { flashcard }, 201);
  } catch (err) {
    return next(err);
  }
}

async function updateFlashcard(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid flashcard id', null, 'INVALID_ID'));
    }
    const flashcard = await Flashcard.findOneAndUpdate(
      { _id: req.params.id, user: req.userId },
      { $set: req.body },
      { new: true, runValidators: true }
    ).populate({
      path: 'topic',
      select: 'title subject',
      populate: { path: 'subject', select: 'name code colorTag' },
    });

    if (!flashcard) {
      return next(new ApiError(404, 'Flashcard not found', null, 'NOT_FOUND'));
    }
    return sendSuccess(res, { flashcard });
  } catch (err) {
    return next(err);
  }
}

async function reviewFlashcard(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid flashcard id', null, 'INVALID_ID'));
    }

    const card = await Flashcard.findOne({ _id: req.params.id, user: req.userId });
    if (!card) {
      return next(new ApiError(404, 'Flashcard not found', null, 'NOT_FOUND'));
    }

    const { quality } = req.body; // 1=Again, 2=Hard, 3=Good, 4=Easy
    let ease = card.easeFactor || 2.5;
    let reps = card.repetitions || 0;
    let interval = card.intervalDays || 1;

    if (quality === 1) {
      reps = 0;
      interval = 1;
      ease = Math.max(1.3, ease - 0.2);
    } else {
      reps += 1;
      if (reps === 1) {
        interval = quality === 2 ? 1 : quality === 3 ? 2 : 4;
      } else if (reps === 2) {
        interval = quality === 2 ? 3 : quality === 3 ? 6 : 8;
      } else {
        const mult = quality === 2 ? 1.2 : quality === 3 ? ease : ease * 1.3;
        interval = Math.max(1, Math.round(interval * mult));
      }
      ease = Math.max(1.3, Math.min(4.0, ease + (quality === 4 ? 0.15 : quality === 2 ? -0.1 : 0)));
    }

    const nextDue = new Date(Date.now() + interval * 24 * 60 * 60 * 1000);
    card.easeFactor = Number(ease.toFixed(2));
    card.repetitions = reps;
    card.intervalDays = interval;
    card.dueDate = nextDue;
    await card.save();

    return sendSuccess(res, { flashcard: card });
  } catch (err) {
    return next(err);
  }
}

async function deleteFlashcard(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid flashcard id', null, 'INVALID_ID'));
    }
    const card = await Flashcard.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!card) {
      return next(new ApiError(404, 'Flashcard not found', null, 'NOT_FOUND'));
    }
    return sendSuccess(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listFlashcards,
  createFlashcard,
  updateFlashcard,
  reviewFlashcard,
  deleteFlashcard,
};
