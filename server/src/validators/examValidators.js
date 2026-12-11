const { z } = require('zod');
const mongoose = require('mongoose');
const { COLOR_TAGS } = require('../models/Subject');

const objectIdString = z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), {
  message: 'Invalid identifier',
});

const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

const createSubjectSchema = z.object({
  name: z.string().trim().min(1, 'Subject name is required').max(100),
  code: z.string().trim().max(20).optional().default(''),
  colorTag: z.enum(COLOR_TAGS).optional().default('teal'),
  order: z.number().int().min(0).optional(),
});

const updateSubjectSchema = createSubjectSchema.partial();

const checklistItemSchema = z.object({
  text: z.string().trim().min(1, 'Checklist item cannot be empty').max(200),
  done: z.boolean().default(false),
});

const createExamSchema = z
  .object({
    subject: objectIdString,
    title: z.string().trim().min(1, 'Exam title is required').max(140),
    type: z.enum(['unit test', 'midterm', 'final', 'entrance']).default('midterm'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
    startTime: z
      .string()
      .regex(/^\d{2}:\d{2}$/, 'Use HH:MM time format')
      .default('09:00'),
    durationMin: z.coerce.number().int().min(15).max(600).default(180),
    maxMarks: z.coerce.number().min(1).max(1000).default(100),
    targetMarks: z.coerce.number().min(0).max(1000).default(80),
    revisionDays: z.coerce.number().int().min(1).max(30).nullable().optional(),
    checklist: z.array(checklistItemSchema).optional(),
    confirmPastDate: z.boolean().optional(),
  })
  .refine((data) => data.targetMarks <= data.maxMarks, {
    message: 'Target marks cannot exceed maximum marks',
    path: ['targetMarks'],
  });

const updateExamSchema = z
  .object({
    subject: objectIdString.optional(),
    title: z.string().trim().min(1).max(140).optional(),
    type: z.enum(['unit test', 'midterm', 'final', 'entrance']).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    durationMin: z.coerce.number().int().min(15).max(600).optional(),
    maxMarks: z.coerce.number().min(1).max(1000).optional(),
    targetMarks: z.coerce.number().min(0).max(1000).optional(),
    revisionDays: z.coerce.number().int().min(1).max(30).nullable().optional(),
    checklist: z.array(checklistItemSchema).optional(),
    confirmPastDate: z.boolean().optional(),
  });

module.exports = {
  paginationQuerySchema,
  createSubjectSchema,
  updateSubjectSchema,
  createExamSchema,
  updateExamSchema,
};
