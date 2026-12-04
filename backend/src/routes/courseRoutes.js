const express = require('express');
const courseController = require('../controllers/courseController');
const { authenticate } = require('../middleware/authMiddleware');
const { validateRequest } = require('../middleware/validateMiddleware');
const {
  createCourseSchema,
  updateCourseSchema,
  createSubjectSchema,
  updateSubjectSchema,
  extractSyllabusSchema,
  createModuleSchema,
  updateModuleSchema,
  createTopicSchema,
  updateTopicSchema
} = require('../validators/courseValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', courseController.listCourses);
router.post('/', validateRequest(createCourseSchema), courseController.createCourse);
router.get('/:id', courseController.getCourseDetail);
router.patch('/:id', validateRequest(updateCourseSchema), courseController.updateCourse);
router.delete('/:id', courseController.deleteCourse);

router.post('/:id/subjects', validateRequest(createSubjectSchema), courseController.createSubject);
router.patch('/subjects/:subjectId', validateRequest(updateSubjectSchema), courseController.updateSubject);
router.delete('/subjects/:subjectId', courseController.deleteSubject);

router.post('/:id/syllabus/extract', validateRequest(extractSyllabusSchema), courseController.extractSyllabus);

router.post('/:id/modules', validateRequest(createModuleSchema), courseController.createModule);
router.patch('/modules/:moduleId', validateRequest(updateModuleSchema), courseController.updateModule);
router.delete('/modules/:moduleId', courseController.deleteModule);

router.post('/:id/topics', validateRequest(createTopicSchema), courseController.createTopic);
router.patch('/topics/:topicId', validateRequest(updateTopicSchema), courseController.updateTopic);
router.delete('/topics/:topicId', courseController.deleteTopic);

module.exports = router;
