const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');
const { env } = require('../config/env');

function notFoundHandler(req, res, next) {
  if (req.originalUrl.startsWith('/api')) {
    return next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`, 'NOT_FOUND'));
  }
  return next();
}

function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let code = err.code || 'INTERNAL_SERVER_ERROR';
  let message = err.message || 'An unexpected error occurred';
  let details = err.details || null;

  if (err.name === 'MulterError') {
    statusCode = 400;
    code = 'UPLOAD_ERROR';
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = `File exceeds maximum allowed size (PDF: ${env.upload.maxPdfSizeMb}MB, DOCX: ${env.upload.maxDocxSizeMb}MB, Images: ${env.upload.maxImageSizeMb}MB).`;
    }
  } else if (err.code === 'ER_DUP_ENTRY') {
    statusCode = 409;
    code = 'DUPLICATE_RESOURCE';
    message = 'A record with these unique details already exists.';
  } else if (err.code === 'ECONNREFUSED' || err.code === 'ER_ACCESS_DENIED_ERROR') {
    statusCode = 503;
    code = 'DATABASE_UNAVAILABLE';
    message = 'Database connection failed. Please verify MySQL is running and backend/.env credentials are correct.';
  }

  if (statusCode >= 500) {
    logger.error(message, {
      code,
      path: req.originalUrl,
      method: req.method,
      stack: env.nodeEnv === 'development' ? err.stack : undefined
    });
  }

  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
      ...(env.nodeEnv === 'development' && statusCode >= 500 ? { stack: err.stack } : {})
    }
  });
}

module.exports = {
  notFoundHandler,
  errorHandler
};
