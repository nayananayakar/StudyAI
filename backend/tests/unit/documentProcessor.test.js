const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { verifyFileSignature } = require('../../src/services/documentProcessorService');
const { getMaxSizeMbForExt } = require('../../src/middleware/uploadMiddleware');
const { generateAiSchema } = require('../../src/validators/aiValidator');
const { updateMaterialSchema } = require('../../src/validators/materialValidator');
const { heuristicParseSyllabus } = require('../../src/services/courseService');
const { gradeQuizSubmission } = require('../../src/services/quizService');
const { buildScheduleTasks } = require('../../src/services/plannerService');

test('verifyFileSignature validates PDF, PNG, JPEG, DOCX magic bytes and rejects spoofing', async () => {
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'studyai-sig-'));

  try {
    const pdfPath = path.join(tmpDir, 'valid.pdf');
    await fs.promises.writeFile(pdfPath, Buffer.from('%PDF-1.4\n...'));
    assert.equal(await verifyFileSignature(pdfPath, '.pdf'), true);

    const fakePdfPath = path.join(tmpDir, 'fake.pdf');
    await fs.promises.writeFile(fakePdfPath, Buffer.from('MZ executable content'));
    assert.equal(await verifyFileSignature(fakePdfPath, '.pdf'), false);

    const pngPath = path.join(tmpDir, 'valid.png');
    await fs.promises.writeFile(pngPath, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    assert.equal(await verifyFileSignature(pngPath, '.png'), true);

    const jpgPath = path.join(tmpDir, 'valid.jpg');
    await fs.promises.writeFile(jpgPath, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]));
    assert.equal(await verifyFileSignature(jpgPath, '.jpg'), true);

    const docxPath = path.join(tmpDir, 'valid.docx');
    await fs.promises.writeFile(docxPath, Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00]));
    assert.equal(await verifyFileSignature(docxPath, '.docx'), true);
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true });
  }
});

test('heuristicParseSyllabus extracts modules and topics from structured syllabus text', () => {
  const raw = `
    Unit 1: Relational Databases
    - Entity Relationship Model
    - Normalization (1NF to BCNF)
    Module 2: Transactions & Concurrency
    - ACID Properties
    - Two-Phase Locking
  `;
  const modules = heuristicParseSyllabus(raw);
  assert.equal(modules.length, 2);
  assert.equal(modules[0].topics.length, 2);
  assert.equal(modules[1].topics[0].title, 'ACID Properties');
});

test('gradeQuizSubmission computes accurate scores and identifies weak topics', () => {
  const quiz = {
    title: 'DBMS Quiz',
    topic_id: 10,
    topic_title: 'Normalization',
    questions: [
      { id: 1, question_text: 'Q1', options: ['A', 'B', 'C', 'D'], correct_option_index: 1, topic_label: '1NF', explanation: 'B is right' },
      { id: 2, question_text: 'Q2', options: ['A', 'B', 'C', 'D'], correct_option_index: 2, topic_label: 'BCNF', explanation: 'C is right' }
    ]
  };

  const result = gradeQuizSubmission(quiz, [
    { questionId: 1, selectedOptionIndex: 1 },
    { questionId: 2, selectedOptionIndex: 0 }
  ], 45);

  assert.equal(result.totalQuestions, 2);
  assert.equal(result.correctAnswers, 1);
  assert.equal(result.scorePercentage, 50);
  assert.equal(result.weakTopics.length, 1);
  assert.equal(result.weakTopics[0].label, 'BCNF');
});

test('buildScheduleTasks allocates pending and revision tasks ahead of exam date', () => {
  const futureDate = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  const tasks = buildScheduleTasks({
    topics: [
      { id: 1, course_id: 1, title: 'Sorting', estimated_hours: 1.5, status: 'pending' },
      { id: 2, course_id: 1, title: 'Graphs', estimated_hours: 2.0, status: 'needs_revision' }
    ],
    examDateStr: futureDate,
    dailyStudyHours: 2,
    preferredStartTime: '18:00:00',
    courseId: 1
  });

  assert.ok(tasks.length >= 3);
  assert.equal(tasks[0].taskType, 'study');
  assert.ok(tasks.some((t) => t.taskType === 'revision'));
});

test('per-format upload size limits match PDF 100MB, DOCX 25MB, JPG/PNG 15MB', () => {
  assert.equal(getMaxSizeMbForExt('.pdf'), 100);
  assert.equal(getMaxSizeMbForExt('.docx'), 25);
  assert.equal(getMaxSizeMbForExt('.jpg'), 15);
  assert.equal(getMaxSizeMbForExt('.jpeg'), 15);
  assert.equal(getMaxSizeMbForExt('.png'), 15);
});

test('validators support step_by_step_derivations and material content editing', () => {
  const aiParsed = generateAiSchema.parse({ toolType: 'step_by_step_derivations', customPrompt: 'Derive Euler equation' });
  assert.equal(aiParsed.toolType, 'step_by_step_derivations');

  const matParsed = updateMaterialSchema.parse({ title: 'Updated Note', contentMarkdown: '# Heading\nBody', moduleId: 4 });
  assert.equal(matParsed.contentMarkdown, '# Heading\nBody');
  assert.equal(matParsed.moduleId, 4);
});
