const cron = require('node-cron');
const User = require('../models/User');
const Plan = require('../models/Plan');
const Session = require('../models/Session');
const Exam = require('../models/Exam');
const Subject = require('../models/Subject');
const Topic = require('../models/Topic');
const plannerService = require('../services/plannerService');
const reminderService = require('../services/reminderService');
const { parseDateString, todayDateKey } = require('../utils/dateUtils');

async function runNightlyReschedule() {
  const todayKey = todayDateKey();
  const activePlans = await Plan.find({ isActive: true });

  for (const plan of activePlans) {
    const missedCount = await Session.countDocuments({
      user: plan.user,
      plan: plan._id,
      status: 'planned',
      dateKey: { $lt: todayKey },
    });

    if (missedCount === 0) continue;

    await Session.updateMany(
      { user: plan.user, plan: plan._id, status: 'planned', dateKey: { $lt: todayKey } },
      { $set: { status: 'missed' } }
    );

    const [user, exams, subjects, topics, existingSessions] = await Promise.all([
      User.findById(plan.user),
      Exam.find({ user: plan.user }).lean(),
      Subject.find({ user: plan.user }).lean(),
      Topic.find({ user: plan.user }).lean(),
      Session.find({ user: plan.user, plan: plan._id }).lean(),
    ]);
    if (!user) continue;

    const result = plannerService.rescheduleMissed({
      user: user.toObject(),
      exams,
      subjects,
      topics,
      existingSessions,
      todayKey,
      version: plan.version + 1,
    });

    plan.isActive = false;
    await plan.save();

    const nextPlan = await Plan.create({
      user: user._id,
      version: result.version,
      generatedAt: new Date(),
      paramsSnapshot: { ...plan.paramsSnapshot, rescheduledAt: todayKey },
      atRiskReport: result.atRiskReport,
      workloadWarnings: result.workloadWarnings,
      isActive: true,
    });

    if (result.sessions.length > 0) {
      await Session.insertMany(
        result.sessions.map((s) => ({
          user: user._id,
          plan: nextPlan._id,
          exam: s.exam || null,
          subject: s.subject,
          topic: s.topic,
          type: s.type,
          date: parseDateString(s.dateKey),
          dateKey: s.dateKey,
          startTime: s.startTime,
          durationMin: s.durationMin,
          status: s.status || 'planned',
          locked: Boolean(s.locked),
          actualMinutes: s.actualMinutes || 0,
          notes: s.notes || '',
        }))
      );
    }
  }
}

function startCronJobs() {
  const nightly = cron.schedule('0 2 * * *', () => {
    runNightlyReschedule().catch((err) => console.error('Nightly reschedule error:', err.message));
  });
  const morning = cron.schedule('0 7 * * *', () => {
    reminderService
      .generateRemindersForAllUsers()
      .catch((err) => console.error('Reminder cron error:', err.message));
  });
  return [nightly, morning];
}

module.exports = {
  startCronJobs,
  runNightlyReschedule,
};
