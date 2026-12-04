const ApiError = require('../utils/ApiError');
const plannerModel = require('../models/plannerModel');
const courseModel = require('../models/courseModel');
const progressModel = require('../models/progressModel');

function formatIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

function buildScheduleTasks({ topics, examDateStr, dailyStudyHours, preferredStartTime, courseId }) {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const examDate = new Date(`${examDateStr}T00:00:00Z`);

  const diffDays = Math.max(Math.ceil((examDate - today) / (1000 * 60 * 60 * 24)), 1);
  const scheduleDays = Math.min(diffDays, 30);
  const dailyMinutesBudget = Math.max(Math.round(dailyStudyHours * 60), 45);

  const tasks = [];
  const queue = topics.length > 0
    ? topics
    : [{ id: null, course_id: courseId || null, title: 'Core Concept Review & Past Papers', estimated_hours: 1.5, status: 'pending' }];

  let topicIdx = 0;

  for (let dayOffset = 0; dayOffset < scheduleDays; dayOffset++) {
    const slotDate = new Date(today.getTime() + dayOffset * 86400000);
    const scheduledDate = formatIsoDate(slotDate);
    let remainingMinutes = dailyMinutesBudget;

    // Reserve final day before exam for revision & mock quiz
    if (dayOffset === scheduleDays - 1 && scheduleDays > 1) {
      tasks.push({
        courseId,
        topicId: null,
        title: 'Final Pre-Exam Rapid Revision & Formula Check',
        taskType: 'revision',
        scheduledDate,
        startTime: preferredStartTime,
        durationMinutes: Math.min(remainingMinutes, 90),
        reminderEnabled: true,
        reminderTime: `${scheduledDate} ${preferredStartTime.slice(0, 5)}:00`
      });
      continue;
    }

    while (remainingMinutes >= 30 && topicIdx < queue.length) {
      const topic = queue[topicIdx];
      const neededMinutes = Math.min(Math.max(Math.round((Number(topic.estimated_hours) || 1.5) * 60), 45), remainingMinutes);
      const isRevision = topic.status === 'needs_revision';

      tasks.push({
        courseId: topic.course_id || courseId || null,
        topicId: topic.id || null,
        title: isRevision ? `Revise Weak Topic: ${topic.title}` : `Study: ${topic.title}`,
        taskType: isRevision ? 'revision' : 'study',
        scheduledDate,
        startTime: preferredStartTime,
        durationMinutes: neededMinutes,
        reminderEnabled: true,
        reminderTime: `${scheduledDate} ${preferredStartTime.slice(0, 5)}:00`
      });

      remainingMinutes -= neededMinutes;
      topicIdx += 1;
    }

    // Add periodic revision or quiz check when all topics are scheduled
    if (topicIdx >= queue.length && remainingMinutes >= 45) {
      tasks.push({
        courseId,
        topicId: null,
        title: dayOffset % 2 === 0 ? 'Spaced Repetition Revision Session' : 'Timed Practice Quiz & Weak Area Drill',
        taskType: dayOffset % 2 === 0 ? 'revision' : 'quiz',
        scheduledDate,
        startTime: preferredStartTime,
        durationMinutes: Math.min(remainingMinutes, 60),
        reminderEnabled: true,
        reminderTime: `${scheduledDate} ${preferredStartTime.slice(0, 5)}:00`
      });
    }
  }

  return tasks;
}

async function createSmartStudyPlan(userId, payload) {
  if (payload.courseId) {
    const course = await courseModel.findCourseByIdForUser(payload.courseId, userId);
    if (!course) {
      throw new ApiError(404, 'Selected course was not found.', 'COURSE_NOT_FOUND');
    }
  }

  const pendingTopics = await courseModel.listPendingTopicsForUser(userId, payload.courseId || null);
  const generatedTasks = buildScheduleTasks({
    topics: pendingTopics,
    examDateStr: payload.examDate,
    dailyStudyHours: payload.dailyStudyHours,
    preferredStartTime: payload.preferredStartTime || '18:00:00',
    courseId: payload.courseId || null
  });

  const planId = await plannerModel.createPlanWithTasks(userId, payload, generatedTasks);
  const plan = await plannerModel.findPlanByIdForUser(planId, userId);
  const tasks = await plannerModel.listTasksForUser(userId, { planId });

  return { plan, tasks };
}

async function updateTaskAndProgress(taskId, userId, payload) {
  const updated = await plannerModel.updateTask(taskId, userId, payload);
  if (!updated) {
    throw new ApiError(404, 'Study task not found.', 'TASK_NOT_FOUND');
  }

  if (payload.status === 'completed') {
    await progressModel.upsertTopicProgress({
      userId,
      courseId: updated.course_id,
      topicId: updated.topic_id,
      completionPercentage: updated.topic_id ? 100 : 0,
      studyMinutesDelta: updated.duration_minutes || 30
    });

    if (updated.topic_id) {
      await courseModel.updateTopic(updated.topic_id, userId, { status: 'completed' }).catch(() => {});
    }
  }

  return updated;
}

module.exports = {
  buildScheduleTasks,
  createSmartStudyPlan,
  updateTaskAndProgress
};
