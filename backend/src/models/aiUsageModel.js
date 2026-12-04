const { query } = require('../config/database');

async function countTodayUsage(userId) {
  const rows = await query(
    `SELECT COUNT(*) AS count, COALESCE(SUM(estimated_tokens), 0) AS tokens
     FROM ai_usage_logs
     WHERE user_id = ? AND status = 'success' AND DATE(created_at) = UTC_DATE()`,
    [userId]
  );
  return {
    requestsToday: Number(rows[0]?.count || 0),
    tokensToday: Number(rows[0]?.tokens || 0)
  };
}

async function logUsage({ userId, toolType, modelUsed, estimatedTokens = 0, status = 'success', errorMessage = null }) {
  await query(
    `INSERT INTO ai_usage_logs (user_id, tool_type, model_used, estimated_tokens, status, error_message)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [userId, toolType, modelUsed, estimatedTokens, status, errorMessage ? errorMessage.slice(0, 490) : null]
  );
}

module.exports = {
  countTodayUsage,
  logUsage
};
