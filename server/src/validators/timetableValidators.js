const { z } = require('zod');
const mongoose = require('mongoose');

const objectId = z.string().refine((v) => mongoose.Types.ObjectId.isValid(v), 'Invalid identifier');

const rowSchema = z
  .object({
    subjectId: objectId.optional(),
    newSubject: z
      .object({
        name: z.string().trim().min(1, 'Subject is required').max(100),
        code: z.string().trim().max(20).optional().default(''),
      })
      .optional(),
    title: z.string().trim().min(1).max(140).optional(),
    type: z.enum(['unit test', 'midterm', 'final', 'entrance']).default('final'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date'),
    startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use a valid time').default('09:00'),
    durationMin: z.coerce.number().int().min(15).max(600).default(180),
    maxMarks: z.coerce.number().min(1).max(1000).default(100),
    targetMarks: z.coerce.number().min(0).max(1000).default(80),
  })
  .refine((r) => r.subjectId || r.newSubject, { message: 'Subject is required', path: ['subject'] });

const importSchema = z.object({
  rows: z.array(rowSchema).min(1, 'Select at least one exam').max(200),
  fileIds: z.array(objectId).max(10).optional().default([]),
});

const undoSchema = z.object({
  examIds: z.array(objectId).max(200),
  subjectIds: z.array(objectId).max(200).optional().default([]),
});

module.exports = { importSchema, undoSchema };
