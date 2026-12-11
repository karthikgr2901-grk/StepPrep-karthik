const { z } = require('zod');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Password is required to delete your account'),
});

const availabilitySchema = z.object({
  mon: z.number().min(0).max(16),
  tue: z.number().min(0).max(16),
  wed: z.number().min(0).max(16),
  thu: z.number().min(0).max(16),
  fri: z.number().min(0).max(16),
  sat: z.number().min(0).max(16),
  sun: z.number().min(0).max(16),
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  gradeOrCourse: z.string().trim().max(120).optional(),
  goal: z.string().trim().max(240).optional(),
  availability: availabilitySchema.optional(),
  blackoutDates: z
    .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'))
    .optional(),
  sessionLength: z.number().int().min(15).max(180).optional(),
  breakLength: z.number().int().min(5).max(60).optional(),
  preferredTime: z.enum(['morning', 'afternoon', 'evening', 'night']).optional(),
  theme: z.enum(['light', 'dark']).optional(),
  density: z.enum(['comfortable', 'compact']).optional(),
  notificationPrefs: z
    .object({
      dailySessions: z.boolean().optional(),
      missedSessions: z.boolean().optional(),
      examReminders: z.boolean().optional(),
      emailReminders: z.boolean().optional(),
    })
    .optional(),
  aiApps: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40),
        name: z.string().trim().min(1).max(40),
        url: z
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
          }, 'Enter a valid http(s) address'),
        builtIn: z.boolean().optional(),
      })
    )
    .max(20)
    .optional(),
  slogansEnabled: z.boolean().optional(),
  onboardingCompleted: z.boolean().optional(),
});

module.exports = {
  registerSchema,
  loginSchema,
  changePasswordSchema,
  deleteAccountSchema,
  updateProfileSchema,
};
