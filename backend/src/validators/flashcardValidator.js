const { z } = require('zod');

const createFlashcardSchema = z.object({
  courseId: z.coerce.number().int().positive().nullable().optional(),
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  topicId: z.coerce.number().int().positive().nullable().optional(),
  deckName: z.string().trim().min(1).max(180).optional().default('General Deck'),
  frontText: z.string().trim().min(1).max(2000),
  backText: z.string().trim().min(1).max(4000),
  hintText: z.string().trim().max(255).nullable().optional()
});

const generateFlashcardsSchema = z.object({
  deckName: z.string().trim().max(180).optional(),
  courseId: z.coerce.number().int().positive().nullable().optional(),
  subjectId: z.coerce.number().int().positive().nullable().optional(),
  topicId: z.coerce.number().int().positive().nullable().optional(),
  documentIds: z.array(z.coerce.number().int().positive()).max(10).optional().default([]),
  cardCount: z.coerce.number().int().min(2).max(25).optional().default(8),
  customPrompt: z.string().trim().max(2000).optional().default('')
});

const reviewFlashcardSchema = z.object({
  rating: z.enum(['easy', 'difficult'])
});

module.exports = {
  createFlashcardSchema,
  generateFlashcardsSchema,
  reviewFlashcardSchema
};
