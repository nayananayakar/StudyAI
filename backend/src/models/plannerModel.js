const { query, withTransaction } = require('../config/database');

async function createPlanWithTasks(userId, planData, tasks) {
  return withTransaction(async (conn) => {
    const [planResult] = await conn.execute(
      `INSERT INTO study_plans (user_id, course_id, title, exam_date, daily_study_hours, preferred_start_time, status)
       VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      [
        userId,
        planData.courseId || null,
        planData.title.trim(),
        planData.examDate,
        planData.dailyStudyHours,
        planData.preferredStartTime || '18:00:00'
      ]
    );
    const planId = planResult.insertId;

    for (const task of tasks) {
      await conn.execute(
        `INSERT INTO study_tasks (plan_id, user_id, course_id, topic_id, title, task_type, scheduled_date, start_time, duration_minutes, reminder_enabled, reminder_time, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          planId,
          userId,
          task.courseId || planData.courseId || null,
          task.topicId || null,
          task.title,
          task.taskType || 'study',
          task.scheduledDate,
          task.startTime || planData.preferredStartTime || '18:00:00',
          task.durationMinutes || 60,
          task.reminderEnabled !== false ? 1 : 0,
          task.reminderTime || null,
          task.notes || null
        ]
      );
    }

    return planId;
  });
}

async function listPlansForUser(userId) {
  return query(
    `SELECT sp.*, c.title AS course_title,
       (SELECT COUNT(*) FROM study_tasks st WHERE st.plan_id = sp.id) AS total_tasks,
       (SELECT COUNT(*) FROM study_tasks st WHERE st.plan_id = sp.id AND st.status = 'completed') AS completed_tasks
     FROM study_plans sp
     LEFT JOIN courses c ON sp.course_id = c.id
     WHERE sp.user_id = ?
     ORDER BY sp.exam_date ASC, sp.created_at DESC`,
    [userId]
  );
}

async function findPlanByIdForUser(planId, userId) {
  const rows = await query(
    `SELECT sp.*, c.title AS course_title
     FROM study_plans sp
     LEFT JOIN courses c ON sp.course_id = c.id
     WHERE sp.id = ? AND sp.user_id = ? LIMIT 1`,
    [planId, userId]
  );
  return rows[0] || null;
}

async function listTasksForUser(userId, filters = {}) {
  const conditions = ['st.user_id = ?'];
  const params = [userId];

  if (filters.planId) {
    conditions.push('st.plan_id = ?');
    params.push(Number(filters.planId));
  }
  if (filters.status) {
    conditions.push('st.status = ?');
    params.push(filters.status);
  }
  if (filters.dateFrom) {
    conditions.push('st.scheduled_date >= ?');
    params.push(filters.dateFrom);
  }
  if (filters.dateTo) {
    conditions.push('st.scheduled_date <= ?');
    params.push(filters.dateTo);
  }

  return query(
    `SELECT st.*, sp.title AS plan_title, sp.exam_date, c.title AS course_title, t.title AS topic_title
     FROM study_tasks st
     INNER JOIN study_plans sp ON st.plan_id = sp.id
     LEFT JOIN courses c ON st.course_id = c.id
     LEFT JOIN topics t ON st.topic_id = t.id
     WHERE ${conditions.join(' AND ')}
     ORDER BY st.scheduled_date ASC, st.start_time ASC, st.id ASC`,
    params
  );
}

async function createTask(userId, planId, data) {
  const result = await query(
    `INSERT INTO study_tasks (plan_id, user_id, course_id, topic_id, title, task_type, scheduled_date, start_time, duration_minutes, reminder_enabled, reminder_time, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      planId,
      userId,
      data.courseId || null,
      data.topicId || null,
      data.title.trim(),
      data.taskType || 'study',
      data.scheduledDate,
      data.startTime || '18:00:00',
      data.durationMinutes || 60,
      data.reminderEnabled !== false ? 1 : 0,
      data.reminderTime || null,
      data.notes || null
    ]
  );
  const rows = await query('SELECT * FROM study_tasks WHERE id = ? LIMIT 1', [result.insertId]);
  return rows[0];
}

async function updateTask(taskId, userId, data) {
  const updates = [];
  const params = [];

  if (data.status !== undefined) {
    updates.push('status = ?');
    params.push(data.status);
    updates.push(data.status === 'completed' ? 'completed_at = UTC_TIMESTAMP()' : 'completed_at = NULL');
  }
  if (data.scheduledDate !== undefined) {
    updates.push('scheduled_date = ?');
    params.push(data.scheduledDate);
  }
  if (data.startTime !== undefined) {
    updates.push('start_time = ?');
    params.push(data.startTime);
  }
  if (data.durationMinutes !== undefined) {
    updates.push('duration_minutes = ?');
    params.push(data.durationMinutes);
  }
  if (data.reminderEnabled !== undefined) {
    updates.push('reminder_enabled = ?');
    params.push(data.reminderEnabled ? 1 : 0);
  }
  if (data.notes !== undefined) {
    updates.push('notes = ?');
    params.push(data.notes);
  }

  if (updates.length === 0) return null;
  params.push(taskId, userId);
  const res = await query(`UPDATE study_tasks SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`, params);
  if (res.affectedRows === 0) return null;
  const rows = await query('SELECT * FROM study_tasks WHERE id = ? LIMIT 1', [taskId]);
  return rows[0];
}

async function deletePlan(planId, userId) {
  const res = await query('DELETE FROM study_plans WHERE id = ? AND user_id = ?', [planId, userId]);
  return res.affectedRows > 0;
}

async function deleteTask(taskId, userId) {
  const res = await query('DELETE FROM study_tasks WHERE id = ? AND user_id = ?', [taskId, userId]);
  return res.affectedRows > 0;
}

module.exports = {
  createPlanWithTasks,
  listPlansForUser,
  findPlanByIdForUser,
  listTasksForUser,
  createTask,
  updateTask,
  deletePlan,
  deleteTask
};
