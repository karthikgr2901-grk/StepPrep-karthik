const Exam = require('../models/Exam');
const Plan = require('../models/Plan');
const Session = require('../models/Session');
const { sendSuccess } = require('../utils/apiResponse');
const { toDateKey, diffDays, todayDateKey } = require('../utils/dateUtils');

/**
 * Live reminders derived from real data (exams, planned sessions, missed work).
 * The browser sends its own local date (?today=YYYY-MM-DD) so "today" follows the user's timezone.
 */
async function listReminders(req, res, next) {
  try {
    const todayKey = /^\d{4}-\d{2}-\d{2}$/.test(req.query.today || '') ? req.query.today : todayDateKey();
    const reminders = [];

    const [exams, plan] = await Promise.all([
      Exam.find({ user: req.userId }).populate('subject', 'name colorTag').lean(),
      Plan.findOne({ user: req.userId, isActive: true }).select('_id').lean(),
    ]);

    for (const exam of exams) {
      const dateKey = toDateKey(exam.date);
      const daysLeft = diffDays(dateKey, todayKey);
      if (daysLeft >= 0 && daysLeft <= 7) {
        reminders.push({
          id: `exam:${exam._id}:${todayKey}`,
          kind: 'exam',
          title: `${exam.title} ${daysLeft === 0 ? 'is today' : daysLeft === 1 ? 'is tomorrow' : `is in ${daysLeft} days`}`,
          detail: `${exam.subject?.name || 'Exam'} · ${dateKey} at ${exam.startTime || '09:00'}`,
          dateKey,
          time: exam.startTime || '09:00',
          priority: daysLeft <= 2 ? 'high' : 'medium',
          link: `/app/exams/${exam._id}`,
        });
      }
    }

    if (plan) {
      const sessions = await Session.find({
        user: req.userId,
        plan: plan._id,
        $or: [
          { dateKey: todayKey, type: { $in: ['revise', 'final-revise'] }, status: 'planned' },
          { dateKey: { $lt: todayKey }, status: { $in: ['missed', 'planned'] } },
        ],
      })
        .populate('topic', 'title')
        .populate('subject', 'name')
        .sort({ dateKey: 1, startTime: 1 })
        .limit(60)
        .lean();

      for (const s of sessions) {
        const topicTitle = s.topic?.title || 'Topic';
        if (s.dateKey < todayKey) {
          reminders.push({
            id: `overdue:${s._id}`,
            kind: 'overdue',
            title: `Overdue: ${topicTitle}`,
            detail: `${s.subject?.name || ''} · was due ${s.dateKey}`,
            dateKey: s.dateKey,
            time: s.startTime,
            priority: 'high',
            link: '/app/plan',
          });
        } else {
          reminders.push({
            id: `rev:${s._id}`,
            kind: 'revision',
            title: `Revise ${topicTitle}`,
            detail: `${s.subject?.name || ''} · today at ${s.startTime} (${s.durationMin} min)`,
            dateKey: s.dateKey,
            time: s.startTime,
            priority: s.type === 'final-revise' ? 'high' : 'medium',
            link: '/app/today',
          });
        }
      }
    }

    const order = { high: 0, medium: 1, low: 2 };
    reminders.sort((a, b) => order[a.priority] - order[b.priority] || (a.dateKey + (a.time || '')).localeCompare(b.dateKey + (b.time || '')));

    return sendSuccess(res, { reminders, todayKey });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listReminders };
