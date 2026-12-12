/**
 * "Read it on this device": render the PDF/image in the browser, find the ruled table, OCR each cell with tesseract.js and
 * resolve the merged Date/Time cells by geometry. No server and no AI service involved. Everything is lazy-loaded.
 */
import { parseTimetableText } from './textParser';
import { validateRows } from './validate';

const TARGET_SIDE = 2200; // about 200 DPI on an A4 page
const MAX_PAGES = 12;

const canvasOf = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
};

function checkAbort(signal) {
  if (signal?.aborted) throw Object.assign(new Error('Cancelled'), { code: 'ERR_CANCELED' });
}

async function pdfPages(file, signal) {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const total = Math.min(doc.numPages, MAX_PAGES);
  return {
    total,
    async page(n) {
      checkAbort(signal);
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(4, TARGET_SIDE / Math.max(base.width, base.height));
      const viewport = page.getViewport({ scale });
      const canvas = canvasOf(viewport.width, viewport.height);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      let hint = '';
      try {
        const tc = await page.getTextContent();
        hint = tc.items.map((it) => it.str).join(' ');
      } catch {
        // the text layer is only a hint
      }
      page.cleanup();
      return { canvas, hint };
    },
  };
}

async function imagePage(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, TARGET_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = canvasOf(bmp.width * scale, bmp.height * scale);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close?.();
  return { total: 1, page: async () => ({ canvas, hint: '' }) };
}

const rowKey = (r) => `${(r.subjectCode || r.subjectName).toLowerCase()}|${r.date}|${r.startTime}|${r.group || ''}`;

function finalise(rows) {
  const seen = new Set();
  return rows
    .filter((r) => {
      const k = rowKey(r);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map((r) => ({
      ...r,
      endTime: r.endTime || '',
      durationMin: r.durationMin || null,
      timeSource: r.startTime ? r.timeSource || 'document' : 'assumed',
      timeAssumed: !r.startTime,
      page: r.page || 1,
      group: r.group || null,
      maxMarks: r.maxMarks || null,
      // On-device reading is less certain than the server's: ask the student to double-check every row.
      confidence: Math.min(r.confidence ?? 0.6, 0.69),
    }));
}

/**
 * @param {File} file
 * @param {{ onProgress?: (p: {page:number,pages:number,found:number,stage:string}) => void, signal?: AbortSignal, dateOrder?: string, today?: string }} opts
 * @returns {Promise<{rows: object[], pages: number, expected: number, status: string, method: string, dateOrder: string, warning: string|null, notes: null, rawText: string}>}
 */
export async function readOnDevice(file, { onProgress, signal, dateOrder = 'DMY', today } = {}) {
  const grid = await import('./gridReader');
  const isPdf = /pdf/i.test(file.type) || /\.pdf$/i.test(file.name);
  const src = isPdf ? await pdfPages(file, signal) : await imagePage(file);
  const day = today || new Date().toISOString().slice(0, 10);
  const all = [];
  const hints = [];
  let expected = 0;
  let rawText = '';
  try {
    for (let p = 1; p <= src.total; p += 1) {
      checkAbort(signal);
      onProgress?.({ page: p, pages: src.total, found: all.length, stage: 'reading' });
      const { canvas, hint } = await src.page(p);
      hints.push(hint);
      let rows = [];
      try {
        const res = await grid.readGridTable(canvas, { dateOrder, today: day, page: p, signal });
        if (res?.rows?.length) {
          rows = res.rows;
          expected += res.bodyRows;
        }
      } catch (err) {
        if (err?.code === 'ERR_CANCELED' || err?.name === 'AbortError') throw err;
      }
      if (!rows.length) {
        // No ruled table (a plain list or a clean photo): read the whole page as text and parse the lines.
        const text = await grid.ocrWholePage(canvas);
        rawText += `${text}\n`;
        rows = parseTimetableText(text, { dateOrder, today: day }).map((r) => ({ ...r, page: p }));
        expected += rows.length;
      }
      all.push(...rows);
      onProgress?.({ page: p, pages: src.total, found: all.length, stage: 'reading' });
    }
  } finally {
    await grid.closeWorkers();
  }
  validateRows(all, { hintTexts: hints });
  const rows = finalise(all).sort((a, b) => `${a.date || '9999'} ${a.startTime || ''}`.localeCompare(`${b.date || '9999'} ${b.startTime || ''}`));
  return {
    rows,
    pages: src.total,
    expected: expected || rows.length,
    status: rows.length ? 'ok' : 'no_rows',
    method: 'device',
    dateOrder,
    warning: 'Read on your device; please double-check the rows.',
    notes: null,
    rawText: rawText.slice(0, 8000),
  };
}

/** Paste a table: lines of "date, time, code, name" separated by tabs, commas, "|" or runs of spaces. */
export function parsePastedTable(text, { dateOrder = 'DMY', today } = {}) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  // Normalise separators so the shared line parser sees cells divided by " | ".
  const joined = lines.map((l) => l.replace(/\t+/g, ' | ').replace(/\s{3,}/g, ' | ').replace(/\s*,\s*(?=\S)/g, (m, off, s) => (/\d/.test(s[off - 1] || '') && /\d/.test(s[off + m.length] || '') ? m : ' | '))).join('\n');
  const rows = parseTimetableText(joined, { dateOrder, today: today || new Date().toISOString().slice(0, 10) }).map((r) => ({ ...r, page: 1 }));
  return finalise(rows);
}
