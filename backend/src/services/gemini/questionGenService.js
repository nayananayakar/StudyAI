const { generateWithGemini, buildContextBlock } = require('./geminiClient');

const MARK_INSTRUCTIONS = {
  important_topics: `Identify the most important exam topics from the provided material, ranked by exam weightage and conceptual centrality. Include why each topic matters, sub-points to cover, and source citations [Document, p. X].`,
  important_qa: `Generate 6-8 Important Exam Questions with well-structured model answers grounded in the source material. Include source citations [Document, p. X].`,
  two_mark: `Generate 8-10 concise 2-Mark Short Answer Questions and precise exam-ready answers (2-4 sentences each, focusing on exact definitions, formulas, or key points) grounded in the sources [Document, p. X].`,
  five_mark: `Generate 5-6 structured 5-Mark Medium Answer Questions with model answers (clear introduction, 4-5 analytical points/steps, brief conclusion) grounded in the sources [Document, p. X].`,
  ten_mark: `Generate 3-4 comprehensive 10-Mark Long Essay/Analytical Questions with detailed model answers (definition/context, deep explanation with subheadings, examples/diagrams-in-text if present in source, and conclusion) grounded in the sources [Document, p. X].`
};

async function generateQuestions({ userId, toolType, contextMeta, ragContext, userFocus }) {
  const instruction = MARK_INSTRUCTIONS[toolType] || MARK_INSTRUCTIONS.important_qa;
  const contextBlock = buildContextBlock({ ...contextMeta, ragContext });

  const prompt = `${contextBlock}

Task: ${instruction}
${userFocus ? `Specific Instruction: ${userFocus}\n` : ''}
Format cleanly in Markdown with numbered questions and clearly labeled **Model Answer** blocks.`;

  return generateWithGemini({
    userId,
    toolType,
    prompt
  });
}

module.exports = { generateQuestions };
