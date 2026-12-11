const {
  parseDateString,
  toDateKey,
  diffDays,
  addDaysKey,
  parseTimeToMinutes,
} = require('../utils/dateUtils');
const { detectCycleWithNames } = require('./graphService');

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

const PREFERRED_START_MINUTES = {
  morning: 7 * 60,
  afternoon: 13 * 60,
  evening: 17 * 60,
  night: 20 * 60,
};

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function minutesToTime(totalMin) {
  const safe = ((totalMin % 1440) + 1440) % 1440;
  const h = String(Math.floor(safe / 60)).padStart(2, '0');
  const m = String(safe % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function getWeekdayKey(dateKey) {
  const d = parseDateString(dateKey);
  return WEEKDAY_KEYS[d.getUTCDay()];
}

function computePriorityScores(topics) {
  const bySubject = new Map();
  for (const t of topics) {
    const sid = String(t.subject);
    if (!bySubject.has(sid)) bySubject.set(sid, []);
    bySubject.get(sid).push(t);
  }

  const importanceMap = {
    'must-know': 1,
    'should-know': 0.5,
    'nice-to-know': 0,
  };

  const rawPriority = new Map();

  for (const subjectTopics of bySubject.values()) {
    const maxWeight = Math.max(...subjectTopics.map((t) => Number(t.weightage || 0)), 0);
    for (const t of subjectTopics) {
      const id = String(t._id);
      const weightageNorm = maxWeight > 0 ? Number(t.weightage || 0) / maxWeight : 0.5;
      const importanceNorm = importanceMap[t.importance] ?? 0.5;
      const confidenceNorm = clamp((Number(t.confidence ?? 3) - 1) / 4, 0, 1);
      const difficultyNorm = clamp((Number(t.difficulty ?? 3) - 1) / 4, 0, 1);

      const score =
        0.4 * weightageNorm +
        0.25 * importanceNorm +
        0.2 * (1 - confidenceNorm) +
        0.15 * difficultyNorm;

      rawPriority.set(id, Number(score.toFixed(6)));
    }
  }

  // Propagate priority upward: prerequisite inherits at least the priority of its highest dependent
  const propagated = new Map(rawPriority);
  const topicMap = new Map(topics.map((t) => [String(t._id), t]));
  let changed = true;
  let guard = 0;
  while (changed && guard < topics.length + 2) {
    changed = false;
    guard += 1;
    for (const t of topics) {
      const tid = String(t._id);
      const myScore = propagated.get(tid) || 0;
      for (const pid of t.prerequisites || []) {
        const prereqId = String(pid);
        if (!topicMap.has(prereqId)) continue;
        if ((propagated.get(prereqId) || 0) < myScore) {
          propagated.set(prereqId, myScore);
          changed = true;
        }
      }
    }
  }

  return propagated;
}

function computeExamWindows(exams, topics, startDateKey) {
  const examList = [...exams].sort((a, b) => toDateKey(a.date).localeCompare(toDateKey(b.date)));
  const subjectExamMap = new Map();

  for (const exam of examList) {
    const sid = String(exam.subject);
    const examDateKey = toDateKey(exam.date);
    if (examDateKey < startDateKey) continue;
    if (!subjectExamMap.has(sid)) {
      const daysAvailable = Math.max(0, diffDays(examDateKey, startDateKey));
      const defaultRev = daysAvailable === 0 ? 0 : clamp(Math.round(0.2 * daysAvailable), 1, 10);
      const revDays = clamp(exam.revisionDays ?? defaultRev, 0, Math.max(0, daysAvailable));
      const revisionStartKey =
        revDays > 0 ? addDaysKey(examDateKey, -revDays) : examDateKey;
      const clampedRevStart = revisionStartKey < startDateKey ? startDateKey : revisionStartKey;
      const learningEndKey = addDaysKey(clampedRevStart, -1);

      subjectExamMap.set(sid, {
        examId: String(exam._id),
        examTitle: exam.title,
        subjectId: sid,
        examDateKey,
        revisionDays: revDays,
        revisionStartKey: clampedRevStart,
        learningEndKey,
      });
    }
  }

  // Fallback horizon if a subject has topics without an upcoming exam
  for (const t of topics) {
    const sid = String(t.subject);
    if (!subjectExamMap.has(sid)) {
      const fallbackExamKey = addDaysKey(startDateKey, 30);
      subjectExamMap.set(sid, {
        examId: null,
        examTitle: 'General Study Window',
        subjectId: sid,
        examDateKey: fallbackExamKey,
        revisionDays: 5,
        revisionStartKey: addDaysKey(fallbackExamKey, -5),
        learningEndKey: addDaysKey(fallbackExamKey, -6),
      });
    }
  }

  return subjectExamMap;
}

function computeWorkloadWarnings(sessions, availability, startDateKey, endDateKey) {
  const warnings = [];
  if (!startDateKey || !endDateKey || endDateKey < startDateKey) return warnings;

  const dailyMinutes = new Map();
  for (const s of sessions) {
    if (s.status === 'skipped' || s.status === 'missed') continue;
    dailyMinutes.set(s.dateKey, (dailyMinutes.get(s.dateKey) || 0) + Number(s.durationMin || 0));
  }

  let cursor = startDateKey;
  let consecutiveActiveDays = 0;
  let restWarningAdded = false;

  while (cursor <= endDateKey) {
    const wk = getWeekdayKey(cursor);
    const capMin = Number(availability?.[wk] ?? 0) * 60;
    const usedMin = dailyMinutes.get(cursor) || 0;

    if (usedMin > capMin * 1.2 && usedMin > 0) {
      warnings.push(
        `Workload guard: ${cursor} has ${Math.round(usedMin)} minutes scheduled, exceeding your ${Math.round(capMin)} minute availability by more than 20 percent.`
      );
    }

    if (usedMin > 0) {
      consecutiveActiveDays += 1;
      if (consecutiveActiveDays >= 7 && !restWarningAdded) {
        warnings.push(
          `Workload guard: 7 consecutive study days starting near ${addDaysKey(cursor, -6)} with no rest day.`
        );
        restWarningAdded = true;
      }
    } else {
      consecutiveActiveDays = 0;
    }

    cursor = addDaysKey(cursor, 1);
  }

  return warnings;
}

function generatePlan({
  user,
  exams = [],
  subjects = [],
  topics = [],
  lockedSessions = [],
  startDateKey,
  version = 1,
}) {
  const cycleNames = detectCycleWithNames(topics);
  if (cycleNames) {
    const err = new Error(`Prerequisite cycle detected: ${cycleNames.join(' -> ')}`);
    err.code = 'PREREQUISITE_CYCLE';
    err.statusCode = 422;
    err.details = { cycle: cycleNames };
    throw err;
  }

  const sessionLength = clamp(Number(user?.sessionLength || 50), 15, 180);
  const breakLength = clamp(Number(user?.breakLength || 10), 5, 60);
  const availability = user?.availability || {
    mon: 3,
    tue: 3,
    wed: 3,
    thu: 3,
    fri: 3,
    sat: 4,
    sun: 2,
  };
  const blackoutSet = new Set(user?.blackoutDates || []);
  const baseStartMin = PREFERRED_START_MINUTES[user?.preferredTime || 'evening'] ?? 17 * 60;

  const subjectMap = new Map(subjects.map((s) => [String(s._id), s]));
  const topicMap = new Map(topics.map((t) => [String(t._id), t]));
  const priorityMap = computePriorityScores(topics);
  const examWindowMap = computeExamWindows(exams, topics, startDateKey);

  // Track locked sessions and capacity used by locked sessions
  const dayUsedMinutes = new Map();
  const dayCursorMinutes = new Map();
  const lockedLearnMinutesByTopic = new Map();
  const lockedLatestDateByTopic = new Map();
  const generatedSessions = [];

  for (const ls of lockedSessions) {
    const dk = ls.dateKey || toDateKey(ls.date);
    const dur = Number(ls.durationMin || sessionLength);
    dayUsedMinutes.set(dk, (dayUsedMinutes.get(dk) || 0) + dur);

    const endMin = parseTimeToMinutes(ls.startTime) + dur + breakLength;
    dayCursorMinutes.set(dk, Math.max(dayCursorMinutes.get(dk) || baseStartMin, endMin));

    const tid = String(ls.topic);
    if (ls.type === 'learn' && ls.status !== 'skipped') {
      lockedLearnMinutesByTopic.set(tid, (lockedLearnMinutesByTopic.get(tid) || 0) + dur);
      const prevLatest = lockedLatestDateByTopic.get(tid);
      if (!prevLatest || dk > prevLatest) {
        lockedLatestDateByTopic.set(tid, dk);
      }
    }

    generatedSessions.push({
      exam: ls.exam ? String(ls.exam) : null,
      subject: String(ls.subject),
      topic: tid,
      type: ls.type || 'learn',
      dateKey: dk,
      startTime: ls.startTime || minutesToTime(baseStartMin),
      durationMin: dur,
      status: ls.status || 'planned',
      locked: true,
      actualMinutes: Number(ls.actualMinutes || 0),
      notes: ls.notes || '',
    });
  }

  function getDayRemainingCapacity(dateKey) {
    if (blackoutSet.has(dateKey)) return 0;
    const cap = Number(availability[getWeekdayKey(dateKey)] || 0) * 60;
    const used = dayUsedMinutes.get(dateKey) || 0;
    return Math.max(0, cap - used);
  }

  function allocateSlotOnDay(dateKey, durationMin) {
    const used = dayUsedMinutes.get(dateKey) || 0;
    const startMin = dayCursorMinutes.get(dateKey) ?? baseStartMin;
    dayUsedMinutes.set(dateKey, used + durationMin);
    dayCursorMinutes.set(dateKey, startMin + durationMin + breakLength);
    return minutesToTime(startMin);
  }

  // Build remaining minutes per unstudied topic
  const remainingMinutesByTopic = new Map();
  const completedDateByTopic = new Map();

  for (const t of topics) {
    const tid = String(t._id);
    if (t.status === 'studied' || t.status === 'revised') {
      remainingMinutesByTopic.set(tid, 0);
      completedDateByTopic.set(
        tid,
        t.lastStudiedAt ? toDateKey(t.lastStudiedAt) : startDateKey
      );
    } else {
      const totalMin = Math.max(15, Math.round(Number(t.estimatedHours || 2) * 60));
      const lockedMin = lockedLearnMinutesByTopic.get(tid) || 0;
      const rem = Math.max(0, totalMin - lockedMin);
      remainingMinutesByTopic.set(tid, rem);
      if (rem === 0) {
        completedDateByTopic.set(tid, lockedLatestDateByTopic.get(tid) || startDateKey);
      }
    }
  }

  // Determine overall horizon end date
  const allEndKeys = [...examWindowMap.values()].map((w) => w.examDateKey);
  const horizonEndKey =
    allEndKeys.length > 0 ? [...allEndKeys].sort().pop() : addDaysKey(startDateKey, 30);

  // Track which day-slot index each topic finished learning on so dependents never precede it
  const topicFinishedSlotOrder = new Map();
  let globalSlotCounter = 0;

  for (const t of topics) {
    const tid = String(t._id);
    if ((remainingMinutesByTopic.get(tid) || 0) === 0) {
      topicFinishedSlotOrder.set(tid, {
        dateKey: completedDateByTopic.get(tid) || '0000-00-00',
        slot: -1,
      });
    }
  }

  function isTopicUnlocked(topic, currentDayKey) {
    const tid = String(topic._id);
    if ((remainingMinutesByTopic.get(tid) || 0) <= 0) return false;
    for (const pid of topic.prerequisites || []) {
      const prereqId = String(pid);
      if (!topicMap.has(prereqId)) continue;
      if ((remainingMinutesByTopic.get(prereqId) || 0) > 0) return false;
      const fin = topicFinishedSlotOrder.get(prereqId);
      if (fin && fin.dateKey > currentDayKey) return false;
    }
    return true;
  }

  // Step 4 & 5: Day-by-day allocation across subjects respecting prerequisites, load ratio, and interleaving
  let dayCursor = startDateKey;
  while (dayCursor <= horizonEndKey) {
    let safety = 0;
    let lastSubjectPicked = null;

    while (getDayRemainingCapacity(dayCursor) >= 15 && safety < 48) {
      safety += 1;

      // Gather subjects with unlocked topics whose learning window includes dayCursor
      const candidateSubjects = [];
      for (const [sid, win] of examWindowMap.entries()) {
        if (dayCursor > win.learningEndKey) continue;

        const unlockedForSubject = topics
          .filter((t) => String(t.subject) === sid && isTopicUnlocked(t, dayCursor))
          .sort((a, b) => {
            const pDiff = (priorityMap.get(String(b._id)) || 0) - (priorityMap.get(String(a._id)) || 0);
            if (Math.abs(pDiff) > 1e-6) return pDiff;
            const oDiff = (a.order ?? 0) - (b.order ?? 0);
            if (oDiff !== 0) return oDiff;
            return String(a._id).localeCompare(String(b._id));
          });

        if (unlockedForSubject.length === 0) continue;

        const totalRemHours = topics
          .filter((t) => String(t.subject) === sid)
          .reduce((sum, t) => sum + (remainingMinutesByTopic.get(String(t._id)) || 0) / 60, 0);

        const remLearningDays = Math.max(1, diffDays(win.learningEndKey, dayCursor) + 1);
        const loadRatio = totalRemHours / remLearningDays;

        candidateSubjects.push({
          sid,
          win,
          topTopic: unlockedForSubject[0],
          loadRatio,
        });
      }

      if (candidateSubjects.length === 0) break;

      // Sort by earliest deadline, then highest remaining-hours-to-days ratio
      candidateSubjects.sort((a, b) => {
        if (a.win.examDateKey !== b.win.examDateKey) {
          return a.win.examDateKey.localeCompare(b.win.examDateKey);
        }
        return b.loadRatio - a.loadRatio;
      });

      // Interleave subjects on the same day when possible
      let chosen = candidateSubjects[0];
      if (candidateSubjects.length > 1 && chosen.sid === lastSubjectPicked) {
        chosen = candidateSubjects[1];
      }

      const dayRem = getDayRemainingCapacity(dayCursor);
      const topicRem = remainingMinutesByTopic.get(String(chosen.topTopic._id)) || 0;
      const allocMin = Math.min(sessionLength, dayRem, topicRem);
      if (allocMin < 15 && topicRem >= 15) break;

      const actualDur = Math.max(5, allocMin);
      const startTime = allocateSlotOnDay(dayCursor, actualDur);
      globalSlotCounter += 1;

      const tid = String(chosen.topTopic._id);
      const nextRem = Math.max(0, topicRem - actualDur);
      remainingMinutesByTopic.set(tid, nextRem);

      generatedSessions.push({
        exam: chosen.win.examId,
        subject: chosen.sid,
        topic: tid,
        type: 'learn',
        dateKey: dayCursor,
        startTime,
        durationMin: actualDur,
        status: 'planned',
        locked: false,
        actualMinutes: 0,
        notes: '',
      });

      if (nextRem === 0) {
        completedDateByTopic.set(tid, dayCursor);
        topicFinishedSlotOrder.set(tid, {
          dateKey: dayCursor,
          slot: globalSlotCounter,
        });
      }

      lastSubjectPicked = chosen.sid;
    }

    dayCursor = addDaysKey(dayCursor, 1);
  }

  // Step 7: Build at-risk report for any topic with unscheduled minutes (lowest priority first)
  const atRiskReport = [];
  const unscheduledTopics = topics
    .filter((t) => (remainingMinutesByTopic.get(String(t._id)) || 0) > 0)
    .sort((a, b) => (priorityMap.get(String(a._id)) || 0) - (priorityMap.get(String(b._id)) || 0));

  for (const t of unscheduledTopics) {
    const tid = String(t._id);
    const missingMin = remainingMinutesByTopic.get(tid) || 0;
    const sid = String(t.subject);
    const subj = subjectMap.get(sid);
    const blockedByPrereq = (t.prerequisites || []).some(
      (pid) => (remainingMinutesByTopic.get(String(pid)) || 0) > 0
    );

    atRiskReport.push({
      topicId: tid,
      topicTitle: t.title,
      subjectId: sid,
      subjectName: subj?.name || '',
      priority: Number((priorityMap.get(tid) || 0).toFixed(3)),
      hoursShort: Number((missingMin / 60).toFixed(2)),
      importance: t.importance || 'should-know',
      reason: blockedByPrereq
        ? 'Blocked because a prerequisite topic could not fit before the revision window.'
        : 'Required study hours exceed available slots before the exam revision window.',
    });
  }

  // Step 6: Schedule spaced revisions (+1, +3, +7, +14) and fill revision windows
  const spacedOffsets = [1, 3, 7, 14];
  const scheduledRevisionKeys = new Set(); // `${tid}:${dateKey}`

  for (const t of topics) {
    const tid = String(t._id);
    const sid = String(t.subject);
    const win = examWindowMap.get(sid);
    const baseStudyDate = completedDateByTopic.get(tid);
    if (!win || !baseStudyDate) continue;

    for (const offset of spacedOffsets) {
      const revDateKey = addDaysKey(baseStudyDate, offset);
      if (revDateKey < startDateKey || revDateKey >= win.examDateKey) continue;
      if (revDateKey === addDaysKey(win.examDateKey, -1)) continue; // reserve final day for light revision
      const revDur = Math.min(30, sessionLength);
      if (getDayRemainingCapacity(revDateKey) < revDur) continue;
      const key = `${tid}:${revDateKey}`;
      if (scheduledRevisionKeys.has(key)) continue;

      const startTime = allocateSlotOnDay(revDateKey, revDur);
      scheduledRevisionKeys.add(key);
      generatedSessions.push({
        exam: win.examId,
        subject: sid,
        topic: tid,
        type: 'revise',
        dateKey: revDateKey,
        startTime,
        durationMin: revDur,
        status: 'planned',
        locked: false,
        actualMinutes: 0,
        notes: `Spaced revision (+${offset}d)`,
      });
    }
  }

  // Fill each exam's revision window ranked by (1 - confidenceNorm) * weightage, with full-syllabus pass if time remains
  for (const [sid, win] of examWindowMap.entries()) {
    if (!win.examId || win.revisionDays <= 0) continue;

    const revEligibleTopics = topics
      .filter((t) => {
        const tid = String(t._id);
        return String(t.subject) === sid && Boolean(completedDateByTopic.get(tid));
      })
      .sort((a, b) => {
        const confA = clamp((Number(a.confidence ?? 3) - 1) / 4, 0, 1);
        const confB = clamp((Number(b.confidence ?? 3) - 1) / 4, 0, 1);
        const scoreA = (1 - confA) * Math.max(1, Number(a.weightage || 1));
        const scoreB = (1 - confB) * Math.max(1, Number(b.weightage || 1));
        if (Math.abs(scoreB - scoreA) > 1e-6) return scoreB - scoreA;
        return Number(b.weightage || 0) - Number(a.weightage || 0);
      });

    if (revEligibleTopics.length === 0) continue;

    const finalDayBeforeExam = addDaysKey(win.examDateKey, -1);
    let revDay = win.revisionStartKey;
    let topicIdx = 0;

    while (revDay < win.examDateKey) {
      if (revDay === finalDayBeforeExam) {
        // Final day before exam: light revision + checklist reminder only
        const lightDur = Math.min(30, sessionLength);
        if (getDayRemainingCapacity(revDay) >= lightDur) {
          const topFocus = revEligibleTopics[0];
          const startTime = allocateSlotOnDay(revDay, lightDur);
          generatedSessions.push({
            exam: win.examId,
            subject: sid,
            topic: String(topFocus._id),
            type: 'final-revise',
            dateKey: revDay,
            startTime,
            durationMin: lightDur,
            status: 'planned',
            locked: false,
            actualMinutes: 0,
            notes: 'Light revision only. Review formulas and exam-day checklist.',
          });
        }
        revDay = addDaysKey(revDay, 1);
        continue;
      }

      let guard = 0;
      while (getDayRemainingCapacity(revDay) >= Math.min(35, sessionLength) && guard < 12) {
        guard += 1;
        const t = revEligibleTopics[topicIdx % revEligibleTopics.length];
        topicIdx += 1;
        const tid = String(t._id);
        const key = `${tid}:${revDay}`;
        if (scheduledRevisionKeys.has(key) && guard >= revEligibleTopics.length) {
          break;
        }
        const dur = Math.min(sessionLength, getDayRemainingCapacity(revDay));
        const startTime = allocateSlotOnDay(revDay, dur);
        scheduledRevisionKeys.add(key);
        generatedSessions.push({
          exam: win.examId,
          subject: sid,
          topic: tid,
          type: 'revise',
          dateKey: revDay,
          startTime,
          durationMin: dur,
          status: 'planned',
          locked: false,
          actualMinutes: 0,
          notes: topicIdx <= revEligibleTopics.length ? 'Targeted weak-area revision' : 'Full-syllabus revision pass',
        });
      }

      revDay = addDaysKey(revDay, 1);
    }
  }

  generatedSessions.sort((a, b) => {
    if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
    if (a.startTime !== b.startTime) return a.startTime.localeCompare(b.startTime);
    return String(a.topic).localeCompare(String(b.topic));
  });

  const workloadWarnings = computeWorkloadWarnings(
    generatedSessions,
    availability,
    startDateKey,
    horizonEndKey
  );

  return {
    version,
    startDateKey,
    horizonEndKey,
    sessions: generatedSessions,
    atRiskReport,
    workloadWarnings,
  };
}

function rescheduleMissed({
  user,
  exams = [],
  subjects = [],
  topics = [],
  existingSessions = [],
  todayKey,
  version = 1,
}) {
  const preservedSessions = [];
  const missedTopicIds = new Set();

  for (const s of existingSessions) {
    const dk = s.dateKey || toDateKey(s.date);
    if (s.status === 'done' || s.status === 'skipped' || s.locked) {
      preservedSessions.push({ ...s, dateKey: dk });
    } else if (dk < todayKey && s.status === 'planned') {
      // Mark missed and collect topic for rescheduling
      preservedSessions.push({ ...s, dateKey: dk, status: 'missed' });
      missedTopicIds.add(String(s.topic));
    } else if (dk >= todayKey && s.status === 'planned') {
      // Keep future revision/test sessions if topic isn't being re-planned, or re-plan affected topics
      if (s.type === 'learn') {
        missedTopicIds.add(String(s.topic));
      } else {
        preservedSessions.push({ ...s, dateKey: dk });
      }
    } else {
      preservedSessions.push({ ...s, dateKey: dk });
    }
  }

  // Also include unstudied topics that depend on missed topics
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const t of topics) {
      const tid = String(t._id);
      if (missedTopicIds.has(tid)) continue;
      if ((t.prerequisites || []).some((pid) => missedTopicIds.has(String(pid)))) {
        missedTopicIds.add(tid);
        expanded = true;
      }
    }
  }

  if (missedTopicIds.size === 0) {
    return {
      version,
      rescheduledCount: 0,
      sessions: preservedSessions,
      atRiskReport: [],
      workloadWarnings: [],
    };
  }

  const affectedTopics = topics.filter((t) => missedTopicIds.has(String(t._id)));
  // Adjust remaining hours for affected topics by subtracting already completed learn minutes
  const doneMinByTopic = new Map();
  for (const s of preservedSessions) {
    if (s.type === 'learn' && s.status === 'done') {
      const tid = String(s.topic);
      doneMinByTopic.set(tid, (doneMinByTopic.get(tid) || 0) + Number(s.actualMinutes || s.durationMin || 0));
    }
  }

  const adjustedTopics = affectedTopics.map((t) => {
    const tid = String(t._id);
    const doneMin = doneMinByTopic.get(tid) || 0;
    const origMin = Math.round(Number(t.estimatedHours || 2) * 60);
    const remHours = Math.max(0.25, Number(((origMin - doneMin) / 60).toFixed(2)));
    const plain = t.toObject ? t.toObject() : { ...t };
    return {
      ...plain,
      estimatedHours: t.status === 'studied' || t.status === 'revised' ? plain.estimatedHours : remHours,
    };
  });

  const futurePreserved = preservedSessions.filter((s) => s.dateKey >= todayKey);
  const pastPreserved = preservedSessions.filter((s) => s.dateKey < todayKey);

  const replanned = generatePlan({
    user,
    exams,
    subjects,
    topics: adjustedTopics,
    lockedSessions: futurePreserved,
    startDateKey: todayKey,
    version,
  });

  // Merge without duplicating futurePreserved
  const merged = [...pastPreserved, ...replanned.sessions].sort((a, b) => {
    if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
    return String(a.startTime).localeCompare(String(b.startTime));
  });

  return {
    version,
    rescheduledCount: affectedTopics.length,
    sessions: merged,
    atRiskReport: replanned.atRiskReport,
    workloadWarnings: replanned.workloadWarnings,
  };
}

module.exports = {
  computePriorityScores,
  computeExamWindows,
  computeWorkloadWarnings,
  generatePlan,
  rescheduleMissed,
};
