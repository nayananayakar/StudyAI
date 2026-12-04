const { z } = require('zod');

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().email('Please provide a valid email address').max(191),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .max(128, 'Password must be under 128 characters'),
  academicLevel: z.string().trim().max(80).optional(),
  institution: z.string().trim().max(160).nullable().optional(),
  branch: z.string().trim().max(120).nullable().optional(),
  semester: z.string().trim().max(60).nullable().optional(),
  targetExam: z.string().trim().max(160).nullable().optional(),
  dailyStudyGoalHours: z.coerce.number().min(0.5).max(16).optional()
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required')
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  academicLevel: z.string().trim().max(80).optional(),
  institution: z.string().trim().max(160).nullable().optional(),
  branch: z.string().trim().max(120).nullable().optional(),
  semester: z.string().trim().max(60).nullable().optional(),
  targetExam: z.string().trim().max(160).nullable().optional(),
  dailyStudyGoalHours: z.coerce.number().min(0.5).max(16).optional(),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Invalid hex color').optional(),
  preferences: z.record(z.any()).nullable().optional()
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128)
});

module.exports = {
  registerSchema,
  loginSchema,
  updateProfileSchema,
  changePasswordSchema
};
