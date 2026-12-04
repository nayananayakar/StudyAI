const { query } = require('../config/database');

async function createMaterial(data) {
  const result = await query(
    `INSERT INTO generated_materials (
      user_id, course_id, subject_id, module_id, topic_id, document_id,
      title, tool_type, content_markdown, structured_data,
      source_references, prompt_context, model_used, tokens_used, is_saved_to_library
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.userId,
      data.courseId || null,
      data.subjectId || null,
      data.moduleId || null,
      data.topicId || null,
      data.documentId || null,
      data.title.slice(0, 215),
      data.toolType,
      data.contentMarkdown,
      data.structuredData ? JSON.stringify(data.structuredData) : null,
      data.sourceReferences ? JSON.stringify(data.sourceReferences) : null,
      data.promptContext || null,
      data.modelUsed || null,
      data.tokensUsed || 0,
      data.isSavedToLibrary !== undefined ? (data.isSavedToLibrary ? 1 : 0) : 1
    ]
  );

  return findByIdForUser(result.insertId, data.userId);
}

async function listByUser(userId, filters = {}) {
  const conditions = ['gm.user_id = ?'];
  const params = [userId];

  if (filters.courseId) {
    conditions.push('gm.course_id = ?');
    params.push(Number(filters.courseId));
  }
  if (filters.subjectId) {
    conditions.push('gm.subject_id = ?');
    params.push(Number(filters.subjectId));
  }
  if (filters.moduleId) {
    conditions.push('gm.module_id = ?');
    params.push(Number(filters.moduleId));
  }
  if (filters.topicId) {
    conditions.push('gm.topic_id = ?');
    params.push(Number(filters.topicId));
  }
  if (filters.toolType) {
    conditions.push('gm.tool_type = ?');
    params.push(filters.toolType);
  }
  if (filters.search) {
    conditions.push('(gm.title LIKE ? OR gm.content_markdown LIKE ?)');
    const like = `%${filters.search}%`;
    params.push(like, like);
  }
  if (filters.libraryOnly) {
    conditions.push('gm.is_saved_to_library = 1');
  }

  const limit = Math.min(Number(filters.limit || 50), 100);
  return query(
    `SELECT gm.id, gm.user_id, gm.course_id, gm.subject_id, gm.module_id, gm.topic_id, gm.document_id,
            gm.title, gm.tool_type, LEFT(gm.content_markdown, 320) AS content_preview,
            gm.source_references, gm.model_used, gm.tokens_used, gm.is_saved_to_library,
            gm.created_at, gm.updated_at,
            c.title AS course_title, s.title AS subject_title, m.title AS module_title, t.title AS topic_title,
            d.original_name AS document_name
     FROM generated_materials gm
     LEFT JOIN courses c ON gm.course_id = c.id
     LEFT JOIN subjects s ON gm.subject_id = s.id
     LEFT JOIN modules m ON gm.module_id = m.id
     LEFT JOIN topics t ON gm.topic_id = t.id
     LEFT JOIN documents d ON gm.document_id = d.id
     WHERE ${conditions.join(' AND ')}
     ORDER BY gm.created_at DESC
     LIMIT ${limit}`,
    params
  );
}

async function findByIdForUser(materialId, userId) {
  const rows = await query(
    `SELECT gm.*,
            c.title AS course_title, s.title AS subject_title, m.title AS module_title, t.title AS topic_title,
            d.original_name AS document_name
     FROM generated_materials gm
     LEFT JOIN courses c ON gm.course_id = c.id
     LEFT JOIN subjects s ON gm.subject_id = s.id
     LEFT JOIN modules m ON gm.module_id = m.id
     LEFT JOIN topics t ON gm.topic_id = t.id
     LEFT JOIN documents d ON gm.document_id = d.id
     WHERE gm.id = ? AND gm.user_id = ? LIMIT 1`,
    [materialId, userId]
  );
  return rows[0] || null;
}

async function updateMaterial(materialId, userId, data) {
  const updates = [];
  const params = [];

  if (data.title !== undefined) {
    updates.push('title = ?');
    params.push(data.title.trim());
  }
  if (data.contentMarkdown !== undefined) {
    updates.push('content_markdown = ?');
    params.push(data.contentMarkdown);
  }
  if (data.courseId !== undefined) {
    updates.push('course_id = ?');
    params.push(data.courseId || null);
  }
  if (data.subjectId !== undefined) {
    updates.push('subject_id = ?');
    params.push(data.subjectId || null);
  }
  if (data.moduleId !== undefined) {
    updates.push('module_id = ?');
    params.push(data.moduleId || null);
  }
  if (data.topicId !== undefined) {
    updates.push('topic_id = ?');
    params.push(data.topicId || null);
  }
  if (data.isSavedToLibrary !== undefined) {
    updates.push('is_saved_to_library = ?');
    params.push(data.isSavedToLibrary ? 1 : 0);
  }

  if (updates.length > 0) {
    params.push(materialId, userId);
    await query(`UPDATE generated_materials SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`, params);
  }
  return findByIdForUser(materialId, userId);
}

async function deleteMaterial(materialId, userId) {
  const result = await query(
    'DELETE FROM generated_materials WHERE id = ? AND user_id = ?',
    [materialId, userId]
  );
  return result.affectedRows > 0;
}

module.exports = {
  createMaterial,
  listByUser,
  findByIdForUser,
  updateMaterial,
  deleteMaterial
};
