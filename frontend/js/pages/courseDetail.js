import { initAppShell } from '../components/sidebar.js';
import { openModal, closeModal, confirmAction } from '../components/modal.js';
import { renderMarkdown } from '../components/markdownRenderer.js';
import { showToast } from '../components/toast.js';
import { attachDocumentUploader } from '../components/uploader.js';
import { courseApi } from '../api/courseApi.js';
import { documentApi } from '../api/documentApi.js';
import { materialApi } from '../api/materialApi.js';
import { TOOL_LABELS } from '../config/constants.js';
import { escapeHtml } from '../utils/dom.js';
import { formatDate, formatDaysUntil } from '../utils/format.js';
import { ICONS } from '../utils/icons.js';

(async function initCourseDetail() {
  const user = await initAppShell({ activeNav: 'courses', pageTitle: 'My Courses' });
  if (!user) return;

  const params = new URLSearchParams(window.location.search);
  const courseId = Number(params.get('id'));
  if (!courseId) {
    window.location.href = '/pages/courses.html';
    return;
  }

  let detailData = null;
  let courseMaterials = [];

  const tabBtns = document.querySelectorAll('.workspace-tab');
  const tabPanels = {
    subjects: document.getElementById('tab-subjects'),
    syllabus: document.getElementById('tab-syllabus'),
    notes: document.getElementById('tab-notes')
  };

  function activateTab(tabKey) {
    tabBtns.forEach((b) => b.classList.toggle('active', b.dataset.tab === tabKey));
    Object.entries(tabPanels).forEach(([key, panel]) => {
      if (panel) panel.style.display = key === tabKey ? (key === 'syllabus' ? 'flex' : 'block') : 'none';
    });
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => activateTab(btn.dataset.tab));
  });

  // Default to Syllabus & Modules view if modules already exist, else Subjects
  let initialTabSet = false;

  async function refresh() {
    try {
      const [detail, matRes] = await Promise.all([
        courseApi.getDetail(courseId),
        materialApi.list({ courseId, limit: 60 }).catch(() => ({ materials: [] }))
      ]);
      detailData = detail;
      courseMaterials = matRes.materials || [];

      if (!initialTabSet) {
        initialTabSet = true;
        activateTab(detailData.modules.length > 0 || detailData.unassignedTopics.length > 0 ? 'syllabus' : 'subjects');
      }

      renderHeader();
      renderSubjects();
      renderUploadDropdowns();
      renderDocs();
      renderCourseMaterials();
      renderModules();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderHeader() {
    const { course, modules, unassignedTopics } = detailData;
    document.getElementById('course-title').textContent = course.title;
    const countdown = formatDaysUntil(course.exam_date);
    document.getElementById('course-meta').textContent = [
      course.code,
      course.term,
      course.exam_date ? `Exam: ${formatDate(course.exam_date)}${countdown ? ` (${countdown})` : ''}` : null
    ].filter(Boolean).join(' · ') || 'Manage subjects, university syllabus, modules, topics, and learning materials.';

    const allTopics = [...modules.flatMap((m) => m.topics), ...unassignedTopics];
    const done = allTopics.filter((t) => t.status === 'completed').length;
    const pct = allTopics.length ? Math.round((done / allTopics.length) * 100) : 0;

    const banner = document.getElementById('course-summary-banner');
    if (banner) {
      banner.style.display = 'flex';
      document.getElementById('course-progress-label').textContent = `${done}/${allTopics.length} topics completed`;
      document.getElementById('course-progress-pct').textContent = `${pct}%`;
      const fill = document.getElementById('course-progress-fill');
      fill.style.width = `${pct}%`;
      fill.style.background = course.color_hex || 'var(--primary)';
      document.getElementById('course-ai-studio-link').href = `/pages/ai-tools.html?courseId=${courseId}`;
    }
  }

  function openSubjectModal(existing = null) {
    const isEdit = Boolean(existing);
    openModal({
      title: isEdit ? 'Edit Subject' : 'Add Subject',
      bodyHtml: `
        <form id="subj-form">
          <div class="form-group">
            <label class="form-label" for="s-title">Subject Name</label>
            <input class="form-control" id="s-title" required value="${escapeHtml(existing?.title || '')}" placeholder="e.g. Graph Theory" />
          </div>
          <div class="form-group">
            <label class="form-label" for="s-code">Subject Code</label>
            <input class="form-control" id="s-code" value="${escapeHtml(existing?.code || '')}" placeholder="UNIT-2" />
          </div>
          <div class="form-group">
            <label class="form-label" for="s-desc">Description (Optional)</label>
            <textarea class="form-textarea" id="s-desc" placeholder="Subject scope...">${escapeHtml(existing?.description || '')}</textarea>
          </div>
          <button type="submit" class="btn btn-primary btn-block">${isEdit ? 'Save Subject' : 'Add Subject'}</button>
        </form>
      `
    });
    document.getElementById('subj-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        title: document.getElementById('s-title').value.trim(),
        code: document.getElementById('s-code').value.trim() || null,
        description: document.getElementById('s-desc').value.trim() || null
      };
      if (isEdit) {
        await courseApi.updateSubject(existing.id, payload);
        showToast('Subject updated.', 'success');
      } else {
        await courseApi.addSubject(courseId, payload);
        showToast('Subject added.', 'success');
      }
      closeModal();
      refresh();
    });
  }

  function renderSubjects() {
    const el = document.getElementById('subjects-list');
    const { subjects } = detailData;
    if (!subjects.length) {
      el.innerHTML = `<div class="empty-state">No subjects added yet. Click <strong>+ Add Subject</strong> to subdivide this course.</div>`;
      return;
    }
    el.innerHTML = subjects.map((s) => {
      const total = Number(s.total_topics || 0);
      const done = Number(s.completed_topics || 0);
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      return `
        <div class="row-between" style="padding:13px 0;border-bottom:1px solid var(--border-color);flex-wrap:wrap;">
          <div style="flex:1;min-width:200px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="font-semibold text-sm">${escapeHtml(s.title)}</span>
              ${s.code ? `<span class="badge badge-neutral">${escapeHtml(s.code)}</span>` : ''}
              <span class="text-xs text-muted">${done}/${total} topics done (${pct}%)</span>
            </div>
            ${s.description ? `<p class="text-xs text-muted" style="margin-top:3px;">${escapeHtml(s.description)}</p>` : ''}
            <div class="progress-bar-track" style="height:6px;max-width:320px;margin-top:7px;">
              <div class="progress-bar-fill" style="width:${pct}%;"></div>
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary btn-sm subj-upload-btn" data-id="${s.id}">+ Upload Material</button>
            <button type="button" class="btn btn-secondary btn-sm edit-subj-btn" data-id="${s.id}">Edit</button>
            <button type="button" class="btn btn-ghost-danger btn-sm del-subj-btn" data-id="${s.id}">Remove</button>
          </div>
        </div>
      `;
    }).join('');

    el.querySelectorAll('.subj-upload-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        renderUploadDropdowns({ subjectId: btn.dataset.id });
        activateTab('notes');
      });
    });

    el.querySelectorAll('.edit-subj-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const subj = subjects.find((x) => x.id === Number(btn.dataset.id));
        if (subj) openSubjectModal(subj);
      });
    });

    el.querySelectorAll('.del-subj-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await confirmAction({
          title: 'Remove Subject',
          message: 'Remove this subject from the course?',
          confirmLabel: 'Remove'
        });
        if (!ok) return;
        await courseApi.deleteSubject(Number(btn.dataset.id));
        showToast('Subject removed.', 'success');
        refresh();
      });
    });
  }

  function renderUploadDropdowns({ subjectId = '', moduleId = '', topicId = '' } = {}) {
    const subjSel = document.getElementById('subject-upload-select');
    const modSel = document.getElementById('module-upload-select');
    const topicSel = document.getElementById('topic-upload-select');
    const filterSel = document.getElementById('course-docs-topic-filter');

    const curSubj = subjectId || subjSel.value;
    const curMod = moduleId || modSel.value;
    const curTopic = topicId || topicSel.value;
    const curFilter = filterSel.value;

    subjSel.innerHTML = `<option value="">All / Course General</option>` +
      detailData.subjects.map((s) => `<option value="${s.id}" ${String(s.id) === String(curSubj) ? 'selected' : ''}>${escapeHtml(s.title)}</option>`).join('');

    modSel.innerHTML = `<option value="">All / No Specific Module</option>` +
      detailData.modules.map((m) => `<option value="${m.id}" ${String(m.id) === String(curMod) ? 'selected' : ''}>Module ${m.module_number}: ${escapeHtml(m.title)}</option>`).join('');

    const allTopics = [
      ...detailData.modules.flatMap((m) => m.topics),
      ...detailData.unassignedTopics
    ];
    topicSel.innerHTML = `<option value="">Course General</option>` +
      allTopics.map((t) => `<option value="${t.id}" ${String(t.id) === String(curTopic) ? 'selected' : ''}>Topic: ${escapeHtml(t.title)}</option>`).join('');

    filterSel.innerHTML = `<option value="">Filter: All Course Docs</option>` +
      allTopics.map((t) => `<option value="${t.id}" ${String(t.id) === String(curFilter) ? 'selected' : ''}>Topic: ${escapeHtml(t.title)}</option>`).join('');
  }

  async function previewCourseDocument(id) {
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
          <pre style="white-space:pre-wrap;background:var(--bg-muted);padding:14px;border-radius:10px;max-height:220px;overflow:auto;font-size:0.82rem;">${escapeHtml(doc.extracted_text || 'No text extracted.')}</pre>
        `,
        footerHtml: `
          <a href="${documentApi.getDownloadUrl(doc.id)}" class="btn btn-secondary btn-sm">Download Original</a>
          <a href="/pages/ai-tools.html?courseId=${courseId}${doc.topic_id ? `&topicId=${doc.topic_id}` : ''}&documentId=${doc.id}" class="btn btn-primary btn-sm">Study in AI Studio</a>
          <button type="button" class="btn btn-secondary btn-sm" id="cdoc-close">Close</button>
        `
      });
      document.getElementById('cdoc-close')?.addEventListener('click', closeModal);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderDocs() {
    const list = document.getElementById('course-docs-list');
    const topicFilterVal = document.getElementById('course-docs-topic-filter')?.value || '';
    const docs = topicFilterVal
      ? detailData.documents.filter((d) => String(d.topic_id || '') === String(topicFilterVal))
      : detailData.documents;

    if (!docs.length) {
      list.innerHTML = `<div class="empty-state">No materials uploaded for this filter yet. Drop PDFs, DOCX, or images above.</div>`;
      return;
    }
    list.innerHTML = docs.map((d) => `
      <div class="row-between" style="padding:12px 14px;border:1px solid var(--border-color);border-radius:12px;flex-wrap:wrap;">
        <div style="min-width:200px;flex:1;">
          <div class="text-sm font-semibold truncate">${escapeHtml(d.original_name)}</div>
          <div class="text-xs text-muted" style="margin-top:4px;display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            ${d.subject_title ? `<span class="badge badge-neutral">Subject: ${escapeHtml(d.subject_title)}</span>` : ''}
            ${d.module_title ? `<span class="badge badge-neutral">Module: ${escapeHtml(d.module_title)}</span>` : ''}
            ${d.topic_title ? `<span class="badge badge-primary">Topic: ${escapeHtml(d.topic_title)}</span>` : '<span class="badge badge-neutral">Course General</span>'}
            <span>${escapeHtml(d.document_category)} · ${escapeHtml(d.extraction_status)}</span>
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-shrink:0;">
          <a href="/pages/ai-tools.html?courseId=${courseId}${d.topic_id ? `&topicId=${d.topic_id}` : ''}&documentId=${d.id}" class="btn btn-primary btn-sm">Study</a>
          <button type="button" class="btn btn-secondary btn-sm prev-doc-btn" data-id="${d.id}">Preview</button>
          <button type="button" class="btn btn-ghost-danger btn-sm del-doc-btn" data-id="${d.id}" title="Delete">${ICONS.trash}</button>
        </div>
      </div>
    `).join('');

    list.querySelectorAll('.prev-doc-btn').forEach((btn) => {
      btn.addEventListener('click', () => previewCourseDocument(Number(btn.dataset.id)));
    });
    list.querySelectorAll('.del-doc-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await confirmAction({
          title: 'Delete Document',
          message: 'Delete this note file from the course?',
          confirmLabel: 'Delete'
        });
        if (!ok) return;
        await documentApi.remove(Number(btn.dataset.id));
        showToast('Document deleted.', 'success');
        refresh();
      });
    });
  }

  document.getElementById('course-docs-topic-filter')?.addEventListener('change', renderDocs);

  function renderCourseMaterials() {
    const el = document.getElementById('course-ai-materials-list');
    if (!courseMaterials.length) {
      el.innerHTML = `<div class="empty-state">No AI study materials generated for this course yet.</div>`;
      return;
    }
    el.innerHTML = courseMaterials.map((m) => `
      <div class="row-between" style="padding:12px 14px;border:1px solid var(--border-color);border-radius:12px;flex-wrap:wrap;">
        <div style="min-width:200px;flex:1;">
          <div class="text-sm font-semibold truncate">${escapeHtml(m.title)}</div>
          <div class="text-xs text-muted" style="margin-top:3px;">
            <span class="badge badge-primary">${escapeHtml(TOOL_LABELS[m.tool_type] || m.tool_type)}</span>
            ${m.topic_title ? ` · Topic: ${escapeHtml(m.topic_title)}` : ''}
            · ${formatDate(m.created_at)}
          </div>
        </div>
        <div style="display:flex;gap:6px;">
          <a href="/pages/library.html?id=${m.id}" class="btn btn-secondary btn-sm">Open in Library</a>
          <a href="${materialApi.getPdfUrl(m.id)}" target="_blank" class="btn btn-secondary btn-sm">PDF</a>
        </div>
      </div>
    `).join('');
  }

  function openTopicMaterialsModal(topic) {
    const topicDocs = detailData.documents.filter((d) => d.topic_id === topic.id);
    const topicMats = courseMaterials.filter((m) => m.topic_id === topic.id);
    openModal({
      title: `Topic Materials: ${escapeHtml(topic.title)}`,
      size: 'lg',
      bodyHtml: `
        <h4 style="margin-bottom:8px;">Uploaded Topic Documents (${topicDocs.length})</h4>
        ${topicDocs.length ? topicDocs.map((d) => `
          <div class="row-between" style="padding:10px 12px;border:1px solid var(--border-color);border-radius:10px;margin-bottom:8px;">
            <span class="text-sm font-semibold truncate">${escapeHtml(d.original_name)}</span>
            <div style="display:flex;gap:6px;">
              <a href="/pages/ai-tools.html?courseId=${courseId}&topicId=${topic.id}&documentId=${d.id}" class="btn btn-primary btn-sm">Study</a>
              <a href="${documentApi.getDownloadUrl(d.id)}" class="btn btn-secondary btn-sm">Download</a>
            </div>
          </div>
        `).join('') : `<p class="text-sm text-muted" style="margin-bottom:14px;">No uploaded files assigned to this topic yet.</p>`}

        <h4 style="margin:14px 0 8px;">AI Generated Materials (${topicMats.length})</h4>
        ${topicMats.length ? topicMats.map((m) => `
          <div class="row-between" style="padding:10px 12px;border:1px solid var(--border-color);border-radius:10px;margin-bottom:8px;">
            <div style="min-width:0;">
              <div class="text-sm font-semibold truncate">${escapeHtml(m.title)}</div>
              <div class="text-xs text-muted">${escapeHtml(TOOL_LABELS[m.tool_type] || m.tool_type)}</div>
            </div>
            <div style="display:flex;gap:6px;">
              <a href="/pages/library.html?id=${m.id}" class="btn btn-secondary btn-sm">Open</a>
              <a href="${materialApi.getPdfUrl(m.id)}" target="_blank" class="btn btn-secondary btn-sm">PDF</a>
            </div>
          </div>
        `).join('') : `<p class="text-sm text-muted">No AI materials generated for this topic yet.</p>`}
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary btn-sm" id="tm-upload-btn">+ Upload Topic Material</button>
        <a href="/pages/ai-tools.html?courseId=${courseId}&topicId=${topic.id}" class="btn btn-primary btn-sm">Generate AI Material</a>
      `
    });
    document.getElementById('tm-upload-btn')?.addEventListener('click', () => {
      closeModal();
      renderUploadDropdowns({ subjectId: topic.subject_id || '', moduleId: topic.module_id || '', topicId: topic.id });
      activateTab('notes');
    });
  }

  function renderTopicRow(topic) {
    const docCount = detailData.documents.filter((d) => d.topic_id === topic.id).length;
    const matCount = courseMaterials.filter((m) => m.topic_id === topic.id).length;
    return `
      <div class="topic-row">
        <div style="min-width:220px;flex:1;">
          <div class="font-semibold text-sm">${escapeHtml(topic.title)}</div>
          ${topic.description ? `<div class="text-xs text-muted" style="margin-top:2px;">${escapeHtml(topic.description)}</div>` : ''}
          <div class="topic-meta-badges">
            <span class="badge ${topic.priority === 'high' ? 'badge-warning' : 'badge-neutral'}">${escapeHtml(topic.priority)}</span>
            <span class="text-xs text-muted">${topic.estimated_hours}h</span>
            ${topic.subject_title ? `<span class="badge badge-info">${escapeHtml(topic.subject_title)}</span>` : ''}
            <span class="text-xs text-muted">${docCount} docs · ${matCount} AI notes</span>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <select class="form-select topic-status-sel" data-id="${topic.id}" style="width:auto;padding:5px 10px;font-size:0.8rem;">
            <option value="pending" ${topic.status === 'pending' ? 'selected' : ''}>Pending</option>
            <option value="in_progress" ${topic.status === 'in_progress' ? 'selected' : ''}>In Progress</option>
            <option value="needs_revision" ${topic.status === 'needs_revision' ? 'selected' : ''}>Needs Revision</option>
            <option value="completed" ${topic.status === 'completed' ? 'selected' : ''}>Completed</option>
          </select>
          <button type="button" class="btn btn-secondary btn-sm view-topic-mats-btn" data-id="${topic.id}">Materials (${docCount + matCount})</button>
          <button type="button" class="btn btn-secondary btn-sm upload-topic-note-btn" data-id="${topic.id}" title="Upload material to this topic">+ Upload</button>
          <a href="/pages/ai-tools.html?courseId=${courseId}&topicId=${topic.id}" class="btn btn-primary btn-sm">AI Study</a>
          <button type="button" class="btn btn-secondary btn-sm edit-topic-btn" data-id="${topic.id}">Edit</button>
          <button type="button" class="btn btn-ghost-danger btn-sm del-topic-btn" data-id="${topic.id}" title="Delete topic">${ICONS.trash}</button>
        </div>
      </div>
    `;
  }

  function renderModules() {
    const container = document.getElementById('tab-syllabus');
    const { modules, unassignedTopics } = detailData;

    if (!modules.length && !unassignedTopics.length) {
      container.innerHTML = `<div class="empty-state">No modules or topics yet. Click <strong>Upload / Analyze Syllabus</strong> or <strong>+ Module</strong> to build your syllabus structure.</div>`;
      return;
    }

    let html = modules.map((mod) => {
      const done = mod.topics.filter((t) => t.status === 'completed').length;
      return `
        <div class="module-box">
          <div class="module-header">
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <h3>Module ${mod.module_number}: ${escapeHtml(mod.title)}</h3>
                ${mod.subject_title ? `<span class="badge badge-info">${escapeHtml(mod.subject_title)}</span>` : ''}
                <span class="badge badge-neutral">${done}/${mod.topics.length} done</span>
              </div>
              ${mod.description ? `<p class="text-xs text-muted" style="margin-top:3px;">${escapeHtml(mod.description)}</p>` : ''}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary btn-sm upload-mod-note-btn" data-mod="${mod.id}" data-subj="${mod.subject_id || ''}">+ Upload</button>
              <button type="button" class="btn btn-secondary btn-sm add-topic-in-mod" data-mod="${mod.id}">+ Topic</button>
              <button type="button" class="btn btn-secondary btn-sm edit-mod-btn" data-mod="${mod.id}">Edit</button>
              <button type="button" class="btn btn-ghost-danger btn-sm del-mod-btn" data-mod="${mod.id}" title="Delete module">${ICONS.trash}</button>
            </div>
          </div>
          <div>
            ${mod.topics.length ? mod.topics.map(renderTopicRow).join('') : `<p class="text-sm text-muted" style="padding:14px 18px;">No topics in this module yet.</p>`}
          </div>
        </div>
      `;
    }).join('');

    if (unassignedTopics.length) {
      html += `
        <div class="module-box">
          <div class="module-header"><h3>Other Course Topics</h3></div>
          <div>${unassignedTopics.map(renderTopicRow).join('')}</div>
        </div>
      `;
    }

    container.innerHTML = html;

    const allTopics = [...modules.flatMap((m) => m.topics), ...unassignedTopics];

    container.querySelectorAll('.topic-status-sel').forEach((sel) => {
      sel.addEventListener('change', async () => {
        await courseApi.updateTopic(Number(sel.dataset.id), { status: sel.value });
        showToast('Topic status updated.', 'success');
        refresh();
      });
    });

    container.querySelectorAll('.view-topic-mats-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const topic = allTopics.find((t) => t.id === Number(btn.dataset.id));
        if (topic) openTopicMaterialsModal(topic);
      });
    });

    container.querySelectorAll('.upload-topic-note-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const topic = allTopics.find((t) => t.id === Number(btn.dataset.id));
        renderUploadDropdowns({ subjectId: topic?.subject_id || '', moduleId: topic?.module_id || '', topicId: btn.dataset.id });
        activateTab('notes');
      });
    });

    container.querySelectorAll('.upload-mod-note-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        renderUploadDropdowns({ subjectId: btn.dataset.subj || '', moduleId: btn.dataset.mod });
        activateTab('notes');
      });
    });

    container.querySelectorAll('.edit-topic-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const topic = allTopics.find((t) => t.id === Number(btn.dataset.id));
        if (topic) openTopicModal(topic.module_id, topic);
      });
    });

    container.querySelectorAll('.del-topic-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await confirmAction({
          title: 'Delete Topic',
          message: 'Remove this topic from the module?',
          confirmLabel: 'Delete'
        });
        if (!ok) return;
        await courseApi.deleteTopic(Number(btn.dataset.id));
        showToast('Topic removed.', 'success');
        refresh();
      });
    });

    container.querySelectorAll('.edit-mod-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mod = modules.find((m) => m.id === Number(btn.dataset.mod));
        if (mod) openModuleModal(mod);
      });
    });

    container.querySelectorAll('.del-mod-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await confirmAction({
          title: 'Delete Module',
          message: 'Delete this module and all topics inside it?',
          confirmLabel: 'Delete Module'
        });
        if (!ok) return;
        await courseApi.deleteModule(Number(btn.dataset.mod));
        showToast('Module deleted.', 'success');
        refresh();
      });
    });

    container.querySelectorAll('.add-topic-in-mod').forEach((btn) => {
      btn.addEventListener('click', () => openTopicModal(Number(btn.dataset.mod), null));
    });
  }

  function openModuleModal(existing = null) {
    const isEdit = Boolean(existing);
    const subjOpts = detailData.subjects.map((s) => `<option value="${s.id}" ${s.id === existing?.subject_id ? 'selected' : ''}>${escapeHtml(s.title)}</option>`).join('');
    openModal({
      title: isEdit ? 'Edit Module' : 'Add Module',
      bodyHtml: `
        <form id="mod-form">
          <div class="form-group">
            <label class="form-label" for="m-title">Module Title</label>
            <input class="form-control" id="m-title" required value="${escapeHtml(existing?.title || '')}" placeholder="e.g. Trees & Heaps" />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="m-num">Module Number</label>
              <input class="form-control" type="number" min="1" id="m-num" value="${existing?.module_number || detailData.modules.length + 1}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="m-subj">Subject (Optional)</label>
              <select class="form-select" id="m-subj"><option value="">None</option>${subjOpts}</select>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="m-desc">Description (Optional)</label>
            <textarea class="form-textarea" id="m-desc">${escapeHtml(existing?.description || '')}</textarea>
          </div>
          <button type="submit" class="btn btn-primary btn-block">${isEdit ? 'Save Module' : 'Add Module'}</button>
        </form>
      `
    });
    document.getElementById('mod-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        title: document.getElementById('m-title').value.trim(),
        moduleNumber: Number(document.getElementById('m-num').value),
        subjectId: document.getElementById('m-subj').value ? Number(document.getElementById('m-subj').value) : null,
        description: document.getElementById('m-desc').value.trim() || null
      };
      if (isEdit) {
        await courseApi.updateModule(existing.id, payload);
        showToast('Module updated.', 'success');
      } else {
        await courseApi.addModule(courseId, payload);
        showToast('Module added.', 'success');
      }
      closeModal();
      refresh();
    });
  }

  function openTopicModal(defaultModuleId = null, existing = null) {
    const isEdit = Boolean(existing);
    const modOpts = detailData.modules.map((m) => `<option value="${m.id}" ${m.id === (existing?.module_id ?? defaultModuleId) ? 'selected' : ''}>${escapeHtml(m.title)}</option>`).join('');
    const subjOpts = detailData.subjects.map((s) => `<option value="${s.id}" ${s.id === existing?.subject_id ? 'selected' : ''}>${escapeHtml(s.title)}</option>`).join('');
    openModal({
      title: isEdit ? 'Edit Topic' : 'Add Topic',
      bodyHtml: `
        <form id="topic-form">
          <div class="form-group">
            <label class="form-label" for="t-title">Topic Title</label>
            <input class="form-control" id="t-title" required value="${escapeHtml(existing?.title || '')}" placeholder="e.g. Binary Search Trees & AVL Rotations" />
          </div>
          <div class="form-group">
            <label class="form-label" for="t-desc">Subtopics / Scope (Optional)</label>
            <input class="form-control" id="t-desc" value="${escapeHtml(existing?.description || '')}" placeholder="Key subtopics covered" />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="t-mod">Module</label>
              <select class="form-select" id="t-mod"><option value="">No Module</option>${modOpts}</select>
            </div>
            <div class="form-group">
              <label class="form-label" for="t-subj">Subject</label>
              <select class="form-select" id="t-subj"><option value="">None</option>${subjOpts}</select>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="t-prio">Priority</label>
              <select class="form-select" id="t-prio">
                <option value="high" ${existing?.priority === 'high' ? 'selected' : ''}>High</option>
                <option value="medium" ${!existing || existing.priority === 'medium' ? 'selected' : ''}>Medium</option>
                <option value="low" ${existing?.priority === 'low' ? 'selected' : ''}>Low</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="t-hrs">Estimated Hours</label>
              <input class="form-control" type="number" step="0.5" min="0.5" id="t-hrs" value="${existing?.estimated_hours || 1.5}" />
            </div>
          </div>
          <button type="submit" class="btn btn-primary btn-block">${isEdit ? 'Save Topic' : 'Add Topic'}</button>
        </form>
      `
    });

    document.getElementById('topic-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        title: document.getElementById('t-title').value.trim(),
        description: document.getElementById('t-desc').value.trim() || null,
        moduleId: document.getElementById('t-mod').value ? Number(document.getElementById('t-mod').value) : null,
        subjectId: document.getElementById('t-subj').value ? Number(document.getElementById('t-subj').value) : null,
        priority: document.getElementById('t-prio').value,
        estimatedHours: Number(document.getElementById('t-hrs').value)
      };
      if (isEdit) {
        await courseApi.updateTopic(existing.id, payload);
        showToast('Topic updated.', 'success');
      } else {
        await courseApi.addTopic(courseId, payload);
        showToast('Topic added.', 'success');
      }
      closeModal();
      refresh();
    });
  }

  function openSyllabusReviewModal({ modules, subjectId, documentId, syllabusText }) {
    let editableModules = (modules || []).map((m, idx) => ({
      moduleNumber: m.moduleNumber || idx + 1,
      title: m.title || `Module ${idx + 1}`,
      description: m.description || '',
      topics: (m.topics || []).map((t) => ({
        title: t.title || '',
        description: t.description || '',
        priority: t.priority || 'medium',
        estimatedHours: t.estimatedHours || 1.5
      }))
    }));

    function renderReviewEditor() {
      const container = document.getElementById('sy-review-list');
      if (!container) return;
      container.innerHTML = editableModules.map((mod, mIdx) => `
        <div class="review-module-card" data-midx="${mIdx}">
          <div class="row-between" style="gap:8px;margin-bottom:8px;">
            <input class="form-control rev-mod-title" data-midx="${mIdx}" value="${escapeHtml(mod.title)}" placeholder="Module Title" style="font-weight:700;" />
            <button type="button" class="btn btn-secondary btn-sm rev-add-topic" data-midx="${mIdx}">+ Topic</button>
            <button type="button" class="btn btn-ghost-danger btn-sm rev-del-mod" data-midx="${mIdx}">Remove</button>
          </div>
          ${mod.topics.map((top, tIdx) => `
            <div class="review-topic-row">
              <input class="form-control rev-top-title" data-midx="${mIdx}" data-tidx="${tIdx}" value="${escapeHtml(top.title)}" placeholder="Topic title" />
              <input class="form-control rev-top-desc" data-midx="${mIdx}" data-tidx="${tIdx}" value="${escapeHtml(top.description || '')}" placeholder="Subtopics / scope" />
              <select class="form-select rev-top-prio" data-midx="${mIdx}" data-tidx="${tIdx}">
                <option value="high" ${top.priority === 'high' ? 'selected' : ''}>High</option>
                <option value="medium" ${top.priority === 'medium' ? 'selected' : ''}>Medium</option>
                <option value="low" ${top.priority === 'low' ? 'selected' : ''}>Low</option>
              </select>
              <button type="button" class="btn btn-ghost-danger btn-sm rev-del-top" data-midx="${mIdx}" data-tidx="${tIdx}">✕</button>
            </div>
          `).join('')}
        </div>
      `).join('');

      container.querySelectorAll('.rev-mod-title').forEach((inp) => {
        inp.addEventListener('input', () => { editableModules[Number(inp.dataset.midx)].title = inp.value; });
      });
      container.querySelectorAll('.rev-top-title').forEach((inp) => {
        inp.addEventListener('input', () => { editableModules[Number(inp.dataset.midx)].topics[Number(inp.dataset.tidx)].title = inp.value; });
      });
      container.querySelectorAll('.rev-top-desc').forEach((inp) => {
        inp.addEventListener('input', () => { editableModules[Number(inp.dataset.midx)].topics[Number(inp.dataset.tidx)].description = inp.value; });
      });
      container.querySelectorAll('.rev-top-prio').forEach((sel) => {
        sel.addEventListener('change', () => { editableModules[Number(sel.dataset.midx)].topics[Number(sel.dataset.tidx)].priority = sel.value; });
      });
      container.querySelectorAll('.rev-add-topic').forEach((btn) => {
        btn.addEventListener('click', () => {
          editableModules[Number(btn.dataset.midx)].topics.push({ title: 'New Topic', description: '', priority: 'medium', estimatedHours: 1.5 });
          renderReviewEditor();
        });
      });
      container.querySelectorAll('.rev-del-mod').forEach((btn) => {
        btn.addEventListener('click', () => {
          editableModules.splice(Number(btn.dataset.midx), 1);
          renderReviewEditor();
        });
      });
      container.querySelectorAll('.rev-del-top').forEach((btn) => {
        btn.addEventListener('click', () => {
          editableModules[Number(btn.dataset.midx)].topics.splice(Number(btn.dataset.tidx), 1);
          renderReviewEditor();
        });
      });
    }

    openModal({
      title: 'Review & Edit Extracted Syllabus',
      size: 'lg',
      bodyHtml: `
        <p class="text-sm" style="margin-bottom:12px;">Review, rename, or adjust the AI-extracted modules, topics, and subtopics before saving them to your course.</p>
        <div id="sy-review-list"></div>
        <button type="button" id="rev-add-mod-btn" class="btn btn-secondary btn-sm">+ Add Module</button>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary btn-sm" id="rev-cancel-btn">Cancel</button>
        <button type="button" class="btn btn-primary btn-sm" id="rev-save-btn">Save Reviewed Syllabus</button>
      `
    });

    renderReviewEditor();

    document.getElementById('rev-add-mod-btn')?.addEventListener('click', () => {
      editableModules.push({
        moduleNumber: editableModules.length + 1,
        title: `Module ${editableModules.length + 1}`,
        description: '',
        topics: [{ title: 'Topic 1', description: '', priority: 'medium', estimatedHours: 1.5 }]
      });
      renderReviewEditor();
    });
    document.getElementById('rev-cancel-btn')?.addEventListener('click', closeModal);
    document.getElementById('rev-save-btn')?.addEventListener('click', async () => {
      const cleaned = editableModules
        .filter((m) => m.title && m.title.trim())
        .map((m, i) => ({
          moduleNumber: i + 1,
          title: m.title.trim(),
          description: m.description || null,
          topics: m.topics.filter((t) => t.title && t.title.trim())
        }));

      if (!cleaned.length) {
        showToast('Add at least one module before saving.', 'warning');
        return;
      }

      try {
        await courseApi.extractSyllabus(courseId, {
          subjectId: subjectId || null,
          documentId: documentId || null,
          syllabusText: syllabusText || undefined,
          modules: cleaned,
          saveToCourse: true
        });
        closeModal();
        showToast('Reviewed syllabus saved to course!', 'success');
        activateTab('syllabus');
        refresh();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  document.getElementById('add-subject-btn')?.addEventListener('click', () => openSubjectModal(null));
  document.getElementById('add-module-btn')?.addEventListener('click', () => openModuleModal(null));
  document.getElementById('add-topic-btn')?.addEventListener('click', () => openTopicModal(null, null));

  document.getElementById('extract-syllabus-btn')?.addEventListener('click', () => {
    const docOpts = detailData.documents.map((d) => `<option value="${d.id}">${escapeHtml(d.original_name)}</option>`).join('');
    const subjOpts = detailData.subjects.map((s) => `<option value="${s.id}">${escapeHtml(s.title)}</option>`).join('');
    openModal({
      title: 'Upload or Analyze University Syllabus',
      bodyHtml: `
        <form id="syllabus-extract-form">
          <div class="form-group">
            <label class="form-label" for="sy-subj">Target Subject (Optional)</label>
            <select class="form-select" id="sy-subj"><option value="">Course-Wide Syllabus</option>${subjOpts}</select>
          </div>
          <div class="form-group">
            <label class="form-label" for="sy-file">Upload Syllabus File (PDF up to 100MB, DOCX 25MB, or Image 15MB)</label>
            <input type="file" class="form-control" id="sy-file" accept=".pdf,.jpg,.jpeg,.png,.docx" />
          </div>
          <div class="form-group">
            <label class="form-label" for="sy-doc">Or Select Existing Uploaded Document</label>
            <select class="form-select" id="sy-doc"><option value="">None (use file above or paste text)</option>${docOpts}</select>
          </div>
          <div class="form-group">
            <label class="form-label" for="sy-text">Or Paste Syllabus Text</label>
            <textarea class="form-textarea" id="sy-text" style="min-height:140px;" placeholder="Module 1: Introduction\n- Topic A\n- Topic B\nModule 2: Core Concepts\n- Topic C"></textarea>
          </div>
          <button type="submit" id="sy-submit" class="btn btn-primary btn-block">Extract &amp; Review Structure</button>
        </form>
      `
    });
    document.getElementById('syllabus-extract-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('sy-submit');
      btn.disabled = true;
      btn.textContent = 'Extracting Modules & Topics...';
      try {
        const subjectId = document.getElementById('sy-subj').value ? Number(document.getElementById('sy-subj').value) : null;
        let documentId = document.getElementById('sy-doc').value ? Number(document.getElementById('sy-doc').value) : null;
        const fileInput = document.getElementById('sy-file');
        if (fileInput?.files?.[0]) {
          const fd = new FormData();
          fd.append('file', fileInput.files[0]);
          fd.append('courseId', String(courseId));
          if (subjectId) fd.append('subjectId', String(subjectId));
          fd.append('documentCategory', 'syllabus');
          const uploaded = await documentApi.upload(fd);
          documentId = uploaded.document.id;
        }

        const syllabusText = document.getElementById('sy-text').value.trim();
        const extracted = await courseApi.extractSyllabus(courseId, {
          subjectId,
          documentId,
          syllabusText,
          useAi: true,
          saveToCourse: false
        });
        closeModal();
        openSyllabusReviewModal({
          modules: extracted.modules || [],
          subjectId,
          documentId,
          syllabusText
        });
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Extract & Review Structure';
      }
    });
  });

  attachDocumentUploader({
    dropzoneEl: document.getElementById('course-dropzone'),
    fileInputEl: document.getElementById('course-file-input'),
    progressWrapEl: document.getElementById('course-upload-progress'),
    progressFillEl: document.getElementById('course-upload-fill'),
    progressLabelEl: document.getElementById('course-upload-label'),
    getExtraFields: () => ({
      courseId,
      subjectId: document.getElementById('subject-upload-select').value || '',
      moduleId: document.getElementById('module-upload-select').value || '',
      topicId: document.getElementById('topic-upload-select').value || '',
      documentCategory: document.getElementById('course-doc-category').value || 'notes'
    }),
    onUploaded: refresh
  });

  await refresh();
})();
