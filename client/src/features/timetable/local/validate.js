// Copied from server/src/services/timetable/validate.js
/**
 * Post-read validation and repair (works the same whichever reader produced the rows):
 *  - subject codes: the PDF's hidden text layer is unreliable as a source of rows, but a code that appears there
 *    exactly, and differs from the image-read code by one character, is a safe fix for an OCR slip (BOWIJE502 -> BOWJE502).
 *  - the weekday printed next to a date is only used to validate it: a mismatch flags the row "verify date".
 */
const CODE_RE = /^B[A-Z]{3,6}\d{3}[A-Z]?$/;
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function lev1(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  return s.slice(i) === l.slice(i + 1);
}

function hintCodesFrom(texts) {
  const set = new Set();
  for (const t of texts) for (const m of String(t || '').toUpperCase().matchAll(/\bB[A-Z]{3,6}\s?\d{3}[A-Z]?\b/g)) set.add(m[0].replace(/\s/g, ''));
  return [...set].filter((c) => CODE_RE.test(c));
}

function weekdayOf(dateKey) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey || '');
  if (!m) return null;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay();
}

function validateRows(rows, { hintTexts = [] } = {}) {
  const hints = hintCodesFrom(hintTexts);
  const used = new Set(rows.map((r) => r.subjectCode));
  let fixed = 0;
  for (const r of rows) {
    if (r.subjectCode && hints.length && !hints.includes(r.subjectCode) && CODE_RE.test(r.subjectCode)) {
      const near = hints.filter((h) => !used.has(h) && lev1(h, r.subjectCode));
      if (near.length === 1) {
        used.add(near[0]);
        r.subjectCode = near[0];
        fixed += 1;
      }
    }
    if (r.weekday && r.date) {
      const idx = WEEKDAYS.indexOf(String(r.weekday).slice(0, 3).toLowerCase());
      if (idx >= 0 && weekdayOf(r.date) !== idx) {
        r.weekdayMismatch = true;
        r.confidence = Math.min(r.confidence ?? 0.6, 0.6);
      }
    }
  }
  return { rows, codesFixed: fixed };
}

export { validateRows, hintCodesFrom, lev1 };
