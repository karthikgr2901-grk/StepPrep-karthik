/**
 * "Reset and start fresh": clear exams, syllabus, one subject, or everything subject-linked.
 *
 * Safety model
 *  - A preview returns exact counts (what will be deleted, what is kept).
 *  - Before anything changes, every document that will be removed or modified is copied into a ResetBatch (soft delete).
 *  - The change runs in ONE database transaction when the deployment supports it (replica set / Atlas); otherwise it
 *    runs step by step and, if any step fails, the snapshot is restored, so it is all-or-nothing either way.
 *  - Undo restores the snapshot (allowed for a short window); a purge job removes old batches for good.
 *  - Kept for ever: account, settings, Library files and notes, and (unless asked) flashcards and mock-test history.
 */
const mongoose = require('mongoose');
const Subject = require('../models/Subject');
const Exam = require('../models/Exam');
const Unit = require('../models/Unit');
const Topic = require('../models/Topic');
const Session = require('../models/Session');
const Plan = require('../models/Plan');
const StudyLog = require('../models/StudyLog');
const QuestionLog = require('../models/QuestionLog');
const Notification = require('../models/Notification');
const Flashcard = require('../models/Flashcard');
const TestAttempt = require('../models/TestAttempt');
const Note = require('../models/Note');
const LibraryItem = require('../models/LibraryItem');
const ResetBatch = require('../models/ResetBatch');
const ApiError = require('../utils/ApiError');

const UNDO_WINDOW_MS = 20000; // the UI shows 15 s; a few seconds of grace for the network
const KEEP_MS = 60000;
const MAX_SNAPSHOT_DOCS = 60000;

const MODELS = { Subject, Exam, Unit, Topic, Session, Plan, StudyLog, QuestionLog, Notification, Flashcard, TestAttempt, Note, LibraryItem };

const oid = (v) => new mongoose.Types.ObjectId(String(v));

/** Work out what a reset will touch: filters to delete, updates to apply, and counts for the confirmation dialog. */
async function buildSpec(userId, { scope, subjectId = null, includeLearning = false }) {
  const user = oid(userId);
  const allSubjects = await Subject.find({ user }).select('_id name').lean();
  let subjectIds;
  if (scope === 'subject' || (scope === 'syllabus' && subjectId)) {
    const found = allSubjects.find((s) => String(s._id) === String(subjectId));
    if (!found) throw new ApiError(404, 'Subject not found', null, 'NOT_FOUND');
    subjectIds = [found._id];
  } else {
    subjectIds = allSubjects.map((s) => s._id);
  }
  const topicIds = scope === 'exams' ? [] : await Topic.find({ user, subject: { $in: subjectIds } }).distinct('_id');
  const subjectIdStrings = subjectIds.map(String);

  /** model -> filter of documents to delete */
  const del = {};
  /** model -> { filter, update } of documents to change in place (the original is snapshotted) */
  const mod = {};

  if (scope === 'exams') {
    del.Exam = { user };
    del.Session = { user }; // generated study sessions and the plan are built from the exams
    del.Plan = { user };
    del.Notification = { user };
    const examIds = await Exam.find({ user }).distinct('_id');
    mod.TestAttempt = { filter: { user, exam: { $in: examIds } }, update: { $set: { exam: null } } };
  } else {
    if (scope === 'everything') {
      del.Subject = { user };
      del.Exam = { user };
      del.Session = { user };
      del.Plan = { user };
      del.StudyLog = { user };
      del.QuestionLog = { user };
    } else if (scope === 'subject') {
      del.Subject = { user, _id: { $in: subjectIds } };
      del.Exam = { user, subject: { $in: subjectIds } };
      del.Session = { user, subject: { $in: subjectIds } };
      del.StudyLog = { user, topic: { $in: topicIds } };
      del.QuestionLog = { user, topic: { $in: topicIds } };
    } else {
      // syllabus
      del.Session = { user, subject: { $in: subjectIds } };
      del.StudyLog = { user, topic: { $in: topicIds } };
      del.QuestionLog = { user, topic: { $in: topicIds } };
    }
    del.Unit = { user, subject: { $in: subjectIds } };
    del.Topic = { user, subject: { $in: subjectIds } };
    del.Notification = { user }; // reminders are rebuilt from what is left

    // At-risk entries of a kept plan that point at removed subjects.
    if (scope !== 'everything') {
      mod.Plan = {
        filter: { user, 'atRiskReport.subjectId': { $in: subjectIdStrings } },
        update: { $pull: { atRiskReport: { subjectId: { $in: subjectIdStrings } } } },
      };
    }

    // Notes and Library items stay, but lose their link to removed subjects/topics.
    if (scope !== 'syllabus') {
      mod.Note = { filter: { user, subject: { $in: subjectIds } }, update: { $set: { subject: null, topic: null } } };
      mod.LibraryItem = { filter: { user, subject: { $in: subjectIds } }, update: { $set: { subject: null } } };
    } else {
      mod.Note = { filter: { user, topic: { $in: topicIds } }, update: { $set: { topic: null } } };
    }

    // Flashcards and mock-test history: kept unless the student opts in to deleting them.
    if (includeLearning) {
      del.Flashcard = { user, topic: { $in: topicIds } };
      del.TestAttempt = { user, subject: { $in: subjectIds } };
    } else {
      mod.Flashcard = { filter: { user, topic: { $in: topicIds } }, update: { $set: { topic: null } } };
      if (scope !== 'syllabus') {
        mod.TestAttempt = { filter: { user, subject: { $in: subjectIds } }, update: { $set: { subject: null, exam: null } } };
      }
    }
    // Test attempts keep per-topic breakdowns; drop entries for topics that no longer exist.
    if (!includeLearning && topicIds.length) {
      mod.TestAttemptTopics = {
        model: 'TestAttempt',
        filter: { user, 'topicBreakdown.topic': { $in: topicIds } },
        update: { $pull: { topicBreakdown: { topic: { $in: topicIds } } } },
      };
    }
    if (scope !== 'syllabus') {
      const examIds = await Exam.find(del.Exam).distinct('_id');
      mod.TestAttemptExam = { model: 'TestAttempt', filter: { user, exam: { $in: examIds } }, update: { $set: { exam: null } } };
    }
  }

  // Counts for the confirmation dialog.
  const counts = {};
  const countOf = async (name, filter) => MODELS[name].countDocuments(filter);
  for (const name of Object.keys(del)) counts[name] = await countOf(name, del[name]);
  const kept = {
    flashcards: includeLearning ? 0 : await Flashcard.countDocuments({ user, ...(scope === 'exams' ? {} : { topic: { $in: topicIds } }) }),
    tests: includeLearning ? 0 : await TestAttempt.countDocuments(scope === 'syllabus' || scope === 'exams' ? { user } : { user, subject: { $in: subjectIds } }),
    notes: await Note.countDocuments({ user }),
    libraryItems: await LibraryItem.countDocuments({ user }),
  };
  const summary = {
    subjects: counts.Subject || 0,
    exams: counts.Exam || 0,
    units: counts.Unit || 0,
    topics: counts.Topic || 0,
    sessions: counts.Session || 0,
    studyLogs: counts.StudyLog || 0,
    practiceLogs: counts.QuestionLog || 0,
    notifications: counts.Notification || 0,
    plans: counts.Plan || 0,
    flashcards: includeLearning ? counts.Flashcard || 0 : 0,
    tests: includeLearning ? counts.TestAttempt || 0 : 0,
  };
  return { del, mod, counts: summary, kept, subjectIds, topicIds };
}

async function previewReset(userId, params) {
  const spec = await buildSpec(userId, params);
  return { counts: spec.counts, kept: spec.kept };
}

/** JSON backup of everything the reset would delete or change. */
async function exportBackup(userId, params) {
  const spec = await buildSpec(userId, params);
  const out = { app: 'StepPrep', kind: 'reset-backup', scope: params.scope, exportedAt: new Date().toISOString(), counts: spec.counts, data: {} };
  for (const name of Object.keys(spec.del)) out.data[name] = await MODELS[name].find(spec.del[name]).lean();
  return out;
}

async function supportsTransactions() {
  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    return Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    return false;
  }
}

function modelOf(key, entry) {
  return MODELS[entry.model || key];
}

async function restoreSnapshot(snapshot) {
  for (const [name, docs] of Object.entries(snapshot.deleted || {})) {
    if (!docs.length) continue;
    try {
      await MODELS[name].collection.insertMany(docs, { ordered: false });
    } catch (err) {
      if (err.code !== 11000 && !err.writeErrors) throw err; // duplicates mean it was already restored
    }
  }
  for (const [name, docs] of Object.entries(snapshot.modified || {})) {
    if (!docs.length) continue;
    await MODELS[name].collection.bulkWrite(docs.map((d) => ({ replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } })));
  }
}

async function applyReset(userId, params) {
  const spec = await buildSpec(userId, params);
  const user = oid(userId);

  // 1. Snapshot (soft delete).
  const snapshot = { deleted: {}, modified: {} };
  let total = 0;
  for (const name of Object.keys(spec.del)) {
    snapshot.deleted[name] = await MODELS[name].find(spec.del[name]).lean();
    total += snapshot.deleted[name].length;
  }
  for (const [key, entry] of Object.entries(spec.mod)) {
    if (entry.onlyIfDeleting && !spec.del[entry.onlyIfDeleting]) continue;
    const Model = modelOf(key, entry);
    const name = entry.model || key;
    const docs = await Model.find(entry.filter).lean();
    snapshot.modified[name] = [...(snapshot.modified[name] || []), ...docs.filter((d) => !(snapshot.modified[name] || []).some((x) => String(x._id) === String(d._id)))];
    total += docs.length;
  }
  if (total > MAX_SNAPSHOT_DOCS) throw new ApiError(413, 'That is too much data to reset in one go. Reset a subject at a time.', null, 'RESET_TOO_LARGE');

  const now = Date.now();
  const batch = await ResetBatch.collection.insertOne({
    user,
    scope: params.scope,
    status: 'pending',
    counts: spec.counts,
    snapshot,
    purgeAt: new Date(now + KEEP_MS),
    createdAt: new Date(now),
    updatedAt: new Date(now),
  });
  const batchId = batch.insertedId;

  // 2. Apply, in one transaction when the database supports it.
  const apply = async (session) => {
    const opts = session ? { session } : {};
    for (const [key, entry] of Object.entries(spec.mod)) {
      if (entry.onlyIfDeleting && !spec.del[entry.onlyIfDeleting]) continue;
      await modelOf(key, entry).updateMany(entry.filter, entry.update, opts);
    }
    for (const name of Object.keys(spec.del)) {
      await MODELS[name].deleteMany(spec.del[name], opts);
    }
  };
  try {
    if (await supportsTransactions()) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(() => apply(session));
      } finally {
        await session.endSession();
      }
    } else {
      await apply(null);
    }
  } catch (err) {
    // All or nothing: put everything back and report the failure.
    try {
      await restoreSnapshot(snapshot);
    } finally {
      await ResetBatch.collection.updateOne({ _id: batchId }, { $set: { status: 'failed', snapshot: {} } });
    }
    throw new ApiError(500, 'The reset could not be completed, so nothing was changed.', null, 'RESET_FAILED');
  }
  await ResetBatch.collection.updateOne({ _id: batchId }, { $set: { status: 'applied', updatedAt: new Date() } });
  return { batchId: String(batchId), counts: spec.counts, kept: spec.kept, undoUntil: new Date(now + 15000).toISOString() };
}

async function undoReset(userId, batchId) {
  if (!mongoose.Types.ObjectId.isValid(batchId)) throw new ApiError(400, 'Invalid reset id', null, 'INVALID_ID');
  const batch = await ResetBatch.collection.findOne({ _id: oid(batchId), user: oid(userId) });
  if (!batch || batch.status !== 'applied') throw new ApiError(404, 'There is nothing to undo.', null, 'NOT_FOUND');
  if (Date.now() - new Date(batch.createdAt).getTime() > UNDO_WINDOW_MS) {
    throw new ApiError(410, 'The undo window has passed.', null, 'UNDO_EXPIRED');
  }
  await restoreSnapshot(batch.snapshot);
  await ResetBatch.collection.updateOne({ _id: batch._id }, { $set: { status: 'undone', snapshot: {}, updatedAt: new Date() } });
  return { restored: batch.counts };
}

/** Drop batches whose undo window is over (the TTL index does the same lazily; this keeps it prompt). */
async function purgeExpiredBatches() {
  const res = await ResetBatch.collection.deleteMany({ purgeAt: { $lt: new Date() } });
  return res.deletedCount;
}

let purgeTimer = null;
function startPurgeJob() {
  if (purgeTimer) return;
  purgeTimer = setInterval(() => purgeExpiredBatches().catch(() => {}), 30000);
  purgeTimer.unref?.();
}

module.exports = { previewReset, exportBackup, applyReset, undoReset, purgeExpiredBatches, startPurgeJob };
