const asyncHandler = require('../utils/asyncHandler');
const { isGeminiConfigured } = require('../config/gemini');
const { env } = require('../config/env');
const aiUsageModel = require('../models/aiUsageModel');
const aiOrchestratorService = require('../services/aiOrchestratorService');

const getAiStatus = asyncHandler(async (req, res) => {
  const usage = await aiUsageModel.countTodayUsage(req.user.id);
  res.json({
    success: true,
    data: {
      configured: isGeminiConfigured(),
      model: env.gemini.model,
      dailyLimit: env.gemini.dailyUserLimit,
      requestsToday: usage.requestsToday,
      tokensToday: usage.tokensToday
    }
  });
});

const generateContent = asyncHandler(async (req, res) => {
  const result = await aiOrchestratorService.generateStudyMaterial(req.user.id, req.body);
  res.status(201).json({
    success: true,
    message: 'AI study material generated and saved.',
    data: result
  });
});

module.exports = {
  getAiStatus,
  generateContent
};
