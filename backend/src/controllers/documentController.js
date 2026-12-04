const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const documentModel = require('../models/documentModel');
const courseModel = require('../models/courseModel');
const documentProcessor = require('../services/documentProcessorService');
const objectStorageService = require('../services/objectStorageService');
const { env, isObjectStorageDriver } = require('../config/env');
const { getMaxSizeMbForExt } = require('../middleware/uploadMiddleware');
const { safeUnlink, toPortableStoragePath, resolveDocumentFilePath } = require('../utils/fileUtils');

const CONTENT_TYPE_BY_EXT = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
};

function setDocumentResponseHeaders(res, document, downloadFlag) {
  const ext = path.extname(document.original_name || '').toLowerCase();
  const disposition = downloadFlag === '1' || downloadFlag === 'true' ? 'attachment' : 'inline';
  res.setHeader('Content-Type', CONTENT_TYPE_BY_EXT[ext] || document.mime_type || 'application/octet-stream');
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${encodeURIComponent(document.original_name)}"`
  );
}

const uploadDocument = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'Please select a file to upload (PDF, JPG, JPEG, PNG, or DOCX).', 'FILE_REQUIRED');
  }

  const ext = path.extname(req.file.originalname || '').toLowerCase();
  const maxMb = getMaxSizeMbForExt(ext);
  if (req.file.size > maxMb * 1024 * 1024) {
    await safeUnlink(req.file.path).catch(() => {});
    throw new ApiError(
      400,
      `${ext.replace('.', '').toUpperCase()} file exceeds the maximum ${maxMb} MB limit.`,
      'FILE_TOO_LARGE'
    );
  }

  const courseId = req.body.courseId ? Number(req.body.courseId) : null;
  const subjectId = req.body.subjectId ? Number(req.body.subjectId) : null;
  const moduleId = req.body.moduleId ? Number(req.body.moduleId) : null;
  const topicId = req.body.topicId ? Number(req.body.topicId) : null;
  const allowedCategories = new Set(['notes', 'syllabus', 'question_paper', 'textbook', 'assignment', 'other']);
  const documentCategory = allowedCategories.has(req.body.documentCategory)
    ? req.body.documentCategory
    : 'notes';

  const useR2 = isObjectStorageDriver(env.storage.driver);
  let uploadedObjectKey = null;

  try {
    if (useR2 && !objectStorageService.isR2Configured()) {
      throw new ApiError(
        500,
        'Cloudflare R2 object storage is not configured on the server.',
        'STORAGE_CONFIG_ERROR'
      );
    }

    if (courseId) {
      const course = await courseModel.findCourseByIdForUser(courseId, req.user.id);
      if (!course) {
        throw new ApiError(404, 'Selected course was not found.', 'COURSE_NOT_FOUND');
      }
    }

    const processed = await documentProcessor.processUploadedDocument(req.file);

    let storagePath = toPortableStoragePath(req.file.path, env.upload.uploadDir);
    if (useR2) {
      uploadedObjectKey = objectStorageService.buildDocumentObjectKey({
        userId: req.user.id,
        storedName: req.file.filename
      });
      await objectStorageService.putObjectFromFile({
        filePath: req.file.path,
        key: uploadedObjectKey,
        contentType: req.file.mimetype
      });
      storagePath = uploadedObjectKey;
    }

    const saved = await documentModel.createDocument({
      userId: req.user.id,
      courseId,
      subjectId,
      moduleId,
      topicId,
      originalName: req.file.originalname,
      storedName: req.file.filename,
      storagePath,
      mimeType: req.file.mimetype,
      fileExtension: processed.fileExtension,
      fileSizeBytes: req.file.size,
      documentCategory,
      extractionStatus: processed.extractionStatus,
      extractionMethod: processed.extractionMethod,
      ocrConfidence: processed.ocrConfidence,
      pageCount: processed.pageCount,
      extractedText: processed.extractedText,
      extractionWarnings: processed.warnings,
      chunks: processed.chunks
    });

    res.status(201).json({
      success: true,
      message: processed.warnings
        ? 'Document uploaded with extraction warnings.'
        : 'Document uploaded and processed successfully.',
      data: { document: saved }
    });
  } catch (error) {
    if (uploadedObjectKey) {
      await objectStorageService.deleteObject({ key: uploadedObjectKey }).catch(() => {});
    }
    await safeUnlink(req.file.path).catch(() => {});
    throw error;
  } finally {
    if (useR2) {
      await safeUnlink(req.file.path).catch(() => {});
    }
  }
});

const listDocuments = asyncHandler(async (req, res) => {
  const documents = await documentModel.listByUser(req.user.id, {
    courseId: req.query.courseId,
    subjectId: req.query.subjectId,
    moduleId: req.query.moduleId,
    topicId: req.query.topicId,
    category: req.query.category,
    unassignedOnly: req.query.unassignedOnly === 'true',
    limit: req.query.limit
  });

  res.json({
    success: true,
    data: { documents }
  });
});

const getDocument = asyncHandler(async (req, res) => {
  const document = await documentModel.findByIdForUser(Number(req.params.id), req.user.id);
  if (!document) {
    throw new ApiError(404, 'Document not found.', 'NOT_FOUND');
  }

  res.json({
    success: true,
    data: { document }
  });
});

const previewDocumentFile = asyncHandler(async (req, res, next) => {
  const document = await documentModel.findByIdForUser(Number(req.params.id), req.user.id);
  if (!document) {
    throw new ApiError(404, 'Document not found.', 'NOT_FOUND');
  }

  if (isObjectStorageDriver(env.storage.driver)) {
    const objectKey = objectStorageService.buildDocumentObjectKey({
      userId: document.user_id,
      storedName: document.stored_name,
      storagePath: document.storage_path
    });
    const obj = await objectStorageService.getObjectStream({ key: objectKey });
    setDocumentResponseHeaders(res, document, req.query.download);
    if (obj.contentLength !== null && Number.isFinite(obj.contentLength)) {
      res.setHeader('Content-Length', String(obj.contentLength));
    }

    const readable =
      typeof obj.stream.pipe === 'function'
        ? obj.stream
        : Readable.fromWeb(obj.stream);

    readable.on('error', (err) => {
      if (!res.headersSent) {
        next(err);
      } else {
        res.destroy(err);
      }
    });
    res.on('close', () => {
      if (typeof readable.destroy === 'function') {
        readable.destroy();
      }
    });
    readable.pipe(res);
    return;
  }

  const resolvedFilePath = resolveDocumentFilePath(document, env.upload.uploadDir);
  if (!resolvedFilePath || !fs.existsSync(resolvedFilePath)) {
    throw new ApiError(404, 'Stored file is no longer available on disk.', 'FILE_MISSING');
  }

  setDocumentResponseHeaders(res, document, req.query.download);
  res.sendFile(resolvedFilePath);
});

const updateDocument = asyncHandler(async (req, res) => {
  const docId = Number(req.params.id);
  const existing = await documentModel.findByIdForUser(docId, req.user.id);
  if (!existing) {
    throw new ApiError(404, 'Document not found.', 'NOT_FOUND');
  }

  const updated = await documentModel.updateDocumentAssignment(docId, req.user.id, {
    courseId: req.body.courseId,
    subjectId: req.body.subjectId,
    moduleId: req.body.moduleId,
    topicId: req.body.topicId,
    documentCategory: req.body.documentCategory
  });

  res.json({
    success: true,
    message: 'Document updated.',
    data: { document: updated }
  });
});

const deleteDocument = asyncHandler(async (req, res) => {
  const deleted = await documentModel.deleteByIdForUser(Number(req.params.id), req.user.id);
  if (!deleted) {
    throw new ApiError(404, 'Document not found.', 'NOT_FOUND');
  }

  if (isObjectStorageDriver(env.storage.driver)) {
    const objectKey = objectStorageService.buildDocumentObjectKey({
      userId: deleted.user_id,
      storedName: deleted.stored_name,
      storagePath: deleted.storage_path
    });
    await objectStorageService.deleteObject({ key: objectKey }).catch(() => {});
  } else {
    await safeUnlink(resolveDocumentFilePath(deleted, env.upload.uploadDir)).catch(() => {});
  }

  res.json({
    success: true,
    message: 'Document deleted successfully.'
  });
});

module.exports = {
  uploadDocument,
  listDocuments,
  getDocument,
  previewDocumentFile,
  updateDocument,
  deleteDocument
};
