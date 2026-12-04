const ApiError = require('../utils/ApiError');
const courseModel = require('../models/courseModel');
const documentModel = require('../models/documentModel');
const progressModel = require('../models/progressModel');
const { isGeminiConfigured } = require('../config/gemini');
const { extractSyllabusStructure } = require('./gemini/syllabusExtractionService');

function heuristicParseSyllabus(rawText) {
  const lines = (rawText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const modules = [];
  let currentModule = null;

  const moduleHeaderRegex = /^(unit|module|chapter|section|part)\s*[\dIVXLC]+[:.\-\s]*(.*)$/i;

  for (const line of lines) {
    const headerMatch = line.match(moduleHeaderRegex);
    if (headerMatch) {
      currentModule = {
        moduleNumber: modules.length + 1,
        title: line.slice(0, 190),
        description: null,
        topics: []
      };
      modules.push(currentModule);
      continue;
    }

    const cleanedTopic = line.replace(/^[\-\*\u2022\d.)]+\s*/, '').trim();
    if (cleanedTopic.length < 3) continue;

    if (!currentModule) {
      currentModule = {
        moduleNumber: 1,
        title: 'Module 1: Core Syllabus Topics',
        description: null,
        topics: []
      };
      modules.push(currentModule);
    }

    currentModule.topics.push({
      title: cleanedTopic.slice(0, 210),
      description: null,
      priority: 'medium',
      estimatedHours: 1.5
    });
  }

  return modules;
}

async function getCourseDetail(courseId, userId) {
  const course = await courseModel.findCourseByIdForUser(courseId, userId);
  if (!course) {
    throw new ApiError(404, 'Course not found.', 'COURSE_NOT_FOUND');
  }

  const [subjects, syllabi, structure, documents] = await Promise.all([
    courseModel.listSubjectsByCourse(courseId, userId),
    courseModel.listSyllabiByCourse(courseId, userId),
    courseModel.listModulesWithTopics(courseId, userId),
    documentModel.listByUser(userId, { courseId })
  ]);

  return {
    course,
    subjects,
    syllabi,
    modules: structure.modules,
    unassignedTopics: structure.unassignedTopics,
    documents
  };
}

async function extractAndSaveSyllabus(userId, courseId, payload) {
  const course = await courseModel.findCourseByIdForUser(courseId, userId);
  if (!course) {
    throw new ApiError(404, 'Course not found.', 'COURSE_NOT_FOUND');
  }

  let subjectTitle = null;
  if (payload.subjectId) {
    const subject = await courseModel.findSubjectByIdForUser(payload.subjectId, userId);
    if (!subject || subject.course_id !== courseId) {
      throw new ApiError(404, 'Subject not found in this course.', 'SUBJECT_NOT_FOUND');
    }
    subjectTitle = subject.title;
  }

  let rawText = payload.syllabusText || '';
  if (payload.documentId) {
    const doc = await documentModel.findByIdForUser(payload.documentId, userId);
    if (!doc) {
      throw new ApiError(404, 'Syllabus document not found.', 'DOCUMENT_NOT_FOUND');
    }
    rawText = doc.extracted_text || rawText;
  }

  let modulesData;
  let extractionMode = 'reviewed';

  if (Array.isArray(payload.modules) && payload.modules.length > 0) {
    modulesData = payload.modules.map((mod, idx) => ({
      moduleNumber: Number(mod.moduleNumber) || idx + 1,
      title: String(mod.title).slice(0, 195),
      description: mod.description || null,
      topics: Array.isArray(mod.topics)
        ? mod.topics.map((t) => ({
            title: String(t.title).slice(0, 215),
            description: t.description || null,
            priority: ['low', 'medium', 'high'].includes(t.priority) ? t.priority : 'medium',
            estimatedHours: Math.min(Math.max(Number(t.estimatedHours) || 1.5, 0.25), 40)
          }))
        : []
    }));
  } else {
    if (!rawText || rawText.trim().length < 15) {
      throw new ApiError(
        400,
        'Please provide syllabus text or select a processed syllabus document with readable text.',
        'SYLLABUS_TEXT_REQUIRED'
      );
    }

    if (payload.useAi && isGeminiConfigured()) {
      const aiRes = await extractSyllabusStructure({
        userId,
        courseTitle: course.title,
        subjectTitle,
        syllabusText: rawText
      });
      modulesData = aiRes.modules;
      extractionMode = 'gemini_ai';
    } else if (payload.useAi && !isGeminiConfigured()) {
      const fallback = heuristicParseSyllabus(rawText);
      if (fallback.length === 0) {
        throw new ApiError(
          503,
          'GEMINI_API_KEY is not configured and syllabus text could not be parsed heuristically. Configure GEMINI_API_KEY in backend/.env or format lines with Module/Unit headers.',
          'GEMINI_NOT_CONFIGURED'
        );
      }
      modulesData = fallback;
      extractionMode = 'heuristic_fallback';
    } else {
      modulesData = heuristicParseSyllabus(rawText);
      extractionMode = 'heuristic';
    }
  }

  if (payload.saveToCourse === false) {
    return {
      previewOnly: true,
      modules: modulesData,
      extractionMode
    };
  }

  const saved = await courseModel.createSyllabusWithStructure({
    userId,
    courseId,
    subjectId: payload.subjectId || null,
    documentId: payload.documentId || null,
    title: payload.title || `${course.title} Syllabus`,
    rawText: rawText || JSON.stringify(modulesData),
    modulesData
  });

  return {
    ...saved,
    extractionMode
  };
}

async function updateTopicStatusAndProgress(topicId, userId, payload) {
  const existing = await courseModel.findTopicByIdForUser(topicId, userId);
  if (!existing) {
    throw new ApiError(404, 'Topic not found.', 'TOPIC_NOT_FOUND');
  }

  const updated = await courseModel.updateTopic(topicId, userId, payload);

  if (payload.status !== undefined) {
    const pctMap = {
      pending: 0,
      in_progress: 50,
      needs_revision: 70,
      completed: 100
    };
    await progressModel.upsertTopicProgress({
      userId,
      courseId: updated.course_id,
      subjectId: updated.subject_id,
      topicId: updated.id,
      completionPercentage: pctMap[updated.status] ?? 0,
      isWeakTopic: updated.status === 'needs_revision'
    });
  }

  return updated;
}

module.exports = {
  heuristicParseSyllabus,
  getCourseDetail,
  extractAndSaveSyllabus,
  updateTopicStatusAndProgress
};
