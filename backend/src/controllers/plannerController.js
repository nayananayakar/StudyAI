const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const plannerModel = require('../models/plannerModel');
const plannerService = require('../services/plannerService');

const listPlans = asyncHandler(async (req, res) => {
  const plans = await plannerModel.listPlansForUser(req.user.id);
  res.json({ success: true, data: { plans } });
});

const createPlan = asyncHandler(async (req, res) => {
  const result = await plannerService.createSmartStudyPlan(req.user.id, req.body);
  res.status(201).json({
    success: true,
    message: 'Study plan and timetable generated.',
    data: result
  });
});

const deletePlan = asyncHandler(async (req, res) => {
  const deleted = await plannerModel.deletePlan(Number(req.params.id), req.user.id);
  if (!deleted) throw new ApiError(404, 'Study plan not found.', 'PLAN_NOT_FOUND');
  res.json({ success: true, message: 'Study plan deleted.' });
});

const listTasks = asyncHandler(async (req, res) => {
  const tasks = await plannerModel.listTasksForUser(req.user.id, {
    planId: req.query.planId,
    status: req.query.status,
    dateFrom: req.query.dateFrom,
    dateTo: req.query.dateTo
  });
  res.json({ success: true, data: { tasks } });
});

const createTask = asyncHandler(async (req, res) => {
  const plan = await plannerModel.findPlanByIdForUser(req.body.planId, req.user.id);
  if (!plan) throw new ApiError(404, 'Study plan not found.', 'PLAN_NOT_FOUND');

  const task = await plannerModel.createTask(req.user.id, req.body.planId, req.body);
  res.status(201).json({
    success: true,
    message: 'Study task added.',
    data: { task }
  });
});

const updateTask = asyncHandler(async (req, res) => {
  const task = await plannerService.updateTaskAndProgress(Number(req.params.taskId), req.user.id, req.body);
  res.json({
    success: true,
    message: 'Study task updated.',
    data: { task }
  });
});

const deleteTask = asyncHandler(async (req, res) => {
  const deleted = await plannerModel.deleteTask(Number(req.params.taskId), req.user.id);
  if (!deleted) throw new ApiError(404, 'Study task not found.', 'TASK_NOT_FOUND');
  res.json({ success: true, message: 'Study task deleted.' });
});

module.exports = {
  listPlans,
  createPlan,
  deletePlan,
  listTasks,
  createTask,
  updateTask,
  deleteTask
};
