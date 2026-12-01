/**
 * GameOverScreen.js — Defeat screen displaying real run statistics
 */

import EventBus from '../../core/EventBus.js';
import GameState from '../../core/GameState.js';

export default class GameOverScreen {
  constructor(uiManager) {
    this.el = document.getElementById('screen-game-over');
    this.uiManager = uiManager;
  }

  init() {
    this._render({});
  }

  show(stats = {}) {
    this._render(stats);
    this.el.classList.add('active');
  }

  hide() {
    this.el.classList.remove('active');
  }

  _render(stats) {
    const distance = Math.floor(stats.distance || GameState.run.distance || 0);
    const score = Math.floor(stats.score || GameState.run.score || 0);
    const coins = stats.coinsCollected || GameState.run.coinsCollected || 0;
    const enemies = stats.enemiesDefeated || GameState.run.enemiesDefeated || 0;

    const previousBest = GameState.persistent.bestDistance || 0;
    const isNewRecord = distance > 0 && distance >= previousBest;

    this.el.innerHTML = `
      <div class="panel" style="
        text-align: center; max-width: 460px; width: 90%;
        background: rgba(23, 23, 32, 0.96); backdrop-filter: blur(12px);
        border: 1px solid rgba(185, 28, 28, 0.4); border-radius: var(--radius-lg);
        padding: var(--space-8);
        box-shadow: 0 10px 50px rgba(0, 0, 0, 0.9), 0 0 30px rgba(185, 28, 28, 0.2);
        animation: defeatFadeIn 350ms cubic-bezier(0.16, 1, 0.3, 1);
      ">
        <!-- Top Crimson Accent Line -->
        <div style="width: 44px; height: 2px; background: var(--color-accent-crimson, #B91C1C); margin: 0 auto 16px;"></div>

        <!-- Heading -->
        <h2 style="
          font-family: var(--font-heading); font-size: var(--text-3xl);
          color: var(--color-text-primary); letter-spacing: 0.1em; margin-bottom: 6px;
        ">
          RUN ENDED
        </h2>

        ${isNewRecord ? `
          <div class="badge badge-gold" style="margin-bottom: var(--space-3); font-size: 0.75rem; padding: 4px 12px;">
            🏆 NEW DISTANCE RECORD!
          </div>
        ` : ''}

        <p style="color: var(--color-text-muted); font-size: var(--text-xs); text-transform: uppercase; letter-spacing: 0.12em; margin-bottom: var(--space-6);">
          The dungeon shadows claim another soul
        </p>

        <!-- Actual Run Stats Grid -->
        <div style="
          display: grid; grid-template-columns: 1fr 1fr; gap: 12px;
          background: var(--color-bg-elevated); border: 1px solid var(--color-border);
          border-radius: var(--radius-md); padding: 18px; margin-bottom: var(--space-6); text-align: left;
        ">
          <div>
            <div style="font-size: 0.65rem; color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 2px;">
              Final Distance
            </div>
            <div style="font-family: var(--font-heading); font-size: var(--text-lg); font-weight: 700; color: #F5F3F7;">
              ${distance.toLocaleString()} m
            </div>
          </div>

          <div>
            <div style="font-size: 0.65rem; color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 2px;">
              Final Score
            </div>
            <div style="font-family: var(--font-heading); font-size: var(--text-lg); font-weight: 700; color: #F5F3F7;">
              ${score.toLocaleString()}
            </div>
          </div>

          <div>
            <div style="font-size: 0.65rem; color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 2px;">
              Monsters Slain
            </div>
            <div style="font-size: var(--text-md); font-weight: 700; color: #F5F3F7; display: flex; align-items: center; gap: 6px;">
              <span>⚔️</span> ${enemies}
            </div>
          </div>

          <div>
            <div style="font-size: 0.65rem; color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 2px;">
              Soul Coins Found
            </div>
            <div style="font-size: var(--text-md); font-weight: 700; color: var(--color-gold); display: flex; align-items: center; gap: 6px;">
              <span>🪙</span> ${coins}
            </div>
          </div>

          <div style="grid-column: span 2; border-top: 1px solid var(--color-border); padding-top: 10px; display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 0.7rem; color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.08em;">
              All-Time Best Distance:
            </span>
            <span style="font-family: var(--font-heading); font-size: var(--text-sm); font-weight: 700; color: var(--color-accent-purple);">
              ${Math.max(distance, previousBest).toLocaleString()} m
            </span>
          </div>
        </div>

        <!-- Buttons -->
        <div style="display: flex; flex-direction: column; gap: var(--space-3);">
          <button class="btn btn-primary" id="go-again" style="width: 100%; padding: 13px;">
            ▶ &nbsp;PLAY AGAIN
          </button>
          <button class="btn btn-secondary" id="go-upgrades" style="width: 100%; padding: 12px;">
            ⚔ &nbsp;UPGRADES SHOP
          </button>
          <button class="btn btn-ghost" id="go-menu" style="width: 100%; padding: 10px;">
            ← &nbsp;MAIN MENU
          </button>
        </div>
      </div>
    `;

    this.el.querySelector('#go-again')?.addEventListener('click', () => {
      EventBus.emit('game:restart');
    });

    this.el.querySelector('#go-upgrades')?.addEventListener('click', () => {
      EventBus.emit('ui:showUpgrades');
    });

    this.el.querySelector('#go-menu')?.addEventListener('click', () => {
      EventBus.emit('ui:quitToMenu');
    });
  }
}
