const express = require('express');
const aiController = require('../controllers/aiController');
const { authenticate } = require('../middleware/authMiddleware');
const { validateRequest } = require('../middleware/validateMiddleware');
const { aiRateLimiter } = require('../middleware/rateLimitMiddleware');
const { generateAiSchema } = require('../validators/aiValidator');

const router = express.Router();

router.use(authenticate);

router.get('/status', aiController.getAiStatus);
router.post('/generate', aiRateLimiter, validateRequest(generateAiSchema), aiController.generateContent);

module.exports = router;
