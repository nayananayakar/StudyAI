import { authApi } from '../api/authApi.js';
import { setAuthSession, getToken } from '../utils/storage.js';
import { setLoading } from '../utils/dom.js';
import { validateEmail } from '../utils/validators.js';
import { showToast } from '../components/toast.js';

if (getToken()) {
  window.location.href = '/pages/dashboard.html';
}

const form = document.getElementById('login-form');
const submitBtn = document.getElementById('login-submit');

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = form.email.value.trim();
  const password = form.password.value;

  if (!validateEmail(email)) {
    showToast('Please enter a valid email address.', 'error');
    return;
  }

  setLoading(submitBtn, true, 'Signing in...');
  try {
    const data = await authApi.login({ email, password });
    setAuthSession(data.token, data.user);
    window.location.href = '/pages/dashboard.html';
  } catch (err) {
    showToast(err.message || 'Login failed.', 'error');
  } finally {
    setLoading(submitBtn, false);
  }
});
