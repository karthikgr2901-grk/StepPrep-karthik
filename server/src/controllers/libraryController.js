const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const multer = require('multer');
const LibraryItem = require('../models/LibraryItem');
const { LIBRARY_TYPES } = require('../models/LibraryItem');
const Subject = require('../models/Subject');
const Note = require('../models/Note');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/apiResponse');
const { LIBRARY_FORMATS, INLINE_SAFE_MIMES, extOf, signatureMatches } = require('../utils/fileTypes');

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const QUOTA_BYTES = 1024 * 1024 * 1024; // 1 GB per user
const libraryRoot = path.resolve(__dirname, '../../uploads/library');

function userDir(userId) {
  return path.join(libraryRoot, String(userId));
}

const storage = multer.diskStorage({
  destination(req, file, cb) {
    const dir = userDir(req.userId);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename(req, file, cb) {
    cb(null, `${crypto.randomBytes(16).toString('hex')}${extOf(file.originalname)}`);
  },
});

const rawUpload = multer({
  storage,
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
  fileFilter(req, file, cb) {
    if (!LIBRARY_FORMATS[extOf(file.originalname)]) {
      return cb(new ApiError(400, 'This file type is not supported', null, 'INVALID_FILE_TYPE'));
    }
    return cb(null, true);
  },
}).single('file');

function uploadSingle(req, res, next) {
  rawUpload(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(new ApiError(400, 'File exceeds 25 MB', null, 'FILE_TOO_LARGE'));
    }
    return next(err);
  });
}

function parseTags(input) {
  if (Array.isArray(input)) return input.map((t) => String(t).trim()).filter(Boolean).slice(0, 12);
  return String(input || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 12);
}

async function resolveSubject(userId, subjectId) {
  if (!subjectId) return null;
  if (!mongoose.Types.ObjectId.isValid(subjectId)) {
    throw new ApiError(400, 'Invalid subject id', null, 'INVALID_ID');
  }
  const subject = await Subject.findOne({ _id: subjectId, user: userId });
  if (!subject) throw new ApiError(404, 'Subject not found', null, 'NOT_FOUND');
  return subject._id;
}

async function usedBytes(userId) {
  const agg = await LibraryItem.aggregate([
    { $match: { user: new mongoose.Types.ObjectId(String(userId)), kind: 'file' } },
    { $group: { _id: null, total: { $sum: '$size' } } },
  ]);
  return agg[0]?.total || 0;
}

function removeFileQuietly(filePath) {
  fsp.unlink(filePath).catch(() => {});
}

/** Shared by the Library upload and the timetable reader. Validates the saved file, then stores a record. */
async function storeUploadedFile(req, { type, pending = false, title } = {}) {
  const file = req.file;
  if (!file) throw new ApiError(400, 'No file was uploaded', null, 'NO_FILE');
  const ext = extOf(file.originalname);
  const format = LIBRARY_FORMATS[ext];

  const head = Buffer.alloc(4096);
  const fd = await fsp.open(file.path, 'r');
  let bytes = 0;
  try {
    ({ bytesRead: bytes } = await fd.read(head, 0, 4096, 0));
  } finally {
    await fd.close();
  }
  if (!format || !signatureMatches(ext, head.slice(0, bytes))) {
    removeFileQuietly(file.path);
    throw new ApiError(400, 'This file type is not supported', null, 'INVALID_FILE_TYPE');
  }

  const used = await usedBytes(req.userId);
  if (used + file.size > QUOTA_BYTES) {
    removeFileQuietly(file.path);
    throw new ApiError(413, 'Not enough storage left (1 GB limit)', null, 'QUOTA_EXCEEDED');
  }

  const body = req.body || {};
  const itemType = LIBRARY_TYPES.includes(type || body.type) ? type || body.type : 'Other';
  let subject = null;
  try {
    subject = await resolveSubject(req.userId, body.subject);
  } catch (err) {
    removeFileQuietly(file.path);
    throw err;
  }

  const baseName = path.basename(file.originalname, ext);
  return LibraryItem.create({
    user: req.userId,
    kind: 'file',
    type: itemType,
    category: format.category,
    title: String(title || body.title || baseName).trim().slice(0, 180) || baseName.slice(0, 180) || 'Untitled',
    subject,
    tags: parseTags(body.tags),
    originalName: file.originalname.slice(0, 200),
    storedName: file.filename,
    mime: format.mime,
    ext,
    size: file.size,
    pending,
  });
}

function shape(item) {
  const obj = item.toObject ? item.toObject() : item;
  delete obj.storedName;
  return obj;
}

async function listItems(req, res, next) {
  try {
    const filter = { user: req.userId, pending: { $ne: true } };
    if (req.query.subject) {
      if (!mongoose.Types.ObjectId.isValid(req.query.subject)) {
        return next(new ApiError(400, 'Invalid subject id', null, 'INVALID_ID'));
      }
      filter.subject = req.query.subject;
    }
    if (req.query.pinned === 'true') filter.pinned = true;
    if (req.query.q && String(req.query.q).trim()) {
      const escaped = String(req.query.q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ title: regex }, { tags: regex }, { originalName: regex }];
    }
    const [items, used] = await Promise.all([
      LibraryItem.find(filter)
        .populate('subject', 'name code colorTag')
        .sort({ pinned: -1, createdAt: -1 })
        .limit(500),
      usedBytes(req.userId),
    ]);
    return sendSuccess(res, {
      items: items.map(shape),
      storage: { usedBytes: used, quotaBytes: QUOTA_BYTES, maxFileBytes: MAX_FILE_BYTES },
    });
  } catch (err) {
    return next(err);
  }
}

async function uploadItem(req, res, next) {
  try {
    const item = await storeUploadedFile(req);
    await item.populate('subject', 'name code colorTag');
    return sendSuccess(res, { item: shape(item) }, 201);
  } catch (err) {
    return next(err);
  }
}

async function addLink(req, res, next) {
  try {
    const { title, url, subject, tags, type } = req.body;
    const subjectId = await resolveSubject(req.userId, subject);
    const item = await LibraryItem.create({
      user: req.userId,
      kind: 'link',
      category: 'link',
      type: LIBRARY_TYPES.includes(type) ? type : 'Reference',
      title,
      url,
      subject: subjectId,
      tags: parseTags(tags),
    });
    await item.populate('subject', 'name code colorTag');
    return sendSuccess(res, { item: shape(item) }, 201);
  } catch (err) {
    return next(err);
  }
}

async function findOwned(req) {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    throw new ApiError(400, 'Invalid item id', null, 'INVALID_ID');
  }
  const item = await LibraryItem.findOne({ _id: req.params.id, user: req.userId });
  if (!item) throw new ApiError(404, 'Library item not found', null, 'NOT_FOUND');
  return item;
}

async function updateItem(req, res, next) {
  try {
    const item = await findOwned(req);
    const { title, tags, subject, pinned, type } = req.body;
    if (title !== undefined) item.title = title;
    if (tags !== undefined) item.tags = parseTags(tags);
    if (pinned !== undefined) item.pinned = pinned;
    if (type !== undefined) item.type = type;
    if (subject !== undefined) item.subject = subject ? await resolveSubject(req.userId, subject) : null;
    await item.save();
    await item.populate('subject', 'name code colorTag');
    return sendSuccess(res, { item: shape(item) });
  } catch (err) {
    return next(err);
  }
}

async function deleteItem(req, res, next) {
  try {
    const item = await findOwned(req);
    if (item.kind === 'file' && item.storedName) {
      removeFileQuietly(path.join(userDir(req.userId), item.storedName));
    }
    await item.deleteOne();
    return sendSuccess(res, { deleted: true });
  } catch (err) {
    return next(err);
  }
}

function filePathFor(req, item) {
  const dir = userDir(req.userId);
  const full = path.resolve(dir, item.storedName);
  if (!full.startsWith(dir + path.sep)) {
    throw new ApiError(400, 'Invalid file path', null, 'INVALID_PATH');
  }
  return full;
}

async function fileItem(req, res, next) {
  try {
    const item = await findOwned(req);
    if (item.kind !== 'file') return next(new ApiError(400, 'This item is a link', null, 'NOT_A_FILE'));
    const full = filePathFor(req, item);
    if (!fs.existsSync(full)) {
      return next(new ApiError(404, 'The stored file is missing', null, 'FILE_MISSING'));
    }
    const wantsDownload = req.query.download === '1' || !INLINE_SAFE_MIMES.has(item.mime);
    res.setHeader('Content-Type', item.mime || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
    const safeName = (item.originalName || `${item.title}${item.ext}`).replace(/[^\w.\- ]+/g, '_');
    res.setHeader(
      'Content-Disposition',
      `${wantsDownload ? 'attachment' : 'inline'}; filename="${safeName}"`
    );
    return fs.createReadStream(full).pipe(res);
  } catch (err) {
    return next(err);
  }
}

function sanitizeHtml(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<(iframe|object|embed)[\s\S]*?<\/\1>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .replace(/javascript:/gi, '');
}

async function previewItem(req, res, next) {
  try {
    const item = await findOwned(req);
    if (item.kind !== 'file') return next(new ApiError(400, 'This item is a link', null, 'NOT_A_FILE'));
    const full = filePathFor(req, item);
    if (item.ext === '.docx') {
      const mammoth = require('mammoth');
      const result = await mammoth.convertToHtml({ path: full });
      return sendSuccess(res, { kind: 'html', html: sanitizeHtml(result.value) });
    }
    if (['.txt', '.md', '.csv'].includes(item.ext)) {
      const text = (await fsp.readFile(full, 'utf8')).slice(0, 200000);
      return sendSuccess(res, { kind: 'text', text });
    }
    return sendSuccess(res, { kind: 'none' });
  } catch (err) {
    return next(err);
  }
}

/** Library listing also includes the user's existing Markdown notes (kept in the Note collection). */
async function storageInfo(req, res, next) {
  try {
    const used = await usedBytes(req.userId);
    return sendSuccess(res, { usedBytes: used, quotaBytes: QUOTA_BYTES, maxFileBytes: MAX_FILE_BYTES });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  uploadSingle,
  storeUploadedFile,
  listItems,
  uploadItem,
  addLink,
  updateItem,
  deleteItem,
  fileItem,
  previewItem,
  storageInfo,
  userDir,
  libraryRoot,
  MAX_FILE_BYTES,
  Note,
};
