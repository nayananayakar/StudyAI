import { documentApi } from '../api/documentApi.js';
import { validateUploadFile } from '../utils/validators.js';
import { showToast } from './toast.js';

export function attachDocumentUploader({
  dropzoneEl,
  fileInputEl,
  progressWrapEl,
  progressFillEl,
  progressLabelEl,
  getExtraFields,
  onUploaded
}) {
  if (!dropzoneEl || !fileInputEl) return;

  const handleFile = async (file) => {
    const validationErr = validateUploadFile(file);
    if (validationErr) {
      showToast(validationErr, 'error');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    const extras = typeof getExtraFields === 'function' ? getExtraFields() : {};
    Object.entries(extras).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        formData.append(k, String(v));
      }
    });

    if (progressWrapEl) progressWrapEl.style.display = 'block';
    if (progressFillEl) progressFillEl.style.width = '0%';
    if (progressLabelEl) progressLabelEl.textContent = `Uploading ${file.name}...`;

    try {
      const result = await documentApi.upload(formData, (pct) => {
        if (progressFillEl) progressFillEl.style.width = `${pct}%`;
        if (progressLabelEl) {
          progressLabelEl.textContent = pct < 100
            ? `Uploading ${file.name} (${pct}%)...`
            : 'Extracting text / running OCR...';
        }
      });

      if (result?.document?.extraction_warnings) {
        showToast(result.document.extraction_warnings, 'warning', 6000);
      } else {
        showToast('Document uploaded and processed!', 'success');
      }

      if (typeof onUploaded === 'function') {
        onUploaded(result.document);
      }
    } catch (err) {
      showToast(err.message || 'Upload failed.', 'error');
    } finally {
      fileInputEl.value = '';
      setTimeout(() => {
        if (progressWrapEl) progressWrapEl.style.display = 'none';
      }, 900);
    }
  };

  dropzoneEl.addEventListener('click', () => fileInputEl.click());
  fileInputEl.addEventListener('change', () => {
    if (fileInputEl.files?.[0]) handleFile(fileInputEl.files[0]);
  });

  dropzoneEl.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzoneEl.classList.add('dragover');
  });
  dropzoneEl.addEventListener('dragleave', () => dropzoneEl.classList.remove('dragover'));
  dropzoneEl.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzoneEl.classList.remove('dragover');
    if (e.dataTransfer?.files?.[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  });
}
