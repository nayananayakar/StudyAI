export function showToast(message, type = 'info', duration = 3800) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span></span><button type="button" class="btn btn-ghost btn-sm" style="color:#fff;padding:2px 6px;">✕</button>`;
  toast.querySelector('span').textContent = message;
  toast.querySelector('button').addEventListener('click', () => toast.remove());

  container.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, duration);
}
