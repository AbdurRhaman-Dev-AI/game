/**
 * UpgradesScreen.js — Permanent ability enhancement shop
 * Connects directly to GameState.persistent.coins and GameState.persistent.upgrades
 */

import EventBus from '../../core/EventBus.js';
import GameState from '../../core/GameState.js';
import { notifications } from '../components/Notification.js';

export const UPGRADES = [
  {
    id: 'maxHealth',
    icon: '❤',
    name: 'MAX HEALTH',
    desc: 'Increases maximum health capacity (+20 HP per rank).',
    maxLevel: 5,
    baseCost: 50,
    costMultiplier: 1.8
  },
  {
    id: 'magicDamage',
    icon: '✦',
    name: 'MAGIC DAMAGE',
    desc: 'Amplifies magic projectile destructive force (+10 DMG per rank).',
    maxLevel: 5,
    baseCost: 60,
    costMultiplier: 1.9
  },
  {
    id: 'magicCooldown',
    icon: '⚡',
    name: 'MAGIC COOLDOWN',
    desc: 'Reduces delay between consecutive magic shots (-60ms per rank).',
    maxLevel: 5,
    baseCost: 75,
    costMultiplier: 2.0
  },
  {
    id: 'coinBonus',
    icon: '◈',
    name: 'COIN BONUS',
    desc: 'Increases value and discovery rate of dungeon coins.',
    maxLevel: 3,
    baseCost: 100,
    costMultiplier: 2.5
  },
  {
    id: 'damageResistance',
    icon: '🛡',
    name: 'DAMAGE RESISTANCE',
    desc: 'Deflects incoming monster attacks (12% damage reduction per rank).',
    maxLevel: 4,
    baseCost: 80,
    costMultiplier: 2.2
  }
];

export default class UpgradesScreen {
  constructor(uiManager) {
    this.el = document.getElementById('screen-upgrades');
    this.uiManager = uiManager;
  }

  init() {
    this._render();
    EventBus.on('data:reset', () => this._render());
  }

  show() {
    this.el.classList.add('active');
    this._render();
  }

  hide() {
    this.el.classList.remove('active');
  }

  getCost(upgrade, currentLevel) {
    if (currentLevel >= upgrade.maxLevel) return 0;
    return Math.floor(upgrade.baseCost * Math.pow(upgrade.costMultiplier, currentLevel));
  }

  _render() {
    const coins = GameState.persistent.coins || 0;
    const userUpgrades = GameState.persistent.upgrades || {};

    this.el.innerHTML = `
      <div style="width: 100%; max-width: 820px; margin: 0 auto;">
        
        <!-- Screen Header -->
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--space-6); padding-bottom: var(--space-4); border-bottom: 1px solid var(--color-border);">
          <div style="display: flex; align-items: center; gap: 16px;">
            <button class="btn btn-secondary" id="upg-back" style="padding: 8px 16px;">
              ← Back
            </button>
            <div>
              <h2 style="font-family: var(--font-heading); font-size: var(--text-2xl); color: var(--color-text-primary); letter-spacing: 0.05em;">
                UPGRADES
              </h2>
              <p style="font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.1em;">
                Enhance your dark magical abilities
              </p>
            </div>
          </div>

          <div style="background: var(--color-bg-elevated); border: 1px solid var(--color-border); border-radius: var(--radius-pill); padding: 8px 20px; display: flex; align-items: center; gap: 10px;">
            <span style="font-size: 1.2rem;">🪙</span>
            <div>
              <div style="font-size: 0.65rem; color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.08em;">Soul Coins</div>
              <div style="font-weight: 700; font-size: var(--text-lg); color: var(--color-gold);" id="upg-coin-balance">
                ${coins.toLocaleString()}
              </div>
            </div>
          </div>
        </div>

        <!-- Upgrade Cards Grid -->
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: var(--space-4);">
          ${UPGRADES.map(u => {
            const currentLevel = userUpgrades[u.id] || 0;
            const isMaxed = currentLevel >= u.maxLevel;
            const cost = this.getCost(u, currentLevel);
            const canAfford = coins >= cost;

            // Generate level progress dots
            let dots = '';
            for (let i = 1; i <= u.maxLevel; i++) {
              const active = i <= currentLevel;
              dots += `
                <div style="
                  flex: 1; height: 6px; border-radius: 3px;
                  background: ${active ? 'var(--color-accent-purple, #A855F7)' : 'rgba(255,255,255,0.08)'};
                  box-shadow: ${active ? '0 0 8px rgba(168,85,247,0.5)' : 'none'};
                  transition: all 200ms ease;
                "></div>
              `;
            }

            return `
              <div class="panel upgrade-card" style="
                display: flex; flex-direction: column; justify-content: space-between;
                gap: var(--space-4);
                background: var(--color-bg-panel);
                border: 1px solid ${isMaxed ? 'rgba(74,222,128,0.3)' : 'var(--color-border)'};
                border-radius: var(--radius-lg);
                padding: var(--space-5);
                transition: border-color 200ms ease, transform 200ms ease;
              ">
                <div>
                  <div style="display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: var(--space-2);">
                    <div style="display: flex; align-items: center; gap: 14px;">
                      <div style="
                        width: 44px; height: 44px; border-radius: 8px;
                        background: rgba(168, 85, 247, 0.1); border: 1px solid rgba(168, 85, 247, 0.25);
                        display: flex; align-items: center; justify-content: center;
                        font-size: 1.4rem; color: var(--color-accent-purple);
                      ">
                        ${u.icon}
                      </div>
                      <div>
                        <div style="font-family: var(--font-heading); font-size: var(--text-md); font-weight: 700; color: var(--color-text-primary); letter-spacing: 0.05em;">
                          ${u.name}
                        </div>
                        <div style="font-size: var(--text-xs); color: ${isMaxed ? 'var(--color-success)' : 'var(--color-text-secondary)'}; font-weight: 600;">
                          ${isMaxed ? 'MAX LEVEL' : `LEVEL ${currentLevel} / ${u.maxLevel}`}
                        </div>
                      </div>
                    </div>

                    ${isMaxed ? `
                      <span class="badge badge-success">COMPLETED</span>
                    ` : ''}
                  </div>

                  <p style="font-size: var(--text-sm); color: var(--color-text-muted); line-height: 1.5; margin-bottom: var(--space-3);">
                    ${u.desc}
                  </p>

                  <!-- Level dots -->
                  <div style="display: flex; gap: 6px; margin-bottom: var(--space-2);">
                    ${dots}
                  </div>
                </div>

                <!-- Footer: Cost + Action Button -->
                <div style="display: flex; align-items: center; justify-content: space-between; padding-top: var(--space-3); border-top: 1px solid rgba(48,44,58,0.4);">
                  <div>
                    ${!isMaxed ? `
                      <div style="font-size: 0.7rem; color: var(--color-text-muted); text-transform: uppercase;">Next Rank Cost</div>
                      <div style="font-weight: 700; font-size: var(--text-base); color: ${canAfford ? 'var(--color-gold)' : 'var(--color-accent-crimson-light)'}; display: flex; align-items: center; gap: 6px;">
                        <span>🪙</span> ${cost.toLocaleString()}
                      </div>
                    ` : `
                      <div style="font-size: var(--text-xs); color: var(--color-success); font-weight: 600;">
                        Maximum Potential Reached
                      </div>
                    `}
                  </div>

                  <button
                    class="btn ${isMaxed ? 'btn-ghost' : (canAfford ? 'btn-primary' : 'btn-secondary')}"
                    data-upgrade="${u.id}"
                    data-cost="${cost}"
                    ${isMaxed || !canAfford ? 'disabled' : ''}
                    style="min-width: 120px;"
                  >
                    ${isMaxed ? 'MAXED' : (canAfford ? 'UPGRADE' : 'LOCKED')}
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>

      </div>
    `;

    // Back button
    this.el.querySelector('#upg-back')?.addEventListener('click', () => EventBus.emit('ui:showMenu'));

    // Purchase buttons
    this.el.querySelectorAll('[data-upgrade]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.upgrade;
        const cost = parseInt(btn.dataset.cost, 10);
        this.purchaseUpgrade(id, cost);
      });
    });
  }

  purchaseUpgrade(id, cost) {
    const currentCoins = GameState.persistent.coins || 0;

    if (currentCoins < cost) {
      notifications.show('Not enough coins to purchase this upgrade.', 'error');
      return;
    }

    // Deduct coins
    GameState.persistent.coins -= cost;

    // Increment level
    if (!GameState.persistent.upgrades) GameState.persistent.upgrades = {};
    const curLevel = GameState.persistent.upgrades[id] || 0;
    GameState.persistent.upgrades[id] = curLevel + 1;

    // Save to localStorage
    GameState.savePersistent();

    const upgDef = UPGRADES.find(u => u.id === id);
    notifications.show(`${upgDef.name} upgraded to Level ${curLevel + 1}!`, 'success');

    // Update UI immediately
    this._render();
    EventBus.emit('upgrade:purchased', { id, level: curLevel + 1 });
  }
}
