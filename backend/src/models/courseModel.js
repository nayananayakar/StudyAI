const { query, withTransaction } = require('../config/database');

async function listCoursesForUser(userId) {
  return query(
    `SELECT c.*,
       (SELECT COUNT(*) FROM subjects s WHERE s.course_id = c.id) AS subject_count,
       (SELECT COUNT(*) FROM topics t WHERE t.course_id = c.id) AS total_topics,
       (SELECT COUNT(*) FROM topics t WHERE t.course_id = c.id AND t.status = 'completed') AS completed_topics,
       (SELECT COUNT(*) FROM documents d WHERE d.course_id = c.id) AS document_count
     FROM courses c
     WHERE c.user_id = ?
     ORDER BY c.created_at DESC`,
    [userId]
  );
}

async function findCourseByIdForUser(courseId, userId) {
  const rows = await query(
    'SELECT * FROM courses WHERE id = ? AND user_id = ? LIMIT 1',
    [courseId, userId]
  );
  return rows[0] || null;
}

async function createCourse(userId, data) {
  const result = await query(
    `INSERT INTO courses (user_id, title, code, description, term, exam_date, color_hex, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      data.title.trim(),
      data.code || null,
      data.description || null,
      data.term || null,
      data.examDate || null,
      data.colorHex || '#7656B8',
      data.status || 'active'
    ]
  );
  return findCourseByIdForUser(result.insertId, userId);
}

async function updateCourse(courseId, userId, data) {
  const map = {
    title: 'title',
    code: 'code',
    description: 'description',
    term: 'term',
    examDate: 'exam_date',
    colorHex: 'color_hex',
    status: 'status'
  };
  const updates = [];
  const params = [];
  for (const [k, col] of Object.entries(map)) {
    if (data[k] !== undefined) {
      updates.push(`${col} = ?`);
      params.push(data[k]);
    }
  }
  if (updates.length === 0) return findCourseByIdForUser(courseId, userId);
  params.push(courseId, userId);
  await query(`UPDATE courses SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`, params);
  return findCourseByIdForUser(courseId, userId);
}

async function deleteCourse(courseId, userId) {
  const result = await query('DELETE FROM courses WHERE id = ? AND user_id = ?', [courseId, userId]);
  return result.affectedRows > 0;
}

// Subjects
async function listSubjectsByCourse(courseId, userId) {
  return query(
    `SELECT s.*,
       (SELECT COUNT(*) FROM topics t WHERE t.subject_id = s.id) AS total_topics,
       (SELECT COUNT(*) FROM topics t WHERE t.subject_id = s.id AND t.status = 'completed') AS completed_topics
     FROM subjects s
     WHERE s.course_id = ? AND s.user_id = ?
     ORDER BY s.sort_order ASC, s.id ASC`,
    [courseId, userId]
  );
}

async function findSubjectByIdForUser(subjectId, userId) {
  const rows = await query('SELECT * FROM subjects WHERE id = ? AND user_id = ? LIMIT 1', [subjectId, userId]);
  return rows[0] || null;
}

async function createSubject(userId, courseId, data) {
  const result = await query(
    `INSERT INTO subjects (course_id, user_id, title, code, description, sort_order)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [courseId, userId, data.title.trim(), data.code || null, data.description || null, data.sortOrder || 0]
  );
  return findSubjectByIdForUser(result.insertId, userId);
}

async function updateSubject(subjectId, userId, data) {
  const updates = [];
  const params = [];
  if (data.title !== undefined) {
    updates.push('title = ?');
    params.push(data.title.trim());
  }
  if (data.code !== undefined) {
    updates.push('code = ?');
    params.push(data.code || null);
  }
  if (data.description !== undefined) {
    updates.push('description = ?');
    params.push(data.description || null);
  }
  if (data.sortOrder !== undefined) {
    updates.push('sort_order = ?');
    params.push(data.sortOrder);
  }
  if (updates.length > 0) {
    params.push(subjectId, userId);
    await query(`UPDATE subjects SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`, params);
  }
  return findSubjectByIdForUser(subjectId, userId);
}

async function deleteSubject(subjectId, userId) {
  const result = await query('DELETE FROM subjects WHERE id = ? AND user_id = ?', [subjectId, userId]);
  return result.affectedRows > 0;
}

// Syllabi, Modules, Topics
async function listSyllabiByCourse(courseId, userId) {
  return query(
    `SELECT sy.*, s.title AS subject_title
     FROM syllabi sy
     LEFT JOIN subjects s ON sy.subject_id = s.id
     WHERE sy.course_id = ? AND sy.user_id = ?
     ORDER BY sy.created_at DESC`,
    [courseId, userId]
  );
}

async function createSyllabusWithStructure({ userId, courseId, subjectId, documentId, title, rawText, modulesData }) {
  return withTransaction(async (conn) => {
    const [syResult] = await conn.execute(
      `INSERT INTO syllabi (user_id, course_id, subject_id, document_id, title, raw_text, extracted_json, is_parsed)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        courseId,
        subjectId || null,
        documentId || null,
        title.trim(),
        rawText || null,
        JSON.stringify(modulesData || []),
        Array.isArray(modulesData) && modulesData.length > 0 ? 1 : 0
      ]
    );
    const syllabusId = syResult.insertId;

    const createdModules = [];
    if (Array.isArray(modulesData)) {
      for (let i = 0; i < modulesData.length; i++) {
        const mod = modulesData[i];
        const [modResult] = await conn.execute(
          `INSERT INTO modules (user_id, course_id, subject_id, syllabus_id, title, description, module_number)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            userId,
            courseId,
            subjectId || null,
            syllabusId,
            mod.title,
            mod.description || null,
            mod.moduleNumber || i + 1
          ]
        );
        const moduleId = modResult.insertId;
        const createdTopics = [];

        if (Array.isArray(mod.topics)) {
          for (let j = 0; j < mod.topics.length; j++) {
            const topic = mod.topics[j];
            const [topicResult] = await conn.execute(
              `INSERT INTO topics (user_id, course_id, subject_id, module_id, title, description, priority, estimated_hours, sort_order)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                userId,
                courseId,
                subjectId || null,
                moduleId,
                topic.title,
                topic.description || null,
                topic.priority || 'medium',
                topic.estimatedHours || 1.5,
                j
              ]
            );
            createdTopics.push({ id: topicResult.insertId, ...topic });
          }
        }
        createdModules.push({ id: moduleId, ...mod, topics: createdTopics });
      }
    }

    return { syllabusId, modules: createdModules };
  });
}

async function listModulesWithTopics(courseId, userId) {
  const modules = await query(
    `SELECT m.*, s.title AS subject_title
     FROM modules m
     LEFT JOIN subjects s ON m.subject_id = s.id
     WHERE m.course_id = ? AND m.user_id = ?
     ORDER BY m.module_number ASC, m.id ASC`,
    [courseId, userId]
  );

  const topics = await query(
    `SELECT t.*, s.title AS subject_title
     FROM topics t
     LEFT JOIN subjects s ON t.subject_id = s.id
     WHERE t.course_id = ? AND t.user_id = ?
     ORDER BY t.sort_order ASC, t.id ASC`,
    [courseId, userId]
  );

  const topicsByModule = new Map();
  const unassignedTopics = [];
  for (const topic of topics) {
    if (topic.module_id) {
      if (!topicsByModule.has(topic.module_id)) {
        topicsByModule.set(topic.module_id, []);
      }
      topicsByModule.get(topic.module_id).push(topic);
    } else {
      unassignedTopics.push(topic);
    }
  }

  return {
    modules: modules.map((m) => ({
      ...m,
      topics: topicsByModule.get(m.id) || []
    })),
    unassignedTopics
  };
}

async function createModule(userId, courseId, data) {
  const result = await query(
    `INSERT INTO modules (user_id, course_id, subject_id, title, description, module_number)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      userId,
      courseId,
      data.subjectId || null,
      data.title.trim(),
      data.description || null,
      data.moduleNumber || 1
    ]
  );
  const rows = await query('SELECT * FROM modules WHERE id = ? LIMIT 1', [result.insertId]);
  return rows[0];
}

async function updateModule(moduleId, userId, data) {
  const updates = [];
  const params = [];
  if (data.title !== undefined) {
    updates.push('title = ?');
    params.push(data.title.trim());
  }
  if (data.description !== undefined) {
    updates.push('description = ?');
    params.push(data.description);
  }
  if (data.moduleNumber !== undefined) {
    updates.push('module_number = ?');
    params.push(data.moduleNumber);
  }
  if (data.subjectId !== undefined) {
    updates.push('subject_id = ?');
    params.push(data.subjectId || null);
  }
  if (updates.length > 0) {
    params.push(moduleId, userId);
    await query(`UPDATE modules SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`, params);
  }
  const rows = await query('SELECT * FROM modules WHERE id = ? AND user_id = ? LIMIT 1', [moduleId, userId]);
  return rows[0] || null;
}

async function deleteModule(moduleId, userId) {
  const result = await query('DELETE FROM modules WHERE id = ? AND user_id = ?', [moduleId, userId]);
  return result.affectedRows > 0;
}

async function findTopicByIdForUser(topicId, userId) {
  const rows = await query(
    `SELECT t.*, c.title AS course_title, s.title AS subject_title, m.title AS module_title
     FROM topics t
     LEFT JOIN courses c ON t.course_id = c.id
     LEFT JOIN subjects s ON t.subject_id = s.id
     LEFT JOIN modules m ON t.module_id = m.id
     WHERE t.id = ? AND t.user_id = ? LIMIT 1`,
    [topicId, userId]
  );
  return rows[0] || null;
}

async function createTopic(userId, courseId, data) {
  const result = await query(
    `INSERT INTO topics (user_id, course_id, subject_id, module_id, title, description, status, priority, estimated_hours, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      courseId,
      data.subjectId || null,
      data.moduleId || null,
      data.title.trim(),
      data.description || null,
      data.status || 'pending',
      data.priority || 'medium',
      data.estimatedHours || 1.5,
      data.sortOrder || 0
    ]
  );
  return findTopicByIdForUser(result.insertId, userId);
}

async function updateTopic(topicId, userId, data) {
  const map = {
    title: 'title',
    description: 'description',
    status: 'status',
    priority: 'priority',
    estimatedHours: 'estimated_hours',
    moduleId: 'module_id',
    subjectId: 'subject_id'
  };
  const updates = [];
  const params = [];
  for (const [k, col] of Object.entries(map)) {
    if (data[k] !== undefined) {
      updates.push(`${col} = ?`);
      params.push(data[k]);
    }
  }
  if (updates.length > 0) {
    params.push(topicId, userId);
    await query(`UPDATE topics SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`, params);
  }
  return findTopicByIdForUser(topicId, userId);
}

async function deleteTopic(topicId, userId) {
  const result = await query('DELETE FROM topics WHERE id = ? AND user_id = ?', [topicId, userId]);
  return result.affectedRows > 0;
}

async function listPendingTopicsForUser(userId, courseId = null) {
  const params = [userId];
  let filter = '';
  if (courseId) {
    filter = ' AND t.course_id = ?';
    params.push(courseId);
  }
  return query(
    `SELECT t.*, c.title AS course_title, s.title AS subject_title
     FROM topics t
     INNER JOIN courses c ON t.course_id = c.id
     LEFT JOIN subjects s ON t.subject_id = s.id
     WHERE t.user_id = ? AND t.status IN ('pending', 'in_progress', 'needs_revision') ${filter}
     ORDER BY FIELD(t.priority, 'high', 'medium', 'low'), t.sort_order ASC, t.id ASC`,
    params
  );
}

module.exports = {
  listCoursesForUser,
  findCourseByIdForUser,
  createCourse,
  updateCourse,
  deleteCourse,
  listSubjectsByCourse,
  findSubjectByIdForUser,
  createSubject,
  updateSubject,
  deleteSubject,
  listSyllabiByCourse,
  createSyllabusWithStructure,
  listModulesWithTopics,
  createModule,
  updateModule,
  deleteModule,
  findTopicByIdForUser,
  createTopic,
  updateTopic,
  deleteTopic,
  listPendingTopicsForUser
};
