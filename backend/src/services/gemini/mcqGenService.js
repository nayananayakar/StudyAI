const { generateWithGemini, buildContextBlock } = require('./geminiClient');

async function generateMcqs({
  userId,
  contextMeta,
  ragContext,
  questionCount = 5,
  difficulty = 'medium',
  userFocus
}) {
  const safeCount = Math.min(Math.max(Number(questionCount) || 5, 1), 20);
  const contextBlock = buildContextBlock({ ...contextMeta, ragContext });

  const prompt = `${contextBlock}

Task: Generate ${safeCount} multiple-choice questions at "${difficulty}" difficulty strictly grounded in the provided sources/context.
${userFocus ? `Focus Topic: ${userFocus}\n` : ''}
Return ONLY valid JSON matching this exact schema:
{
  "quizTitle": "string",
  "questions": [
    {
      "topicLabel": "string (short topic name)",
      "questionText": "string",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctOptionIndex": 0,
      "explanation": "string explaining why the correct answer is right and why distractors are wrong",
      "sourceCitation": "string e.g. Lecture1.pdf, p. 3"
    }
  ]
}
Ensure every question has exactly 4 options and correctOptionIndex is an integer between 0 and 3.`;

  const result = await generateWithGemini({
    userId,
    toolType: 'mcq',
    prompt,
    expectJson: true,
    temperature: 0.3
  });

  const questions = Array.isArray(result.parsed?.questions) ? result.parsed.questions : [];
  const normalized = questions
    .filter((q) => q && q.questionText && Array.isArray(q.options) && q.options.length >= 2)
    .map((q) => ({
      topicLabel: String(q.topicLabel || contextMeta.topicTitle || 'General').slice(0, 175),
      questionText: String(q.questionText),
      options: q.options.slice(0, 4).map(String),
      correctOptionIndex: Math.min(Math.max(Number(q.correctOptionIndex) || 0, 0), 3),
      explanation: String(q.explanation || 'Grounded in uploaded study material.'),
      sourceCitation: q.sourceCitation ? String(q.sourceCitation).slice(0, 250) : null
    }));

  const markdown = normalized
    .map((q, idx) => {
      const opts = q.options.map((opt, i) => `   ${String.fromCharCode(65 + i)}. ${opt}`).join('\n');
      const ansLetter = String.fromCharCode(65 + q.correctOptionIndex);
      return `### Q${idx + 1}. ${q.questionText}\n${opts}\n\n**Answer:** ${ansLetter} — ${q.explanation}${q.sourceCitation ? ` _[${q.sourceCitation}]_` : ''}`;
    })
    .join('\n\n');

  return {
    ...result,
    quizTitle: String(result.parsed?.quizTitle || `${contextMeta.topicTitle || 'StudyAI'} Practice Quiz`),
    questions: normalized,
    text: markdown || result.text
  };
}

module.exports = { generateMcqs };
