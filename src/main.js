/**
 * main.js — Application entry point
 * Preloads real sprite sheets, initializes game state and UI orchestrator.
 */

import GameState    from './core/GameState.js';
import EventBus     from './core/EventBus.js';
import UIManager    from './ui/UIManager.js';
import Game         from './game/Game.js';
import assets       from './game/AssetLoader.js';
import sounds       from './game/SoundManager.js';

window.addEventListener('DOMContentLoaded', async () => {
  // 1. Restore persistent data (coins, upgrades, bestiary, achievements)
  GameState.loadPersistent();

  // 2. Initialize sound manager & event listeners
  sounds.bindEvents();

  // 3. Create UI orchestrator and register all screen instances
  const uiManager = new UIManager();
  uiManager.init();

  // 4. Create game canvas engine
  const game = new Game();
  game.init();

  // 5. Expose globally for console debugging
  window.DR = {
    GameState,
    EventBus,
    UIManager: uiManager,
    Game:      game,
    assets:    assets,
    sounds:    sounds
  };

  // 5. Preload real character & enemy sprites with visual progress
  const loadingScreen = uiManager.screens['loading'];

  try {
    await assets.preloadAll((pct) => {
      let label = 'Summoning dark anime hero…';
      if (pct > 40) label = 'Loading monster bestiary…';
      if (pct > 75) label = 'Awakening dungeon bosses…';
      if (pct >= 100) label = 'The dungeon awaits.';
      loadingScreen?.setProgress(pct, label);
    });
  } catch (err) {
    console.warn('Asset preload warning:', err);
    loadingScreen?.setProgress(100, 'Ready.');
  }

  // 6. Transition to main menu on click/keypress once loaded
  loadingScreen?.onComplete(() => {
    uiManager.showMainMenu();
  });

  // Fallback auto-transition
  setTimeout(() => {
    if (GameState.phase === 'loading') {
      uiManager.showMainMenu();
    }
  }, 1800);
});
