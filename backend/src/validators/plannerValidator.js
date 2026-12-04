const { z } = require('zod');

const createPlanSchema = z.object({
  title: z.string().trim().min(2).max(200),
  courseId: z.coerce.number().int().positive().nullable().optional(),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Exam date must be YYYY-MM-DD'),
  dailyStudyHours: z.coerce.number().min(0.5).max(14).default(2),
  preferredStartTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional().default('18:00:00')
});

const createTaskSchema = z.object({
  planId: z.coerce.number().int().positive(),
  courseId: z.coerce.number().int().positive().nullable().optional(),
  topicId: z.coerce.number().int().positive().nullable().optional(),
  title: z.string().trim().min(2).max(220),
  taskType: z.enum(['study', 'revision', 'quiz', 'flashcards', 'practice']).optional().default('study'),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional().default('18:00:00'),
  durationMinutes: z.coerce.number().int().min(15).max(360).optional().default(60),
  reminderEnabled: z.boolean().optional().default(true),
  notes: z.string().trim().max(1000).nullable().optional()
});

const updateTaskSchema = z.object({
  status: z.enum(['pending', 'completed', 'skipped']).optional(),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  durationMinutes: z.coerce.number().int().min(15).max(360).optional(),
  reminderEnabled: z.boolean().optional(),
  notes: z.string().trim().max(1000).nullable().optional()
});

module.exports = {
  createPlanSchema,
  createTaskSchema,
  updateTaskSchema
};
