const PDFDocument = require('pdfkit');
const Plan = require('../models/Plan');
const Session = require('../models/Session');
const Exam = require('../models/Exam');
const { toDateKey, parseTimeToMinutes } = require('../utils/dateUtils');

function formatIcsDateTime(dateKey, timeStr = '09:00', addMinutes = 0) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const startMin = parseTimeToMinutes(timeStr) + addMinutes;
  const base = new Date(Date.UTC(y, m - 1, d, 0, startMin, 0));
  const yr = base.getUTCFullYear();
  const mo = String(base.getUTCMonth() + 1).padStart(2, '0');
  const dy = String(base.getUTCDate()).padStart(2, '0');
  const hr = String(base.getUTCHours()).padStart(2, '0');
  const mn = String(base.getUTCMinutes()).padStart(2, '0');
  return `${yr}${mo}${dy}T${hr}${mn}00Z`;
}

function escapeIcs(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

async function exportCalendarIcs(req, res, next) {
  try {
    const activePlan = await Plan.findOne({ user: req.userId, isActive: true });
    const [sessions, exams] = await Promise.all([
      activePlan
        ? Session.find({ user: req.userId, plan: activePlan._id })
            .populate('subject', 'name')
            .populate('topic', 'title')
            .sort({ dateKey: 1, startTime: 1 })
        : Promise.resolve([]),
      Exam.find({ user: req.userId }).populate('subject', 'name').sort({ date: 1 }),
    ]);

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//StepPrep//Exam Study Planner//EN',
      'CALSCALE:GREGORIAN',
    ];

    for (const s of sessions) {
      const start = formatIcsDateTime(s.dateKey, s.startTime, 0);
      const end = formatIcsDateTime(s.dateKey, s.startTime, s.durationMin);
      const summary = `[${s.type.toUpperCase()}] ${s.topic?.title || 'Study Topic'} (${s.subject?.name || 'Subject'})`;
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:session-${s._id}@stepprep.local`);
      lines.push(`DTSTAMP:${formatIcsDateTime(s.dateKey, s.startTime, 0)}`);
      lines.push(`DTSTART:${start}`);
      lines.push(`DTEND:${end}`);
      lines.push(`SUMMARY:${escapeIcs(summary)}`);
      if (s.notes) lines.push(`DESCRIPTION:${escapeIcs(s.notes)}`);
      lines.push('END:VEVENT');
    }

    for (const ex of exams) {
      const dk = toDateKey(ex.date);
      const start = formatIcsDateTime(dk, ex.startTime || '09:00', 0);
      const end = formatIcsDateTime(dk, ex.startTime || '09:00', ex.durationMin || 180);
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:exam-${ex._id}@stepprep.local`);
      lines.push(`DTSTAMP:${start}`);
      lines.push(`DTSTART:${start}`);
      lines.push(`DTEND:${end}`);
      lines.push(`SUMMARY:${escapeIcs(`EXAM: ${ex.title} (${ex.subject?.name || ''})`)}`);
      lines.push('END:VEVENT');
    }

    lines.push('END:VCALENDAR');

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="stepprep-schedule.ics"');
    return res.send(lines.join('\r\n'));
  } catch (err) {
    return next(err);
  }
}

async function exportPlanPdf(req, res, next) {
  try {
    const activePlan = await Plan.findOne({ user: req.userId, isActive: true });
    const sessions = activePlan
      ? await Session.find({ user: req.userId, plan: activePlan._id })
          .populate('subject', 'name')
          .populate('topic', 'title')
          .sort({ dateKey: 1, startTime: 1 })
      : [];

    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="stepprep-study-plan.pdf"');
    doc.pipe(res);

    doc.fontSize(20).text('StepPrep Study Plan', { align: 'left' });
    doc.moveDown(0.3);
    doc.fontSize(10).text(`Student: ${req.user.name} (${req.user.email})`);
    doc.text(
      activePlan
        ? `Plan Version: v${activePlan.version} | Generated: ${new Date(activePlan.generatedAt).toISOString().slice(0, 10)}`
        : 'No active study plan generated yet.'
    );
    doc.moveDown(1);

    if (sessions.length === 0) {
      doc.fontSize(12).text('No sessions scheduled.');
    } else {
      let currentDate = '';
      for (const s of sessions) {
        if (s.dateKey !== currentDate) {
          currentDate = s.dateKey;
          doc.moveDown(0.5);
          doc.fontSize(12).text(currentDate, { underline: true });
        }
        const line = `${s.startTime} (${s.durationMin}m) [${s.type}] ${s.topic?.title || 'Topic'} - ${s.subject?.name || 'Subject'} [${s.status}]`;
        doc.fontSize(10).text(line);
      }
    }

    if (activePlan?.atRiskReport?.length) {
      doc.moveDown(1);
      doc.fontSize(13).text('At-Risk Overflow Topics');
      for (const item of activePlan.atRiskReport) {
        doc.fontSize(10).text(`${item.topicTitle} (${item.subjectName}): ${item.hoursShort}h short`);
      }
    }

    doc.end();
    return undefined;
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  exportCalendarIcs,
  exportPlanPdf,
};
