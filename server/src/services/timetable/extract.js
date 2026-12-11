/**
 * File -> text / page images. PDFs: layout-preserving text per page, falling back to rendered pages.
 * Images: EXIF rotation, HEIC->JPEG, downscale, contrast. DOCX: text with table cells separated.
 */
const os = require('os');
const sharp = require('sharp');
const { TimetableError } = require('./errors');

const MAX_PAGES = 30;
const MAX_SIDE = 2500; // small table text needs resolution (about 200-250 DPI on an A4 page)
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // keep each image comfortably under model limits

/** Detect by magic bytes, not by the file name or the browser-reported MIME. */
function detectType(buf, nameExt = '') {
  const startsWith = (...b) => b.every((v, i) => buf[i] === v);
  const head = buf.slice(0, 1024).toString('latin1');
  if (head.includes('%PDF-')) return 'pdf';
  if (startsWith(0x89, 0x50, 0x4e, 0x47)) return 'png';
  if (startsWith(0xff, 0xd8, 0xff)) return 'jpeg';
  if (buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') return 'webp';
  if (buf.slice(4, 8).toString('latin1') === 'ftyp') {
    const brand = buf.slice(8, 12).toString('latin1');
    if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1|avif)/i.test(brand) || /\.(heic|heif)$/i.test(nameExt)) return 'heic';
  }
  if (startsWith(0x50, 0x4b, 0x03, 0x04)) return /\.xlsx$/i.test(nameExt) ? 'xlsx' : 'docx';
  return null;
}

let pdfjsPromise;
function loadPdfjs() {
  if (!pdfjsPromise) pdfjsPromise = import('pdfjs-dist/legacy/build/pdf.mjs');
  return pdfjsPromise;
}

async function openPdf(buffer) {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(buffer.length);
  data.set(buffer); // own, unpooled copy
  try {
    return await pdfjs.getDocument({ data, useSystemFonts: true, isEvalSupported: false, verbosity: 0 }).promise;
  } catch (err) {
    if (err?.name === 'PasswordException') {
      throw new TimetableError('UNSUPPORTED_FILE', 'This PDF is password protected. Remove the password and try again.');
    }
    throw new TimetableError('UNSUPPORTED_FILE', 'This PDF could not be opened. It may be damaged.');
  }
}

/** Rebuild table rows from positioned text: same baseline = same row, wide gaps = cell separators. */
async function pdfTextByPage(buffer) {
  const doc = await openPdf(buffer);
  const pages = [];
  const total = Math.min(doc.numPages, MAX_PAGES);
  for (let p = 1; p <= total; p += 1) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const items = content.items
      .filter((it) => it.str && it.str.trim())
      .map((it) => ({ s: it.str, x: it.transform[4], y: it.transform[5], w: it.width || 0 }));
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows = [];
    for (const it of items) {
      const row = rows.find((r) => Math.abs(r.y - it.y) <= 3);
      if (row) row.items.push(it);
      else rows.push({ y: it.y, items: [it] });
    }
    rows.sort((a, b) => b.y - a.y);
    const lines = rows.map((r) => {
      r.items.sort((a, b) => a.x - b.x);
      let out = '';
      let prevEnd = null;
      for (const it of r.items) {
        if (prevEnd !== null) {
          const gap = it.x - prevEnd;
          if (gap > 14) out += ' | ';
          else if (gap > 1.5) out += ' ';
        }
        out += it.s;
        prevEnd = it.x + it.w;
      }
      return out.trim();
    });
    pages.push(lines.join('\n'));
    page.cleanup();
  }
  const pageCount = doc.numPages;
  await doc.destroy();
  return { pages, pageCount };
}

async function renderPdfPages(buffer, maxPages = MAX_PAGES, { side = MAX_SIDE, only = null } = {}) {
  const pdfjs = await loadPdfjs();
  const { createCanvas } = require('@napi-rs/canvas');
  const doc = await openPdf(buffer);
  const out = [];
  const n = Math.min(doc.numPages, maxPages);
  for (let p = 1; p <= n; p += 1) {
    if (only && p !== only) {
      out.push(null);
      continue;
    }
    const page = await doc.getPage(p);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(4, side / Math.max(base.width, base.height));
    const viewport = page.getViewport({ scale });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    out.push(await canvas.encode('jpeg', 88));
    page.cleanup();
  }
  const total = doc.numPages;
  await doc.destroy();
  out.totalPages = total;
  return out;
}


/** Table borders confuse OCR (cells come back as garbage). Erase long, thin dark horizontal/vertical runs. */
function eraseRuledLines(data, w, h) {
  const out = Buffer.from(data);
  const min = Math.max(40, Math.round(w * 0.03));
  const dark = (i) => data[i] < 185; // lines on photos are grey, text runs are short so a generous cutoff is safe
  for (let y = 0; y < h; y += 1) {
    let run = 0;
    for (let x = 0; x <= w; x += 1) {
      if (x < w && dark(y * w + x)) run += 1;
      else {
        if (run > min) for (let k = x - run; k < x; k += 1) out[y * w + k] = 255;
        run = 0;
      }
    }
  }
  for (let x = 0; x < w; x += 1) {
    let run = 0;
    for (let y = 0; y <= h; y += 1) {
      if (y < h && dark(y * w + x)) run += 1;
      else {
        if (run > min) for (let k = y - run; k < y; k += 1) out[k * w + x] = 255;
        run = 0;
      }
    }
  }
  return out;
}

/** Find a small tilt (-6..6 deg) by maximising the variance of row ink sums on a thumbnail. */
async function estimateTilt(grayJpeg) {
  const thumb = await sharp(grayJpeg).resize({ width: 600, withoutEnlargement: true }).grayscale().toBuffer();
  let best = 0;
  let bestScore = -1;
  for (let a = -6; a <= 6; a += 1) {
    const { data, info } = await sharp(thumb).rotate(a, { background: '#ffffff' }).threshold(150).raw().toBuffer({ resolveWithObject: true });
    const rows = new Array(info.height).fill(0);
    for (let y = 0; y < info.height; y += 1) {
      let s = 0;
      for (let x = 0; x < info.width; x += 1) if (data[y * info.width + x] < 128) s += 1;
      rows[y] = s;
    }
    const mean = rows.reduce((p, c) => p + c, 0) / rows.length;
    const score = rows.reduce((p, c) => p + (c - mean) * (c - mean), 0);
    if (score > bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best;
}

/** EXIF-rotate, HEIC->JPEG, downscale to <=2000px, boost contrast, keep under the size budget. */
async function normaliseImage(buffer, type, { forOcr = false } = {}) {
  let input = buffer;
  if (type === 'heic') {
    try {
      const convert = require('heic-convert');
      input = Buffer.from(await convert({ buffer, format: 'JPEG', quality: 0.9 }));
    } catch {
      throw new TimetableError(
        'UNSUPPORTED_FILE',
        'This HEIC photo could not be decoded. Take a screenshot of it or export it as JPG and try again.'
      );
    }
  }
  try {
    let img = sharp(input, { failOn: 'none' }).rotate();
    const meta = await img.metadata();
    const long = Math.max(meta.width || 0, meta.height || 0);
    img = img.resize({
      width: MAX_SIDE,
      height: MAX_SIDE,
      fit: 'inside',
      withoutEnlargement: !(forOcr && long < 1400),
    });
    if (forOcr) {
      let gray = await img.grayscale().normalise().jpeg({ quality: 92 }).toBuffer();
      const tilt = await estimateTilt(gray);
      if (tilt !== 0) gray = await sharp(gray).rotate(tilt, { background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer();
      const { data, info } = await sharp(gray).grayscale().raw().toBuffer({ resolveWithObject: true });
      const cleaned = eraseRuledLines(data, info.width, info.height);
      return sharp(cleaned, { raw: { width: info.width, height: info.height, channels: 1 } }).png().toBuffer();
    }
    img = img.normalise({ lower: 2, upper: 98 });
    let quality = 88;
    let out = await img.jpeg({ quality }).toBuffer();
    while (out.length > MAX_IMAGE_BYTES && quality > 40) {
      quality -= 12;
      out = await img.jpeg({ quality }).toBuffer();
    }
    return out;
  } catch {
    throw new TimetableError('UNSUPPORTED_FILE', 'This image could not be read. Try another photo or a screenshot.');
  }
}

async function docxText(buffer) {
  const mammoth = require('mammoth');
  const { value } = await mammoth.convertToHtml({ buffer });
  return value
    .replace(/<\/tr>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<\/(p|h\d|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/(\s*\|\s*)+\n/g, '\n');
}

async function ocrBuffer(buffer, { psm = '6' } = {}) {
  const Tesseract = require('tesseract.js');
  let worker;
  try {
    worker = await Tesseract.createWorker('eng', 1, { cachePath: os.tmpdir(), logger: () => {} });
    await worker.setParameters({ tessedit_pageseg_mode: psm, preserve_interword_spaces: '1' });
    const { data } = await worker.recognize(buffer);
    return data?.text || '';
  } catch (err) {
    throw new TimetableError(
      'OCR_FAILED',
      'The built-in text reader could not run (it may need internet access on first use). Try again, or enter the rows manually.',
      503,
      true
    );
  } finally {
    if (worker) worker.terminate().catch(() => {});
  }
}

module.exports = { detectType, pdfTextByPage, renderPdfPages, normaliseImage, docxText, ocrBuffer, MAX_PAGES };
