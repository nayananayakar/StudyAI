const { generateWithGemini, buildContextBlock } = require('./geminiClient');

async function generateSummary({ userId, mode = 'short', contextMeta, ragContext, userFocus }) {
  const isDetailed = mode === 'detailed';
  const contextBlock = buildContextBlock({ ...contextMeta, ragContext });

  const prompt = `${contextBlock}

Task: Generate a ${isDetailed ? 'Detailed Academic Summary' : 'Short Executive Summary'} grounded strictly in the provided context.
${userFocus ? `Focus Area: ${userFocus}\n` : ''}
Requirements:
${isDetailed
    ? `- Cover all major sections, subtopics, examples, and logical connections.
- Use clear Markdown headings, bullet points, and bold key terms.
- Cite source document names and page numbers [Document, p. X] throughout.`
    : `- Keep it concise (200-350 words) for rapid pre-exam recall.
- Highlight the 5-7 highest-value takeaways as bullet points.
- Include source citations [Document, p. X].`}`;

  return generateWithGemini({
    userId,
    toolType: isDetailed ? 'detailed_summary' : 'short_summary',
    prompt
  });
}

module.exports = { generateSummary };
