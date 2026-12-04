const { z } = require('zod');

const generateQuizSchema = z.object({
  title: z.string().trim().max(220).optional(),
  courseId: z.coerce.number().int().positive().nullable().optional(),
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  topicId: z.coerce.number().int().positive().nullable().optional(),
  documentIds: z.array(z.coerce.number().int().positive()).max(10).optional().default([]),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional().default('medium'),
  questionCount: z.coerce.number().int().min(1).max(20).optional().default(5),
  customPrompt: z.string().trim().max(2000).optional().default('')
});

const submitQuizAttemptSchema = z.object({
  answers: z.array(
    z.object({
      questionId: z.coerce.number().int().positive(),
      selectedOptionIndex: z.coerce.number().int().min(0).max(3)
    })
  ).min(1, 'Please answer at least one question.'),
  durationSeconds: z.coerce.number().int().min(0).max(18000).optional().default(0)
});

module.exports = {
  generateQuizSchema,
  submitQuizAttemptSchema
};
