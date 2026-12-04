const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const quizModel = require('../models/quizModel');
const quizService = require('../services/quizService');

const listQuizzes = asyncHandler(async (req, res) => {
  const quizzes = await quizModel.listQuizzesForUser(req.user.id, {
    courseId: req.query.courseId,
    topicId: req.query.topicId
  });
  res.json({ success: true, data: { quizzes } });
});

const generateQuiz = asyncHandler(async (req, res) => {
  const quiz = await quizService.generateAndSaveQuiz(req.user.id, req.body);
  res.status(201).json({
    success: true,
    message: 'Quiz generated successfully.',
    data: { quiz }
  });
});

const getQuiz = asyncHandler(async (req, res) => {
  const quiz = await quizModel.findQuizByIdForUser(Number(req.params.id), req.user.id);
  if (!quiz) throw new ApiError(404, 'Quiz not found.', 'QUIZ_NOT_FOUND');
  res.json({ success: true, data: { quiz } });
});

const submitAttempt = asyncHandler(async (req, res) => {
  const result = await quizService.submitQuizAttempt(Number(req.params.id), req.user.id, req.body);
  res.status(201).json({
    success: true,
    message: 'Quiz submitted and graded.',
    data: result
  });
});

const listAttempts = asyncHandler(async (req, res) => {
  const quizId = req.params.id ? Number(req.params.id) : null;
  const attempts = await quizModel.listAttemptsForUser(req.user.id, quizId);
  res.json({ success: true, data: { attempts } });
});

const deleteQuiz = asyncHandler(async (req, res) => {
  const deleted = await quizModel.deleteQuiz(Number(req.params.id), req.user.id);
  if (!deleted) throw new ApiError(404, 'Quiz not found.', 'QUIZ_NOT_FOUND');
  res.json({ success: true, message: 'Quiz deleted.' });
});

module.exports = {
  listQuizzes,
  generateQuiz,
  getQuiz,
  submitAttempt,
  listAttempts,
  deleteQuiz
};
