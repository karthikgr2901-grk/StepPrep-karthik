const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const mongoose = require('mongoose');
const multer = require('multer');
const crypto = require('crypto');
const Exam = require('../models/Exam');
const Subject = require('../models/Subject');
const { COLOR_TAGS } = require('../models/Subject');
const LibraryItem = require('../models/LibraryItem');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/apiResponse');
const { parseDateString, toDateKey } = require('../utils/dateUtils');
const { LIBRARY_FORMATS, extOf } = require('../utils/fileTypes');
const { readTimetable } = require('../services/timetableService');
const { TimetableError, logStage } = require('../services/timetable/errors');
const { detectType } = require('../services/timetable/extract');
const { userDir } = require('./libraryController');

const MAX_BYTES = 15 * 1024 * 1024;

const storage = multer.diskStorage({
  destination(req, file, cb) {
    const dir = userDir(req.userId);
    require('fs').mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename(req, file, cb) {
    cb(null, `${crypto.randomBytes(16).toString('hex')}${extOf(file.originalname)}`);
  },
});

const rawUpload = multer({
  storage,
  limits: { fileSize: MAX_BYTES, files: 1 },
  // No extension/MIME filter here: phones and browsers report empty or generic types, so the real type
  // is detected from the file's magic bytes in parseTimetable.
}).single('file');

function uploadTimetableFile(req, res, next) {
  rawUpload(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(new ApiError(413, 'File too large. The maximum size is 15 MB.', null, 'FILE_TOO_LARGE'));
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      return next(new ApiError(400, 'Upload one file at a time.', null, 'NO_FILE'));
    }
    return next(err);
  });
}

const EXT_FOR_TYPE = { pdf: '.pdf', png: '.png', jpeg: '.jpg', webp: '.webp', heic: '.heic', docx: '.docx' };

/** Core of a read: everything the old request handler did, minus the HTTP plumbing. Returns the response payload. */
/** The real type decides the stored extension and MIME, not the uploaded name. Renames the file on disk and files it in the Library. */
async function saveToLibrary(file, userId, pending) {
  const nameExt = extOf(file.originalname);
  const buf = fs.readFileSync(file.path).subarray(0, 2048);
  const detected = detectType(buf, nameExt);
  const ext = EXT_FOR_TYPE[detected] || nameExt;
  const format = LIBRARY_FORMATS[ext] || LIBRARY_FORMATS['.pdf'];
  let storedName = file.filename;
  if (extOf(storedName) !== ext) {
    storedName = storedName.replace(/\.[^.]*$/, '') + ext;
    const newPath = path.join(path.dirname(file.path), storedName);
    await fsp.rename(file.path, newPath);
    file.path = newPath;
    file.filename = storedName;
  }
  return LibraryItem.create({
    user: userId,
    kind: 'file',
    type: 'Timetable',
    category: format.category,
    title: `Exam timetable ${toDateKey(new Date())}`,
    originalName: file.originalname.slice(0, 200),
    storedName,
    mime: format.mime,
    ext,
    size: file.size,
    pending,
  });
}

async function performParse({ file, userId, query, headers, signal, reqId, onPage, onStage, existingItem }) {
  const t0 = Date.now();
  logStage(reqId, 'upload_received', { bytes: file.size });
  const nameExt = extOf(file.originalname);

  // Drop abandoned pending timetables from earlier attempts (older than 6 hours).
  const stale = await LibraryItem.find({
    user: userId,
    pending: true,
    createdAt: { $lt: new Date(Date.now() - 6 * 3600 * 1000) },
  });
  for (const old of stale) {
    fsp.unlink(path.join(userDir(userId), old.storedName)).catch(() => {});
    await old.deleteOne();
  }

  const lang = String(headers['accept-language'] || '').split(',')[0].trim() || 'en';
  const dateOrder = lang.toLowerCase().startsWith('en-us') ? 'MDY' : 'DMY';
  const tz = String(query.tz || 'UTC').slice(0, 60);
  const today = /^\d{4}-\d{2}-\d{2}$/.test(query.today || '') ? query.today : toDateKey(new Date());

  let result;
  try {
    result = await readTimetable({
      filePath: file.path,
      nameExt,
      dateOrder,
      locale: lang,
      tz,
      today,
      signal,
      reqId,
      onlyPage: Number(query.page) > 0 ? Number(query.page) : null,
      strict: query.strict === '1',
      onPage,
      onStage,
    });
  } catch (err) {
    if (err instanceof TimetableError) {
      logStage(reqId, 'failed', { code: err.code });
      throw new ApiError(err.status, err.message, { retriable: err.retriable }, err.code);
    }
    logStage(reqId, 'failed', { code: 'READ_FAILED', name: err?.name });
    throw new ApiError(500, 'Something went wrong while reading this file. Please try again.', { retriable: true }, 'READ_FAILED');
  }

  // A re-scan re-reads a file the student already uploaded: do not file a second copy in the Library.
  if (query.rescan === '1') {
    logStage(reqId, 'total', { ms: Date.now() - t0 });
    return {
      payload: {
        rows: result.rows,
        status: result.status,
        method: result.method,
        warning: result.warning || null,
        notes: result.notes || null,
        rawText: String(result.rawText || '').slice(0, 8000),
        pages: result.pages,
        expected: result.expected,
        dateOrder,
      },
      keep: false,
    };
  }

  const item = existingItem || (await saveToLibrary(file, userId, true));

  logStage(reqId, 'rows_validated', { rows: result.rows.length, status: result.status, method: result.method });
  const subjects = await Subject.find({ user: userId }).select('name code colorTag');
  logStage(reqId, 'total', { ms: Date.now() - t0 });
  return {
    payload: {
      rows: result.rows,
      status: result.status,
      method: result.method,
      warning: result.warning || null,
      notes: result.notes || null,
      rawText: String(result.rawText || '').slice(0, 8000),
      pages: result.pages,
      expected: result.expected,
      dateOrder,
      fileId: item._id,
      subjects,
    },
    keep: true,
  };
}

// ---------- background jobs (in memory; the upload returns at once and the wizard polls) ----------
const jobs = new Map();
const JOB_TTL_MS = 30 * 60 * 1000;
const sweepJobs = () => {
  const cutoff = Date.now() - JOB_TTL_MS;
  for (const [id, j] of jobs) if (j.updatedAt < cutoff) jobs.delete(id);
};

const JOB_LIMIT_MS = Number(process.env.TIMETABLE_JOB_LIMIT_MS) || 80000;
const STAGE_PERCENT = { queued: 5, saved: 10, rendering: 25, reading: 55, validating: 90, done: 100 };
const FINISHED = new Set(['done', 'failed', 'cancelled']);

async function startJob(req, res, next) {
  const file = req.file;
  try {
    if (!file) throw new ApiError(400, 'No file was uploaded', null, 'NO_FILE');
    sweepJobs();
    const reqId = crypto.randomBytes(4).toString('hex');
    const jobId = crypto.randomBytes(12).toString('hex');
    const detected = detectType(fs.readFileSync(file.path).subarray(0, 2048), extOf(file.originalname));
    if (!detected || detected === 'xlsx') {
      throw new ApiError(415, 'This file type is not supported. Upload a PDF, photo, screenshot or DOCX.', null, 'UNSUPPORTED_FILE');
    }
    // The upload is filed in the Library straight away, so the student never loses it even if reading fails.
    const item = await saveToLibrary(file, req.userId, false);
    const job = {
      id: jobId,
      user: String(req.userId),
      status: 'queued',
      stage: 'queued',
      pagesDone: 0,
      pagesTotal: null,
      rows: [],
      result: null,
      error: null,
      fileId: item._id,
      itemId: item._id,
      filePath: file.path,
      controller: new AbortController(),
      updatedAt: Date.now(),
    };
    jobs.set(jobId, job);
    const setStage = (stage) => {
      if (FINISHED.has(job.status)) return;
      job.stage = stage;
      job.status = 'running';
      job.updatedAt = Date.now();
    };
    setStage('saved');
    const fail = (error) => {
      if (FINISHED.has(job.status)) return;
      job.status = 'failed';
      job.error = error;
      job.updatedAt = Date.now();
      console.warn(`[timetable] job ${jobId} failed at stage "${job.stage}": ${error.code} ${error.message}`);
      job.controller.abort();
    };
    // Hard limit: whatever the reader is doing (even if it is stuck), the job ends as "failed: timeout".
    const timer = setTimeout(
      () => fail({ message: 'Reading took too long.', code: 'timeout', status: 504, retriable: true }),
      JOB_LIMIT_MS
    );
    const query = { ...req.query };
    const headers = { 'accept-language': req.headers['accept-language'] };

    (async () => {
      try {
        const { payload } = await performParse({
          file,
          userId: req.userId,
          query,
          headers,
          signal: job.controller.signal,
          reqId,
          existingItem: item,
          onStage: setStage,
          onPage: ({ pagesDone, pagesTotal, rows }) => {
            job.pagesDone = pagesDone;
            job.pagesTotal = pagesTotal;
            job.rows = rows;
            job.updatedAt = Date.now();
          },
        });
        if (FINISHED.has(job.status)) return;
        job.status = 'done';
        job.stage = 'done';
        job.result = payload;
      } catch (err) {
        fail({
          message: err.message || 'Reading failed.',
          code: err.code || 'READ_FAILED',
          status: err.statusCode || err.status || 500,
          retriable: Boolean(err.details?.retriable),
        });
      } finally {
        clearTimeout(timer);
        job.updatedAt = Date.now();
      }
    })();

    return sendSuccess(res, { jobId, status: 'queued', fileId: item._id }, 202);
  } catch (err) {
    if (file?.path) fsp.unlink(file.path).catch(() => {});
    return next(err);
  }
}

function jobFor(req) {
  const job = jobs.get(req.params.id);
  return job && job.user === String(req.userId) ? job : null;
}

function getJob(req, res, next) {
  const job = jobFor(req);
  if (!job) return next(new ApiError(404, 'This reading job was not found. Upload the file again.', null, 'JOB_NOT_FOUND'));
  return sendSuccess(res, {
    status: job.status,
    stage: job.stage,
    percent: STAGE_PERCENT[job.stage] || 0,
    pagesDone: job.pagesDone,
    pagesTotal: job.pagesTotal,
    rowsFoundSoFar: job.rows.length,
    rows: job.status === 'running' ? job.rows : [],
    result: job.result,
    error: job.error,
    fileId: job.fileId,
  });
}

/** Cancel: abort the read and remove the file the student just uploaded. */
async function cancelJob(req, res, next) {
  try {
    const job = jobFor(req);
    if (!job) return sendSuccess(res, { cancelled: false });
    if (!FINISHED.has(job.status)) {
      job.status = 'cancelled';
      job.controller.abort();
      await LibraryItem.deleteOne({ _id: job.itemId, user: req.userId }).catch(() => {});
      fsp.unlink(job.filePath).catch(() => {});
    }
    return sendSuccess(res, { cancelled: true });
  } catch (err) {
    return next(err);
  }
}

async function parseTimetable(req, res, next) {
  if (req.query.async === '1') return startJob(req, res, next);
  const file = req.file;
  const reqId = crypto.randomBytes(4).toString('hex');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 150000);
  req.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });
  let keep = false;
  try {
    if (!file) throw new ApiError(400, 'No file was uploaded', null, 'NO_FILE');
    const out = await performParse({ file, userId: req.userId, query: req.query, headers: req.headers, signal: controller.signal, reqId });
    keep = out.keep;
    return sendSuccess(res, out.payload);
  } catch (err) {
    return next(err);
  } finally {
    clearTimeout(timer);
    if (!keep && file?.path) fsp.unlink(file.path).catch(() => {});
  }
}

function normalize(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

async function importTimetable(req, res, next) {
  const createdSubjects = [];
  const createdExams = [];
  try {
    const { rows, fileIds } = req.body;
    const existingSubjects = await Subject.find({ user: req.userId });
    const byId = new Map(existingSubjects.map((s) => [String(s._id), s]));
    const newByName = new Map();
    let colorIdx = existingSubjects.length;

    const resolveSubject = async (row) => {
      if (row.subjectId) {
        const s = byId.get(String(row.subjectId));
        if (!s) throw new ApiError(404, `Subject not found for ${row.title || 'a row'}`, null, 'SUBJECT_NOT_FOUND');
        return s;
      }
      const key = normalize(row.newSubject.name);
      if (newByName.has(key)) return newByName.get(key);
      const created = await Subject.create({
        user: req.userId,
        name: row.newSubject.name,
        code: row.newSubject.code || '',
        colorTag: COLOR_TAGS[colorIdx % COLOR_TAGS.length],
        order: existingSubjects.length + createdSubjects.length,
      });
      colorIdx += 1;
      createdSubjects.push(created._id);
      newByName.set(key, created);
      byId.set(String(created._id), created);
      return created;
    };

    let skipped = 0;
    const seen = new Set();
    for (const row of rows) {
      const subject = await resolveSubject(row);
      const dupKey = `${subject._id}|${row.date}|${row.startTime}`;
      const dateObj = parseDateString(row.date);
      const exists =
        seen.has(dupKey) ||
        (await Exam.exists({ user: req.userId, subject: subject._id, date: dateObj, startTime: row.startTime }));
      if (exists) {
        skipped += 1;
        continue;
      }
      seen.add(dupKey);
      const exam = await Exam.create({
        user: req.userId,
        subject: subject._id,
        title: row.title || `${subject.name} exam`,
        type: row.type,
        date: dateObj,
        startTime: row.startTime,
        durationMin: row.durationMin,
        maxMarks: row.maxMarks,
        targetMarks: Math.min(row.targetMarks, row.maxMarks),
      });
      createdExams.push(exam._id);
    }

    if (fileIds && fileIds.length) {
      await LibraryItem.updateMany({ _id: { $in: fileIds }, user: req.userId, pending: true }, { $set: { pending: false } });
    }

    return sendSuccess(
      res,
      {
        createdExamIds: createdExams,
        createdSubjectIds: createdSubjects,
        skipped,
        imported: createdExams.length,
      },
      201
    );
  } catch (err) {
    // All or nothing: undo everything created by this request.
    try {
      if (createdExams.length) await Exam.deleteMany({ _id: { $in: createdExams }, user: req.userId });
      if (createdSubjects.length) await Subject.deleteMany({ _id: { $in: createdSubjects }, user: req.userId });
    } catch {
      // best effort
    }
    return next(err);
  }
}

async function undoImport(req, res, next) {
  try {
    const { examIds, subjectIds } = req.body;
    const exams = await Exam.find({ _id: { $in: examIds }, user: req.userId }).select('_id');
    const ids = exams.map((e) => e._id);
    await Exam.deleteMany({ _id: { $in: ids }, user: req.userId });
    if (mongoose.models.Session && ids.length) {
      await mongoose.models.Session.deleteMany({ user: req.userId, exam: { $in: ids } });
    }
    let removedSubjects = 0;
    for (const sid of subjectIds || []) {
      const hasExams = await Exam.exists({ user: req.userId, subject: sid });
      const hasTopics = mongoose.models.Topic ? await mongoose.models.Topic.exists({ user: req.userId, subject: sid }) : null;
      const hasNotes = mongoose.models.Note ? await mongoose.models.Note.exists({ user: req.userId, subject: sid }) : null;
      if (!hasExams && !hasTopics && !hasNotes) {
        await Subject.deleteOne({ _id: sid, user: req.userId });
        removedSubjects += 1;
      }
    }
    return sendSuccess(res, { removedExams: ids.length, removedSubjects });
  } catch (err) {
    return next(err);
  }
}

module.exports = { uploadTimetableFile, parseTimetable, getJob, cancelJob, importTimetable, undoImport };
