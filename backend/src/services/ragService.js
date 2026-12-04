const documentModel = require('../models/documentModel');
const { estimateTokens } = require('../utils/textUtils');

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'of', 'to', 'in',
  'for', 'with', 'by', 'from', 'as', 'that', 'this', 'are', 'was', 'were',
  'be', 'been', 'it', 'its', 'into', 'about', 'can', 'will', 'what', 'how',
  'why', 'when', 'where', 'who', 'explain', 'define', 'describe', 'notes',
  'summary', 'generate', 'questions', 'study'
]);

function tokenize(text) {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((term) => term.length > 2 && !STOP_WORDS.has(term));
}

function scoreChunk(chunkContent, queryTerms) {
  if (queryTerms.length === 0) return 1;
  const lower = (chunkContent || '').toLowerCase();
  let score = 0;
  for (const term of queryTerms) {
    const matches = lower.split(term).length - 1;
    if (matches > 0) {
      score += 1 + Math.log1p(matches);
    }
  }
  return score;
}

/**
 * Retrieves the most relevant document chunks within a token budget for RAG grounding.
 * Guarantees source attribution (document name + page number).
 */
async function retrieveGroundingContext({
  userId,
  documentIds = [],
  queryText = '',
  maxTokensBudget = 6000
}) {
  if (!Array.isArray(documentIds) || documentIds.length === 0) {
    return {
      contextText: '',
      citations: [],
      totalTokens: 0
    };
  }

  const allChunks = await documentModel.findChunksByDocumentIds(documentIds, userId);
  if (allChunks.length === 0) {
    return {
      contextText: '',
      citations: [],
      totalTokens: 0
    };
  }

  const queryTerms = tokenize(queryText);

  // Score chunks; keep original document order boost for small documents so summaries cover full flow
  const scored = allChunks.map((chunk) => {
    const keywordScore = scoreChunk(chunk.content, queryTerms);
    const coverageBoost = chunk.chunk_index < 3 ? 0.25 : 0;
    return {
      ...chunk,
      relevanceScore: keywordScore + coverageBoost
    };
  });

  // Sort by relevance when a focused query exists; otherwise preserve document order for comprehensive coverage
  const ordered = queryTerms.length > 0
    ? [...scored].sort((a, b) => b.relevanceScore - a.relevanceScore || a.chunk_index - b.chunk_index)
    : scored;

  const selected = [];
  let runningTokens = 0;

  for (const chunk of ordered) {
    const tokens = chunk.token_estimate || estimateTokens(chunk.content);
    if (runningTokens + tokens > maxTokensBudget && selected.length > 0) {
      break;
    }
    selected.push(chunk);
    runningTokens += tokens;
  }

  // Re-sort selected chunks back to document/page order for coherent reading by Gemini
  selected.sort((a, b) => a.document_id - b.document_id || a.chunk_index - b.chunk_index);

  const citationMap = new Map();
  const formattedBlocks = selected.map((chunk) => {
    const existing = citationMap.get(chunk.document_id) || {
      documentId: chunk.document_id,
      documentName: chunk.original_name,
      pages: new Set()
    };
    existing.pages.add(chunk.page_number);
    citationMap.set(chunk.document_id, existing);

    return `[Source: ${chunk.original_name} | Page ${chunk.page_number}]\n${chunk.content}`;
  });

  const citations = Array.from(citationMap.values()).map((entry) => ({
    documentId: entry.documentId,
    documentName: entry.documentName,
    pages: Array.from(entry.pages).sort((a, b) => a - b)
  }));

  return {
    contextText: formattedBlocks.join('\n\n---\n\n'),
    citations,
    totalTokens: runningTokens
  };
}

module.exports = {
  retrieveGroundingContext,
  tokenize,
  scoreChunk
};
