import { initAppShell } from '../components/sidebar.js';
import { authApi } from '../api/authApi.js';
import { updateStoredUser } from '../utils/storage.js';
import { setLoading } from '../utils/dom.js';
import { getInitials } from '../utils/format.js';
import { showToast } from '../components/toast.js';

(async function initProfilePage() {
  const user = await initAppShell({ activeNav: 'profile', pageTitle: 'My Profile' });
  if (!user) return;

  const profileForm = document.getElementById('profile-form');
  const avatarLg = document.getElementById('profile-avatar-lg');
  const bannerName = document.getElementById('profile-banner-name');
  const bannerMeta = document.getElementById('profile-banner-meta');

  function syncBanner(u) {
    if (avatarLg) {
      avatarLg.textContent = getInitials(u.full_name || 'Student');
      avatarLg.style.background = u.avatar_color || '#7656B8';
    }
    if (bannerName) bannerName.textContent = u.full_name || 'Student';
    if (bannerMeta) {
      bannerMeta.textContent = [
        u.email,
        u.institution,
        u.branch,
        u.semester,
        u.academic_level
      ].filter(Boolean).join(' · ');
    }
  }

  syncBanner(user);
  profileForm.fullName.value = user.full_name || '';
  document.getElementById('email').value = user.email || '';
  profileForm.institution.value = user.institution || '';
  profileForm.branch.value = user.branch || '';
  profileForm.semester.value = user.semester || '';
  profileForm.academicLevel.value = user.academic_level || 'Undergraduate';
  profileForm.targetExam.value = user.target_exam || '';
  profileForm.dailyStudyGoalHours.value = user.daily_study_goal_hours || 3;

  profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('save-profile-btn');
    setLoading(btn, true, 'Saving...');
    try {
      const res = await authApi.updateProfile({
        fullName: profileForm.fullName.value.trim(),
        institution: profileForm.institution.value.trim() || null,
        branch: profileForm.branch.value.trim() || null,
        semester: profileForm.semester.value.trim() || null,
        academicLevel: profileForm.academicLevel.value,
        targetExam: profileForm.targetExam.value.trim() || null,
        dailyStudyGoalHours: Number(profileForm.dailyStudyGoalHours.value)
      });
      updateStoredUser(res.user);
      syncBanner(res.user);
      showToast('Profile updated successfully.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(btn, false);
    }
  });
})();
