const mongoose = require('mongoose');
const { sendSuccess } = require('../utils/apiResponse');

async function getMe(req, res) {
  return sendSuccess(res, { user: req.user.toSafeObject() });
}

async function updateMe(req, res, next) {
  try {
    const allowedFields = [
      'name',
      'gradeOrCourse',
      'goal',
      'availability',
      'blackoutDates',
      'sessionLength',
      'breakLength',
      'preferredTime',
      'theme',
      'density',
      'notificationPrefs',
      'aiApps',
      'slogansEnabled',
      'onboardingCompleted',
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        if (field === 'notificationPrefs' && req.user.notificationPrefs) {
          req.user.notificationPrefs = {
            ...req.user.notificationPrefs.toObject(),
            ...req.body.notificationPrefs,
          };
        } else {
          req.user[field] = req.body[field];
        }
      }
    }

    await req.user.save();
    return sendSuccess(res, { user: req.user.toSafeObject() });
  } catch (err) {
    return next(err);
  }
}

async function exportMyData(req, res, next) {
  try {
    const userId = req.user._id;
    const data = {
      exportedAt: new Date().toISOString(),
      user: req.user.toSafeObject(),
    };

    const modelNames = Object.keys(mongoose.models).filter((name) => name !== 'User');
    for (const name of modelNames) {
      data[name] = await mongoose.models[name].find({ user: userId }).lean();
    }

    res.setHeader('Content-Disposition', 'attachment; filename="stepprep-export.json"');
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getMe,
  updateMe,
  exportMyData,
};
