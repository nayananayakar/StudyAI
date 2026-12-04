const { GoogleGenAI } = require('@google/genai');
const { GEMINI_PLACEHOLDERS } = require('./env');

let clientInstance = null;

function isGeminiConfigured() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(apiKey && !GEMINI_PLACEHOLDERS.has(apiKey));
}

function getGeminiClient() {
  if (!isGeminiConfigured()) {
    return null;
  }
  if (!clientInstance) {
    clientInstance = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY.trim() });
  }
  return clientInstance;
}

module.exports = {
  isGeminiConfigured,
  getGeminiClient
};
