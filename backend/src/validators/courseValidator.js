const { z } = require('zod');

const createCourseSchema = z.object({
  title: z.string().trim().min(2, 'Course title is required').max(180),
  code: z.string().trim().max(40).nullable().optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  term: z.string().trim().max(60).nullable().optional(),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Exam date must be YYYY-MM-DD').nullable().optional(),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  status: z.enum(['active', 'completed', 'archived']).optional()
});

const updateCourseSchema = createCourseSchema.partial();

const createSubjectSchema = z.object({
  title: z.string().trim().min(2, 'Subject title is required').max(180),
  code: z.string().trim().max(40).nullable().optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).optional()
});

const updateSubjectSchema = createSubjectSchema.partial();

const reviewedTopicSchema = z.object({
  title: z.string().trim().min(1).max(220),
  description: z.string().trim().max(1500).nullable().optional(),
  priority: z.enum(['low', 'medium', 'high']).optional().default('medium'),
  estimatedHours: z.coerce.number().min(0.25).max(40).optional().default(1.5)
});

const reviewedModuleSchema = z.object({
  moduleNumber: z.coerce.number().int().min(1).optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).nullable().optional(),
  topics: z.array(reviewedTopicSchema).optional().default([])
});

const extractSyllabusSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  documentId: z.coerce.number().int().positive().nullable().optional(),
  syllabusText: z.string().trim().max(40000).optional(),
  useAi: z.boolean().optional().default(true),
  saveToCourse: z.boolean().optional().default(true),
  modules: z.array(reviewedModuleSchema).optional()
});

const createModuleSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(1000).nullable().optional(),
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  moduleNumber: z.coerce.number().int().min(1).optional()
});

const updateModuleSchema = createModuleSchema.partial();

const createTopicSchema = z.object({
  title: z.string().trim().min(2).max(220),
  description: z.string().trim().max(1500).nullable().optional(),
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  moduleId: z.coerce.number().int().positive().nullable().optional(),
  status: z.enum(['pending', 'in_progress', 'completed', 'needs_revision']).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  estimatedHours: z.coerce.number().min(0.25).max(40).optional()
});

const updateTopicSchema = createTopicSchema.partial();

module.exports = {
  createCourseSchema,
  updateCourseSchema,
  createSubjectSchema,
  updateSubjectSchema,
  extractSyllabusSchema,
  createModuleSchema,
  updateModuleSchema,
  createTopicSchema,
  updateTopicSchema
};
