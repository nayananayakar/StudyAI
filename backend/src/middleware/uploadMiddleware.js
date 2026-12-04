const os = require('os');
const path = require('path');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const { env, isObjectStorageDriver } = require('../config/env');
const ApiError = require('../utils/ApiError');
const { ensureDirExists } = require('../utils/fileUtils');

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.docx']);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream' // Fallback checked strictly against extension & magic bytes after upload
]);

function getMaxSizeMbForExt(ext) {
  const normalized = (ext || '').toLowerCase();
  if (normalized === '.pdf' || normalized === 'pdf') return env.upload.maxPdfSizeMb;
  if (normalized === '.docx' || normalized === 'docx') return env.upload.maxDocxSizeMb;
  if (['.jpg', '.jpeg', '.png', 'jpg', 'jpeg', 'png'].includes(normalized)) return env.upload.maxImageSizeMb;
  return env.upload.maxFileSizeMb;
}

const storage = multer.diskStorage({
  destination(req, _file, cb) {
    const baseDir = isObjectStorageDriver(env.storage.driver)
      ? path.join(os.tmpdir(), 'studyai-uploads')
      : env.upload.uploadDir;
    const userDir = path.join(baseDir, `user_${req.user.id}`);
    ensureDirExists(userDir);
    cb(null, userDir);
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    cb(null, `${uuidv4()}${ext}`);
  }
});

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return cb(
      new ApiError(
        400,
        'Unsupported file format. Allowed formats: PDF (max 100 MB), DOCX (max 25 MB), JPG/PNG (max 15 MB).',
        'UNSUPPORTED_FILE_TYPE'
      )
    );
  }

  if (!ALLOWED_MIME_TYPES.has((file.mimetype || '').toLowerCase())) {
    return cb(
      new ApiError(
        400,
        `Invalid MIME type (${file.mimetype}) for uploaded document.`,
        'INVALID_MIME_TYPE'
      )
    );
  }

  return cb(null, true);
}

const maxCeilingMb = Math.max(
  env.upload.maxPdfSizeMb,
  env.upload.maxDocxSizeMb,
  env.upload.maxImageSizeMb,
  env.upload.maxFileSizeMb
);

const uploadDocumentMiddleware = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: maxCeilingMb * 1024 * 1024,
    files: 1
  }
});

module.exports = {
  uploadDocumentMiddleware,
  ALLOWED_EXTENSIONS,
  getMaxSizeMbForExt
};
