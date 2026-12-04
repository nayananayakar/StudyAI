import { initAppShell } from '../components/sidebar.js';
import { openModal, closeModal, confirmAction } from '../components/modal.js';
import { renderMarkdown } from '../components/markdownRenderer.js';
import { attachDocumentUploader } from '../components/uploader.js';
import { showToast } from '../components/toast.js';
import { materialApi } from '../api/materialApi.js';
import { documentApi } from '../api/documentApi.js';
import { courseApi } from '../api/courseApi.js';
import { flashcardApi } from '../api/flashcardApi.js';
import { AI_GENERATABLE_TOOLS, TOOL_LABELS } from '../config/constants.js';
import { escapeHtml } from '../utils/dom.js';
import { formatBytes, formatDate } from '../utils/format.js';
import { ICONS } from '../utils/icons.js';

(async function initLibraryPage() {
  const user = await initAppShell({ activeNav: 'library', pageTitle: 'My Library' });
  if (!user) return;

  const urlParams = new URLSearchParams(window.location.search);
  let activeTab = ['documents', 'flashcards'].includes(urlParams.get('tab')) ? urlParams.get('tab') : 'materials';

  const tabBtnMaterials = document.getElementById('tab-btn-materials');
  const tabBtnDocuments = document.getElementById('tab-btn-documents');
  const tabBtnFlashcards = document.getElementById('tab-btn-flashcards');
  const panelMaterials = document.getElementById('panel-materials');
  const panelDocuments = document.getElementById('panel-documents');
  const panelFlashcards = document.getElementById('panel-flashcards');

  const searchInput = document.getElementById('lib-search');
  const courseFilter = document.getElementById('lib-course');
  const toolFilter = document.getElementById('lib-tool');
  const gridEl = document.getElementById('materials-grid');

  const docSearchInput = document.getElementById('doc-search');
  const docCourseFilter = document.getElementById('doc-course-filter');
  const docCatFilter = document.getElementById('doc-cat-filter');
  const docGridEl = document.getElementById('documents-grid');

  const fcDeckFilter = document.getElementById('lib-fc-deck');
  const fcGridEl = document.getElementById('lib-flashcards-grid');

  let coursesCache = [];

  function switchTab(tab) {
    activeTab = tab;
    tabBtnMaterials.classList.toggle('active', tab === 'materials');
    tabBtnDocuments.classList.toggle('active', tab === 'documents');
    tabBtnFlashcards.classList.toggle('active', tab === 'flashcards');
    panelMaterials.style.display = tab === 'materials' ? 'block' : 'none';
    panelDocuments.style.display = tab === 'documents' ? 'block' : 'none';
    panelFlashcards.style.display = tab === 'flashcards' ? 'block' : 'none';
    if (tab === 'documents') loadDocuments();
    else if (tab === 'flashcards') loadFlashcards();
    else loadMaterials();
  }

  tabBtnMaterials.addEventListener('click', () => switchTab('materials'));
  tabBtnDocuments.addEventListener('click', () => switchTab('documents'));
  tabBtnFlashcards.addEventListener('click', () => switchTab('flashcards'));

  toolFilter.innerHTML = `<option value="">All Material Types</option>` +
    AI_GENERATABLE_TOOLS.map((t) => `<option value="${t.id}">${escapeHtml(t.label)}</option>`).join('');

  async function loadCourses() {
    const res = await courseApi.list();
    coursesCache = res.courses || [];
    courseFilter.innerHTML = `<option value="">All Courses</option>` +
      coursesCache.map((c) => `<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('');
    docCourseFilter.innerHTML = `<option value="">All Courses</option><option value="unassigned">General Library (Unassigned)</option>` +
      coursesCache.map((c) => `<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('');
  }

  async function populateHierarchyDropdowns(courseId, subjEl, modEl, topicEl, selSubj = null, selMod = null, selTopic = null) {
    if (!courseId) {
      if (subjEl) subjEl.innerHTML = `<option value="">None</option>`;
      if (modEl) modEl.innerHTML = `<option value="">None</option>`;
      if (topicEl) topicEl.innerHTML = `<option value="">None</option>`;
      return;
    }
    try {
      const detail = await courseApi.getDetail(Number(courseId));
      if (subjEl) {
        subjEl.innerHTML = `<option value="">None</option>` +
          detail.subjects.map((s) => `<option value="${s.id}" ${s.id === selSubj ? 'selected' : ''}>${escapeHtml(s.title)}</option>`).join('');
      }
      if (modEl) {
        modEl.innerHTML = `<option value="">None</option>` +
          detail.modules.map((m) => `<option value="${m.id}" ${m.id === selMod ? 'selected' : ''}>Module ${m.module_number}: ${escapeHtml(m.title)}</option>`).join('');
      }
      if (topicEl) {
        const topics = [...detail.modules.flatMap((m) => m.topics), ...detail.unassignedTopics];
        topicEl.innerHTML = `<option value="">None</option>` +
          topics.map((t) => `<option value="${t.id}" ${t.id === selTopic ? 'selected' : ''}>${escapeHtml(t.title)}</option>`).join('');
      }
    } catch {
      // ignore
    }
  }

  async function openMaterialModal(id) {
    try {
      const { material } = await materialApi.get(id);
      openModal({
        title: escapeHtml(material.title),
        size: 'lg',
        bodyHtml: `
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;">
            <span class="badge badge-primary">${escapeHtml(TOOL_LABELS[material.tool_type] || material.tool_type)}</span>
            ${material.course_title ? `<span class="badge badge-neutral">${escapeHtml(material.course_title)}</span>` : '<span class="badge badge-neutral">General Library</span>'}
            ${material.subject_title ? `<span class="badge badge-neutral">${escapeHtml(material.subject_title)}</span>` : ''}
            ${material.module_title ? `<span class="badge badge-neutral">${escapeHtml(material.module_title)}</span>` : ''}
            ${material.topic_title ? `<span class="badge badge-info">${escapeHtml(material.topic_title)}</span>` : ''}
            <span class="text-xs text-muted" style="margin-left:auto;">${formatDate(material.created_at)}</span>
          </div>
          <div class="markdown-body">${renderMarkdown(material.content_markdown)}</div>
        `,
        footerHtml: `
          <button type="button" class="btn btn-secondary btn-sm" id="mat-edit-content-btn">${ICONS.edit}<span>Edit Content</span></button>
          <button type="button" class="btn btn-secondary btn-sm" id="mat-copy-btn">${ICONS.copy}<span>Copy</span></button>
          <a href="${materialApi.getPdfUrl(material.id)}" target="_blank" class="btn btn-primary btn-sm">${ICONS.download}<span>Download PDF</span></a>
          <button type="button" class="btn btn-secondary btn-sm" id="mat-close-btn">Close</button>
        `
      });
      document.getElementById('mat-edit-content-btn')?.addEventListener('click', () => {
        openEditContentModal(material);
      });
      document.getElementById('mat-copy-btn')?.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(material.content_markdown || '');
          showToast('Copied to clipboard.', 'success');
        } catch {
          showToast('Copy failed.', 'warning');
        }
      });
      document.getElementById('mat-close-btn')?.addEventListener('click', closeModal);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function openEditContentModal(material) {
    openModal({
      title: `Edit Material: ${escapeHtml(material.title)}`,
      size: 'lg',
      bodyHtml: `
        <form id="mat-content-form">
          <div class="form-group">
            <label class="form-label" for="ec-title">Title</label>
            <input class="form-control" id="ec-title" required value="${escapeHtml(material.title)}" />
          </div>
          <div class="form-group">
            <label class="form-label" for="ec-md">Saved Content (Markdown)</label>
            <textarea class="form-textarea font-mono" id="ec-md" style="min-height:320px;font-size:0.86rem;" required>${escapeHtml(material.content_markdown || '')}</textarea>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" id="ec-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Changes</button>
          </div>
        </form>
      `
    });
    document.getElementById('ec-cancel')?.addEventListener('click', closeModal);
    document.getElementById('mat-content-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await materialApi.update(material.id, {
          title: document.getElementById('ec-title').value.trim(),
          contentMarkdown: document.getElementById('ec-md').value
        });
        closeModal();
        showToast('Saved material updated!', 'success');
        loadMaterials();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  function openMoveRenameModal(mat) {
    const courseOpts = coursesCache.map((c) => `<option value="${c.id}" ${c.id === mat.course_id ? 'selected' : ''}>${escapeHtml(c.title)}</option>`).join('');
    openModal({
      title: 'Rename or Move Material',
      bodyHtml: `
        <form id="mat-edit-form">
          <div class="form-group">
            <label class="form-label" for="m-title">Title</label>
            <input class="form-control" id="m-title" required value="${escapeHtml(mat.title)}" />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="m-course">Course</label>
              <select class="form-select" id="m-course"><option value="">General Library</option>${courseOpts}</select>
            </div>
            <div class="form-group">
              <label class="form-label" for="m-subject">Subject</label>
              <select class="form-select" id="m-subject"><option value="">None</option></select>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="m-module">Module</label>
              <select class="form-select" id="m-module"><option value="">None</option></select>
            </div>
            <div class="form-group">
              <label class="form-label" for="m-topic">Topic</label>
              <select class="form-select" id="m-topic"><option value="">None</option></select>
            </div>
          </div>
          <button type="submit" class="btn btn-primary btn-block">Save Changes</button>
        </form>
      `
    });

    const mCourse = document.getElementById('m-course');
    const mSubj = document.getElementById('m-subject');
    const mMod = document.getElementById('m-module');
    const mTopic = document.getElementById('m-topic');

    populateHierarchyDropdowns(mCourse.value, mSubj, mMod, mTopic, mat.subject_id, mat.module_id, mat.topic_id);
    mCourse.addEventListener('change', () => populateHierarchyDropdowns(mCourse.value, mSubj, mMod, mTopic));

    document.getElementById('mat-edit-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await materialApi.update(mat.id, {
          title: document.getElementById('m-title').value.trim(),
          courseId: mCourse.value ? Number(mCourse.value) : null,
          subjectId: mSubj.value ? Number(mSubj.value) : null,
          moduleId: mMod.value ? Number(mMod.value) : null,
          topicId: mTopic.value ? Number(mTopic.value) : null
        });
        closeModal();
        showToast('Material moved/renamed.', 'success');
        loadMaterials();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  async function loadMaterials() {
    try {
      const { materials } = await materialApi.list({
        search: searchInput.value.trim(),
        courseId: courseFilter.value,
        toolType: toolFilter.value
      });

      if (!materials.length) {
        gridEl.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">No saved materials match your filters. Generate study notes in <strong>AI Study Studio</strong>.</div>`;
        return;
      }

      gridEl.innerHTML = materials.map((m) => `
        <article class="card material-card">
          <div>
            <div class="row-between" style="margin-bottom:8px;">
              <span class="badge badge-primary">${escapeHtml(TOOL_LABELS[m.tool_type] || m.tool_type)}</span>
              <span class="text-xs text-muted">${formatDate(m.created_at)}</span>
            </div>
            <h3>${escapeHtml(m.title)}</h3>
            <p class="text-xs text-muted" style="margin:6px 0 10px;">
              ${m.course_title ? escapeHtml(m.course_title) : 'General Library'}
              ${m.subject_title ? ` · ${escapeHtml(m.subject_title)}` : ''}
              ${m.topic_title ? ` · ${escapeHtml(m.topic_title)}` : ''}
            </p>
            <p class="text-sm material-excerpt">${escapeHtml((m.content_preview || '').replace(/[#*_`>|]/g, ''))}</p>
          </div>
          <div class="material-actions">
            <button type="button" class="btn btn-primary btn-sm open-mat-btn" data-id="${m.id}">Open</button>
            <button type="button" class="btn btn-secondary btn-sm edit-content-btn" data-id="${m.id}">Edit</button>
            <a href="${materialApi.getPdfUrl(m.id)}" target="_blank" class="btn btn-secondary btn-sm">${ICONS.download}<span>PDF</span></a>
            <button type="button" class="btn btn-secondary btn-sm edit-mat-btn" data-id="${m.id}">Move</button>
            <button type="button" class="btn btn-ghost-danger btn-sm del-mat-btn" data-id="${m.id}" title="Delete material" style="margin-left:auto;">${ICONS.trash}</button>
          </div>
        </article>
      `).join('');

      gridEl.querySelectorAll('.open-mat-btn').forEach((btn) => {
        btn.addEventListener('click', () => openMaterialModal(Number(btn.dataset.id)));
      });
      gridEl.querySelectorAll('.edit-content-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const { material } = await materialApi.get(Number(btn.dataset.id));
          openEditContentModal(material);
        });
      });
      gridEl.querySelectorAll('.edit-mat-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = materials.find((x) => x.id === Number(btn.dataset.id));
          if (item) openMoveRenameModal(item);
        });
      });
      gridEl.querySelectorAll('.del-mat-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const ok = await confirmAction({
            title: 'Delete Study Material',
            message: 'Delete this saved AI study material permanently?',
            confirmLabel: 'Delete'
          });
          if (!ok) return;
          await materialApi.remove(Number(btn.dataset.id));
          showToast('Material deleted.', 'success');
          loadMaterials();
        });
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function previewDocument(id) {
    try {
      const { document: doc } = await documentApi.get(id);
      const previewUrl = documentApi.getPreviewUrl(id);
      const isImage = ['jpg', 'jpeg', 'png'].includes(doc.file_extension);
      const isPdf = doc.file_extension === 'pdf';

      const mediaHtml = isImage
        ? `<img src="${previewUrl}" alt="${escapeHtml(doc.original_name)}" style="max-height:280px;margin:0 auto 14px;border-radius:10px;" />`
        : isPdf
          ? `<iframe src="${previewUrl}" style="width:100%;height:280px;border:1px solid var(--border-color);border-radius:10px;margin-bottom:14px;"></iframe>`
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
          <a href="${documentApi.getDownloadUrl(doc.id)}" class="btn btn-secondary btn-sm">${ICONS.download}<span>Download File</span></a>
          <a href="/pages/ai-tools.html?documentId=${doc.id}" class="btn btn-primary btn-sm">Study in AI Studio</a>
          <button type="button" class="btn btn-secondary btn-sm" id="doc-modal-close">Close</button>
        `
      });
      document.getElementById('doc-modal-close')?.addEventListener('click', closeModal);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function openOrganizeDocModal(doc) {
    const courseOpts = coursesCache.map((c) => `<option value="${c.id}" ${c.id === doc.course_id ? 'selected' : ''}>${escapeHtml(c.title)}</option>`).join('');
    openModal({
      title: 'Move / Organize Document',
      bodyHtml: `
        <form id="doc-org-form">
          <div class="form-group">
            <label class="form-label">File</label>
            <input class="form-control" value="${escapeHtml(doc.original_name)}" disabled />
          </div>
          <div class="form-group">
            <label class="form-label" for="do-cat">Document Type</label>
            <select class="form-select" id="do-cat">
              <option value="notes" ${doc.document_category === 'notes' ? 'selected' : ''}>Lecture Notes</option>
              <option value="syllabus" ${doc.document_category === 'syllabus' ? 'selected' : ''}>Syllabus</option>
              <option value="question_paper" ${doc.document_category === 'question_paper' ? 'selected' : ''}>Question Paper</option>
              <option value="textbook" ${doc.document_category === 'textbook' ? 'selected' : ''}>Textbook Chapter</option>
              <option value="assignment" ${doc.document_category === 'assignment' ? 'selected' : ''}>Assignment</option>
              <option value="other" ${doc.document_category === 'other' ? 'selected' : ''}>Other</option>
            </select>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="do-course">Course</label>
              <select class="form-select" id="do-course"><option value="">General Library (Unassigned)</option>${courseOpts}</select>
            </div>
            <div class="form-group">
              <label class="form-label" for="do-subject">Subject</label>
              <select class="form-select" id="do-subject"><option value="">None</option></select>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="do-module">Module</label>
              <select class="form-select" id="do-module"><option value="">None</option></select>
            </div>
            <div class="form-group">
              <label class="form-label" for="do-topic">Topic</label>
              <select class="form-select" id="do-topic"><option value="">None</option></select>
            </div>
          </div>
          <button type="submit" class="btn btn-primary btn-block">Save Location</button>
        </form>
      `
    });

    const dCourse = document.getElementById('do-course');
    const dSubj = document.getElementById('do-subject');
    const dMod = document.getElementById('do-module');
    const dTopic = document.getElementById('do-topic');
    populateHierarchyDropdowns(dCourse.value, dSubj, dMod, dTopic, doc.subject_id, doc.module_id, doc.topic_id);
    dCourse.addEventListener('change', () => populateHierarchyDropdowns(dCourse.value, dSubj, dMod, dTopic));

    document.getElementById('doc-org-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await documentApi.update(doc.id, {
          courseId: dCourse.value ? Number(dCourse.value) : null,
          subjectId: dSubj.value ? Number(dSubj.value) : null,
          moduleId: dMod.value ? Number(dMod.value) : null,
          topicId: dTopic.value ? Number(dTopic.value) : null,
          documentCategory: document.getElementById('do-cat').value
        });
        closeModal();
        showToast('Document moved/updated.', 'success');
        loadDocuments();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  async function loadDocuments() {
    try {
      const courseVal = docCourseFilter.value;
      const { documents } = await documentApi.list({
        courseId: courseVal && courseVal !== 'unassigned' ? courseVal : '',
        unassignedOnly: courseVal === 'unassigned' ? 'true' : '',
        category: docCatFilter.value,
        limit: 80
      });

      const query = docSearchInput.value.trim().toLowerCase();
      const filtered = query
        ? documents.filter((d) => d.original_name.toLowerCase().includes(query) || (d.course_title || '').toLowerCase().includes(query))
        : documents;

      if (!filtered.length) {
        docGridEl.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">No uploaded documents match your filter. Use <strong>+ Upload Document</strong> to add notes.</div>`;
        return;
      }

      docGridEl.innerHTML = filtered.map((doc) => `
        <article class="card material-card">
          <div>
            <div class="row-between" style="margin-bottom:8px;">
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <span class="badge badge-neutral">${escapeHtml(doc.file_extension.toUpperCase())}</span>
                <span class="badge ${doc.extraction_status === 'completed' ? 'badge-success' : 'badge-warning'}">${escapeHtml(doc.extraction_status)}</span>
              </div>
              <span class="text-xs text-muted">${formatBytes(doc.file_size_bytes)} · ${formatDate(doc.created_at)}</span>
            </div>
            <h3 class="truncate" title="${escapeHtml(doc.original_name)}">${escapeHtml(doc.original_name)}</h3>
            <p class="text-xs text-muted" style="margin-top:6px;">
              ${doc.course_title ? escapeHtml(doc.course_title) : 'General Library (Unassigned)'}
              ${doc.subject_title ? ` · ${escapeHtml(doc.subject_title)}` : ''}
              ${doc.topic_title ? ` · ${escapeHtml(doc.topic_title)}` : ''}
            </p>
          </div>
          <div class="material-actions">
            <a href="/pages/ai-tools.html?documentId=${doc.id}" class="btn btn-primary btn-sm">Study</a>
            <button type="button" class="btn btn-secondary btn-sm doc-prev-btn" data-id="${doc.id}">Preview</button>
            <a href="${documentApi.getDownloadUrl(doc.id)}" class="btn btn-secondary btn-sm">${ICONS.download}<span>Download</span></a>
            <button type="button" class="btn btn-secondary btn-sm doc-org-btn" data-id="${doc.id}">Move</button>
            <button type="button" class="btn btn-ghost-danger btn-sm doc-del-btn" data-id="${doc.id}" title="Delete document" style="margin-left:auto;">${ICONS.trash}</button>
          </div>
        </article>
      `).join('');

      docGridEl.querySelectorAll('.doc-prev-btn').forEach((btn) => {
        btn.addEventListener('click', () => previewDocument(Number(btn.dataset.id)));
      });
      docGridEl.querySelectorAll('.doc-org-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = filtered.find((x) => x.id === Number(btn.dataset.id));
          if (item) openOrganizeDocModal(item);
        });
      });
      docGridEl.querySelectorAll('.doc-del-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const ok = await confirmAction({
            title: 'Delete Document',
            message: 'Delete this uploaded document and its extracted chunks?',
            confirmLabel: 'Delete'
          });
          if (!ok) return;
          await documentApi.remove(Number(btn.dataset.id));
          showToast('Document deleted.', 'success');
          loadDocuments();
        });
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function loadFlashcards() {
    try {
      const res = await flashcardApi.list({ deckName: fcDeckFilter.value });
      const cards = res.flashcards || [];
      const decks = Array.from(new Set(cards.map((c) => c.deck_name).filter(Boolean)));
      const prev = fcDeckFilter.value;
      fcDeckFilter.innerHTML = `<option value="">All Flashcard Decks</option>` +
        decks.map((d) => `<option value="${escapeHtml(d)}" ${d === prev ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('');

      if (!cards.length) {
        fcGridEl.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">No flashcards saved yet. Generate a deck in <strong>AI Study Studio → Memorize</strong>.</div>`;
        return;
      }

      fcGridEl.innerHTML = cards.map((c) => `
        <article class="card material-card">
          <div>
            <div class="row-between" style="margin-bottom:8px;">
              <span class="badge badge-primary">${escapeHtml(c.deck_name)}</span>
              <span class="badge ${c.difficulty_rating === 'easy' ? 'badge-success' : c.difficulty_rating === 'difficult' ? 'badge-warning' : 'badge-neutral'}">${escapeHtml(c.difficulty_rating)}</span>
            </div>
            <h4 class="text-sm">${escapeHtml(c.front_text)}</h4>
            <p class="text-xs text-muted" style="margin-top:6px;">${escapeHtml(c.back_text)}</p>
          </div>
          <div class="material-actions">
            <a href="/pages/ai-tools.html?category=memorize&panel=flashcard_review" class="btn btn-secondary btn-sm">Review in Studio</a>
            <button type="button" class="btn btn-ghost-danger btn-sm lib-del-fc" data-id="${c.id}" style="margin-left:auto;">${ICONS.trash}</button>
          </div>
        </article>
      `).join('');

      fcGridEl.querySelectorAll('.lib-del-fc').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const ok = await confirmAction({ title: 'Delete Flashcard', message: 'Remove this flashcard?', confirmLabel: 'Delete' });
          if (!ok) return;
          await flashcardApi.remove(Number(btn.dataset.id));
          showToast('Flashcard deleted.', 'success');
          loadFlashcards();
        });
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  document.getElementById('lib-upload-doc-btn')?.addEventListener('click', () => {
    const courseOpts = coursesCache.map((c) => `<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('');
    openModal({
      title: 'Upload Study Document',
      bodyHtml: `
        <div class="form-row">
          <div class="form-group">
            <label class="form-label" for="modal-up-course">Course (Optional)</label>
            <select class="form-select" id="modal-up-course"><option value="">General Library (Unassigned)</option>${courseOpts}</select>
          </div>
          <div class="form-group">
            <label class="form-label" for="modal-up-cat">Document Type</label>
            <select class="form-select" id="modal-up-cat">
              <option value="notes">Lecture Notes</option>
              <option value="syllabus">Syllabus</option>
              <option value="question_paper">Question Paper</option>
              <option value="textbook">Textbook Chapter</option>
              <option value="assignment">Assignment</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>
        <div id="modal-dropzone" class="dropzone">
          <div class="dropzone-icon">${ICONS.upload}</div>
          <p class="font-semibold text-sm">Drag &amp; drop a PDF (100MB), DOCX (25MB), or image (15MB)</p>
          <input type="file" id="modal-file-input" accept=".pdf,.jpg,.jpeg,.png,.docx" hidden />
        </div>
        <div id="modal-up-progress" style="display:none;margin-top:12px;">
          <p id="modal-up-label" class="text-xs font-semibold" style="margin-bottom:6px;"></p>
          <div class="progress-bar-track"><div id="modal-up-fill" class="progress-bar-fill" style="width:0%;"></div></div>
        </div>
      `
    });
    attachDocumentUploader({
      dropzoneEl: document.getElementById('modal-dropzone'),
      fileInputEl: document.getElementById('modal-file-input'),
      progressWrapEl: document.getElementById('modal-up-progress'),
      progressFillEl: document.getElementById('modal-up-fill'),
      progressLabelEl: document.getElementById('modal-up-label'),
      getExtraFields: () => ({
        courseId: document.getElementById('modal-up-course')?.value || '',
        documentCategory: document.getElementById('modal-up-cat')?.value || 'notes'
      }),
      onUploaded: () => {
        closeModal();
        switchTab('documents');
      }
    });
  });

  searchInput.addEventListener('input', loadMaterials);
  courseFilter.addEventListener('change', loadMaterials);
  toolFilter.addEventListener('change', loadMaterials);
  docSearchInput.addEventListener('input', loadDocuments);
  docCourseFilter.addEventListener('change', loadDocuments);
  docCatFilter.addEventListener('change', loadDocuments);
  fcDeckFilter.addEventListener('change', loadFlashcards);

  await loadCourses();
  switchTab(activeTab);

  const presetId = urlParams.get('id');
  if (presetId) openMaterialModal(Number(presetId));
})();
