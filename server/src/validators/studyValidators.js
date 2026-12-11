const { z } = require('zod');
const mongoose = require('mongoose');

const objectIdString = z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), {
  message: 'Invalid identifier',
});

const createNoteSchema = z.object({
  subject: objectIdString,
  topic: objectIdString.nullable().optional(),
  title: z.string().trim().min(1, 'Note title is required').max(180),
  bodyMarkdown: z.string().max(50000).default(''),
  tags: z.array(z.string().trim().min(1).max(40)).optional().default([]),
  pinned: z.boolean().optional().default(false),
});

const updateNoteSchema = createNoteSchema.partial();

const createFlashcardSchema = z.object({
  topic: objectIdString,
  front: z.string().trim().min(1, 'Front text is required').max(1000),
  back: z.string().trim().min(1, 'Back text is required').max(2000),
});

const updateFlashcardSchema = z.object({
  topic: objectIdString.optional(),
  front: z.string().trim().min(1).max(1000).optional(),
  back: z.string().trim().min(1).max(2000).optional(),
});

const reviewFlashcardSchema = z.object({
  quality: z.coerce.number().int().min(1).max(4), // 1=Again, 2=Hard, 3=Good, 4=Easy
});

const extraRevisionSchema = z.object({
  topicIds: z.array(objectIdString).min(1),
});

module.exports = {
  createNoteSchema,
  updateNoteSchema,
  createFlashcardSchema,
  updateFlashcardSchema,
  reviewFlashcardSchema,
  extraRevisionSchema,
};
