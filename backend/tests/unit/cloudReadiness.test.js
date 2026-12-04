const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { resolveDatabaseConfig, buildMysqlSslConfig } = require('../../src/config/env');
const { toPortableStoragePath, resolveDocumentFilePath } = require('../../src/utils/fileUtils');

test('resolveDatabaseConfig supports explicit DB_*, Railway MYSQL*, and mysql:// URLs', () => {
  const fromRailwayVars = resolveDatabaseConfig({
    MYSQLHOST: 'mysql.railway.internal',
    MYSQLPORT: '3307',
    MYSQLUSER: 'railway_user',
    MYSQLPASSWORD: 'secret_value',
    MYSQLDATABASE: 'railway'
  });
  assert.equal(fromRailwayVars.host, 'mysql.railway.internal');
  assert.equal(fromRailwayVars.port, 3307);
  assert.equal(fromRailwayVars.user, 'railway_user');
  assert.equal(fromRailwayVars.password, 'secret_value');
  assert.equal(fromRailwayVars.name, 'railway');
  assert.equal(fromRailwayVars.ssl, false);
  assert.equal(fromRailwayVars.allowPublicKeyRetrieval, true);
  assert.equal(buildMysqlSslConfig(fromRailwayVars), undefined);

  const fromUrl = resolveDatabaseConfig({
    MYSQL_URL: 'mysql://alice:p%40ss%2F123@proxy.rlwy.net:41234/studyai?ssl-mode=REQUIRED'
  });
  assert.equal(fromUrl.host, 'proxy.rlwy.net');
  assert.equal(fromUrl.port, 41234);
  assert.equal(fromUrl.user, 'alice');
  assert.equal(fromUrl.password, 'p@ss/123');
  assert.equal(fromUrl.name, 'studyai');
  assert.equal(fromUrl.ssl, true);
  assert.equal(fromUrl.allowPublicKeyRetrieval, false);
  assert.deepEqual(buildMysqlSslConfig(fromUrl), { rejectUnauthorized: true });

  const explicitOverrides = resolveDatabaseConfig({
    DB_HOST: '127.0.0.1',
    DB_NAME: 'studyai',
    MYSQLHOST: 'mysql.railway.internal',
    MYSQLDATABASE: 'railway',
    DB_SSL: 'false'
  });
  assert.equal(explicitOverrides.host, '127.0.0.1');
  assert.equal(explicitOverrides.name, 'studyai');
  assert.equal(explicitOverrides.ssl, false);
});

test('toPortableStoragePath and resolveDocumentFilePath support portable and migrated paths', async () => {
  const tmpRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'studyai-uploads-'));

  try {
    const userDir = path.join(tmpRoot, 'user_1');
    await fs.promises.mkdir(userDir, { recursive: true });
    const filePath = path.join(userDir, 'sample-note.pdf');
    await fs.promises.writeFile(filePath, Buffer.from('%PDF-1.4\n'));

    const portable = toPortableStoragePath(filePath, tmpRoot);
    assert.equal(portable, 'user_1/sample-note.pdf');

    const resolvedFromPortable = resolveDocumentFilePath(
      { user_id: 1, stored_name: 'sample-note.pdf', storage_path: portable },
      tmpRoot
    );
    assert.equal(resolvedFromPortable, filePath);

    // Simulates a migrated Windows DB row running on a Linux/cloud volume
    const resolvedFromWindowsRow = resolveDocumentFilePath(
      {
        user_id: 1,
        stored_name: 'sample-note.pdf',
        storage_path: 'D:\\studyAI\\backend\\storage\\uploads\\user_1\\sample-note.pdf'
      },
      tmpRoot
    );
    assert.equal(resolvedFromWindowsRow, filePath);
  } finally {
    await fs.promises.rm(tmpRoot, { recursive: true, force: true });
  }
});
