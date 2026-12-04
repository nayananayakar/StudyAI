const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

process.env.NODE_ENV = 'test';
const authService = require('../../src/services/authService');
const userModel = require('../../src/models/userModel');
const documentModel = require('../../src/models/documentModel');
const materialModel = require('../../src/models/materialModel');
const ragService = require('../../src/services/ragService');
const { createApp } = require('../../src/app');
const jwt = require('jsonwebtoken');
const { env } = require('../../src/config/env');

test('authService hashes passwords with bcrypt and rejects wrong login password', async () => {
  const origFindByEmail = userModel.findByEmail;
  const origCreateUser = userModel.createUser;
  const origFindById = userModel.findById;

  let storedUser = null;

  userModel.findByEmail = async (email) => {
    if (storedUser && storedUser.email === email) return storedUser;
    return null;
  };
  userModel.createUser = async (data) => {
    storedUser = {
      id: 101,
      full_name: data.fullName,
      email: data.email,
      password_hash: data.passwordHash,
      academic_level: data.academicLevel
    };
    return {
      id: storedUser.id,
      full_name: storedUser.full_name,
      email: storedUser.email,
      academic_level: storedUser.academic_level
    };
  };
  userModel.findById = async (id) => (storedUser && storedUser.id === id ? {
    id: storedUser.id,
    full_name: storedUser.full_name,
    email: storedUser.email
  } : null);

  try {
    const reg = await authService.register({
      fullName: 'Priya Nair',
      email: 'priya@university.edu',
      password: 'SecurePassword123!'
    });

    assert.ok(reg.token);
    assert.ok(storedUser.password_hash.startsWith('$2'));
    assert.equal(await bcrypt.compare('SecurePassword123!', storedUser.password_hash), true);

    const loggedIn = await authService.login({
      email: 'priya@university.edu',
      password: 'SecurePassword123!'
    });
    assert.equal(loggedIn.user.email, 'priya@university.edu');

    await assert.rejects(
      () => authService.login({ email: 'priya@university.edu', password: 'WrongPassword' }),
      (err) => err.code === 'INVALID_CREDENTIALS' && err.statusCode === 401
    );
  } finally {
    userModel.findByEmail = origFindByEmail;
    userModel.createUser = origCreateUser;
    userModel.findById = origFindById;
  }
});

test('ragService.retrieveGroundingContext attaches source document names and sorted page citations', async () => {
  const origFindChunks = documentModel.findChunksByDocumentIds;
  documentModel.findChunksByDocumentIds = async () => [
    { document_id: 7, original_name: 'OS_Unit2.pdf', page_number: 4, chunk_index: 1, content: 'Banker algorithm avoids deadlock safely.', token_estimate: 10 },
    { document_id: 7, original_name: 'OS_Unit2.pdf', page_number: 2, chunk_index: 0, content: 'Deadlock requires mutual exclusion, hold and wait, no preemption, circular wait.', token_estimate: 15 }
  ];

  try {
    const rag = await ragService.retrieveGroundingContext({
      userId: 1,
      documentIds: [7],
      queryText: 'deadlock banker algorithm'
    });
    assert.ok(rag.contextText.includes('[Source: OS_Unit2.pdf | Page 2]'));
    assert.deepEqual(rag.citations, [{ documentId: 7, documentName: 'OS_Unit2.pdf', pages: [2, 4] }]);
  } finally {
    documentModel.findChunksByDocumentIds = origFindChunks;
  }
});

test('User data isolation prevents User B from accessing User A materials', async () => {
  const origFindUser = userModel.findById;
  const origFindMaterial = materialModel.findByIdForUser;

  userModel.findById = async (id) => ({ id, full_name: `User ${id}`, email: `u${id}@test.local` });
  materialModel.findByIdForUser = async (matId, userId) => (matId === 55 && userId === 1 ? { id: 55, user_id: 1, title: 'Private Notes' } : null);

  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const port = server.address().port;
    const tokenUserB = jwt.sign({ sub: 2, email: 'u2@test.local' }, env.jwt.secret, { expiresIn: '1h' });
    const res = await fetch(`http://127.0.0.1:${port}/api/materials/55`, {
      headers: { Authorization: `Bearer ${tokenUserB}` }
    });
    assert.equal(res.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    userModel.findById = origFindUser;
    materialModel.findByIdForUser = origFindMaterial;
  }
});
