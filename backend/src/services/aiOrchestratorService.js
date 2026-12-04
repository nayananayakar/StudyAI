const ApiError = require('../utils/ApiError');
const courseModel = require('../models/courseModel');
const documentModel = require('../models/documentModel');
const materialModel = require('../models/materialModel');
const quizModel = require('../models/quizModel');
const flashcardModel = require('../models/flashcardModel');
const ragService = require('./ragService');
const { analyzeDocument } = require('./gemini/documentAnalysisService');
const { generateSummary } = require('./gemini/summarizationService');
const { generateRevisionNotes } = require('./gemini/revisionNotesService');
const { generateQuestions } = require('./gemini/questionGenService');
const { generateMcqs } = require('./gemini/mcqGenService');
const { generateFlashcards } = require('./gemini/flashcardGenService');
const { solveNumerical, solveDerivation } = require('./gemini/numericalSolverService');

const TOOL_TITLES = {
  document_analysis: 'Document Analysis',
  short_summary: 'Short Summary',
  detailed_summary: 'Detailed Summary',
  revision_notes: 'Revision Notes',
  important_topics: 'Important Exam Topics',
  important_qa: 'Important Q&A',
  two_mark: '2-Mark Questions & Answers',
  five_mark: '5-Mark Questions & Answers',
  ten_mark: '10-Mark Essay Answers',
  mcq: 'MCQ Practice Set',
  numerical_solution: 'Numerical Solutions',
  step_by_step_derivations: 'Step-by-Step Derivations',
  flashcards: 'Active Recall Flashcards'
};

async function resolveContext(userId, payload) {
  let courseTitle = null;
  let subjectTitle = null;
  let topicTitle = null;
  let syllabusContext = '';

  if (payload.courseId) {
    const course = await courseModel.findCourseByIdForUser(payload.courseId, userId);
    if (!course) throw new ApiError(404, 'Course not found.', 'COURSE_NOT_FOUND');
    courseTitle = course.title;

    const structure = await courseModel.listModulesWithTopics(payload.courseId, userId);
    if (structure.modules.length > 0) {
      syllabusContext = structure.modules
        .map((m) => `Module ${m.module_number}: ${m.title} (${m.topics.map((t) => t.title).join(', ')})`)
        .join('\n');
    }
  }

  if (payload.subjectId) {
    const subject = await courseModel.findSubjectByIdForUser(payload.subjectId, userId);
    if (!subject) throw new ApiError(404, 'Subject not found.', 'SUBJECT_NOT_FOUND');
    subjectTitle = subject.title;
  }

  if (payload.topicId) {
    const topic = await courseModel.findTopicByIdForUser(payload.topicId, userId);
    if (!topic) throw new ApiError(404, 'Topic not found.', 'TOPIC_NOT_FOUND');
    topicTitle = topic.title;
    if (!courseTitle) courseTitle = topic.course_title;
    if (!subjectTitle) subjectTitle = topic.subject_title;
  }

  let docIds = Array.isArray(payload.documentIds) ? [...payload.documentIds] : [];
  if (docIds.length === 0 && payload.topicId) {
    const topicDocs = await documentModel.listByUser(userId, { topicId: payload.topicId, limit: 5 });
    docIds = topicDocs.map((d) => d.id);
  } else if (docIds.length === 0 && payload.courseId) {
    const courseDocs = await documentModel.listByUser(userId, { courseId: payload.courseId, limit: 5 });
    docIds = courseDocs.map((d) => d.id);
  }

  // Verify ownership of explicitly passed document IDs
  for (const id of docIds) {
    const doc = await documentModel.findByIdForUser(id, userId);
    if (!doc) {
      throw new ApiError(404, `Document #${id} was not found.`, 'DOCUMENT_NOT_FOUND');
    }
  }

  const querySeed = [topicTitle, payload.customPrompt, subjectTitle, courseTitle].filter(Boolean).join(' ');
  const rag = await ragService.retrieveGroundingContext({
    userId,
    documentIds: docIds,
    queryText: querySeed
  });

  if (!rag.contextText && !payload.customPrompt && !topicTitle && !syllabusContext) {
    throw new ApiError(
      400,
      'Please select at least one uploaded document, a topic, or enter a custom study prompt.',
      'CONTEXT_REQUIRED'
    );
  }

  return {
    contextMeta: { courseTitle, subjectTitle, topicTitle, syllabusContext },
    rag,
    primaryDocumentId: docIds[0] || null
  };
}

async function generateStudyMaterial(userId, payload) {
  const { contextMeta, rag, primaryDocumentId } = await resolveContext(userId, payload);
  const { toolType, customPrompt } = payload;

  let aiResult;
  let extraPayload = {};

  switch (toolType) {
    case 'document_analysis':
      aiResult = await analyzeDocument({ userId, contextMeta, ragContext: rag.contextText, userFocus: customPrompt });
      break;
    case 'short_summary':
      aiResult = await generateSummary({ userId, mode: 'short', contextMeta, ragContext: rag.contextText, userFocus: customPrompt });
      break;
    case 'detailed_summary':
      aiResult = await generateSummary({ userId, mode: 'detailed', contextMeta, ragContext: rag.contextText, userFocus: customPrompt });
      break;
    case 'revision_notes':
      aiResult = await generateRevisionNotes({ userId, contextMeta, ragContext: rag.contextText, userFocus: customPrompt });
      break;
    case 'important_topics':
    case 'important_qa':
    case 'two_mark':
    case 'five_mark':
    case 'ten_mark':
      aiResult = await generateQuestions({ userId, toolType, contextMeta, ragContext: rag.contextText, userFocus: customPrompt });
      break;
    case 'numerical_solution':
      aiResult = await solveNumerical({ userId, contextMeta, ragContext: rag.contextText, problemStatement: customPrompt });
      break;
    case 'step_by_step_derivations':
      aiResult = await solveDerivation({ userId, contextMeta, ragContext: rag.contextText, topicPrompt: customPrompt });
      break;
    case 'mcq': {
      aiResult = await generateMcqs({
        userId,
        contextMeta,
        ragContext: rag.contextText,
        questionCount: payload.questionCount,
        difficulty: payload.difficulty,
        userFocus: customPrompt
      });
      if (aiResult.questions.length > 0) {
        const quizId = await quizModel.createQuizWithQuestions({
          userId,
          courseId: payload.courseId,
          subjectId: payload.subjectId,
          topicId: payload.topicId,
          documentId: primaryDocumentId,
          title: payload.title || aiResult.quizTitle,
          difficulty: payload.difficulty,
          questions: aiResult.questions,
          sourceReferences: rag.citations
        });
        extraPayload = { createdQuizId: quizId, questions: aiResult.questions };
      }
      break;
    }
    case 'flashcards': {
      aiResult = await generateFlashcards({
        userId,
        contextMeta,
        ragContext: rag.contextText,
        cardCount: payload.cardCount,
        userFocus: customPrompt
      });
      if (aiResult.cards.length > 0) {
        const savedCards = await flashcardModel.createFlashcardsBulk(
          userId,
          {
            courseId: payload.courseId,
            subjectId: payload.subjectId,
            topicId: payload.topicId,
            documentId: primaryDocumentId,
            deckName: payload.title || aiResult.deckName
          },
          aiResult.cards
        );
        extraPayload = { createdFlashcardsCount: savedCards.length, flashcards: savedCards };
      }
      break;
    }
    default:
      throw new ApiError(400, `Unsupported AI tool type: ${toolType}`, 'UNSUPPORTED_TOOL');
  }

  const defaultTitle = [
    TOOL_TITLES[toolType] || 'Study Material',
    contextMeta.topicTitle || contextMeta.courseTitle || null
  ].filter(Boolean).join(' — ');

  const savedMaterial = await materialModel.createMaterial({
    userId,
    courseId: payload.courseId,
    subjectId: payload.subjectId,
    moduleId: payload.moduleId,
    topicId: payload.topicId,
    documentId: primaryDocumentId,
    title: payload.title || defaultTitle,
    toolType,
    contentMarkdown: aiResult.text,
    structuredData: aiResult.parsed || null,
    sourceReferences: rag.citations,
    promptContext: customPrompt || null,
    modelUsed: aiResult.modelUsed,
    tokensUsed: aiResult.estimatedTokens,
    isSavedToLibrary: payload.saveToLibrary !== false
  });

  return {
    material: savedMaterial,
    citations: rag.citations,
    ...extraPayload
  };
}

module.exports = {
  generateStudyMaterial
};
