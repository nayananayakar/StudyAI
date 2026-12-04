const test = require('node:test');
const assert = require('node:assert/strict');
const { parseJsonResponse, generateWithGemini } = require('../../src/services/gemini/geminiClient');

test('parseJsonResponse parses fenced and raw JSON accurately', () => {
  const fenced = '```json\n{"quizTitle": "OS Quiz", "questions": [1, 2]}\n```';
  const parsed = parseJsonResponse(fenced);
  assert.equal(parsed.quizTitle, 'OS Quiz');
  assert.deepEqual(parsed.questions, [1, 2]);
});

test('parseJsonResponse throws AI_PARSE_ERROR on non-JSON output', () => {
  assert.throws(
    () => parseJsonResponse('Plain text without JSON structure'),
    (err) => err.code === 'AI_PARSE_ERROR' && err.statusCode === 502
  );
});

test('generateWithGemini retries transient errors and succeeds with mocked client', async () => {
  let calls = 0;
  const mockClient = {
    models: {
      async generateContent() {
        calls += 1;
        if (calls === 1) {
          const err = new Error('Temporary 503');
          err.status = 503;
          throw err;
        }
        return { text: '{"ok": true}' };
      }
    }
  };

  const res = await generateWithGemini({
    userId: null,
    toolType: 'short_summary',
    prompt: 'Summarize test notes',
    expectJson: true,
    maxRetries: 1,
    clientOverride: mockClient
  });

  assert.equal(calls, 2);
  assert.deepEqual(res.parsed, { ok: true });
});

test('generateWithGemini fails clearly when GEMINI_API_KEY is missing', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    await assert.rejects(
      () => generateWithGemini({
        userId: null,
        toolType: 'short_summary',
        prompt: 'Test without key'
      }),
      (err) => err.code === 'GEMINI_NOT_CONFIGURED' && err.statusCode === 503
    );
  } finally {
    if (prevKey !== undefined) {
      process.env.GEMINI_API_KEY = prevKey;
    }
  }
});
