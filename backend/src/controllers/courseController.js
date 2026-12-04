const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const courseModel = require('../models/courseModel');
const courseService = require('../services/courseService');

const listCourses = asyncHandler(async (req, res) => {
  const courses = await courseModel.listCoursesForUser(req.user.id);
  res.json({ success: true, data: { courses } });
});

const createCourse = asyncHandler(async (req, res) => {
  const course = await courseModel.createCourse(req.user.id, req.body);
  res.status(201).json({
    success: true,
    message: 'Course created successfully.',
    data: { course }
  });
});

const getCourseDetail = asyncHandler(async (req, res) => {
  const detail = await courseService.getCourseDetail(Number(req.params.id), req.user.id);
  res.json({ success: true, data: detail });
});

const updateCourse = asyncHandler(async (req, res) => {
  const courseId = Number(req.params.id);
  const existing = await courseModel.findCourseByIdForUser(courseId, req.user.id);
  if (!existing) throw new ApiError(404, 'Course not found.', 'COURSE_NOT_FOUND');

  const course = await courseModel.updateCourse(courseId, req.user.id, req.body);
  res.json({ success: true, message: 'Course updated.', data: { course } });
});

const deleteCourse = asyncHandler(async (req, res) => {
  const deleted = await courseModel.deleteCourse(Number(req.params.id), req.user.id);
  if (!deleted) throw new ApiError(404, 'Course not found.', 'COURSE_NOT_FOUND');
  res.json({ success: true, message: 'Course deleted successfully.' });
});

// Subjects
const createSubject = asyncHandler(async (req, res) => {
  const courseId = Number(req.params.id);
  const course = await courseModel.findCourseByIdForUser(courseId, req.user.id);
  if (!course) throw new ApiError(404, 'Course not found.', 'COURSE_NOT_FOUND');

  const subject = await courseModel.createSubject(req.user.id, courseId, req.body);
  res.status(201).json({ success: true, message: 'Subject added.', data: { subject } });
});

const updateSubject = asyncHandler(async (req, res) => {
  const updated = await courseModel.updateSubject(Number(req.params.subjectId), req.user.id, req.body);
  if (!updated) throw new ApiError(404, 'Subject not found.', 'SUBJECT_NOT_FOUND');
  res.json({ success: true, message: 'Subject updated.', data: { subject: updated } });
});

const deleteSubject = asyncHandler(async (req, res) => {
  const deleted = await courseModel.deleteSubject(Number(req.params.subjectId), req.user.id);
  if (!deleted) throw new ApiError(404, 'Subject not found.', 'SUBJECT_NOT_FOUND');
  res.json({ success: true, message: 'Subject removed.' });
});

// Syllabi & Structure
const extractSyllabus = asyncHandler(async (req, res) => {
  const result = await courseService.extractAndSaveSyllabus(req.user.id, Number(req.params.id), req.body);
  res.status(result.previewOnly ? 200 : 201).json({
    success: true,
    message: result.previewOnly
      ? 'Syllabus extracted for review.'
      : 'Syllabus processed and modules/topics saved.',
    data: result
  });
});

// Modules
const createModule = asyncHandler(async (req, res) => {
  const courseId = Number(req.params.id);
  const course = await courseModel.findCourseByIdForUser(courseId, req.user.id);
  if (!course) throw new ApiError(404, 'Course not found.', 'COURSE_NOT_FOUND');

  const module = await courseModel.createModule(req.user.id, courseId, req.body);
  res.status(201).json({ success: true, message: 'Module added.', data: { module } });
});

const updateModule = asyncHandler(async (req, res) => {
  const updated = await courseModel.updateModule(Number(req.params.moduleId), req.user.id, req.body);
  if (!updated) throw new ApiError(404, 'Module not found.', 'MODULE_NOT_FOUND');
  res.json({ success: true, message: 'Module updated.', data: { module: updated } });
});

const deleteModule = asyncHandler(async (req, res) => {
  const deleted = await courseModel.deleteModule(Number(req.params.moduleId), req.user.id);
  if (!deleted) throw new ApiError(404, 'Module not found.', 'MODULE_NOT_FOUND');
  res.json({ success: true, message: 'Module deleted.' });
});

// Topics
const createTopic = asyncHandler(async (req, res) => {
  const courseId = Number(req.params.id);
  const course = await courseModel.findCourseByIdForUser(courseId, req.user.id);
  if (!course) throw new ApiError(404, 'Course not found.', 'COURSE_NOT_FOUND');

  const topic = await courseModel.createTopic(req.user.id, courseId, req.body);
  res.status(201).json({ success: true, message: 'Topic added.', data: { topic } });
});

const updateTopic = asyncHandler(async (req, res) => {
  const topic = await courseService.updateTopicStatusAndProgress(Number(req.params.topicId), req.user.id, req.body);
  res.json({ success: true, message: 'Topic updated.', data: { topic } });
});

const deleteTopic = asyncHandler(async (req, res) => {
  const deleted = await courseModel.deleteTopic(Number(req.params.topicId), req.user.id);
  if (!deleted) throw new ApiError(404, 'Topic not found.', 'TOPIC_NOT_FOUND');
  res.json({ success: true, message: 'Topic deleted.' });
});

module.exports = {
  listCourses,
  createCourse,
  getCourseDetail,
  updateCourse,
  deleteCourse,
  createSubject,
  updateSubject,
  deleteSubject,
  extractSyllabus,
  createModule,
  updateModule,
  deleteModule,
  createTopic,
  updateTopic,
  deleteTopic
};
