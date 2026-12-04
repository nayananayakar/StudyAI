const { generateWithGemini } = require('./geminiClient');

async function extractSyllabusStructure({ userId, courseTitle, subjectTitle, syllabusText }) {
  const prompt = `Course: ${courseTitle || 'Academic Course'}
${subjectTitle ? `Subject: ${subjectTitle}\n` : ''}
Raw Syllabus Content:
${syllabusText.slice(0, 24000)}

Task: Extract the structured modules and topics from the syllabus above. Do NOT invent modules or topics that are not present in the syllabus text.
Return ONLY valid JSON matching this exact schema:
{
  "modules": [
    {
      "moduleNumber": 1,
      "title": "Module Title",
      "description": "Short summary of module",
      "topics": [
        {
          "title": "Topic Title",
          "description": "Brief scope if stated in syllabus",
          "priority": "medium",
          "estimatedHours": 1.5
        }
      ]
    }
  ]
}`;

  const result = await generateWithGemini({
    userId,
    toolType: 'syllabus_extraction',
    prompt,
    expectJson: true,
    temperature: 0.2
  });

  const modules = Array.isArray(result.parsed?.modules) ? result.parsed.modules : [];
  const normalizedModules = modules.map((mod, idx) => ({
    moduleNumber: Number(mod.moduleNumber) || idx + 1,
    title: String(mod.title || `Module ${idx + 1}`).slice(0, 195),
    description: mod.description ? String(mod.description) : null,
    topics: Array.isArray(mod.topics)
      ? mod.topics
          .filter((t) => t && t.title)
          .map((t) => ({
            title: String(t.title).slice(0, 215),
            description: t.description ? String(t.description) : null,
            priority: ['low', 'medium', 'high'].includes(t.priority) ? t.priority : 'medium',
            estimatedHours: Math.min(Math.max(Number(t.estimatedHours) || 1.5, 0.5), 20)
          }))
      : []
  }));

  return {
    ...result,
    modules: normalizedModules
  };
}

module.exports = { extractSyllabusStructure };
