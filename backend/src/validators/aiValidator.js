const { z } = require('zod');

const AI_TOOL_TYPES = [
  'document_analysis',
  'short_summary',
  'detailed_summary',
  'revision_notes',
  'important_topics',
  'important_qa',
  'two_mark',
  'five_mark',
  'ten_mark',
  'mcq',
  'numerical_solution',
  'step_by_step_derivations',
  'flashcards'
];

const generateAiSchema = z.object({
  toolType: z.enum(AI_TOOL_TYPES),
  title: z.string().trim().max(220).optional(),
  courseId: z.coerce.number().int().positive().nullable().optional(),
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  moduleId: z.coerce.number().int().positive().nullable().optional(),
  topicId: z.coerce.number().int().positive().nullable().optional(),
  documentIds: z.array(z.coerce.number().int().positive()).max(10).optional().default([]),
  customPrompt: z.string().trim().max(5000).optional().default(''),
  questionCount: z.coerce.number().int().min(1).max(20).optional().default(5),
  cardCount: z.coerce.number().int().min(2).max(25).optional().default(8),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional().default('medium'),
  saveToLibrary: z.boolean().optional().default(true)
});

module.exports = {
  AI_TOOL_TYPES,
  generateAiSchema
};
