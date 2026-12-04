const { z } = require('zod');

const updateMaterialSchema = z.object({
  title: z.string().trim().min(1).max(220).optional(),
  contentMarkdown: z.string().min(1).max(200000).optional(),
  courseId: z.coerce.number().int().positive().nullable().optional(),
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  moduleId: z.coerce.number().int().positive().nullable().optional(),
  topicId: z.coerce.number().int().positive().nullable().optional(),
  isSavedToLibrary: z.boolean().optional()
});

module.exports = { updateMaterialSchema };
