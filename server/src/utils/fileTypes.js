const path = require('path');

// Allowed library formats -> { category, mime }
const LIBRARY_FORMATS = {
  '.pdf': { category: 'pdf', mime: 'application/pdf' },
  '.doc': { category: 'document', mime: 'application/msword' },
  '.docx': {
    category: 'document',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  '.ppt': { category: 'document', mime: 'application/vnd.ms-powerpoint' },
  '.pptx': {
    category: 'document',
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  '.xls': { category: 'document', mime: 'application/vnd.ms-excel' },
  '.xlsx': {
    category: 'document',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
  '.txt': { category: 'document', mime: 'text/plain' },
  '.md': { category: 'document', mime: 'text/markdown' },
  '.rtf': { category: 'document', mime: 'application/rtf' },
  '.csv': { category: 'document', mime: 'text/csv' },
  '.jpg': { category: 'image', mime: 'image/jpeg' },
  '.jpeg': { category: 'image', mime: 'image/jpeg' },
  '.png': { category: 'image', mime: 'image/png' },
  '.webp': { category: 'image', mime: 'image/webp' },
  '.heic': { category: 'image', mime: 'image/heic' },
};

const TIMETABLE_EXTS = ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.heic'];

// Only these may be displayed inline by the browser; everything else is forced to download.
const INLINE_SAFE_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

function extOf(name) {
  return path.extname(String(name || '')).toLowerCase();
}

/** Check the real file signature so a renamed file cannot sneak through. */
function signatureMatches(ext, buf) {
  if (!buf || buf.length === 0) return false;
  const startsWith = (...bytes) => bytes.every((b, i) => buf[i] === b);
  switch (ext) {
    case '.pdf':
      return buf.slice(0, 1024).toString('latin1').includes('%PDF-');
    case '.png':
      return startsWith(0x89, 0x50, 0x4e, 0x47);
    case '.jpg':
    case '.jpeg':
      return startsWith(0xff, 0xd8, 0xff);
    case '.webp':
      return buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP';
    case '.heic':
      return buf.slice(4, 8).toString('latin1') === 'ftyp';
    case '.docx':
    case '.pptx':
    case '.xlsx':
      return startsWith(0x50, 0x4b);
    case '.doc':
    case '.ppt':
    case '.xls':
      return startsWith(0xd0, 0xcf, 0x11, 0xe0);
    case '.rtf':
      return buf.slice(0, 5).toString('latin1') === '{\\rtf';
    case '.txt':
    case '.md':
    case '.csv':
      return !buf.slice(0, 4096).includes(0);
    default:
      return false;
  }
}

module.exports = { LIBRARY_FORMATS, TIMETABLE_EXTS, INLINE_SAFE_MIMES, extOf, signatureMatches };
