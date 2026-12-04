const ApiError = require('../utils/ApiError');
const flashcardModel = require('../models/flashcardModel');
const courseModel = require('../models/courseModel');
const documentModel = require('../models/documentModel');
const ragService = require('./ragService');
const { generateFlashcards } = require('./gemini/flashcardGenService');

async function generateAndSaveFlashcards(userId, payload) {
  let courseTitle = null;
  let subjectTitle = null;
  let topicTitle = null;

  if (payload.courseId) {
    const course = await courseModel.findCourseByIdForUser(payload.courseId, userId);
    if (!course) throw new ApiError(404, 'Course not found.', 'COURSE_NOT_FOUND');
    courseTitle = course.title;
  }
  if (payload.topicId) {
    const topic = await courseModel.findTopicByIdForUser(payload.topicId, userId);
    if (!topic) throw new ApiError(404, 'Topic not found.', 'TOPIC_NOT_FOUND');
    topicTitle = topic.title;
    if (!courseTitle) courseTitle = topic.course_title;
    if (!subjectTitle) subjectTitle = topic.subject_title;
  }

  const docIds = Array.isArray(payload.documentIds) ? payload.documentIds : [];
  for (const id of docIds) {
    const doc = await documentModel.findByIdForUser(id, userId);
    if (!doc) throw new ApiError(404, `Document #${id} not found.`, 'DOCUMENT_NOT_FOUND');
  }

  const rag = await ragService.retrieveGroundingContext({
    userId,
    documentIds: docIds,
    queryText: [topicTitle, payload.customPrompt, courseTitle].filter(Boolean).join(' ')
  });

  if (!rag.contextText && !topicTitle && !payload.customPrompt) {
    throw new ApiError(400, 'Select a document, topic, or custom prompt to generate flashcards.', 'CONTEXT_REQUIRED');
  }

  const aiResult = await generateFlashcards({
    userId,
    contextMeta: { courseTitle, subjectTitle, topicTitle },
    ragContext: rag.contextText,
    cardCount: payload.cardCount,
    userFocus: payload.customPrompt
  });

  const saved = await flashcardModel.createFlashcardsBulk(
    userId,
    {
      courseId: payload.courseId,
      subjectId: payload.subjectId,
      topicId: payload.topicId,
      documentId: docIds[0] || null,
      deckName: payload.deckName || aiResult.deckName
    },
    aiResult.cards
  );

  return saved;
}

module.exports = {
  generateAndSaveFlashcards
};
