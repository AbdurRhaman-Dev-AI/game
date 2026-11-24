/**
 * GameState.js — Central game state singleton
 * All game state lives here. UI and game logic subscribe via on/off/emit.
 */

const GameState = {
  // ── Phase ────────────────────────────────────────────────────
  /** @type {'loading'|'menu'|'playing'|'paused'|'gameover'} */
  phase: 'loading',

  // ── Player ───────────────────────────────────────────────────
  player: {
    health:    100,
    maxHealth: 100,
    magic:     100,
    maxMagic:  100,
    x: 0,
    y: 0,
  },

  // ── Current Run ──────────────────────────────────────────────
  run: {
    score:            0,
    distance:         0,
    coinsCollected:   0,
    enemiesDefeated:  0,
    startTime:        null,
  },

  // ── Boss ─────────────────────────────────────────────────────
  boss: {
    active:    false,
    name:      '',
    health:    0,
    maxHealth: 0,
  },

  // ── Persistent (saved to localStorage) ───────────────────────
  persistent: {
    playerName:           'Marin OP',
    level:                99,
    xp:                   7850,
    maxXp:                10000,
    coins:                67,
    gems:                 9999,
    bestDistance:         991,
    totalEnemiesDefeated: 4,
    upgrades:             {},
    achievements:         {},
    collection:           {},
  },

  // ── Settings ─────────────────────────────────────────────────
  settings: {
    masterVolume:     0.8,
    musicVolume:      0.6,
    sfxVolume:        0.8,
    muted:            false,
    screenShake:      true,
    particles:        true,
    damageIndicators: true,
    fullscreen:       false,
  },

  // ── Internal listener registry ────────────────────────────────
  /** @type {Map<string, Set<Function>>} */
  listeners: new Map(),

  // ══════════════════════════════════════════════════════════════
  // Event system
  // ══════════════════════════════════════════════════════════════

  /**
   * Register a listener for a named event.
   * @param {string} event
   * @param {Function} fn
   */
  on(event, fn) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(fn);
  },

  /**
   * Remove a previously registered listener.
   * @param {string} event
   * @param {Function} fn
   */
  off(event, fn) {
    const set = this.listeners.get(event);
    if (set) set.delete(fn);
  },

  /**
   * Notify all listeners for the given event.
   * @param {string} event
   * @param {*} data
   */
  emit(event, data) {
    const set = this.listeners.get(event);
    if (set) {
      set.forEach(fn => {
        try { fn(data); } catch (err) { console.error(`GameState.emit(${event}) error:`, err); }
      });
    }
  },

  // ══════════════════════════════════════════════════════════════
  // Property accessors (dot-path)
  // ══════════════════════════════════════════════════════════════

  /**
   * Set a nested property by dot-path string, then emit stateChange.
   * Example: GameState.set('player.health', 80)
   * @param {string} path
   * @param {*} value
   */
  set(path, value) {
    const keys = path.split('.');
    let obj = this;
    for (let i = 0; i < keys.length - 1; i++) {
      if (obj[keys[i]] === undefined || obj[keys[i]] === null) {
        console.warn(`GameState.set: missing key "${keys[i]}" in path "${path}"`);
        return;
      }
      obj = obj[keys[i]];
    }
    const lastKey = keys[keys.length - 1];
    obj[lastKey] = value;
    this.emit('stateChange', { path, value });
  },

  /**
   * Get a nested property by dot-path string.
   * Example: GameState.get('player.health')
   * @param {string} path
   * @returns {*}
   */
  get(path) {
    const keys = path.split('.');
    let obj = this;
    for (const key of keys) {
      if (obj === undefined || obj === null) return undefined;
      obj = obj[key];
    }
    return obj;
  },

  // ══════════════════════════════════════════════════════════════
  // Persistence
  // ══════════════════════════════════════════════════════════════

  /** Load persistent data from localStorage and merge into this.persistent. */
  loadPersistent() {
    try {
      const raw = localStorage.getItem('dungeon-runner-save');
      if (!raw) return;
      const saved = JSON.parse(raw);
      // Deep merge — only override keys that exist in the saved data
      this.persistent = { ...this.persistent, ...saved };
    } catch (err) {
      console.warn('GameState.loadPersistent: failed to load save data:', err);
    }
  },

  /** Save this.persistent to localStorage. */
  savePersistent() {
    try {
      localStorage.setItem('dungeon-runner-save', JSON.stringify(this.persistent));
    } catch (err) {
      console.warn('GameState.savePersistent: failed to save:', err);
    }
  },

  // ══════════════════════════════════════════════════════════════
  // Run management
  // ══════════════════════════════════════════════════════════════

  /** Reset all run-scoped stats and restore player to full health. */
  resetRun() {
    this.run = {
      score:           0,
      distance:        0,
      coinsCollected:  0,
      enemiesDefeated: 0,
      startTime:       Date.now(),
    };
    this.player.health = this.player.maxHealth;
    this.player.magic  = this.player.maxMagic;
    this.boss = {
      active:    false,
      name:      '',
      health:    0,
      maxHealth: 0,
    };
    this.emit('runReset', null);
  },
};

export default GameState;
