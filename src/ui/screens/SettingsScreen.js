/**
 * SettingsScreen.js — Configuration panel
 * Audio, Gameplay, Controls, Display, and Reset Data with modal confirmation.
 */

import EventBus from '../../core/EventBus.js';
import GameState from '../../core/GameState.js';
import { createModal } from '../components/Modal.js';
import { notifications } from '../components/Notification.js';

export default class SettingsScreen {
  constructor(uiManager) {
    this.el = document.getElementById('screen-settings');
    this.uiManager = uiManager;
  }

  init() {
    this._render();
  }

  show() {
    this.el.classList.add('active');
    this._render();
  }

  hide() {
    this.el.classList.remove('active');
  }

  _render() {
    const s = GameState.settings;

    this.el.innerHTML = `
      <div style="width: 100%; max-width: 680px; margin: 0 auto;">

        <!-- Header -->
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--space-6); padding-bottom: var(--space-4); border-bottom: 1px solid var(--color-border);">
          <div style="display: flex; align-items: center; gap: 16px;">
            <button class="btn btn-secondary" id="set-back" style="padding: 8px 16px;">
              ← Back
            </button>
            <div>
              <h2 style="font-family: var(--font-heading); font-size: var(--text-2xl); color: var(--color-text-primary); letter-spacing: 0.05em;">
                SETTINGS
              </h2>
              <p style="font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.1em;">
                Audio, Graphics & Controls
              </p>
            </div>
          </div>
        </div>

        <div style="display: flex; flex-direction: column; gap: var(--space-5);">

          <!-- Audio Section -->
          <div class="panel">
            <h3 style="font-family: var(--font-heading); font-size: var(--text-md); color: var(--color-accent-purple); margin-bottom: var(--space-4); letter-spacing: 0.05em;">
              AUDIO CONFIGURATION
            </h3>
            
            <div style="display: flex; flex-direction: column; gap: var(--space-3);">
              ${this._sliderRow('Master Volume', 'masterVolume', s.masterVolume)}
              ${this._sliderRow('Music Volume',  'musicVolume',  s.musicVolume)}
              ${this._sliderRow('SFX Volume',    'sfxVolume',    s.sfxVolume)}
              ${this._toggleRow('Mute All Audio', 'muted',       s.muted)}
            </div>
          </div>

          <!-- Gameplay Section -->
          <div class="panel">
            <h3 style="font-family: var(--font-heading); font-size: var(--text-md); color: var(--color-accent-purple); margin-bottom: var(--space-4); letter-spacing: 0.05em;">
              GAMEPLAY & VISUALS
            </h3>

            <div style="display: flex; flex-direction: column; gap: var(--space-3);">
              ${this._toggleRow('Screen Shake Effect',     'screenShake',      s.screenShake, 'Camera rumbles when taking damage')}
              ${this._toggleRow('Particle Embers',        'particles',        s.particles, 'Ambient magic dust and impact spark effects')}
              ${this._toggleRow('Damage Indicators',      'damageIndicators', s.damageIndicators, 'Red vignette flash upon taking hits')}
            </div>
          </div>

          <!-- Controls Section -->
          <div class="panel">
            <h3 style="font-family: var(--font-heading); font-size: var(--text-md); color: var(--color-accent-purple); margin-bottom: var(--space-4); letter-spacing: 0.05em;">
              COMBAT CONTROLS
            </h3>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; font-size: var(--text-sm);">
              <div style="background: var(--color-bg-elevated); padding: 10px 14px; border-radius: var(--radius-md); display: flex; justify-content: space-between; align-items: center;">
                <span style="color: var(--color-text-secondary);">Sword Slash (Melee)</span>
                <span style="background: #111119; border: 1px solid var(--color-border); padding: 4px 10px; border-radius: 4px; font-family: monospace; font-size: 0.75rem;">SPACE / Z / Click</span>
              </div>
              <div style="background: var(--color-bg-elevated); padding: 10px 14px; border-radius: var(--radius-md); display: flex; justify-content: space-between; align-items: center;">
                <span style="color: var(--color-text-secondary);">Abyss Magic (Skill)</span>
                <span style="background: #111119; border: 1px solid var(--color-border); padding: 4px 10px; border-radius: 4px; font-family: monospace; font-size: 0.75rem;">X / Right Click / Shift</span>
              </div>
              <div style="background: var(--color-bg-elevated); padding: 10px 14px; border-radius: var(--radius-md); display: flex; justify-content: space-between; align-items: center;">
                <span style="color: var(--color-text-secondary);">Jump / Leap</span>
                <span style="background: #111119; border: 1px solid var(--color-border); padding: 4px 10px; border-radius: 4px; font-family: monospace; font-size: 0.75rem;">W / ↑</span>
              </div>
              <div style="background: var(--color-bg-elevated); padding: 10px 14px; border-radius: var(--radius-md); display: flex; justify-content: space-between; align-items: center;">
                <span style="color: var(--color-text-secondary);">Crouch / Slide</span>
                <span style="background: #111119; border: 1px solid var(--color-border); padding: 4px 10px; border-radius: 4px; font-family: monospace; font-size: 0.75rem;">S / ↓</span>
              </div>
            </div>
          </div>

          <!-- Display Section -->
          <div class="panel">
            <h3 style="font-family: var(--font-heading); font-size: var(--text-md); color: var(--color-accent-purple); margin-bottom: var(--space-4); letter-spacing: 0.05em;">
              DISPLAY
            </h3>

            <div style="display: flex; align-items: center; justify-content: space-between;">
              <div>
                <div style="font-weight: 600; font-size: var(--text-sm); color: var(--color-text-primary);">Fullscreen Mode</div>
                <div style="font-size: var(--text-xs); color: var(--color-text-muted);">Expand the dungeon canvas to fill your monitor</div>
              </div>
              <button class="btn btn-secondary" id="btn-toggle-fullscreen" style="padding: 8px 18px;">
                Toggle Fullscreen
              </button>
            </div>
          </div>

          <!-- Data Reset -->
          <div class="panel" style="border-color: rgba(185, 28, 28, 0.3);">
            <div style="display: flex; align-items: center; justify-content: space-between;">
              <div>
                <div style="font-weight: 600; font-size: var(--text-sm); color: var(--color-accent-crimson-light);">Clear Save Data</div>
                <div style="font-size: var(--text-xs); color: var(--color-text-muted);">Reset all accumulated soul coins, upgrades, and statistics</div>
              </div>
              <button class="btn btn-danger" id="btn-reset-save" style="padding: 8px 18px;">
                Reset Progress
              </button>
            </div>
          </div>

        </div>

      </div>
    `;

    this.el.querySelector('#set-back')?.addEventListener('click', () => EventBus.emit('ui:showMenu'));

    this.el.querySelectorAll('input[type="range"]').forEach(input => {
      input.addEventListener('input', () => {
        const key = input.dataset.key;
        const val = parseFloat(input.value);
        GameState.settings[key] = val;
        GameState.savePersistent();
        const display = this.el.querySelector(`[data-val-for="${key}"]`);
        if (display) display.textContent = `${Math.round(val * 100)}%`;
      });
    });

    this.el.querySelectorAll('input[type="checkbox"]').forEach(toggle => {
      toggle.addEventListener('change', () => {
        const key = toggle.dataset.key;
        GameState.settings[key] = toggle.checked;
        GameState.savePersistent();
      });
    });

    this.el.querySelector('#btn-toggle-fullscreen')?.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
        notifications.show('Entered Fullscreen mode', 'info');
      } else {
        document.exitFullscreen().catch(() => {});
        notifications.show('Exited Fullscreen mode', 'info');
      }
    });

    this.el.querySelector('#btn-reset-save')?.addEventListener('click', () => {
      createModal({
        title: 'RESET ALL PROGRESS?',
        message: 'This will permanently wipe your soul coins, best run distance, unlocked bestiary, and upgrades.',
        confirmText: 'YES, WIPE DATA',
        cancelText: 'CANCEL',
        isDanger: true,
        onConfirm: () => {
          localStorage.removeItem('dungeon-runner-save');
          GameState.persistent = {
            coins: 0,
            bestDistance: 0,
            totalCoins: 0,
            totalEnemiesDefeated: 0,
            totalBossesDefeated: 0,
            upgrades: {},
            achievements: {},
            collection: {}
          };
          GameState.savePersistent();
          notifications.show('Save data has been reset.', 'warning');
          this._render();
          EventBus.emit('data:reset');
        }
      });
    });
  }

  _sliderRow(label, key, val) {
    return `
      <div style="display: flex; align-items: center; justify-content: space-between;">
        <span style="font-size: var(--text-sm); color: var(--color-text-secondary); min-width: 140px;">${label}</span>
        <div style="display: flex; align-items: center; gap: 12px; flex: 1; max-width: 320px;">
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value="${val}"
            data-key="${key}"
            style="flex: 1; accent-color: var(--color-accent-purple); cursor: pointer;"
          />
          <span data-val-for="${key}" style="font-family: monospace; font-size: var(--text-xs); color: var(--color-text-muted); min-width: 40px; text-align: right;">
            ${Math.round(val * 100)}%
          </span>
        </div>
      </div>
    `;
  }

  _toggleRow(label, key, checked, hint = '') {
    return `
      <div style="display: flex; align-items: center; justify-content: space-between;">
        <div>
          <div style="font-size: var(--text-sm); color: var(--color-text-secondary);">${label}</div>
          ${hint ? `<div style="font-size: var(--text-xs); color: var(--color-text-muted);">${hint}</div>` : ''}
        </div>
        <label style="position: relative; display: inline-block; width: 44px; height: 24px; cursor: pointer;">
          <input
            type="checkbox"
            ${checked ? 'checked' : ''}
            data-key="${key}"
            style="opacity: 0; width: 0; height: 0;"
          />
          <span style="
            position: absolute; inset: 0; border-radius: 24px;
            background: ${checked ? 'var(--color-accent-purple)' : 'var(--color-border)'};
            transition: background 200ms ease;
          ">
            <span style="
              position: absolute; left: ${checked ? '22px' : '4px'}; top: 4px;
              width: 16px; height: 16px; border-radius: 50%;
              background: #F5F3F7;
              transition: left 200ms ease;
            "></span>
          </span>
        </label>
      </div>
    `;
  }
}
