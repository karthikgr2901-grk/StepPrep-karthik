/**
 * Timetable reading pipeline (server-side only; keys never reach the browser).
 *
 * For every page of every upload (nothing is truncated to page 1):
 *   1. ruled-table reader: find the grid, OCR each cell, resolve merged date/time cells by geometry (offline)
 *   2. text heuristics on the PDF/DOCX text layer
 *   3. whole-page OCR + heuristics
 * With ANTHROPIC_API_KEY set, a vision model (page image + text, two passes) is also run and the more complete answer wins.
 * A service failure is always reported as a failure (TimetableError), never as "no timetable found".
 * "No rows" is only returned when reading succeeded and nothing usable was found.
 * Times come from the document (time column, slot header, legend). Missing times stay empty and are flagged "assumed".
 */
const fs = require('fs/promises');
const crypto = require('crypto');
const sharp = require('sharp');
const { TimetableError, logStage } = require('./timetable/errors');
const { parseTimetableText, findDate, findTime } = require('./timetable/textParser');
const extract = require('./timetable/extract');
const vision = require('./timetable/vision');
const { readGridTable } = require('./timetable/gridReader');
const { validateRows } = require('./timetable/validate');

function withDeadline(promise, signal) {
  if (!signal) return promise;
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(new TimetableError('TIMEOUT', 'Reading took too long. Please try again.', 504, true));
    if (signal.aborted) return onAbort();
    signal.addEventListener('abort', onAbort, { once: true });
    return promise.then(
      (v) => {
        signal.removeEventListener('abort', onAbort);
        resolve(v);
      },
      (e) => {
        signal.removeEventListener('abort', onAbort);
        reject(e);
      }
    );
  });
}

const CONCURRENCY = Math.max(1, Number(process.env.TIMETABLE_CONCURRENCY) || 1);

/** Run fn over items with at most `limit` in flight; results keep the input order. */
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next;
      next += 1;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

// Same file + same options => same answer, instantly (in memory, newest 30).
const resultCache = new Map();
const CACHE_MAX = 30;

const countDates = (text, order) => String(text || '').split(/\r?\n/).filter((l) => findDate(l, order)).length;

async function ocrPage(buf, { dateOrder, signal }) {
  let text = await withDeadline(extract.ocrBuffer(buf), signal);
  if (countDates(text, dateOrder) === 0) {
    // Sideways photo? Try the two other orientations and keep the one that finds dates.
    for (const deg of [90, 270]) {
      const rotated = await sharp(buf).rotate(deg).jpeg({ quality: 85 }).toBuffer();
      const alt = await withDeadline(extract.ocrBuffer(rotated), signal);
      if (countDates(alt, dateOrder) > countDates(text, dateOrder)) text = alt;
      if (countDates(text, dateOrder) > 0) break;
    }
  }
  return text;
}

const rowKey = (r) => `${(r.subjectCode || r.subjectName).toLowerCase()}|${r.date}|${r.startTime}|${r.group || ''}`;

function dedupe(rows) {
  const seen = new Set();
  return rows.filter((r) => {
    const k = rowKey(r);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Every row gets the same shape and sane values, whichever reader produced it. */
function finalise(rows) {
  return rows.map((r) => ({
    ...r,
    endTime: r.endTime || '',
    durationMin: r.durationMin || null,
    timeSource: r.startTime ? r.timeSource || 'document' : 'assumed',
    timeAssumed: !r.startTime,
    page: r.page || 1,
    session: r.session || null,
    group: r.group || null,
    maxMarks: r.maxMarks || null,
  }));
}

/**
 * @param {object} opts
 * @param {number} [opts.onlyPage]  re-read just this page (1-based), at a higher resolution
 * @param {boolean} [opts.strict]   stricter, slower pass (used by "Re-scan this page more carefully")
 * @returns {{rows: object[], method: string, rawText: string, notes: string|null, status: 'ok'|'no_rows', warning?: string,
 *            pages: number, expected: number|null}}
 */
async function readTimetable(opts) {
  const buffer = await fs.readFile(opts.filePath);
  const key = crypto
    .createHash('sha256')
    .update(buffer)
    .update(JSON.stringify([opts.dateOrder || 'DMY', opts.today || '', opts.onlyPage || 0, Boolean(opts.strict), vision.hasKey()]))
    .digest('hex');
  const hit = resultCache.get(key);
  if (hit) {
    logStage(opts.reqId, 'cache_hit', {});
    opts.onPage?.({ pagesDone: hit.pages, pagesTotal: hit.pages, rows: hit.rows });
    return structuredClone(hit);
  }
  const result = await readTimetableUncached(opts, buffer);
  // Only cache complete answers; a failed read throws and is never cached.
  resultCache.set(key, structuredClone(result));
  if (resultCache.size > CACHE_MAX) resultCache.delete(resultCache.keys().next().value);
  return result;
}

async function readTimetableUncached({ filePath, nameExt = '', dateOrder = 'DMY', locale = 'en', tz = 'UTC', today, signal, reqId, onlyPage = null, strict = false, onPage, onStage }, buffer) {
  onStage?.('rendering');
  const type = extract.detectType(buffer, nameExt);
  const ctx = { today: today || new Date().toISOString().slice(0, 10), locale, tz, dateOrder };
  logStage(reqId, 'file_received', { bytes: buffer.length, type, onlyPage, strict });
  if (!type || type === 'xlsx') {
    throw new TimetableError('UNSUPPORTED_FILE', 'This file type is not supported. Upload a PDF, photo, screenshot or DOCX.', 415);
  }

  const useModel = vision.hasKey();
  const side = strict ? 3200 : 2500;
  /** @type {{image: Buffer|null, ocrImage?: Buffer, text: string, num: number}[]} */
  let pages = [];
  let pageCount = 1;
  let warning;

  if (type === 'pdf') {
    let texts = [];
    try {
      ({ pages: texts, pageCount } = await withDeadline(extract.pdfTextByPage(buffer), signal));
    } catch (err) {
      if (err instanceof TimetableError) throw err;
      texts = [];
    }
    logStage(reqId, 'text_extracted', { pages: texts.length, pageCount, chars: texts.map((t) => t.replace(/[\s|]/g, '').length) });
    logStage(reqId, 'preparing_pages');
    const tRender = Date.now();
    const rendered = await withDeadline(extract.renderPdfPages(buffer, undefined, { side, only: onlyPage }), signal);
    logStage(reqId, 'pdf_rendered', { pages: rendered.length, ms: Date.now() - tRender });
    pageCount = rendered.totalPages || pageCount;
    if (pageCount > rendered.length) warning = `Only the first ${rendered.length} of ${pageCount} pages were read.`;
    pages = rendered.map((image, i) => ({ image, text: texts[i] || '', num: i + 1 })).filter((p) => p.image);
  } else if (type === 'docx') {
    let text;
    try {
      text = await extract.docxText(buffer);
    } catch {
      throw new TimetableError('UNSUPPORTED_FILE', 'This document could not be opened.', 415);
    }
    logStage(reqId, 'text_extracted', { chars: text.length });
    pages = [{ image: null, text, num: 1 }];
  } else {
    logStage(reqId, 'preparing_pages');
    pages = [{ image: await extract.normaliseImage(buffer, type), text: '', num: 1, original: buffer, kind: type }];
  }

  // ---------- offline readers, page by page ----------
  onStage?.('reading');
  const tOffline = Date.now();
  let pagesDone = 0;
  const done = new Array(pages.length).fill(null);
  const results = await mapLimit(pages, CONCURRENCY, async (pg, idx) => {
    if (signal?.aborted) throw new TimetableError('TIMEOUT', 'Reading took too long. Please try again.', 504, true);
    let rows = [];
    let pageMethod = 'text';
    let exp = 0;
    let raw = null;
    if (pg.image) {
      try {
        const tGrid = Date.now();
        const grid = await withDeadline(readGridTable(pg.image, { dateOrder, today: ctx.today, page: pg.num, reqId, signal }), signal);
        logStage(reqId, 'grid_page_done', { page: pg.num, ms: Date.now() - tGrid });
        if (grid && grid.rows.length) {
          rows = grid.rows;
          exp += grid.bodyRows;
          pageMethod = 'grid';
        }
      } catch (err) {
        if (err instanceof TimetableError) throw err;
        logStage(reqId, 'grid_failed', { page: pg.num, message: String(err.message || err).slice(0, 80) });
      }
    }
    const meaningful = pg.text.replace(/[\s|]/g, '').length;
    if (!rows.length && meaningful >= 30) {
      rows = parseTimetableText(pg.text, { dateOrder, today: ctx.today }).map((r) => ({ ...r, page: pg.num }));
      if (rows.length) pageMethod = 'text';
      exp += rows.length;
    }
    if (!rows.length && pg.image) {
      try {
        const forOcr = await extract.normaliseImage(pg.image, 'jpeg', { forOcr: true });
        const text = await ocrPage(forOcr, { dateOrder, signal });
        raw = text;
        rows = parseTimetableText(text, { dateOrder, today: ctx.today }).map((r) => ({
          ...r,
          page: pg.num,
          confidence: Math.min(r.confidence, 0.69), // OCR is less reliable: nudge the user to verify
        }));
        if (rows.length) pageMethod = 'ocr';
        exp += rows.length;
      } catch (err) {
        if (!(err instanceof TimetableError)) throw err;
        if (!useModel) throw err;
      }
    } else if (meaningful) {
      raw = pg.text;
    }
    logStage(reqId, 'rows_parsed', { page: pg.num, count: rows.length, via: pageMethod });
    done[idx] = rows;
    pagesDone += 1;
    // Stream what is finished so far, in page order, so the review table can start filling.
    onPage?.({ pagesDone, pagesTotal: pages.length, rows: finalise(dedupe(done.filter(Boolean).flat())) });
    return { rows, pageMethod, exp, raw };
  });
  const offline = results.flatMap((r) => r.rows);
  const rawParts = results.map((r) => r.raw).filter((x) => x != null);
  let expected = results.reduce((s, r) => s + r.exp, 0);
  let method = 'text';
  for (const r of results) {
    if (r.rows.length) method = r.pageMethod === 'grid' ? (method === 'text' || method === 'grid' ? 'grid' : 'mixed') : method === 'grid' ? 'mixed' : r.pageMethod;
  }
  logStage(reqId, 'offline_done', { ms: Date.now() - tOffline, pages: pages.length, concurrency: CONCURRENCY });
  const rawText = rawParts.join('\n\n--- page break ---\n\n');

  // ---------- optional vision model ----------
  let modelError = null;
  let modelOut = null;
  if (useModel) {
    try {
      modelOut = await vision.readWithModel({
        pages: pages.map((p) => ({ image: p.image, text: p.text })),
        ctx,
        reqId,
        signal,
        strict,
      });
      logStage(reqId, 'rows_parsed', { count: modelOut.rows.length, via: 'model', expected: modelOut.expected });
    } catch (err) {
      if (!(err instanceof TimetableError)) throw err;
      logStage(reqId, 'model_failed', { code: err.code });
      if (err.code === 'TIMEOUT') throw err;
      modelError = err;
    }
  }

  let rows;
  let notes = null;
  if (modelOut && modelOut.rows.length >= offline.length && modelOut.rows.length) {
    rows = modelOut.rows;
    notes = modelOut.notes;
    method = 'ai';
    if (modelOut.expected) expected = Math.max(expected, modelOut.expected);
  } else if (offline.length) {
    rows = offline;
    if (modelError) warning = 'The reading service was unavailable, so the built-in reader was used. Please check every row.';
  } else if (modelOut && modelOut.rows.length === 0) {
    rows = [];
  } else if (modelError) {
    throw modelError; // a failed service must not look like "no exam rows"
  } else {
    rows = [];
  }

  onStage?.('validating');
  const v = validateRows(rows, { hintTexts: pages.map((p) => p.text) });
  logStage(reqId, 'validated', { rows: rows.length, codesFixed: v.codesFixed });
  rows = finalise(dedupe(rows)).sort((a, b) => `${a.date || '9999'} ${a.startTime || ''}`.localeCompare(`${b.date || '9999'} ${b.startTime || ''}`));
  if (!rows.length) {
    return { rows: [], method, rawText, notes, status: 'no_rows', pages: pageCount, expected: null };
  }
  return { rows, method, rawText, notes, status: 'ok', warning, pages: pageCount, expected: expected || rows.length };
}

module.exports = { readTimetable, parseTimetableText, findDate, findTime };
