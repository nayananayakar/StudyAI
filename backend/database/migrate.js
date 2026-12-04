const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { env, buildMysqlSslConfig } = require('../src/config/env');

async function openMigrationConnection(dbConfig) {
  const ssl = buildMysqlSslConfig(dbConfig);
  const baseOptions = {
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
    multipleStatements: true,
    ...(ssl ? { ssl } : { allowPublicKeyRetrieval: dbConfig.allowPublicKeyRetrieval !== false })
  };

  try {
    return await mysql.createConnection({
      ...baseOptions,
      database: dbConfig.name
    });
  } catch (err) {
    // Only fall back to creating the schema when it does not exist yet
    if (err.code !== 'ER_BAD_DB_ERROR') {
      throw err;
    }

    const adminConn = await mysql.createConnection(baseOptions);
    try {
      await adminConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${dbConfig.name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
      await adminConn.query(`USE \`${dbConfig.name}\``);
      return adminConn;
    } catch (createErr) {
      await adminConn.end().catch(() => {});
      throw createErr;
    }
  }
}

async function runMigrations() {
  const connection = await openMigrationConnection(env.db);

  try {
    await connection.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        filename VARCHAR(255) NOT NULL UNIQUE,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    const migrationsDir = path.join(__dirname, 'migrations');
    const files = fs.readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    const [appliedRows] = await connection.query('SELECT filename FROM schema_migrations');
    const appliedSet = new Set(appliedRows.map((row) => row.filename));

    for (const file of files) {
      if (appliedSet.has(file)) {
        console.log(`[skip] ${file} already applied`);
        continue;
      }

      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      console.log(`[apply] Running migration ${file}...`);
      await connection.query(sql);
      await connection.query('INSERT INTO schema_migrations (filename) VALUES (?)', [file]);
      console.log(`[done] Applied ${file}`);
    }

    console.log('All database migrations are up to date.');
  } finally {
    await connection.end();
  }
}

runMigrations().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
