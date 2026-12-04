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

/**
 * Converts an uploaded file path inside uploadRoot into a portable relative path (e.g. "user_1/file.pdf").
 */
function toPortableStoragePath(filePath, uploadRoot) {
  if (!filePath) return '';
  if (!uploadRoot) return String(filePath).replace(/\\/g, '/');
  const resolvedRoot = path.resolve(uploadRoot);
  const resolvedFile = path.resolve(filePath);
  const rel = path.relative(resolvedRoot, resolvedFile);
  if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
    return rel.replace(/\\/g, '/');
  }
  return String(filePath).replace(/\\/g, '/');
}

function isAbsoluteAnyOs(targetPath) {
  return path.isAbsolute(targetPath) || /^[a-zA-Z]:[\\/]/.test(targetPath) || targetPath.startsWith('/');
}

/**
 * Resolves a document's stored file path across Windows/Linux environments and relocated upload roots.
 */
function resolveDocumentFilePath(doc, uploadRoot) {
  const storagePath = (doc && doc.storage_path ? String(doc.storage_path) : '').trim();

  if (storagePath && !isAbsoluteAnyOs(storagePath) && uploadRoot) {
    const relativeSegments = storagePath.split(/[\\/]+/).filter(Boolean);
    const candidate = path.resolve(uploadRoot, ...relativeSegments);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  if (storagePath && fs.existsSync(storagePath)) {
    return path.resolve(storagePath);
  }

  if (uploadRoot) {
    const fileName = (doc && doc.stored_name) || (storagePath ? path.win32.basename(storagePath) : '');
    if (fileName) {
      const userDir = doc && doc.user_id ? `user_${doc.user_id}` : '';
      const portableCandidate = userDir
        ? path.resolve(uploadRoot, userDir, fileName)
        : path.resolve(uploadRoot, fileName);
      if (fs.existsSync(portableCandidate)) {
        return portableCandidate;
      }
      return portableCandidate;
    }
  }

  return storagePath ? path.resolve(storagePath) : '';
}

module.exports = {
  ensureDirExists,
  safeUnlink,
  sanitizeFilename,
  toPortableStoragePath,
  resolveDocumentFilePath
};
