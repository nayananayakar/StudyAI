const { query } = require('../config/database');

async function createFlashcardsBulk(userId, metadata, cards) {
  const createdIds = [];
  for (const card of cards) {
    const result = await query(
      `INSERT INTO flashcards (
        user_id, course_id, subject_id, topic_id, document_id,
        deck_name, front_text, back_text, hint_text, source_citation
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        metadata.courseId || null,
        metadata.subjectId || null,
        metadata.topicId || null,
        metadata.documentId || null,
        (metadata.deckName || 'General Deck').slice(0, 175),
        card.frontText,
        card.backText,
        card.hintText || null,
        card.sourceCitation || null
      ]
    );
    createdIds.push(result.insertId);
  }

  if (createdIds.length === 0) return [];
  const placeholders = createdIds.map(() => '?').join(', ');
  return query(`SELECT * FROM flashcards WHERE id IN (${placeholders})`, createdIds);
}

async function listFlashcardsForUser(userId, filters = {}) {
  const conditions = ['f.user_id = ?'];
  const params = [userId];

  if (filters.courseId) {
    conditions.push('f.course_id = ?');
    params.push(Number(filters.courseId));
  }
  if (filters.topicId) {
    conditions.push('f.topic_id = ?');
    params.push(Number(filters.topicId));
  }
  if (filters.deckName) {
    conditions.push('f.deck_name = ?');
    params.push(filters.deckName);
  }
  if (filters.difficulty) {
    conditions.push('f.difficulty_rating = ?');
    params.push(filters.difficulty);
  }
  if (filters.dueOnly) {
    conditions.push('(f.next_review_at IS NULL OR f.next_review_at <= UTC_TIMESTAMP())');
  }

  return query(
    `SELECT f.*, c.title AS course_title, t.title AS topic_title
     FROM flashcards f
     LEFT JOIN courses c ON f.course_id = c.id
     LEFT JOIN topics t ON f.topic_id = t.id
     WHERE ${conditions.join(' AND ')}
     ORDER BY FIELD(f.difficulty_rating, 'difficult', 'new', 'easy'), f.created_at DESC`,
    params
  );
}

async function recordReview(flashcardId, userId, rating) {
  // Easy -> review in 3 days; Difficult -> review in 12 hours
  const hoursToAdd = rating === 'easy' ? 72 : 12;
  const result = await query(
    `UPDATE flashcards
     SET difficulty_rating = ?,
         review_count = review_count + 1,
         last_reviewed_at = UTC_TIMESTAMP(),
         next_review_at = DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? HOUR)
     WHERE id = ? AND user_id = ?`,
    [rating, hoursToAdd, flashcardId, userId]
  );
  if (result.affectedRows === 0) return null;
  const rows = await query('SELECT * FROM flashcards WHERE id = ? LIMIT 1', [flashcardId]);
  return rows[0];
}

async function deleteFlashcard(flashcardId, userId) {
  const result = await query('DELETE FROM flashcards WHERE id = ? AND user_id = ?', [flashcardId, userId]);
  return result.affectedRows > 0;
}

module.exports = {
  createFlashcardsBulk,
  listFlashcardsForUser,
  recordReview,
  deleteFlashcard
};
