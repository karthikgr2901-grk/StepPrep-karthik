function parseDateString(dateStr) {
  if (!dateStr) return null;
  if (dateStr instanceof Date) {
    return new Date(Date.UTC(dateStr.getUTCFullYear(), dateStr.getUTCMonth(), dateStr.getUTCDate()));
  }
  const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month, day));
}

function toDateKey(dateInput) {
  const d = parseDateString(dateInput);
  if (!d) return '';
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function todayDateKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function diffDays(dateA, dateB) {
  const a = parseDateString(dateA);
  const b = parseDateString(dateB);
  if (!a || !b) return 0;
  return Math.round((a.getTime() - b.getTime()) / (24 * 60 * 60 * 1000));
}

function addDaysKey(dateKey, offset) {
  const d = parseDateString(dateKey);
  if (!d) return '';
  d.setUTCDate(d.getUTCDate() + offset);
  return toDateKey(d);
}

function parseTimeToMinutes(timeStr) {
  const match = String(timeStr || '09:00').match(/^(\d{2}):(\d{2})$/);
  if (!match) return 9 * 60;
  return Number(match[1]) * 60 + Number(match[2]);
}

module.exports = {
  parseDateString,
  toDateKey,
  todayDateKey,
  diffDays,
  addDaysKey,
  parseTimeToMinutes,
};
