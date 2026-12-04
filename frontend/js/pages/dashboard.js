import { initAppShell } from '../components/sidebar.js';
import { attachDocumentUploader } from '../components/uploader.js';
import { openModal, closeModal } from '../components/modal.js';
import { renderMarkdown } from '../components/markdownRenderer.js';
import { showToast } from '../components/toast.js';
import { documentApi } from '../api/documentApi.js';
import { progressApi } from '../api/progressApi.js';
import { courseApi } from '../api/courseApi.js';
import { aiApi } from '../api/aiApi.js';
import { materialApi } from '../api/materialApi.js';
import { plannerApi } from '../api/plannerApi.js';
import { AI_GENERATABLE_TOOLS, TOOL_LABELS } from '../config/constants.js';
import { escapeHtml, setLoading } from '../utils/dom.js';
import { formatBytes, formatDate, formatDurationMinutes } from '../utils/format.js';
import { ICONS } from '../utils/icons.js';

(async function initDashboard() {
  const user = await initAppShell({ activeNav: 'dashboard', pageTitle: 'Dashboard' });
  if (!user) return;

  const heading = document.getElementById('welcome-heading');
  const subtitle = document.getElementById('welcome-subtitle');
  if (heading) heading.textContent = `Welcome back, ${user.full_name.split(' ')[0]}`;
  if (subtitle) {
    const parts = [
      user.target_exam ? `Target: ${user.target_exam}` : null,
      user.daily_study_goal_hours ? `Daily Goal: ${user.daily_study_goal_hours}h` : null
    ].filter(Boolean);
    if (parts.length) subtitle.textContent = parts.join(' · ');
  }

  const dropIcon = document.getElementById('dropzone-upload-icon');
  if (dropIcon) dropIcon.innerHTML = ICONS.upload;

  const courseSelect = document.getElementById('upload-course-select');
  const categorySelect = document.getElementById('upload-category-select');
  const fileInput = document.getElementById('dashboard-file-input');
  const instantPanel = document.getElementById('instant-ai-panel');

  let coursesCache = [];
  let activeUploadedDoc = null;
  let lastGeneratedMat = null;

  document.getElementById('quick-upload-hero-btn')?.addEventListener('click', () => {
    document.getElementById('instant-upload-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    fileInput?.click();
  });

  async function loadCoursesDropdown() {
    try {
      const { courses } = await courseApi.list();
      coursesCache = courses || [];
      courseSelect.innerHTML = `<option value="">General Library (Unassigned)</option>` +
        coursesCache.map((c) => `<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('');
    } catch {
      // ignore
    }
  }

  async function populateHierarchyDropdowns(courseId, subjSel, modSel, topicSel) {
    if (!courseId) {
      subjSel.innerHTML = `<option value="">Subject (Optional)</option>`;
      modSel.innerHTML = `<option value="">Module (Optional)</option>`;
      topicSel.innerHTML = `<option value="">Topic (Optional)</option>`;
      return;
    }
    try {
      const detail = await courseApi.getDetail(Number(courseId));
      subjSel.innerHTML = `<option value="">Subject (Optional)</option>` +
        detail.subjects.map((s) => `<option value="${s.id}">${escapeHtml(s.title)}</option>`).join('');
      modSel.innerHTML = `<option value="">Module (Optional)</option>` +
        detail.modules.map((m) => `<option value="${m.id}">Module ${m.module_number}: ${escapeHtml(m.title)}</option>`).join('');
      const topics = [...detail.modules.flatMap((m) => m.topics), ...detail.unassignedTopics];
      topicSel.innerHTML = `<option value="">Topic (Optional)</option>` +
        topics.map((t) => `<option value="${t.id}">${escapeHtml(t.title)}</option>`).join('');
    } catch {
      // ignore
    }
  }

  function renderInstantAiPanel(doc) {
    activeUploadedDoc = doc;
    lastGeneratedMat = null;
    instantPanel.style.display = 'block';

    const toolOpts = AI_GENERATABLE_TOOLS
      .map((t) => `<option value="${t.id}">${escapeHtml(t.label)}</option>`)
      .join('');
    const courseOpts = coursesCache
      .map((c) => `<option value="${c.id}" ${doc.course_id === c.id ? 'selected' : ''}>${escapeHtml(c.title)}</option>`)
      .join('');

    instantPanel.innerHTML = `
      <div class="row-between" style="flex-wrap:wrap;">
        <div style="min-width:0;">
          <span class="badge badge-success">Uploaded · ${formatBytes(doc.file_size_bytes)}</span>
          <div class="font-semibold text-sm truncate" style="margin-top:4px;">${escapeHtml(doc.original_name)}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="inst-preview-btn">Preview Text</button>
          <a href="/pages/ai-tools.html?documentId=${doc.id}" class="btn btn-soft btn-sm">Open in Studio</a>
        </div>
      </div>

      <div class="instant-ai-grid">
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="inst-ai-tool">Select AI Action</label>
          <select class="form-select" id="inst-ai-tool">${toolOpts}</select>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="inst-ai-prompt">Focus Instruction (Optional)</label>
          <input class="form-control" id="inst-ai-prompt" placeholder="e.g. Focus on Unit 2 definitions" />
        </div>
      </div>

      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px;">
        <button type="button" id="inst-generate-btn" class="btn btn-primary btn-sm">Generate AI Content</button>
      </div>

      <div id="inst-output-wrap" style="display:none;"></div>

      <div class="instant-assign-grid">
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="inst-save-course">Save to Course (or General Library)</label>
          <select class="form-select" id="inst-save-course">
            <option value="">General Library (Unassigned)</option>
            ${courseOpts}
          </select>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="inst-save-subject">Subject</label>
          <select class="form-select" id="inst-save-subject"><option value="">Subject (Optional)</option></select>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="inst-save-module">Module</label>
          <select class="form-select" id="inst-save-module"><option value="">Module (Optional)</option></select>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="inst-save-topic">Topic</label>
          <select class="form-select" id="inst-save-topic"><option value="">Topic (Optional)</option></select>
        </div>
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap;">
        <button type="button" id="inst-save-loc-btn" class="btn btn-secondary btn-sm">Save Assignment</button>
      </div>
    `;

    const cSel = document.getElementById('inst-save-course');
    const sSel = document.getElementById('inst-save-subject');
    const mSel = document.getElementById('inst-save-module');
    const tSel = document.getElementById('inst-save-topic');

    if (cSel.value) populateHierarchyDropdowns(cSel.value, sSel, mSel, tSel);
    cSel.addEventListener('change', () => populateHierarchyDropdowns(cSel.value, sSel, mSel, tSel));

    document.getElementById('inst-preview-btn')?.addEventListener('click', () => previewDocument(doc.id));

    document.getElementById('inst-generate-btn')?.addEventListener('click', async () => {
      const btn = document.getElementById('inst-generate-btn');
      const toolType = document.getElementById('inst-ai-tool').value;
      const customPrompt = document.getElementById('inst-ai-prompt').value.trim();
      setLoading(btn, true, 'Generating with Gemini...');
      try {
        const res = await aiApi.generate({
          toolType,
          courseId: cSel.value ? Number(cSel.value) : null,
          subjectId: sSel.value ? Number(sSel.value) : null,
          moduleId: mSel.value ? Number(mSel.value) : null,
          topicId: tSel.value ? Number(tSel.value) : null,
          documentIds: [doc.id],
          customPrompt
        });
        lastGeneratedMat = res.material;
        const outWrap = document.getElementById('inst-output-wrap');
        outWrap.style.display = 'block';
        outWrap.innerHTML = `
          <div class="instant-output-preview">
            <div class="row-between" style="margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--border-color);">
              <strong class="text-sm">${escapeHtml(lastGeneratedMat.title)}</strong>
              <div style="display:flex;gap:6px;">
                <a href="${materialApi.getPdfUrl(lastGeneratedMat.id)}" target="_blank" class="btn btn-secondary btn-sm">PDF</a>
                <a href="/pages/library.html?id=${lastGeneratedMat.id}" class="btn btn-primary btn-sm">Open in Library</a>
              </div>
            </div>
            <div class="markdown-body">${renderMarkdown(lastGeneratedMat.content_markdown)}</div>
          </div>
        `;
        showToast('AI material generated and saved to My Library!', 'success');
        loadOverviewData();
      } catch (err) {
        showToast(err.message, 'error', 5000);
      } finally {
        setLoading(btn, false);
      }
    });

    document.getElementById('inst-save-loc-btn')?.addEventListener('click', async () => {
      const assignment = {
        courseId: cSel.value ? Number(cSel.value) : null,
        subjectId: sSel.value ? Number(sSel.value) : null,
        moduleId: mSel.value ? Number(mSel.value) : null,
        topicId: tSel.value ? Number(tSel.value) : null
      };
      try {
        await documentApi.update(activeUploadedDoc.id, assignment);
        if (lastGeneratedMat) {
          await materialApi.update(lastGeneratedMat.id, assignment);
        }
        showToast(
          assignment.courseId ? 'Saved to selected course hierarchy!' : 'Saved to General Library!',
          'success'
        );
        loadOverviewData();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  async function previewDocument(id) {
    try {
      const { document: doc } = await documentApi.get(id);
      const previewUrl = documentApi.getPreviewUrl(id);
      const isImage = ['jpg', 'jpeg', 'png'].includes(doc.file_extension);
      const isPdf = doc.file_extension === 'pdf';

      const mediaHtml = isImage
        ? `<img src="${previewUrl}" alt="${escapeHtml(doc.original_name)}" style="max-height:260px;margin:0 auto 14px;border-radius:10px;" />`
        : isPdf
          ? `<iframe src="${previewUrl}" style="width:100%;height:260px;border:1px solid var(--border-color);border-radius:10px;margin-bottom:14px;"></iframe>`
          : '';

      openModal({
        title: escapeHtml(doc.original_name),
        size: 'lg',
        bodyHtml: `
          ${mediaHtml}
          ${doc.extraction_warnings ? `<div class="badge badge-warning" style="margin-bottom:10px;white-space:normal;">${escapeHtml(doc.extraction_warnings)}</div>` : ''}
          <h4 style="margin-bottom:8px;">Extracted Text (${doc.page_count} page${doc.page_count > 1 ? 's' : ''})</h4>
          <pre style="white-space:pre-wrap;background:var(--bg-muted);padding:14px;border-radius:10px;max-height:240px;overflow:auto;font-size:0.82rem;line-height:1.55;">${escapeHtml(doc.extracted_text || 'No text extracted.')}</pre>
        `,
        footerHtml: `
          <a href="/pages/ai-tools.html?documentId=${doc.id}" class="btn btn-primary btn-sm">Open in AI Study Studio</a>
          <button type="button" class="btn btn-secondary btn-sm" id="modal-done-btn">Close</button>
        `
      });
      document.getElementById('modal-done-btn')?.addEventListener('click', closeModal);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function loadOverviewData() {
    try {
      const [data, plannerRes] = await Promise.all([
        progressApi.getAnalytics(),
        plannerApi.listTasks({ status: 'pending' }).catch(() => ({ tasks: [] }))
      ]);

      document.getElementById('stat-completion').textContent = `${data.overview.overallCompletion}%`;
      document.getElementById('stat-topics-sub').textContent = `${data.overview.completedTopics}/${data.overview.totalTopics} topics`;
      document.getElementById('stat-quiz-avg').textContent = `${data.overview.averageQuizScore}%`;
      document.getElementById('stat-quiz-sub').textContent = `${data.overview.totalQuizAttempts} quizzes`;
      document.getElementById('stat-weak-topics').textContent = data.weakTopics.length;
      document.getElementById('overall-progress-fill').style.width = `${data.overview.overallCompletion}%`;

      // Continue Learning
      const continueBox = document.getElementById('continue-learning-box');
      const latestDoc = data.recentDocuments?.[0];
      const latestMat = data.recentMaterials?.[0];
      if (latestDoc || latestMat) {
        const isMat = Boolean(latestMat);
        const title = isMat ? latestMat.title : latestDoc.original_name;
        const meta = isMat
          ? `${TOOL_LABELS[latestMat.tool_type] || latestMat.tool_type} · ${formatDate(latestMat.created_at)}`
          : `Uploaded ${latestDoc.file_extension.toUpperCase()} · ${latestDoc.course_title || 'General Library'}`;
        const href = isMat
          ? `/pages/library.html?id=${latestMat.id}`
          : `/pages/ai-tools.html?documentId=${latestDoc.id}`;
        continueBox.innerHTML = `
          <div class="continue-card">
            <div>
              <span class="badge badge-primary">${isMat ? 'Recent Material' : 'Recent Document'}</span>
              <h4 class="truncate" style="margin-top:8px;">${escapeHtml(title)}</h4>
              <p class="text-xs text-muted" style="margin-top:3px;">${escapeHtml(meta)}</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <a href="${href}" class="btn btn-primary btn-sm">${isMat ? 'Resume Reading' : 'Study in AI Studio'} →</a>
              ${latestDoc ? `<button type="button" class="btn btn-secondary btn-sm" id="cont-preview-doc">Preview Doc</button>` : ''}
            </div>
          </div>
        `;
        document.getElementById('cont-preview-doc')?.addEventListener('click', () => previewDocument(latestDoc.id));
      } else {
        continueBox.innerHTML = `<div class="empty-state">Upload your first lecture note or create a course to begin your study session.</div>`;
      }

      // Recent Study Materials
      const matBox = document.getElementById('recent-materials-list');
      if (!data.recentMaterials.length) {
        matBox.innerHTML = `<div class="empty-state">No AI materials saved yet. Upload a note above or open <a href="/pages/ai-tools.html" style="color:var(--primary);font-weight:600;">AI Study Studio</a>.</div>`;
      } else {
        matBox.innerHTML = data.recentMaterials.slice(0, 5).map((m) => `
          <a href="/pages/library.html?id=${m.id}" class="activity-item">
            <div style="min-width:0;">
              <div class="font-semibold text-sm truncate">${escapeHtml(m.title)}</div>
              <div class="text-xs text-muted">${escapeHtml(TOOL_LABELS[m.tool_type] || m.tool_type)} · ${formatDate(m.created_at)}</div>
            </div>
            <span class="badge badge-primary">Open</span>
          </a>
        `).join('');
      }

      // Upcoming Study Planner Tasks
      const tasksBox = document.getElementById('upcoming-tasks-list');
      const tasks = plannerRes.tasks || [];
      if (!tasks.length) {
        tasksBox.innerHTML = `<div class="empty-state">No upcoming tasks. <a href="/pages/planner.html" style="color:var(--primary);font-weight:600;">Create a study timetable</a>.</div>`;
      } else {
        tasksBox.innerHTML = tasks.slice(0, 5).map((t) => `
          <div class="activity-item">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
              <input type="checkbox" class="dash-task-chk" data-id="${t.id}" style="width:16px;height:16px;accent-color:var(--primary);cursor:pointer;" />
              <div style="min-width:0;">
                <div class="font-semibold text-sm truncate">${escapeHtml(t.title)}</div>
                <div class="text-xs text-muted">${formatDate(t.scheduled_date)} · ${formatDurationMinutes(t.duration_minutes)} ${t.course_title ? `· ${escapeHtml(t.course_title)}` : ''}</div>
              </div>
            </div>
            <span class="badge badge-neutral">${escapeHtml(t.task_type)}</span>
          </div>
        `).join('');

        tasksBox.querySelectorAll('.dash-task-chk').forEach((chk) => {
          chk.addEventListener('change', async () => {
            await plannerApi.updateTask(Number(chk.dataset.id), { status: 'completed' });
            showToast('Task completed!', 'success');
            loadOverviewData();
          });
        });
      }

      // My Courses Overview
      const courseBox = document.getElementById('course-overview-list');
      if (!data.courses.length) {
        courseBox.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">No courses yet. <a href="/pages/courses.html" style="color:var(--primary);font-weight:600;">Create a course</a> to organize subjects, syllabi, and modules.</div>`;
      } else {
        courseBox.innerHTML = data.courses.slice(0, 6).map((c) => `
          <a href="/pages/course-detail.html?id=${c.id}" class="card card-compact" style="border-top:4px solid ${escapeHtml(c.color_hex || '#7656B8')};display:block;">
            <div class="row-between" style="margin-bottom:6px;">
              <span class="font-semibold text-sm truncate">${escapeHtml(c.title)}</span>
              <span class="text-xs font-bold tabular-nums">${c.completion_percentage}%</span>
            </div>
            <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${c.completion_percentage}%;background:${escapeHtml(c.color_hex || 'var(--primary)')};"></div></div>
            <div class="text-xs text-muted" style="margin-top:8px;">${c.completed_topics}/${c.total_topics} topics completed</div>
          </a>
        `).join('');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  attachDocumentUploader({
    dropzoneEl: document.getElementById('dashboard-dropzone'),
    fileInputEl: fileInput,
    progressWrapEl: document.getElementById('upload-progress-wrap'),
    progressFillEl: document.getElementById('upload-progress-fill'),
    progressLabelEl: document.getElementById('upload-progress-label'),
    getExtraFields: () => ({
      courseId: courseSelect.value || '',
      documentCategory: categorySelect.value
    }),
    onUploaded: (doc) => {
      if (doc?.id) renderInstantAiPanel(doc);
      loadOverviewData();
    }
  });

  await Promise.all([loadCoursesDropdown(), loadOverviewData()]);
})();
