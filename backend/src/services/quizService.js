const ApiError = require('../utils/ApiError');
const quizModel = require('../models/quizModel');
const progressModel = require('../models/progressModel');
const courseModel = require('../models/courseModel');
const documentModel = require('../models/documentModel');
const ragService = require('./ragService');
const { generateMcqs } = require('./gemini/mcqGenService');

async function generateAndSaveQuiz(userId, payload) {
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
    throw new ApiError(400, 'Select a document, topic, or prompt to generate a quiz.', 'CONTEXT_REQUIRED');
  }

  const aiQuiz = await generateMcqs({
    userId,
    contextMeta: { courseTitle, subjectTitle, topicTitle },
    ragContext: rag.contextText,
    questionCount: payload.questionCount,
    difficulty: payload.difficulty,
    userFocus: payload.customPrompt
  });

  if (aiQuiz.questions.length === 0) {
    throw new ApiError(502, 'AI could not generate valid quiz questions from the provided context.', 'QUIZ_GEN_FAILED');
  }

  const quizId = await quizModel.createQuizWithQuestions({
    userId,
    courseId: payload.courseId,
    subjectId: payload.subjectId,
    topicId: payload.topicId,
    documentId: docIds[0] || null,
    title: payload.title || aiQuiz.quizTitle,
    difficulty: payload.difficulty,
    questions: aiQuiz.questions,
    sourceReferences: rag.citations
  });

  return quizModel.findQuizByIdForUser(quizId, userId);
}

function gradeQuizSubmission(quiz, answers, durationSeconds = 0) {
  const answerMap = new Map();
  for (const ans of answers) {
    answerMap.set(Number(ans.questionId), Number(ans.selectedOptionIndex));
  }

  let correctAnswers = 0;
  const weakTopicCounters = new Map();
  const detailedResults = [];

  for (const q of quiz.questions) {
    const selectedIndex = answerMap.has(q.id) ? answerMap.get(q.id) : null;
    const isCorrect = selectedIndex !== null && selectedIndex === q.correct_option_index;
    if (isCorrect) {
      correctAnswers += 1;
    } else {
      const label = q.topic_label || quiz.topic_title || quiz.title;
      const entry = weakTopicCounters.get(label) || { label, topicId: q.topic_id || quiz.topic_id || null, missed: 0, total: 0 };
      entry.missed += 1;
      weakTopicCounters.set(label, entry);
    }

    if (!isCorrect || selectedIndex !== null) {
      const label = q.topic_label || quiz.topic_title || quiz.title;
      const entry = weakTopicCounters.get(label);
      if (entry) entry.total += 1;
    }

    detailedResults.push({
      questionId: q.id,
      questionText: q.question_text,
      options: q.options,
      selectedOptionIndex: selectedIndex,
      correctOptionIndex: q.correct_option_index,
      isCorrect,
      explanation: q.explanation,
      sourceCitation: q.source_citation,
      topicLabel: q.topic_label
    });
  }

  const totalQuestions = quiz.questions.length;
  const scorePercentage = totalQuestions > 0
    ? Number(((correctAnswers / totalQuestions) * 100).toFixed(2))
    : 0;

  const weakTopics = Array.from(weakTopicCounters.values());

  return {
    totalQuestions,
    correctAnswers,
    scorePercentage,
    weakTopics,
    detailedResults,
    durationSeconds
  };
}

async function submitQuizAttempt(quizId, userId, payload) {
  const quiz = await quizModel.findQuizByIdForUser(quizId, userId);
  if (!quiz) {
    throw new ApiError(404, 'Quiz not found.', 'QUIZ_NOT_FOUND');
  }

  const graded = gradeQuizSubmission(quiz, payload.answers, payload.durationSeconds);

  const savedAttempt = await quizModel.saveAttempt({
    quizId,
    userId,
    totalQuestions: graded.totalQuestions,
    correctAnswers: graded.correctAnswers,
    scorePercentage: graded.scorePercentage,
    answers: graded.detailedResults,
    weakTopics: graded.weakTopics,
    durationSeconds: graded.durationSeconds
  });

  // Update progress tracking & weak topic flag
  const isWeak = graded.scorePercentage < 60;
  await progressModel.upsertTopicProgress({
    userId,
    courseId: quiz.course_id,
    subjectId: quiz.subject_id,
    topicId: quiz.topic_id,
    completionPercentage: graded.scorePercentage >= 60 ? 100 : 50,
    quizAverage: graded.scorePercentage,
    studyMinutesDelta: Math.max(Math.round((graded.durationSeconds || 60) / 60), 1),
    isWeakTopic: isWeak
  });

  if (isWeak && quiz.topic_id) {
    await courseModel.updateTopic(quiz.topic_id, userId, { status: 'needs_revision' }).catch(() => {});
  }

  return {
    attempt: savedAttempt,
    summary: graded
  };
}

module.exports = {
  generateAndSaveQuiz,
  gradeQuizSubmission,
  submitQuizAttempt
};
