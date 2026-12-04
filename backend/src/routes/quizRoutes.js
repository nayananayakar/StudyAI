const express = require('express');
const quizController = require('../controllers/quizController');
const { authenticate } = require('../middleware/authMiddleware');
const { validateRequest } = require('../middleware/validateMiddleware');
const { aiRateLimiter } = require('../middleware/rateLimitMiddleware');
const { generateQuizSchema, submitQuizAttemptSchema } = require('../validators/quizValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', quizController.listQuizzes);
router.get('/attempts/history', quizController.listAttempts);
router.post('/generate', aiRateLimiter, validateRequest(generateQuizSchema), quizController.generateQuiz);
router.get('/:id', quizController.getQuiz);
router.post('/:id/attempts', validateRequest(submitQuizAttemptSchema), quizController.submitAttempt);
router.get('/:id/attempts', quizController.listAttempts);
router.delete('/:id', quizController.deleteQuiz);

module.exports = router;
