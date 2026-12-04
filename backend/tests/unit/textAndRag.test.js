const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanExtractedText, estimateTokens, chunkTextWithPages } = require('../../src/utils/textUtils');
const { tokenize, scoreChunk } = require('../../src/services/ragService');

test('cleanExtractedText normalizes line endings and strips null bytes', () => {
  const input = 'Hello\r\n\u0000World\n\n\n\nNext paragraph   \nEnd';
  const cleaned = cleanExtractedText(input);
  assert.equal(cleaned, 'Hello\nWorld\n\nNext paragraph\nEnd');
});

test('chunkTextWithPages preserves page numbers and token estimates', () => {
  const pages = [
    { pageNumber: 1, text: 'A'.repeat(1800) },
    { pageNumber: 2, text: 'Second page content on binary trees and AVL balancing.' }
  ];
  const chunks = chunkTextWithPages(pages, 1000, 100);
  assert.ok(chunks.length >= 3);
  assert.equal(chunks[0].pageNumber, 1);
  assert.equal(chunks[chunks.length - 1].pageNumber, 2);
  assert.ok(chunks[0].tokenEstimate > 0);
  assert.equal(estimateTokens('12345678'), 2);
});

test('RAG tokenizer removes stop words and scores matching excerpts higher', () => {
  const queryTerms = tokenize('Explain AVL tree rotations and balance factor');
  assert.ok(queryTerms.includes('avl'));
  assert.ok(queryTerms.includes('rotations'));
  assert.ok(!queryTerms.includes('and'));

  const relevantScore = scoreChunk('AVL trees maintain a balance factor using left and right rotations.', queryTerms);
  const irrelevantScore = scoreChunk('The French Revolution began in 1789.', queryTerms);
  assert.ok(relevantScore > irrelevantScore);
  assert.equal(irrelevantScore, 0);
});
