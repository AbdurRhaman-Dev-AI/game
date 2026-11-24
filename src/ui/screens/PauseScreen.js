/**
 * PauseScreen.js — Dark fantasy pause menu overlay with confirmation modals
 */

import EventBus from '../../core/EventBus.js';
import GameState from '../../core/GameState.js';
import { createModal } from '../components/Modal.js';

export default class PauseScreen {
  constructor(uiManager) {
    this.el = document.getElementById('screen-pause');
    this.uiManager = uiManager;
  }

  init() {
    this.el.innerHTML = `
      <div class="panel" style="
        text-align: center; min-width: 300px; max-width: 380px; width: 90%;
        background: rgba(23, 23, 32, 0.95); backdrop-filter: blur(10px);
        border: 1px solid var(--color-border); border-radius: var(--radius-lg);
        padding: var(--space-8) var(--space-6);
        box-shadow: 0 10px 40px rgba(0, 0, 0, 0.8), 0 0 30px rgba(168, 85, 247, 0.1);
      ">
        <div style="width: 36px; height: 2px; background: var(--color-accent-purple); margin: 0 auto 16px;"></div>

        <h2 style="
          font-family: var(--font-heading); font-size: var(--text-2xl);
          color: var(--color-text-primary); letter-spacing: 0.1em; margin-bottom: 6px;
        ">
          PAUSED
        </h2>

        <p style="
          color: var(--color-text-muted); font-size: var(--text-xs);
          text-transform: uppercase; letter-spacing: 0.15em; margin-bottom: var(--space-6);
        ">
          The shadows hold their breath
        </p>

        <!-- Current run snapshot -->
        <div style="
          display: flex; justify-content: space-around;
          background: var(--color-bg-elevated); border: 1px solid var(--color-border);
          border-radius: var(--radius-md); padding: 10px; margin-bottom: var(--space-6);
        ">
          <div>
            <div style="font-size: 0.65rem; color: var(--color-text-muted); text-transform: uppercase;">Distance</div>
            <div id="pause-dist" style="font-family: var(--font-heading); font-weight: 700; color: #F5F3F7; font-size: var(--text-md);">0m</div>
          </div>
          <div style="width: 1px; background: var(--color-border);"></div>
          <div>
            <div style="font-size: 0.65rem; color: var(--color-text-muted); text-transform: uppercase;">Soul Coins</div>
            <div id="pause-coins" style="font-weight: 700; color: var(--color-gold); font-size: var(--text-md);">0</div>
          </div>
        </div>

        <div style="display: flex; flex-direction: column; gap: var(--space-3);">
          <button class="btn btn-primary" id="pause-resume" style="width: 100%; padding: 12px;">
            ▶ &nbsp;RESUME RUN
          </button>
          
          <button class="btn btn-secondary" id="pause-restart" style="width: 100%; padding: 12px;">
            ↻ &nbsp;RESTART RUN
          </button>

          <button class="btn btn-secondary" id="pause-settings" style="width: 100%; padding: 12px;">
            ⚙ &nbsp;SETTINGS
          </button>

          <div class="divider" style="margin: 6px 0;"></div>

          <button class="btn btn-ghost" id="pause-quit" style="width: 100%; padding: 10px; color: var(--color-accent-crimson-light);">
            ✖ &nbsp;QUIT TO MAIN MENU
          </button>
        </div>
      </div>
    `;

    // Resume
    this.el.querySelector('#pause-resume')?.addEventListener('click', () => {
      EventBus.emit('ui:resume');
    });

    // Restart with confirmation
    this.el.querySelector('#pause-restart')?.addEventListener('click', () => {
      createModal({
        title: 'RESTART RUN?',
        message: 'Current run progress and unbanked score will be reset. Are you sure you want to start over?',
        confirmText: 'RESTART',
        cancelText: 'CANCEL',
        isDanger: true,
        onConfirm: () => {
          EventBus.emit('game:restart');
        }
      });
    });

    // Settings
    this.el.querySelector('#pause-settings')?.addEventListener('click', () => {
      EventBus.emit('ui:showSettings');
    });

    // Quit with confirmation
    this.el.querySelector('#pause-quit')?.addEventListener('click', () => {
      createModal({
        title: 'ABANDON EXPEDITION?',
        message: 'Returning to the main menu will terminate your active run.',
        confirmText: 'QUIT TO MENU',
        cancelText: 'CONTINUE',
        isDanger: true,
        onConfirm: () => {
          EventBus.emit('ui:quitToMenu');
        }
      });
    });
  }

  show() {
    this.el.classList.add('active');
    const distEl = this.el.querySelector('#pause-dist');
    const coinsEl = this.el.querySelector('#pause-coins');
    if (distEl) distEl.textContent = `${Math.floor(GameState.run.distance)}m`;
    if (coinsEl) coinsEl.textContent = GameState.run.coinsCollected;
  }

  hide() {
    this.el.classList.remove('active');
  }
}
