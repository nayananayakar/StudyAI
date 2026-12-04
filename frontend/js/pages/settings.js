import { initAppShell } from '../components/sidebar.js';
import { authApi } from '../api/authApi.js';
import { aiApi } from '../api/aiApi.js';
import { PREFS_STORAGE_KEY } from '../config/constants.js';
import { updateStoredUser } from '../utils/storage.js';
import { setLoading } from '../utils/dom.js';
import { showToast } from '../components/toast.js';

(async function initSettingsPage() {
  const user = await initAppShell({ activeNav: 'settings', pageTitle: 'Settings' });
  if (!user) return;

  const prefsForm = document.getElementById('settings-prefs-form');
  const passwordForm = document.getElementById('password-form');
  const aiStatusEl = document.getElementById('ai-config-status');
  const emailField = document.getElementById('pref-email-readonly');

  if (emailField) emailField.value = user.email || '';

  let selectedColor = user.avatar_color || '#7656B8';
  let existingPrefs = {};
  try {
    const dbPrefs = typeof user.preferences_json === 'string'
      ? JSON.parse(user.preferences_json)
      : user.preferences_json;
    const localPrefs = JSON.parse(localStorage.getItem(PREFS_STORAGE_KEY) || '{}');
    existingPrefs = { ...localPrefs, ...(dbPrefs || {}) };
  } catch {
    existingPrefs = {};
  }

  document.getElementById('pref-default-tool').value = existingPrefs.defaultTool || 'short_summary';
  document.getElementById('pref-quiz-diff').value = existingPrefs.defaultDifficulty || 'medium';
  document.getElementById('pref-reminders').checked = existingPrefs.remindersEnabled !== false;

  const swatches = document.querySelectorAll('.color-swatch');
  const highlightSwatches = () => {
    swatches.forEach((btn) => {
      btn.style.outline = btn.dataset.color === selectedColor ? '3px solid var(--primary-ring)' : 'none';
    });
  };
  highlightSwatches();

  swatches.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedColor = btn.dataset.color;
      highlightSwatches();
    });
  });

  try {
    const status = await aiApi.getStatus();
    aiStatusEl.innerHTML = status.configured
      ? `<span class="badge badge-success">Gemini Connected (${status.model})</span> · ${status.requestsToday}/${status.dailyLimit} requests used today`
      : `<span class="badge badge-warning">API Key Missing</span> · Configure <code>GEMINI_API_KEY</code> in <code>backend/.env</code>.`;
  } catch {
    aiStatusEl.textContent = 'Unable to check AI status.';
  }

  prefsForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('save-prefs-btn');
    setLoading(btn, true, 'Saving...');
    const preferences = {
      defaultTool: document.getElementById('pref-default-tool').value,
      defaultDifficulty: document.getElementById('pref-quiz-diff').value,
      remindersEnabled: document.getElementById('pref-reminders').checked
    };
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(preferences));
      const res = await authApi.updateProfile({
        avatarColor: selectedColor,
        preferences
      });
      updateStoredUser(res.user);
      showToast('Settings saved successfully.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(btn, false);
    }
  });

  passwordForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('save-password-btn');
    setLoading(btn, true, 'Updating...');
    try {
      await authApi.changePassword({
        currentPassword: passwordForm.currentPassword.value,
        newPassword: passwordForm.newPassword.value
      });
      passwordForm.reset();
      showToast('Password updated.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(btn, false);
    }
  });
})();
