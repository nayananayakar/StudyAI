const express = require('express');
const flashcardController = require('../controllers/flashcardController');
const { authenticate } = require('../middleware/authMiddleware');
const { validateRequest } = require('../middleware/validateMiddleware');
const { aiRateLimiter } = require('../middleware/rateLimitMiddleware');
const {
  createFlashcardSchema,
  generateFlashcardsSchema,
  reviewFlashcardSchema
} = require('../validators/flashcardValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', flashcardController.listFlashcards);
router.post('/', validateRequest(createFlashcardSchema), flashcardController.createFlashcard);
router.post('/generate', aiRateLimiter, validateRequest(generateFlashcardsSchema), flashcardController.generateFlashcards);
router.patch('/:id/review', validateRequest(reviewFlashcardSchema), flashcardController.reviewFlashcard);
router.delete('/:id', flashcardController.deleteFlashcard);

module.exports = router;
