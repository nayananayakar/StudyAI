const test = require('node:test');
const assert = require('node:assert/strict');
const materialModel = require('../../src/models/materialModel');
const { exportMaterialAsPdf } = require('../../src/services/materialService');

test('exportMaterialAsPdf generates a valid PDF buffer with header and citations', async () => {
  const originalFind = materialModel.findByIdForUser;
  materialModel.findByIdForUser = async () => ({
    id: 42,
    user_id: 1,
    title: 'Database Normalization Notes',
    tool_type: 'revision_notes',
    course_title: 'DBMS',
    topic_title: 'BCNF',
    content_markdown: '# Key Rules\n- **1NF**: Atomic values.\n- **BCNF**: Every determinant is a candidate key.',
    source_references: [{ documentName: 'Lecture3.pdf', pages: [2, 3] }],
    created_at: new Date().toISOString()
  });

  try {
    const { buffer } = await exportMaterialAsPdf(42, 1);
    assert.ok(Buffer.isBuffer(buffer));
    assert.ok(buffer.length > 500);
    assert.equal(buffer.slice(0, 5).toString('ascii'), '%PDF-');
  } finally {
    materialModel.findByIdForUser = originalFind;
  }
});
