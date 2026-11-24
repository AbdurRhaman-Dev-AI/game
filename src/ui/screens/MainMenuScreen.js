/**
 * MainMenuScreen.js — Redesigned Home Screen UI for DUNGEON RUNNER
 * Visual target: Dark fantasy anime action game interface
 * Features:
 *   - Blood-red moon & dark gothic castle backdrop with center-right hero
 *   - Ambient particle canvas with floating embers & magical sparks
 *   - Top-Left: Player profile (Avatar with ornate crimson crest, Name with live rename, Level 99, XP bar)
 *   - Top-Right: Currencies (Soul Coins + add, Gems + add), Mail (interactive inbox), Friends (party list), Settings
 *   - Left: Stylized Gothic "DUNGEON RUNNER" logo + "RUN. FIGHT. SURVIVE."
 *   - Left Menu: 5 vertical buttons (Highlighted glowing crimson PLAY, UPGRADES, COLLECTION, ACHIEVEMENTS, SETTINGS)
 *   - Right: "LIMITED EVENT" promo card with artwork, red borders, and countdown timer
 *   - Bottom-Left: Sleek stats pill (TOTAL COINS, BEST DISTANCE, ENEMIES SLAIN) linked to live GameState
 *   - Bottom-Right: Massive glowing angular crimson "START GAME" banner with demonic star emblem
 */

import GameState from '../../core/GameState.js';
import EventBus from '../../core/EventBus.js';
import NotificationManager from '../components/Notification.js';

// Global notification instance fallback
const notify = new NotificationManager();

// ─── Number Formatters ────────────────────────────────────────────────────────

function formatCoins(n) {
  if (n === undefined || n === null) return '0';
  return Number(n).toLocaleString();
}

function formatDistance(n) {
  if (!n) return '0M';
  const val = Math.round(Number(n));
  if (val >= 1000) return (val / 1000).toFixed(1) + 'KM';
  return val + 'M';
}

function formatNumber(n) {
  if (n === undefined || n === null) return '0';
  const num = Number(n);
  if (num >= 1_000_000) return (num / 1_000_000).toFixed(1) + 'M';
  if (num >= 10_000) return (num / 1_000).toFixed(1) + 'K';
  return num.toLocaleString();
}

// ─── Synthesized Web Audio Sound Feedback ─────────────────────────────────────

class SoundFX {
  static get ctx() {
    if (!this._ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this._ctx = new AudioCtx();
    }
    if (this._ctx && this._ctx.state === 'suspended') {
      this._ctx.resume().catch(() => {});
    }
    return this._ctx;
  }

  static hover() {
    try {
      if (GameState.settings?.muted) return;
      const ctx = this.ctx;
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(650, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(850, ctx.currentTime + 0.04);
      gain.gain.setValueAtTime(0.03 * (GameState.settings?.sfxVolume ?? 0.8), ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.04);
    } catch (_) {}
  }

  static click() {
    try {
      if (GameState.settings?.muted) return;
      const ctx = this.ctx;
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.08 * (GameState.settings?.sfxVolume ?? 0.8), ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    } catch (_) {}
  }

  static start() {
    try {
      if (GameState.settings?.muted) return;
      const ctx = this.ctx;
      if (!ctx) return;
      // Sub-bass sweep
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(45, ctx.currentTime + 0.35);
      gain.gain.setValueAtTime(0.12 * (GameState.settings?.sfxVolume ?? 0.8), ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch (_) {}
  }
}

// ─── SVG Icons ────────────────────────────────────────────────────────────────

const ICONS = {
  // Crossed Swords for PLAY
  swords: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M14.5 4.5L19.5 9.5L7.5 21.5L4 21.5L4 18L14.5 4.5Z" stroke="#F5F3F7" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M9.5 4.5L4.5 9.5L16.5 21.5L20 21.5L20 18L9.5 4.5Z" stroke="#F5F3F7" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M13 3L18 8M11 3L6 8" stroke="#EF4444" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`,

  // Arrow up for UPGRADES
  upgrades: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 19V5M5 12L12 5L19 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M5 21H19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
  </svg>`,

  // Treasure chest for COLLECTION
  collection: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="3" y="6" width="18" height="14" rx="2" stroke="currentColor" stroke-width="2"/>
    <path d="M3 11H21" stroke="currentColor" stroke-width="2"/>
    <circle cx="12" cy="14" r="1.5" fill="currentColor"/>
  </svg>`,

  // Trophy for ACHIEVEMENTS
  achievements: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M6 9H3V6C3 4.9 3.9 4 5 4H6V9ZM18 9H21V6C21 4.9 20.1 4 19 4H18V9Z" stroke="currentColor" stroke-width="1.8"/>
    <path d="M6 4H18V10C18 13.3 15.3 16 12 16C8.7 16 6 13.3 6 10V4Z" stroke="currentColor" stroke-width="1.8"/>
    <path d="M12 16V19M8 21H16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
  </svg>`,

  // Gear for SETTINGS
  settings: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="2"/>
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" stroke="currentColor" stroke-width="1.8"/>
  </svg>`,

  // Mail envelope
  mail: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" stroke-width="1.8"/>
    <path d="M3 6L12 13L21 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  // Friends icon
  friends: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M17 21V19C17 17.9 16.1 17 15 17H9C7.9 17 7 17.9 7 19V21" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="12" cy="10" r="4" stroke="currentColor" stroke-width="1.8"/>
    <path d="M22 21V19C21.9986 18.1741 21.6853 17.3783 21.1197 16.7645C20.5541 16.1507 19.7745 15.7607 18.93 15.67M16 6.13C16.8454 6.22073 17.625 6.61073 18.1906 7.22453C18.7562 7.83833 19.0695 8.63414 19.07 9.46" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,

  // Pencil edit icon
  edit: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M11 4H4C3.45 4 3 4.45 3 5V20C3 20.55 3.45 21 4 21H19C19.55 21 20 20.55 20 20V13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    <path d="M18.5 2.5C19.33 1.67 20.67 1.67 21.5 2.5C22.33 3.33 22.33 4.67 21.5 5.5L12 15L8 16L9 12L18.5 2.5Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  // Gold coin
  coin: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="12" r="10" fill="#F59E0B" stroke="#FBBF24" stroke-width="1.5"/>
    <circle cx="12" cy="12" r="7" stroke="#D97706" stroke-width="1.2" stroke-dasharray="2 2"/>
    <text x="12" y="16" text-anchor="middle" font-family="'Cinzel', serif" font-weight="700" font-size="11" fill="#78350F">$</text>
  </svg>`,

  // Gem
  gem: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M6 3L18 3L22 9L12 22L2 9L6 3Z" fill="#A855F7" stroke="#E9D5FF" stroke-width="1.2"/>
    <path d="M2 9L22 9M12 22L8 9L10 3M12 22L16 9L14 3" stroke="#7C3AED" stroke-width="1"/>
  </svg>`,

  // Chevron right
  chevronRight: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M9 18L15 12L9 6" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  // Demonic four-point star emblem
  demonicStar: `<svg width="28" height="28" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M16 2L18.5 13.5L30 16L18.5 18.5L16 30L13.5 18.5L2 16L13.5 13.5L16 2Z" fill="#EF4444" stroke="#FCA5A5" stroke-width="1"/>
    <circle cx="16" cy="16" r="3.5" fill="#FFFFFF"/>
    <circle cx="16" cy="16" r="6" stroke="#EF4444" stroke-width="1" stroke-dasharray="2 1"/>
  </svg>`
};

// ─── MainMenuScreen Class ─────────────────────────────────────────────────────

export default class MainMenuScreen {
  constructor(uiManager, gameState) {
    /** @type {HTMLElement} */
    this.el         = document.getElementById('screen-main-menu');
    this.uiManager  = uiManager || null;
    this.gameState  = gameState || GameState;
    this._canvas    = null;
    this._ctx       = null;
    this._particles = [];
    this._animId    = null;
    this._styleTag  = null;
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Lifecycle
  // ════════════════════════════════════════════════════════════════════════════

  init() {
    this._injectStyles();
    this._buildDOM();
    this._initCanvas();
    this._attachEvents();

    // Listen to persistent changes
    this.gameState.on('stateChange', ({ path }) => {
      if (path && path.startsWith('persistent')) {
        this.updateStats();
      }
    });
  }

  show() {
    this.el.classList.add('active');
    this.updateStats();
    this._startParticleLoop();
  }

  hide() {
    this.el.classList.remove('active');
    if (this._animId) {
      cancelAnimationFrame(this._animId);
      this._animId = null;
    }
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Live State Updates
  // ════════════════════════════════════════════════════════════════════════════

  updateStats() {
    const p = this.gameState.persistent || {};

    // Profile
    const nameEl  = this.el.querySelector('#dr-player-name');
    const levelEl = this.el.querySelector('#dr-player-level');
    const xpBarEl = this.el.querySelector('#dr-xp-bar-fill');
    if (nameEl)  nameEl.textContent  = p.playerName || 'Marin OP';
    if (levelEl) levelEl.textContent = `Lv. ${p.level ?? 99}`;
    if (xpBarEl) {
      const xp    = p.xp ?? 7850;
      const maxXp = p.maxXp ?? 10000;
      const pct   = Math.min(100, Math.max(5, (xp / maxXp) * 100));
      xpBarEl.style.width = `${pct}%`;
    }

    // Currencies
    const coinsEl = this.el.querySelector('#dr-top-coins');
    const gemsEl  = this.el.querySelector('#dr-top-gems');
    if (coinsEl) coinsEl.textContent = formatNumber(p.coins ?? 999999);
    if (gemsEl)  gemsEl.textContent  = formatNumber(p.gems ?? 9999);

    // Bottom Stats
    const totalCoinsEl = this.el.querySelector('#dr-stat-coins');
    const bestDistEl   = this.el.querySelector('#dr-stat-distance');
    const enemiesEl    = this.el.querySelector('#dr-stat-enemies');
    if (totalCoinsEl) totalCoinsEl.textContent = formatCoins(p.coins ?? 67);
    if (bestDistEl)   bestDistEl.textContent   = formatDistance(p.bestDistance ?? 991);
    if (enemiesEl)    enemiesEl.textContent    = formatNumber(p.totalEnemiesDefeated ?? 4);
  }

  // ════════════════════════════════════════════════════════════════════════════
  // DOM Construction
  // ════════════════════════════════════════════════════════════════════════════

  _buildDOM() {
    this.el.innerHTML = `
      <!-- ── Stage Background ── -->
      <div class="dr-stage-backdrop"></div>

      <!-- ── Ambient Floating Embers Canvas ── -->
      <canvas id="dr-embers-canvas" class="dr-embers-canvas"></canvas>

      <!-- ── Atmospheric Vignette & Color Gradients ── -->
      <div class="dr-vignette-overlay"></div>

      <!-- ════════ TOP BAR ═════════════════════════════════════════════════ -->
      <header class="dr-topbar">

        <!-- Top-Left: Player Profile -->
        <div class="dr-profile" id="dr-profile-card" title="Click to view player stats">
          <div class="dr-avatar-frame">
            <img src="assets/avatar.png" alt="Player Avatar" class="dr-avatar-img" onerror="this.src='assets/character.png'" />
            <div class="dr-avatar-crest"></div>
          </div>
          <div class="dr-profile-details">
            <div class="dr-profile-name-row">
              <span class="dr-player-name" id="dr-player-name">Marin OP</span>
              <button class="dr-icon-btn dr-edit-name-btn" id="dr-btn-edit-name" title="Change Name">
                ${ICONS.edit}
              </button>
            </div>
            <div class="dr-profile-level-row">
              <span class="dr-player-level" id="dr-player-level">Lv. 99</span>
            </div>
            <div class="dr-xp-track" title="XP Progress">
              <div class="dr-xp-fill" id="dr-xp-bar-fill" style="width: 78%;"></div>
            </div>
          </div>
        </div>

        <!-- Top-Right: Currencies & Quick Action Badges -->
        <div class="dr-topbar-right">

          <!-- Soul Coins Badge -->
          <div class="dr-currency-badge dr-currency-coins">
            <span class="dr-currency-icon">${ICONS.coin}</span>
            <span class="dr-currency-val" id="dr-top-coins">999,999</span>
            <button class="dr-currency-add" id="dr-add-coins" title="Get Soul Coins">+</button>
          </div>

          <!-- Gems Badge -->
          <div class="dr-currency-badge dr-currency-gems">
            <span class="dr-currency-icon">${ICONS.gem}</span>
            <span class="dr-currency-val" id="dr-top-gems">9,999</span>
            <button class="dr-currency-add" id="dr-add-gems" title="Get Gems">+</button>
          </div>

          <!-- Mail Button -->
          <button class="dr-action-btn dr-mail-btn" id="dr-btn-mail" title="Mailbox & Rewards">
            ${ICONS.mail}
            <span class="dr-notification-pip"></span>
          </button>

          <!-- Friends Button -->
          <button class="dr-action-btn" id="dr-btn-friends" title="Friends & Guild">
            ${ICONS.friends}
          </button>

          <!-- Settings Button -->
          <button class="dr-action-btn" id="dr-btn-settings" title="Settings">
            ${ICONS.settings}
          </button>

        </div>
      </header>

      <!-- ════════ MAIN CONTENT LAYER ══════════════════════════════════════ -->
      <main class="dr-content-grid">

        <!-- ── Left Column: Logo & Menu Buttons ── -->
        <section class="dr-left-column">

          <!-- Game Title Branding -->
          <div class="dr-brand-box">
            <div class="dr-title-crest"></div>
            <h1 class="dr-logo-title">
              <span class="dr-logo-dungeon">DUNGEON</span>
              <span class="dr-logo-runner">RUNNER</span>
            </h1>
            <div class="dr-tagline-wrapper">
              <span class="dr-tagline-line"></span>
              <p class="dr-logo-tagline">RUN. FIGHT. SURVIVE.</p>
              <span class="dr-tagline-line"></span>
            </div>
          </div>

          <!-- Vertical Navigation Buttons -->
          <nav class="dr-menu-nav" aria-label="Game Main Navigation">

            <!-- 1. PLAY (Highlighted Main Crimson Banner) -->
            <button class="dr-menu-btn dr-menu-btn--play" id="dr-nav-play" data-action="play">
              <div class="dr-play-sheen"></div>
              <div class="dr-play-corner-l"></div>
              <span class="dr-btn-icon dr-btn-icon--swords">${ICONS.swords}</span>
              <span class="dr-btn-label dr-btn-label--play">PLAY</span>
              <span class="dr-btn-chevron">${ICONS.chevronRight}</span>
              <div class="dr-play-corner-r"></div>
            </button>

            <!-- 2. UPGRADES -->
            <button class="dr-menu-btn" id="dr-nav-upgrades" data-action="upgrades">
              <span class="dr-btn-icon">${ICONS.upgrades}</span>
              <span class="dr-btn-label">UPGRADES</span>
            </button>

            <!-- 3. COLLECTION -->
            <button class="dr-menu-btn" id="dr-nav-collection" data-action="collection">
              <span class="dr-btn-icon">${ICONS.collection}</span>
              <span class="dr-btn-label">COLLECTION</span>
            </button>

            <!-- 4. ACHIEVEMENTS -->
            <button class="dr-menu-btn" id="dr-nav-achievements" data-action="achievements">
              <span class="dr-btn-icon">${ICONS.achievements}</span>
              <span class="dr-btn-label">ACHIEVEMENTS</span>
            </button>

            <!-- 5. SETTINGS -->
            <button class="dr-menu-btn" id="dr-nav-settings" data-action="settings">
              <span class="dr-btn-icon">${ICONS.settings}</span>
              <span class="dr-btn-label">SETTINGS</span>
            </button>

          </nav>
        </section>

        <!-- ── Right Column: Limited Event Card ── -->
        <aside class="dr-right-column">
          <div class="dr-event-card" id="dr-event-card" title="Limited Time Event: Blood Moon Descent">
            <div class="dr-event-frame">
              <div class="dr-event-art-box">
                <img src="assets/event_card.png" alt="Event Artwork" class="dr-event-img" onerror="this.src='assets/character.png'" />
                <div class="dr-event-art-overlay"></div>
                <div class="dr-event-lightning"></div>
              </div>
              <div class="dr-event-info">
                <div class="dr-event-title-banner">
                  <span class="dr-event-title-text">LIMITED EVENT</span>
                </div>
                <div class="dr-event-timer-badge">
                  <span class="dr-timer-icon">🕒</span>
                  <span class="dr-timer-text">Time Left: 6d 23h</span>
                </div>
              </div>
            </div>
            <div class="dr-event-flare"></div>
          </div>
        </aside>

      </main>

      <!-- ════════ BOTTOM BAR ══════════════════════════════════════════════ -->
      <footer class="dr-bottombar">

        <!-- Bottom-Left: Live Stats Pill Bar -->
        <div class="dr-stats-pill" aria-label="Player Lifetime Records">
          
          <div class="dr-stat-group">
            <div class="dr-stat-icon-wrap dr-stat-coin-icon">
              ${ICONS.coin}
            </div>
            <div class="dr-stat-text-wrap">
              <span class="dr-stat-label">TOTAL COINS</span>
              <span class="dr-stat-number" id="dr-stat-coins">67</span>
            </div>
          </div>

          <div class="dr-stat-divider"></div>

          <div class="dr-stat-group">
            <div class="dr-stat-icon-wrap dr-stat-dist-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 2C8.13 2 5 5.13 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 5.13 15.87 2 12 2Z" stroke="#38BDF8" stroke-width="2" fill="rgba(56, 189, 248, 0.2)"/>
                <circle cx="12" cy="9" r="2.5" fill="#38BDF8"/>
              </svg>
            </div>
            <div class="dr-stat-text-wrap">
              <span class="dr-stat-label">BEST DISTANCE</span>
              <span class="dr-stat-number" id="dr-stat-distance">991M</span>
            </div>
          </div>

          <div class="dr-stat-divider"></div>

          <div class="dr-stat-group">
            <div class="dr-stat-icon-wrap dr-stat-skull-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="9" cy="11" r="2" fill="#EF4444"/>
                <circle cx="15" cy="11" r="2" fill="#EF4444"/>
                <path d="M12 2C6.48 2 2 6.48 2 12C2 15.65 4.02 18.84 7 20.5V22H17V20.5C19.98 18.84 22 15.65 22 12C22 6.48 17.52 2 12 2Z" stroke="#EF4444" stroke-width="1.8"/>
                <path d="M10 18V21M14 18V21M12 18V21" stroke="#EF4444" stroke-width="1.5"/>
              </svg>
            </div>
            <div class="dr-stat-text-wrap">
              <span class="dr-stat-label">ENEMIES SLAIN</span>
              <span class="dr-stat-number" id="dr-stat-enemies">4</span>
            </div>
          </div>

        </div>

        <!-- Bottom-Right: Massive Crimson Angular "START GAME" Button -->
        <button class="dr-start-game-btn" id="dr-btn-start-game" title="Launch Dungeon Run">
          <div class="dr-start-btn-backdrop"></div>
          <div class="dr-start-btn-glow"></div>
          <span class="dr-start-btn-label">START GAME</span>
          <div class="dr-start-star-crest">
            <img src="assets/start_crest.png" alt="Star Crest" class="dr-star-img" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';" />
            <div class="dr-star-fallback" style="display:none;">${ICONS.demonicStar}</div>
          </div>
        </button>

      </footer>
    `;
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Ambient Particle Canvas System
  // ════════════════════════════════════════════════════════════════════════════

  _initCanvas() {
    this._canvas = this.el.querySelector('#dr-embers-canvas');
    if (!this._canvas) return;
    this._ctx = this._canvas.getContext('2d');
    this._resizeCanvas();
    window.addEventListener('resize', () => this._resizeCanvas());

    // Generate ember particles
    const count = 42;
    this._particles = [];
    for (let i = 0; i < count; i++) {
      this._particles.push(this._createParticle(true));
    }
  }

  _resizeCanvas() {
    if (!this._canvas) return;
    this._canvas.width  = window.innerWidth;
    this._canvas.height = window.innerHeight;
  }

  _createParticle(randomY = false) {
    const w = this._canvas ? this._canvas.width : window.innerWidth;
    const h = this._canvas ? this._canvas.height : window.innerHeight;
    const isCrimson = Math.random() < 0.65;
    return {
      x: Math.random() * w,
      y: randomY ? Math.random() * h : h + 10,
      size: Math.random() * 2.8 + 1.2,
      speedY: Math.random() * 0.9 + 0.4,
      speedX: (Math.random() - 0.45) * 0.6,
      alpha: Math.random() * 0.7 + 0.3,
      maxAlpha: Math.random() * 0.75 + 0.25,
      color: isCrimson ? '239, 68, 68' : '168, 85, 247',
      pulse: Math.random() * Math.PI * 2,
      pulseSpeed: Math.random() * 0.04 + 0.02
    };
  }

  _startParticleLoop() {
    if (this._animId) cancelAnimationFrame(this._animId);

    const render = () => {
      if (!this.el.classList.contains('active')) return;
      if (!this._ctx || !this._canvas) return;

      const w = this._canvas.width;
      const h = this._canvas.height;
      this._ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < this._particles.length; i++) {
        const p = this._particles[i];
        p.y -= p.speedY;
        p.x += p.speedX;
        p.pulse += p.pulseSpeed;
        const currentAlpha = Math.max(0, Math.min(1, p.maxAlpha * (0.6 + 0.4 * Math.sin(p.pulse))));

        // Respawn if off screen
        if (p.y < -15 || p.x < -15 || p.x > w + 15) {
          this._particles[i] = this._createParticle(false);
          continue;
        }

        // Render glowing ember
        this._ctx.beginPath();
        this._ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        this._ctx.fillStyle = `rgba(${p.color}, ${currentAlpha})`;
        this._ctx.shadowColor = `rgb(${p.color})`;
        this._ctx.shadowBlur  = p.size * 3;
        this._ctx.fill();
      }

      this._animId = requestAnimationFrame(render);
    };

    this._animId = requestAnimationFrame(render);
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Event Attachments
  // ════════════════════════════════════════════════════════════════════════════

  _attachEvents() {
    // Sound FX on all buttons
    this.el.addEventListener('mouseover', (e) => {
      const btn = e.target.closest('button, .dr-event-card, .dr-currency-badge');
      if (btn) SoundFX.hover();
    });

    // 1. Navigation Buttons (Left menu)
    const nav = this.el.querySelector('.dr-menu-nav');
    if (nav) {
      nav.addEventListener('click', (e) => {
        const btn = e.target.closest('.dr-menu-btn');
        if (!btn) return;
        const action = btn.dataset.action;
        SoundFX.click();
        this._handleNavigation(action);
      });
    }

    // 2. Giant START GAME Button (Bottom-right)
    const startBtn = this.el.querySelector('#dr-btn-start-game');
    if (startBtn) {
      startBtn.addEventListener('click', () => {
        SoundFX.start();
        this._triggerStartGameAnimation();
      });
    }

    // 3. Edit Player Name
    const editNameBtn = this.el.querySelector('#dr-btn-edit-name');
    if (editNameBtn) {
      editNameBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        SoundFX.click();
        this._openNameModal();
      });
    }

    // 4. Quick Currency Buttons (+)
    const addCoinsBtn = this.el.querySelector('#dr-add-coins');
    if (addCoinsBtn) {
      addCoinsBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        SoundFX.click();
        this._addCurrency('coins', 10000);
      });
    }

    const addGemsBtn = this.el.querySelector('#dr-add-gems');
    if (addGemsBtn) {
      addGemsBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        SoundFX.click();
        this._addCurrency('gems', 1000);
      });
    }

    // 5. Mail Button
    const mailBtn = this.el.querySelector('#dr-btn-mail');
    if (mailBtn) {
      mailBtn.addEventListener('click', () => {
        SoundFX.click();
        this._openMailModal();
      });
    }

    // 6. Friends Button
    const friendsBtn = this.el.querySelector('#dr-btn-friends');
    if (friendsBtn) {
      friendsBtn.addEventListener('click', () => {
        SoundFX.click();
        this._openFriendsModal();
      });
    }

    // 7. Settings Button (Top-Right)
    const settingsBtn = this.el.querySelector('#dr-btn-settings');
    if (settingsBtn) {
      settingsBtn.addEventListener('click', () => {
        SoundFX.click();
        EventBus.emit('ui:showSettings');
      });
    }

    // 8. Event Card Click
    const eventCard = this.el.querySelector('#dr-event-card');
    if (eventCard) {
      eventCard.addEventListener('click', () => {
        SoundFX.click();
        this._openEventModal();
      });
    }
  }

  _handleNavigation(action) {
    switch (action) {
      case 'play':
        this._triggerStartGameAnimation();
        break;
      case 'upgrades':
        EventBus.emit('ui:showUpgrades');
        break;
      case 'collection':
        EventBus.emit('ui:showCollection');
        break;
      case 'achievements':
        EventBus.emit('ui:showAchievements');
        break;
      case 'settings':
        EventBus.emit('ui:showSettings');
        break;
    }
  }

  _triggerStartGameAnimation() {
    // Cinematic flash effect before starting
    const flash = document.createElement('div');
    flash.className = 'dr-screen-flash';
    this.el.appendChild(flash);
    setTimeout(() => {
      EventBus.emit('ui:startGame');
      setTimeout(() => flash.remove(), 400);
    }, 180);
  }

  _addCurrency(type, amount) {
    if (type === 'coins') {
      this.gameState.persistent.coins = (this.gameState.persistent.coins || 0) + amount;
      notify.show(`+${amount.toLocaleString()} Soul Coins Claimed!`, 'success', 2500);
    } else {
      this.gameState.persistent.gems = (this.gameState.persistent.gems || 0) + amount;
      notify.show(`+${amount.toLocaleString()} Gems Claimed!`, 'achievement', 2500);
    }
    this.gameState.savePersistent();
    this.updateStats();
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Modals & Micro-Interactions
  // ════════════════════════════════════════════════════════════════════════════

  _openNameModal() {
    const current = this.gameState.persistent.playerName || 'Marin OP';
    const name = prompt('Enter your Warrior Name:', current);
    if (name && name.trim().length > 0) {
      this.gameState.persistent.playerName = name.trim().slice(0, 16);
      this.gameState.savePersistent();
      this.updateStats();
      notify.show(`Warrior name changed to "${this.gameState.persistent.playerName}"`, 'info', 2000);
    }
  }

  _openMailModal() {
    this._showCustomModal({
      title: 'DUNGEON MAILBOX',
      subtitle: 'Official Notices & Supply Drops',
      content: `
        <div style="display:flex; flex-direction:column; gap:12px; text-align:left; max-height:280px; overflow-y:auto; padding-right:6px;">
          <div style="background:#13121B; border:1px solid #302C3A; padding:12px; border-radius:6px;">
            <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
              <strong style="color:#F5F3F7; font-size:0.9rem;">🩸 Blood Moon Advent Gift</strong>
              <span style="color:#A855F7; font-size:0.75rem;">Active</span>
            </div>
            <p style="color:#A5A1AE; font-size:0.8rem; margin:0 0 8px;">The Dark Castle awakens. Accept these supplies to aid your descent.</p>
            <div style="color:#FBBF24; font-size:0.8rem; font-weight:600;">Reward: 5,000 Coins + 200 Gems</div>
          </div>
          <div style="background:#13121B; border:1px solid #302C3A; padding:12px; border-radius:6px;">
            <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
              <strong style="color:#F5F3F7; font-size:0.9rem;">⚔️ Guild War Victory Supplies</strong>
              <span style="color:#4ADE80; font-size:0.75rem;">Claimed</span>
            </div>
            <p style="color:#A5A1AE; font-size:0.8rem; margin:0;">Congratulations on defeating the Dungeon Boss!</p>
          </div>
        </div>
      `,
      confirmText: 'CLAIM ALL REWARDS',
      onConfirm: () => {
        this._addCurrency('coins', 5000);
        this._addCurrency('gems', 200);
      }
    });
  }

  _openFriendsModal() {
    this._showCustomModal({
      title: 'PARTY & COMPANIONS',
      subtitle: 'Summon Allies to Boost Combat Power',
      content: `
        <div style="display:flex; flex-direction:column; gap:10px; text-align:left; max-height:260px; overflow-y:auto;">
          <div style="display:flex; align-items:center; justify-content:space-between; background:#13121B; border:1px solid #302C3A; padding:10px 14px; border-radius:6px;">
            <div style="display:flex; align-items:center; gap:10px;">
              <div style="width:10px; height:10px; border-radius:50%; background:#4ADE80; box-shadow:0 0 8px #4ADE80;"></div>
              <div>
                <div style="color:#F5F3F7; font-weight:600; font-size:0.85rem;">ShadowBlade_99</div>
                <div style="color:#A5A1AE; font-size:0.75rem;">Level 95 · In Dungeon (Wave 12)</div>
              </div>
            </div>
            <button class="dr-modal-sub-btn" onclick="alert('Summon request sent!')">INVITE</button>
          </div>
          <div style="display:flex; align-items:center; justify-content:space-between; background:#13121B; border:1px solid #302C3A; padding:10px 14px; border-radius:6px;">
            <div style="display:flex; align-items:center; gap:10px;">
              <div style="width:10px; height:10px; border-radius:50%; background:#4ADE80; box-shadow:0 0 8px #4ADE80;"></div>
              <div>
                <div style="color:#F5F3F7; font-weight:600; font-size:0.85rem;">CrimsonMage</div>
                <div style="color:#A5A1AE; font-size:0.75rem;">Level 88 · Lobby</div>
              </div>
            </div>
            <button class="dr-modal-sub-btn" onclick="alert('Summon request sent!')">INVITE</button>
          </div>
        </div>
      `,
      confirmText: 'CLOSE',
      onConfirm: () => {}
    });
  }

  _openEventModal() {
    this._showCustomModal({
      title: 'BLOOD MOON DESCENT',
      subtitle: 'Limited-Time Event · Ends in 6 Days',
      content: `
        <div style="text-align:left;">
          <div style="width:100%; height:130px; border-radius:8px; overflow:hidden; margin-bottom:14px; border:1px solid #EF4444; position:relative;">
            <img src="assets/event_card.png" style="width:100%; height:100%; object-fit:cover;" onerror="this.src='assets/character.png'" />
            <div style="position:absolute; inset:0; background:linear-gradient(0deg, rgba(9,9,13,0.85) 0%, transparent 60%);"></div>
            <span style="position:absolute; bottom:8px; left:12px; color:#EF4444; font-weight:700; font-size:0.85rem; letter-spacing:0.1em;">EVENT OBJECTIVES</span>
          </div>
          <div style="display:flex; flex-direction:column; gap:8px; font-size:0.8rem; color:#A5A1AE;">
            <div style="display:flex; justify-content:space-between; background:#13121B; padding:8px 12px; border-radius:4px; border-left:3px solid #4ADE80;">
              <span>Slay 25 Dungeon Slimes</span>
              <span style="color:#4ADE80; font-weight:600;">COMPLETED ✓</span>
            </div>
            <div style="display:flex; justify-content:space-between; background:#13121B; padding:8px 12px; border-radius:4px; border-left:3px solid #EF4444;">
              <span>Reach 1,000m in a single run</span>
              <span style="color:#EF4444; font-weight:600;">991m / 1000m</span>
            </div>
            <div style="display:flex; justify-content:space-between; background:#13121B; padding:8px 12px; border-radius:4px; border-left:3px solid #EF4444;">
              <span>Defeat the Demon Lord Boss</span>
              <span style="color:#FBBF24; font-weight:600;">In Progress</span>
            </div>
          </div>
        </div>
      `,
      confirmText: 'CLAIM EVENT PASS',
      onConfirm: () => {
        this._addCurrency('gems', 500);
      }
    });
  }

  _showCustomModal({ title, subtitle, content, confirmText, onConfirm }) {
    const overlay = document.createElement('div');
    overlay.className = 'dr-modal-overlay';
    overlay.innerHTML = `
      <div class="dr-modal-box">
        <div class="dr-modal-crest"></div>
        <h2 class="dr-modal-title">${title}</h2>
        <p class="dr-modal-subtitle">${subtitle}</p>
        <div class="dr-modal-body">${content}</div>
        <div class="dr-modal-actions">
          <button class="dr-modal-btn dr-modal-btn-confirm" id="dr-modal-btn-confirm">${confirmText || 'CONFIRM'}</button>
          <button class="dr-modal-btn dr-modal-btn-close" id="dr-modal-btn-close">CLOSE</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('active'));

    const close = () => {
      overlay.classList.remove('active');
      setTimeout(() => overlay.remove(), 250);
    };

    overlay.querySelector('#dr-modal-btn-confirm').onclick = () => {
      onConfirm?.();
      close();
    };
    overlay.querySelector('#dr-modal-btn-close').onclick = close;
    overlay.onclick = (e) => {
      if (e.target === overlay) close();
    };
  }

  // ════════════════════════════════════════════════════════════════════════════
  // CSS Styles Injection
  // ════════════════════════════════════════════════════════════════════════════

  _injectStyles() {
    if (document.getElementById('dr-redesign-styles')) return;

    const style = document.createElement('style');
    style.id = 'dr-redesign-styles';
    style.textContent = `

/* ==========================================================================
   DUNGEON RUNNER — HOME SCREEN REDESIGN STYLES
   Visual Target: Dark Fantasy Anime UI (Reference media_1795300106086_13b63300)
   ========================================================================== */

#screen-main-menu {
  position: absolute;
  inset: 0;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  background-color: #09090D;
  user-select: none;
  font-family: 'Inter', system-ui, -apple-system, sans-serif;
  color: #F5F3F7;
  display: none;
}

#screen-main-menu.active {
  display: block;
}

/* ── Fullscreen Backdrop ─────────────────────────────────────────────────── */

.dr-stage-backdrop {
  position: absolute;
  inset: 0;
  background-image: url('assets/home_bg_clean.jpg');
  background-size: cover;
  background-position: center center;
  background-repeat: no-repeat;
  z-index: 1;
  transform: scale(1.01);
  transition: transform 6s ease;
}

/* ── Embers Particle Canvas ──────────────────────────────────────────────── */

.dr-embers-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 2;
}

/* ── Atmospheric Vignette Overlay ────────────────────────────────────────── */

.dr-vignette-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 3;
  background:
    radial-gradient(ellipse 110% 90% at 50% 50%, transparent 40%, rgba(9, 9, 13, 0.75) 100%),
    linear-gradient(180deg, rgba(9, 9, 13, 0.4) 0%, transparent 15%, transparent 80%, rgba(9, 9, 13, 0.85) 100%),
    linear-gradient(90deg, rgba(9, 9, 13, 0.6) 0%, transparent 35%);
}

/* ══════════════════════════════════════════════════════════════════════════
   TOP BAR
   ══════════════════════════════════════════════════════════════════════════ */

.dr-topbar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 90px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 28px;
  z-index: 10;
  pointer-events: auto;
}

/* ── Top-Left: Player Profile ────────────────────────────────────────────── */

.dr-profile {
  display: flex;
  align-items: center;
  gap: 14px;
  background: rgba(17, 17, 25, 0.85);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(185, 28, 28, 0.4);
  border-radius: 8px;
  padding: 8px 16px 8px 10px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.6), inset 0 0 10px rgba(185, 28, 28, 0.15);
  cursor: pointer;
  transition: all 200ms ease;
}

.dr-profile:hover {
  border-color: rgba(239, 68, 68, 0.7);
  box-shadow: 0 4px 25px rgba(239, 68, 68, 0.25), inset 0 0 15px rgba(185, 28, 28, 0.25);
  transform: translateY(-1px);
}

.dr-avatar-frame {
  position: relative;
  width: 54px;
  height: 54px;
  border-radius: 6px;
  border: 2px solid #B91C1C;
  overflow: hidden;
  background: #09090D;
  box-shadow: 0 0 12px rgba(185, 28, 28, 0.6);
  flex-shrink: 0;
}

.dr-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.dr-avatar-crest {
  position: absolute;
  inset: 0;
  border: 1px solid rgba(255, 255, 255, 0.15);
  pointer-events: none;
}

.dr-profile-details {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.dr-profile-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dr-player-name {
  font-family: 'Cinzel', serif;
  font-weight: 700;
  font-size: 1.05rem;
  letter-spacing: 0.05em;
  color: #F5F3F7;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.8);
}

.dr-edit-name-btn {
  background: transparent;
  border: none;
  color: #A5A1AE;
  cursor: pointer;
  padding: 2px;
  display: flex;
  align-items: center;
  transition: color 150ms ease, transform 150ms ease;
}

.dr-edit-name-btn:hover {
  color: #EF4444;
  transform: scale(1.15);
}

.dr-profile-level-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.dr-player-level {
  font-size: 0.75rem;
  font-weight: 700;
  color: #C084FC;
  letter-spacing: 0.05em;
}

.dr-xp-track {
  width: 110px;
  height: 5px;
  background: rgba(48, 44, 58, 0.8);
  border-radius: 3px;
  overflow: hidden;
  margin-top: 2px;
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.dr-xp-fill {
  height: 100%;
  background: linear-gradient(90deg, #A855F7, #EF4444);
  box-shadow: 0 0 6px #A855F7;
  transition: width 300ms ease;
}

/* ── Top-Right: Currencies & Quick Action Badges ──────────────────────────── */

.dr-topbar-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.dr-currency-badge {
  display: flex;
  align-items: center;
  gap: 8px;
  background: rgba(17, 17, 25, 0.88);
  backdrop-filter: blur(8px);
  border-radius: 20px;
  padding: 6px 6px 6px 12px;
  border: 1px solid rgba(48, 44, 58, 0.8);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.5);
  transition: border-color 200ms ease, transform 150ms ease;
}

.dr-currency-coins {
  border-color: rgba(251, 191, 36, 0.35);
}

.dr-currency-coins:hover {
  border-color: rgba(251, 191, 36, 0.8);
  box-shadow: 0 0 15px rgba(251, 191, 36, 0.25);
}

.dr-currency-gems {
  border-color: rgba(168, 85, 247, 0.35);
}

.dr-currency-gems:hover {
  border-color: rgba(168, 85, 247, 0.8);
  box-shadow: 0 0 15px rgba(168, 85, 247, 0.25);
}

.dr-currency-icon {
  display: flex;
  align-items: center;
  filter: drop-shadow(0 0 4px rgba(255, 255, 255, 0.2));
}

.dr-currency-val {
  font-family: 'Cinzel', serif;
  font-weight: 700;
  font-size: 0.92rem;
  letter-spacing: 0.04em;
  color: #F5F3F7;
  min-width: 55px;
}

.dr-currency-add {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: none;
  background: rgba(255, 255, 255, 0.12);
  color: #F5F3F7;
  font-size: 0.85rem;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 150ms ease, transform 150ms ease;
}

.dr-currency-coins .dr-currency-add:hover {
  background: #F59E0B;
  color: #09090D;
  transform: scale(1.15);
}

.dr-currency-gems .dr-currency-add:hover {
  background: #A855F7;
  color: #09090D;
  transform: scale(1.15);
}

.dr-action-btn {
  width: 38px;
  height: 38px;
  border-radius: 8px;
  background: rgba(17, 17, 25, 0.88);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(48, 44, 58, 0.8);
  color: #A5A1AE;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  position: relative;
  transition: all 180ms ease;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.4);
}

.dr-action-btn:hover {
  color: #F5F3F7;
  border-color: #EF4444;
  box-shadow: 0 0 15px rgba(239, 68, 68, 0.35);
  transform: translateY(-2px);
}

.dr-notification-pip {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #EF4444;
  box-shadow: 0 0 6px #EF4444;
  animation: dr-pip-pulse 2s infinite ease-in-out;
}

@keyframes dr-pip-pulse {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.4); opacity: 0.7; }
}

/* ══════════════════════════════════════════════════════════════════════════
   MAIN CONTENT GRID
   ══════════════════════════════════════════════════════════════════════════ */

.dr-content-grid {
  position: absolute;
  top: 90px;
  bottom: 80px;
  left: 0;
  right: 0;
  padding: 10px 32px;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  pointer-events: none;
  z-index: 5;
}

/* ── Left Column: Logo & Menu Buttons ────────────────────────────────────── */

.dr-left-column {
  width: clamp(260px, 25vw, 320px);
  display: flex;
  flex-direction: column;
  gap: 20px;
  pointer-events: auto;
}

/* ── Brand Box ───────────────────────────────────────────────────────────── */

.dr-brand-box {
  position: relative;
  margin-bottom: 4px;
}

.dr-title-crest {
  position: absolute;
  top: -15px;
  left: -20px;
  width: 90px;
  height: 90px;
  background: radial-gradient(circle, rgba(185, 28, 28, 0.25) 0%, transparent 70%);
  pointer-events: none;
}

.dr-logo-title {
  display: flex;
  flex-direction: column;
  margin: 0;
  line-height: 0.95;
  text-shadow: 0 4px 20px rgba(0, 0, 0, 0.9);
}

.dr-logo-dungeon {
  font-family: 'Cinzel', serif;
  font-weight: 700;
  font-size: clamp(2rem, 3.2vw, 2.75rem);
  letter-spacing: 0.08em;
  color: #ECE9F1;
  background: linear-gradient(180deg, #FFFFFF 0%, #D1D0D8 60%, #9C98A6 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  filter: drop-shadow(0 2px 10px rgba(0, 0, 0, 0.9));
}

.dr-logo-runner {
  font-family: 'Cinzel', serif;
  font-weight: 900;
  font-style: italic;
  font-size: clamp(2.3rem, 3.8vw, 3.2rem);
  letter-spacing: 0.04em;
  color: #EF4444;
  background: linear-gradient(180deg, #F87171 0%, #DC2626 45%, #991B1B 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  filter: drop-shadow(0 0 15px rgba(239, 68, 68, 0.65));
  transform: skewX(-6deg);
}

.dr-tagline-wrapper {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
}

.dr-tagline-line {
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, rgba(239, 68, 68, 0.8), transparent);
}

.dr-brand-box .dr-tagline-line:last-child {
  background: linear-gradient(270deg, rgba(239, 68, 68, 0.8), transparent);
}

.dr-logo-tagline {
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.26em;
  text-transform: uppercase;
  color: #C5BFCB;
  margin: 0;
  white-space: nowrap;
}

/* ── Menu Navigation Items ───────────────────────────────────────────────── */

.dr-menu-nav {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
}

.dr-menu-btn {
  position: relative;
  display: flex;
  align-items: center;
  gap: 14px;
  height: 48px;
  padding: 0 18px;
  background: rgba(17, 17, 25, 0.88);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(48, 44, 58, 0.85);
  border-radius: 6px;
  color: #C5BFCB;
  font-family: 'Inter', system-ui, sans-serif;
  font-size: 0.88rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  cursor: pointer;
  outline: none;
  transition: all 200ms cubic-bezier(0.16, 1, 0.3, 1);
  box-shadow: 0 3px 12px rgba(0, 0, 0, 0.5);
  clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%);
}

.dr-menu-btn:hover {
  background: rgba(26, 25, 38, 0.95);
  border-color: rgba(239, 68, 68, 0.6);
  color: #F5F3F7;
  transform: translateX(6px);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.6), 0 0 15px rgba(239, 68, 68, 0.2);
}

.dr-menu-btn:active {
  transform: translateX(3px) scale(0.99);
}

.dr-btn-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #A5A1AE;
  transition: color 200ms ease, transform 200ms ease;
}

.dr-menu-btn:hover .dr-btn-icon {
  color: #EF4444;
  transform: scale(1.1);
}

.dr-btn-label {
  flex: 1;
  text-align: left;
}

/* ── PLAY Button (Highlighted Crimson Banner) ────────────────────────────── */

.dr-menu-btn--play {
  height: 56px;
  padding: 0 20px;
  background: linear-gradient(90deg, rgba(185, 28, 28, 0.92) 0%, rgba(139, 21, 21, 0.95) 50%, rgba(85, 12, 12, 0.9) 100%);
  border: 1.5px solid #EF4444;
  border-radius: 8px;
  color: #FFFFFF;
  box-shadow: 0 4px 25px rgba(239, 68, 68, 0.5), inset 0 0 15px rgba(239, 68, 68, 0.35);
  clip-path: polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%);
  animation: dr-play-pulse 2.8s infinite ease-in-out;
}

@keyframes dr-play-pulse {
  0%, 100% {
    box-shadow: 0 4px 25px rgba(239, 68, 68, 0.45), inset 0 0 15px rgba(239, 68, 68, 0.3);
  }
  50% {
    box-shadow: 0 4px 35px rgba(239, 68, 68, 0.75), inset 0 0 22px rgba(239, 68, 68, 0.5);
  }
}

.dr-menu-btn--play:hover {
  background: linear-gradient(90deg, rgba(220, 38, 38, 0.95) 0%, rgba(165, 25, 25, 0.98) 50%, rgba(100, 15, 15, 0.95) 100%);
  border-color: #FCA5A5;
  color: #FFFFFF;
  transform: translateX(8px);
  box-shadow: 0 6px 35px rgba(239, 68, 68, 0.8), inset 0 0 25px rgba(255, 150, 150, 0.5);
}

.dr-btn-icon--swords {
  color: #FFFFFF;
  filter: drop-shadow(0 0 6px rgba(255, 255, 255, 0.7));
}

.dr-btn-label--play {
  font-family: 'Cinzel', serif;
  font-size: 1.25rem;
  font-weight: 900;
  letter-spacing: 0.16em;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.8);
}

.dr-btn-chevron {
  display: flex;
  align-items: center;
  color: rgba(255, 255, 255, 0.8);
  transition: transform 200ms ease;
}

.dr-menu-btn--play:hover .dr-btn-chevron {
  transform: translateX(4px);
  color: #FFFFFF;
}

/* ── Right Column: Limited Event Card ────────────────────────────────────── */

.dr-right-column {
  pointer-events: auto;
}

.dr-event-card {
  width: clamp(190px, 19vw, 230px);
  background: rgba(17, 17, 25, 0.9);
  backdrop-filter: blur(8px);
  border: 1.5px solid #EF4444;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 6px 25px rgba(0, 0, 0, 0.8), 0 0 20px rgba(239, 68, 68, 0.35);
  cursor: pointer;
  position: relative;
  transition: all 250ms cubic-bezier(0.16, 1, 0.3, 1);
  clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px));
}

.dr-event-card:hover {
  transform: translateY(-4px) scale(1.02);
  border-color: #FCA5A5;
  box-shadow: 0 10px 35px rgba(0, 0, 0, 0.9), 0 0 30px rgba(239, 68, 68, 0.6);
}

.dr-event-frame {
  display: flex;
  flex-direction: column;
}

.dr-event-art-box {
  width: 100%;
  height: 115px;
  position: relative;
  overflow: hidden;
  background: #09090D;
}

.dr-event-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 400ms ease;
}

.dr-event-card:hover .dr-event-img {
  transform: scale(1.08);
}

.dr-event-art-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(239, 68, 68, 0.1) 0%, rgba(9, 9, 13, 0.85) 100%);
}

.dr-event-info {
  padding: 8px 12px 10px;
  background: #111119;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.dr-event-title-banner {
  display: flex;
  align-items: center;
}

.dr-event-title-text {
  font-family: 'Cinzel', serif;
  font-weight: 800;
  font-size: 0.92rem;
  letter-spacing: 0.08em;
  color: #EF4444;
  text-shadow: 0 0 10px rgba(239, 68, 68, 0.6);
}

.dr-event-timer-badge {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.7rem;
  font-weight: 600;
  color: #A5A1AE;
}

.dr-timer-icon {
  font-size: 0.75rem;
  color: #EF4444;
}

/* ══════════════════════════════════════════════════════════════════════════
   BOTTOM BAR
   ══════════════════════════════════════════════════════════════════════════ */

.dr-bottombar {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 80px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 32px;
  z-index: 10;
  pointer-events: auto;
}

/* ── Bottom-Left: Stats Pill ─────────────────────────────────────────────── */

.dr-stats-pill {
  display: flex;
  align-items: center;
  gap: 18px;
  background: rgba(14, 14, 20, 0.92);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(48, 44, 58, 0.8);
  border-radius: 28px;
  padding: 8px 22px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.6);
}

.dr-stat-group {
  display: flex;
  align-items: center;
  gap: 10px;
}

.dr-stat-icon-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
}

.dr-stat-text-wrap {
  display: flex;
  flex-direction: column;
}

.dr-stat-label {
  font-size: 0.62rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #706C7A;
  text-transform: uppercase;
}

.dr-stat-number {
  font-family: 'Cinzel', serif;
  font-size: 1.05rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: #F5F3F7;
}

.dr-stat-divider {
  width: 1px;
  height: 26px;
  background: rgba(48, 44, 58, 0.7);
}

/* ── Bottom-Right: Massive Crimson "START GAME" Button ───────────────────── */

.dr-start-game-btn {
  position: relative;
  display: flex;
  align-items: center;
  gap: 14px;
  height: 58px;
  padding: 0 24px 0 36px;
  background: linear-gradient(135deg, #DC2626 0%, #991B1B 50%, #450A0A 100%);
  border: 1.5px solid #EF4444;
  border-radius: 4px;
  cursor: pointer;
  outline: none;
  clip-path: polygon(14% 0%, 100% 0%, 86% 100%, 0% 100%);
  box-shadow: 0 0 35px rgba(239, 68, 68, 0.75), inset 0 0 25px rgba(255, 120, 120, 0.35);
  transition: all 220ms cubic-bezier(0.16, 1, 0.3, 1);
  animation: dr-start-pulse 2.4s infinite ease-in-out;
}

@keyframes dr-start-pulse {
  0%, 100% {
    box-shadow: 0 0 30px rgba(239, 68, 68, 0.7), inset 0 0 20px rgba(255, 120, 120, 0.3);
  }
  50% {
    box-shadow: 0 0 45px rgba(239, 68, 68, 0.95), inset 0 0 30px rgba(255, 160, 160, 0.5);
  }
}

.dr-start-game-btn:hover {
  transform: translateY(-2px) scale(1.03);
  background: linear-gradient(135deg, #EF4444 0%, #B91C1C 50%, #5C0B0B 100%);
  border-color: #FCA5A5;
  box-shadow: 0 0 50px rgba(239, 68, 68, 1), inset 0 0 35px rgba(255, 180, 180, 0.6);
}

.dr-start-game-btn:active {
  transform: translateY(1px) scale(0.98);
}

.dr-start-btn-label {
  font-family: 'Cinzel', serif;
  font-size: 1.35rem;
  font-weight: 900;
  font-style: italic;
  letter-spacing: 0.12em;
  color: #FFFFFF;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.8), 0 0 15px rgba(255, 200, 200, 0.6);
  white-space: nowrap;
}

.dr-start-star-crest {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  filter: drop-shadow(0 0 8px rgba(255, 255, 255, 0.8));
  transition: transform 300ms ease;
}

.dr-start-game-btn:hover .dr-start-star-crest {
  transform: rotate(45deg) scale(1.15);
}

.dr-star-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

/* ── Screen Flash Transition ─────────────────────────────────────────────── */

.dr-screen-flash {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 75% 75%, rgba(239, 68, 68, 0.85) 0%, rgba(9, 9, 13, 0.95) 100%);
  z-index: 100;
  pointer-events: none;
  animation: dr-flash-anim 400ms ease-out forwards;
}

@keyframes dr-flash-anim {
  0% { opacity: 0; }
  35% { opacity: 0.9; }
  100% { opacity: 0; }
}

/* ══════════════════════════════════════════════════════════════════════════
   INTERACTIVE MODAL OVERLAYS
   ══════════════════════════════════════════════════════════════════════════ */

.dr-modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(9, 9, 13, 0.85);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
  opacity: 0;
  pointer-events: none;
  transition: opacity 200ms ease;
}

.dr-modal-overlay.active {
  opacity: 1;
  pointer-events: auto;
}

.dr-modal-box {
  background: #171720;
  border: 1px solid #EF4444;
  border-radius: 10px;
  width: 90%;
  max-width: 440px;
  padding: 28px 24px 22px;
  text-align: center;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.9), 0 0 25px rgba(239, 68, 68, 0.35);
  transform: scale(0.95);
  transition: transform 200ms cubic-bezier(0.16, 1, 0.3, 1);
}

.dr-modal-overlay.active .dr-modal-box {
  transform: scale(1);
}

.dr-modal-crest {
  width: 36px;
  height: 2px;
  background: #EF4444;
  margin: 0 auto 14px;
}

.dr-modal-title {
  font-family: 'Cinzel', serif;
  font-size: 1.25rem;
  font-weight: 700;
  color: #F5F3F7;
  letter-spacing: 0.08em;
  margin: 0 0 4px;
}

.dr-modal-subtitle {
  font-size: 0.8rem;
  color: #A5A1AE;
  margin: 0 0 18px;
}

.dr-modal-body {
  margin-bottom: 22px;
}

.dr-modal-actions {
  display: flex;
  gap: 12px;
  justify-content: center;
}

.dr-modal-btn {
  padding: 9px 20px;
  border-radius: 6px;
  font-size: 0.82rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  cursor: pointer;
  transition: all 150ms ease;
}

.dr-modal-btn-confirm {
  background: linear-gradient(135deg, #DC2626, #991B1B);
  border: 1px solid #EF4444;
  color: #FFFFFF;
  box-shadow: 0 0 12px rgba(239, 68, 68, 0.4);
}

.dr-modal-btn-confirm:hover {
  background: #EF4444;
  box-shadow: 0 0 18px rgba(239, 68, 68, 0.7);
}

.dr-modal-btn-close {
  background: #20202B;
  border: 1px solid #302C3A;
  color: #A5A1AE;
}

.dr-modal-btn-close:hover {
  background: #302C3A;
  color: #F5F3F7;
}

.dr-modal-sub-btn {
  background: #A855F7;
  border: none;
  border-radius: 4px;
  color: #FFFFFF;
  font-size: 0.75rem;
  font-weight: 700;
  padding: 6px 12px;
  cursor: pointer;
}

.dr-modal-sub-btn:hover {
  background: #C084FC;
}

/* ══════════════════════════════════════════════════════════════════════════
   RESPONSIVE DESIGN ADAPTATIONS
   ══════════════════════════════════════════════════════════════════════════ */

@media (max-width: 1024px) {
  .dr-topbar { padding: 12px 20px; }
  .dr-content-grid { padding: 10px 20px; }
  .dr-bottombar { padding: 10px 20px; }
  .dr-event-card { width: 180px; }
}

@media (max-width: 768px) {
  .dr-right-column { display: none; }
  .dr-stats-pill { padding: 6px 14px; gap: 10px; }
  .dr-stat-label { font-size: 0.55rem; }
  .dr-stat-number { font-size: 0.85rem; }
  .dr-start-game-btn { height: 50px; padding: 0 18px 0 26px; }
  .dr-start-btn-label { font-size: 1.1rem; }
  .dr-menu-btn { height: 44px; font-size: 0.82rem; }
  .dr-menu-btn--play { height: 50px; font-size: 0.95rem; }
}

    `;

    document.head.appendChild(style);
    this._styleTag = style;
  }
}
