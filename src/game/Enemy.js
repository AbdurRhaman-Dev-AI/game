/**
 * Enemy.js — Monsters & Bosses with authentic sprite animations
 * Features animated sprites from the enemy sheet and boss combat positioning.
 */

import EventBus from '../core/EventBus.js';
import assets from './AssetLoader.js';

export const ENEMY_TYPES = {
  SLIME: {
    id: 'slime',
    name: 'Slime Monster',
    width: 78,
    height: 60,
    health: 35,
    damage: 15,
    points: 50,
    coins: 1,
    frameCount: 6,
    animSpeed: 8,
    isFlying: false
  },
  BAT: {
    id: 'bat',
    name: 'Bat Monster',
    width: 82,
    height: 64,
    health: 28,
    damage: 12,
    points: 75,
    coins: 1,
    frameCount: 5,
    animSpeed: 12,
    isFlying: true,
    flyAltitude: 0.38
  },
  SKELETON: {
    id: 'skeleton',
    name: 'Skeleton Warrior',
    width: 82,
    height: 120,
    health: 60,
    damage: 22,
    points: 120,
    coins: 2,
    frameCount: 6,
    animSpeed: 8,
    isFlying: false
  },
  GOBLIN: {
    id: 'goblin',
    name: 'Dark Goblin',
    width: 78,
    height: 96,
    health: 50,
    damage: 20,
    points: 110,
    coins: 2,
    frameCount: 6,
    animSpeed: 10,
    isFlying: false
  },
  GHOST: {
    id: 'ghost',
    name: 'Ghost Wraith',
    width: 90,
    height: 112,
    health: 45,
    damage: 24,
    points: 160,
    coins: 3,
    frameCount: 6,
    animSpeed: 8,
    isFlying: true,
    flyAltitude: 0.3,
    waveMotion: true
  },
  FIRE_DEMON: {
    id: 'fireDemon',
    name: 'Fire Demon',
    width: 102,
    height: 130,
    health: 95,
    damage: 32,
    points: 230,
    coins: 4,
    frameCount: 5,
    animSpeed: 8,
    isFlying: false
  },

  // Bosses
  DARK_KNIGHT: {
    id: 'darkKnight',
    name: 'Dark Knight',
    isBoss: true,
    width: 135,
    height: 165,
    health: 380,
    damage: 35,
    points: 1200,
    coins: 25,
    frameCount: 6,
    animSpeed: 7,
    isFlying: false
  },
  NECROMANCER: {
    id: 'necromancer',
    name: 'Necromancer',
    isBoss: true,
    width: 125,
    height: 158,
    health: 440,
    damage: 40,
    points: 1500,
    coins: 35,
    frameCount: 6,
    animSpeed: 7,
    isFlying: false
  },
  DEMON_LORD: {
    id: 'demonLord',
    name: 'Demon Lord',
    isBoss: true,
    width: 195,
    height: 208,
    health: 700,
    damage: 55,
    points: 3000,
    coins: 60,
    frameCount: 4,
    animSpeed: 6,
    isFlying: false
  }
};

export default class Enemy {
  constructor(typeDef, x, groundY) {
    this.type = typeDef;
    this.x = x;
    this.groundY = groundY;
    this.width = typeDef.width;
    this.height = typeDef.height;

    if (typeDef.isFlying) {
      this.baseY = groundY - this.height - (typeDef.flyAltitude || 0.3) * 260;
      this.y = this.baseY;
    } else {
      this.baseY = groundY - this.height;
      this.y = this.baseY;
    }

    this.health = typeDef.health;
    this.maxHealth = typeDef.health;
    this.damage = typeDef.damage;
    this.points = typeDef.points;
    this.coins = typeDef.coins;
    this.isBoss = !!typeDef.isBoss;

    this.alive = true;
    this._time = Math.random() * 5;
    this._hurtTimer = 0;

    // Boss combat positioning
    this.targetX = null;
  }

  update(dt, gameSpeed, canvasW) {
    if (!this.alive) return;

    this._time += dt;

    if (this._hurtTimer > 0) {
      this._hurtTimer -= dt;
    }

    if (this.isBoss) {
      // Boss combat movement: enters from right and patrols in combat zone
      const engageX = canvasW * 0.72;
      if (this.x > engageX) {
        this.x -= (gameSpeed * 0.8 + 80) * dt;
      } else {
        // Patrol back and forth in front of player
        this.x = engageX + Math.sin(this._time * 1.5) * 60;
      }
    } else {
      // Regular enemies move left across the screen
      let moveSpeed = gameSpeed;
      if (this.type.id === 'bat') moveSpeed += 50;
      if (this.type.id === 'goblin') moveSpeed += 40;
      this.x -= moveSpeed * dt;

      // Off-screen culling for regular minions
      if (this.x + this.width < -80) {
        this.alive = false;
      }
    }

    // Flying wave bobbing
    if (this.type.waveMotion || this.type.id === 'bat' || this.type.id === 'ghost') {
      const freq = this.type.id === 'bat' ? 6 : 3;
      const amp = this.type.id === 'bat' ? 24 : 32;
      this.y = this.baseY + Math.sin(this._time * freq) * amp;
    }
  }

  takeDamage(amount) {
    if (!this.alive) return;

    this.health -= amount;
    this._hurtTimer = 0.15; // flash bright

    if (this.health <= 0) {
      this.die();
    }
  }

  die() {
    this.alive = false;
    EventBus.emit('enemy:defeated', {
      type: this.type,
      x: this.x + this.width / 2,
      y: this.y + this.height / 2,
      points: this.points,
      coins: this.coins,
      isBoss: this.isBoss
    });
  }

  get bounds() {
    return {
      x: this.x + 6,
      y: this.y + 4,
      width: this.width - 12,
      height: this.height - 8
    };
  }

  render(ctx) {
    if (!this.alive) return;

    ctx.save();

    if (this._hurtTimer > 0) {
      ctx.filter = 'brightness(2.0) contrast(1.2)';
    }

    const { x, y, width, height } = this;
    const frameIndex = Math.floor((this._time * (this.type.animSpeed || 8)) % this.type.frameCount);
    const spriteKey = `enemy_${this.type.id}_${frameIndex}`;
    const sprite = assets.get(spriteKey);

    if (sprite) {
      const aspect = sprite.width / sprite.height;
      const targetH = height;
      const targetW = targetH * aspect;
      const drawX = x + (width - targetW) / 2;
      const drawY = y;

      ctx.drawImage(sprite, drawX, drawY, targetW, targetH);
    } else {
      // Fallback
      ctx.fillStyle = this.isBoss ? '#B91C1C' : '#6D28D9';
      ctx.fillRect(x, y, width, height);
    }

    // Overhead Health Bar
    if (this.health < this.maxHealth || this.isBoss) {
      const barW = Math.max(width, 48);
      const barH = this.isBoss ? 6 : 4;
      const barX = x + (width - barW) / 2;
      const barY = y - 10;
      const pct = Math.max(0, this.health / this.maxHealth);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);

      ctx.fillStyle = this.isBoss ? '#EF4444' : '#A855F7';
      ctx.fillRect(barX, barY, barW * pct, barH);
    }

    ctx.restore();
  }
}
