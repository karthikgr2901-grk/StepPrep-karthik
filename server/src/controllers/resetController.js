const { z } = require('zod');
const mongoose = require('mongoose');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/apiResponse');
const reset = require('../services/resetService');

const objectId = z.string().refine((v) => mongoose.Types.ObjectId.isValid(v), 'Invalid identifier');
const bool = z.preprocess((v) => v === true || v === 'true' || v === '1' || v === 1, z.boolean());

const paramsSchema = z
  .object({
    scope: z.enum(['exams', 'syllabus', 'subject', 'everything']),
    subjectId: objectId.optional(),
    includeLearning: bool.optional().default(false),
  })
  .refine((p) => p.scope !== 'subject' || p.subjectId, { message: 'Choose a subject', path: ['subjectId'] });

function parse(source) {
  const parsed = paramsSchema.safeParse(source);
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message || 'Invalid request', null, 'VALIDATION_ERROR');
  return parsed.data;
}

async function preview(req, res, next) {
  try {
    return sendSuccess(res, await reset.previewReset(req.userId, parse(req.query)));
  } catch (err) {
    return next(err);
  }
}

async function backup(req, res, next) {
  try {
    const data = await reset.exportBackup(req.userId, parse(req.query));
    res.setHeader('Content-Disposition', `attachment; filename="stepprep-backup-${new Date().toISOString().slice(0, 10)}.json"`);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
}

async function apply(req, res, next) {
  try {
    const params = parse(req.body);
    // The student has to confirm in the dialog; the server enforces the typed word for the full reset.
    if (params.scope === 'everything' && String(req.body.confirm || '').trim() !== 'RESET') {
      throw new ApiError(400, 'Type RESET to confirm.', null, 'CONFIRM_REQUIRED');
    }
    if (params.scope !== 'everything' && req.body.confirm !== true) {
      throw new ApiError(400, 'Please confirm before deleting.', null, 'CONFIRM_REQUIRED');
    }
    return sendSuccess(res, await reset.applyReset(req.userId, params));
  } catch (err) {
    return next(err);
  }
}

async function undo(req, res, next) {
  try {
    return sendSuccess(res, await reset.undoReset(req.userId, String(req.body?.batchId || '')));
  } catch (err) {
    return next(err);
  }
}

module.exports = { preview, backup, apply, undo };
