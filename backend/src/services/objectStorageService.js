const fs = require('fs');
const path = require('path');
const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand
} = require('@aws-sdk/client-s3');
const { env, OBJECT_STORAGE_PLACEHOLDERS } = require('../config/env');
const ApiError = require('../utils/ApiError');

let s3ClientInstance = null;
let customS3Client = null;

/**
 * Allows automated tests to inject a mock S3-compatible client without hitting live storage.
 */
function setS3ClientForTest(client) {
  customS3Client = client || null;
}

function resetS3Client() {
  s3ClientInstance = null;
}

function isR2Configured(storageConfig = env.storage) {
  if (!storageConfig || !storageConfig.r2) return false;
  const { endpoint, bucket, accessKeyId, secretAccessKey } = storageConfig.r2;
  return Boolean(
    endpoint &&
      !endpoint.includes('your_cloudflare_account_id') &&
      !endpoint.includes('your_project_ref') &&
      bucket &&
      accessKeyId &&
      secretAccessKey &&
      !OBJECT_STORAGE_PLACEHOLDERS.has(accessKeyId) &&
      !OBJECT_STORAGE_PLACEHOLDERS.has(secretAccessKey)
  );
}

function getR2Client(storageConfig = env.storage) {
  if (customS3Client) {
    return customS3Client;
  }

  if (!isR2Configured(storageConfig)) {
    throw new ApiError(
      500,
      'Cloud object storage is not configured on the server.',
      'STORAGE_CONFIG_ERROR'
    );
  }

  if (!s3ClientInstance) {
    s3ClientInstance = new S3Client({
      region: storageConfig.r2.region || 'auto',
      endpoint: storageConfig.r2.endpoint,
      forcePathStyle: Boolean(storageConfig.r2.forcePathStyle),
      credentials: {
        accessKeyId: storageConfig.r2.accessKeyId,
        secretAccessKey: storageConfig.r2.secretAccessKey
      }
    });
  }

  return s3ClientInstance;
}

/**
 * Maps a document record or upload metadata to a deterministic private object key:
 * user_<userId>/<stored_name> (optionally prefixed by R2_KEY_PREFIX).
 */
function buildDocumentObjectKey({ userId, storedName, storagePath } = {}, storageConfig = env.storage) {
  const uid = Number(userId);
  if (!Number.isInteger(uid) || uid <= 0) {
    throw new ApiError(400, 'Invalid document owner for storage key.', 'INVALID_STORAGE_KEY');
  }

  const rawCandidate = (storedName || '').trim() || (storagePath ? path.win32.basename(String(storagePath)) : '');
  const safeName = path.posix.basename(rawCandidate.replace(/\\/g, '/')).trim();
  if (!safeName || safeName === '.' || safeName === '..' || safeName.includes('..')) {
    throw new ApiError(400, 'Invalid file name for storage key.', 'INVALID_STORAGE_KEY');
  }

  const baseKey = `user_${uid}/${safeName}`;
  const prefix = storageConfig?.r2?.keyPrefix ? `${storageConfig.r2.keyPrefix}/` : '';
  return `${prefix}${baseKey}`;
}

function isNotFoundS3Error(err) {
  const status = err?.$metadata?.httpStatusCode;
  const name = err?.name || err?.Code || '';
  return status === 404 || name === 'NoSuchKey' || name === 'NotFound';
}

async function putObjectFromFile({ filePath, key, contentType }, options = {}) {
  const storageConfig = options.storageConfig || env.storage;
  const client = options.client || getR2Client(storageConfig);
  const stat = await fs.promises.stat(filePath);
  const stream = fs.createReadStream(filePath);

  try {
    await client.send(
      new PutObjectCommand({
        Bucket: storageConfig.r2.bucket,
        Key: key,
        Body: stream,
        ContentType: contentType || 'application/octet-stream',
        ContentLength: stat.size
      })
    );
  } finally {
    stream.destroy();
  }

  return {
    bucket: storageConfig.r2.bucket,
    key,
    sizeBytes: stat.size
  };
}

async function getObjectStream({ key }, options = {}) {
  const storageConfig = options.storageConfig || env.storage;
  const client = options.client || getR2Client(storageConfig);

  try {
    const response = await client.send(
      new GetObjectCommand({
        Bucket: storageConfig.r2.bucket,
        Key: key
      })
    );

    if (!response || !response.Body) {
      throw new ApiError(404, 'Stored file is no longer available in object storage.', 'FILE_MISSING');
    }

    return {
      stream: response.Body,
      contentType: response.ContentType || null,
      contentLength: response.ContentLength !== undefined ? Number(response.ContentLength) : null,
      etag: response.ETag || null
    };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (isNotFoundS3Error(err)) {
      throw new ApiError(404, 'Stored file is no longer available in object storage.', 'FILE_MISSING');
    }
    throw err;
  }
}

async function headObject({ key }, options = {}) {
  const storageConfig = options.storageConfig || env.storage;
  const client = options.client || getR2Client(storageConfig);

  try {
    const response = await client.send(
      new HeadObjectCommand({
        Bucket: storageConfig.r2.bucket,
        Key: key
      })
    );
    return {
      exists: true,
      contentLength: response.ContentLength !== undefined ? Number(response.ContentLength) : null,
      contentType: response.ContentType || null,
      etag: response.ETag || null
    };
  } catch (err) {
    if (isNotFoundS3Error(err)) {
      return { exists: false, contentLength: null, contentType: null, etag: null };
    }
    throw err;
  }
}

async function deleteObject({ key }, options = {}) {
  if (!key) return { deleted: false };
  const storageConfig = options.storageConfig || env.storage;
  const client = options.client || getR2Client(storageConfig);

  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: storageConfig.r2.bucket,
        Key: key
      })
    );
    return { deleted: true };
  } catch (err) {
    if (isNotFoundS3Error(err)) {
      return { deleted: false };
    }
    throw err;
  }
}

module.exports = {
  setS3ClientForTest,
  resetS3Client,
  isR2Configured,
  getR2Client,
  buildDocumentObjectKey,
  putObjectFromFile,
  getObjectStream,
  headObject,
  deleteObject
};
