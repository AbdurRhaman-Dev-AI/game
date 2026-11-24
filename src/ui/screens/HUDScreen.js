/**
 * HUDScreen.js — Gameplay Heads-Up Display
 * Minimalist dark fantasy HUD overlay with smooth vitals, boss bar,
 * coin counter animations, and full-screen damage vignette.
 */

import GameState from '../../core/GameState.js';
import EventBus from '../../core/EventBus.js';

export default class HUDScreen {
  constructor(uiManager) {
    this.el = document.getElementById('screen-hud');
    this.uiManager = uiManager;
    this._vignette = null;
  }

  init() {
    this.el.innerHTML = `
      <!-- Damage Flash Vignette -->
      <div id="hud-damage-vignette" style="
        position: absolute; inset: 0; pointer-events: none;
        background: radial-gradient(circle at center, transparent 40%, rgba(185, 28, 28, 0.45) 100%);
        opacity: 0; transition: opacity 120ms ease-out; z-index: 1;
      "></div>

      <!-- Top HUD Bar -->
      <div style="
        position: absolute; top: 0; left: 0; right: 0;
        display: flex; justify-content: space-between; align-items: flex-start;
        padding: 20px 24px; pointer-events: none; z-index: 2;
      ">
        <!-- Top-Left: Player Vitals -->
        <div style="
          display: flex; flex-direction: column; gap: 8px; min-width: 210px;
          background: rgba(9, 9, 13, 0.7); backdrop-filter: blur(8px);
          border: 1px solid rgba(48, 44, 58, 0.6); border-radius: var(--radius-lg);
          padding: 12px 16px; pointer-events: auto;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
        ">
          <!-- HP -->
          <div style="display: flex; align-items: center; gap: 10px;">
            <span style="font-size: 0.9rem; color: #EF4444; flex-shrink: 0;">❤</span>
            <div class="health-bar" style="flex: 1; height: 8px; background: rgba(255,255,255,0.08); border-radius: 4px; overflow: hidden;">
              <div id="hud-hp-bar" style="
                height: 100%; width: 100%;
                background: linear-gradient(90deg, #16A34A, #4ADE80);
                border-radius: 4px; transition: width 200ms ease-out, background 300ms ease;
              "></div>
            </div>
            <span id="hud-hp-text" style="font-size: var(--text-xs); font-weight: 600; color: #F5F3F7; min-width: 32px; text-align: right; font-family: monospace;">
              100
            </span>
          </div>

          <!-- MP -->
          <div style="display: flex; align-items: center; gap: 10px;">
            <span style="font-size: 0.9rem; color: #A855F7; flex-shrink: 0;">✦</span>
            <div class="health-bar" style="flex: 1; height: 6px; background: rgba(255,255,255,0.08); border-radius: 3px; overflow: hidden;">
              <div id="hud-mp-bar" style="
                height: 100%; width: 100%;
                background: linear-gradient(90deg, #7C3AED, #A855F7);
                border-radius: 3px; transition: width 100ms ease-out;
              "></div>
            </div>
            <span id="hud-mp-text" style="font-size: var(--text-xs); font-weight: 600; color: #A5A1AE; min-width: 32px; text-align: right; font-family: monospace;">
              100
            </span>
          </div>
        </div>

        <!-- Top-Center: Distance & Score -->
        <div style="
          display: flex; flex-direction: column; align-items: center;
          background: rgba(9, 9, 13, 0.7); backdrop-filter: blur(8px);
          border: 1px solid rgba(48, 44, 58, 0.6); border-radius: var(--radius-lg);
          padding: 8px 28px; pointer-events: auto;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
        ">
          <div style="display: flex; align-items: baseline; gap: 4px;">
            <span id="hud-distance" style="font-family: var(--font-heading); font-size: 1.6rem; font-weight: 700; color: #F5F3F7; letter-spacing: 0.05em;">
              0
            </span>
            <span style="font-size: 0.75rem; color: var(--color-accent-purple); font-weight: 600;">m</span>
          </div>
          <div style="font-size: 0.7rem; color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.12em;">
            SCORE: <span id="hud-score" style="color: var(--color-text-secondary); font-weight: 600;">0</span>
          </div>
        </div>

        <!-- Top-Right: Coins & Pause -->
        <div style="display: flex; align-items: center; gap: 12px; pointer-events: auto;">
          <!-- Coins -->
          <div id="hud-coin-badge" style="
            display: flex; align-items: center; gap: 8px;
            background: rgba(9, 9, 13, 0.7); backdrop-filter: blur(8px);
            border: 1px solid rgba(48, 44, 58, 0.6); border-radius: var(--radius-pill);
            padding: 8px 16px; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
            transition: transform 150ms ease;
          ">
            <span style="font-size: 1.1rem;">🪙</span>
            <span id="hud-coins" style="font-weight: 700; font-size: var(--text-md); color: var(--color-gold); font-family: monospace;">
              0
            </span>
          </div>

          <!-- Pause Button -->
          <button class="btn btn-secondary" id="hud-pause-btn" style="
            width: 42px; height: 42px; padding: 0; border-radius: 50%;
            display: flex; align-items: center; justify-content: center;
            background: rgba(9, 9, 13, 0.7); backdrop-filter: blur(8px);
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5); font-size: 1rem;
          " aria-label="Pause game">
            ⏸
          </button>
        </div>
      </div>

      <!-- Boss Health Bar (Top Center overlay below top bar) -->
      <div id="hud-boss-container" style="
        position: absolute; top: 96px; left: 50%; transform: translateX(-50%);
        width: 480px; max-width: 90vw; display: none;
        background: rgba(9, 9, 13, 0.85); backdrop-filter: blur(10px);
        border: 1px solid rgba(185, 28, 28, 0.6); border-radius: var(--radius-lg);
        padding: 10px 18px; z-index: 3; box-shadow: 0 0 30px rgba(185, 28, 28, 0.35);
        animation: bossFadeIn 300ms ease-out;
      ">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="color: #EF4444; font-size: 0.9rem;">💀</span>
            <span id="hud-boss-name" style="font-family: var(--font-heading); font-size: var(--text-sm); font-weight: 700; color: #EF4444; letter-spacing: 0.1em; text-transform: uppercase;">
              BOSS
            </span>
          </div>
          <span id="hud-boss-hp-text" style="font-size: var(--text-xs); color: var(--color-text-muted); font-family: monospace;">
            100%
          </span>
        </div>
        <div class="health-bar" style="height: 10px; background: rgba(0,0,0,0.6); border-radius: 5px; overflow: hidden;">
          <div id="hud-boss-bar" style="
            height: 100%; width: 100%;
            background: linear-gradient(90deg, #991B1B, #EF4444);
            border-radius: 5px; transition: width 150ms ease-out;
          "></div>
        </div>
      </div>
    `;

    this._vignette = this.el.querySelector('#hud-damage-vignette');

    // Pause click
    this.el.querySelector('#hud-pause-btn')?.addEventListener('click', () => {
      EventBus.emit('ui:pause');
    });

    // Subscriptions
    GameState.on('stateChange', ({ path }) => {
      if (GameState.phase !== 'playing') return;
      if (path.startsWith('player.')) this._updateVitals();
      else if (path === 'run.distance') this._updateDistance();
      else if (path === 'run.score') this._updateScore();
      else if (path === 'run.coinsCollected') this._updateCoins();
      else if (path.startsWith('boss.')) this._updateBoss();
    });

    EventBus.on('player:hurt', () => this.flashDamage());
    EventBus.on('coin:collected', () => this.pulseCoin());
  }

  show() {
    this.el.classList.add('active');
    this._updateAll();
  }

  hide() {
    this.el.classList.remove('active');
  }

  _updateAll() {
    this._updateVitals();
    this._updateDistance();
    this._updateScore();
    this._updateCoins();
    this._updateBoss();
  }

  _updateVitals() {
    const { health, maxHealth, magic, maxMagic } = GameState.player;

    // HP Bar
    const hpPct = Math.max(0, Math.min(100, (health / maxHealth) * 100));
    const hpBar = this.el.querySelector('#hud-hp-bar');
    const hpTxt = this.el.querySelector('#hud-hp-text');
    if (hpBar) {
      hpBar.style.width = `${hpPct}%`;
      // Transition from green to crimson as health drops
      if (hpPct < 30) {
        hpBar.style.background = 'linear-gradient(90deg, #991B1B, #EF4444)';
      } else if (hpPct < 60) {
        hpBar.style.background = 'linear-gradient(90deg, #D97706, #FBBF24)';
      } else {
        hpBar.style.background = 'linear-gradient(90deg, #16A34A, #4ADE80)';
      }
    }
    if (hpTxt) hpTxt.textContent = Math.ceil(health);

    // MP Bar
    const mpPct = Math.max(0, Math.min(100, (magic / maxMagic) * 100));
    const mpBar = this.el.querySelector('#hud-mp-bar');
    const mpTxt = this.el.querySelector('#hud-mp-text');
    if (mpBar) mpBar.style.width = `${mpPct}%`;
    if (mpTxt) mpTxt.textContent = Math.ceil(magic);
  }

  _updateDistance() {
    const el = this.el.querySelector('#hud-distance');
    if (el) el.textContent = Math.floor(GameState.run.distance).toLocaleString();
  }

  _updateScore() {
    const el = this.el.querySelector('#hud-score');
    if (el) el.textContent = Math.floor(GameState.run.score).toLocaleString();
  }

  _updateCoins() {
    const el = this.el.querySelector('#hud-coins');
    if (el) el.textContent = GameState.run.coinsCollected;
  }

  _updateBoss() {
    const bossCont = this.el.querySelector('#hud-boss-container');
    if (!bossCont) return;

    if (GameState.boss.active) {
      bossCont.style.display = 'block';
      const nameEl = this.el.querySelector('#hud-boss-name');
      const barEl = this.el.querySelector('#hud-boss-bar');
      const txtEl = this.el.querySelector('#hud-boss-hp-text');

      if (nameEl) nameEl.textContent = GameState.boss.name || 'BOSS';
      const max = GameState.boss.maxHealth || 1;
      const cur = GameState.boss.health || 0;
      const pct = Math.max(0, Math.min(100, (cur / max) * 100));

      if (barEl) barEl.style.width = `${pct}%`;
      if (txtEl) txtEl.textContent = `${Math.ceil(pct)}%`;
    } else {
      bossCont.style.display = 'none';
    }
  }

  flashDamage() {
    if (!GameState.settings.damageIndicators || !this._vignette) return;
    this._vignette.style.opacity = '1';
    setTimeout(() => {
      if (this._vignette) this._vignette.style.opacity = '0';
    }, 180);
  }

  pulseCoin() {
    const badge = this.el.querySelector('#hud-coin-badge');
    if (!badge) return;
    badge.style.transform = 'scale(1.15)';
    setTimeout(() => {
      badge.style.transform = 'scale(1)';
    }, 120);
  }
}
