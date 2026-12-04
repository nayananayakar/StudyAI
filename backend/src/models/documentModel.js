const { query, withTransaction } = require('../config/database');

async function createDocument(docData) {
  return withTransaction(async (conn) => {
    const [result] = await conn.execute(
      `INSERT INTO documents (
        user_id, course_id, subject_id, module_id, topic_id,
        original_name, stored_name, storage_path, mime_type, file_extension,
        file_size_bytes, document_category, extraction_status, extraction_method,
        ocr_confidence, page_count, extracted_text, extraction_warnings
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        docData.userId,
        docData.courseId || null,
        docData.subjectId || null,
        docData.moduleId || null,
        docData.topicId || null,
        docData.originalName,
        docData.storedName,
        docData.storagePath,
        docData.mimeType,
        docData.fileExtension,
        docData.fileSizeBytes,
        docData.documentCategory || 'notes',
        docData.extractionStatus || 'pending',
        docData.extractionMethod || 'none',
        docData.ocrConfidence !== undefined ? docData.ocrConfidence : null,
        docData.pageCount || 1,
        docData.extractedText || null,
        docData.extractionWarnings || null
      ]
    );

    const documentId = result.insertId;

    if (Array.isArray(docData.chunks) && docData.chunks.length > 0) {
      const BATCH_SIZE = 100;
      for (let i = 0; i < docData.chunks.length; i += BATCH_SIZE) {
        const batch = docData.chunks.slice(i, i + BATCH_SIZE);
        const placeholders = batch.map(() => '(?, ?, ?, ?, ?, ?)').join(', ');
        const params = [];
        for (const chunk of batch) {
          params.push(
            documentId,
            docData.userId,
            chunk.pageNumber || 1,
            chunk.chunkIndex,
            chunk.content,
            chunk.tokenEstimate
          );
        }
        await conn.execute(
          `INSERT INTO document_chunks (document_id, user_id, page_number, chunk_index, content, token_estimate)
           VALUES ${placeholders}`,
          params
        );
      }
    }

    const [rows] = await conn.execute(
      `SELECT d.*, c.title AS course_title, s.title AS subject_title, m.title AS module_title, t.title AS topic_title
       FROM documents d
       LEFT JOIN courses c ON d.course_id = c.id
       LEFT JOIN subjects s ON d.subject_id = s.id
       LEFT JOIN modules m ON d.module_id = m.id
       LEFT JOIN topics t ON d.topic_id = t.id
       WHERE d.id = ? LIMIT 1`,
      [documentId]
    );

    return rows[0];
  });
}

async function listByUser(userId, filters = {}) {
  const conditions = ['d.user_id = ?'];
  const params = [userId];

  if (filters.courseId) {
    conditions.push('d.course_id = ?');
    params.push(Number(filters.courseId));
  }
  if (filters.subjectId) {
    conditions.push('d.subject_id = ?');
    params.push(Number(filters.subjectId));
  }
  if (filters.moduleId) {
    conditions.push('d.module_id = ?');
    params.push(Number(filters.moduleId));
  }
  if (filters.topicId) {
    conditions.push('d.topic_id = ?');
    params.push(Number(filters.topicId));
  }
  if (filters.category) {
    conditions.push('d.document_category = ?');
    params.push(filters.category);
  }
  if (filters.unassignedOnly) {
    conditions.push('d.course_id IS NULL');
  }

  const limit = Math.min(Number(filters.limit || 50), 100);
  const rows = await query(
    `SELECT d.id, d.user_id, d.course_id, d.subject_id, d.module_id, d.topic_id,
            d.original_name, d.mime_type, d.file_extension, d.file_size_bytes,
            d.document_category, d.extraction_status, d.extraction_method,
            d.ocr_confidence, d.page_count, d.extraction_warnings,
            LEFT(d.extracted_text, 400) AS text_preview,
            d.created_at, d.updated_at,
            c.title AS course_title, s.title AS subject_title, m.title AS module_title, t.title AS topic_title
     FROM documents d
     LEFT JOIN courses c ON d.course_id = c.id
     LEFT JOIN subjects s ON d.subject_id = s.id
     LEFT JOIN modules m ON d.module_id = m.id
     LEFT JOIN topics t ON d.topic_id = t.id
     WHERE ${conditions.join(' AND ')}
     ORDER BY d.created_at DESC
     LIMIT ${limit}`,
    params
  );

  return rows;
}

async function findByIdForUser(documentId, userId) {
  const rows = await query(
    `SELECT d.*, c.title AS course_title, s.title AS subject_title, m.title AS module_title, t.title AS topic_title
     FROM documents d
     LEFT JOIN courses c ON d.course_id = c.id
     LEFT JOIN subjects s ON d.subject_id = s.id
     LEFT JOIN modules m ON d.module_id = m.id
     LEFT JOIN topics t ON d.topic_id = t.id
     WHERE d.id = ? AND d.user_id = ?
     LIMIT 1`,
    [documentId, userId]
  );
  return rows[0] || null;
}

async function findChunksByDocumentIds(documentIds, userId) {
  if (!Array.isArray(documentIds) || documentIds.length === 0) return [];
  const placeholders = documentIds.map(() => '?').join(', ');
  return query(
    `SELECT dc.*, d.original_name
     FROM document_chunks dc
     INNER JOIN documents d ON dc.document_id = d.id
     WHERE dc.user_id = ? AND dc.document_id IN (${placeholders})
     ORDER BY dc.document_id ASC, dc.chunk_index ASC`,
    [userId, ...documentIds]
  );
}

async function updateDocumentAssignment(documentId, userId, { courseId, subjectId, moduleId, topicId, documentCategory }) {
  const updates = [];
  const params = [];

  if (courseId !== undefined) {
    updates.push('course_id = ?');
    params.push(courseId || null);
  }
  if (subjectId !== undefined) {
    updates.push('subject_id = ?');
    params.push(subjectId || null);
  }
  if (moduleId !== undefined) {
    updates.push('module_id = ?');
    params.push(moduleId || null);
  }
  if (topicId !== undefined) {
    updates.push('topic_id = ?');
    params.push(topicId || null);
  }
  if (documentCategory !== undefined) {
    updates.push('document_category = ?');
    params.push(documentCategory);
  }

  if (updates.length === 0) {
    return findByIdForUser(documentId, userId);
  }

  params.push(documentId, userId);
  await query(`UPDATE documents SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`, params);
  return findByIdForUser(documentId, userId);
}

async function deleteByIdForUser(documentId, userId) {
  const doc = await findByIdForUser(documentId, userId);
  if (!doc) return null;
  await query('DELETE FROM documents WHERE id = ? AND user_id = ?', [documentId, userId]);
  return doc;
}

module.exports = {
  createDocument,
  listByUser,
  findByIdForUser,
  findChunksByDocumentIds,
  updateDocumentAssignment,
  deleteByIdForUser
};
