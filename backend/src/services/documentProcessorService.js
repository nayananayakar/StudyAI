const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const sharp = require('sharp');
const ApiError = require('../utils/ApiError');
const { cleanExtractedText, chunkTextWithPages } = require('../utils/textUtils');
const { safeUnlink } = require('../utils/fileUtils');
const logger = require('../utils/logger');

const OCR_LOW_CONFIDENCE_THRESHOLD = 60;
const MAX_SCANNED_PDF_OCR_PAGES = 8;

// Warm up pdf-parse before tesseract.js can define global.regeneratorRuntime,
// which otherwise conflicts with pdf.js's bundled runtime.
const WARMUP_PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n183\n%%EOF\n',
  'latin1'
);
let pdfReadyPromise = null;
function ensurePdfParserReady() {
  if (!pdfReadyPromise) {
    pdfReadyPromise = pdfParse(WARMUP_PDF).catch(() => {});
  }
  return pdfReadyPromise;
}

function getTesseractCreateWorker() {
  return require('tesseract.js').createWorker;
}

async function verifyFileSignature(filePath, ext) {
  const fd = await fs.promises.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(8);
    await fd.read(buffer, 0, 8, 0);

    if (ext === '.pdf') {
      return buffer.slice(0, 4).toString('ascii') === '%PDF';
    }
    if (ext === '.png') {
      return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    }
    if (ext === '.jpg' || ext === '.jpeg') {
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    if (ext === '.docx') {
      // DOCX is a ZIP container starting with PK\x03\x04
      return buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
    }
    return false;
  } finally {
    await fd.close();
  }
}

/**
 * Extracts embedded JPEG streams (FFD8FF .. FFD9) from scanned PDFs for OCR fallback.
 */
function extractEmbeddedJpegsFromPdf(buffer, maxImages = MAX_SCANNED_PDF_OCR_PAGES) {
  const images = [];
  let offset = 0;
  while (offset < buffer.length - 4 && images.length < maxImages) {
    const start = buffer.indexOf(Buffer.from([0xff, 0xd8, 0xff]), offset);
    if (start === -1) break;
    const end = buffer.indexOf(Buffer.from([0xff, 0xd9]), start + 3);
    if (end === -1) break;
    const slice = buffer.subarray(start, end + 2);
    // Filter out tiny thumbnails/icons (< 4 KB)
    if (slice.length >= 4096) {
      images.push(slice);
    }
    offset = end + 2;
  }
  return images;
}

async function runOcrOnScannedPdfJpegs(jpegs) {
  const pages = [];
  const confidences = [];
  let worker = null;

  try {
    await ensurePdfParserReady();
    const createWorker = getTesseractCreateWorker();
    worker = await createWorker('eng');
    for (let i = 0; i < jpegs.length; i++) {
      try {
        const preprocessed = await sharp(jpegs[i])
          .rotate()
          .grayscale()
          .normalize()
          .sharpen()
          .png()
          .toBuffer();
        const { data } = await worker.recognize(preprocessed);
        const text = cleanExtractedText(data?.text || '');
        if (text) {
          pages.push({ pageNumber: i + 1, text });
        }
        if (typeof data?.confidence === 'number') {
          confidences.push(data.confidence);
        }
      } catch (imgErr) {
        logger.warn('Scanned PDF embedded image OCR skipped', { index: i, message: imgErr.message });
      }
    }
  } finally {
    if (worker) {
      await worker.terminate().catch(() => {});
    }
  }

  const avgConfidence = confidences.length > 0
    ? Number((confidences.reduce((a, b) => a + b, 0) / confidences.length).toFixed(2))
    : null;
  const combinedText = pages.map((p) => p.text).join('\n\n');
  return { pages, combinedText, avgConfidence };
}

async function extractPdf(filePath) {
  let buffer;
  try {
    buffer = await fs.promises.readFile(filePath);
  } catch (err) {
    throw new ApiError(400, `Failed to read uploaded PDF: ${err.message}`, 'PDF_READ_ERROR');
  }

  const pages = [];
  const options = {
    pagerender(pageData) {
      return pageData.getTextContent().then((textContent) => {
        let lastY;
        let text = '';
        for (const item of textContent.items) {
          if (lastY === item.transform[5] || !lastY) {
            text += item.str;
          } else {
            text += `\n${item.str}`;
          }
          lastY = item.transform[5];
        }
        pages.push({
          pageNumber: pageData.pageIndex + 1,
          text: cleanExtractedText(text)
        });
        return text;
      });
    }
  };

  let parsed;
  try {
    await ensurePdfParserReady();
    parsed = await pdfParse(new Uint8Array(buffer), options);
  } catch (err) {
    logger.warn('PDF text parsing failed', { message: err.message });
    throw new ApiError(
      400,
      'Could not parse this PDF file. Ensure it is not password-protected or corrupted.',
      'PDF_PARSE_ERROR'
    );
  }

  const sortedPages = pages.sort((a, b) => a.pageNumber - b.pageNumber);
  const combinedText = sortedPages.map((p) => p.text).filter(Boolean).join('\n\n')
    || cleanExtractedText(parsed.text || '');

  const pageCount = parsed.numpages || Math.max(sortedPages.length, 1);

  if (!combinedText || combinedText.length < 25) {
    // Attempt scanned PDF OCR on embedded JPEG page scans
    const embeddedJpegs = extractEmbeddedJpegsFromPdf(buffer);
    if (embeddedJpegs.length > 0) {
      try {
        const ocr = await runOcrOnScannedPdfJpegs(embeddedJpegs);
        if (ocr.combinedText && ocr.combinedText.length >= 25) {
          const isLow = ocr.avgConfidence !== null && ocr.avgConfidence < OCR_LOW_CONFIDENCE_THRESHOLD;
          const capWarning = pageCount > MAX_SCANNED_PDF_OCR_PAGES
            ? `Scanned PDF OCR processed the first ${embeddedJpegs.length} embedded page scans (of ${pageCount} total pages). `
            : 'Scanned PDF processed via OCR. ';
          return {
            extractionStatus: isLow ? 'low_confidence' : 'completed',
            extractionMethod: 'ocr_image',
            ocrConfidence: ocr.avgConfidence,
            pageCount,
            extractedText: ocr.combinedText,
            pages: ocr.pages,
            warnings: isLow || pageCount > MAX_SCANNED_PDF_OCR_PAGES
              ? `${capWarning}${isLow ? `Average OCR confidence is ${ocr.avgConfidence}%.` : ''}`.trim()
              : null
          };
        }
      } catch (ocrErr) {
        logger.warn('Scanned PDF OCR fallback failed', { message: ocrErr.message });
      }
    }

    return {
      extractionStatus: 'low_confidence',
      extractionMethod: 'pdf_text',
      ocrConfidence: null,
      pageCount,
      extractedText: combinedText,
      pages: combinedText ? [{ pageNumber: 1, text: combinedText }] : [],
      warnings: 'Very little selectable text was found in this PDF. It appears to be a scanned or vector-only PDF without embedded JPEG scans; upload page images (JPG/PNG) or a searchable PDF for higher accuracy.'
    };
  }

  return {
    extractionStatus: 'completed',
    extractionMethod: 'pdf_text',
    ocrConfidence: null,
    pageCount,
    extractedText: combinedText,
    pages: sortedPages.length > 0 ? sortedPages : [{ pageNumber: 1, text: combinedText }],
    warnings: null
  };
}

async function extractDocx(filePath) {
  let result;
  try {
    result = await mammoth.extractRawText({ path: filePath });
  } catch (err) {
    throw new ApiError(400, `Could not read DOCX file: ${err.message}`, 'DOCX_PARSE_ERROR');
  }

  const text = cleanExtractedText(result.value || '');
  const warnings = Array.isArray(result.messages) && result.messages.length > 0
    ? result.messages.map((m) => m.message).join('; ')
    : null;

  if (!text) {
    return {
      extractionStatus: 'low_confidence',
      extractionMethod: 'docx_text',
      ocrConfidence: null,
      pageCount: 1,
      extractedText: '',
      pages: [],
      warnings: warnings || 'No readable text content found inside the DOCX file.'
    };
  }

  return {
    extractionStatus: 'completed',
    extractionMethod: 'docx_text',
    ocrConfidence: null,
    pageCount: 1,
    extractedText: text,
    pages: [{ pageNumber: 1, text }],
    warnings
  };
}

async function extractImageWithOcr(filePath) {
  const preprocessedPath = `${filePath}.ocr.png`;
  let worker = null;

  try {
    await sharp(filePath)
      .rotate()
      .grayscale()
      .normalize()
      .sharpen()
      .png()
      .toFile(preprocessedPath);

    await ensurePdfParserReady();
    const createWorker = getTesseractCreateWorker();
    worker = await createWorker('eng');
    const { data } = await worker.recognize(preprocessedPath);
    const cleaned = cleanExtractedText(data?.text || '');
    const confidence = typeof data?.confidence === 'number'
      ? Number(data.confidence.toFixed(2))
      : 0;

    let extractionStatus = 'completed';
    let warnings = null;

    if (!cleaned || cleaned.length < 10) {
      extractionStatus = 'low_confidence';
      warnings = 'OCR could not extract meaningful text from this image. Handwritten, low-resolution, or skewed notes may require clearer typed uploads.';
    } else if (confidence < OCR_LOW_CONFIDENCE_THRESHOLD) {
      extractionStatus = 'low_confidence';
      warnings = `OCR completed with low confidence (${confidence}%). Handwritten or complex layouts may contain recognition errors—please review extracted text.`;
    }

    return {
      extractionStatus,
      extractionMethod: 'ocr_image',
      ocrConfidence: confidence,
      pageCount: 1,
      extractedText: cleaned,
      pages: cleaned ? [{ pageNumber: 1, text: cleaned }] : [],
      warnings
    };
  } catch (err) {
    logger.warn('OCR extraction encountered an error', { message: err.message });
    return {
      extractionStatus: 'failed',
      extractionMethod: 'ocr_image',
      ocrConfidence: 0,
      pageCount: 1,
      extractedText: '',
      pages: [],
      warnings: `OCR processing failed (${err.message}). If this is an offline environment without OCR language data, try PDF or DOCX uploads.`
    };
  } finally {
    if (worker) {
      await worker.terminate().catch(() => {});
    }
    await safeUnlink(preprocessedPath).catch(() => {});
  }
}

async function processUploadedDocument(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const isSignatureValid = await verifyFileSignature(file.path, ext);

  if (!isSignatureValid) {
    await safeUnlink(file.path).catch(() => {});
    throw new ApiError(
      400,
      `File content does not match the ${ext.toUpperCase()} format signature.`,
      'INVALID_FILE_SIGNATURE'
    );
  }

  let extraction;
  if (ext === '.pdf') {
    extraction = await extractPdf(file.path);
  } else if (ext === '.docx') {
    extraction = await extractDocx(file.path);
  } else if (ext === '.jpg' || ext === '.jpeg' || ext === '.png') {
    extraction = await extractImageWithOcr(file.path);
  } else {
    throw new ApiError(400, 'Unsupported file format.', 'UNSUPPORTED_FILE_TYPE');
  }

  const chunks = chunkTextWithPages(extraction.pages || []);
  return {
    ...extraction,
    fileExtension: ext.replace('.', ''),
    chunks
  };
}

module.exports = {
  verifyFileSignature,
  processUploadedDocument,
  OCR_LOW_CONFIDENCE_THRESHOLD
};
