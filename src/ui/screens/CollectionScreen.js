/**
 * CollectionScreen.js — Bestiary and lore archive
 * Shows Characters, Discovered Monsters, Bosses, and Treasures.
 */

import EventBus from '../../core/EventBus.js';
import GameState from '../../core/GameState.js';

export const CHARACTERS = [
  {
    id: 'runner',
    name: 'Shadow Walker',
    title: 'The Protagonist',
    desc: 'A dark-clad warrior wielding ancient abyss magic and a crimson battle cape.',
    rarity: 'HERO',
    unlocked: true,
    color: '#A855F7',
    icon: '🗡️'
  }
];

export const ENEMIES = [
  {
    id: 'slime',
    name: 'Slime Monster',
    desc: 'Dense amorphous mass of dark purple sludge found in damp dungeon depths.',
    rarity: 'COMMON',
    color: '#8B5CF6',
    icon: '🟣'
  },
  {
    id: 'bat',
    name: 'Bat Monster',
    desc: 'Blood-winged aerial predator dwelling in cavern rafters, swift and aggressive.',
    rarity: 'COMMON',
    color: '#6D28D9',
    icon: '🦇'
  },
  {
    id: 'skeleton',
    name: 'Skeleton Warrior',
    desc: 'Ancient resurrected guardsman armed with a rusted broadsword and crimson rags.',
    rarity: 'UNCOMMON',
    color: '#D1D5DB',
    icon: '💀'
  },
  {
    id: 'goblin',
    name: 'Dark Goblin',
    desc: 'Vicious subterranean scavenger wielding dual curved daggers in lethal ambushes.',
    rarity: 'UNCOMMON',
    color: '#4338CA',
    icon: '👺'
  },
  {
    id: 'ghost',
    name: 'Ghost Wraith',
    desc: 'Tormented soul bound to eternal servitude, levitating in waves of purple ectoplasm.',
    rarity: 'RARE',
    color: '#A855F7',
    icon: '👻'
  },
  {
    id: 'fireDemon',
    name: 'Fire Demon',
    desc: 'Brutal infernal brute infused with molten brimstone and burning demonic claws.',
    rarity: 'RARE',
    color: '#EA580C',
    icon: '🔥'
  }
];

export const BOSSES = [
  {
    id: 'darkKnight',
    name: 'Dark Knight',
    desc: 'Corrupted champion of the ancient court. Commands crushing broadsword strikes.',
    rarity: 'MINI BOSS',
    color: '#374151',
    icon: '⚔️'
  },
  {
    id: 'necromancer',
    name: 'Necromancer',
    desc: 'Master of occult resurrection who channels death portals and soul siphon spells.',
    rarity: 'MINI BOSS',
    color: '#581C87',
    icon: '🔮'
  },
  {
    id: 'demonLord',
    name: 'Demon Lord',
    desc: 'The colossal winged ruler of the abyss. Heart pulses with abyssal fire.',
    rarity: 'LEGENDARY BOSS',
    color: '#991B1B',
    icon: '👑'
  }
];

export const TREASURES = [
  {
    id: 'soulCoin',
    name: 'Soul Coin',
    desc: 'Gilded currency minted from captured demonic essence. Used for permanent upgrades.',
    rarity: 'CURRENCY',
    unlocked: true,
    color: '#F59E0B',
    icon: '🪙'
  },
  {
    id: 'abyssalShard',
    name: 'Abyssal Crystal',
    desc: 'Purple glowing resonance crystal that crowns the gothic pillars of the dungeon.',
    rarity: 'RELIC',
    unlocked: true,
    color: '#C084FC',
    icon: '💎'
  }
];

export default class CollectionScreen {
  constructor(uiManager) {
    this.el = document.getElementById('screen-collection');
    this.uiManager = uiManager;
    this.activeTab = 'characters';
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
    const discovered = GameState.persistent.collection || {};

    const tabs = [
      { id: 'characters', label: 'CHARACTERS' },
      { id: 'enemies',    label: 'MONSTERS' },
      { id: 'bosses',     label: 'BOSSES' },
      { id: 'treasures',  label: 'TREASURES' }
    ];

    let items = [];
    if (this.activeTab === 'characters') items = CHARACTERS;
    else if (this.activeTab === 'enemies') items = ENEMIES;
    else if (this.activeTab === 'bosses') items = BOSSES;
    else if (this.activeTab === 'treasures') items = TREASURES;

    this.el.innerHTML = `
      <div style="width: 100%; max-width: 860px; margin: 0 auto;">
        
        <!-- Screen Header -->
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--space-6); padding-bottom: var(--space-4); border-bottom: 1px solid var(--color-border);">
          <div style="display: flex; align-items: center; gap: 16px;">
            <button class="btn btn-secondary" id="col-back" style="padding: 8px 16px;">
              ← Back
            </button>
            <div>
              <h2 style="font-family: var(--font-heading); font-size: var(--text-2xl); color: var(--color-text-primary); letter-spacing: 0.05em;">
                COLLECTION
              </h2>
              <p style="font-size: var(--text-xs); color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.1em;">
                Discoveries, Lore & Bestiary Records
              </p>
            </div>
          </div>
        </div>

        <!-- Tabs -->
        <div style="display: flex; gap: 8px; margin-bottom: var(--space-6); border-bottom: 1px solid var(--color-border); padding-bottom: 2px;">
          ${tabs.map(t => `
            <button
              class="btn ${this.activeTab === t.id ? 'btn-primary' : 'btn-ghost'}"
              data-tab="${t.id}"
              style="border-radius: var(--radius-md) var(--radius-md) 0 0; padding: 10px 22px; font-size: var(--text-sm);"
            >
              ${t.label}
            </button>
          `).join('')}
        </div>

        <!-- Grid Cards -->
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: var(--space-4);">
          ${items.map(item => {
            const isUnlocked = item.unlocked !== undefined ? item.unlocked : !!discovered[item.id];

            return `
              <div class="panel collection-card" style="
                background: var(--color-bg-panel);
                border: 1px solid ${isUnlocked ? 'var(--color-border)' : 'rgba(48,44,58,0.4)'};
                border-radius: var(--radius-lg);
                padding: var(--space-5);
                display: flex; flex-direction: column; justify-content: space-between;
                opacity: ${isUnlocked ? '1' : '0.45'};
                position: relative;
                overflow: hidden;
              ">
                <!-- Top Art Preview Area -->
                <div style="
                  height: 120px; border-radius: var(--radius-md);
                  background: ${isUnlocked ? 'radial-gradient(circle at center, rgba(168,85,247,0.15) 0%, rgba(9,9,13,0.8) 100%)' : 'rgba(0,0,0,0.5)'};
                  border: 1px solid ${isUnlocked ? 'rgba(168,85,247,0.2)' : 'rgba(255,255,255,0.05)'};
                  display: flex; align-items: center; justify-content: center;
                  font-size: 3.2rem;
                  margin-bottom: var(--space-4);
                  position: relative;
                ">
                  ${isUnlocked ? item.icon : '🔒'}
                  ${!isUnlocked ? `
                    <div style="position: absolute; bottom: 8px; font-size: 0.65rem; color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 0.1em;">
                      Undiscovered
                    </div>
                  ` : ''}
                </div>

                <!-- Info Area -->
                <div>
                  <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
                    <h3 style="font-family: var(--font-heading); font-size: var(--text-md); color: var(--color-text-primary);">
                      ${isUnlocked ? item.name : 'Unknown Entity'}
                    </h3>
                    <span class="badge ${isUnlocked ? 'badge-purple' : ''}" style="font-size: 0.65rem;">
                      ${item.rarity}
                    </span>
                  </div>

                  <p style="font-size: var(--text-xs); color: var(--color-text-secondary); line-height: 1.6;">
                    ${isUnlocked ? item.desc : 'Defeat this foe during your dungeon expeditions to unlock this lore entry.'}
                  </p>
                </div>
              </div>
            `;
          }).join('')}
        </div>

      </div>
    `;

    // Back button
    this.el.querySelector('#col-back')?.addEventListener('click', () => EventBus.emit('ui:showMenu'));

    // Tab buttons
    this.el.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.tab;
        this._render();
      });
    });
  }
}
