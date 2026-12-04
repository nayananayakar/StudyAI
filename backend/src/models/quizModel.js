const { query, withTransaction } = require('../config/database');

async function createQuizWithQuestions(data) {
  return withTransaction(async (conn) => {
    const [quizRes] = await conn.execute(
      `INSERT INTO quizzes (user_id, course_id, subject_id, topic_id, document_id, title, difficulty, question_count, source_references)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.userId,
        data.courseId || null,
        data.subjectId || null,
        data.topicId || null,
        data.documentId || null,
        data.title.slice(0, 215),
        data.difficulty || 'medium',
        data.questions.length,
        data.sourceReferences ? JSON.stringify(data.sourceReferences) : null
      ]
    );
    const quizId = quizRes.insertId;

    for (let i = 0; i < data.questions.length; i++) {
      const q = data.questions[i];
      await conn.execute(
        `INSERT INTO quiz_questions (quiz_id, topic_id, topic_label, question_text, options_json, correct_option_index, explanation, source_citation, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          quizId,
          q.topicId || data.topicId || null,
          q.topicLabel || null,
          q.questionText,
          JSON.stringify(q.options),
          q.correctOptionIndex,
          q.explanation || null,
          q.sourceCitation || null,
          i
        ]
      );
    }

    return quizId;
  });
}

async function listQuizzesForUser(userId, filters = {}) {
  const conditions = ['q.user_id = ?'];
  const params = [userId];

  if (filters.courseId) {
    conditions.push('q.course_id = ?');
    params.push(Number(filters.courseId));
  }
  if (filters.topicId) {
    conditions.push('q.topic_id = ?');
    params.push(Number(filters.topicId));
  }

  return query(
    `SELECT q.*, c.title AS course_title, t.title AS topic_title,
       (SELECT COUNT(*) FROM quiz_attempts qa WHERE qa.quiz_id = q.id) AS attempt_count,
       (SELECT MAX(qa.score_percentage) FROM quiz_attempts qa WHERE qa.quiz_id = q.id) AS best_score
     FROM quizzes q
     LEFT JOIN courses c ON q.course_id = c.id
     LEFT JOIN topics t ON q.topic_id = t.id
     WHERE ${conditions.join(' AND ')}
     ORDER BY q.created_at DESC`,
    params
  );
}

async function findQuizByIdForUser(quizId, userId) {
  const quizzes = await query(
    `SELECT q.*, c.title AS course_title, t.title AS topic_title
     FROM quizzes q
     LEFT JOIN courses c ON q.course_id = c.id
     LEFT JOIN topics t ON q.topic_id = t.id
     WHERE q.id = ? AND q.user_id = ? LIMIT 1`,
    [quizId, userId]
  );
  if (!quizzes[0]) return null;

  const questions = await query(
    `SELECT * FROM quiz_questions WHERE quiz_id = ? ORDER BY sort_order ASC, id ASC`,
    [quizId]
  );

  return {
    ...quizzes[0],
    questions: questions.map((q) => ({
      ...q,
      options: typeof q.options_json === 'string' ? JSON.parse(q.options_json) : q.options_json
    }))
  };
}

async function saveAttempt(data) {
  const result = await query(
    `INSERT INTO quiz_attempts (quiz_id, user_id, total_questions, correct_answers, score_percentage, answers_json, weak_topics_json, duration_seconds)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.quizId,
      data.userId,
      data.totalQuestions,
      data.correctAnswers,
      data.scorePercentage,
      JSON.stringify(data.answers),
      JSON.stringify(data.weakTopics || []),
      data.durationSeconds || 0
    ]
  );
  const rows = await query('SELECT * FROM quiz_attempts WHERE id = ? LIMIT 1', [result.insertId]);
  return rows[0];
}

async function listAttemptsForUser(userId, quizId = null) {
  const params = [userId];
  let filter = '';
  if (quizId) {
    filter = ' AND qa.quiz_id = ?';
    params.push(quizId);
  }
  return query(
    `SELECT qa.*, q.title AS quiz_title, q.difficulty, c.title AS course_title
     FROM quiz_attempts qa
     INNER JOIN quizzes q ON qa.quiz_id = q.id
     LEFT JOIN courses c ON q.course_id = c.id
     WHERE qa.user_id = ? ${filter}
     ORDER BY qa.completed_at DESC
     LIMIT 50`,
    params
  );
}

async function deleteQuiz(quizId, userId) {
  const result = await query('DELETE FROM quizzes WHERE id = ? AND user_id = ?', [quizId, userId]);
  return result.affectedRows > 0;
}

module.exports = {
  createQuizWithQuestions,
  listQuizzesForUser,
  findQuizByIdForUser,
  saveAttempt,
  listAttemptsForUser,
  deleteQuiz
};
