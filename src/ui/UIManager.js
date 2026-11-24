/**
 * UIManager.js — Central UI orchestrator
 * Manages screen lifecycles, active state transitions, and event routing.
 */

import GameState         from '../core/GameState.js';
import EventBus          from '../core/EventBus.js';

import LoadingScreen     from './screens/LoadingScreen.js';
import MainMenuScreen    from './screens/MainMenuScreen.js';
import HUDScreen         from './screens/HUDScreen.js';
import PauseScreen       from './screens/PauseScreen.js';
import GameOverScreen    from './screens/GameOverScreen.js';
import UpgradesScreen    from './screens/UpgradesScreen.js';
import CollectionScreen  from './screens/CollectionScreen.js';
import AchievementsScreen from './screens/AchievementsScreen.js';
import SettingsScreen    from './screens/SettingsScreen.js';
import { notifications } from './components/Notification.js';

export default class UIManager {
  constructor() {
    /** @type {Object.<string, {el: HTMLElement, init: Function, show?: Function, hide?: Function}>} */
    this.screens = {};
    this.activeScreen = null;
  }

  // ══════════════════════════════════════════════════════════════
  // Initialization
  // ══════════════════════════════════════════════════════════════

  init() {
    // 1. Initialize notifications container
    notifications.init();

    // 2. Register all screens with UIManager instance
    this.register('loading',      new LoadingScreen(this));
    this.register('main-menu',    new MainMenuScreen(this));
    this.register('hud',          new HUDScreen(this));
    this.register('pause',        new PauseScreen(this));
    this.register('game-over',    new GameOverScreen(this));
    this.register('upgrades',     new UpgradesScreen(this));
    this.register('collection',   new CollectionScreen(this));
    this.register('achievements', new AchievementsScreen(this));
    this.register('settings',     new SettingsScreen(this));

    // 3. Initialise each screen's DOM
    Object.values(this.screens).forEach(s => s.init());

    // 4. Wire up EventBus transitions
    EventBus.on('ui:startGame',       () => this._startGame());
    EventBus.on('ui:pause',           () => this._pauseGame());
    EventBus.on('ui:resume',          () => this._resumeGame());
    EventBus.on('ui:quitToMenu',      () => this.showMainMenu());
    EventBus.on('ui:showMenu',        () => this.showMainMenu());
    EventBus.on('ui:showUpgrades',    () => this.showUpgrades());
    EventBus.on('ui:showCollection',  () => this.showCollection());
    EventBus.on('ui:showAchievements',() => this.showAchievements());
    EventBus.on('ui:showSettings',    () => this.showSettings());
    EventBus.on('run:ended',          (stats) => this.showGameOver(stats));

    // 5. Phase-driven transitions
    GameState.on('stateChange', ({ path, value }) => {
      if (path === 'phase') this._onPhaseChange(value);
    });

    // Start on the loading screen
    this.showLoading();
  }

  // ══════════════════════════════════════════════════════════════
  // Screen registry
  // ══════════════════════════════════════════════════════════════

  register(name, screenInstance) {
    this.screens[name] = screenInstance;
  }

  // ══════════════════════════════════════════════════════════════
  // Visibility helpers
  // ══════════════════════════════════════════════════════════════

  hideAll() {
    Object.values(this.screens).forEach(s => {
      if (s.hide) {
        s.hide();
      } else if (s.el) {
        s.el.classList.remove('active');
      }
    });
  }

  showScreen(name) {
    this.hideAll();
    const screen = this.screens[name];
    if (!screen) {
      console.warn(`UIManager.showScreen: unknown screen "${name}"`);
      return;
    }

    if (screen.show) {
      screen.show();
    } else if (screen.el) {
      screen.el.classList.add('active');
    }
    this.activeScreen = name;
  }

  // ══════════════════════════════════════════════════════════════
  // Named transitions
  // ══════════════════════════════════════════════════════════════

  showLoading()      { if (GameState.phase !== 'loading') GameState.set('phase', 'loading'); this.showScreen('loading'); }
  showMainMenu()     { if (GameState.phase !== 'menu') GameState.set('phase', 'menu'); this.showScreen('main-menu'); }
  showHUD()          { this.showScreen('hud'); }
  showPause()        { this.screens['pause']?.show(); }
  showUpgrades()     { this.showScreen('upgrades'); }
  showCollection()   { this.showScreen('collection'); }
  showAchievements() { this.showScreen('achievements'); }
  showSettings()     { this.showScreen('settings'); }

  showGameOver(stats = {}) {
    this.hideAll();
    this.screens['game-over']?.show(stats);
    this.activeScreen = 'game-over';
  }

  // ══════════════════════════════════════════════════════════════
  // Internal event handlers
  // ══════════════════════════════════════════════════════════════

  _startGame() {
    GameState.resetRun();
    GameState.set('phase', 'playing');
    this.showHUD();
    EventBus.emit('game:start');
  }

  _pauseGame() {
    if (GameState.phase !== 'playing') return;
    GameState.set('phase', 'paused');
    this.showPause();
    EventBus.emit('game:pause');
  }

  _resumeGame() {
    if (GameState.phase !== 'paused') return;
    GameState.set('phase', 'playing');
    this.screens['pause']?.hide();
    this.showHUD();
    EventBus.emit('game:resume');
  }

  _onPhaseChange(phase) {
    switch (phase) {
      case 'loading':  this.showScreen('loading');   break;
      case 'menu':     this.showScreen('main-menu'); break;
      case 'playing':  this.showHUD();               break;
      case 'paused':   this.showPause();             break;
      case 'gameover':
        this.showGameOver({
          score:           GameState.run.score,
          distance:        GameState.run.distance,
          coinsCollected:  GameState.run.coinsCollected,
          enemiesDefeated: GameState.run.enemiesDefeated,
        });
        break;
    }
  }
}
