const { toDateKey, diffDays, parseTimeToMinutes } = require('../utils/dateUtils');

function detectExamWarnings(exams) {
  const warnings = [];
  const sorted = [...exams].sort((a, b) => {
    const keyA = toDateKey(a.date);
    const keyB = toDateKey(b.date);
    if (keyA !== keyB) return keyA.localeCompare(keyB);
    return parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime);
  });

  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      const a = sorted[i];
      const b = sorted[j];
      const keyA = toDateKey(a.date);
      const keyB = toDateKey(b.date);
      const dayGap = Math.abs(diffDays(keyA, keyB));

      if (dayGap === 0) {
        const startA = parseTimeToMinutes(a.startTime);
        const endA = startA + Number(a.durationMin || 180);
        const startB = parseTimeToMinutes(b.startTime);
        const endB = startB + Number(b.durationMin || 180);

        if (startA < endB && startB < endA) {
          warnings.push({
            kind: 'clash',
            examIds: [a._id.toString(), b._id.toString()],
            message: `Time clash on ${keyA}: "${a.title}" (${a.startTime}) overlaps with "${b.title}" (${b.startTime}).`,
          });
        } else {
          const gapMinutes = Math.max(0, startB - endA, startA - endB);
          if (gapMinutes <= 60) {
            warnings.push({
              kind: 'back-to-back',
              examIds: [a._id.toString(), b._id.toString()],
              message: `Back-to-back exams on ${keyA}: "${a.title}" and "${b.title}" are ${gapMinutes} minutes apart.`,
            });
          }
        }
      } else if (dayGap === 1) {
        warnings.push({
          kind: 'back-to-back',
          examIds: [a._id.toString(), b._id.toString()],
          message: `Consecutive exam days: "${a.title}" (${keyA}) is one day before "${b.title}" (${keyB}).`,
        });
      }
    }
  }

  return warnings;
}

module.exports = {
  detectExamWarnings,
};
