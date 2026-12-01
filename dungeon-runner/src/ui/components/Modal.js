/**
 * Modal.js — Reusable dark fantasy confirmation dialogs
 */

export function createModal({
  title,
  message,
  confirmText = 'CONFIRM',
  cancelText = 'CANCEL',
  onConfirm,
  onCancel,
  isDanger = false
}) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.style.cssText = `
    position: fixed;
    inset: 0;
    background: rgba(9, 9, 13, 0.85);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 9000;
    opacity: 0;
    transition: opacity 200ms ease;
  `;

  overlay.innerHTML = `
    <div class="panel modal-box" style="
      background: var(--color-bg-panel, #171720);
      border: 1px solid var(--color-border, #302C3A);
      border-radius: var(--radius-lg, 10px);
      padding: var(--space-8, 32px);
      max-width: 420px;
      width: 90%;
      text-align: center;
      box-shadow: 0 10px 40px rgba(0,0,0,0.8);
      transform: scale(0.95);
      transition: transform 200ms cubic-bezier(0.16, 1, 0.3, 1);
    ">
      <div style="width: 32px; height: 2px; background: ${isDanger ? 'var(--color-accent-crimson, #B91C1C)' : 'var(--color-accent-purple, #A855F7)'}; margin: 0 auto 16px;"></div>
      <h3 style="
        font-family: var(--font-heading, 'Cinzel', serif);
        font-size: var(--text-xl, 1.25rem);
        color: var(--color-text-primary, #F5F3F7);
        margin-bottom: 12px;
        letter-spacing: 0.05em;
      ">${title}</h3>
      <p style="
        font-family: var(--font-ui, 'Inter', sans-serif);
        font-size: var(--text-sm, 0.875rem);
        color: var(--color-text-secondary, #A5A1AE);
        margin-bottom: 28px;
        line-height: 1.6;
      ">${message}</p>
      <div style="display: flex; gap: 12px; justify-content: center;">
        <button class="btn btn-secondary" id="modal-cancel-btn" style="min-width: 120px;">
          ${cancelText}
        </button>
        <button class="btn ${isDanger ? 'btn-danger' : 'btn-primary'}" id="modal-confirm-btn" style="min-width: 120px;">
          ${confirmText}
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  // Animate in
  requestAnimationFrame(() => {
    overlay.style.opacity = '1';
    const box = overlay.querySelector('.modal-box');
    if (box) box.style.transform = 'scale(1)';
  });

  const close = () => {
    overlay.style.opacity = '0';
    const box = overlay.querySelector('.modal-box');
    if (box) box.style.transform = 'scale(0.95)';
    setTimeout(() => overlay.remove(), 200);
  };

  overlay.querySelector('#modal-cancel-btn').onclick = () => {
    close();
    onCancel?.();
  };

  overlay.querySelector('#modal-confirm-btn').onclick = () => {
    close();
    onConfirm?.();
  };

  overlay.onclick = (e) => {
    if (e.target === overlay) {
      close();
      onCancel?.();
    }
  };

  return overlay;
}
