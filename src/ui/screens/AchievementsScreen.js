/**
 * AchievementsScreen.js — Milestone progression system
 * Tracks actual gameplay stats and rewards coins upon unlocking.
 */

import EventBus from '../../core/EventBus.js';
import GameState from '../../core/GameState.js';
import { notifications } from '../components/Notification.js';

export const ACHIEVEMENTS = [
  {
    id: 'firstKill',
    title: 'FIRST BLOOD',
    desc: 'Slay your first dungeon monster.',
    icon: '⚔️',
    target: 1,
    statKey: 'totalEnemiesDefeated',
    reward: 20
  },
  {
    id: 'monster100',
    title: 'MONSTER HUNTER',
    desc: 'Defeat 100 creatures of darkness.',
    icon: '💀',
    target: 100,
    statKey: 'totalEnemiesDefeated',
    reward: 100
  },
  {
    id: 'monster500',
    title: 'THE ABYSSAL REAPER',
    desc: 'Vanquish 500 monsters across all runs.',
    icon: '☠️',
    target: 500,
    statKey: 'totalEnemiesDefeated',
    reward: 350
  },
  {
    id: 'coins100',
    title: 'TREASURE SEEKER',
    desc: 'Collect 100 soul coins.',
    icon: '◈',
    target: 100,
    statKey: 'totalCoins',
    reward: 50
  },
  {
    id: 'coins500',
    title: 'COIN HOARDER',
    desc: 'Accumulate 500 soul coins.',
    icon: '🪙',
    target: 500,
    statKey: 'totalCoins',
    reward: 200
  },
  {
    id: 'distance500',
    title: 'SURVIVOR',
    desc: 'Traverse 500 meters in a single run.',
    icon: '▶',
    target: 500,
    statKey: 'bestDistance',
    reward: 40
  },
  {
    id: 'distance2000',
    title: 'DUNGEON MASTER',
    desc: 'Survive for 2,000 meters in a single run.',
    icon: '🏃',
    target: 2000,
    statKey: 'bestDistance',
    reward: 250
  },
  {
    id: 'firstBoss',
    title: 'BOSS SLAYER',
    desc: 'Bring down your first dungeon boss.',
    icon: '🗡️',
    target: 1,
    statKey: 'totalBossesDefeated',
    reward: 150
  },
  {
    id: 'bosses5',
    title: 'NIGHTMARE CONQUEROR',
    desc: 'Defeat 5 dungeon bosses.',
    icon: '👑',
    target: 5,
    statKey: 'totalBossesDefeated',
    reward: 500
  }
];

export default class AchievementsScreen {
  constructor(uiManager) {
    this.el = document.getElementById('screen-achievements');
    this.uiManager = uiManager;
  }

  init() {
    this._render();
    EventBus.on('data:reset', () => this._render());
    EventBus.on('run:ended', () => this.checkAll());
  }

  show() {
    this.el.classList.add('active');
    this.checkAll();
    this._render();
  }

  hide() {
    this.el.classList.remove('active');
  }

  checkAll() {
    if (!GameState.persistent.achievements) {
      GameState.persistent.achievements = {};
    }

    ACHIEVEMENTS.forEach(ach => {
      const currentVal = GameState.persistent[ach.statKey] || 0;
      const isAlreadyUnlocked = !!GameState.persistent.achievements[ach.id];

      if (!isAlreadyUnlocked && currentVal >= ach.target) {
        GameState.persistent.achievements[ach.id] = true;
        GameState.persistent.coins = (GameState.persistent.coins || 0) + ach.reward;
        GameState.savePersistent();
        notifications.show(`Achievement Unlocked: ${ach.title} (+${ach.reward} Coins)`, 'achievement', 4500);
      }
    });
  }

  _render() {
    const p = GameState.persistent;
    const userAch = p.achievements || {};

    let completedCount = 0;
    ACHIEVEMENTS.forEach(a => {
      if (userAch[a.id]) completedCount++;
    });

    this.el.innerHTML = `
      <div style="width: 100%; max-width: 820px; margin: 0 auto;">

        <!-- Header -->
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--space-6); padding-bottom: var(--space-4); border-bottom: 1px solid var(--color-border);">
          <div style="display: flex; align-items: center; gap: 16px;">
            <button class="btn btn-secondary" id="ach-back" style="padding: 8px 16px;">
              ← Back
            </button>
            <div>
              <h2 style="font-family: var(--font-heading); font-size: var(--text-2xl); color: var(--color-text-primary); letter-spacing: 0.05em;">
                ACHIEVEMENTS
              </h2>
              <p style="font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.1em;">
                Trials of the dark abyss
              </p>
            </div>
          </div>

          <div style="background: var(--color-bg-elevated); border: 1px solid var(--color-border); border-radius: var(--radius-pill); padding: 8px 20px;">
            <span style="font-size: var(--text-sm); font-weight: 600; color: var(--color-accent-purple);">
              ${completedCount} / ${ACHIEVEMENTS.length} COMPLETED
            </span>
          </div>
        </div>

        <!-- List -->
        <div style="display: flex; flex-direction: column; gap: var(--space-3);">
          ${ACHIEVEMENTS.map(ach => {
            const isCompleted = !!userAch[ach.id];
            const currentVal = Math.min(ach.target, p[ach.statKey] || 0);
            const pct = Math.min(100, Math.round((currentVal / ach.target) * 100));

            return `
              <div class="panel" style="
                display: flex; align-items: center; gap: var(--space-4);
                background: var(--color-bg-panel);
                border: 1px solid ${isCompleted ? 'rgba(74, 222, 128, 0.35)' : 'var(--color-border)'};
                border-left: 4px solid ${isCompleted ? 'var(--color-success)' : 'var(--color-border)'};
                border-radius: var(--radius-md);
                padding: var(--space-4) var(--space-5);
              ">
                <!-- Icon -->
                <div style="
                  width: 48px; height: 48px; border-radius: 8px; flex-shrink: 0;
                  background: ${isCompleted ? 'rgba(74, 222, 128, 0.15)' : 'rgba(255, 255, 255, 0.04)'};
                  border: 1px solid ${isCompleted ? 'rgba(74, 222, 128, 0.3)' : 'rgba(255, 255, 255, 0.08)'};
                  display: flex; align-items: center; justify-content: center;
                  font-size: 1.5rem;
                ">
                  ${ach.icon}
                </div>

                <!-- Info & Progress -->
                <div style="flex: 1;">
                  <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
                    <span style="font-family: var(--font-heading); font-size: var(--text-sm); font-weight: 700; color: var(--color-text-primary); letter-spacing: 0.05em;">
                      ${ach.title}
                    </span>
                    <span style="font-size: var(--text-xs); color: ${isCompleted ? 'var(--color-success)' : 'var(--color-text-muted)'}; font-weight: 600;">
                      ${isCompleted ? 'COMPLETED' : `${currentVal.toLocaleString()} / ${ach.target.toLocaleString()}`}
                    </span>
                  </div>

                  <p style="font-size: var(--text-xs); color: var(--color-text-secondary); margin-bottom: 8px;">
                    ${ach.desc}
                  </p>

                  <!-- Progress bar -->
                  <div class="progress-bar" style="height: 4px; background: rgba(255,255,255,0.06);">
                    <div class="progress-bar__fill" style="width: ${pct}%; background: ${isCompleted ? 'var(--color-success)' : 'var(--color-accent-purple)'};"></div>
                  </div>
                </div>

                <!-- Reward Badge -->
                <div style="flex-shrink: 0; display: flex; align-items: center; gap: 8px;">
                  <span class="badge ${isCompleted ? 'badge-success' : 'badge-gold'}" style="padding: 4px 10px;">
                    🪙 +${ach.reward}
                  </span>
                </div>
              </div>
            `;
          }).join('')}
        </div>

      </div>
    `;

    this.el.querySelector('#ach-back')?.addEventListener('click', () => EventBus.emit('ui:showMenu'));
  }
}
