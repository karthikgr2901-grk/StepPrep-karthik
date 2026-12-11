// Original, student-friendly lines (no copyrighted quotes).
export const GENERAL_SLOGANS = [
  'Small steps every day lead to big results.',
  'Prepare today, shine on exam day.',
  'Consistency beats cramming.',
  "You don't have to be perfect, just keep going.",
  "One topic at a time. You've got this.",
  'A focused hour today saves a stressful night later.',
  'Progress, not perfection.',
  'Start where you are. Use what you have. Do what you can.',
  'Every page you revise is a mark you keep.',
  'Show up for your future self.',
  'Discipline is just remembering what you want.',
  'The best time to study was yesterday. The next best is now.',
  'Slow progress is still progress.',
  'Make today count. Make tomorrow easier.',
  'Your effort adds up even when you cannot see it yet.',
  'Break it down, step by step, and it gets lighter.',
  'Curiosity turns revision into discovery.',
  'Hard topics become easy with repetition.',
  'Be proud of the steps, not just the summit.',
  'Good habits build great results.',
  'Study with purpose, rest with purpose.',
  'Little by little, a little becomes a lot.',
  'Your plan is working when you follow it.',
  'Doubt fades when you start the first page.',
  'Strong foundations make tall achievements.',
  'Ask questions. Understanding beats memorising.',
  'You are closer than you were yesterday.',
  'Focus on the next step, not the whole staircase.',
  'Learning is a muscle. Today is a workout.',
  'Great marks are built in quiet hours.',
  'Keep the streak alive, one session at a time.',
  'Mistakes are practice in disguise.',
  'Rest is part of the plan. Recharge and return.',
  'Believe in the work you have already done.',
  'Today’s effort is tomorrow’s confidence.',
  'The hardest part is starting. You already did.',
  'Turn “I have to” into “I get to”.',
  'Your goals are worth the effort.',
  'Stay curious, stay steady, stay kind to yourself.',
  'Build the habit and the results will follow.',
  'Courage is opening the book on a tough day.',
  'Every revision makes the next one faster.',
];

// Calm, confident lines for the last few days before an exam.
export const CALM_SLOGANS = [
  'You have prepared for this. Trust your work.',
  'Breathe. Revise the key points and keep calm.',
  'Light revision, good sleep, steady mind.',
  'Confidence comes from the effort you already put in.',
  'Review the essentials. You know more than you think.',
  'Stay calm. One question at a time on exam day.',
  'Rest well tonight. Your preparation is done its job.',
  'Quality revision now beats a late-night rush.',
  'Steady hands, clear mind, you are ready.',
  'Take a deep breath. You have got this.',
];

// Encouraging comebacks after a missed day.
export const COMEBACK_SLOGANS = [
  'Missed a day? No problem. Today is a fresh start.',
  'Welcome back! One session is all it takes to restart.',
  'Every comeback starts with a single step.',
  'Yesterday is gone. Today is yours.',
  'A small restart beats a perfect plan you never begin.',
  'Not a setback, just a pause. Let us get going again.',
  'Pick up where you left off. That is all you need to do.',
  'Be kind to yourself, then take the next step.',
];

export function hashString(input) {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function poolFor(context) {
  if (context === 'calm') return CALM_SLOGANS;
  if (context === 'comeback') return COMEBACK_SLOGANS;
  return GENERAL_SLOGANS;
}

export function sloganContext({ daysToExam, missedYesterday }) {
  if (daysToExam !== null && daysToExam !== undefined && daysToExam >= 0 && daysToExam < 3) return 'calm';
  if (missedYesterday) return 'comeback';
  return 'general';
}
