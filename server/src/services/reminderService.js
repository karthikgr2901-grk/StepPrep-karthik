const nodemailer = require('nodemailer');
const Notification = require('../models/Notification');
const Session = require('../models/Session');
const Plan = require('../models/Plan');
const Exam = require('../models/Exam');
const User = require('../models/User');
const env = require('../config/env');
const { todayDateKey, toDateKey, diffDays } = require('../utils/dateUtils');

let transporter = null;
if (env.smtpHost) {
  transporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth: env.smtpUser ? { user: env.smtpUser, pass: env.smtpPass } : undefined,
  });
}

async function createReminderIfNew(user, type, dedupeKey, message) {
  try {
    const existing = await Notification.findOne({ user: user._id, dedupeKey });
    if (existing) return null;

    const notif = await Notification.create({
      user: user._id,
      type,
      dedupeKey,
      message,
      scheduledFor: new Date(),
    });

    if (transporter && user.notificationPrefs?.emailReminders) {
      try {
        await transporter.sendMail({
          from: env.smtpFrom,
          to: user.email,
          subject: 'StepPrep Study Reminder',
          text: message,
        });
      } catch {
        // Email delivery failure does not block in-app notifications
      }
    }

    return notif;
  } catch (err) {
    if (err.code === 11000) return null;
    throw err;
  }
}

async function generateRemindersForUser(user) {
  const todayKey = todayDateKey();
  const prefs = user.notificationPrefs || {};
  const created = [];

  const activePlan = await Plan.findOne({ user: user._id, isActive: true });

  if (activePlan && prefs.dailySessions !== false) {
    const todayCount = await Session.countDocuments({
      user: user._id,
      plan: activePlan._id,
      dateKey: todayKey,
      status: 'planned',
    });
    if (todayCount > 0) {
      const n = await createReminderIfNew(
        user,
        'daily_sessions',
        `daily:${todayKey}`,
        `You have ${todayCount} study session(s) scheduled for today (${todayKey}).`
      );
      if (n) created.push(n);
    }
  }

  if (activePlan && prefs.missedSessions !== false) {
    const missedCount = await Session.countDocuments({
      user: user._id,
      plan: activePlan._id,
      status: 'missed',
    });
    if (missedCount > 0) {
      const n = await createReminderIfNew(
        user,
        'missed_sessions',
        `missed:${todayKey}`,
        `You have ${missedCount} missed session(s). Open Study Plan to reschedule them.`
      );
      if (n) created.push(n);
    }
  }

  if (prefs.examReminders !== false) {
    const exams = await Exam.find({ user: user._id }).lean();
    for (const exam of exams) {
      const dk = toDateKey(exam.date);
      const daysLeft = diffDays(dk, todayKey);
      if ([7, 3, 1].includes(daysLeft)) {
        const n = await createReminderIfNew(
          user,
          'exam_reminder',
          `exam:${exam._id}:${daysLeft}:${todayKey}`,
          `Upcoming exam in ${daysLeft} day(s): "${exam.title}" on ${dk}.`
        );
        if (n) created.push(n);
      }
    }
  }

  return created;
}

async function generateRemindersForAllUsers() {
  const users = await User.find({});
  for (const user of users) {
    await generateRemindersForUser(user);
  }
}

module.exports = {
  generateRemindersForUser,
  generateRemindersForAllUsers,
};
