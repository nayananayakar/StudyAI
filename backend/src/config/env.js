const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function parseBoolean(value, defaultValue = false) {
  if (value === undefined || value === null || value === '') return defaultValue;
  const normalized = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  return defaultValue;
}

function parseMysqlUrl(rawUrl) {
  if (!rawUrl || !String(rawUrl).trim()) return null;
  try {
    const parsed = new URL(String(rawUrl).trim());
    if (!parsed.protocol.startsWith('mysql')) return null;
    const sslMode = (parsed.searchParams.get('ssl-mode') || parsed.searchParams.get('sslMode') || '').toUpperCase();
    const sslParam = parsed.searchParams.get('ssl');
    return {
      host: parsed.hostname || undefined,
      port: parsed.port ? Number(parsed.port) : undefined,
      user: parsed.username ? decodeURIComponent(parsed.username) : undefined,
      password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
      name: parsed.pathname ? decodeURIComponent(parsed.pathname.replace(/^\/+/, '')) : undefined,
      ssl: sslParam !== null ? parseBoolean(sslParam, false) : ['REQUIRED', 'VERIFY_CA', 'VERIFY_IDENTITY'].includes(sslMode)
    };
  } catch {
    return null;
  }
}

/**
 * Resolves MySQL connection configuration supporting explicit DB_* variables,
 * Railway's MYSQL* variables, and mysql:// connection URLs.
 */
function resolveDatabaseConfig(rawEnv = process.env) {
  const urlConfig =
    parseMysqlUrl(rawEnv.DB_URL) ||
    parseMysqlUrl(rawEnv.MYSQL_URL) ||
    parseMysqlUrl(rawEnv.MYSQL_PRIVATE_URL) ||
    parseMysqlUrl(rawEnv.DATABASE_URL) ||
    {};

  const sslEnabled =
    rawEnv.DB_SSL !== undefined && rawEnv.DB_SSL !== ''
      ? parseBoolean(rawEnv.DB_SSL, false)
      : Boolean(urlConfig.ssl);

  return {
    host: rawEnv.DB_HOST || rawEnv.MYSQLHOST || urlConfig.host || '127.0.0.1',
    port: Number(rawEnv.DB_PORT || rawEnv.MYSQLPORT || urlConfig.port || 3306),
    user: rawEnv.DB_USER || rawEnv.MYSQLUSER || urlConfig.user || 'root',
    password:
      rawEnv.DB_PASSWORD !== undefined && rawEnv.DB_PASSWORD !== ''
        ? rawEnv.DB_PASSWORD
        : rawEnv.MYSQLPASSWORD !== undefined && rawEnv.MYSQLPASSWORD !== ''
          ? rawEnv.MYSQLPASSWORD
          : urlConfig.password || '',
    name: rawEnv.DB_NAME || rawEnv.MYSQLDATABASE || urlConfig.name || 'studyai_db',
    connectionLimit: Number(rawEnv.DB_CONNECTION_LIMIT || 10),
    ssl: sslEnabled,
    allowPublicKeyRetrieval:
      rawEnv.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== undefined && rawEnv.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== ''
        ? parseBoolean(rawEnv.DB_ALLOW_PUBLIC_KEY_RETRIEVAL, !sslEnabled)
        : !sslEnabled,
    sslRejectUnauthorized: parseBoolean(rawEnv.DB_SSL_REJECT_UNAUTHORIZED, true),
    sslCa: rawEnv.DB_SSL_CA ? String(rawEnv.DB_SSL_CA).replace(/\\n/g, '\n') : ''
  };
}

function buildMysqlSslConfig(dbConfig) {
  if (!dbConfig || !dbConfig.ssl) return undefined;
  const ssl = {
    rejectUnauthorized: dbConfig.sslRejectUnauthorized !== false
  };
  if (dbConfig.sslCa) {
    ssl.ca = dbConfig.sslCa;
  }
  return ssl;
}

function isObjectStorageDriver(driver) {
  return driver === 'r2' || driver === 's3';
}

function resolveStorageConfig(rawEnv = process.env) {
  const driverRaw = (rawEnv.STORAGE_DRIVER || 'local').trim().toLowerCase();
  const driver = isObjectStorageDriver(driverRaw) ? driverRaw : 'local';
  const accountId = (rawEnv.R2_ACCOUNT_ID || '').trim();
  const rawEndpoint = (rawEnv.S3_ENDPOINT || rawEnv.R2_ENDPOINT || '').trim();
  const endpoint = (
    rawEndpoint || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '')
  ).replace(/\/+$/, '');
  const forcePathStyleDefault = driver === 's3' && !endpoint.includes('.r2.cloudflarestorage.com');

  return {
    driver,
    r2: {
      accountId,
      endpoint,
      region: (rawEnv.S3_REGION || rawEnv.R2_REGION || 'auto').trim(),
      forcePathStyle:
        rawEnv.S3_FORCE_PATH_STYLE !== undefined && rawEnv.S3_FORCE_PATH_STYLE !== ''
          ? parseBoolean(rawEnv.S3_FORCE_PATH_STYLE, forcePathStyleDefault)
          : forcePathStyleDefault,
      bucket: (rawEnv.S3_BUCKET || rawEnv.R2_BUCKET || 'studyai-documents').trim(),
      accessKeyId: (rawEnv.S3_ACCESS_KEY_ID || rawEnv.R2_ACCESS_KEY_ID || '').trim(),
      secretAccessKey: (rawEnv.S3_SECRET_ACCESS_KEY || rawEnv.R2_SECRET_ACCESS_KEY || '').trim(),
      keyPrefix: (rawEnv.S3_KEY_PREFIX || rawEnv.R2_KEY_PREFIX || '').trim().replace(/^\/+|\/+$/g, '')
    }
  };
}

const NODE_ENV = process.env.NODE_ENV || 'development';

const env = {
  nodeEnv: NODE_ENV,
  port: Number(process.env.PORT || 5000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5000',
  db: resolveDatabaseConfig(process.env),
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
  },
  storage: resolveStorageConfig(process.env)
};

const GEMINI_PLACEHOLDERS = new Set([
  '',
  'your_gemini_api_key_here',
  'paste_your_gemini_api_key_here'
]);

const OBJECT_STORAGE_PLACEHOLDERS = new Set([
  '',
  'your_cloudflare_account_id',
  'your_r2_access_key_id',
  'your_r2_secret_access_key',
  'your_s3_access_key_id',
  'your_s3_secret_access_key'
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
  if (isObjectStorageDriver(env.storage.driver)) {
    const { endpoint, bucket, accessKeyId, secretAccessKey } = env.storage.r2;
    if (
      !endpoint ||
      endpoint.includes('your_cloudflare_account_id') ||
      endpoint.includes('your_project_ref') ||
      !bucket ||
      OBJECT_STORAGE_PLACEHOLDERS.has(accessKeyId) ||
      OBJECT_STORAGE_PLACEHOLDERS.has(secretAccessKey)
    ) {
      warnings.push(`STORAGE_DRIVER is set to ${env.storage.driver}, but S3/R2 credentials or endpoint are missing.`);
    }
  }
  return warnings;
}

module.exports = {
  env,
  validateCriticalConfig,
  GEMINI_PLACEHOLDERS,
  R2_PLACEHOLDERS: OBJECT_STORAGE_PLACEHOLDERS,
  OBJECT_STORAGE_PLACEHOLDERS,
  resolveDatabaseConfig,
  buildMysqlSslConfig,
  resolveStorageConfig,
  isObjectStorageDriver
};
