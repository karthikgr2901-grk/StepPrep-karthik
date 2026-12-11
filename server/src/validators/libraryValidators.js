const { z } = require('zod');
const { LIBRARY_TYPES } = require('../models/LibraryItem');

const httpUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((value) => {
    try {
      const u = new URL(value);
      return u.protocol === 'http:' || u.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Enter a valid http(s) link');

const tagList = z.union([z.array(z.string().trim().max(40)).max(12), z.string().max(400)]);

const addLinkSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(180),
  url: httpUrl,
  subject: z.string().optional().nullable(),
  tags: tagList.optional(),
  type: z.enum(LIBRARY_TYPES).optional(),
});

const updateItemSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  tags: tagList.optional(),
  subject: z.string().nullable().optional(),
  pinned: z.boolean().optional(),
  type: z.enum(LIBRARY_TYPES).optional(),
});

module.exports = { addLinkSchema, updateItemSchema };
