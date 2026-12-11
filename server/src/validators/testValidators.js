const { z } = require('zod');
const mongoose = require('mongoose');

const objectIdString = z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), {
  message: 'Invalid identifier',
});

const breakdownSchema = z.object({
  topic: objectIdString,
  correct: z.coerce.number().int().min(0).default(0),
  incorrect: z.coerce.number().int().min(0).default(0),
  marks: z.coerce.number().min(0).default(0),
});

const createTestSchema = z
  .object({
    subject: objectIdString,
    exam: objectIdString.nullable().optional(),
    title: z.string().trim().max(140).optional().default(''),
    kind: z.enum(['mock', 'class', 'final']).default('mock'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
    marksObtained: z.coerce.number().min(0),
    totalMarks: z.coerce.number().min(1),
    durationMin: z.coerce.number().int().min(5).max(600).default(60),
    topicBreakdown: z.array(breakdownSchema).optional().default([]),
    remarks: z.string().trim().max(1000).optional().default(''),
  })
  .refine((d) => d.marksObtained <= d.totalMarks, {
    message: 'Marks obtained cannot exceed total marks',
    path: ['marksObtained'],
  });

const updateTestSchema = z.object({
  subject: objectIdString.optional(),
  exam: objectIdString.nullable().optional(),
  title: z.string().trim().max(140).optional(),
  kind: z.enum(['mock', 'class', 'final']).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  marksObtained: z.coerce.number().min(0).optional(),
  totalMarks: z.coerce.number().min(1).optional(),
  durationMin: z.coerce.number().int().min(5).max(600).optional(),
  topicBreakdown: z.array(breakdownSchema).optional(),
  remarks: z.string().trim().max(1000).optional(),
});

const createQuestionLogSchema = z
  .object({
    topic: objectIdString,
    source: z.string().trim().min(1, 'Source is required').max(160),
    attempted: z.coerce.number().int().min(1, 'Attempted count must be at least 1'),
    correct: z.coerce.number().int().min(0),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  })
  .refine((d) => d.correct <= d.attempted, {
    message: 'Correct count cannot exceed attempted count',
    path: ['correct'],
  });

const updateQuestionLogSchema = z.object({
  topic: objectIdString.optional(),
  source: z.string().trim().min(1).max(160).optional(),
  attempted: z.coerce.number().int().min(1).optional(),
  correct: z.coerce.number().int().min(0).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

module.exports = {
  createTestSchema,
  updateTestSchema,
  createQuestionLogSchema,
  updateQuestionLogSchema,
};
