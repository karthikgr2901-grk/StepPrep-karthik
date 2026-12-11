const mongoose = require('mongoose');
const Note = require('../models/Note');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/apiResponse');

async function listNotes(req, res, next) {
  try {
    const filter = { user: req.userId };
    if (req.query.subject) {
      if (!mongoose.Types.ObjectId.isValid(req.query.subject)) {
        return next(new ApiError(400, 'Invalid subject id', null, 'INVALID_ID'));
      }
      filter.subject = req.query.subject;
    }
    if (req.query.topic) {
      if (!mongoose.Types.ObjectId.isValid(req.query.topic)) {
        return next(new ApiError(400, 'Invalid topic id', null, 'INVALID_ID'));
      }
      filter.topic = req.query.topic;
    }
    if (req.query.tag) {
      filter.tags = req.query.tag.trim();
    }
    if (req.query.pinned === 'true') {
      filter.pinned = true;
    }
    if (req.query.q && req.query.q.trim()) {
      const escaped = req.query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ title: regex }, { bodyMarkdown: regex }, { tags: regex }];
    }

    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 50);
    const skip = (page - 1) * limit;

    const [notes, total] = await Promise.all([
      Note.find(filter)
        .populate('subject', 'name code colorTag')
        .populate('topic', 'title')
        .sort({ pinned: -1, updatedAt: -1 })
        .skip(skip)
        .limit(limit),
      Note.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      notes,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    return next(err);
  }
}

async function getNote(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid note id', null, 'INVALID_ID'));
    }
    const note = await Note.findOne({ _id: req.params.id, user: req.userId })
      .populate('subject', 'name code colorTag')
      .populate('topic', 'title');
    if (!note) {
      return next(new ApiError(404, 'Note not found', null, 'NOT_FOUND'));
    }
    return sendSuccess(res, { note });
  } catch (err) {
    return next(err);
  }
}

async function createNote(req, res, next) {
  try {
    const subject = await Subject.findOne({ _id: req.body.subject, user: req.userId });
    if (!subject) {
      return next(new ApiError(404, 'Subject not found', null, 'NOT_FOUND'));
    }
    if (req.body.topic) {
      const topic = await Topic.findOne({ _id: req.body.topic, user: req.userId });
      if (!topic) {
        return next(new ApiError(404, 'Topic not found', null, 'NOT_FOUND'));
      }
    }

    const note = await Note.create({
      user: req.userId,
      subject: subject._id,
      topic: req.body.topic || null,
      title: req.body.title,
      bodyMarkdown: req.body.bodyMarkdown,
      tags: req.body.tags,
      pinned: req.body.pinned,
    });

    await note.populate('subject', 'name code colorTag');
    await note.populate('topic', 'title');
    return sendSuccess(res, { note }, 201);
  } catch (err) {
    return next(err);
  }
}

async function updateNote(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid note id', null, 'INVALID_ID'));
    }
    const note = await Note.findOneAndUpdate(
      { _id: req.params.id, user: req.userId },
      { $set: req.body },
      { new: true, runValidators: true }
    )
      .populate('subject', 'name code colorTag')
      .populate('topic', 'title');

    if (!note) {
      return next(new ApiError(404, 'Note not found', null, 'NOT_FOUND'));
    }
    return sendSuccess(res, { note });
  } catch (err) {
    return next(err);
  }
}

async function deleteNote(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid note id', null, 'INVALID_ID'));
    }
    const note = await Note.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!note) {
      return next(new ApiError(404, 'Note not found', null, 'NOT_FOUND'));
    }
    return sendSuccess(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
}

async function addAttachment(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid note id', null, 'INVALID_ID'));
    }
    if (!req.file) {
      return next(new ApiError(400, 'Please select a PDF or image file to upload', null, 'NO_FILE'));
    }

    const note = await Note.findOne({ _id: req.params.id, user: req.userId });
    if (!note) {
      return next(new ApiError(404, 'Note not found', null, 'NOT_FOUND'));
    }

    note.attachments.push({
      url: `/uploads/${req.file.filename}`,
      publicId: req.file.filename,
      mime: req.file.mimetype,
      size: req.file.size,
      originalName: req.file.originalname,
    });
    await note.save();
    await note.populate('subject', 'name code colorTag');
    await note.populate('topic', 'title');

    return sendSuccess(res, { note }, 201);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listNotes,
  getNote,
  createNote,
  updateNote,
  deleteNote,
  addAttachment,
};
