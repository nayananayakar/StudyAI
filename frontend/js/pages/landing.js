import { getToken } from '../utils/storage.js';

if (getToken()) {
  const navActions = document.getElementById('landing-nav-actions');
  const heroCta = document.getElementById('hero-cta-group');
  if (navActions) {
    navActions.innerHTML = `<a href="/pages/dashboard.html" class="btn btn-primary btn-sm">Open Dashboard</a>`;
  }
  if (heroCta) {
    heroCta.innerHTML = `<a href="/pages/dashboard.html" class="btn btn-primary btn-lg">Open Your Study Dashboard</a>`;
  }
}
