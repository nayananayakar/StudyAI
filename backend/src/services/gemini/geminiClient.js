const { env } = require('../../config/env');
const { getGeminiClient, isGeminiConfigured } = require('../../config/gemini');
const ApiError = require('../../utils/ApiError');
const { estimateTokens } = require('../../utils/textUtils');
const aiUsageModel = require('../../models/aiUsageModel');
const logger = require('../../utils/logger');

const GROUNDING_SYSTEM_RULE = `You are StudyAI, a rigorous academic tutor and exam-preparation assistant.
STRICT GROUNDING RULES:
1. Ground every factual claim in the provided student source documents and syllabus context.
2. NEVER fabricate quotes, page numbers, formulas, or facts that are not supported by the provided sources.
3. If the provided sources lack enough information to answer part of a request, explicitly state: "Insufficient information in the uploaded sources for [specific point]."
4. When citing uploaded material, include the source document name and page reference in brackets, e.g., [DocumentName.pdf, p. 2].`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseJsonResponse(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new ApiError(502, 'AI returned an empty response.', 'AI_EMPTY_RESPONSE');
  }

  let cleaned = rawText.trim();
  const fencedMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch) {
    cleaned = fencedMatch[1].trim();
  }

  try {
    return JSON.parse(cleaned);
  } catch (err) {
    // Attempt extracting outermost JSON object or array
    const firstObj = cleaned.indexOf('{');
    const lastObj = cleaned.lastIndexOf('}');
    const firstArr = cleaned.indexOf('[');
    const lastArr = cleaned.lastIndexOf(']');

    const candidate = (firstObj !== -1 && (firstArr === -1 || firstObj < firstArr))
      ? cleaned.slice(firstObj, lastObj + 1)
      : cleaned.slice(firstArr, lastArr + 1);

    try {
      return JSON.parse(candidate);
    } catch {
      throw new ApiError(502, 'Failed to parse structured JSON from Gemini response.', 'AI_PARSE_ERROR');
    }
  }
}

function buildContextBlock({ courseTitle, subjectTitle, topicTitle, syllabusContext, ragContext }) {
  const parts = [];
  if (courseTitle) parts.push(`Course: ${courseTitle}`);
  if (subjectTitle) parts.push(`Subject: ${subjectTitle}`);
  if (topicTitle) parts.push(`Focus Topic: ${topicTitle}`);
  if (syllabusContext) parts.push(`Syllabus Context:\n${syllabusContext}`);
  if (ragContext) parts.push(`Retrieved Grounding Excerpts:\n${ragContext}`);
  return parts.join('\n\n');
}

async function generateWithGemini({
  userId,
  toolType,
  prompt,
  expectJson = false,
  temperature = 0.35,
  maxRetries = 2,
  clientOverride = null
}) {
  const client = clientOverride || getGeminiClient();
  if (!client && !clientOverride) {
    throw new ApiError(
      503,
      'Google Gemini API key is not configured. Please add GEMINI_API_KEY to backend/.env and restart the server.',
      'GEMINI_NOT_CONFIGURED'
    );
  }

  if (userId) {
    const usage = await aiUsageModel.countTodayUsage(userId);
    if (usage.requestsToday >= env.gemini.dailyUserLimit) {
      throw new ApiError(
        429,
        `Daily AI generation limit (${env.gemini.dailyUserLimit} requests/day) reached. Please try again tomorrow.`,
        'AI_DAILY_LIMIT_REACHED'
      );
    }
  }

  const fullPrompt = `${GROUNDING_SYSTEM_RULE}\n\n${prompt}`;
  const model = env.gemini.model;
  let lastError = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await client.models.generateContent({
        model,
        contents: fullPrompt,
        config: {
          temperature,
          maxOutputTokens: env.gemini.maxOutputTokens,
          ...(expectJson ? { responseMimeType: 'application/json' } : {})
        }
      });

      const text = typeof response?.text === 'string'
        ? response.text
        : response?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';

      if (!text.trim()) {
        throw new ApiError(502, 'Gemini returned an empty response.', 'AI_EMPTY_RESPONSE');
      }

      const estimatedTokens = estimateTokens(fullPrompt) + estimateTokens(text);

      if (userId) {
        await aiUsageModel.logUsage({
          userId,
          toolType,
          modelUsed: model,
          estimatedTokens,
          status: 'success'
        }).catch((logErr) => logger.warn('Failed to log AI usage', { message: logErr.message }));
      }

      return {
        text: text.trim(),
        parsed: expectJson ? parseJsonResponse(text) : null,
        modelUsed: model,
        estimatedTokens
      };
    } catch (err) {
      lastError = err;
      const status = err.status || err.statusCode || 500;
      const isRetryable = status === 429 || status === 503 || status === 500 || err.code === 'AI_EMPTY_RESPONSE';

      if (attempt < maxRetries && isRetryable) {
        const delayMs = 600 * Math.pow(2, attempt);
        await sleep(delayMs);
        continue;
      }
      break;
    }
  }

  if (userId) {
    await aiUsageModel.logUsage({
      userId,
      toolType,
      modelUsed: model,
      estimatedTokens: 0,
      status: 'error',
      errorMessage: lastError?.message || 'Unknown Gemini API error'
    }).catch(() => {});
  }

  if (lastError instanceof ApiError) {
    throw lastError;
  }

  const message = lastError?.message || 'Gemini AI request failed.';
  const statusCode = lastError?.status === 401 || lastError?.status === 403 ? 502 : 503;
  throw new ApiError(statusCode, `Gemini AI error: ${message}`, 'GEMINI_API_ERROR');
}

module.exports = {
  GROUNDING_SYSTEM_RULE,
  isGeminiConfigured,
  parseJsonResponse,
  buildContextBlock,
  generateWithGemini
};
