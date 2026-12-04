import { initAppShell } from '../components/sidebar.js';
import { openModal, closeModal, confirmAction } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { flashcardApi } from '../api/flashcardApi.js';
import { courseApi } from '../api/courseApi.js';
import { documentApi } from '../api/documentApi.js';
import { escapeHtml, setLoading } from '../utils/dom.js';
import { ICONS } from '../utils/icons.js';

(async function initFlashcardsPage() {
  const user = await initAppShell({ activeNav: 'ai-tools', pageTitle: 'AI Study Studio · Flashcards' });
  if (!user) return;

  const ratingFilter = document.getElementById('fc-filter-rating');
  const deckFilter = document.getElementById('fc-filter-deck');
  const statsPills = document.getElementById('fc-stats-pills');
  const playerEl = document.getElementById('flashcard-player');
  const listEl = document.getElementById('flashcard-list');

  let cards = [];
  let currentIndex = 0;

  async function loadCards() {
    const res = await flashcardApi.list({
      difficulty: ratingFilter.value,
      deckName: deckFilter.value
    });
    cards = res.flashcards || [];

    const decks = Array.from(new Set(cards.map((c) => c.deck_name).filter(Boolean)));
    const prevDeck = deckFilter.value;
    deckFilter.innerHTML = `<option value="">All Decks</option>` +
      decks.map((d) => `<option value="${escapeHtml(d)}" ${d === prevDeck ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('');

    if (statsPills) {
      const easyCount = cards.filter((c) => c.difficulty_rating === 'easy').length;
      const diffCount = cards.filter((c) => c.difficulty_rating === 'difficult').length;
      const newCount = cards.filter((c) => c.difficulty_rating === 'new').length;
      statsPills.innerHTML = `
        <span class="badge badge-neutral">${cards.length} Cards</span>
        <span class="badge badge-success">${easyCount} Easy</span>
        <span class="badge badge-warning">${diffCount} Difficult</span>
        <span class="badge badge-info">${newCount} New</span>
      `;
    }

    if (currentIndex >= cards.length) currentIndex = 0;
    renderPlayer();
    renderGrid();
  }

  function renderPlayer() {
    if (!cards.length) {
      playerEl.innerHTML = `<div class="empty-state">No flashcards match this filter. Create a card or generate an AI deck to start revising!</div>`;
      return;
    }

    const card = cards[currentIndex];
    const pct = Math.round(((currentIndex + 1) / cards.length) * 100);
    playerEl.innerHTML = `
      <div class="row-between" style="margin-bottom:10px;">
        <span class="badge badge-primary">${escapeHtml(card.deck_name)}</span>
        <span class="text-xs text-muted tabular-nums">Card ${currentIndex + 1} of ${cards.length} · Status: <strong>${escapeHtml(card.difficulty_rating)}</strong></span>
      </div>
      <div class="progress-bar-track" style="height:5px;margin-bottom:18px;">
        <div class="progress-bar-fill" style="width:${pct}%;"></div>
      </div>
      <div class="flashcard-stage">
        <div class="flashcard-3d" id="active-flashcard-3d">
          <div class="flashcard-face front">
            <span class="badge badge-neutral">FRONT · Click to flip</span>
            <h3>${escapeHtml(card.front_text)}</h3>
            ${card.hint_text ? `<p class="text-xs text-muted">Hint: ${escapeHtml(card.hint_text)}</p>` : ''}
          </div>
          <div class="flashcard-face back">
            <span class="badge badge-info">ANSWER</span>
            <p style="font-size:1.06rem;color:var(--text-primary);font-weight:500;line-height:1.6;">${escapeHtml(card.back_text)}</p>
            ${card.source_citation ? `<p class="text-xs text-muted">Source: ${escapeHtml(card.source_citation)}</p>` : ''}
          </div>
        </div>
      </div>
      <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
        <button type="button" id="fc-prev" class="btn btn-secondary btn-sm">← Previous</button>
        <button type="button" id="fc-mark-diff" class="btn btn-danger btn-sm">Difficult · Revise Later</button>
        <button type="button" id="fc-mark-easy" class="btn btn-success btn-sm">Easy · Got It</button>
        <button type="button" id="fc-next" class="btn btn-secondary btn-sm">Next →</button>
      </div>
      <p class="flashcard-kbd-hint">Shortcuts: Space to flip · ← / → to navigate</p>
    `;

    document.getElementById('active-flashcard-3d')?.addEventListener('click', (e) => {
      e.currentTarget.classList.toggle('flipped');
    });

    document.getElementById('fc-prev')?.addEventListener('click', () => {
      currentIndex = (currentIndex - 1 + cards.length) % cards.length;
      renderPlayer();
    });

    document.getElementById('fc-next')?.addEventListener('click', () => {
      currentIndex = (currentIndex + 1) % cards.length;
      renderPlayer();
    });

    document.getElementById('fc-mark-easy')?.addEventListener('click', () => rateCard(card.id, 'easy'));
    document.getElementById('fc-mark-diff')?.addEventListener('click', () => rateCard(card.id, 'difficult'));
  }

  document.addEventListener('keydown', (e) => {
    if (!cards.length || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if (e.code === 'Space') {
      e.preventDefault();
      document.getElementById('active-flashcard-3d')?.classList.toggle('flipped');
    } else if (e.code === 'ArrowRight') {
      currentIndex = (currentIndex + 1) % cards.length;
      renderPlayer();
    } else if (e.code === 'ArrowLeft') {
      currentIndex = (currentIndex - 1 + cards.length) % cards.length;
      renderPlayer();
    }
  });

  async function rateCard(id, rating) {
    await flashcardApi.review(id, rating);
    showToast(`Marked as ${rating}.`, 'success');
    currentIndex = (currentIndex + 1) % Math.max(cards.length, 1);
    loadCards();
  }

  function renderGrid() {
    if (!cards.length) {
      listEl.innerHTML = '';
      return;
    }
    listEl.innerHTML = cards.map((c, idx) => `
      <article class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
        <div>
          <div class="row-between" style="margin-bottom:8px;">
            <span class="badge ${c.difficulty_rating === 'easy' ? 'badge-success' : c.difficulty_rating === 'difficult' ? 'badge-warning' : 'badge-neutral'}">${escapeHtml(c.difficulty_rating)}</span>
            <button type="button" class="btn btn-ghost-danger btn-sm del-fc-btn" data-id="${c.id}" title="Delete card">${ICONS.trash}</button>
          </div>
          <h4 class="text-sm">${escapeHtml(c.front_text)}</h4>
          <p class="text-xs text-muted" style="margin-top:6px;line-height:1.5;">${escapeHtml(c.back_text)}</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm study-fc-btn" data-idx="${idx}">Focus Card</button>
      </article>
    `).join('');

    listEl.querySelectorAll('.study-fc-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentIndex = Number(btn.dataset.idx);
        renderPlayer();
        playerEl.scrollIntoView({ behavior: 'smooth' });
      });
    });

    listEl.querySelectorAll('.del-fc-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await confirmAction({
          title: 'Delete Flashcard',
          message: 'Remove this flashcard from your deck?',
          confirmLabel: 'Delete'
        });
        if (!ok) return;
        await flashcardApi.remove(Number(btn.dataset.id));
        showToast('Flashcard deleted.', 'success');
        loadCards();
      });
    });
  }

  document.getElementById('create-card-btn')?.addEventListener('click', () => {
    openModal({
      title: 'Create Flashcard',
      bodyHtml: `
        <form id="manual-fc-form">
          <div class="form-group">
            <label class="form-label" for="fc-deck">Deck Name</label>
            <input class="form-control" id="fc-deck" value="General Deck" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="fc-front">Front (Question / Term)</label>
            <textarea class="form-textarea" id="fc-front" required></textarea>
          </div>
          <div class="form-group">
            <label class="form-label" for="fc-back">Back (Answer / Definition)</label>
            <textarea class="form-textarea" id="fc-back" required></textarea>
          </div>
          <div class="form-group">
            <label class="form-label" for="fc-hint">Hint (Optional)</label>
            <input class="form-control" id="fc-hint" />
          </div>
          <button type="submit" class="btn btn-primary btn-block">Save Flashcard</button>
        </form>
      `
    });
    document.getElementById('manual-fc-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await flashcardApi.create({
        deckName: document.getElementById('fc-deck').value.trim(),
        frontText: document.getElementById('fc-front').value.trim(),
        backText: document.getElementById('fc-back').value.trim(),
        hintText: document.getElementById('fc-hint').value.trim() || null
      });
      closeModal();
      showToast('Flashcard saved!', 'success');
      loadCards();
    });
  });

  document.getElementById('generate-cards-btn')?.addEventListener('click', async () => {
    const [{ courses }, { documents }] = await Promise.all([courseApi.list(), documentApi.list({ limit: 30 })]);
    openModal({
      title: 'Generate Flashcards with Gemini AI',
      bodyHtml: `
        <form id="gen-fc-form">
          <div class="form-group">
            <label class="form-label" for="gfc-deck">Deck Name</label>
            <input class="form-control" id="gfc-deck" placeholder="e.g. Thermodynamics Formulas" />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="gfc-course">Course (Optional)</label>
              <select class="form-select" id="gfc-course"><option value="">None</option>${courses.map((c) => `<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('')}</select>
            </div>
            <div class="form-group">
              <label class="form-label" for="gfc-count">Card Count</label>
              <input class="form-control" type="number" id="gfc-count" min="2" max="25" value="8" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="gfc-doc">Source Document (Optional)</label>
            <select class="form-select" id="gfc-doc"><option value="">Use prompt below</option>${documents.map((d) => `<option value="${d.id}">${escapeHtml(d.original_name)}</option>`).join('')}</select>
          </div>
          <div class="form-group">
            <label class="form-label" for="gfc-prompt">Topic / Instructions</label>
            <textarea class="form-textarea" id="gfc-prompt" placeholder="Enter topic or key concepts for flashcards..."></textarea>
          </div>
          <button type="submit" id="gfc-submit" class="btn btn-primary btn-block">Generate Flashcards</button>
        </form>
      `
    });
    document.getElementById('gen-fc-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('gfc-submit');
      setLoading(btn, true, 'Generating...');
      try {
        const docId = document.getElementById('gfc-doc').value;
        const courseVal = document.getElementById('gfc-course').value;
        await flashcardApi.generate({
          deckName: document.getElementById('gfc-deck').value.trim() || undefined,
          courseId: courseVal ? Number(courseVal) : null,
          documentIds: docId ? [Number(docId)] : [],
          cardCount: Number(document.getElementById('gfc-count').value),
          customPrompt: document.getElementById('gfc-prompt').value.trim()
        });
        closeModal();
        showToast('Flashcards generated!', 'success');
        loadCards();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setLoading(btn, false);
      }
    });
  });

  ratingFilter.addEventListener('change', loadCards);
  deckFilter.addEventListener('change', loadCards);
  await loadCards();
})();
