const express = require('express');
const { testConnection } = require('../config/database');
const { isGeminiConfigured } = require('../config/gemini');
const authRoutes = require('./authRoutes');
const courseRoutes = require('./courseRoutes');
const documentRoutes = require('./documentRoutes');
const aiRoutes = require('./aiRoutes');
const materialRoutes = require('./materialRoutes');
const quizRoutes = require('./quizRoutes');
const flashcardRoutes = require('./flashcardRoutes');
const plannerRoutes = require('./plannerRoutes');
const progressRoutes = require('./progressRoutes');

const router = express.Router();

router.get('/health', async (_req, res) => {
  let dbConnected = false;
  try {
    await testConnection();
    dbConnected = true;
  } catch {
    dbConnected = false;
  }

  res.json({
    success: true,
    data: {
      status: 'ok',
      service: 'StudyAI API',
      database: dbConnected ? 'connected' : 'unavailable',
      geminiConfigured: isGeminiConfigured(),
      timestamp: new Date().toISOString()
    }
  });
});

router.use('/auth', authRoutes);
router.use('/courses', courseRoutes);
router.use('/documents', documentRoutes);
router.use('/ai', aiRoutes);
router.use('/materials', materialRoutes);
router.use('/quizzes', quizRoutes);
router.use('/flashcards', flashcardRoutes);
router.use('/planner', plannerRoutes);
router.use('/progress', progressRoutes);

module.exports = router;
