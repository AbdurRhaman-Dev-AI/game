import './style.css';
import { AudioEngine } from './audio/AudioEngine';
import { GameEngine } from './game/GameEngine';
import type { GameSettings, MatchConfig } from './types';
import { HudController } from './ui/HudController';

const SETTINGS_KEY = 'strikeforce_tdm_settings_v1';

function loadSettings(): GameSettings {
  const defaults: GameSettings = {
    fov: 95,
    sensitivity: 1.0,
    adsSensitivityMultiplier: 0.72,
    masterVolume: 0.7,
    toggleCrouch: true,
    quality: 'MEDIUM',
    characterSkin: 'BIG_TIME',
    gunSkin: 'HK416_CUSTOM',
  };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...(JSON.parse(raw) as Partial<GameSettings>) };
  } catch {
    return defaults;
  }
}

function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

const canvas = document.getElementById('render-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

const initialSettings = loadSettings();
const initialConfig: MatchConfig = {
  teamSize: 4,
  killLimit: 20,
  difficulty: 'NORMAL',
  quality: initialSettings.quality,
  callsign: 'PhantomOp-01',
  characterSkin: initialSettings.characterSkin,
  gunSkin: initialSettings.gunSkin,
};

const audio = new AudioEngine();
audio.setVolume(initialSettings.masterVolume);

let hud: HudController;

const game = new GameEngine(canvas, audio, initialConfig, initialSettings, {
  onHudUpdate: (snap) => hud.update(snap),
  onHitMarker: (isHs) => hud.triggerHitMarker(isHs),
  onPlayerDamaged: () => hud.triggerDamageFlash(),
  onTogglePause: () => hud.setPaused(!hud.isPaused()),
  onScoreboardChange: (open) => hud.setScoreboardOpen(open),
});

hud = new HudController(uiRoot, initialConfig, initialSettings, {
  onStartMatch: async (cfg) => {
    audio.unlock();
    hud.showMatchHud();
    await game.startMatch(cfg, loadSettings());
    game.lockPointer();
  },
  onLockPointer: () => game.lockPointer(),
  onPauseToggle: (paused) => game.setPaused(paused),
  onLeaveToLobby: () => {
    game.stopMatch();
    hud.showLobby();
  },
  onSettingsChange: (nextSettings) => {
    saveSettings(nextSettings);
    game.updateSettings(nextSettings);
  },
});
