import { getToken, clearAuthSession, getStoredUser, updateStoredUser } from '../utils/storage.js';
import { authApi } from '../api/authApi.js';
import { getInitials } from '../utils/format.js';
import { escapeHtml } from '../utils/dom.js';
import { ICONS } from '../utils/icons.js';

const NAV_SECTIONS = [
  {
    title: 'WORKSPACE',
    items: [
      { href: '/pages/dashboard.html', id: 'dashboard', label: 'Dashboard', icon: ICONS.dashboard },
      { href: '/pages/courses.html', id: 'courses', label: 'My Courses', icon: ICONS.courses },
      { href: '/pages/ai-tools.html', id: 'ai-tools', label: 'AI Study Studio', icon: ICONS.ai },
      { href: '/pages/library.html', id: 'library', label: 'My Library', icon: ICONS.library },
      { href: '/pages/planner.html', id: 'planner', label: 'Study Planner', icon: ICONS.planner }
    ]
  },
  {
    title: 'ACCOUNT',
    items: [
      { href: '/pages/profile.html', id: 'profile', label: 'My Profile', icon: ICONS.profile },
      { href: '/pages/settings.html', id: 'settings', label: 'Settings', icon: ICONS.settings }
    ]
  }
];

export async function initAppShell({ activeNav, pageTitle }) {
  const token = getToken();
  if (!token) {
    window.location.href = '/pages/login.html';
    return null;
  }

  let user = getStoredUser();
  try {
    const res = await authApi.getMe();
    if (res?.user) {
      user = res.user;
      updateStoredUser(user);
    }
  } catch {
    // 401 redirects automatically inside apiRequest
  }

  const sidebarEl = document.getElementById('app-sidebar');
  if (sidebarEl) {
    sidebarEl.innerHTML = `
      <a href="/pages/dashboard.html" class="sidebar-brand">
        <img src="/assets/icons/logo.svg" alt="StudyAI Logo" />
        <div class="sidebar-brand-text">
          <span class="sidebar-brand-title">StudyAI</span>
          <span class="sidebar-brand-sub">Academic Workspace</span>
        </div>
      </a>
      <nav class="sidebar-nav" aria-label="Primary Navigation">
        ${NAV_SECTIONS.map(
          (section) => `
            <div class="nav-section">
              <div class="nav-section-title">${section.title}</div>
              ${section.items
                .map(
                  (item) => `
                    <a href="${item.href}" class="nav-link ${item.id === activeNav ? 'active' : ''}">
                      <span class="nav-link-icon">${item.icon}</span>
                      <span>${item.label}</span>
                    </a>`
                )
                .join('')}
            </div>`
        ).join('')}
      </nav>
      <div class="sidebar-footer">
        <button type="button" id="logout-btn" class="btn btn-secondary btn-block btn-sm">
          ${ICONS.logout}
          <span>Sign Out</span>
        </button>
      </div>
    `;

    const logoutBtn = document.getElementById('logout-btn');
    logoutBtn?.addEventListener('click', async () => {
      try {
        await authApi.logout();
      } catch {
        // Ignore network errors during logout
      }
      clearAuthSession();
      window.location.href = '/pages/login.html';
    });
  }

  const topbarEl = document.getElementById('app-topbar');
  if (topbarEl) {
    const displayName = user?.full_name || 'Student';
    const avatarColor = user?.avatar_color || '#7656B8';
    const quickActionHtml = activeNav !== 'ai-tools'
      ? `<a href="/pages/ai-tools.html" class="btn btn-primary btn-sm topbar-quick-cta">${ICONS.ai}<span>AI Study Studio</span></a>`
      : `<a href="/pages/library.html" class="btn btn-secondary btn-sm topbar-quick-cta">${ICONS.library}<span>My Library</span></a>`;

    topbarEl.innerHTML = `
      <div class="topbar-left">
        <button type="button" id="mobile-menu-btn" class="mobile-menu-btn" aria-label="Toggle Menu">${ICONS.menu}</button>
        <div class="topbar-breadcrumb">
          <span class="topbar-title">${escapeHtml(pageTitle || 'StudyAI')}</span>
        </div>
      </div>
      <div class="topbar-right">
        ${quickActionHtml}
        <a href="/pages/profile.html" class="user-pill" title="My Profile">
          <span class="user-avatar" style="background:${escapeHtml(avatarColor)};">${escapeHtml(getInitials(displayName))}</span>
          <span class="text-sm font-semibold user-pill-name">${escapeHtml(displayName)}</span>
        </a>
      </div>
    `;

    const overlay = document.getElementById('sidebar-overlay');
    const menuBtn = document.getElementById('mobile-menu-btn');
    const closeSidebar = () => {
      sidebarEl?.classList.remove('open');
      overlay?.classList.remove('open');
    };
    const toggleSidebar = () => {
      sidebarEl?.classList.toggle('open');
      overlay?.classList.toggle('open');
    };
    menuBtn?.addEventListener('click', toggleSidebar);
    overlay?.addEventListener('click', closeSidebar);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && sidebarEl?.classList.contains('open')) {
        closeSidebar();
      }
    });
  }

  return user;
}
