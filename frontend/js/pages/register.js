import { authApi } from '../api/authApi.js';
import { setAuthSession, getToken } from '../utils/storage.js';
import { setLoading } from '../utils/dom.js';
import { validateEmail } from '../utils/validators.js';
import { showToast } from '../components/toast.js';

if (getToken()) {
  window.location.href = '/pages/dashboard.html';
}

const form = document.getElementById('register-form');
const submitBtn = document.getElementById('register-submit');

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    fullName: form.fullName.value.trim(),
    email: form.email.value.trim(),
    password: form.password.value,
    academicLevel: form.academicLevel.value,
    institution: form.institution.value.trim() || null,
    branch: form.branch?.value.trim() || null,
    semester: form.semester?.value.trim() || null,
    targetExam: form.targetExam.value.trim() || null
  };

  if (!validateEmail(payload.email)) {
    showToast('Please enter a valid email address.', 'error');
    return;
  }
  if (payload.password.length < 8) {
    showToast('Password must be at least 8 characters long.', 'error');
    return;
  }

  setLoading(submitBtn, true, 'Creating account...');
  try {
    const data = await authApi.register(payload);
    setAuthSession(data.token, data.user);
    window.location.href = '/pages/dashboard.html';
  } catch (err) {
    showToast(err.message || 'Registration failed.', 'error');
  } finally {
    setLoading(submitBtn, false);
  }
});
