import { escapeHtml } from '../utils/dom.js';

export function renderMarkdown(markdown) {
  if (!markdown) return '<p class="text-muted">No content available.</p>';

  const escaped = escapeHtml(markdown);
  const codeBlocks = [];

  let text = escaped.replace(/```([\w-]*)\n([\s\S]*?)```/g, (_match, _lang, code) => {
    const token = `__CODE_BLOCK_${codeBlocks.length}__`;
    codeBlocks.push(`<pre><code>${code.trim()}</code></pre>`);
    return token;
  });

  const lines = text.split('\n');
  const html = [];
  let inUl = false;
  let inOl = false;
  let inTable = false;
  let tableHeaderDone = false;

  const closeLists = () => {
    if (inUl) {
      html.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      html.push('</ol>');
      inOl = false;
    }
  };

  const closeTable = () => {
    if (inTable) {
      html.push('</tbody></table>');
      inTable = false;
      tableHeaderDone = false;
    }
  };

  const inlineFormat = (str) => str
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/_([^_]+)_/g, '<em>$1</em>');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeLists();
      closeTable();
      continue;
    }

    if (line.startsWith('__CODE_BLOCK_')) {
      closeLists();
      closeTable();
      html.push(line);
      continue;
    }

    if (/^(-{3,}|\*{3,})$/.test(line)) {
      closeLists();
      closeTable();
      html.push('<hr />');
      continue;
    }

    // Markdown table rows
    if (line.startsWith('|') && line.endsWith('|')) {
      closeLists();
      const cells = line.slice(1, -1).split('|').map((c) => c.trim());
      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) {
        tableHeaderDone = true;
        continue;
      }
      if (!inTable) {
        inTable = true;
        tableHeaderDone = false;
        html.push(`<table><thead><tr>${cells.map((c) => `<th>${inlineFormat(c)}</th>`).join('')}</tr></thead><tbody>`);
      } else {
        html.push(`<tr>${cells.map((c) => `<td>${inlineFormat(c)}</td>`).join('')}</tr>`);
      }
      continue;
    } else {
      closeTable();
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      closeLists();
      const level = Math.min(headingMatch[1].length, 4);
      html.push(`<h${level}>${inlineFormat(headingMatch[2])}</h${level}>`);
      continue;
    }

    const quoteMatch = line.match(/^&gt;\s?(.*)$/);
    if (quoteMatch) {
      closeLists();
      html.push(`<blockquote>${inlineFormat(quoteMatch[1])}</blockquote>`);
      continue;
    }

    const ulMatch = line.match(/^[-*•]\s+(.*)$/);
    if (ulMatch) {
      if (inOl) {
        html.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        html.push('<ul>');
        inUl = true;
      }
      html.push(`<li>${inlineFormat(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = line.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      if (inUl) {
        html.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        html.push('<ol>');
        inOl = true;
      }
      html.push(`<li>${inlineFormat(olMatch[1])}</li>`);
      continue;
    }

    closeLists();
    html.push(`<p>${inlineFormat(line)}</p>`);
  }

  closeLists();
  closeTable();
  let output = html.join('\n');
  codeBlocks.forEach((block, idx) => {
    output = output.replace(`__CODE_BLOCK_${idx}__`, block);
  });

  return output;
}
