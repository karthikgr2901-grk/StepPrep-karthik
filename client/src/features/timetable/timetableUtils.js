export function normalize(s) {
  return String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[m][n];
}

function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length > 4 && b.length > 4 && (a.includes(b) || b.includes(a))) return 0.9;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

/** Best existing subject for a detected name/code, or '' for "new subject". */
export function matchSubject(name, code, subjects) {
  const c = normalize(code).replace(/ /g, '');
  const n = normalize(name);
  let best = { id: '', score: 0 };
  for (const s of subjects) {
    if (c && normalize(s.code).replace(/ /g, '') === c) return s._id;
    const score = similarity(n, normalize(s.name));
    if (score > best.score) best = { id: s._id, score };
  }
  return best.score >= 0.78 ? best.id : '';
}

export function toMinutes(time) {
  const m = /^(\d{2}):(\d{2})$/.exec(time || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function isValidDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

export function validateRow(row) {
  const errors = {};
  if (!row.subjectId && !row.subjectName.trim()) errors.subject = 'Subject is required';
  if (!isValidDate(row.date)) errors.date = 'Enter a valid date';
  if (toMinutes(row.startTime) === null) errors.startTime = 'Enter a valid time';
  if (row.endTime && toMinutes(row.endTime) === null) errors.endTime = 'Enter a valid time';
  const dur = Number(row.durationMin);
  if (!Number.isFinite(dur) || dur < 15 || dur > 600) errors.durationMin = '15 to 600 minutes';
  if (row.targetMarks !== '' && Number(row.targetMarks) > Number(row.maxMarks || 1000)) errors.targetMarks = 'Above max marks';
  return errors;
}

export function fmtTime(mins) {
  const m = ((mins % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** End time from a start time and a duration in minutes ('' when either is unknown). */
export function endFrom(start, duration) {
  const s = toMinutes(start);
  const d = Number(duration);
  if (s === null || !Number.isFinite(d) || d <= 0) return '';
  return fmtTime(s + d);
}

/** Duration in minutes between two HH:MM times (an end before the start means the next day). null when unknown. */
export function durationFrom(start, end) {
  const s = toMinutes(start);
  const e = toMinutes(end);
  if (s === null || e === null) return null;
  let d = e - s;
  if (d <= 0) d += 1440;
  return d;
}

/**
 * ids of SELECTED rows that really collide: same date, overlapping time range (start to end), and the same group
 * (rows without a group count as every group). Different sessions on one day, or different branches, never clash.
 */
export function findClashes(rows) {
  const picked = rows.filter((r) => r.selected && isValidDate(r.date) && toMinutes(r.startTime) !== null);
  const clash = new Map();
  const note = (id, other) => clash.set(id, (clash.get(id) || 0) + (other ? 1 : 0));
  for (let i = 0; i < picked.length; i += 1) {
    for (let j = i + 1; j < picked.length; j += 1) {
      const a = picked[i];
      const b = picked[j];
      if (a.date !== b.date) continue;
      if (a.group && b.group && a.group !== b.group) continue;
      const a0 = toMinutes(a.startTime);
      const b0 = toMinutes(b.startTime);
      const a1 = toMinutes(a.endTime) !== null ? a0 + durationFrom(a.startTime, a.endTime) : a0 + (Number(a.durationMin) || 180);
      const b1 = toMinutes(b.endTime) !== null ? b0 + durationFrom(b.startTime, b.endTime) : b0 + (Number(b.durationMin) || 180);
      if (a0 < b1 && b0 < a1) {
        note(a.id, true);
        note(b.id, true);
      }
    }
  }
  return clash; // Map: row id -> number of selected rows it overlaps with
}

/** Swap day and month for rows whose numeric date was ambiguous (DD/MM vs MM/DD). */
export function swapAmbiguous(rows, order) {
  return rows.map((r) => {
    if (!r.dateAmbiguous || !r.dateNumeric) return r;
    const [a, b, y] = r.dateNumeric;
    const [day, month] = order === 'MDY' ? [b, a] : [a, b];
    const pad = (n) => String(n).padStart(2, '0');
    return { ...r, date: `${y}-${pad(month)}-${pad(day)}` };
  });
}

export function makeTitle(row, subjectName) {
  const label = { 'unit test': 'Unit Test', midterm: 'Midterm', final: 'Final Exam', entrance: 'Entrance Exam' }[row.type] || 'Exam';
  return `${subjectName} ${label}`.slice(0, 140);
}

/** Rotate/crop an image File into a new Blob using a canvas. crop values are percentages 0-45. */
export async function renderEdited(file, rotation, crop, { maxDim = 3000, preview = false } = {}) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('This image cannot be shown in the browser'));
      el.src = url;
    });
    const rot = ((rotation % 360) + 360) % 360;
    const swap = rot === 90 || rot === 270;
    const baseW = swap ? img.naturalHeight : img.naturalWidth;
    const baseH = swap ? img.naturalWidth : img.naturalHeight;
    const scale = Math.min(1, maxDim / Math.max(baseW, baseH));
    const full = document.createElement('canvas');
    full.width = Math.round(baseW * scale);
    full.height = Math.round(baseH * scale);
    const ctx = full.getContext('2d');
    ctx.translate(full.width / 2, full.height / 2);
    ctx.rotate((rot * Math.PI) / 180);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);

    const sx = Math.round((crop.left / 100) * full.width);
    const sy = Math.round((crop.top / 100) * full.height);
    const sw = Math.max(20, Math.round(full.width - sx - (crop.right / 100) * full.width));
    const sh = Math.max(20, Math.round(full.height - sy - (crop.bottom / 100) * full.height));
    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    out.getContext('2d').drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);
    if (preview) return out;
    const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/jpeg', 0.92));
    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], name, { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(url);
  }
}
