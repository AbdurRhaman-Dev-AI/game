/**
 * Notification.js — Polished toast notification system for micro-interactions
 */

export default class NotificationManager {
  constructor() {
    this.container = null;
  }

  init() {
    if (this.container) return;
    this.container = document.createElement('div');
    this.container.id = 'notification-container';
    this.container.style.cssText = `
      position: fixed;
      bottom: 24px;
      right: 24px;
      display: flex;
      flex-direction: column-reverse;
      gap: 10px;
      z-index: 9999;
      pointer-events: none;
    `;
    document.body.appendChild(this.container);
  }

  /**
   * @param {string} message
   * @param {'info'|'success'|'warning'|'error'|'achievement'} type
   * @param {number} duration
   */
  show(message, type = 'info', duration = 3000) {
    if (!this.container) this.init();

    const styles = {
      info: {
        border: 'rgba(168, 85, 247, 0.4)',
        bg: '#171720',
        icon: '◈',
        color: '#A855F7',
        glow: 'rgba(168, 85, 247, 0.15)'
      },
      success: {
        border: 'rgba(74, 222, 128, 0.4)',
        bg: '#171720',
        icon: '✓',
        color: '#4ADE80',
        glow: 'rgba(74, 222, 128, 0.15)'
      },
      warning: {
        border: 'rgba(251, 191, 36, 0.4)',
        bg: '#171720',
        icon: '⚠',
        color: '#FBBF24',
        glow: 'rgba(251, 191, 36, 0.15)'
      },
      error: {
        border: 'rgba(239, 68, 68, 0.4)',
        bg: '#171720',
        icon: '✕',
        color: '#EF4444',
        glow: 'rgba(239, 68, 68, 0.15)'
      },
      achievement: {
        border: 'rgba(245, 158, 11, 0.5)',
        bg: '#20202B',
        icon: '🏆',
        color: '#F59E0B',
        glow: 'rgba(245, 158, 11, 0.2)'
      }
    };

    const s = styles[type] || styles.info;

    const el = document.createElement('div');
    el.className = 'game-notification';
    el.style.cssText = `
      display: flex;
      align-items: center;
      gap: 12px;
      background: ${s.bg};
      border: 1px solid ${s.border};
      border-radius: var(--radius-md, 6px);
      padding: 12px 18px;
      font-family: var(--font-ui, 'Inter', sans-serif);
      font-size: var(--text-sm, 0.8125rem);
      font-weight: 500;
      color: #F5F3F7;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.6), 0 0 15px ${s.glow};
      max-width: 340px;
      transform: translateX(120%);
      opacity: 0;
      transition: all 300ms cubic-bezier(0.16, 1, 0.3, 1);
      pointer-events: auto;
    `;

    el.innerHTML = `
      <span style="color:${s.color}; font-size: 1.1rem; flex-shrink: 0;">${s.icon}</span>
      <span style="line-height: 1.4;">${message}</span>
    `;

    this.container.appendChild(el);

    // Slide in
    requestAnimationFrame(() => {
      el.style.transform = 'translateX(0)';
      el.style.opacity = '1';
    });

    // Slide out and destroy
    setTimeout(() => {
      el.style.transform = 'translateX(120%)';
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 350);
    }, duration);
  }
}

export const notifications = new NotificationManager();
