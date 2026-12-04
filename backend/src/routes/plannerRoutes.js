const express = require('express');
const plannerController = require('../controllers/plannerController');
const { authenticate } = require('../middleware/authMiddleware');
const { validateRequest } = require('../middleware/validateMiddleware');
const {
  createPlanSchema,
  createTaskSchema,
  updateTaskSchema
} = require('../validators/plannerValidator');

const router = express.Router();

router.use(authenticate);

router.get('/plans', plannerController.listPlans);
router.post('/plans', validateRequest(createPlanSchema), plannerController.createPlan);
router.delete('/plans/:id', plannerController.deletePlan);

router.get('/tasks', plannerController.listTasks);
router.post('/tasks', validateRequest(createTaskSchema), plannerController.createTask);
router.patch('/tasks/:taskId', validateRequest(updateTaskSchema), plannerController.updateTask);
router.delete('/tasks/:taskId', plannerController.deleteTask);

module.exports = router;
