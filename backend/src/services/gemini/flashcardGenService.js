const { generateWithGemini, buildContextBlock } = require('./geminiClient');

async function generateFlashcards({
  userId,
  contextMeta,
  ragContext,
  cardCount = 8,
  userFocus
}) {
  const safeCount = Math.min(Math.max(Number(cardCount) || 8, 2), 25);
  const contextBlock = buildContextBlock({ ...contextMeta, ragContext });

  const prompt = `${contextBlock}

Task: Generate ${safeCount} high-retention active-recall flashcards grounded in the provided study context.
${userFocus ? `Focus Area: ${userFocus}\n` : ''}
Return ONLY valid JSON matching this schema:
{
  "deckName": "string",
  "cards": [
    {
      "frontText": "concise question, term, or prompt",
      "backText": "clear, accurate answer or definition",
      "hintText": "optional short memory cue",
      "sourceCitation": "DocumentName.pdf, p. X"
    }
  ]
}`;

  const result = await generateWithGemini({
    userId,
    toolType: 'flashcards',
    prompt,
    expectJson: true,
    temperature: 0.35
  });

  const rawCards = Array.isArray(result.parsed?.cards) ? result.parsed.cards : [];
  const cards = rawCards
    .filter((c) => c && c.frontText && c.backText)
    .map((c) => ({
      frontText: String(c.frontText).trim(),
      backText: String(c.backText).trim(),
      hintText: c.hintText ? String(c.hintText).slice(0, 250) : null,
      sourceCitation: c.sourceCitation ? String(c.sourceCitation).slice(0, 250) : null
    }));

  const markdown = cards
    .map((c, idx) => `**Card ${idx + 1}**\n- **Front:** ${c.frontText}\n- **Back:** ${c.backText}${c.hintText ? `\n- **Hint:** ${c.hintText}` : ''}${c.sourceCitation ? `\n- **Source:** ${c.sourceCitation}` : ''}`)
    .join('\n\n');

  return {
    ...result,
    deckName: String(result.parsed?.deckName || `${contextMeta.topicTitle || contextMeta.courseTitle || 'StudyAI'} Deck`),
    cards,
    text: markdown || result.text
  };
}

module.exports = { generateFlashcards };
