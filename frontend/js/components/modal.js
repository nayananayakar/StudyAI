let escHandlerBound = false;

export function openModal({ title, bodyHtml, footerHtml = '', size = 'md' }) {
  let backdrop = document.getElementById('app-modal-backdrop');
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.id = 'app-modal-backdrop';
    backdrop.className = 'modal-backdrop';
    document.body.appendChild(backdrop);
  }

  if (!escHandlerBound) {
    escHandlerBound = true;
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const el = document.getElementById('app-modal-backdrop');
        if (el && !el.classList.contains('hidden')) {
          closeModal();
        }
      }
    });
  }

  backdrop.classList.remove('hidden');
  backdrop.innerHTML = `
    <div class="modal-dialog ${size === 'lg' ? 'modal-lg' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="modal-header">
        <h3 id="modal-title">${title}</h3>
        <button type="button" class="btn btn-ghost btn-sm" id="modal-close-x" aria-label="Close modal">✕</button>
      </div>
      <div class="modal-body" id="modal-body-content">${bodyHtml}</div>
      ${footerHtml ? `<div class="modal-footer" id="modal-footer-content">${footerHtml}</div>` : ''}
    </div>
  `;

  backdrop.querySelector('#modal-close-x')?.addEventListener('click', closeModal);
  backdrop.onclick = (e) => {
    if (e.target === backdrop) closeModal();
  };

  return backdrop;
}

export function closeModal() {
  const backdrop = document.getElementById('app-modal-backdrop');
  if (backdrop) {
    backdrop.classList.add('hidden');
    backdrop.innerHTML = '';
  }
}

export function confirmAction({
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmLabel = 'Confirm',
  danger = true
}) {
  return new Promise((resolve) => {
    let resolved = false;
    const finish = (val) => {
      if (resolved) return;
      resolved = true;
      closeModal();
      resolve(val);
    };

    const backdrop = openModal({
      title,
      bodyHtml: `<p class="text-sm" style="line-height:1.6;">${message}</p>`,
      footerHtml: `
        <button type="button" class="btn btn-secondary btn-sm" id="confirm-cancel-btn">Cancel</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-sm" id="confirm-ok-btn">${confirmLabel}</button>
      `
    });

    backdrop.querySelector('#confirm-cancel-btn')?.addEventListener('click', () => finish(false));
    backdrop.querySelector('#modal-close-x')?.addEventListener('click', () => finish(false));
    backdrop.querySelector('#confirm-ok-btn')?.addEventListener('click', () => finish(true));
    backdrop.onclick = (e) => {
      if (e.target === backdrop) finish(false);
    };
  });
}
