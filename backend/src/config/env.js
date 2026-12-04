const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const NODE_ENV = process.env.NODE_ENV || 'development';

const env = {
  nodeEnv: NODE_ENV,
  port: Number(process.env.PORT || 5000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5000',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    name: process.env.DB_NAME || 'studyai_db',
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10)
  },
  jwt: {
    secret: process.env.JWT_SECRET || (NODE_ENV === 'test' ? 'test_only_jwt_secret_key_for_automated_suite' : ''),
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  },
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 12),
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || '',
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    maxOutputTokens: Number(process.env.GEMINI_MAX_OUTPUT_TOKENS || 4096),
    dailyUserLimit: Number(process.env.GEMINI_DAILY_USER_LIMIT || 50)
  },
  upload: {
    maxFileSizeMb: Number(process.env.MAX_FILE_SIZE_MB || 100),
    maxPdfSizeMb: Number(process.env.MAX_PDF_SIZE_MB || 100),
    maxDocxSizeMb: Number(process.env.MAX_DOCX_SIZE_MB || 25),
    maxImageSizeMb: Number(process.env.MAX_IMAGE_SIZE_MB || 15),
    uploadDir: path.resolve(__dirname, '../../', process.env.UPLOAD_DIR || 'storage/uploads')
  }
};

const GEMINI_PLACEHOLDERS = new Set([
  '',
  'your_gemini_api_key_here',
  'paste_your_gemini_api_key_here'
]);

function validateCriticalConfig() {
  const warnings = [];
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'replace_with_a_long_random_secret') {
    warnings.push('JWT_SECRET is missing or still uses the placeholder value in backend/.env. Replace it with a strong random secret.');
  }
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (GEMINI_PLACEHOLDERS.has(apiKey)) {
    warnings.push('GEMINI_API_KEY is not configured in backend/.env. AI generation endpoints will return a configuration error until set.');
  }
  return warnings;
}

module.exports = { env, validateCriticalConfig, GEMINI_PLACEHOLDERS };
