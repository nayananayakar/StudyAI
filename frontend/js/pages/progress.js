import { initAppShell } from '../components/sidebar.js';
import { progressApi } from '../api/progressApi.js';
import { showToast } from '../components/toast.js';
import { escapeHtml } from '../utils/dom.js';
import { ICONS } from '../utils/icons.js';

(async function initProgressPage() {
  const user = await initAppShell({ activeNav: 'dashboard', pageTitle: 'Study Progress' });
  if (!user) return;

  document.getElementById('pr-icon-completed').innerHTML = ICONS.check;
  document.getElementById('pr-icon-pending').innerHTML = ICONS.clock;
  document.getElementById('pr-icon-quiz').innerHTML = ICONS.quiz;
  document.getElementById('pr-icon-weak').innerHTML = ICONS.target;

  try {
    const data = await progressApi.getAnalytics();
    document.getElementById('pr-completed').textContent = data.overview.completedTopics;
    document.getElementById('pr-pending').textContent = data.overview.pendingTopics;
    document.getElementById('pr-quiz-avg').textContent = `${data.overview.averageQuizScore}%`;
    document.getElementById('pr-weak-count').textContent = data.weakTopics.length;

    const quizCtx = document.getElementById('quiz-trend-chart')?.getContext('2d');
    if (quizCtx && window.Chart) {
      const labels = data.quizTrend.length
        ? data.quizTrend.map((q) => q.quiz_title.slice(0, 18))
        : ['No Attempts'];
      const scores = data.quizTrend.length
        ? data.quizTrend.map((q) => Number(q.score_percentage))
        : [0];

      new window.Chart(quizCtx, {
        type: 'line',
        data: {
          labels,
          datasets: [{
            label: 'Quiz Score (%)',
            data: scores,
            borderColor: '#7656B8',
            backgroundColor: 'rgba(118, 86, 184, 0.14)',
            borderWidth: 2.5,
            pointRadius: 4,
            pointBackgroundColor: '#7656B8',
            fill: true,
            tension: 0.32
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { min: 0, max: 100, grid: { color: 'rgba(15,23,42,0.06)' } },
            x: { grid: { display: false } }
          }
        }
      });
    }

    const actCtx = document.getElementById('study-activity-chart')?.getContext('2d');
    if (actCtx && window.Chart) {
      const labels = data.taskActivity.length ? data.taskActivity.map((a) => a.day) : ['Today'];
      const minutes = data.taskActivity.length ? data.taskActivity.map((a) => Number(a.completed_minutes || 0)) : [0];

      new window.Chart(actCtx, {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: 'Minutes Studied',
            data: minutes,
            backgroundColor: '#7656B8',
            borderRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, grid: { color: 'rgba(15,23,42,0.06)' } },
            x: { grid: { display: false } }
          }
        }
      });
    }

    const csContainer = document.getElementById('course-subject-progress');
    if (!data.courses.length && !data.subjects.length) {
      csContainer.innerHTML = `<div class="empty-state">Create courses and mark topics completed to track mastery.</div>`;
    } else {
      const courseHtml = data.courses.map((c) => `
        <div>
          <div class="row-between text-sm" style="margin-bottom:5px;">
            <a href="/pages/course-detail.html?id=${c.id}" class="font-semibold">${escapeHtml(c.title)}</a>
            <span class="tabular-nums font-semibold">${c.completed_topics}/${c.total_topics} (${c.completion_percentage}%)</span>
          </div>
          <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${c.completion_percentage}%;background:${escapeHtml(c.color_hex || 'var(--primary)')};"></div></div>
        </div>
      `).join('');

      const subjHtml = data.subjects.map((s) => `
        <div class="subject-progress-item">
          <div class="row-between text-xs text-muted" style="margin-bottom:5px;">
            <span>Subject: <strong>${escapeHtml(s.title)}</strong> (${escapeHtml(s.course_title)})</span>
            <span class="tabular-nums font-semibold">${s.completion_percentage}%</span>
          </div>
          <div class="progress-bar-track" style="height:6px;"><div class="progress-bar-fill" style="width:${s.completion_percentage}%;background:#0284c7;"></div></div>
        </div>
      `).join('');

      csContainer.innerHTML = courseHtml + subjHtml;
    }

    const weakEl = document.getElementById('weak-topics-list');
    if (!data.weakTopics.length) {
      weakEl.innerHTML = `<div class="empty-state">No weak topics flagged right now. Keep taking quizzes!</div>`;
    } else {
      weakEl.innerHTML = data.weakTopics.map((w) => {
        const qs = `${w.course_id ? `courseId=${w.course_id}&` : ''}${w.topic_id ? `topicId=${w.topic_id}` : ''}`;
        return `
          <div class="row-between" style="padding:12px 14px;border:1px solid var(--border-color);border-radius:12px;flex-wrap:wrap;">
            <div style="min-width:180px;">
              <div class="font-semibold text-sm">${escapeHtml(w.topic_title || 'General Topic')}</div>
              <div class="text-xs text-muted">${escapeHtml(w.course_title || '')} ${w.quiz_average !== null ? `· Quiz Avg: ${w.quiz_average}%` : ''}</div>
            </div>
            <div style="display:flex;gap:6px;">
              <a href="/pages/ai-tools.html?${qs}&tool=revision_notes" class="btn btn-primary btn-sm">Revise with AI</a>
              <a href="/pages/quiz.html" class="btn btn-secondary btn-sm">Practice Quiz</a>
            </div>
          </div>
        `;
      }).join('');
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
})();
