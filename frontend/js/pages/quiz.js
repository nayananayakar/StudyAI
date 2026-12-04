import { initAppShell } from '../components/sidebar.js';
import { openModal, closeModal, confirmAction } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { quizApi } from '../api/quizApi.js';
import { courseApi } from '../api/courseApi.js';
import { documentApi } from '../api/documentApi.js';
import { escapeHtml, setLoading } from '../utils/dom.js';
import { formatDate } from '../utils/format.js';
import { ICONS } from '../utils/icons.js';

(async function initQuizPage() {
  const user = await initAppShell({ activeNav: 'ai-tools', pageTitle: 'AI Study Studio · Quizzes' });
  if (!user) return;

  const quizzesListEl = document.getElementById('quizzes-list');
  const attemptsListEl = document.getElementById('attempts-list');
  const stageEl = document.getElementById('active-quiz-stage');
  let quizStartTime = Date.now();
  let timerInterval = null;

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function formatTimer(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  async function loadQuizzesAndAttempts() {
    const [{ quizzes }, { attempts }] = await Promise.all([
      quizApi.list(),
      quizApi.listAttempts()
    ]);

    if (!quizzes.length) {
      quizzesListEl.innerHTML = `<div class="empty-state">No quizzes yet. Click <strong>+ Generate AI Quiz</strong> to create one from your notes!</div>`;
    } else {
      quizzesListEl.innerHTML = quizzes.map((q) => `
        <div class="row-between" style="padding:12px 14px;border:1px solid var(--border-color);border-radius:12px;">
          <div style="min-width:0;">
            <div class="font-semibold text-sm truncate">${escapeHtml(q.title)}</div>
            <div class="text-xs text-muted" style="margin-top:2px;">
              ${q.question_count} Qs · ${escapeHtml(q.difficulty)} · Best: <strong>${q.best_score !== null ? `${q.best_score}%` : '—'}</strong>
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0;">
            <button type="button" class="btn btn-primary btn-sm start-quiz-btn" data-id="${q.id}">Start</button>
            <button type="button" class="btn btn-ghost-danger btn-sm del-quiz-btn" data-id="${q.id}" title="Delete quiz">${ICONS.trash}</button>
          </div>
        </div>
      `).join('');

      quizzesListEl.querySelectorAll('.start-quiz-btn').forEach((btn) => {
        btn.addEventListener('click', () => startQuiz(Number(btn.dataset.id)));
      });
      quizzesListEl.querySelectorAll('.del-quiz-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const ok = await confirmAction({
            title: 'Delete Quiz',
            message: 'Delete this quiz and its saved questions?',
            confirmLabel: 'Delete'
          });
          if (!ok) return;
          await quizApi.remove(Number(btn.dataset.id));
          showToast('Quiz deleted.', 'success');
          loadQuizzesAndAttempts();
        });
      });
    }

    if (!attempts.length) {
      attemptsListEl.innerHTML = `<div class="empty-state">No completed quiz attempts yet.</div>`;
    } else {
      attemptsListEl.innerHTML = attempts.slice(0, 8).map((a) => `
        <div class="row-between" style="padding:11px 14px;border:1px solid var(--border-color);border-radius:12px;">
          <div style="min-width:0;">
            <div class="font-semibold text-sm truncate">${escapeHtml(a.quiz_title)}</div>
            <div class="text-xs text-muted" style="margin-top:2px;">${a.correct_answers}/${a.total_questions} correct · ${formatDate(a.completed_at)}</div>
          </div>
          <span class="badge ${Number(a.score_percentage) >= 60 ? 'badge-success' : 'badge-danger'} tabular-nums">${a.score_percentage}%</span>
        </div>
      `).join('');
    }
  }

  async function startQuiz(quizId) {
    try {
      stopTimer();
      const { quiz } = await quizApi.get(quizId);
      quizStartTime = Date.now();
      stageEl.style.display = 'block';

      stageEl.innerHTML = `
        <div class="card-header" style="padding-bottom:14px;border-bottom:1px solid var(--border-color);">
          <div>
            <h2>${escapeHtml(quiz.title)}</h2>
            <p class="text-xs text-muted" style="margin-top:3px;">${quiz.questions.length} Questions · ${escapeHtml(quiz.difficulty.toUpperCase())} Difficulty</p>
          </div>
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="badge badge-info tabular-nums" id="quiz-timer-badge">00:00</span>
            <span class="badge badge-neutral tabular-nums" id="quiz-answered-badge">0/${quiz.questions.length} answered</span>
            <button type="button" class="btn btn-secondary btn-sm" id="close-quiz-stage">Exit</button>
          </div>
        </div>
        <div class="progress-bar-track" style="margin-bottom:18px;height:6px;">
          <div id="quiz-progress-fill" class="progress-bar-fill" style="width:0%;"></div>
        </div>
        <form id="quiz-submit-form" class="stack">
          ${quiz.questions.map((q, idx) => `
            <div class="quiz-question-card" data-qid="${q.id}">
              <div class="font-semibold text-sm" style="margin-bottom:6px;">${idx + 1}. ${escapeHtml(q.question_text)}</div>
              ${q.options.map((opt, optIdx) => `
                <label class="quiz-option">
                  <input type="radio" name="q_${q.id}" value="${optIdx}" required />
                  <span class="text-sm">${escapeHtml(opt)}</span>
                </label>
              `).join('')}
            </div>
          `).join('')}
          <button type="submit" id="submit-quiz-btn" class="btn btn-primary btn-lg">Submit Quiz Answers</button>
        </form>
      `;

      timerInterval = setInterval(() => {
        const el = document.getElementById('quiz-timer-badge');
        if (!el) {
          stopTimer();
          return;
        }
        const elapsed = Math.floor((Date.now() - quizStartTime) / 1000);
        el.textContent = formatTimer(elapsed);
      }, 1000);

      const updateProgress = () => {
        const answered = quiz.questions.filter((q) => stageEl.querySelector(`input[name="q_${q.id}"]:checked`)).length;
        const pct = Math.round((answered / Math.max(quiz.questions.length, 1)) * 100);
        const badge = document.getElementById('quiz-answered-badge');
        const fill = document.getElementById('quiz-progress-fill');
        if (badge) badge.textContent = `${answered}/${quiz.questions.length} answered`;
        if (fill) fill.style.width = `${pct}%`;
      };

      stageEl.querySelectorAll('input[type="radio"]').forEach((r) => {
        r.addEventListener('change', updateProgress);
      });

      stageEl.scrollIntoView({ behavior: 'smooth' });
      document.getElementById('close-quiz-stage')?.addEventListener('click', () => {
        stopTimer();
        stageEl.style.display = 'none';
      });

      document.getElementById('quiz-submit-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        stopTimer();
        const answers = quiz.questions.map((q) => {
          const checked = stageEl.querySelector(`input[name="q_${q.id}"]:checked`);
          return {
            questionId: q.id,
            selectedOptionIndex: checked ? Number(checked.value) : 0
          };
        });
        const durationSeconds = Math.max(Math.round((Date.now() - quizStartTime) / 1000), 1);
        const btn = document.getElementById('submit-quiz-btn');
        setLoading(btn, true, 'Grading...');

        try {
          const res = await quizApi.submitAttempt(quizId, { answers, durationSeconds });
          renderQuizResult(quiz.title, res.summary, durationSeconds);
          loadQuizzesAndAttempts();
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

  function renderQuizResult(title, summary, durationSeconds = 0) {
    stageEl.innerHTML = `
      <div class="card-header" style="padding-bottom:14px;border-bottom:1px solid var(--border-color);">
        <div>
          <h2>Results: ${escapeHtml(title)}</h2>
          <p class="text-sm" style="margin-top:4px;">
            Score: <strong class="tabular-nums">${summary.correctAnswers}/${summary.totalQuestions} (${summary.scorePercentage}%)</strong>
            ${durationSeconds ? ` · Time: <span class="tabular-nums">${formatTimer(durationSeconds)}</span>` : ''}
          </p>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <span class="badge ${summary.scorePercentage >= 60 ? 'badge-success' : 'badge-warning'}">
            ${summary.scorePercentage >= 60 ? 'Passed' : 'Needs Revision'}
          </span>
          <button type="button" class="btn btn-secondary btn-sm" id="close-result-stage">Close</button>
        </div>
      </div>
      ${summary.weakTopics.length ? `
        <div class="row-between" style="margin-bottom:18px;padding:14px 16px;background:var(--warning-bg);border-radius:12px;flex-wrap:wrap;">
          <div>
            <strong class="text-sm">Weak Topics Detected:</strong>
            <span class="text-sm">${summary.weakTopics.map((w) => escapeHtml(w.label)).join(', ')}</span>
          </div>
          <a href="/pages/ai-tools.html?tool=revision_notes" class="btn btn-primary btn-sm">Revise in AI Studio →</a>
        </div>
      ` : ''}
      <div class="stack">
        ${summary.detailedResults.map((r, idx) => `
          <div class="quiz-result-item ${r.isCorrect ? 'is-correct' : 'is-wrong'}">
            <div class="row-between" style="margin-bottom:8px;">
              <strong class="text-sm">${idx + 1}. ${escapeHtml(r.questionText)}</strong>
              <span class="badge ${r.isCorrect ? 'badge-success' : 'badge-danger'}">${r.isCorrect ? 'Correct' : 'Incorrect'}</span>
            </div>
            <p class="text-xs">Your Answer: <strong>${r.selectedOptionIndex !== null ? escapeHtml(r.options[r.selectedOptionIndex]) : 'None'}</strong> · Correct Answer: <strong>${escapeHtml(r.options[r.correctOptionIndex])}</strong></p>
            <p class="text-sm" style="margin-top:6px;">${escapeHtml(r.explanation || '')} ${r.sourceCitation ? `<em>[${escapeHtml(r.sourceCitation)}]</em>` : ''}</p>
          </div>
        `).join('')}
      </div>
    `;
    document.getElementById('close-result-stage')?.addEventListener('click', () => {
      stageEl.style.display = 'none';
    });
  }

  document.getElementById('new-quiz-btn')?.addEventListener('click', async () => {
    const [{ courses }, { documents }] = await Promise.all([courseApi.list(), documentApi.list({ limit: 30 })]);
    openModal({
      title: 'Generate AI Quiz',
      bodyHtml: `
        <form id="gen-quiz-form">
          <div class="form-group">
            <label class="form-label" for="qz-course">Course (Optional)</label>
            <select class="form-select" id="qz-course"><option value="">None</option>${courses.map((c) => `<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('')}</select>
          </div>
          <div class="form-group">
            <label class="form-label" for="qz-doc">Source Document (Optional)</label>
            <select class="form-select" id="qz-doc"><option value="">Use prompt below</option>${documents.map((d) => `<option value="${d.id}">${escapeHtml(d.original_name)}</option>`).join('')}</select>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="qz-count">Questions</label>
              <input class="form-control" type="number" id="qz-count" min="1" max="20" value="5" />
            </div>
            <div class="form-group">
              <label class="form-label" for="qz-diff">Difficulty</label>
              <select class="form-select" id="qz-diff"><option value="easy">Easy</option><option value="medium" selected>Medium</option><option value="hard">Hard</option></select>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="qz-prompt">Topic / Instructions</label>
            <textarea class="form-textarea" id="qz-prompt" placeholder="e.g. Test me on Operating System deadlocks and Banker's algorithm"></textarea>
          </div>
          <button type="submit" id="qz-submit" class="btn btn-primary btn-block">Generate Quiz</button>
        </form>
      `
    });

    document.getElementById('gen-quiz-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('qz-submit');
      setLoading(btn, true, 'Generating...');
      try {
        const docId = document.getElementById('qz-doc').value;
        const courseVal = document.getElementById('qz-course').value;
        const { quiz } = await quizApi.generate({
          courseId: courseVal ? Number(courseVal) : null,
          documentIds: docId ? [Number(docId)] : [],
          questionCount: Number(document.getElementById('qz-count').value),
          difficulty: document.getElementById('qz-diff').value,
          customPrompt: document.getElementById('qz-prompt').value.trim()
        });
        closeModal();
        showToast('Quiz generated!', 'success');
        await loadQuizzesAndAttempts();
        startQuiz(quiz.id);
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setLoading(btn, false);
      }
    });
  });

  await loadQuizzesAndAttempts();
  const presetQuizId = new URLSearchParams(window.location.search).get('quizId');
  if (presetQuizId) startQuiz(Number(presetQuizId));
})();
