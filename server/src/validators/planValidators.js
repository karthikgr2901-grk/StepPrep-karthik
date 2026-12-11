const { z } = require('zod');

const generatePlanSchema = z.object({
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format')
    .optional(),
});

const sessionsQuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});

const patchSessionSchema = z.object({
  status: z.enum(['planned', 'done', 'missed', 'skipped']).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  locked: z.boolean().optional(),
  notes: z.string().max(2000).optional(),
  actualMinutes: z.coerce.number().min(0).max(600).optional(),
});

const completeSessionSchema = z.object({
  actualMinutes: z.coerce.number().min(1).max(600).optional(),
  confidence: z.coerce.number().int().min(1).max(5).optional(),
  notes: z.string().max(2000).optional(),
  outcome: z.enum(['done', 'need_more_time']).default('done'),
});

module.exports = {
  generatePlanSchema,
  sessionsQuerySchema,
  patchSessionSchema,
  completeSessionSchema,
};
