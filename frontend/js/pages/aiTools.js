import { initAppShell } from '../components/sidebar.js';
import { renderMarkdown } from '../components/markdownRenderer.js';
import { openModal, closeModal, confirmAction } from '../components/modal.js';
import { attachDocumentUploader } from '../components/uploader.js';
import { showToast } from '../components/toast.js';
import { AI_TOOLS, AI_TOOL_CATEGORIES, TOOL_LABELS } from '../config/constants.js';
import { aiApi } from '../api/aiApi.js';
import { courseApi } from '../api/courseApi.js';
import { documentApi } from '../api/documentApi.js';
import { materialApi } from '../api/materialApi.js';
import { quizApi } from '../api/quizApi.js';
import { flashcardApi } from '../api/flashcardApi.js';
import { progressApi } from '../api/progressApi.js';
import { escapeHtml, setLoading } from '../utils/dom.js';
import { formatDate } from '../utils/format.js';
import { ICONS } from '../utils/icons.js';

(async function initAiToolsPage() {
  const user = await initAppShell({ activeNav: 'ai-tools', pageTitle: 'AI Study Studio' });
  if (!user) return;

  const urlParams = new URLSearchParams(window.location.search);
  const presetCourseId = urlParams.get('courseId') || '';
  const presetTopicId = urlParams.get('topicId') || '';
  const presetDocId = urlParams.get('documentId') || '';
  const presetTool = urlParams.get('tool') || urlParams.get('panel') || '';
  const presetCat = urlParams.get('category') || '';
  const presetQuizId = urlParams.get('quizId') || '';

  let activeCategory = 'understand';
  let selectedTool = 'short_summary';

  if (presetQuizId) {
    activeCategory = 'practice';
    selectedTool = 'interactive_quizzes';
  } else if (presetTool && AI_TOOLS.some((t) => t.id === presetTool)) {
    selectedTool = presetTool;
    const foundCat = AI_TOOL_CATEGORIES.find((c) => c.tools.includes(presetTool));
    if (foundCat) activeCategory = foundCat.id;
  } else if (presetCat && AI_TOOL_CATEGORIES.some((c) => c.id === presetCat)) {
    activeCategory = presetCat;
    const cat = AI_TOOL_CATEGORIES.find((c) => c.id === presetCat);
    selectedTool = cat.tools[0];
  }

  let latestMarkdown = '';
  let lastCreatedQuizId = null;
  let lastCreatedMatId = null;
  const selectedDocIds = new Set(presetDocId ? [Number(presetDocId)] : []);

  const catTabsEl = document.getElementById('ai-cat-tabs');
  const chipsContainer = document.getElementById('tool-chips-grid');
  const descBanner = document.getElementById('tool-desc-banner');
  const activeToolHeading = document.getElementById('active-tool-heading');
  const generatorWorkspace = document.getElementById('studio-generator-workspace');
  const interactivePanel = document.getElementById('studio-interactive-panel');

  const courseSelect = document.getElementById('ai-course');
  const topicSelect = document.getElementById('ai-topic');
  const docsChecklist = document.getElementById('ai-docs-checklist');
  const extraOpts = document.getElementById('ai-extra-options');
  const countLabel = document.getElementById('ai-count-label');
  const countInput = document.getElementById('ai-count');

  const CAT_LETTERS = { understand: 'A. Understand', prepare: 'B. Prepare', practice: 'C. Practice', memorize: 'D. Memorize' };

  function selectTool(toolId) {
    selectedTool = toolId;
    const toolMeta = AI_TOOLS.find((t) => t.id === selectedTool);

    if (toolMeta?.isPanel) {
      generatorWorkspace.style.display = 'none';
      interactivePanel.style.display = 'block';
      renderToolsUI();
      renderInteractivePanel(selectedTool);
      return;
    }

    generatorWorkspace.style.display = 'grid';
    interactivePanel.style.display = 'none';

    const showExtra = selectedTool === 'mcq' || selectedTool === 'flashcards';
    extraOpts.style.display = showExtra ? 'grid' : 'none';
    if (selectedTool === 'flashcards') {
      countLabel.textContent = 'Card Count';
      countInput.min = '2';
      countInput.max = '25';
      if (Number(countInput.value) === 5) countInput.value = '8';
    } else if (selectedTool === 'mcq') {
      countLabel.textContent = 'Question Count';
      countInput.min = '1';
      countInput.max = '20';
    }
    if (activeToolHeading && toolMeta) activeToolHeading.textContent = toolMeta.label;
    if (descBanner && toolMeta) descBanner.textContent = toolMeta.desc;
    renderToolsUI();
  }

  function renderToolsUI() {
    catTabsEl.innerHTML = AI_TOOL_CATEGORIES.map((cat) => `
      <button type="button" class="studio-cat-card ${cat.id === activeCategory ? 'active' : ''}" data-cat="${cat.id}">
        <span class="studio-cat-letter">${CAT_LETTERS[cat.id] || cat.id}</span>
        <span class="studio-cat-title">${escapeHtml(cat.label)}</span>
        <span class="studio-cat-sub">${escapeHtml(cat.subtitle)}</span>
      </button>
    `).join('');

    catTabsEl.querySelectorAll('.studio-cat-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCategory = btn.dataset.cat;
        const cat = AI_TOOL_CATEGORIES.find((c) => c.id === activeCategory);
        if (cat && !cat.tools.includes(selectedTool)) {
          selectTool(cat.tools[0]);
        } else {
          renderToolsUI();
        }
      });
    });

    const currentCat = AI_TOOL_CATEGORIES.find((c) => c.id === activeCategory) || AI_TOOL_CATEGORIES[0];
    const toolsInCat = AI_TOOLS.filter((t) => currentCat.tools.includes(t.id));

    chipsContainer.innerHTML = toolsInCat.map((t) => `
      <button type="button" class="studio-tool-card ${t.id === selectedTool ? 'active' : ''}" data-tool="${t.id}">
        <span class="studio-tool-name">${escapeHtml(t.label)}</span>
        <span class="studio-tool-desc">${escapeHtml(t.desc)}</span>
      </button>
    `).join('');

    chipsContainer.querySelectorAll('.studio-tool-card').forEach((btn) => {
      btn.addEventListener('click', () => selectTool(btn.dataset.tool));
    });
  }

  // ==================== PRACTICE & MEMORIZE INTERACTIVE PANELS ====================
  let quizTimer = null;
  function stopQuizTimer() {
    if (quizTimer) {
      clearInterval(quizTimer);
      quizTimer = null;
    }
  }

  async function renderInteractivePanel(panelId) {
    stopQuizTimer();
    if (panelId === 'interactive_quizzes') {
      await renderQuizzesPanel();
    } else if (panelId === 'quiz_results') {
      await renderQuizResultsPanel();
    } else if (panelId === 'weak_topics') {
      await renderWeakTopicsPanel();
    } else if (panelId === 'flashcard_review' || panelId === 'revision_practice') {
      await renderFlashcardsPanel(panelId === 'revision_practice');
    }
  }

  async function renderQuizzesPanel(autoStartId = null) {
    interactivePanel.innerHTML = `<div class="text-sm text-muted">Loading saved quizzes...</div>`;
    try {
      const { quizzes } = await quizApi.list();
      interactivePanel.innerHTML = `
        <div class="card-header">
          <div>
            <h3>Interactive Quizzes</h3>
            <p class="text-xs text-muted" style="margin-top:3px;">Start any saved quiz or switch to MCQ Generator to create a new one.</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="go-gen-mcq-btn">+ Generate New MCQs</button>
        </div>
        <div id="studio-quizzes-list" class="stack" style="gap:10px;">
          ${quizzes.length ? quizzes.map((q) => `
            <div class="row-between" style="padding:12px 14px;border:1px solid var(--border-color);border-radius:12px;">
              <div style="min-width:0;">
                <div class="font-semibold text-sm truncate">${escapeHtml(q.title)}</div>
                <div class="text-xs text-muted">${q.question_count} Questions · ${escapeHtml(q.difficulty)} · Best: <strong>${q.best_score !== null ? `${q.best_score}%` : '—'}</strong></div>
              </div>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-primary btn-sm studio-start-quiz" data-id="${q.id}">Start Quiz</button>
                <button type="button" class="btn btn-ghost-danger btn-sm studio-del-quiz" data-id="${q.id}">${ICONS.trash}</button>
              </div>
            </div>
          `).join('') : `<div class="empty-state">No quizzes yet. Click <strong>+ Generate New MCQs</strong> to create your first quiz!</div>`}
        </div>
        <div id="studio-quiz-stage" style="margin-top:20px;"></div>
      `;

      document.getElementById('go-gen-mcq-btn')?.addEventListener('click', () => selectTool('mcq'));
      interactivePanel.querySelectorAll('.studio-start-quiz').forEach((btn) => {
        btn.addEventListener('click', () => runQuizInStudio(Number(btn.dataset.id)));
      });
      interactivePanel.querySelectorAll('.studio-del-quiz').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const ok = await confirmAction({ title: 'Delete Quiz', message: 'Delete this quiz?', confirmLabel: 'Delete' });
          if (!ok) return;
          await quizApi.remove(Number(btn.dataset.id));
          showToast('Quiz deleted.', 'success');
          renderQuizzesPanel();
        });
      });

      if (autoStartId) {
        await runQuizInStudio(autoStartId);
      }
    } catch (err) {
      interactivePanel.innerHTML = `<p class="text-sm text-muted">${escapeHtml(err.message)}</p>`;
    }
  }

  async function runQuizInStudio(quizId) {
    const stage = document.getElementById('studio-quiz-stage');
    if (!stage) return;
    stopQuizTimer();
    try {
      const { quiz } = await quizApi.get(quizId);
      const startTime = Date.now();
      stage.innerHTML = `
        <div style="padding-top:18px;border-top:1px solid var(--border-color);">
          <div class="row-between" style="margin-bottom:14px;flex-wrap:wrap;">
            <div>
              <h3>${escapeHtml(quiz.title)}</h3>
              <p class="text-xs text-muted">${quiz.questions.length} Questions · ${escapeHtml(quiz.difficulty.toUpperCase())}</p>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <span class="badge badge-primary tabular-nums" id="st-quiz-timer">00:00</span>
              <button type="button" class="btn btn-secondary btn-sm" id="st-quiz-exit">Exit</button>
            </div>
          </div>
          <form id="st-quiz-form" class="stack">
            ${quiz.questions.map((q, idx) => `
              <div style="padding:14px;border:1px solid var(--border-color);border-radius:12px;">
                <div class="font-semibold text-sm" style="margin-bottom:6px;">${idx + 1}. ${escapeHtml(q.question_text)}</div>
                ${q.options.map((opt, optIdx) => `
                  <label class="quiz-option">
                    <input type="radio" name="sq_${q.id}" value="${optIdx}" required />
                    <span class="text-sm">${escapeHtml(opt)}</span>
                  </label>
                `).join('')}
              </div>
            `).join('')}
            <button type="submit" id="st-quiz-submit" class="btn btn-primary btn-lg">Submit Quiz Answers</button>
          </form>
        </div>
      `;

      quizTimer = setInterval(() => {
        const el = document.getElementById('st-quiz-timer');
        if (!el) return stopQuizTimer();
        const secs = Math.floor((Date.now() - startTime) / 1000);
        el.textContent = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
      }, 1000);

      document.getElementById('st-quiz-exit')?.addEventListener('click', () => {
        stopQuizTimer();
        stage.innerHTML = '';
      });

      document.getElementById('st-quiz-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        stopQuizTimer();
        const answers = quiz.questions.map((q) => {
          const checked = stage.querySelector(`input[name="sq_${q.id}"]:checked`);
          return { questionId: q.id, selectedOptionIndex: checked ? Number(checked.value) : 0 };
        });
        const durationSeconds = Math.max(Math.round((Date.now() - startTime) / 1000), 1);
        const btn = document.getElementById('st-quiz-submit');
        setLoading(btn, true, 'Grading...');
        try {
          const res = await quizApi.submitAttempt(quizId, { answers, durationSeconds });
          const summary = res.summary;
          stage.innerHTML = `
            <div style="padding-top:18px;border-top:1px solid var(--border-color);">
              <div class="row-between" style="margin-bottom:14px;">
                <div>
                  <h3>Results: ${escapeHtml(quiz.title)}</h3>
                  <p class="text-sm">Score: <strong>${summary.correctAnswers}/${summary.totalQuestions} (${summary.scorePercentage}%)</strong></p>
                </div>
                <span class="badge ${summary.scorePercentage >= 60 ? 'badge-success' : 'badge-warning'}">${summary.scorePercentage >= 60 ? 'Passed' : 'Needs Revision'}</span>
              </div>
              ${summary.weakTopics.length ? `
                <div style="margin-bottom:14px;padding:12px;background:var(--warning-bg);border-radius:10px;">
                  <strong class="text-sm">Weak Topics Identified:</strong>
                  <span class="text-sm">${summary.weakTopics.map((w) => escapeHtml(w.label)).join(', ')}</span>
                </div>
              ` : ''}
              <div class="stack">
                ${summary.detailedResults.map((r, idx) => `
                  <div style="padding:14px;border:1px solid var(--border-color);border-left:4px solid ${r.isCorrect ? 'var(--success)' : 'var(--danger)'};border-radius:10px;">
                    <div class="row-between" style="margin-bottom:6px;">
                      <strong class="text-sm">${idx + 1}. ${escapeHtml(r.questionText)}</strong>
                      <span class="badge ${r.isCorrect ? 'badge-success' : 'badge-danger'}">${r.isCorrect ? 'Correct' : 'Incorrect'}</span>
                    </div>
                    <p class="text-xs">Your Answer: <strong>${r.selectedOptionIndex !== null ? escapeHtml(r.options[r.selectedOptionIndex]) : 'None'}</strong> · Correct Answer: <strong>${escapeHtml(r.options[r.correctOptionIndex])}</strong></p>
                    <p class="text-sm" style="margin-top:6px;">${escapeHtml(r.explanation || '')} ${r.sourceCitation ? `<em>[${escapeHtml(r.sourceCitation)}]</em>` : ''}</p>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        } catch (err) {
          showToast(err.message, 'error');
        } finally {
          setLoading(btn, false);
        }
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function renderQuizResultsPanel() {
    interactivePanel.innerHTML = `<div class="text-sm text-muted">Loading quiz attempts...</div>`;
    try {
      const { attempts } = await quizApi.listAttempts();
      interactivePanel.innerHTML = `
        <div class="card-header">
          <div>
            <h3>Quiz Results &amp; Explanations</h3>
            <p class="text-xs text-muted" style="margin-top:3px;">Track your completed attempts or retake a quiz to inspect answer explanations.</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="res-go-quizzes">Open Quizzes</button>
        </div>
        ${attempts.length ? `
          <div class="stack" style="gap:10px;">
            ${attempts.map((a) => `
              <div class="row-between" style="padding:12px 14px;border:1px solid var(--border-color);border-radius:12px;flex-wrap:wrap;">
                <div>
                  <div class="font-semibold text-sm">${escapeHtml(a.quiz_title)}</div>
                  <div class="text-xs text-muted">${a.correct_answers}/${a.total_questions} correct · ${formatDate(a.completed_at)}</div>
                </div>
                <div style="display:flex;gap:8px;align-items:center;">
                  <span class="badge ${Number(a.score_percentage) >= 60 ? 'badge-success' : 'badge-danger'} tabular-nums">${a.score_percentage}%</span>
                  <button type="button" class="btn btn-secondary btn-sm retake-quiz-btn" data-id="${a.quiz_id}">Retake &amp; View Answers</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `<div class="empty-state">No quiz attempts logged yet. Generate and complete a quiz in Practice!</div>`}
      `;
      document.getElementById('res-go-quizzes')?.addEventListener('click', () => selectTool('interactive_quizzes'));
      interactivePanel.querySelectorAll('.retake-quiz-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedTool = 'interactive_quizzes';
          renderToolsUI();
          renderQuizzesPanel(Number(btn.dataset.id));
        });
      });
    } catch (err) {
      interactivePanel.innerHTML = `<p class="text-sm text-muted">${escapeHtml(err.message)}</p>`;
    }
  }

  async function renderWeakTopicsPanel() {
    interactivePanel.innerHTML = `<div class="text-sm text-muted">Analyzing weak topics...</div>`;
    try {
      const data = await progressApi.getAnalytics();
      interactivePanel.innerHTML = `
        <div class="card-header">
          <div>
            <h3>Weak Topic Identification</h3>
            <p class="text-xs text-muted" style="margin-top:3px;">Topics flagged from quiz scores or marked Needs Revision in your courses.</p>
          </div>
        </div>
        ${data.weakTopics.length ? `
          <div class="stack" style="gap:10px;">
            ${data.weakTopics.map((w) => `
              <div class="row-between" style="padding:12px 14px;border:1px solid var(--border-color);border-radius:12px;flex-wrap:wrap;">
                <div>
                  <div class="font-semibold text-sm">${escapeHtml(w.topic_title || 'General Topic')}</div>
                  <div class="text-xs text-muted">${escapeHtml(w.course_title || '')} ${w.quiz_average !== null ? `· Quiz Avg: ${w.quiz_average}%` : ''}</div>
                </div>
                <button type="button" class="btn btn-primary btn-sm revise-weak-btn" data-course="${w.course_id || ''}" data-topic="${w.topic_id || ''}">Revise with AI Notes →</button>
              </div>
            `).join('')}
          </div>
        ` : `<div class="empty-state">No weak topics flagged right now. Keep taking quizzes to monitor topic mastery!</div>`}
      `;

      interactivePanel.querySelectorAll('.revise-weak-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          activeCategory = 'prepare';
          if (btn.dataset.course) {
            courseSelect.value = btn.dataset.course;
            await loadTopicsForCourse(btn.dataset.course, btn.dataset.topic || '');
          }
          selectTool('revision_notes');
        });
      });
    } catch (err) {
      interactivePanel.innerHTML = `<p class="text-sm text-muted">${escapeHtml(err.message)}</p>`;
    }
  }

  async function renderFlashcardsPanel(difficultOnly = false) {
    interactivePanel.innerHTML = `<div class="text-sm text-muted">Loading flashcards...</div>`;
    let currentIndex = 0;
    let deckFilter = '';
    let ratingFilter = difficultOnly ? 'difficult' : '';

    async function draw() {
      const res = await flashcardApi.list({ difficulty: ratingFilter, deckName: deckFilter });
      const cards = res.flashcards || [];
      const decks = Array.from(new Set(cards.map((c) => c.deck_name).filter(Boolean)));
      if (currentIndex >= cards.length) currentIndex = 0;
      const card = cards[currentIndex];

      interactivePanel.innerHTML = `
        <div class="card-header" style="flex-wrap:wrap;">
          <div>
            <h3>${difficultOnly ? 'Revision Practice (Difficult Cards)' : 'Flashcard Review'}</h3>
            <p class="text-xs text-muted" style="margin-top:3px;">Click card to flip, then mark Easy or Difficult for spaced repetition.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <select class="form-select" id="st-fc-rating" style="max-width:170px;">
              <option value="" ${ratingFilter === '' ? 'selected' : ''}>All Cards</option>
              <option value="difficult" ${ratingFilter === 'difficult' ? 'selected' : ''}>Difficult</option>
              <option value="new" ${ratingFilter === 'new' ? 'selected' : ''}>New</option>
              <option value="easy" ${ratingFilter === 'easy' ? 'selected' : ''}>Easy</option>
            </select>
            <select class="form-select" id="st-fc-deck" style="max-width:200px;">
              <option value="">All Decks</option>
              ${decks.map((d) => `<option value="${escapeHtml(d)}" ${d === deckFilter ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-secondary btn-sm" id="st-fc-add">+ Add Card</button>
            <button type="button" class="btn btn-primary btn-sm" id="st-fc-gen">+ AI Deck</button>
          </div>
        </div>

        ${cards.length ? `
          <div class="row-between" style="margin-bottom:12px;">
            <span class="badge badge-primary">${escapeHtml(card.deck_name)}</span>
            <span class="text-xs text-muted tabular-nums">Card ${currentIndex + 1} of ${cards.length} · ${escapeHtml(card.difficulty_rating)}</span>
          </div>
          <div class="flashcard-stage">
            <div class="flashcard-3d" id="st-fc-3d">
              <div class="flashcard-face front">
                <span class="badge badge-neutral">FRONT · Click to flip</span>
                <h3>${escapeHtml(card.front_text)}</h3>
                ${card.hint_text ? `<p class="text-xs text-muted">Hint: ${escapeHtml(card.hint_text)}</p>` : ''}
              </div>
              <div class="flashcard-face back">
                <span class="badge badge-primary">ANSWER</span>
                <p style="font-size:1.04rem;font-weight:500;">${escapeHtml(card.back_text)}</p>
                ${card.source_citation ? `<p class="text-xs text-muted">Source: ${escapeHtml(card.source_citation)}</p>` : ''}
              </div>
            </div>
          </div>
          <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
            <button type="button" id="st-fc-prev" class="btn btn-secondary btn-sm">← Prev</button>
            <button type="button" id="st-fc-diff" class="btn btn-danger btn-sm">Difficult · Revise Later</button>
            <button type="button" id="st-fc-easy" class="btn btn-success btn-sm">Easy · Got It</button>
            <button type="button" id="st-fc-next" class="btn btn-secondary btn-sm">Next →</button>
          </div>
        ` : `<div class="empty-state">No flashcards match this filter. Click <strong>+ AI Deck</strong> or switch filter to view all cards.</div>`}
      `;

      document.getElementById('st-fc-rating')?.addEventListener('change', (e) => { ratingFilter = e.target.value; draw(); });
      document.getElementById('st-fc-deck')?.addEventListener('change', (e) => { deckFilter = e.target.value; draw(); });
      document.getElementById('st-fc-gen')?.addEventListener('click', () => selectTool('flashcards'));
      document.getElementById('st-fc-add')?.addEventListener('click', () => {
        openModal({
          title: 'Create Flashcard',
          bodyHtml: `
            <form id="st-manual-fc">
              <div class="form-group"><label class="form-label">Deck Name</label><input class="form-control" id="smf-deck" value="General Deck" required /></div>
              <div class="form-group"><label class="form-label">Front</label><textarea class="form-textarea" id="smf-front" required></textarea></div>
              <div class="form-group"><label class="form-label">Back</label><textarea class="form-textarea" id="smf-back" required></textarea></div>
              <button type="submit" class="btn btn-primary btn-block">Save Card</button>
            </form>
          `
        });
        document.getElementById('st-manual-fc')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          await flashcardApi.create({
            deckName: document.getElementById('smf-deck').value.trim(),
            frontText: document.getElementById('smf-front').value.trim(),
            backText: document.getElementById('smf-back').value.trim()
          });
          closeModal();
          showToast('Flashcard saved!', 'success');
          draw();
        });
      });

      document.getElementById('st-fc-3d')?.addEventListener('click', (e) => e.currentTarget.classList.toggle('flipped'));
      document.getElementById('st-fc-prev')?.addEventListener('click', () => { currentIndex = (currentIndex - 1 + cards.length) % cards.length; draw(); });
      document.getElementById('st-fc-next')?.addEventListener('click', () => { currentIndex = (currentIndex + 1) % cards.length; draw(); });
      document.getElementById('st-fc-easy')?.addEventListener('click', async () => {
        await flashcardApi.review(card.id, 'easy');
        showToast('Marked as Easy.', 'success');
        currentIndex = (currentIndex + 1) % Math.max(cards.length, 1);
        draw();
      });
      document.getElementById('st-fc-diff')?.addEventListener('click', async () => {
        await flashcardApi.review(card.id, 'difficult');
        showToast('Marked as Difficult for revision.', 'info');
        currentIndex = (currentIndex + 1) % Math.max(cards.length, 1);
        draw();
      });
    }

    await draw();
  }

  // ==================== GENERATION STUDIO ====================
  async function loadStatus() {
    const badge = document.getElementById('ai-studio-badge');
    try {
      const status = await aiApi.getStatus();
      badge.className = `badge ${status.configured ? 'badge-success' : 'badge-warning'}`;
      badge.textContent = status.configured
        ? `Gemini Ready · ${status.requestsToday}/${status.dailyLimit} today`
        : 'GEMINI_API_KEY Missing in backend/.env';
    } catch {
      badge.textContent = 'Status Unavailable';
    }
  }

  async function renderDocsChecklist() {
    const { documents } = await documentApi.list({ limit: 60 });
    if (!documents.length) {
      docsChecklist.innerHTML = `<p class="text-xs text-muted" style="padding:6px 4px;">No documents uploaded yet. Click <strong>+ Quick Upload</strong> above or enter a topic prompt below.</p>`;
      return;
    }
    docsChecklist.innerHTML = documents.map((d) => `
      <label class="ai-doc-option">
        <input type="checkbox" class="ai-doc-checkbox" value="${d.id}" ${selectedDocIds.has(d.id) ? 'checked' : ''} />
        <span class="truncate" style="flex:1;">${escapeHtml(d.original_name)}</span>
        <span class="badge badge-neutral" style="font-size:0.68rem;">${escapeHtml(d.file_extension.toUpperCase())}</span>
      </label>
    `).join('');

    docsChecklist.querySelectorAll('.ai-doc-checkbox').forEach((chk) => {
      chk.addEventListener('change', () => {
        const id = Number(chk.value);
        if (chk.checked) selectedDocIds.add(id);
        else selectedDocIds.delete(id);
      });
    });
  }

  async function loadCoursesAndDocs() {
    const [{ courses }] = await Promise.all([courseApi.list(), renderDocsChecklist()]);
    courseSelect.innerHTML = `<option value="">General</option>` +
      courses.map((c) => `<option value="${c.id}" ${String(c.id) === presetCourseId ? 'selected' : ''}>${escapeHtml(c.title)}</option>`).join('');
    if (presetCourseId) {
      await loadTopicsForCourse(presetCourseId, presetTopicId);
    }
  }

  async function loadTopicsForCourse(courseId, selectedTopicId = '') {
    if (!courseId) {
      topicSelect.innerHTML = `<option value="">All Topics</option>`;
      return;
    }
    try {
      const detail = await courseApi.getDetail(Number(courseId));
      const topics = [...detail.modules.flatMap((m) => m.topics), ...detail.unassignedTopics];
      topicSelect.innerHTML = `<option value="">All Course Topics</option>` +
        topics.map((t) => `<option value="${t.id}" ${String(t.id) === String(selectedTopicId) ? 'selected' : ''}>${escapeHtml(t.title)}</option>`).join('');
    } catch {
      topicSelect.innerHTML = `<option value="">All Topics</option>`;
    }
  }

  courseSelect.addEventListener('change', () => loadTopicsForCourse(courseSelect.value));

  document.getElementById('ai-quick-upload-btn')?.addEventListener('click', () => {
    openModal({
      title: 'Quick Upload Document',
      bodyHtml: `
        <p class="text-xs text-muted" style="margin-bottom:12px;">PDF up to 100 MB · DOCX up to 25 MB · JPG/PNG up to 15 MB.</p>
        <div id="ai-modal-dropzone" class="dropzone">
          <div class="dropzone-icon">${ICONS.upload}</div>
          <p class="font-semibold text-sm">Drag &amp; drop a file here, or click to select</p>
          <input type="file" id="ai-modal-file" accept=".pdf,.jpg,.jpeg,.png,.docx" hidden />
        </div>
        <div id="ai-modal-progress" style="display:none;margin-top:12px;">
          <p id="ai-modal-label" class="text-xs font-semibold" style="margin-bottom:6px;"></p>
          <div class="progress-bar-track"><div id="ai-modal-fill" class="progress-bar-fill" style="width:0%;"></div></div>
        </div>
      `
    });
    attachDocumentUploader({
      dropzoneEl: document.getElementById('ai-modal-dropzone'),
      fileInputEl: document.getElementById('ai-modal-file'),
      progressWrapEl: document.getElementById('ai-modal-progress'),
      progressFillEl: document.getElementById('ai-modal-fill'),
      progressLabelEl: document.getElementById('ai-modal-label'),
      getExtraFields: () => ({
        courseId: courseSelect.value || '',
        topicId: topicSelect.value || '',
        documentCategory: 'notes'
      }),
      onUploaded: async (doc) => {
        if (doc?.id) selectedDocIds.add(doc.id);
        closeModal();
        await renderDocsChecklist();
      }
    });
  });

  document.getElementById('copy-output-btn')?.addEventListener('click', async () => {
    if (!latestMarkdown) return;
    try {
      await navigator.clipboard.writeText(latestMarkdown);
      showToast('Copied study material to clipboard.', 'success');
    } catch {
      showToast('Could not access clipboard.', 'warning');
    }
  });

  document.getElementById('open-extra-btn')?.addEventListener('click', () => {
    if (lastCreatedQuizId) {
      activeCategory = 'practice';
      selectedTool = 'interactive_quizzes';
      renderToolsUI();
      generatorWorkspace.style.display = 'none';
      interactivePanel.style.display = 'block';
      renderQuizzesPanel(lastCreatedQuizId);
    } else if (selectedTool === 'flashcards') {
      activeCategory = 'memorize';
      selectTool('flashcard_review');
    } else if (lastCreatedMatId) {
      window.location.href = `/pages/library.html?id=${lastCreatedMatId}`;
    }
  });

  document.getElementById('ai-generate-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('ai-generate-btn');
    const selectedDocs = Array.from(document.querySelectorAll('.ai-doc-checkbox:checked')).map((el) => Number(el.value));
    const customPrompt = document.getElementById('ai-prompt').value.trim();
    const customTitle = document.getElementById('ai-title').value.trim();

    setLoading(btn, true, 'Generating with Gemini...');
    try {
      const result = await aiApi.generate({
        toolType: selectedTool,
        title: customTitle || undefined,
        courseId: courseSelect.value ? Number(courseSelect.value) : null,
        topicId: topicSelect.value ? Number(topicSelect.value) : null,
        documentIds: selectedDocs,
        customPrompt,
        questionCount: Number(countInput.value || 5),
        cardCount: Number(countInput.value || 8),
        difficulty: document.getElementById('ai-difficulty').value
      });

      const mat = result.material;
      latestMarkdown = mat.content_markdown || '';
      lastCreatedQuizId = result.createdQuizId || null;
      lastCreatedMatId = mat.id;

      document.getElementById('output-title').textContent = mat.title;
      document.getElementById('output-meta').textContent = `${TOOL_LABELS[mat.tool_type] || mat.tool_type} · ${mat.model_used || 'Gemini'} · Saved to My Library`;
      document.getElementById('output-body').innerHTML = renderMarkdown(latestMarkdown);

      const actionsEl = document.getElementById('output-actions');
      actionsEl.style.display = 'flex';
      document.getElementById('download-pdf-link').href = materialApi.getPdfUrl(mat.id);

      const extraBtn = document.getElementById('open-extra-btn');
      extraBtn.style.display = 'inline-flex';
      if (result.createdQuizId) {
        extraBtn.textContent = 'Take Interactive Quiz →';
      } else if (result.createdFlashcardsCount) {
        extraBtn.textContent = `Review ${result.createdFlashcardsCount} Flashcards →`;
      } else {
        extraBtn.textContent = 'Open in My Library →';
      }

      const citationsEl = document.getElementById('output-citations');
      const cites = result.citations || [];
      if (cites.length) {
        citationsEl.style.display = 'flex';
        citationsEl.innerHTML = cites.map((c) => `<span class="badge badge-info">Source: ${escapeHtml(c.documentName)} (p. ${c.pages.join(', ')})</span>`).join('');
      } else {
        citationsEl.style.display = 'none';
        citationsEl.innerHTML = '';
      }

      showToast('Study material generated and saved to My Library!', 'success');
      loadStatus();
    } catch (err) {
      showToast(err.message, 'error', 5500);
    } finally {
      setLoading(btn, false);
    }
  });

  selectTool(selectedTool);
  if (presetQuizId) {
    renderQuizzesPanel(Number(presetQuizId));
  }
  await Promise.all([loadStatus(), loadCoursesAndDocs()]);
})();
