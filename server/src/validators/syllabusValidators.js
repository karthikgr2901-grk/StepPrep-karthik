const { z } = require('zod');
const mongoose = require('mongoose');

const objectIdString = z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), {
  message: 'Invalid identifier',
});

const createUnitSchema = z.object({
  subject: objectIdString,
  title: z.string().trim().min(1, 'Unit title is required').max(160),
  order: z.coerce.number().int().min(0).optional(),
});

const updateUnitSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  order: z.coerce.number().int().min(0).optional(),
});

const createTopicSchema = z.object({
  subject: objectIdString,
  unit: objectIdString,
  title: z.string().trim().min(1, 'Topic title is required').max(200),
  estimatedHours: z.coerce.number().min(0.25).max(100).default(2),
  difficulty: z.coerce.number().int().min(1).max(5).default(3),
  weightage: z.coerce.number().min(0).max(1000).default(10),
  importance: z.enum(['must-know', 'should-know', 'nice-to-know']).default('should-know'),
  status: z.enum(['not_started', 'in_progress', 'studied', 'revised']).default('not_started'),
  confidence: z.coerce.number().int().min(1).max(5).default(3),
  prerequisites: z.array(objectIdString).optional().default([]),
  order: z.coerce.number().int().min(0).optional(),
});

const updateTopicSchema = z.object({
  unit: objectIdString.optional(),
  title: z.string().trim().min(1).max(200).optional(),
  estimatedHours: z.coerce.number().min(0.25).max(100).optional(),
  difficulty: z.coerce.number().int().min(1).max(5).optional(),
  weightage: z.coerce.number().min(0).max(1000).optional(),
  importance: z.enum(['must-know', 'should-know', 'nice-to-know']).optional(),
  status: z.enum(['not_started', 'in_progress', 'studied', 'revised']).optional(),
  confidence: z.coerce.number().int().min(1).max(5).optional(),
  order: z.coerce.number().int().min(0).optional(),
});

const bulkStatusSchema = z.object({
  topicIds: z.array(objectIdString).min(1, 'Select at least one topic'),
  status: z.enum(['not_started', 'in_progress', 'studied', 'revised']),
  confidence: z.coerce.number().int().min(1).max(5).optional(),
});

const prerequisitesSchema = z.object({
  prerequisites: z.array(objectIdString),
});

const confirmSyllabusSchema = z.object({
  subject: objectIdString,
  units: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(160),
        topics: z.array(
          z.object({
            title: z.string().trim().min(1).max(200),
            estimatedHours: z.coerce.number().min(0.25).max(100).default(2),
            difficulty: z.coerce.number().int().min(1).max(5).default(3),
            weightage: z.coerce.number().min(0).max(1000).default(10),
            importance: z.enum(['must-know', 'should-know', 'nice-to-know']).default('should-know'),
          })
        ),
      })
    )
    .min(1, 'Provide at least one unit'),
});

module.exports = {
  createUnitSchema,
  updateUnitSchema,
  createTopicSchema,
  updateTopicSchema,
  bulkStatusSchema,
  prerequisitesSchema,
  confirmSyllabusSchema,
};
