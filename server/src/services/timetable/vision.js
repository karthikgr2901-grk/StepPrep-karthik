/**
 * Vision/LLM reader. Server-side only: the API key never reaches the browser.
 * Env: ANTHROPIC_API_KEY (required to enable), TIMETABLE_AI_MODEL (default claude-sonnet-5-5),
 *      ANTHROPIC_API_URL (optional override, used for tests).
 *
 * Two passes per page: (1) describe the layout, (2) extract every row using that layout. Pages are sent one per request
 * (page image plus any extracted text), long pages continue until the model says it has nothing more, and a
 * completeness check asks for missing entries when fewer rows come back than the layout pass counted.
 */
const { TimetableError, logStage } = require('./errors');
const { findDate, findTime, endOf, JUNK_SUBJECT_RE } = require('./textParser');

const STRUCTURE_PROMPT = (ctx) => `You are looking at one page of an exam timetable. Describe its LAYOUT only, as JSON, with no prose:
{"layout":"list"|"grid"|"other","columns_or_rows":{"dates":string,"sessions":string|null,"times":string,"subject_codes":string|null,"subject_names":string},"legend":string|null,"groups":[string],"date_count":number,"approx_exam_rows":number,"notes":string|null}
Answer: is it a list or a grid? Which columns or rows hold dates, session labels (FN/AN, Morning/Afternoon, Session 1/2), exam times, subject codes and subject names? Is there a legend that maps codes to subject names or sessions to times? Are there multiple branches, sections, semesters or batches? How many distinct dates are there, and roughly how many exam rows? Today's date is ${ctx.today}.`;

const EXTRACT_PROMPT = (ctx, structure, page, extra = '') => `This is page ${page} of a college or school exam timetable. Layout analysis of this page: ${JSON.stringify(structure || {})}.
Extract EVERY exam entry on this page: one object per subject per date and session. Do not skip rows, do not summarise and do not stop early.
Return ONLY valid JSON, with no prose:
{"exams":[{"subject_name":string,"subject_code":string|null,"date":"YYYY-MM-DD"|null,"start_time":"HH:MM"|null,"end_time":"HH:MM"|null,"duration_minutes":number|null,"session":string|null,"exam_type":"unit test"|"mid-term"|"final"|"practical"|"other"|null,"max_marks":number|null,"group":string|null,"time_source":"document"|"legend"|"assumed","confidence":0..1}],"total_rows_found":number,"has_more":boolean,"document_notes":string|null}
Rules:
- Read the real start and end time written in the document (for example "10:00 AM to 12:00 PM", "2.00 to 5.00 pm", "FN 10:00-13:00") and give them as 24-hour HH:MM. A time written in a time column, a time-slot header cell or a legend applies to every row it covers (merged cells span many rows): set time_source to "document" or "legend". NEVER replace a time that exists in the document with a default. If the document truly gives no time and no session legend, set start_time and end_time to null and time_source to "assumed".
- Ignore page headers, footers, institution names, titles (for example "AUTONOMOUS INSTITUTION"), instructions, signatures and notes. Create a row only for a real exam entry that has a subject name plus a date or a session.
- Keep the subject code separate from the subject name (codes look like BEFMK506). Fix stray OCR punctuation in names.
- A date can be a merged cell spanning many rows: repeat the date on each row. Expand a multi-subject cell into one row per subject. If rows are grouped by branch, section or semester, put that label in "group". Put max marks in "max_marks" only if the document states them.
- Ambiguous dates such as 03/04/2026 follow the user's locale (${ctx.locale}). Resolve a missing year from the document header or the nearest upcoming date to ${ctx.today}.
- Set "total_rows_found" to the number of exam rows on this page. Set "has_more" to true only if you could not fit every row in this answer.${extra}`;

function hasKey() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

async function callModel(content, { signal, maxTokens = 16000 }) {
  const url = process.env.ANTHROPIC_API_URL || 'https://api.anthropic.com/v1/messages';
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: process.env.TIMETABLE_AI_MODEL || 'claude-sonnet-5-5',
        max_tokens: maxTokens,
        messages: [{ role: 'user', content }],
      }),
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw new TimetableError('TIMEOUT', 'Reading took too long. Please try again.', 504, true);
    throw new TimetableError('SERVICE_UNAVAILABLE', 'The reading service is unavailable. Please try again in a moment.', 503, true);
  }
  if (!res.ok) {
    const status = res.status;
    if (status === 401 || status === 403) {
      throw new TimetableError('SERVICE_MISCONFIGURED', 'The reading service rejected its credentials. Ask the administrator to check the API key.', 503, false);
    }
    if (status === 413) throw new TimetableError('FILE_TOO_LARGE', 'This file is too large for the reading service. Try a smaller or clearer file.', 413, false);
    if (status === 429) throw new TimetableError('RATE_LIMITED', 'The reading service is busy. Please try again shortly.', 429, true);
    throw new TimetableError('SERVICE_UNAVAILABLE', `Service unavailable, try again (code ${status}).`, 503, true);
  }
  const body = await res.json().catch(() => null);
  return { text: (body?.content || []).map((c) => c.text || '').join(''), truncated: body?.stop_reason === 'max_tokens' };
}

async function callWithRetry(content, opts, reqId) {
  let attempt = 0;
  for (;;) {
    attempt += 1;
    try {
      return await callModel(content, opts);
    } catch (err) {
      if (attempt < 2 && (err.code === 'RATE_LIMITED' || err.code === 'SERVICE_UNAVAILABLE') && !opts.signal?.aborted) {
        logStage(reqId, 'model_retry', { code: err.code });
        await new Promise((r) => setTimeout(r, 1200));
        continue;
      }
      throw err;
    }
  }
}

/** Strip fences/prose around the JSON; tolerate trailing commas and a truncated array (keeps the complete objects). */
function extractJson(text) {
  if (!text) return null;
  const cleaned = String(text).replace(/```(?:json)?/gi, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  const slice = cleaned.slice(start, end + 1);
  try {
    return JSON.parse(slice);
  } catch {
    try {
      return JSON.parse(slice.replace(/,\s*([}\]])/g, '$1'));
    } catch {
      return salvageTruncated(slice);
    }
  }
}

/** The answer was cut off mid-array: recover every complete exam object before the cut. */
function salvageTruncated(slice) {
  const arrStart = slice.indexOf('[');
  if (arrStart < 0) return null;
  const exams = [];
  let depth = 0;
  let objStart = -1;
  let inStr = false;
  for (let i = arrStart + 1; i < slice.length; i += 1) {
    const c = slice[i];
    if (inStr) {
      if (c === '\\') i += 1;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{') {
      if (depth === 0) objStart = i;
      depth += 1;
    } else if (c === '}') {
      depth -= 1;
      if (depth === 0 && objStart >= 0) {
        try {
          exams.push(JSON.parse(slice.slice(objStart, i + 1)));
        } catch {
          /* skip a broken object */
        }
        objStart = -1;
      }
    }
  }
  return exams.length ? { exams, has_more: true } : null;
}

const TYPE_MAP = { 'unit test': 'unit test', 'mid-term': 'midterm', midterm: 'midterm', final: 'final', practical: 'final', other: 'final', entrance: 'entrance' };

function toHHMM(v) {
  if (!v) return '';
  if (/^\d{2}:\d{2}$/.test(v)) return v;
  const t = findTime(String(v));
  return t ? t.startTime : '';
}

const minutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Model output -> the row shape the review table uses. No silent defaults: missing times stay empty and are flagged. */
function normaliseModelRows(parsed, ctx, page = 1) {
  const list = Array.isArray(parsed?.exams) ? parsed.exams : Array.isArray(parsed?.rows) ? parsed.rows : [];
  const rows = [];
  for (const r of list) {
    const subject = String(r?.subject_name ?? r?.subjectName ?? '').replace(/\s+/g, ' ').trim();
    if (subject.length < 3 || !/[A-Za-z]{3}/.test(subject) || JUNK_SUBJECT_RE.test(subject)) continue;
    let date = '';
    let ambiguous = false;
    const rawDate = r.date ?? null;
    if (rawDate && /^\d{4}-\d{2}-\d{2}$/.test(String(rawDate))) date = String(rawDate);
    else if (rawDate) {
      const d = findDate(String(rawDate), ctx.dateOrder);
      if (d) {
        date = d.date;
        ambiguous = d.ambiguous;
      }
    }
    const start = toHHMM(r.start_time ?? r.startTime);
    let end = toHHMM(r.end_time ?? r.endTime);
    let duration = Number(r.duration_minutes ?? r.durationMin) || null;
    if (start && end) {
      let d = minutes(end) - minutes(start);
      if (d <= 0) d += 1440;
      duration = d;
    } else if (start && duration) end = endOf(start, duration);
    if (duration && (duration < 15 || duration > 600)) duration = null;
    const source = start ? (r.time_source === 'legend' ? 'legend' : 'document') : 'assumed';
    rows.push({
      subjectName: subject.slice(0, 100),
      subjectCode: String(r.subject_code ?? r.subjectCode ?? '').replace(/\s+/g, '').toUpperCase().slice(0, 20),
      date,
      dateRaw: String(rawDate || ''),
      dateAmbiguous: ambiguous,
      dateNumeric: null,
      needsDate: !date,
      timeAssumed: !start,
      timeSource: source,
      startTime: start,
      endTime: end,
      durationMin: duration ? Math.round(duration) : null,
      session: r.session ? String(r.session).slice(0, 30) : null,
      type: TYPE_MAP[String(r.exam_type || '').toLowerCase()] || 'final',
      maxMarks: Number(r.max_marks) > 0 ? Number(r.max_marks) : null,
      group: r.group ? String(r.group).slice(0, 60) : null,
      page,
      confidence: Math.max(0.1, Math.min(0.99, Number(r.confidence) || 0.8)),
    });
  }
  return { rows, notes: parsed?.document_notes || null, totalFound: Number(parsed?.total_rows_found) || null, hasMore: Boolean(parsed?.has_more) };
}

const rowKey = (r) => `${(r.subjectCode || r.subjectName).toLowerCase()}|${r.date}|${r.startTime}|${r.group || ''}`;

function mergeRows(into, more) {
  const seen = new Set(into.map(rowKey));
  for (const r of more) {
    const k = rowKey(r);
    if (!seen.has(k)) {
      seen.add(k);
      into.push(r);
    }
  }
}

async function askJson(content, opts, reqId) {
  const first = await callWithRetry(content, opts, reqId);
  let parsed = extractJson(first.text);
  if (!parsed) {
    logStage(reqId, 'model_json_retry');
    const retry = [...content, { type: 'text', text: 'Your previous answer was not valid JSON. Return valid JSON only, matching the schema.' }];
    parsed = extractJson((await callWithRetry(retry, opts, reqId)).text);
    if (!parsed) throw new TimetableError('BAD_MODEL_OUTPUT', 'The reading service returned something unreadable. Please try again.', 502, true);
  }
  return { parsed, truncated: first.truncated };
}

/**
 * @param pages [{ image: JPEG buffer|null, text: string }]  one entry per page
 * Throws TimetableError for service failures; returns { rows, notes, expected, pages } on success.
 */
async function readWithModel({ pages, ctx, reqId, signal, strict = false }) {
  const notes = [];
  let expected = 0;
  const limit = Math.max(1, Number(process.env.TIMETABLE_CONCURRENCY) || 3);

  const readPage = async (pageIn, p) => {
    const { image, text } = pageIn;
    const t0 = Date.now();
    const base = [];
    if (image) base.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image.toString('base64') } });
    const textBlock = text && text.trim() ? `\n\nText extracted from this page (may be imperfect, the image is the primary source):\n${text.slice(0, 20000)}` : '';

    // One extraction call per page, continuing while the model reports more rows. The separate "structure" pass is a
    // fallback only: it runs when the first extraction looks thin (it is the slow part of the old two-pass flow).
    const pageRows = [];
    let structure = null;
    const extractRounds = async (firstExtra) => {
      let extra = firstExtra;
      for (let round = 0; round < 5; round += 1) {
        if (round > 0) extra = `\n- You already returned ${pageRows.length} rows (the last was "${pageRows[pageRows.length - 1]?.subjectName}"). Return ONLY the remaining rows that come after it.`;
        const { parsed, truncated } = await askJson([...base, { type: 'text', text: EXTRACT_PROMPT(ctx, structure, p + 1, extra) + textBlock }], { signal }, reqId);
        const out = normaliseModelRows(parsed, ctx, p + 1);
        logStage(reqId, 'model_extract', { page: p + 1, round, rows: out.rows.length, totalFound: out.totalFound, hasMore: out.hasMore, truncated });
        const before = pageRows.length;
        mergeRows(pageRows, out.rows);
        if (out.notes) notes.push(out.notes);
        if (!(out.hasMore || truncated) || pageRows.length === before) break;
      }
    };
    await extractRounds(strict ? '\n- Look very carefully: the text is small. Read every cell, every row and every merged cell. Do not merge neighbouring rows.' : '');

    // Fallback: a thin first result (or a strict re-scan) gets the layout pass and a completeness check.
    if (strict || pageRows.length < 3) {
      try {
        structure = (await askJson([...base, { type: 'text', text: STRUCTURE_PROMPT(ctx) + textBlock }], { signal, maxTokens: 2000 }, reqId)).parsed;
      } catch (err) {
        if (err.code === 'TIMEOUT') throw err;
      }
      logStage(reqId, 'model_structure', { page: p + 1, layout: structure?.layout || null, approx: structure?.approx_exam_rows || null, dates: structure?.date_count || null });
    }
    const target = Math.max(Number(structure?.approx_exam_rows) || 0, 0);
    if (target && pageRows.length < target * 0.9) {
      const have = pageRows.map((r) => `${r.subjectCode || r.subjectName} ${r.date}`).join('; ').slice(0, 6000);
      const extra2 = `\n- The layout shows about ${target} exam rows but only ${pageRows.length} were extracted so far: ${have}. Find the entries that are MISSING and return only those.`;
      try {
        const { parsed } = await askJson([...base, { type: 'text', text: EXTRACT_PROMPT(ctx, structure, p + 1, extra2) + textBlock }], { signal }, reqId);
        const out = normaliseModelRows(parsed, ctx, p + 1);
        mergeRows(pageRows, out.rows);
        logStage(reqId, 'model_missing_pass', { page: p + 1, added: out.rows.length });
      } catch (err) {
        if (err.code === 'TIMEOUT') throw err;
      }
    }
    expected += target || pageRows.length;
    logStage(reqId, 'model_page_done', { page: p + 1, rows: pageRows.length, ms: Date.now() - t0 });
    return pageRows;
  };

  // Pages run in parallel (bounded); results are merged in page order.
  const perPage = new Array(pages.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, pages.length) }, async () => {
      while (next < pages.length) {
        const i = next;
        next += 1;
        perPage[i] = await readPage(pages[i], i);
      }
    })
  );
  const all = [];
  for (const rows of perPage) mergeRows(all, rows);
  return { rows: all, notes: notes[0] || null, expected: expected || null, pages: pages.length };
}

module.exports = { hasKey, readWithModel, extractJson, normaliseModelRows, mergeRows, rowKey };
