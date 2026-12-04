const { generateWithGemini, buildContextBlock } = require('./geminiClient');

async function generateRevisionNotes({ userId, contextMeta, ragContext, userFocus }) {
  const contextBlock = buildContextBlock({ ...contextMeta, ragContext });

  const prompt = `${contextBlock}

Task: Create high-yield Exam Revision Notes from the provided study context.
${userFocus ? `Focus Topic/Instruction: ${userFocus}\n` : ''}
Structure the Markdown output into:
1. **Quick Concept Map** (bullet hierarchy)
2. **Must-Know Definitions & Rules**
3. **Memory Anchors & Distinctions** (common confusions / compare-and-contrast)
4. **Last-Minute Checklist**
Cite document names and page numbers [Document, p. X] wherever grounded in uploaded sources.`;

  return generateWithGemini({
    userId,
    toolType: 'revision_notes',
    prompt
  });
}

module.exports = { generateRevisionNotes };
