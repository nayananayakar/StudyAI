const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
const { createApp } = require('../../src/app');
const { env } = require('../../src/config/env');
const { closePool } = require('../../src/config/database');
const userModel = require('../../src/models/userModel');

let server;
let baseUrl;

test.before(async () => {
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await closePool();
});

test('GET /api/health returns service metadata', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.data.service, 'StudyAI API');
});

test('Protected endpoints reject unauthenticated requests with 401', async () => {
  const endpoints = [
    ['GET', '/api/courses'],
    ['GET', '/api/documents'],
    ['GET', '/api/materials'],
    ['GET', '/api/quizzes'],
    ['GET', '/api/flashcards'],
    ['GET', '/api/planner/plans'],
    ['GET', '/api/progress'],
    ['POST', '/api/ai/generate']
  ];

  for (const [method, endpoint] of endpoints) {
    const res = await fetch(`${baseUrl}${endpoint}`, { method });
    assert.equal(res.status, 401, `${method} ${endpoint} should require authentication`);
  }
});

test('POST /api/auth/register validates input payload before hitting DB', async () => {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fullName: 'A', email: 'not-an-email', password: '123' })
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.success, false);
  assert.equal(body.error.code, 'VALIDATION_ERROR');
});

test('Authenticated user receives validated 400 on unsupported document upload extension', async () => {
  const originalFindById = userModel.findById;
  userModel.findById = async (id) => ({ id, full_name: 'Test Student', email: 'test@studyai.local' });

  try {
    const token = jwt.sign({ sub: 99, email: 'test@studyai.local' }, env.jwt.secret, { expiresIn: '1h' });
    const form = new FormData();
    form.append('file', new Blob(['#!/bin/sh\necho bad'], { type: 'text/plain' }), 'malicious.sh');

    const res = await fetch(`${baseUrl}/api/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error.code, 'UNSUPPORTED_FILE_TYPE');
  } finally {
    userModel.findById = originalFindById;
  }
});
