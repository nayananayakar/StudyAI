const { query } = require('../config/database');

const USER_PUBLIC_COLUMNS = `
  id, full_name, email, academic_level, institution, branch, semester,
  target_exam, daily_study_goal_hours, avatar_color, preferences_json, created_at, updated_at
`;

async function findByEmail(email) {
  const rows = await query(
    'SELECT * FROM users WHERE email = ? LIMIT 1',
    [email.toLowerCase().trim()]
  );
  return rows[0] || null;
}

async function findById(id) {
  const rows = await query(
    `SELECT ${USER_PUBLIC_COLUMNS} FROM users WHERE id = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function findByIdWithPassword(id) {
  const rows = await query('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
  return rows[0] || null;
}

async function createUser({
  fullName,
  email,
  passwordHash,
  academicLevel = 'Undergraduate',
  institution = null,
  branch = null,
  semester = null,
  targetExam = null,
  dailyStudyGoalHours = 3.0,
  avatarColor = '#7656B8'
}) {
  const result = await query(
    `INSERT INTO users
      (full_name, email, password_hash, academic_level, institution, branch, semester, target_exam, daily_study_goal_hours, avatar_color)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      fullName.trim(),
      email.toLowerCase().trim(),
      passwordHash,
      academicLevel,
      institution,
      branch,
      semester,
      targetExam,
      dailyStudyGoalHours,
      avatarColor
    ]
  );
  return findById(result.insertId);
}

async function updateProfile(userId, fields) {
  const allowedMap = {
    fullName: 'full_name',
    academicLevel: 'academic_level',
    institution: 'institution',
    branch: 'branch',
    semester: 'semester',
    targetExam: 'target_exam',
    dailyStudyGoalHours: 'daily_study_goal_hours',
    avatarColor: 'avatar_color'
  };

  const updates = [];
  const params = [];

  for (const [key, column] of Object.entries(allowedMap)) {
    if (fields[key] !== undefined) {
      updates.push(`${column} = ?`);
      params.push(fields[key]);
    }
  }

  if (fields.preferences !== undefined) {
    updates.push('preferences_json = ?');
    params.push(fields.preferences ? JSON.stringify(fields.preferences) : null);
  }

  if (updates.length === 0) {
    return findById(userId);
  }

  params.push(userId);
  await query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);
  return findById(userId);
}

async function updatePassword(userId, passwordHash) {
  await query('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, userId]);
}

module.exports = {
  findByEmail,
  findById,
  findByIdWithPassword,
  createUser,
  updateProfile,
  updatePassword
};
