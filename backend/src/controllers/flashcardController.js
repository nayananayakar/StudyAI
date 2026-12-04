const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const flashcardModel = require('../models/flashcardModel');
const flashcardService = require('../services/flashcardService');

const listFlashcards = asyncHandler(async (req, res) => {
  const flashcards = await flashcardModel.listFlashcardsForUser(req.user.id, {
    courseId: req.query.courseId,
    topicId: req.query.topicId,
    deckName: req.query.deckName,
    difficulty: req.query.difficulty,
    dueOnly: req.query.dueOnly === 'true'
  });
  res.json({ success: true, data: { flashcards } });
});

const createFlashcard = asyncHandler(async (req, res) => {
  const cards = await flashcardModel.createFlashcardsBulk(
    req.user.id,
    {
      courseId: req.body.courseId,
      subjectId: req.body.subjectId,
      topicId: req.body.topicId,
      deckName: req.body.deckName
    },
    [{
      frontText: req.body.frontText,
      backText: req.body.backText,
      hintText: req.body.hintText
    }]
  );
  res.status(201).json({
    success: true,
    message: 'Flashcard created.',
    data: { flashcard: cards[0] }
  });
});

const generateFlashcards = asyncHandler(async (req, res) => {
  const flashcards = await flashcardService.generateAndSaveFlashcards(req.user.id, req.body);
  res.status(201).json({
    success: true,
    message: `Generated ${flashcards.length} flashcards.`,
    data: { flashcards }
  });
});

const reviewFlashcard = asyncHandler(async (req, res) => {
  const updated = await flashcardModel.recordReview(Number(req.params.id), req.user.id, req.body.rating);
  if (!updated) throw new ApiError(404, 'Flashcard not found.', 'FLASHCARD_NOT_FOUND');
  res.json({
    success: true,
    message: `Flashcard marked as ${req.body.rating}.`,
    data: { flashcard: updated }
  });
});

const deleteFlashcard = asyncHandler(async (req, res) => {
  const deleted = await flashcardModel.deleteFlashcard(Number(req.params.id), req.user.id);
  if (!deleted) throw new ApiError(404, 'Flashcard not found.', 'FLASHCARD_NOT_FOUND');
  res.json({ success: true, message: 'Flashcard deleted.' });
});

module.exports = {
  listFlashcards,
  createFlashcard,
  generateFlashcards,
  reviewFlashcard,
  deleteFlashcard
};
