function clamp01(val) {
  return Math.max(0, Math.min(1, val));
}

function computeExamReadiness({ exam, topics = [], testAttempts = [], revisionSessions = [] }) {
  const totalWeight = topics.reduce((sum, t) => sum + Number(t.weightage || 1), 0);

  let weightedCoverage = 0;
  let weightedConfidence = 0;

  if (topics.length > 0 && totalWeight > 0) {
    const studiedWeight = topics
      .filter((t) => t.status === 'studied' || t.status === 'revised')
      .reduce((sum, t) => sum + Number(t.weightage || 1), 0);
    weightedCoverage = clamp01(studiedWeight / totalWeight);

    const confSum = topics.reduce((sum, t) => {
      const w = Number(t.weightage || 1);
      const c = clamp01((Number(t.confidence ?? 3) - 1) / 4);
      return sum + w * c;
    }, 0);
    weightedConfidence = clamp01(confSum / totalWeight);
  }

  // Recent test performance: average of up to 3 most recent test attempts in this subject/exam
  const recentTests = [...testAttempts]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 3);
  const recentTestPerformance =
    recentTests.length > 0
      ? clamp01(
          recentTests.reduce(
            (sum, t) => sum + Number(t.marksObtained || 0) / Math.max(1, Number(t.totalMarks || 1)),
            0
          ) / recentTests.length
        )
      : weightedConfidence * 0.8;

  // Revision completion
  let revisionCompletion = 0;
  if (revisionSessions.length > 0) {
    const doneRev = revisionSessions.filter((s) => s.status === 'done').length;
    revisionCompletion = clamp01(doneRev / revisionSessions.length);
  } else if (topics.length > 0) {
    const revisedTopics = topics.filter((t) => t.status === 'revised').length;
    revisionCompletion = clamp01(revisedTopics / topics.length);
  }

  const rawScore =
    0.45 * weightedCoverage +
    0.25 * weightedConfidence +
    0.20 * recentTestPerformance +
    0.10 * revisionCompletion;

  const readinessScore = Math.round(rawScore * 100);

  // Predicted score range (clearly labelled as estimate)
  const maxMarks = Number(exam.maxMarks || 100);
  const estimateRatio = clamp01(
    0.40 * weightedCoverage + 0.25 * weightedConfidence + 0.35 * recentTestPerformance
  );
  const spread = recentTests.length > 0 ? 0.08 : 0.14;
  const predictedLow = Math.max(0, Math.round(clamp01(estimateRatio - spread) * maxMarks));
  const predictedHigh = Math.min(maxMarks, Math.round(clamp01(estimateRatio + spread) * maxMarks));

  let explanation = 'Complete syllabus topics and log mock tests to build readiness.';
  if (readinessScore >= 80) {
    explanation = 'Strong readiness: high syllabus coverage, solid confidence, and steady revision.';
  } else if (readinessScore >= 55) {
    explanation = 'Moderate readiness: focus on remaining weak-area topics and timed mock tests.';
  } else if (topics.length > 0) {
    explanation = 'Early stage: finish core prerequisite topics first, then schedule spaced revision.';
  }

  return {
    examId: String(exam._id),
    examTitle: exam.title,
    subjectId: String(exam.subject?._id || exam.subject),
    subjectName: exam.subject?.name || '',
    maxMarks,
    targetMarks: Number(exam.targetMarks || 0),
    readinessScore,
    inputs: {
      weightedCoverage: Math.round(weightedCoverage * 100),
      weightedConfidence: Math.round(weightedConfidence * 100),
      recentTestPerformance: Math.round(recentTestPerformance * 100),
      revisionCompletion: Math.round(revisionCompletion * 100),
    },
    predictedRange: {
      low: predictedLow,
      high: predictedHigh,
      maxMarks,
      isEstimate: true,
    },
    explanation,
  };
}

module.exports = {
  computeExamReadiness,
};
