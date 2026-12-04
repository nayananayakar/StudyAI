const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { Readable } = require('stream');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';

const { env, resolveStorageConfig } = require('../../src/config/env');
const { createApp } = require('../../src/app');
const { closePool } = require('../../src/config/database');
const userModel = require('../../src/models/userModel');
const documentModel = require('../../src/models/documentModel');
const objectStorageService = require('../../src/services/objectStorageService');

function createInMemoryS3Client() {
  const objects = new Map();
  return {
    objects,
    async send(command) {
      const cmdName = command.constructor.name;
      const input = command.input || {};

      if (cmdName === 'PutObjectCommand') {
        const chunks = [];
        for await (const chunk of input.Body) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        const buffer = Buffer.concat(chunks);
        objects.set(`${input.Bucket}/${input.Key}`, {
          buffer,
          contentType: input.ContentType,
          contentLength: buffer.length
        });
        return { ETag: '"mock-etag"' };
      }

      if (cmdName === 'HeadObjectCommand') {
        const item = objects.get(`${input.Bucket}/${input.Key}`);
        if (!item) {
          const err = new Error('NotFound');
          err.name = 'NotFound';
          err.$metadata = { httpStatusCode: 404 };
          throw err;
        }
        return {
          ContentLength: item.contentLength,
          ContentType: item.contentType,
          ETag: '"mock-etag"'
        };
      }

      if (cmdName === 'GetObjectCommand') {
        const item = objects.get(`${input.Bucket}/${input.Key}`);
        if (!item) {
          const err = new Error('NoSuchKey');
          err.name = 'NoSuchKey';
          err.$metadata = { httpStatusCode: 404 };
          throw err;
        }
        return {
          Body: Readable.from(item.buffer),
          ContentType: item.contentType,
          ContentLength: item.contentLength,
          ETag: '"mock-etag"'
        };
      }

      if (cmdName === 'DeleteObjectCommand') {
        objects.delete(`${input.Bucket}/${input.Key}`);
        return {};
      }

      throw new Error(`Unsupported command: ${cmdName}`);
    }
  };
}

test('resolveStorageConfig and buildDocumentObjectKey handle R2 settings and key mapping safely', () => {
  const defaultCfg = resolveStorageConfig({});
  assert.equal(defaultCfg.driver, 'local');
  assert.equal(defaultCfg.r2.bucket, 'studyai-documents');

  const r2Cfg = resolveStorageConfig({
    STORAGE_DRIVER: 'r2',
    R2_ACCOUNT_ID: 'acc123',
    R2_BUCKET: 'studyai-documents',
    R2_ACCESS_KEY_ID: 'ak_live_example',
    R2_SECRET_ACCESS_KEY: 'sk_live_example'
  });
  assert.equal(r2Cfg.driver, 'r2');
  assert.equal(r2Cfg.r2.endpoint, 'https://acc123.r2.cloudflarestorage.com');
  assert.equal(r2Cfg.r2.region, 'auto');
  assert.equal(r2Cfg.r2.forcePathStyle, false);
  assert.equal(objectStorageService.isR2Configured(r2Cfg), true);

  const supabaseCfg = resolveStorageConfig({
    STORAGE_DRIVER: 's3',
    S3_ENDPOINT: 'https://demo123.supabase.co/storage/v1/s3',
    S3_REGION: 'ap-south-1',
    S3_BUCKET: 'studyai-documents',
    S3_ACCESS_KEY_ID: 's3_ak_test',
    S3_SECRET_ACCESS_KEY: 's3_sk_test'
  });
  assert.equal(supabaseCfg.driver, 's3');
  assert.equal(supabaseCfg.r2.endpoint, 'https://demo123.supabase.co/storage/v1/s3');
  assert.equal(supabaseCfg.r2.region, 'ap-south-1');
  assert.equal(supabaseCfg.r2.forcePathStyle, true);
  assert.equal(objectStorageService.isR2Configured(supabaseCfg), true);

  assert.equal(
    objectStorageService.buildDocumentObjectKey({ userId: 1, storedName: 'abc.pdf' }, r2Cfg),
    'user_1/abc.pdf'
  );
  assert.equal(
    objectStorageService.buildDocumentObjectKey(
      { userId: 1, storagePath: 'D:\\studyAI\\backend\\storage\\uploads\\user_1\\legacy.pdf' },
      r2Cfg
    ),
    'user_1/legacy.pdf'
  );
  assert.throws(() => objectStorageService.buildDocumentObjectKey({ userId: 0, storedName: 'x.pdf' }), /Invalid document owner/);
  assert.throws(() => objectStorageService.buildDocumentObjectKey({ userId: 1, storedName: '..' }), /Invalid file name/);
});

test('objectStorageService put, head, stream, and delete handle binary data and 404 errors', async () => {
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'studyai-r2-unit-'));
  const samplePath = path.join(tmpDir, 'notes.pdf');
  const payload = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
  await fs.promises.writeFile(samplePath, payload);

  const mockClient = createInMemoryS3Client();
  const storageConfig = resolveStorageConfig({
    STORAGE_DRIVER: 'r2',
    R2_ACCOUNT_ID: 'acc123',
    R2_BUCKET: 'studyai-documents',
    R2_ACCESS_KEY_ID: 'ak_test',
    R2_SECRET_ACCESS_KEY: 'sk_test'
  });

  try {
    const uploaded = await objectStorageService.putObjectFromFile(
      { filePath: samplePath, key: 'user_1/notes.pdf', contentType: 'application/pdf' },
      { client: mockClient, storageConfig }
    );
    assert.equal(uploaded.sizeBytes, payload.length);

    const head = await objectStorageService.headObject(
      { key: 'user_1/notes.pdf' },
      { client: mockClient, storageConfig }
    );
    assert.equal(head.exists, true);
    assert.equal(head.contentLength, payload.length);

    const downloaded = await objectStorageService.getObjectStream(
      { key: 'user_1/notes.pdf' },
      { client: mockClient, storageConfig }
    );
    const chunks = [];
    for await (const c of downloaded.stream) chunks.push(c);
    assert.deepEqual(Buffer.concat(chunks), payload);

    await objectStorageService.deleteObject(
      { key: 'user_1/notes.pdf' },
      { client: mockClient, storageConfig }
    );
    const afterDelete = await objectStorageService.headObject(
      { key: 'user_1/notes.pdf' },
      { client: mockClient, storageConfig }
    );
    assert.equal(afterDelete.exists, false);

    await assert.rejects(
      () => objectStorageService.getObjectStream({ key: 'user_1/notes.pdf' }, { client: mockClient, storageConfig }),
      (err) => err.statusCode === 404 && err.code === 'FILE_MISSING'
    );
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Document endpoints support R2 upload/download/ownership/validation and keep local disk mode working', async () => {
  const originalFindById = userModel.findById;
  const originalCreateDoc = documentModel.createDocument;
  const originalFindDoc = documentModel.findByIdForUser;
  const originalDeleteDoc = documentModel.deleteByIdForUser;
  const originalStorage = { ...env.storage, r2: { ...env.storage.r2 } };
  const originalUploadDir = env.upload.uploadDir;

  const tmpUploadRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'studyai-local-mode-'));
  const mockClient = createInMemoryS3Client();
  const docs = new Map();
  let nextDocId = 100;

  userModel.findById = async (id) => ({ id, full_name: `Student ${id}`, email: `u${id}@studyai.test` });
  documentModel.createDocument = async (docData) => {
    const id = ++nextDocId;
    const record = {
      id,
      user_id: docData.userId,
      original_name: docData.originalName,
      stored_name: docData.storedName,
      storage_path: docData.storagePath,
      mime_type: docData.mimeType,
      file_extension: docData.fileExtension,
      file_size_bytes: docData.fileSizeBytes
    };
    docs.set(id, record);
    return record;
  };
  documentModel.findByIdForUser = async (id, userId) => {
    const doc = docs.get(id);
    return doc && doc.user_id === userId ? doc : null;
  };
  documentModel.deleteByIdForUser = async (id, userId) => {
    const doc = docs.get(id);
    if (!doc || doc.user_id !== userId) return null;
    docs.delete(id);
    return doc;
  };

  let server;
  try {
    const app = createApp();
    let baseUrl;
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });

    const tokenA = jwt.sign({ sub: 1, email: 'u1@studyai.test' }, env.jwt.secret, { expiresIn: '1h' });
    const tokenB = jwt.sign({ sub: 2, email: 'u2@studyai.test' }, env.jwt.secret, { expiresIn: '1h' });

    // 1) R2 mode
    env.storage.driver = 'r2';
    env.storage.r2 = {
      accountId: 'acc123',
      endpoint: 'https://acc123.r2.cloudflarestorage.com',
      bucket: 'studyai-documents',
      accessKeyId: 'ak_test',
      secretAccessKey: 'sk_test',
      keyPrefix: ''
    };
    objectStorageService.setS3ClientForTest(mockClient);

    const pdfBytes = Buffer.from(
      '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n183\n%%EOF\n',
      'latin1'
    );
    const validForm = new FormData();
    validForm.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'notes.pdf');
    const uploadRes = await fetch(`${baseUrl}/api/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: validForm
    });
    assert.equal(uploadRes.status, 201);
    const uploadJson = await uploadRes.json();
    const docId = uploadJson.data.document.id;
    assert.match(uploadJson.data.document.storage_path, /^user_1\/.+\.pdf$/);
    assert.equal(mockClient.objects.size, 1);

    // Download and verify exact bytes
    const downloadRes = await fetch(`${baseUrl}/api/documents/${docId}/file?download=1`, {
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.equal(downloadRes.status, 200);
    assert.equal(downloadRes.headers.get('content-type'), 'application/pdf');
    const downloadedBuf = Buffer.from(await downloadRes.arrayBuffer());
    assert.deepEqual(downloadedBuf, pdfBytes);

    // Cross-user isolation: Student B cannot download Student A's document
    const userBRes = await fetch(`${baseUrl}/api/documents/${docId}/file`, {
      headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.equal(userBRes.status, 404);

    // Invalid file extension rejected
    const badExtForm = new FormData();
    badExtForm.append('file', new Blob(['#!/bin/sh'], { type: 'text/plain' }), 'script.sh');
    const badExtRes = await fetch(`${baseUrl}/api/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: badExtForm
    });
    assert.equal(badExtRes.status, 400);

    // Spoofed magic bytes rejected before reaching R2
    const spoofForm = new FormData();
    spoofForm.append('file', new Blob(['not-a-pdf'], { type: 'application/pdf' }), 'spoof.pdf');
    const spoofRes = await fetch(`${baseUrl}/api/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: spoofForm
    });
    assert.equal(spoofRes.status, 400);
    const spoofJson = await spoofRes.json();
    assert.equal(spoofJson.error.code, 'INVALID_FILE_SIGNATURE');

    // Delete removes from R2
    const delRes = await fetch(`${baseUrl}/api/documents/${docId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.equal(delRes.status, 200);
    assert.equal(mockClient.objects.size, 0);

    // 2) Local disk mode still works
    env.storage.driver = 'local';
    env.upload.uploadDir = tmpUploadRoot;
    objectStorageService.setS3ClientForTest(null);

    const localForm = new FormData();
    localForm.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'local-notes.pdf');
    const localUp = await fetch(`${baseUrl}/api/documents/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: localForm
    });
    assert.equal(localUp.status, 201);
    const localUpJson = await localUp.json();
    const localDocId = localUpJson.data.document.id;

    const localDown = await fetch(`${baseUrl}/api/documents/${localDocId}/file`, {
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.equal(localDown.status, 200);
    assert.deepEqual(Buffer.from(await localDown.arrayBuffer()), pdfBytes);

    const localDel = await fetch(`${baseUrl}/api/documents/${localDocId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.equal(localDel.status, 200);
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    objectStorageService.setS3ClientForTest(null);
    userModel.findById = originalFindById;
    documentModel.createDocument = originalCreateDoc;
    documentModel.findByIdForUser = originalFindDoc;
    documentModel.deleteByIdForUser = originalDeleteDoc;
    env.storage.driver = originalStorage.driver;
    env.storage.r2 = originalStorage.r2;
    env.upload.uploadDir = originalUploadDir;
    await fs.promises.rm(tmpUploadRoot, { recursive: true, force: true });
    await closePool();
  }
});
