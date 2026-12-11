/** Generates timetable fixtures on the fly (ruled-table page images, scanned and text PDFs). No binary files in the repo. */
const { createCanvas } = require('@napi-rs/canvas');

const FONT = '27px "Times New Roman", serif';

/**
 * Ruled timetable page like a college notice: header lines, then Date | Time | Subject code | Subject Name,
 * where date and time cells are merged over the rows beneath them.
 * days: [{ date: '21.12.2026 (Monday)', slots: [{ time: '10:00 AM to 12:00 PM', subjects: [[code, name], ...] }] }]
 */
function renderTablePage({ title = 'UG (B.E) Fifth Semester Examination', institution = 'AUTONOMOUS INSTITUTION', days, tiltDeg = 0, extraColumn = null }) {
  const W = 1400;
  const rowH = 50;
  const body = days.reduce((n, d) => n + d.slots.reduce((m, s) => m + s.subjects.length, 0), 0);
  const H = 360 + (body + 1) * rowH + 260;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 40px "Times New Roman", serif';
  ctx.fillText('ATRIA INSTITUTE OF TECHNOLOGY', 120, 90);
  ctx.font = 'bold 20px "Times New Roman", serif';
  ctx.fillText(`(${institution})`, 120, 130);
  ctx.font = 'bold 26px "Times New Roman", serif';
  ctx.fillText(title, 330, 220);
  ctx.fillText('Time Table', 600, 262);

  const cols = extraColumn ? [70, 250, 520, 680, 1000, 1330] : [70, 250, 520, 680, 1330];
  const top = 320;
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#111';
  ctx.font = 'bold 27px "Times New Roman", serif';
  const headers = extraColumn ? ['Date', 'Time', 'Subject code', 'Subject Name', extraColumn.header] : ['Date', 'Time', 'Subject code', 'Subject Name'];
  headers.forEach((h, i) => ctx.fillText(h, cols[i] + 14, top + rowH / 2));
  let y = top + rowH;
  ctx.font = FONT;
  const hLines = [top, y];
  const fullLines = new Set([top, y]);
  const dateLines = [];
  const timeLines = [];
  for (const day of days) {
    const dayStart = y;
    for (const slot of day.slots) {
      const slotStart = y;
      slot.subjects.forEach(([code, name, extra]) => {
        ctx.fillText(code, cols[2] + 14, y + rowH / 2);
        ctx.fillText(name, cols[3] + 10, y + rowH / 2);
        if (extraColumn) ctx.fillText(extra || '', cols[4] + 10, y + rowH / 2);
        y += rowH;
        hLines.push(y);
      });
      ctx.fillText(slot.time, cols[1] + 16, (slotStart + y) / 2);
      timeLines.push(y);
    }
    ctx.font = 'bold 25px "Times New Roman", serif';
    day.date.split('\n').forEach((ln, i, arr) => ctx.fillText(ln, cols[0] + 12, (dayStart + y) / 2 + (i - (arr.length - 1) / 2) * 28));
    ctx.font = FONT;
    dateLines.push(y);
  }
  const bottom = y;
  // Horizontal rules: subject columns on every row; date column per day; time column per slot.
  const draw = (x0, x1, yy) => {
    ctx.beginPath();
    ctx.moveTo(x0, yy);
    ctx.lineTo(x1, yy);
    ctx.stroke();
  };
  const textStart = cols[2];
  hLines.forEach((yy) => draw(textStart, cols[cols.length - 1], yy));
  [top, top + rowH, ...dateLines].forEach((yy) => draw(cols[0], cols[1], yy));
  [top, top + rowH, ...timeLines].forEach((yy) => draw(cols[1], cols[2], yy));
  cols.forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
  });
  ctx.font = 'bold 25px "Times New Roman", serif';
  ctx.fillText('Centralized IA Coordinator', 130, bottom + 70);
  ctx.fillText('Principal', 1000, bottom + 70);

  if (!tiltDeg) return canvas.encode('jpeg', 90);
  const out = createCanvas(W, H);
  const o = out.getContext('2d');
  o.fillStyle = '#e8e2dc';
  o.fillRect(0, 0, W, H);
  o.translate(W / 2, H / 2);
  o.rotate((tiltDeg * Math.PI) / 180);
  o.drawImage(canvas, -W / 2, -H / 2);
  return out.encode('jpeg', 88);
}

/** Wrap JPEG pages in a minimal image-only PDF (a "scanned" document). */
function imagesToPdf(jpegs, pageW = 595, pageH = 842) {
  const objs = [];
  const add = (s) => {
    objs.push(s);
    return objs.length;
  };
  const kids = [];
  const parts = [];
  add(''); // 1: catalog (filled below)
  add(''); // 2: pages
  for (const jpg of jpegs) {
    const img = add(Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width 1400 /Height ${imageHeight(jpg)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`), jpg, Buffer.from('\nendstream')]));
    const ph = Math.round((pageW * imageHeight(jpg)) / 1400);
    const content = `q ${pageW} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    const cs = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    const page = add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${ph}] /Contents ${cs} 0 R /Resources << /XObject << /Im0 ${img} 0 R >> >> >>`);
    kids.push(page);
  }
  objs[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  return assemble(objs);
}

function imageHeight(jpg) {
  // Read the SOF marker for the real height.
  for (let i = 2; i < jpg.length - 9; i += 1) {
    if (jpg[i] === 0xff && (jpg[i + 1] === 0xc0 || jpg[i + 1] === 0xc2)) return jpg.readUInt16BE(i + 5);
  }
  return 1900;
}

/** A plain text PDF (Helvetica), one string per line, 50 lines per page. */
function textPdf(lines, perPage = 50) {
  const objs = [];
  const add = (s) => {
    objs.push(s);
    return objs.length;
  };
  add('');
  add('');
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const kids = [];
  for (let p = 0; p < lines.length; p += perPage) {
    const chunk = lines.slice(p, p + perPage);
    const content = ['BT /F1 11 Tf 40 800 Td 14 TL', ...chunk.map((l) => `(${l.replace(/[()\\]/g, '\\$&')}) Tj T*`), 'ET'].join('\n');
    const cs = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${cs} 0 R /Resources << /Font << /F1 ${font} 0 R >> >> >>`));
  }
  objs[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  return assemble(objs);
}

function assemble(objs) {
  const chunks = [Buffer.from('%PDF-1.4\n')];
  const offsets = [];
  let pos = chunks[0].length;
  objs.forEach((o, i) => {
    offsets.push(pos);
    const buf = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), Buffer.isBuffer(o) ? o : Buffer.from(o), Buffer.from('\nendobj\n')]);
    chunks.push(buf);
    pos += buf.length;
  });
  let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => {
    xref += `${String(o).padStart(10, '0')} 00000 n \n`;
  });
  chunks.push(Buffer.from(`${xref}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`));
  return Buffer.concat(chunks);
}

/** Make deterministic subjects: code like BAAAA501, plain names. */
const NAMES = ['Calculus', 'Linear Algebra', 'Data Structures', 'Operating Systems', 'Computer Networks', 'Database Systems', 'Machine Learning', 'Digital Electronics', 'Thermodynamics', 'Fluid Mechanics', 'Control Systems', 'Software Engineering', 'Compiler Design', 'Cryptography', 'Embedded Systems', 'Signal Processing', 'Power Systems', 'Structural Analysis', 'Engineering Graphics', 'Probability Statistics', 'Cloud Computing', 'Information Security', 'Web Technologies', 'Mobile Computing', 'Image Processing', 'Robotics', 'Optimization', 'Numerical Methods', 'Organic Chemistry', 'Quantum Physics'];
const subjectsFor = (n, offset = 0) =>
  Array.from({ length: n }, (_, i) => {
    const idx = (i + offset) % NAMES.length;
    const letters = String.fromCharCode(65 + (idx % 26)) + String.fromCharCode(65 + ((idx * 7 + 3) % 26));
    return [`BX${letters}${501 + ((i + offset) % 5)}`, `${NAMES[idx]}${i + offset >= NAMES.length ? ' II' : ''}`];
  });

module.exports = { renderTablePage, imagesToPdf, textPdf, subjectsFor };
