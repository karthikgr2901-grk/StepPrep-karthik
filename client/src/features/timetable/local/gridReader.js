/**
 * In-browser ruled-table reader: a port of server/src/services/timetable/gridReader.js (same geometry and rules) that uses
 * canvas instead of sharp and tesseract.js (WebAssembly, in its own Web Worker) instead of the server's OCR.
 * Generated from the server file; keep behaviour in sync with it.
 */
import { findDate, findTime, guessType } from './textParser';

const logStage = () => {};
const process = { env: {} }; // the shared geometry code reads a couple of optional env knobs on the server

const CODE_FIX = /^([A-Z]{2,7})([0-9OSIlB|]{3})([A-Z0-9]?)$/;

/** Fix classic OCR slips inside a subject code (BDRSAS01 -> BDRSA501). Only touches the numeric tail. */
function normaliseCode(raw) {
  const s = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const m = s.match(CODE_FIX);
  if (!m) return s;
  const digits = m[2].replace(/[OQ]/g, '0').replace(/[IL|]/g, '1').replace(/S/g, '5').replace(/B/g, '8');
  return `${m[1]}${digits}${m[3]}`;
}

const looksLikeCode = (s) => /^[A-Z]{2,7}\d{3}[A-Z]?$/.test(normaliseCode(s));

function otsu(data) {
  const hist = new Array(256).fill(0);
  for (let i = 0; i < data.length; i += 1) hist[data[i]] += 1;
  const total = data.length;
  let sum = 0;
  for (let t = 0; t < 256; t += 1) sum += t * hist[t];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let thr = 128;
  for (let t = 0; t < 256; t += 1) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      thr = t;
    }
  }
  return Math.min(190, Math.max(90, thr));
}

/** Runs of dark pixels along a line (gaps up to `gap` px are bridged). */
function lineRuns(get, length, gap, minLen) {
  const out = [];
  let start = -1;
  let last = -1;
  for (let i = 0; i < length; i += 1) {
    if (get(i)) {
      if (start < 0) start = i;
      last = i;
    } else if (start >= 0 && i - last > gap) {
      if (last - start + 1 >= minLen) out.push([start, last]);
      start = -1;
    }
  }
  if (start >= 0 && last - start + 1 >= minLen) out.push([start, last]);
  return out;
}

function cluster(values, tol) {
  const sorted = [...values].sort((a, b) => a.pos - b.pos);
  const groups = [];
  for (const v of sorted) {
    const g = groups[groups.length - 1];
    if (g && v.pos - g.end <= tol) {
      g.items.push(v);
      g.end = v.pos;
    } else groups.push({ items: [v], end: v.pos });
  }
  return groups.map((g) => ({
    pos: g.items.reduce((s, v) => s + v.pos * v.weight, 0) / g.items.reduce((s, v) => s + v.weight, 0),
    weight: g.items.reduce((s, v) => s + v.weight, 0),
    y0: Math.min(...g.items.map((v) => v.a ?? 0)),
    y1: Math.max(...g.items.map((v) => v.b ?? 0)),
  }));
}

/** Locate the table: column boundaries (x) and, per column, row boundaries (y). null when no ruled table is found. */
function findGrid({ data, w, h }) {
  const thr = otsu(data);
  const px = (x, y) => data[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  // Local-contrast tests (a ruling line is darker than both sides), so faint grey lines on photos still count.
  const vDarkSlow = (x, y) => Math.min(px(x - 1, y), px(x, y), px(x + 1, y)) < Math.max(px(x - 7, y), px(x + 7, y)) - 38;
  const hDarkSlow = (x, y) => Math.min(px(x, y - 1), px(x, y), px(x, y + 1)) < Math.max(px(x, y - 7), px(x, y + 7)) - 38;
  // Precompute both tests for every pixel once (same results as calling them per pixel, an order of magnitude faster:
  // interior pixels read the array directly, only the 7px border falls back to the clamped lookup).
  const vMask = new Uint8Array(w * h);
  const hMask = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const row = y * w;
    const interiorY = y >= 7 && y < h - 7;
    for (let x = 0; x < w; x += 1) {
      const i = row + x;
      if (interiorY && x >= 7 && x < w - 7) {
        const c = data[i];
        const l = data[i - 1];
        const r = data[i + 1];
        const vMin = c < l ? (c < r ? c : r) : l < r ? l : r;
        const vFar = data[i - 7] > data[i + 7] ? data[i - 7] : data[i + 7];
        vMask[i] = vMin < vFar - 38 ? 1 : 0;
        const u = data[i - w];
        const d = data[i + w];
        const hMin = c < u ? (c < d ? c : d) : u < d ? u : d;
        const hFar = data[i - 7 * w] > data[i + 7 * w] ? data[i - 7 * w] : data[i + 7 * w];
        hMask[i] = hMin < hFar - 38 ? 1 : 0;
      } else {
        vMask[i] = vDarkSlow(x, y) ? 1 : 0;
        hMask[i] = hDarkSlow(x, y) ? 1 : 0;
      }
    }
  }
  const vDark = (x, y) => vMask[y * w + x] === 1;
  const hDark = (x, y) => hMask[y * w + x] === 1;

  // Vertical ruling lines.
  const vCand = [];
  for (let x = 0; x < w; x += 1) {
    const runs = lineRuns((y) => vDark(x, y), h, 6, h * 0.12);
    for (const [a, b] of runs) vCand.push({ pos: x, weight: b - a + 1, a, b });
  }
  const vLines = cluster(vCand, 14);
  if (!vLines.length) return null;
  if (process.env.GRID_DEBUG) console.log("vlines", vLines.map((l) => [Math.round(l.pos), l.y0, l.y1]));
  const strongest = Math.max(...vLines.map((l) => l.y1 - l.y0));
  const cols = vLines.filter((l) => l.y1 - l.y0 >= strongest * 0.45);
  if (cols.length < 3) return null;
  const top = Math.min(...cols.map((l) => l.y0));
  const bottom = Math.max(...cols.map((l) => l.y1));
  const xs = cols.map((l) => Math.round(l.pos));

  // Horizontal ruling lines, per column, so merged (spanning) cells come out as tall bands.
  const columns = [];
  for (let c = 0; c < xs.length - 1; c += 1) {
    const xa = xs[c] + 4;
    const xb = xs[c + 1] - 4;
    if (xb - xa < 20) continue;
    const cand = [];
    for (let y = Math.max(0, top - 4); y <= Math.min(h - 1, bottom + 4); y += 1) {
      let hit = 0;
      for (let x = xa; x <= xb; x += 1) if (hDark(x, y)) hit += 1;
      const cov = hit / (xb - xa + 1);
      if (cov >= 0.7) cand.push({ pos: y, weight: cov });
    }
    const lines = cluster(cand, 3).map((l) => l.pos);
    const bounds = [Math.round(top), ...lines.map(Math.round), Math.round(bottom)].sort((a, b) => a - b);
    const uniq = bounds.filter((v, i) => i === 0 || v - bounds[i - 1] > 8);
    const bands = [];
    for (let i = 0; i < uniq.length - 1; i += 1) bands.push({ y0: uniq[i], y1: uniq[i + 1] });
    columns.push({ x0: xs[c], x1: xs[c + 1], bands });
  }
  if (columns.length < 3) return null;
  return { columns, top, bottom, thr };
}


// ---------------- browser-specific parts (canvas instead of sharp, tesseract.js in the browser) ----------------
const makeCanvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

async function scoreTilt(thumb, angle) {
  const c = makeCanvas(thumb.width, thumb.height);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((angle * Math.PI) / 180);
  ctx.drawImage(thumb, -thumb.width / 2, -thumb.height / 2);
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
  const rows = new Array(height).fill(0);
  for (let y = 0; y < height; y += 1) {
    let s = 0;
    for (let x = 0; x < width; x += 1) if (data[(y * width + x) * 4] < 140) s += 1;
    rows[y] = s;
  }
  const mean = rows.reduce((p, v) => p + v, 0) / rows.length;
  return rows.reduce((p, v) => p + (v - mean) * (v - mean), 0);
}

/** Small-angle deskew so 1px ruling lines stay straight across the page (coarse 1 degree, then fine 0.25). */
async function fineDeskew(grayCanvas) {
  const scale = Math.min(1, 900 / grayCanvas.width);
  const thumb = makeCanvas(Math.round(grayCanvas.width * scale), Math.round(grayCanvas.height * scale));
  thumb.getContext('2d').drawImage(grayCanvas, 0, 0, thumb.width, thumb.height);
  let best = 0;
  let bestScore = -1;
  for (let a = -3; a <= 3; a += 1) {
    const s = await scoreTilt(thumb, a);
    if (s > bestScore) {
      bestScore = s;
      best = a;
    }
  }
  const centre = best;
  for (let a = centre - 0.75; a <= centre + 0.751; a += 0.25) {
    if (Math.abs(a - centre) < 1e-9 || a < -3 || a > 3.001) continue;
    const s = await scoreTilt(thumb, a);
    if (s > bestScore) {
      bestScore = s;
      best = a;
    }
  }
  return best;
}

/** Grayscale + contrast stretch + deskew. Returns { gray: canvas, data: Uint8Array, w, h, tilt }. */
async function prepare(source) {
  const w0 = source.width;
  const h0 = source.height;
  let gc = makeCanvas(w0, h0);
  let ctx = gc.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w0, h0);
  ctx.drawImage(source, 0, 0);
  const rgba = ctx.getImageData(0, 0, w0, h0).data;
  const g = new Uint8Array(w0 * h0);
  const hist = new Array(256).fill(0);
  for (let i = 0; i < g.length; i += 1) {
    const v = Math.round(0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]);
    g[i] = v;
    hist[v] += 1;
  }
  // normalise: stretch the 1st..99th percentile to 0..255 (like sharp's normalise)
  let acc = 0;
  let lo = 0;
  let hi = 255;
  for (let t = 0; t < 256; t += 1) {
    acc += hist[t];
    if (acc >= g.length * 0.01) {
      lo = t;
      break;
    }
  }
  acc = 0;
  for (let t = 255; t >= 0; t -= 1) {
    acc += hist[t];
    if (acc >= g.length * 0.01) {
      hi = t;
      break;
    }
  }
  const span = Math.max(1, hi - lo);
  const out = ctx.createImageData(w0, h0);
  for (let i = 0; i < g.length; i += 1) {
    const v = Math.max(0, Math.min(255, Math.round(((g[i] - lo) * 255) / span)));
    g[i] = v;
    out.data[i * 4] = v;
    out.data[i * 4 + 1] = v;
    out.data[i * 4 + 2] = v;
    out.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  const tilt = await fineDeskew(gc);
  if (Math.abs(tilt) >= 0.25) {
    const rc = makeCanvas(w0, h0);
    const rctx = rc.getContext('2d', { willReadFrequently: true });
    rctx.fillStyle = '#fff';
    rctx.fillRect(0, 0, w0, h0);
    rctx.translate(w0 / 2, h0 / 2);
    rctx.rotate((tilt * Math.PI) / 180);
    rctx.drawImage(gc, -w0 / 2, -h0 / 2);
    gc = rc;
    ctx = rctx;
    const px = ctx.getImageData(0, 0, w0, h0).data;
    for (let i = 0; i < g.length; i += 1) g[i] = px[i * 4];
  }
  return { gray: gc, data: g, w: w0, h: h0, tilt };
}

let tesseractModule = null;
async function getWorker() {
  tesseractModule = tesseractModule || (await import('tesseract.js'));
  const worker = await Promise.race([
    tesseractModule.createWorker('eng', 1, {
      // Self-hosted engine and English data (see public/tesseract): no CDN needed, works when third-party hosts are blocked.
      workerPath: '/tesseract/worker.min.js',
      corePath: '/tesseract/core',
      langPath: '/tesseract/lang',
      gzip: false,
      logger: () => {},
    }),
    new Promise((_, reject) => setTimeout(() => reject(new Error('The on-device reader could not start (is the language data blocked?).')), 45000)),
  ]);
  await worker.setParameters({ preserve_interword_spaces: '1' });
  return worker;
}

const OCR_WORKERS = Math.max(1, Math.min(3, (typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4) - 1));
let currentWorkers = [];

/** Run fn(worker, task) over tasks with up to n workers. Workers are terminated when a reading session ends (see closeWorkers). */
async function runWithWorkers(tasks, n, fn) {
  if (!tasks.length) return;
  const count = Math.min(n, tasks.length);
  while (currentWorkers.length < count) currentWorkers.push(await getWorker());
  let next = 0;
  await Promise.all(
    currentWorkers.slice(0, count).map(async (w) => {
      while (next < tasks.length) {
        const t = tasks[next];
        next += 1;
        await fn(w, t);
      }
    })
  );
}

export async function closeWorkers() {
  const ws = currentWorkers;
  currentWorkers = [];
  await Promise.all(ws.map((w) => w.terminate().catch(() => {})));
}

export async function ocrWholePage(canvas) {
  const w = currentWorkers[0] || (currentWorkers[0] = await getWorker());
  await w.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '' });
  const { data } = await w.recognize(canvas);
  return data?.text || '';
}

async function ocrCell(worker, gray, box, tall, whitelist = '') {
  const left = Math.max(0, box.x0 + 5);
  const top = Math.max(0, box.y0 + 4);
  const width = Math.max(8, box.x1 - box.x0 - 10);
  const height = Math.max(8, box.y1 - box.y0 - 7);
  const c = makeCanvas(width * 2 + 24, height * 2 + 24);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(gray, left, top, width, height, 12, 12, width * 2, height * 2);
  await worker.setParameters({ tessedit_pageseg_mode: tall ? '6' : '7', tessedit_char_whitelist: whitelist });
  const { data } = await worker.recognize(c);
  return { text: String(data?.text || '').replace(/\s*\n\s*/g, '\n').trim(), conf: (data?.confidence || 0) / 100 };
}

function inkRatio(data, w, box, thr) {
  let ink = 0;
  let n = 0;
  for (let y = box.y0 + 4; y < box.y1 - 3; y += 2) {
    for (let x = box.x0 + 5; x < box.x1 - 5; x += 2) {
      n += 1;
      if (data[y * w + x] < thr) ink += 1;
    }
  }
  return n ? ink / n : 0;
}

function cleanName(s) {
  return String(s || '')
    .replace(/\n+/g, ' ')
    .replace(/[|{}\[\]_~]+/g, ' ')
    .replace(/^[\s.,;:'"`()\-–—]+|[\s.,;:'"`()\-–—]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const PAGE_JUNK = /(autonomous|institution|institute|principal|coordinator|time\s*table|timetable|semester|signature)/i;

/**
 * Codes in one timetable share a shape (same letters length, and rows of one day/session mostly share the 3-digit number).
 * Fix the usual OCR slips against that consensus; anything still odd is flagged by lowering its confidence.
 */
function repairCodes(rows) {
  const SHAPE = /^([A-Z]+)(\d{3})([A-Z]?)$/;
  const lens = {};
  rows.forEach((r) => {
    const m = r.subjectCode.match(SHAPE);
    if (m) lens[m[1].length] = (lens[m[1].length] || 0) + 1;
  });
  const best = Object.entries(lens).sort((a, b) => b[1] - a[1])[0];
  if (!best) return;
  const L = Number(best[0]);
  const mapDigit = (s) => s.replace(/[OQ]/g, '0').replace(/[IL|]/g, '1').replace(/S/g, '5').replace(/B/g, '8');
  // Dominant number per day+session.
  const groups = {};
  rows.forEach((r) => {
    const m = r.subjectCode.match(SHAPE);
    if (!m || m[1].length !== L) return;
    const k = r.date + '|' + r.startTime;
    groups[k] = groups[k] || {};
    groups[k][m[2]] = (groups[k][m[2]] || 0) + 1;
  });
  const dominant = (k) => Object.entries(groups[k] || {}).sort((a, b) => b[1] - a[1])[0];
  const hamming = (a, b) => [...a].filter((c, i) => c !== b[i]).length;
  rows.forEach((r) => {
    let m = r.subjectCode.match(SHAPE);
    if (m && m[1].length === L + 1 && m[1].endsWith('S')) {
      r.subjectCode = m[1].slice(0, -1) + m[2] + m[3];
      m = r.subjectCode.match(SHAPE);
    }
    const dom = dominant(r.date + '|' + r.startTime);
    if (dom && dom[1] >= 2) {
      if (m && m[1].length === L && m[2] !== dom[0] && hamming(m[2], dom[0]) <= 2) {
        r.subjectCode = m[1] + dom[0] + m[3];
        return;
      }
      if ((!m || m[1].length > L) && r.subjectCode.length > L + 2) {
        const tail = mapDigit(r.subjectCode.slice(L)).replace(/[^0-9A-Z]/g, '');
        const num = tail.replace(/[^0-9]/g, '').slice(-3);
        if (num.length === 3 && hamming(num, dom[0]) > 0 && hamming(num, dom[0]) <= 2) {
          r.subjectCode = r.subjectCode.slice(0, L) + dom[0];
          return;
        }
      }
    }
    if (!SHAPE.test(r.subjectCode) || (m && m[1].length !== L)) r.confidence = Math.min(r.confidence, 0.55);
  });
}

/**
 * @returns {Promise<null | {rows: object[], bodyRows: number, headers: string[]}>}
 */
async function readGridTable(canvas, { dateOrder = 'DMY', today, page = 1, reqId, signal } = {}) {
  const tPrep = Date.now();
  const prep = await prepare(canvas);
  const tFind = Date.now();
  const grid = findGrid(prep);
  logStage(reqId, 'grid_geometry', { page, prepareMs: tFind - tPrep, findMs: Date.now() - tFind });
  if (!grid) {
    logStage(reqId, 'grid_not_found', { page });
    return null;
  }
  const { columns, thr } = grid;
  logStage(reqId, 'grid_found', { page, columns: columns.length, bandsPerColumn: columns.map((c) => c.bands.length), tilt: prep.tilt });

  const driver = columns.reduce((best, c) => (c.bands.length > best.bands.length ? c : best), columns[0]);
  const heights = driver.bands.map((b) => b.y1 - b.y0).sort((a, b) => a - b);
  const medianH = heights[Math.floor(heights.length / 2)] || 30;

  const aborted = () => signal?.aborted;
  const tOcr = Date.now();
  // Every cell is independent, so a small pool of OCR workers reads them in parallel (same results, less waiting).
  const tasks = [];
  for (const col of columns) {
    for (const band of col.bands) {
      const box = { x0: col.x0, x1: col.x1, y0: band.y0, y1: band.y1 };
      if (inkRatio(prep.data, prep.w, box, thr) < 0.004) {
        band.text = '';
        band.conf = 1;
      } else {
        tasks.push({ band, box, tall: band.y1 - band.y0 > medianH * 1.7 });
      }
    }
  }
  await runWithWorkers(tasks, OCR_WORKERS, async (worker, t) => {
    if (aborted()) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    const res = await ocrCell(worker, prep.gray, t.box, t.tall);
    t.band.text = res.text;
    t.band.conf = res.conf;
  });
  logStage(reqId, 'grid_ocr_done', { page, cells: tasks.length, workers: Math.min(OCR_WORKERS, tasks.length), ms: Date.now() - tOcr });

  // Which column is which? Decide from the contents (headers are only a tie-breaker).
  const score = columns.map((col) => {
    const texts = col.bands.map((b) => b.text || '').filter(Boolean);
    const s = { date: 0, time: 0, code: 0, len: 0, header: texts[0] || '' };
    texts.slice(1).forEach((t) => {
      if (findDate(t, dateOrder)) s.date += 1;
      if (findTime(t)) s.time += 1;
      if (looksLikeCode(t.split(/\s+/)[0])) s.code += 1;
      s.len += t.length;
    });
    const hd = s.header.toLowerCase();
    if (/date|day/.test(hd)) s.date += 0.5;
    if (/time|slot|session/.test(hd)) s.time += 0.5;
    if (/code/.test(hd)) s.code += 0.5;
    s.group = /branch|section|group|batch|dept|department|semester|class/.test(hd) ? 1 : 0;
    return s;
  });
  const pick = (key, taken) => {
    let best = -1;
    score.forEach((s, i) => {
      if (taken.has(i)) return;
      if (s[key] > 0 && (best < 0 || s[key] > score[best][key])) best = i;
    });
    return best;
  };
  const taken = new Set();
  const dateCol = pick('date', taken);
  if (dateCol >= 0) taken.add(dateCol);
  const timeCol = pick('time', taken);
  if (timeCol >= 0) taken.add(timeCol);
  const codeCol = pick('code', taken);
  if (codeCol >= 0) taken.add(codeCol);
  const groupCol = score.findIndex((s, i) => s.group && !taken.has(i));
  if (groupCol >= 0) taken.add(groupCol);
  let nameCol = -1;
  score.forEach((s, i) => {
    if (taken.has(i)) return;
    if (nameCol < 0 || s.len > score[nameCol].len) nameCol = i;
  });
  if (nameCol < 0 || dateCol < 0) {
    logStage(reqId, 'grid_roles_unclear', { page, dateCol, timeCol, codeCol, nameCol });
    return null;
  }

  // Codes are only capitals and digits: re-read that column with a whitelist (fewer letter/digit mix-ups).
  if (codeCol >= 0) {
    const codeTasks = columns[codeCol].bands
      .filter((band) => band.text)
      .map((band) => ({ band, box: { x0: columns[codeCol].x0, x1: columns[codeCol].x1, y0: band.y0, y1: band.y1 } }));
    await runWithWorkers(codeTasks, OCR_WORKERS, async (worker, t) => {
      const res = await ocrCell(worker, prep.gray, t.box, false, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789');
      if (res.text) t.band.text = res.text;
    });
  }

  const cellAt = (col, yc) => {
    const band = columns[col].bands.find((b) => yc >= b.y0 && yc < b.y1);
    return band ? { text: band.text || '', conf: band.conf ?? 0.7, band } : { text: '', conf: 0, band: null };
  };

  const headerBottom = columns[nameCol].bands[0]?.y1 ?? grid.top;
  const rows = [];
  let bodyRows = 0;
  let lastTime = null;
  let lastDateKey = '';
  for (const band of columns[nameCol].bands) {
    if (band.y1 <= headerBottom && /subject|name|course|paper|title/i.test(band.text || '')) continue;
    const yc = (band.y0 + band.y1) / 2;
    const nameCell = band.text || '';
    const codeCell = codeCol >= 0 ? cellAt(codeCol, yc) : { text: '', conf: 0.7 };
    if (!nameCell.trim() && !codeCell.text.trim()) continue;
    bodyRows += 1;
    const subject = cleanName(nameCell).replace(/^Al\b/, 'AI').replace(/\boT\b/g, 'IoT').replace(/\bAl\b/g, 'AI');
    if (subject.length < 3 || !/[A-Za-z]{3,}/.test(subject)) continue;
    if (PAGE_JUNK.test(subject) && !codeCell.text.trim()) continue;

    const dateCell = cellAt(dateCol, yc);
    const dt = findDate(dateCell.text.replace(/\n/g, ' '), dateOrder);
    if (!dt && !looksLikeCode(codeCell.text.split(/\s+/)[0] || '')) continue; // header or stray text, not an exam row
    const timeCell = timeCol >= 0 ? cellAt(timeCol, yc) : { text: '', conf: 0 };
    const tm = timeCell.text ? findTime(timeCell.text.replace(/\n/g, ' ')) : null;
    const dateKey = dt?.date || dateCell.band?.y0;
    if (tm) lastTime = { tm, text: timeCell.text };
    if (dateKey !== lastDateKey) {
      lastDateKey = dateKey;
      if (!tm) lastTime = null;
    }
    const effective = tm || lastTime?.tm || null;

    let startTime = effective?.startTime || '';
    let durationMin = effective?.durationMin || null;
    let endTime = '';
    if (startTime && durationMin) {
      const [sh, sm] = startTime.split(':').map(Number);
      const e = (sh * 60 + sm + durationMin) % 1440;
      endTime = `${String(Math.floor(e / 60)).padStart(2, '0')}:${String(e % 60).padStart(2, '0')}`;
    }
    const code = codeCell.text ? normaliseCode(codeCell.text.split(/\s+/)[0]) : '';
    const conf = Math.min(0.95, 0.35 + (dt ? 0.2 : 0) + (startTime ? 0.15 : 0) + (looksLikeCode(code) ? 0.1 : 0) + Math.min(0.15, (band.conf || 0) * 0.15));

    rows.push({
      subjectName: subject.slice(0, 100),
      subjectCode: code.slice(0, 20),
      date: dt?.date || '',
      dateRaw: dt?.raw || '',
      weekday: (/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b/i.exec(dateCell.text) || [])[1] || null,
      dateAmbiguous: Boolean(dt?.ambiguous || dt?.yearAssumed),
      dateNumeric: dt?.numeric || null,
      needsDate: !dt,
      timeSource: startTime ? 'document' : 'assumed',
      timeAssumed: !startTime,
      startTime,
      endTime,
      durationMin,
      session: null,
      type: guessType(`${timeCell.text} ${subject}`),
      group: groupCol >= 0 ? cleanName(cellAt(groupCol, yc).text) || null : null,
      page,
      confidence: Number(Math.max(0.1, conf).toFixed(2)),
    });
  }
  repairCodes(rows);
  logStage(reqId, 'grid_rows', { page, bodyRows, rows: rows.length, roles: { dateCol, timeCol, codeCol, nameCol } });
  return { rows, bodyRows, headers: columns.map((c) => c.bands[0]?.text || '') };
}



export { readGridTable, normaliseCode, looksLikeCode, findGrid };
