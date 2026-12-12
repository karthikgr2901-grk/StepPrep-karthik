// Copied from server/src/services/timetable/textParser.js (pure JS) so the browser can parse dates and times the same way.
/**
 * Heuristic text -> exam rows parser (no network, no keys). Used for text PDFs/DOCX and for OCR output when no
 * vision model is configured.
 */

const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};
const MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const WEEKDAY_RE = /\b(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(day|sday|nesday|rsday|urday)?\b\.?,?/gi;

function pad(n) {
  return String(n).padStart(2, '0');
}

function validDate(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function fullYear(y) {
  return y < 100 ? 2000 + y : y;
}

/** Finds the first date in a string. Returns { date, raw, ambiguous, numeric, index, length } or null. */
function findDate(text, order = 'DMY') {
  let m = text.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (m && validDate(+m[1], +m[2], +m[3])) {
    return { date: `${m[1]}-${pad(m[2])}-${pad(m[3])}`, raw: m[0], ambiguous: false, index: m.index, length: m[0].length };
  }
  m = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s.,-]*(?:of\\s+)?${MONTH_RE}[a-z]*[\\s.,'-]*(\\d{2,4})\\b`, 'i'));
  if (m) {
    const y = fullYear(+m[3]);
    const mo = MONTHS[m[2].slice(0, 4).toLowerCase()] || MONTHS[m[2].slice(0, 3).toLowerCase()];
    if (validDate(y, mo, +m[1])) {
      return { date: `${y}-${pad(mo)}-${pad(m[1])}`, raw: m[0], ambiguous: false, index: m.index, length: m[0].length };
    }
  }
  m = text.match(new RegExp(`\\b${MONTH_RE}[a-z]*[\\s.,-]*(\\d{1,2})(?:st|nd|rd|th)?[\\s.,'-]+(\\d{2,4})\\b`, 'i'));
  if (m) {
    const y = fullYear(+m[3]);
    const mo = MONTHS[m[1].slice(0, 4).toLowerCase()] || MONTHS[m[1].slice(0, 3).toLowerCase()];
    if (validDate(y, mo, +m[2])) {
      return { date: `${y}-${pad(mo)}-${pad(m[2])}`, raw: m[0], ambiguous: false, index: m.index, length: m[0].length };
    }
  }
  m = text.match(/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})\b/);
  if (m) {
    const a = +m[1];
    const b = +m[2];
    const y = fullYear(+m[3]);
    const dmy = validDate(y, b, a);
    const mdy = validDate(y, a, b);
    let day;
    let month;
    if (dmy && mdy && a !== b) {
      [day, month] = order === 'MDY' ? [b, a] : [a, b];
      return {
        date: `${y}-${pad(month)}-${pad(day)}`,
        raw: m[0],
        ambiguous: true,
        numeric: [a, b, y],
        index: m.index,
        length: m[0].length,
      };
    }
    if (dmy) return { date: `${y}-${pad(b)}-${pad(a)}`, raw: m[0], ambiguous: false, numeric: [a, b, y], index: m.index, length: m[0].length };
    if (mdy) return { date: `${y}-${pad(a)}-${pad(b)}`, raw: m[0], ambiguous: false, numeric: [a, b, y], index: m.index, length: m[0].length };
  }
  return null;
}

function to24(h, min, mer) {
  let hour = +h;
  const minute = +(min || 0);
  if (mer) {
    const isPm = /p/i.test(mer);
    if (hour === 12) hour = isPm ? 12 : 0;
    else if (isPm) hour += 12;
  }
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

function fmt(mins) {
  const m = ((mins % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/** Finds a time or time range. Returns { startTime, durationMin|null, index, length } or null. */
function findTime(text) {
  const t = '(\\d{1,2})(?:[:.h](\\d{2}))?\\s*([ap]\\.?m\\.?)?';
  const range = text.match(new RegExp(`\\b${t}\\s*(?:-|–|—|to|till|until)\\s*${t}(?!\\d)`, 'i'));
  if (range && (range[2] || range[3] || range[5] || range[6])) {
    const mer1 = range[3] || (range[6] && !range[3] ? range[6] : '');
    const start = to24(range[1], range[2], mer1.replace(/\./g, ''));
    const end = to24(range[4], range[5], (range[6] || '').replace(/\./g, ''));
    if (start !== null && end !== null) {
      let dur = end - start;
      if (dur <= 0) dur += 1440;
      return { startTime: fmt(start), durationMin: dur, index: range.index, length: range[0].length };
    }
  }
  const single = text.match(/\b(\d{1,2})[:.h](\d{2})\s*([ap]\.?m\.?)?|\b(\d{1,2})\s*([ap]\.?m\.?)\b/i);
  if (single) {
    const h = single[1] || single[4];
    const min = single[2] || 0;
    const mer = (single[3] || single[5] || '').replace(/\./g, '');
    const start = to24(h, min, mer);
    if (start !== null) return { startTime: fmt(start), durationMin: null, index: single.index, length: single[0].length };
  }
  return null;
}

function guessType(text) {
  const s = text.toLowerCase();
  if (/entrance/.test(s)) return 'entrance';
  if (/unit\s*test|class\s*test|quiz|internal|\bcat\b|\bia\b/.test(s)) return 'unit test';
  if (/mid[\s-]?term|mid[\s-]?sem|sessional|\bmid\b/.test(s)) return 'midterm';
  if (/final|end[\s-]?sem|semester|practical|\blab\b|viva|board/.test(s)) return 'final';
  return 'final';
}

const CODE_RE = /\b[A-Z]{2,5}[\s-]?\d{2,4}[A-Z]?\b/;

function cleanSubject(s) {
  return s
    .replace(WEEKDAY_RE, ' ')
    .replace(/\(\s*\)/g, ' ')
    .replace(/\b(room|hall|lab|block|centre|center)\b[:\s-]*[\w\s-]{0,14}$/i, ' ')
    .replace(/\b(date|day|time|subject|paper|code|exam|examination|session|fn|an|forenoon|afternoon)\b[:]?/gi, ' ')
    .replace(/^[\s|:;,.\-–—_/()\d~=*•«»]+|[\s|:;,.\-–—_/(~=*•«»]+$/g, '')
    .replace(/^(?:[ap]m)\b[\s|:.-]*/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

// Table PDFs often extract with cells glued together ("Monday09:00 AM - 12:00 PMMA101 CalculusHall B"); re-insert separators.
function unglueCells(line) {
  return line
    .replace(/(20\d{2})(\d{1,2}[:.]\d{2})/g, '$1 | $2')
    .replace(/([A-Za-z])(\d{1,2}[:.]\d{2})/g, '$1 | $2')
    .replace(/([ap]\.?m\.?)(?=[A-Z])/gi, (m, a, off, s) => (/[AP]M/.test(m) ? m + ' | ' : m))
    .replace(/(\d{2}:\d{2})(?=[A-Z])/g, '$1 | ')
    .replace(/([a-z\)])(?=(?:Hall|Room|Lab|Block|Centre|Center)\b)/g, '$1 | ')
    .replace(/([a-z])([A-Z][a-z])/g, '$1 | $2');
}

const SESSION_RE = /\b(FN|AN|forenoon|afternoon|morning|evening)\b/i;
// No built-in session times: a time is only used when the document (a time cell or a legend) actually states it.
const SESSION_TIMES = {};
const JUNK_SUBJECT_RE = /(autonomous|institution|institute|university|college|principal|coordinator|signature|controller|invigilat|bengaluru|bangalore|\bnote\b|instructions?)/i;

/** "21 Dec" / "Mon, 21st December" with no year: pick the nearest upcoming occurrence. */
function findDateNoYear(text, today) {
  const ref = /^\d{4}-\d{2}-\d{2}$/.test(today || '') ? today : new Date().toISOString().slice(0, 10);
  const [ry, rm, rd] = ref.split('-').map(Number);
  let m = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s.,-]*(?:of\\s+)?${MONTH_RE}[a-z]*\\b`, 'i'));
  let day;
  let mon;
  if (m) {
    day = +m[1];
    mon = MONTHS[m[2].slice(0, 4).toLowerCase()] || MONTHS[m[2].slice(0, 3).toLowerCase()];
  } else {
    m = text.match(new RegExp(`\\b${MONTH_RE}[a-z]*[\\s.,-]*(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i'));
    if (!m) return null;
    mon = MONTHS[m[1].slice(0, 4).toLowerCase()] || MONTHS[m[1].slice(0, 3).toLowerCase()];
    day = +m[2];
  }
  let y = ry;
  if (!validDate(y, mon, day)) return null;
  // Older than ~6 months ago means the document means next year.
  if (Date.UTC(y, mon - 1, day) < Date.UTC(ry, rm - 1, rd) - 183 * 86400000) y += 1;
  if (!validDate(y, mon, day)) return null;
  return { date: `${y}-${pad(mon)}-${pad(day)}`, raw: m[0], ambiguous: false, yearAssumed: true, index: m.index, length: m[0].length };
}

function parseTimetableText(text, { dateOrder = 'DMY', today } = {}) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .filter((l) => !/(file:\/\/|https?:\/\/|www\.)/i.test(l))
    .map(unglueCells)
    .map((l) => l.replace(/\t+/g, ' | ').replace(/[ ]{3,}/g, ' | ').trim())
    .filter((l) => l.length > 2);

  const hasText = (s) =>
    /[A-Za-z]{3,}/.test(s.replace(WEEKDAY_RE, '').replace(new RegExp(MONTH_RE, 'ig'), '').replace(SESSION_RE, ''));
  const lineDate = (l) => findDate(l, dateOrder) || findDateNoYear(l, today);

  const TITLE_RE = /time\s*table|examinations?\b|schedule|semester|\bdate\b.*\b(subject|session|time)\b/i;
  const PRINT_HEADER_RE = /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4},?\s*\d{1,2}:\d{2}(\s*[ap]\.?m\.?)?\s*$/i;
  const isTitle = (l) => TITLE_RE.test(l) && !CODE_RE.test(l) && !findTime(l);

  // A legend such as 'FN: 9.30 AM - 12.30 PM  AN: 2.00 PM - 5.00 PM' overrides the default session times.
  const sessionTimes = { ...SESSION_TIMES };
  const sessionDur = {};
  for (const m of String(text || '').matchAll(/\b(FN|AN|forenoon|afternoon|morning|evening)\b\s*[:=\-–]\s*([^\n]*?)(?=\s+(?:FN|AN|forenoon|afternoon|morning|evening)\b\s*[:=\-–]|\s*$)/gim)) {
    const tm = findTime(m[2]);
    if (tm) {
      sessionTimes[m[1].toLowerCase()] = tm.startTime;
      if (tm.durationMin) sessionDur[m[1].toLowerCase()] = tm.durationMin;
    }
  }

  const GROUP_RE = /^\s*(?:branch|section|group|batch|stream|programme|program|course|semester|sem|class|dept\.?|department)\s*[:\-–]\s*([A-Za-z0-9][A-Za-z0-9 &.()\/-]{0,40}?)\s*$/i;
  let currentGroup = null; // 'Branch: CSE' style headings tag the rows beneath them
  const rows = [];
  let carryTime = null; // a time slot header (e.g. '10:00 AM to 12:00 PM') applies to the rows under it
  let carryDate = '';
  const undated = []; // rows seen since the last date (a merged date cell can sit between its rows)
  const consumed = new Set();
  let lastDate = null;
  for (let i = 0; i < lines.length; i += 1) {
    if (consumed.has(i)) continue;
    const line = lines[i];
    if (PRINT_HEADER_RE.test(line) || isTitle(line)) continue;
    const gm = line.match(GROUP_RE);
    if (gm && !lineDate(line) && !findTime(line)) {
      currentGroup = gm[1].trim();
      carryTime = null;
      continue;
    }
    let dt = lineDate(line);
    const session = line.match(SESSION_RE);
    const code0 = line.match(CODE_RE);
    let dateInherited = false;
    const dateOnly = dt && !hasText(line.replace(dt.raw, ''));
    if (dateOnly && !findTime(line.replace(dt.raw, ' '))) {
      // A bare date cell: it applies to the session rows around it.
      lastDate = dt;
      for (const r of undated) {
        r.date = dt.date;
        r.dateRaw = dt.raw;
        r.needsDate = false;
        r.dateAmbiguous = Boolean(dt.ambiguous || dt.yearAssumed);
      }
      undated.length = 0;
      // A date cell centred between an FN row and its AN row lands after the FN row: that FN row is ours.
      const prev = rows[rows.length - 1];
      if (prev && prev._inheritedFn && prev.date !== dt.date) {
        prev.date = dt.date;
        prev.dateRaw = dt.raw;
        prev._inheritedFn = false;
      }
      const nxt = lines[i + 1];
      const nextIsRow = nxt && !lineDate(nxt) && !SESSION_RE.test(nxt) && !isTitle(nxt) && !PRINT_HEADER_RE.test(nxt);
      if (!nextIsRow) continue;
    }
    if (dt) {
      lastDate = dt;
    } else if (lastDate && (session || findTime(line) || (code0 && carryTime)) && (code0 || hasText(line))) {
      // Merged date cell (a date spanning FN and AN rows): reuse the date above.
      dt = lastDate;
      dateInherited = true;
    } else if ((code0 || session) && (findTime(line) || session || carryTime) && hasText(line)) {
      dt = null; // keep, flagged "Needs date"
    } else {
      continue;
    }

    // Gather context: this line, plus the next one when the subject/time sit on a separate line.
    let context = line;
    const nxtLine = lines[i + 1];
    const canMerge = nxtLine && !consumed.has(i + 1) && !lineDate(nxtLine) && !SESSION_RE.test(nxtLine) && !isTitle(nxtLine) && !PRINT_HEADER_RE.test(nxtLine);
    if (canMerge && ((!findTime(context) && !session) || !hasText(dt && !dateInherited ? line.replace(dt.raw, '') : line))) {
      context += ` | ${nxtLine}`;
      consumed.add(i + 1);
    }

    let rest = dt && !dateInherited ? context.replace(dt.raw, ' ') : context;
    const time = findTime(rest);
    if (time) {
      const tm = rest.match(new RegExp(findTimeRaw(rest), 'i'));
      if (tm) rest = rest.replace(tm[0], ' ');
    }
    let durationMin0 = null;
    let startTime = time?.startTime || '';
    let timeAssumed = false;
    let timeSource = startTime ? 'document' : 'assumed';
    const sess = context.match(SESSION_RE);
    if (!startTime && sess) {
      const key = sess[1].toLowerCase();
      startTime = sessionTimes[key] || '';
      timeSource = startTime ? 'legend' : 'assumed';
      if (sessionDur[key] && !durationMin0) durationMin0 = sessionDur[key];
    }
    if (sess) rest = rest.replace(sess[0], ' ');
    if (time) carryTime = { startTime: time.startTime, durationMin: time.durationMin };
    if (dt && dt.date !== carryDate && !time) carryTime = null;
    if (dt) carryDate = dt.date;
    if (!startTime && carryTime) {
      startTime = carryTime.startTime;
      timeSource = 'document';
      if (!durationMin0) durationMin0 = carryTime.durationMin;
    }

    const durMatch = rest.match(/\b(\d{1,3})\s*(?:hrs?|hours?)\b|\b(\d{2,3})\s*(?:mins?|minutes?)\b/i);
    let durationMin = time?.durationMin || durationMin0 || null;
    if (durMatch) {
      durationMin = durMatch[1] ? Number(durMatch[1]) * 60 : Number(durMatch[2]);
      rest = rest.replace(durMatch[0], ' ');
    }
    const codeMatch = rest.match(CODE_RE);
    const code = codeMatch ? codeMatch[0].replace(/\s+/g, '').toUpperCase() : '';
    if (codeMatch) rest = rest.replace(codeMatch[0], ' ');

    const parts = rest
      .split('|')
      .map((p) => cleanSubject(p))
      .filter((p) => /[A-Za-z]{3,}/.test(p));
    const subject = (parts.sort((a, b) => b.length - a.length)[0] || '').slice(0, 100);
    if (!subject || subject.length < 3 || JUNK_SUBJECT_RE.test(subject)) continue; // headers, footers and signatures are not exams

    let confidence = 0.35;
    if (dt) confidence += 0.25;
    if (startTime) confidence += 0.2;
    if (subject.length >= 4) confidence += 0.2;
    if (dt?.ambiguous || dt?.yearAssumed || dateInherited || !startTime) confidence -= 0.15;

    const row = {
      subjectName: subject,
      subjectCode: code,
      date: dt ? dt.date : '',
      dateRaw: dt ? dt.raw : '',
      dateAmbiguous: Boolean(dt?.ambiguous || dt?.yearAssumed),
      dateNumeric: dt?.numeric || null,
      needsDate: !dt,
      timeAssumed: !startTime,
      timeSource: startTime ? timeSource : 'assumed',
      startTime,
      endTime: endOf(startTime, durationMin),
      session: sess ? sess[1].toUpperCase() : null,
      page: 1,
      durationMin: durationMin && durationMin >= 15 && durationMin <= 600 ? durationMin : null,
      type: guessType(context),
      group: currentGroup,
      confidence: Math.max(0.1, Math.min(0.99, Number(confidence.toFixed(2)))),
    };
    row._inheritedFn = dateInherited && Boolean(sess) && /^(fn|forenoon|morning)$/i.test(sess[1]);
    rows.push(row);
    if (!dt) undated.push(row);
  }
  const seenRows = new Set();
  rows.forEach((r) => delete r._inheritedFn);
  return rows.filter((r) => {
    const k = `${r.subjectName.toLowerCase()}|${r.subjectCode}|${r.date}|${r.startTime}|${r.group || ''}`;
    if (seenRows.has(k)) return false;
    seenRows.add(k);
    return true;
  });
}

function endOf(start, dur) {
  if (!start || !dur) return '';
  const [h, m] = start.split(':').map(Number);
  return fmt(h * 60 + m + dur);
}

function findTimeRaw(text) {
  const range = text.match(/\d{1,2}(?:[:.h]\d{2})?\s*(?:[ap]\.?m\.?)?\s*(?:-|–|—|to|till|until)\s*\d{1,2}(?:[:.h]\d{2})?\s*(?:[ap]\.?m\.?)?/i);
  if (range) return range[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const single = text.match(/\d{1,2}[:.h]\d{2}\s*(?:[ap]\.?m\.?)?|\d{1,2}\s*[ap]\.?m\.?/i);
  return single ? single[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '$^';
}

export { endOf, JUNK_SUBJECT_RE, parseTimetableText, findDate, findTime, findDateNoYear, guessType, validDate };
