/**
 * Player.js — The Protagonist (Shadow Walker)
 * Renders smooth, uniform-anchored anime action animations:
 * Run, Jump, Fall, Crouch, Melee Sword Attack, Abyss Magic Skill, Hurt, and Die.
 */

import GameState from '../core/GameState.js';
import EventBus from '../core/EventBus.js';
import Projectile from './Projectile.js';
import assets from './AssetLoader.js';

const GRAVITY = 1800;          // px/s²
const JUMP_FORCE = -750;       // px/s upward
const NORMAL_HEIGHT = 108;
const CROUCH_HEIGHT = 65;
const INVINCIBLE_MS = 600;

// Uniform sprite canvas rendering scale (source frame: 320x180, anchor: x=125, y=169)
const DRAW_H = 180;
const DRAW_W = 320;
const FEET_OFFSET_Y = 169;
const BODY_OFFSET_X = 125;

export default class Player {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {Projectile[]} projectilePool — shared array owned by Game
   */
  constructor(canvas, projectilePool) {
    this.canvas = canvas;
    this.projectilePool = projectilePool;

    // Hitbox Dimensions
    this.width = 65;
    this.height = NORMAL_HEIGHT;

    // Position / Physics
    this.groundY = canvas.height * 0.75;
    this.x = 180;
    this.y = this.groundY - this.height;
    this.velY = 0;
    this.onGround = true;

    // Upgrades & Stats
    const upgrades = GameState.persistent.upgrades || {};
    this.maxHealth = 100 + (upgrades.maxHealth || 0) * 20;
    this.health = this.maxHealth;
    this.maxMagic = 100;
    this.magic = this.maxMagic;
    this.magicRegenRate = 14;

    // Attack Stats
    this.swordDamage = 40 + (upgrades.magicDamage || 0) * 12;
    this.lastAttackTime = 0;
    this.attackCooldown = 450; // ms (matches 30-frame sword slash)

    this.magicCostPerShot = 22;
    this.magicDamage = 50 + (upgrades.magicDamage || 0) * 15;
    this.lastMagicTime = 0;
    this.magicCooldown = Math.max(280, 500 - (upgrades.magicCooldown || 0) * 50);

    // Invincibility
    this.isInvincible = false;
    this._invincibleTimer = 0;

    // State machine
    this.state = 'run';
    this.isCrouching = false;

    // Animation Timing
    this._animTime = 0;
    this._actionTimer = 0;
  }

  onResize() {
    this.groundY = this.canvas.height * 0.75;
    if (this.onGround) {
      this.y = this.groundY - this.height;
    }
  }

  // ══════════════════════════════════════════════════════════════
  // Actions
  // ══════════════════════════════════════════════════════════════

  jump() {
    if (this.onGround && this.state !== 'dead' && this.state !== 'hurt') {
      this.velY = JUMP_FORCE;
      this.onGround = false;
      this.state = 'jump';
      this._animTime = 0;
      EventBus.emit('player:jump');
    }
  }

  setCrouch(active) {
    if (this.state === 'dead') return;
    this.isCrouching = active;
  }

  /**
   * Primary Action: Melee Sword Slash (Space, Z, J, Left Click)
   * Free / No Magic Cost
   */
  attack(now) {
    if (this.state === 'dead' || this.state === 'hurt') return false;
    if (now - this.lastAttackTime < this.attackCooldown) return false;

    this.lastAttackTime = now;
    this.state = 'attack';
    this._actionTimer = 0.48; // 480ms duration for 30 frames (~60 fps)
    this._animTime = 0;

    EventBus.emit('player:slash', {
      x: this.x + this.width,
      y: this.y + this.height * 0.2,
      range: 160,
      damage: this.swordDamage
    });

    return true;
  }

  /**
   * Secondary Action: Abyss Magic Wave (X, K, Shift, Right Click)
   * Consumes 22 MP
   */
  castSkill(now) {
    if (this.state === 'dead' || this.state === 'hurt') return false;
    if (this.magic < this.magicCostPerShot) return false;
    if (now - this.lastMagicTime < this.magicCooldown) return false;

    this.lastMagicTime = now;
    this.magic -= this.magicCostPerShot;
    this.state = 'special';
    this._actionTimer = 0.55; // 550ms duration for 30 frames (~55 fps)
    this._animTime = 0;

    const proj = new Projectile(
      this.x + this.width + 30,
      this.y + this.height * 0.40,
      this.magicDamage
    );
    this.projectilePool.push(proj);

    EventBus.emit('player:shoot', { x: proj.x, y: proj.y });
    return true;
  }

  takeDamage(amount) {
    if (this.isInvincible || this.state === 'dead') return;

    this.health = Math.max(0, this.health - amount);

    if (this.health <= 0) {
      this.die();
    } else {
      this.isInvincible = true;
      this._invincibleTimer = INVINCIBLE_MS;
      this.state = 'hurt';
      this._actionTimer = 0.22;
      this._animTime = 0;

      EventBus.emit('player:hurt', { damage: amount, health: this.health });
      GameState.emit('player:hurt', { damage: amount, health: this.health });
    }
  }

  die() {
    this.state = 'dead';
    this.health = 0;
    this._actionTimer = 1.4; // 1.4s for full 30-frame death collapse
    this._animTime = 0;
    GameState.player.health = 0;
    EventBus.emit('player:death');
    GameState.emit('player:death');
  }

  // ══════════════════════════════════════════════════════════════
  // Update
  // ══════════════════════════════════════════════════════════════

  update(dt) {
    if (this.state === 'dead') {
      this._animTime += dt;
      return;
    }

    this._animTime += dt;

    // Crouch height clamp
    const targetH = this.isCrouching && this.onGround ? CROUCH_HEIGHT : NORMAL_HEIGHT;
    this.height = targetH;

    // Gravity & Ground
    if (!this.onGround) {
      this.velY += GRAVITY * dt;
    }
    this.y += this.velY * dt;

    const floorY = this.groundY - this.height;
    if (this.y >= floorY) {
      this.y = floorY;
      this.velY = 0;
      this.onGround = true;
    }

    // Invincibility
    if (this.isInvincible) {
      this._invincibleTimer -= dt * 1000;
      if (this._invincibleTimer <= 0) {
        this.isInvincible = false;
      }
    }

    // Action timer
    if (this._actionTimer > 0) {
      this._actionTimer -= dt;
      if (this._actionTimer <= 0) {
        this._actionTimer = 0;
        this.state = this.onGround ? (this.isCrouching ? 'crouch' : 'run') : (this.velY < 0 ? 'jump' : 'fall');
      }
    } else {
      if (!this.onGround) {
        this.state = this.velY < 0 ? 'jump' : 'fall';
      } else if (this.isCrouching) {
        this.state = 'crouch';
      } else {
        this.state = 'run';
      }
    }

    // Magic Regen
    this.magic = Math.min(this.maxMagic, this.magic + this.magicRegenRate * dt);

    // Sync GameState
    GameState.player.health = this.health;
    GameState.player.magic = this.magic;
    GameState.player.x = this.x;
    GameState.player.y = this.y;
  }

  // ══════════════════════════════════════════════════════════════
  // Render
  // ══════════════════════════════════════════════════════════════

  render(ctx) {
    if (this.isInvincible && Math.floor(this._animTime * 24) % 2 === 0) return;

    ctx.save();

    // Determine exact frame key
    let frameKey = 'player_run_0';

    if (this.state === 'run') {
      const frame = Math.floor((this._animTime * 24) % 30);
      frameKey = `player_run_${frame}`;
    } else if (this.state === 'jump') {
      const frame = Math.min(29, Math.floor(this._animTime * 30));
      frameKey = `player_jump_${frame}`;
    } else if (this.state === 'fall') {
      const frame = Math.floor((this._animTime * 8) % 4);
      frameKey = `player_fall_${frame}`;
    } else if (this.state === 'crouch') {
      const frame = Math.min(3, Math.floor(this._animTime * 8));
      frameKey = `player_crouch_${frame}`;
    } else if (this.state === 'attack') {
      const p = Math.max(0, Math.min(1, 1 - (this._actionTimer / 0.48)));
      const frame = Math.min(29, Math.floor(p * 30));
      frameKey = `player_attack_${frame}`;
    } else if (this.state === 'special') {
      const p = Math.max(0, Math.min(1, 1 - (this._actionTimer / 0.55)));
      const frame = Math.min(29, Math.floor(p * 30));
      frameKey = `player_special_${frame}`;
    } else if (this.state === 'hurt') {
      const frame = Math.floor((this._animTime * 10) % 4);
      frameKey = `player_hurt_${frame}`;
    } else if (this.state === 'dead') {
      const frame = Math.min(29, Math.floor(this._animTime * 22));
      frameKey = `player_die_${frame}`;
    }

    const sprite = assets.get(frameKey) || assets.get('player_run_0');

    if (sprite) {
      // Anchored uniformly at body center & baseline feet so there is zero jitter
      const drawX = Math.round(this.x + this.width / 2 - BODY_OFFSET_X);
      const drawY = Math.round(this.y + this.height - FEET_OFFSET_Y);

      ctx.drawImage(sprite, drawX, drawY, DRAW_W, DRAW_H);
    } else {
      ctx.fillStyle = '#1E1B4B';
      ctx.fillRect(this.x, this.y, this.width, this.height);
    }

    ctx.restore();
  }

  get bounds() {
    return {
      x: this.x + 6,
      y: this.y + 4,
      width: this.width - 12,
      height: this.height - 6
    };
  }

  get attackBounds() {
    return {
      x: this.x + this.width * 0.2,
      y: this.y - 20,
      width: 175,
      height: this.height + 40
    };
  }
}
