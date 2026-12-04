function cleanExtractedText(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';
  return rawText
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function estimateTokens(text) {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

function chunkTextWithPages(pages, maxChunkChars = 1600, overlapChars = 200) {
  const chunks = [];
  let globalIndex = 0;

  for (const page of pages) {
    const cleaned = cleanExtractedText(page.text || '');
    if (!cleaned) continue;

    let start = 0;
    while (start < cleaned.length) {
      let end = Math.min(start + maxChunkChars, cleaned.length);
      if (end < cleaned.length) {
        const lastBoundary = Math.max(
          cleaned.lastIndexOf('\n\n', end),
          cleaned.lastIndexOf('. ', end),
          cleaned.lastIndexOf('\n', end)
        );
        if (lastBoundary > start + Math.floor(maxChunkChars * 0.5)) {
          end = lastBoundary + 1;
        }
      }

      const slice = cleaned.slice(start, end).trim();
      if (slice.length > 0) {
        chunks.push({
          pageNumber: page.pageNumber || 1,
          chunkIndex: globalIndex++,
          content: slice,
          tokenEstimate: estimateTokens(slice)
        });
      }

      if (end >= cleaned.length) break;
      start = Math.max(end - overlapChars, start + 1);
    }
  }

  return chunks;
}

module.exports = {
  cleanExtractedText,
  estimateTokens,
  chunkTextWithPages
};
