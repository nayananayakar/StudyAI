import { UPLOAD_LIMITS_MB } from '../config/constants.js';

const ALLOWED_EXTS = ['pdf', 'jpg', 'jpeg', 'png', 'docx'];

export function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function validateUploadFile(file) {
  if (!file) return 'Please choose a file.';
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!ALLOWED_EXTS.includes(ext)) {
    return 'Unsupported format. Allowed: PDF (max 100 MB), DOCX (max 25 MB), JPG/PNG (max 15 MB).';
  }
  const maxMb = UPLOAD_LIMITS_MB[ext] || 15;
  if (file.size > maxMb * 1024 * 1024) {
    return `${ext.toUpperCase()} file exceeds the ${maxMb} MB maximum limit.`;
  }
  return null;
}
