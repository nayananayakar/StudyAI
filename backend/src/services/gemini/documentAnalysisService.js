const { generateWithGemini, buildContextBlock } = require('./geminiClient');

async function analyzeDocument({ userId, contextMeta, ragContext, userFocus }) {
  const contextBlock = buildContextBlock({ ...contextMeta, ragContext });
  const prompt = `${contextBlock}

Task: Perform a comprehensive academic Document Analysis.
${userFocus ? `Student Focus Request: ${userFocus}\n` : ''}
Provide a structured Markdown response with these sections:
1. **Document Overview & Scope**
2. **Core Concepts & Definitions** (with [DocumentName, p. X] citations)
3. **Key Formulas / Frameworks / Arguments** (only if present in source)
4. **Exam Relevance & Study Recommendations**
5. **Gaps or Unclear Sections** (note if any areas appear incomplete or low-confidence)`;

  return generateWithGemini({
    userId,
    toolType: 'document_analysis',
    prompt
  });
}

module.exports = { analyzeDocument };
