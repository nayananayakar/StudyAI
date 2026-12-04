const PDFDocument = require('pdfkit');
const ApiError = require('../utils/ApiError');
const materialModel = require('../models/materialModel');

function stripMarkdownForPdf(md) {
  return (md || '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\r\n/g, '\n');
}

async function exportMaterialAsPdf(materialId, userId) {
  const material = await materialModel.findByIdForUser(materialId, userId);
  if (!material) {
    throw new ApiError(404, 'Study material not found.', 'NOT_FOUND');
  }

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve({ buffer: Buffer.concat(chunks), material }));
    doc.on('error', reject);

    // Header
    doc.fontSize(20).fillColor('#39294F').text('StudyAI Academic Material', { align: 'left' });
    doc.moveDown(0.3);
    doc.fontSize(15).fillColor('#39294F').text(material.title);
    doc.moveDown(0.3);

    const metaParts = [
      `Tool: ${material.tool_type.replace(/_/g, ' ').toUpperCase()}`,
      material.course_title ? `Course: ${material.course_title}` : null,
      material.subject_title ? `Subject: ${material.subject_title}` : null,
      material.module_title ? `Module: ${material.module_title}` : null,
      material.topic_title ? `Topic: ${material.topic_title}` : null,
      `Created: ${new Date(material.created_at).toISOString().slice(0, 10)}`
    ].filter(Boolean);

    doc.fontSize(9.5).fillColor('#796C89').text(metaParts.join('  |  '));
    doc.moveDown(0.5);
    doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#E9E2F0').stroke();
    doc.moveDown(0.8);

    // Body content
    const lines = stripMarkdownForPdf(material.content_markdown).split('\n');
    doc.fontSize(11).fillColor('#39294F');
    for (const line of lines) {
      if (!line.trim()) {
        doc.moveDown(0.4);
      } else {
        doc.text(line, { align: 'left', lineGap: 3 });
      }
    }

    // Source citations footer
    const refs = typeof material.source_references === 'string'
      ? JSON.parse(material.source_references)
      : material.source_references;

    if (Array.isArray(refs) && refs.length > 0) {
      doc.moveDown(1);
      doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#E9E2F0').stroke();
      doc.moveDown(0.5);
      doc.fontSize(11).fillColor('#7656B8').text('Source References');
      doc.fontSize(9.5).fillColor('#796C89');
      for (const ref of refs) {
        const pageStr = Array.isArray(ref.pages) && ref.pages.length > 0
          ? `Pages: ${ref.pages.join(', ')}`
          : 'Document reference';
        doc.text(`• ${ref.documentName} (${pageStr})`);
      }
    }

    doc.end();
  });
}

module.exports = {
  exportMaterialAsPdf
};
