const { query } = require('../config/database');

async function upsertTopicProgress({
  userId,
  courseId = null,
  subjectId = null,
  topicId = null,
  completionPercentage = 0,
  quizAverage = null,
  studyMinutesDelta = 0,
  isWeakTopic = false
}) {
  const existing = await query(
    `SELECT * FROM progress
     WHERE user_id = ?
       AND (course_id <=> ?)
       AND (subject_id <=> ?)
       AND (topic_id <=> ?)
     LIMIT 1`,
    [userId, courseId, subjectId, topicId]
  );

  if (existing[0]) {
    const prev = existing[0];
    const nextQuizAvg = quizAverage !== null
      ? (prev.quiz_average !== null ? Number(((Number(prev.quiz_average) + Number(quizAverage)) / 2).toFixed(2)) : quizAverage)
      : prev.quiz_average;

    await query(
      `UPDATE progress
       SET completion_percentage = GREATEST(completion_percentage, ?),
           quiz_average = ?,
           study_minutes_logged = study_minutes_logged + ?,
           is_weak_topic = ?,
           last_activity_at = UTC_TIMESTAMP()
       WHERE id = ?`,
      [
        completionPercentage,
        nextQuizAvg,
        studyMinutesDelta,
        isWeakTopic ? 1 : 0,
        prev.id
      ]
    );
    return;
  }

  await query(
    `INSERT INTO progress (user_id, course_id, subject_id, topic_id, completion_percentage, quiz_average, study_minutes_logged, is_weak_topic)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [userId, courseId, subjectId, topicId, completionPercentage, quizAverage, studyMinutesDelta, isWeakTopic ? 1 : 0]
  );
}

async function getAnalyticsForUser(userId) {
  const [courseStats, subjectStats, topicCounts, quizTrend, weakTopics, taskActivity, recentMaterials, recentDocuments] = await Promise.all([
    query(
      `SELECT c.id, c.title, c.code, c.color_hex, c.exam_date,
         COUNT(t.id) AS total_topics,
         SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) AS completed_topics,
         SUM(CASE WHEN t.status = 'needs_revision' THEN 1 ELSE 0 END) AS revision_topics
       FROM courses c
       LEFT JOIN topics t ON t.course_id = c.id
       WHERE c.user_id = ?
       GROUP BY c.id
       ORDER BY c.created_at DESC`,
      [userId]
    ),
    query(
      `SELECT s.id, s.title, c.title AS course_title,
         COUNT(t.id) AS total_topics,
         SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) AS completed_topics
       FROM subjects s
       INNER JOIN courses c ON s.course_id = c.id
       LEFT JOIN topics t ON t.subject_id = s.id
       WHERE s.user_id = ?
       GROUP BY s.id`,
      [userId]
    ),
    query(
      `SELECT
         COUNT(*) AS total_topics,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_topics,
         SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress_topics,
         SUM(CASE WHEN status = 'needs_revision' THEN 1 ELSE 0 END) AS needs_revision_topics,
         SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_topics
       FROM topics
       WHERE user_id = ?`,
      [userId]
    ),
    query(
      `SELECT qa.id, q.title AS quiz_title, qa.score_percentage, qa.correct_answers, qa.total_questions, qa.completed_at
       FROM quiz_attempts qa
       INNER JOIN quizzes q ON qa.quiz_id = q.id
       WHERE qa.user_id = ?
       ORDER BY qa.completed_at ASC
       LIMIT 15`,
      [userId]
    ),
    query(
      `SELECT p.id, p.topic_id, p.course_id, p.quiz_average, t.title AS topic_title, c.title AS course_title
       FROM progress p
       LEFT JOIN topics t ON p.topic_id = t.id
       LEFT JOIN courses c ON p.course_id = c.id
       WHERE p.user_id = ? AND p.is_weak_topic = 1
       ORDER BY p.last_activity_at DESC`,
      [userId]
    ),
    query(
      `SELECT DATE_FORMAT(scheduled_date, '%Y-%m-%d') AS day,
         SUM(CASE WHEN status = 'completed' THEN duration_minutes ELSE 0 END) AS completed_minutes,
         SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_tasks,
         COUNT(*) AS total_tasks
       FROM study_tasks
       WHERE user_id = ? AND scheduled_date >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)
       GROUP BY DATE_FORMAT(scheduled_date, '%Y-%m-%d')
       ORDER BY day ASC`,
      [userId]
    ),
    query(
      `SELECT id, title, tool_type, created_at FROM generated_materials WHERE user_id = ? ORDER BY created_at DESC LIMIT 6`,
      [userId]
    ),
    query(
      `SELECT id, original_name, file_extension, extraction_status, created_at FROM documents WHERE user_id = ? ORDER BY created_at DESC LIMIT 6`,
      [userId]
    )
  ]);

  return {
    courseStats,
    subjectStats,
    topicSummary: topicCounts[0] || {
      total_topics: 0,
      completed_topics: 0,
      in_progress_topics: 0,
      needs_revision_topics: 0,
      pending_topics: 0
    },
    quizTrend,
    weakTopics,
    taskActivity,
    recentMaterials,
    recentDocuments
  };
}

module.exports = {
  upsertTopicProgress,
  getAnalyticsForUser
};
