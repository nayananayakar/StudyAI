import { initAppShell } from '../components/sidebar.js';
import { openModal, closeModal, confirmAction } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { plannerApi } from '../api/plannerApi.js';
import { courseApi } from '../api/courseApi.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDate, formatDaysUntil, formatDurationMinutes } from '../utils/format.js';
import { ICONS } from '../utils/icons.js';

(async function initPlannerPage() {
  const user = await initAppShell({ activeNav: 'planner', pageTitle: 'Study Planner' });
  if (!user) return;

  const plansListEl = document.getElementById('plans-list');
  const remindersEl = document.getElementById('reminders-list');
  const tasksListEl = document.getElementById('tasks-list');
  const weeklyEl = document.getElementById('weekly-timetable');
  const statusFilter = document.getElementById('task-status-filter');
  const viewDailyBtn = document.getElementById('view-daily-btn');
  const viewWeeklyBtn = document.getElementById('view-weekly-btn');

  let plansCache = [];
  let tasksCache = [];
  let viewMode = 'daily';

  function switchView(mode) {
    viewMode = mode;
    viewDailyBtn.classList.toggle('active', mode === 'daily');
    viewWeeklyBtn.classList.toggle('active', mode === 'weekly');
    tasksListEl.style.display = mode === 'daily' ? 'flex' : 'none';
    weeklyEl.style.display = mode === 'weekly' ? 'grid' : 'none';
    renderWeeklyTimetable();
  }

  viewDailyBtn?.addEventListener('click', () => switchView('daily'));
  viewWeeklyBtn?.addEventListener('click', () => switchView('weekly'));

  function renderWeeklyTimetable() {
    if (viewMode !== 'weekly') return;
    const today = new Date();
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      days.push({
        iso,
        isToday: i === 0,
        label: d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
      });
    }

    weeklyEl.innerHTML = days.map((day) => {
      const dayTasks = tasksCache.filter((t) => String(t.scheduled_date || '').slice(0, 10) === day.iso);
      return `
        <div class="weekly-day-col ${day.isToday ? 'is-today' : ''}">
          <div class="weekly-day-head">${escapeHtml(day.label)}${day.isToday ? ' · Today' : ''}</div>
          ${dayTasks.length ? dayTasks.map((t) => `
            <div class="weekly-task-chip ${t.status === 'completed' ? 'completed' : ''}">
              <div class="font-semibold">${escapeHtml(t.title)}</div>
              <div class="text-xs text-muted" style="margin-top:3px;">${String(t.start_time || '').slice(0, 5)} · ${formatDurationMinutes(t.duration_minutes)}</div>
            </div>
          `).join('') : `<p class="text-xs text-muted">No sessions</p>`}
        </div>
      `;
    }).join('');
  }

  async function refresh() {
    const [{ plans }, { tasks }] = await Promise.all([
      plannerApi.listPlans(),
      plannerApi.listTasks({ status: statusFilter.value })
    ]);
    plansCache = plans || [];
    tasksCache = tasks || [];

    if (!plansCache.length) {
      plansListEl.innerHTML = `<div class="empty-state">No exam goals yet. Click <strong>+ Create Exam Goal</strong> to auto-generate your timetable!</div>`;
    } else {
      plansListEl.innerHTML = plansCache.map((p) => {
        const total = Number(p.total_tasks || 0);
        const done = Number(p.completed_tasks || 0);
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        const countdown = formatDaysUntil(p.exam_date);
        return `
          <div style="padding:14px;border:1px solid var(--border-color);border-radius:12px;">
            <div class="row-between" style="margin-bottom:8px;">
              <div style="min-width:0;">
                <div class="font-semibold text-sm truncate">${escapeHtml(p.title)}</div>
                <div class="text-xs text-muted">Exam: ${formatDate(p.exam_date)} ${countdown ? `(${countdown})` : ''} · ${p.daily_study_hours}h/day</div>
              </div>
              <button type="button" class="btn btn-ghost-danger btn-sm del-plan-btn" data-id="${p.id}" title="Delete plan">${ICONS.trash}</button>
            </div>
            <div class="row-between text-xs text-muted" style="margin-bottom:5px;">
              <span>${done}/${total} tasks done</span>
              <span class="font-bold tabular-nums">${pct}%</span>
            </div>
            <div class="progress-bar-track" style="height:6px;"><div class="progress-bar-fill" style="width:${pct}%;"></div></div>
          </div>
        `;
      }).join('');

      plansListEl.querySelectorAll('.del-plan-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const ok = await confirmAction({
            title: 'Delete Exam Goal',
            message: 'Delete this study plan and all of its scheduled tasks?',
            confirmLabel: 'Delete Plan'
          });
          if (!ok) return;
          await plannerApi.deletePlan(Number(btn.dataset.id));
          showToast('Plan deleted.', 'success');
          refresh();
        });
      });
    }

    const activeReminders = tasksCache.filter((t) => t.status === 'pending' && t.reminder_enabled);
    if (!activeReminders.length) {
      remindersEl.innerHTML = `<div class="empty-state">No pending reminders scheduled.</div>`;
    } else {
      remindersEl.innerHTML = activeReminders.slice(0, 5).map((t) => `
        <div class="row-between" style="padding:11px 14px;border:1px solid var(--border-color);border-radius:12px;">
          <div style="min-width:0;">
            <div class="font-semibold text-sm truncate">${escapeHtml(t.title)}</div>
            <div class="text-xs text-muted">${formatDate(t.scheduled_date)} at ${String(t.start_time || '').slice(0, 5)} · ${escapeHtml(t.task_type)}</div>
          </div>
          <span class="badge badge-primary">${formatDurationMinutes(t.duration_minutes)}</span>
        </div>
      `).join('');
    }

    if (!tasksCache.length) {
      tasksListEl.innerHTML = `<div class="empty-state">No scheduled study tasks found.</div>`;
    } else {
      const grouped = new Map();
      for (const t of tasksCache) {
        const key = String(t.scheduled_date || '').slice(0, 10) || 'Unscheduled';
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(t);
      }

      tasksListEl.innerHTML = Array.from(grouped.entries()).map(([dateKey, dayTasks]) => {
        const rel = formatDaysUntil(dateKey);
        const label = dateKey === 'Unscheduled' ? 'Unscheduled' : `${formatDate(dateKey)}${rel ? ` · ${rel}` : ''}`;
        return `
          <div class="planner-date-group">
            <div class="planner-date-heading">${escapeHtml(label)}</div>
            ${dayTasks.map((t) => `
              <div class="planner-task-row ${t.status === 'completed' ? 'completed' : ''}">
                <div style="display:flex;align-items:center;gap:12px;min-width:220px;flex:1;">
                  <input type="checkbox" class="task-done-chk planner-task-check" data-id="${t.id}" ${t.status === 'completed' ? 'checked' : ''} />
                  <div style="min-width:0;">
                    <div class="font-semibold text-sm planner-task-title">${escapeHtml(t.title)}</div>
                    <div class="text-xs text-muted">${String(t.start_time || '').slice(0, 5)} · ${formatDurationMinutes(t.duration_minutes)} ${t.course_title ? `· ${escapeHtml(t.course_title)}` : ''}</div>
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span class="badge ${t.task_type === 'revision' ? 'badge-warning' : t.task_type === 'quiz' ? 'badge-info' : 'badge-primary'}">${escapeHtml(t.task_type)}</span>
                  <button type="button" class="btn btn-secondary btn-sm toggle-rem-btn" data-id="${t.id}" data-rem="${t.reminder_enabled ? 1 : 0}">
                    ${t.reminder_enabled ? 'Reminder On' : 'Reminder Off'}
                  </button>
                  <button type="button" class="btn btn-ghost-danger btn-sm del-task-btn" data-id="${t.id}" title="Delete task">${ICONS.trash}</button>
                </div>
              </div>
            `).join('')}
          </div>
        `;
      }).join('');

      tasksListEl.querySelectorAll('.task-done-chk').forEach((chk) => {
        chk.addEventListener('change', async () => {
          await plannerApi.updateTask(Number(chk.dataset.id), {
            status: chk.checked ? 'completed' : 'pending'
          });
          showToast(chk.checked ? 'Task marked completed!' : 'Task reopened.', 'success');
          refresh();
        });
      });

      tasksListEl.querySelectorAll('.toggle-rem-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const isOn = btn.dataset.rem === '1';
          await plannerApi.updateTask(Number(btn.dataset.id), { reminderEnabled: !isOn });
          showToast(`Reminder turned ${!isOn ? 'on' : 'off'}.`, 'info');
          refresh();
        });
      });

      tasksListEl.querySelectorAll('.del-task-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await plannerApi.deleteTask(Number(btn.dataset.id));
          showToast('Task removed.', 'success');
          refresh();
        });
      });
    }

    renderWeeklyTimetable();
  }

  document.getElementById('new-plan-btn')?.addEventListener('click', async () => {
    const { courses } = await courseApi.list();
    const defaultDate = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    openModal({
      title: 'Create Exam Preparation Goal & Timetable',
      bodyHtml: `
        <form id="plan-form">
          <div class="form-group">
            <label class="form-label" for="pl-title">Exam Goal Title</label>
            <input class="form-control" id="pl-title" required placeholder="e.g. Finals Prep Timetable" />
          </div>
          <div class="form-group">
            <label class="form-label" for="pl-course">Focus Course (Optional)</label>
            <select class="form-select" id="pl-course"><option value="">All Pending Topics Across Courses</option>${courses.map((c) => `<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('')}</select>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="pl-exam">Examination Date</label>
              <input class="form-control" type="date" id="pl-exam" value="${defaultDate}" required />
            </div>
            <div class="form-group">
              <label class="form-label" for="pl-hours">Daily Study Hours</label>
              <input class="form-control" type="number" step="0.5" min="0.5" max="14" id="pl-hours" value="2.5" required />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="pl-time">Preferred Start Time</label>
            <input class="form-control" type="time" id="pl-time" value="18:00" />
          </div>
          <button type="submit" class="btn btn-primary btn-block">Generate Timetable</button>
        </form>
      `
    });
    document.getElementById('plan-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const courseVal = document.getElementById('pl-course').value;
        await plannerApi.createPlan({
          title: document.getElementById('pl-title').value.trim(),
          courseId: courseVal ? Number(courseVal) : null,
          examDate: document.getElementById('pl-exam').value,
          dailyStudyHours: Number(document.getElementById('pl-hours').value),
          preferredStartTime: document.getElementById('pl-time').value
        });
        closeModal();
        showToast('Study plan & timetable created!', 'success');
        refresh();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  document.getElementById('add-task-btn')?.addEventListener('click', () => {
    if (!plansCache.length) {
      showToast('Create an exam goal first before adding manual tasks.', 'warning');
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    openModal({
      title: 'Add Study Task',
      bodyHtml: `
        <form id="task-form">
          <div class="form-group">
            <label class="form-label" for="tk-plan">Study Plan</label>
            <select class="form-select" id="tk-plan">${plansCache.map((p) => `<option value="${p.id}">${escapeHtml(p.title)}</option>`).join('')}</select>
          </div>
          <div class="form-group">
            <label class="form-label" for="tk-title">Task Title</label>
            <input class="form-control" id="tk-title" required placeholder="e.g. Solve Chapter 4 Numericals" />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="tk-type">Session Type</label>
              <select class="form-select" id="tk-type">
                <option value="study">Study</option>
                <option value="revision">Revision</option>
                <option value="quiz">Quiz</option>
                <option value="flashcards">Flashcards</option>
                <option value="practice">Practice</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="tk-dur">Duration (Minutes)</label>
              <input class="form-control" type="number" min="15" max="360" id="tk-dur" value="60" />
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="tk-date">Date</label>
              <input class="form-control" type="date" id="tk-date" value="${today}" required />
            </div>
            <div class="form-group">
              <label class="form-label" for="tk-time">Start Time</label>
              <input class="form-control" type="time" id="tk-time" value="18:00" />
            </div>
          </div>
          <button type="submit" class="btn btn-primary btn-block">Add Task</button>
        </form>
      `
    });
    document.getElementById('task-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await plannerApi.createTask({
        planId: Number(document.getElementById('tk-plan').value),
        title: document.getElementById('tk-title').value.trim(),
        taskType: document.getElementById('tk-type').value,
        durationMinutes: Number(document.getElementById('tk-dur').value),
        scheduledDate: document.getElementById('tk-date').value,
        startTime: document.getElementById('tk-time').value
      });
      closeModal();
      showToast('Task added!', 'success');
      refresh();
    });
  });

  statusFilter.addEventListener('change', refresh);
  await refresh();
})();
