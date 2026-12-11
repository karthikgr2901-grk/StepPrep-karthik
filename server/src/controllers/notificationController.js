const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/apiResponse');
const { generateRemindersForUser } = require('../services/reminderService');

async function listNotifications(req, res, next) {
  try {
    await generateRemindersForUser(req.user);

    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 50);
    const skip = (page - 1) * limit;

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find({ user: req.userId })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Notification.countDocuments({ user: req.userId }),
      Notification.countDocuments({ user: req.userId, readAt: null }),
    ]);

    return sendSuccess(res, {
      notifications,
      unreadCount,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    return next(err);
  }
}

async function markAsRead(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return next(new ApiError(400, 'Invalid notification id', null, 'INVALID_ID'));
    }
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.userId },
      { $set: { readAt: new Date() } },
      { new: true }
    );
    if (!notification) {
      return next(new ApiError(404, 'Notification not found', null, 'NOT_FOUND'));
    }
    return sendSuccess(res, { notification });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listNotifications,
  markAsRead,
};
