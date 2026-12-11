import {
  File,
  FileCsv,
  FileDoc,
  FileImage,
  FilePdf,
  FilePpt,
  FileText,
  FileXls,
  Link as LinkIcon,
  Notebook,
} from '@phosphor-icons/react';

export const ACCEPTED_EXTS = [
  'pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'txt', 'md', 'rtf', 'csv', 'jpg', 'jpeg', 'png', 'webp', 'heic',
];
export const ACCEPT_ATTR = ACCEPTED_EXTS.map((e) => `.${e}`).join(',');
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

export const UPLOAD_TYPES = ['Notes', 'Question Bank', 'Reference', 'Previous Year Paper', 'Other'];

export function extOf(name) {
  const m = String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : '';
}

/** Returns an error message, or '' when the file is acceptable. */
export function validateFile(file) {
  if (!ACCEPTED_EXTS.includes(extOf(file.name))) return 'This file type is not supported';
  if (file.size > MAX_FILE_BYTES) return 'File exceeds 25 MB';
  if (file.size === 0) return 'This file is empty';
  return '';
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const v = bytes / 1024 ** i;
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

export function iconFor(item, size = 28) {
  const props = { size, weight: 'duotone', 'aria-hidden': true };
  if (item.kind === 'note') return <Notebook {...props} />;
  if (item.kind === 'link') return <LinkIcon {...props} />;
  switch (item.ext) {
    case '.pdf': return <FilePdf {...props} />;
    case '.doc': case '.docx': case '.rtf': return <FileDoc {...props} />;
    case '.ppt': case '.pptx': return <FilePpt {...props} />;
    case '.xls': case '.xlsx': return <FileXls {...props} />;
    case '.csv': return <FileCsv {...props} />;
    case '.txt': case '.md': return <FileText {...props} />;
    case '.jpg': case '.jpeg': case '.png': case '.webp': case '.heic': return <FileImage {...props} />;
    default: return <File {...props} />;
  }
}

/** Library tab ids -> predicate over normalised items */
export const TABS = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'notes', label: 'Notes', test: (i) => i.kind === 'note' || (i.kind === 'file' && i.type === 'Notes') },
  { id: 'banks', label: 'Question Banks', test: (i) => i.type === 'Question Bank' },
  { id: 'docs', label: 'Documents', test: (i) => i.kind === 'file' && i.category === 'document' },
  { id: 'pdfs', label: 'PDFs', test: (i) => i.kind === 'file' && i.category === 'pdf' },
  { id: 'images', label: 'Images', test: (i) => i.kind === 'file' && i.category === 'image' },
  { id: 'links', label: 'Links', test: (i) => i.kind === 'link' },
];

export function safeHttpUrl(value) {
  try {
    const u = new URL(String(value));
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : '';
  } catch {
    return '';
  }
}
