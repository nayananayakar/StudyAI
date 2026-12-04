import { initAppShell } from '../components/sidebar.js';
import { openModal, closeModal, confirmAction } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { courseApi } from '../api/courseApi.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDate, formatDaysUntil } from '../utils/format.js';
import { ICONS } from '../utils/icons.js';

(async function initCoursesPage() {
  const user = await initAppShell({ activeNav: 'courses', pageTitle: 'My Courses' });
  if (!user) return;

  const gridEl = document.getElementById('courses-grid');

  function openCourseModal(existing = null) {
    const isEdit = Boolean(existing);
    openModal({
      title: isEdit ? 'Edit Course' : 'Create New Course',
      bodyHtml: `
        <form id="course-modal-form">
          <div class="form-group">
            <label class="form-label" for="c-title">Course Title</label>
            <input class="form-control" id="c-title" required value="${escapeHtml(existing?.title || '')}" placeholder="e.g. Data Structures & Algorithms" />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="c-code">Course Code</label>
              <input class="form-control" id="c-code" value="${escapeHtml(existing?.code || '')}" placeholder="CS301" />
            </div>
            <div class="form-group">
              <label class="form-label" for="c-term">Semester / Term</label>
              <input class="form-control" id="c-term" value="${escapeHtml(existing?.term || '')}" placeholder="Fall 2026" />
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="c-exam">Exam Date</label>
              <input class="form-control" type="date" id="c-exam" value="${existing?.exam_date ? String(existing.exam_date).slice(0, 10) : ''}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="c-color">Accent Color</label>
              <input class="form-control" type="color" id="c-color" value="${existing?.color_hex || '#7656B8'}" style="height:42px;padding:4px;" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="c-desc">Description</label>
            <textarea class="form-textarea" id="c-desc" placeholder="Syllabus goals or instructor notes...">${escapeHtml(existing?.description || '')}</textarea>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:12px;">
            <button type="button" class="btn btn-secondary" id="c-cancel-btn">Cancel</button>
            <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Create Course'}</button>
          </div>
        </form>
      `
    });

    document.getElementById('c-cancel-btn')?.addEventListener('click', closeModal);
    document.getElementById('course-modal-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        title: document.getElementById('c-title').value.trim(),
        code: document.getElementById('c-code').value.trim() || null,
        term: document.getElementById('c-term').value.trim() || null,
        examDate: document.getElementById('c-exam').value || null,
        colorHex: document.getElementById('c-color').value,
        description: document.getElementById('c-desc').value.trim() || null
      };

      try {
        if (isEdit) {
          await courseApi.update(existing.id, payload);
          showToast('Course updated.', 'success');
        } else {
          await courseApi.create(payload);
          showToast('Course created!', 'success');
        }
        closeModal();
        loadCourses();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  async function loadCourses() {
    try {
      const { courses } = await courseApi.list();
      if (!courses.length) {
        gridEl.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">No courses yet. Click <strong>+ Create Course</strong> to organize subjects, syllabus modules, and topic notes!</div>`;
        return;
      }

      gridEl.innerHTML = courses.map((c) => {
        const total = Number(c.total_topics || 0);
        const done = Number(c.completed_topics || 0);
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        const countdown = formatDaysUntil(c.exam_date);
        return `
          <article class="card course-card" style="border-top-color:${escapeHtml(c.color_hex || '#7656B8')};">
            <div>
              <div class="row-between" style="margin-bottom:10px;">
                <span class="badge badge-neutral">${escapeHtml(c.code || 'COURSE')}</span>
                ${c.exam_date
                  ? `<span class="badge badge-info" title="Exam: ${formatDate(c.exam_date)}">${countdown || formatDate(c.exam_date)}</span>`
                  : `<span class="text-xs text-muted">${escapeHtml(c.term || '')}</span>`
                }
              </div>
              <h3>${escapeHtml(c.title)}</h3>
              <p class="text-sm" style="margin-top:6px;">${escapeHtml(c.description || 'No description provided.')}</p>
            </div>

            <div>
              <div class="row-between text-xs text-muted" style="margin-bottom:6px;">
                <span>${done}/${total} topics · ${c.subject_count || 0} subjects · ${c.document_count || 0} docs</span>
                <span class="font-bold tabular-nums">${pct}%</span>
              </div>
              <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${pct}%;background:${escapeHtml(c.color_hex || 'var(--primary)')};"></div></div>
              <div style="display:flex;gap:8px;margin-top:16px;">
                <a href="/pages/course-detail.html?id=${c.id}" class="btn btn-primary btn-sm" style="flex:1;">Open Workspace</a>
                <button type="button" class="btn btn-secondary btn-sm edit-course-btn" data-id="${c.id}">Edit</button>
                <button type="button" class="btn btn-ghost-danger btn-sm del-course-btn" data-id="${c.id}" title="Delete course">${ICONS.trash}</button>
              </div>
            </div>
          </article>
        `;
      }).join('');

      gridEl.querySelectorAll('.edit-course-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const course = courses.find((x) => x.id === Number(btn.dataset.id));
          if (course) openCourseModal(course);
        });
      });

      gridEl.querySelectorAll('.del-course-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const ok = await confirmAction({
            title: 'Delete Course',
            message: 'Delete this course and all of its modules and topics? Uploaded documents will remain accessible.',
            confirmLabel: 'Delete Course'
          });
          if (!ok) return;
          try {
            await courseApi.remove(Number(btn.dataset.id));
            showToast('Course deleted.', 'success');
            loadCourses();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  document.getElementById('new-course-btn')?.addEventListener('click', () => openCourseModal(null));
  await loadCourses();
})();
