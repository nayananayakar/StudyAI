const fs = require('fs');
const path = require('path');

function ensureDirExists(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

async function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      throw err;
    }
  }
}

function sanitizeFilename(originalName) {
  const base = path.basename(originalName || 'document');
  return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180);
}

module.exports = {
  ensureDirExists,
  safeUnlink,
  sanitizeFilename
};
