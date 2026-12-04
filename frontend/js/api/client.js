import { API_BASE_URL } from '../config/constants.js';
import { getToken, clearAuthSession } from '../utils/storage.js';

export class ApiClientError extends Error {
  constructor(message, status, code, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest(path, options = {}) {
  const token = getToken();
  const headers = {
    ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body && !(options.body instanceof FormData) && typeof options.body !== 'string'
      ? JSON.stringify(options.body)
      : options.body
  });

  if (response.status === 401 && !options.skipAuthRedirect) {
    clearAuthSession();
    window.location.href = '/pages/login.html';
    throw new ApiClientError('Session expired. Redirecting to login.', 401, 'UNAUTHORIZED');
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) {
    const errObj = payload.error || {};
    throw new ApiClientError(
      errObj.message || `Request failed (${response.status})`,
      response.status,
      errObj.code || 'REQUEST_FAILED',
      errObj.details || null
    );
  }

  return payload.data;
}

export function uploadWithProgress(path, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE_URL}${path}`);

    const token = getToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && typeof onProgress === 'function') {
        const pct = Math.round((event.loaded / event.total) * 100);
        onProgress(pct);
      }
    });

    xhr.addEventListener('load', () => {
      if (xhr.status === 401) {
        clearAuthSession();
        window.location.href = '/pages/login.html';
        return reject(new ApiClientError('Session expired.', 401, 'UNAUTHORIZED'));
      }
      let payload = {};
      try {
        payload = JSON.parse(xhr.responseText || '{}');
      } catch {
        payload = {};
      }
      if (xhr.status >= 200 && xhr.status < 300 && payload.success !== false) {
        return resolve(payload.data);
      }
      const errObj = payload.error || {};
      return reject(new ApiClientError(errObj.message || 'Upload failed', xhr.status, errObj.code || 'UPLOAD_ERROR'));
    });

    xhr.addEventListener('error', () => {
      reject(new ApiClientError('Network error during file upload.', 0, 'NETWORK_ERROR'));
    });

    xhr.send(formData);
  });
}
