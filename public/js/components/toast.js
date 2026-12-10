import { escapeHtml } from '../utils.js';

export function showToast(message, type = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  root.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 4200);
}

export function openModal({ title, bodyHtml, onMount }) {
  const backdrop = document.getElementById('modal-root');
  if (!backdrop) return;

  backdrop.innerHTML = `
    <div class="modal-panel" role="document">
      <div class="row-between" style="margin-bottom: 14px;">
        <h2 id="modal-title" style="margin:0;">${escapeHtml(title)}</h2>
        <button type="button" class="btn btn-ghost btn-sm" id="modal-close-btn" aria-label="Close dialog">✕</button>
      </div>
      <div id="modal-body">${bodyHtml}</div>
    </div>
  `;
  backdrop.classList.remove('hidden');

  const close = () => closeModal();
  document.getElementById('modal-close-btn')?.addEventListener('click', close);
  backdrop.addEventListener(
    'click',
    (e) => {
      if (e.target === backdrop) close();
    },
    { once: true }
  );

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      close();
      document.removeEventListener('keydown', onKeyDown);
    }
  };
  document.addEventListener('keydown', onKeyDown);

  if (typeof onMount === 'function') {
    onMount(backdrop);
  }
}

export function closeModal() {
  const backdrop = document.getElementById('modal-root');
  if (!backdrop) return;
  backdrop.classList.add('hidden');
  backdrop.innerHTML = '';
}
