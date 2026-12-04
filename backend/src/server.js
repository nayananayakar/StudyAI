require('dotenv').config();
const { env, validateCriticalConfig } = require('./config/env');
const { testConnection } = require('./config/database');
const { ensureDirExists } = require('./utils/fileUtils');
const logger = require('./utils/logger');
const { createApp } = require('./app');

async function startServer() {
  ensureDirExists(env.upload.uploadDir);

  const warnings = validateCriticalConfig();
  for (const warning of warnings) {
    logger.warn(warning);
  }

  try {
    await testConnection();
    logger.info('MySQL database connection verified.');
  } catch (err) {
    logger.warn('MySQL connection check failed at startup; verify DB credentials in backend/.env and run migrations.', {
      message: err.message
    });
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    logger.info(`StudyAI server running on http://localhost:${env.port}`);
  });
  // Allow up to 10 minutes for large 100 MB PDF uploads and OCR processing
  server.requestTimeout = 10 * 60 * 1000;
  server.headersTimeout = 65 * 1000;
}

startServer();
