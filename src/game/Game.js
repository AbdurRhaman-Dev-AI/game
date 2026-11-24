/**
 * Game.js — Full 2D dark fantasy anime action runner engine
 * Manages player, parallax background, continuous enemy waves,
 * sword slash melee attacks, abyss magic skills, and boss battles.
 */

import GameState from '../core/GameState.js';
import EventBus from '../core/EventBus.js';
import Player from './Player.js';
import Background from './Background.js';
import Enemy, { ENEMY_TYPES } from './Enemy.js';
import Projectile from './Projectile.js';
import Coin from './Coin.js';

const INITIAL_SPEED = 280;   // px/s
const MAX_SPEED = 750;
const SPEED_ACCEL = 3.5;     // px/s per second

export default class Game {
  constructor() {
    this.canvas = null;
    this.ctx = null;
    this.running = false;
    this.lastTime = 0;
    this.animFrame = null;

    this.player = null;
    this.background = null;
    this.enemies = [];
    this.projectiles = [];
    this.coins = [];
    this.hitEffects = [];

    this.gameSpeed = INITIAL_SPEED;
    this.spawnTimer = 0.5; // first enemy spawns right away
    this.coinSpawnTimer = 1.0;
    this.currentBoss = null;
    this.nextBossDistance = 1500;
    this.bossCycle = ['DARK_KNIGHT', 'NECROMANCER', 'DEMON_LORD'];
    this.bossIndex = 0;

    // Track enemies hit per sword swing so damage applies once per swing
    this._slashedEnemies = new Set();

    // Screen Shake
    this.shakeDuration = 0;
    this.shakeIntensity = 0;

    this._boundLoop = this.loop.bind(this);
    this._keys = {};
  }

  // ══════════════════════════════════════════════════════════════
  // Initialization
  // ══════════════════════════════════════════════════════════════

  init() {
    this.canvas = document.getElementById('gameCanvas');
    if (!this.canvas) {
      console.error('Game.init: #gameCanvas not found');
      return;
    }
    this.ctx = this.canvas.getContext('2d');

    this._resizeCanvas();
    window.addEventListener('resize', () => this._resizeCanvas());

    this.background = new Background(this.canvas);
    this.player = new Player(this.canvas, this.projectiles);

    this._setupInput();
    this._setupEvents();

    this.startLoop();
  }

  _resizeCanvas() {
    if (!this.canvas) return;
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    if (this.player) this.player.onResize();
  }

  _setupEvents() {
    EventBus.on('game:start', () => this.startRun());
    EventBus.on('game:pause', () => this.pause());
    EventBus.on('game:resume', () => this.resume());
    EventBus.on('game:restart', () => this.startRun());

    EventBus.on('coin:collected', (pos) => {
      GameState.run.coinsCollected += 1;
      GameState.persistent.coins = (GameState.persistent.coins || 0) + 1;
      GameState.persistent.totalCoins = (GameState.persistent.totalCoins || 0) + 1;
      GameState.emit('stateChange', { path: 'run.coinsCollected', value: GameState.run.coinsCollected });
      this._addHitEffect(pos.x, pos.y, '#F59E0B', 8);
    });

    EventBus.on('player:hurt', () => {
      if (GameState.settings.screenShake) {
        this.shake(0.25, 8);
      }
    });

    EventBus.on('enemy:defeated', (data) => {
      GameState.run.score += data.points;
      GameState.run.enemiesDefeated += 1;
      GameState.persistent.totalEnemiesDefeated = (GameState.persistent.totalEnemiesDefeated || 0) + 1;

      // Unlock in bestiary
      if (!GameState.persistent.collection) GameState.persistent.collection = {};
      GameState.persistent.collection[data.type.id] = true;

      // Spawn coins
      const dropCount = data.coins || 1;
      for (let i = 0; i < dropCount; i++) {
        const cx = data.x + (Math.random() - 0.5) * 40;
        const cy = data.y + (Math.random() - 0.5) * 30;
        this.coins.push(new Coin(cx, cy, this.gameSpeed));
      }

      // Hit effect sparks
      this._addHitEffect(data.x, data.y, data.isBoss ? '#EF4444' : '#A855F7', data.isBoss ? 30 : 12);

      if (data.isBoss) {
        GameState.persistent.totalBossesDefeated = (GameState.persistent.totalBossesDefeated || 0) + 1;
        this.currentBoss = null;
        GameState.boss.active = false;
        GameState.emit('boss:end');
        GameState.emit('stateChange', { path: 'boss.active', value: false });
        this.nextBossDistance = GameState.run.distance + 2000;
        this.bossIndex = (this.bossIndex + 1) % this.bossCycle.length;
      }

      GameState.emit('stateChange', { path: 'run.score', value: GameState.run.score });
      GameState.emit('stateChange', { path: 'run.enemiesDefeated', value: GameState.run.enemiesDefeated });
    });

    EventBus.on('player:slash', () => {
      // Clear slashed set for the new swing
      this._slashedEnemies.clear();
      this._checkMeleeSlash();
    });
  }

  _setupInput() {
    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'KeyW', 'ArrowDown', 'KeyS'].includes(e.code)) {
        e.preventDefault();
      }

      this._keys[e.code] = true;

      if (GameState.phase === 'playing') {
        const now = performance.now();

        // Jump
        if (e.code === 'ArrowUp' || e.code === 'KeyW') {
          this.player.jump();
        }
        // Crouch
        else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          this.player.setCrouch(true);
        }
        // Primary Attack: Melee Sword Slash (Space, Z, J)
        else if (e.code === 'Space' || e.code === 'KeyZ' || e.code === 'KeyJ') {
          this.player.attack(now);
        }
        // Secondary Skill: Abyss Magic Wave (X, K, Shift)
        else if (e.code === 'KeyX' || e.code === 'KeyK' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
          this.player.castSkill(now);
        }
        // Pause
        else if (e.code === 'Escape' || e.code === 'KeyP') {
          EventBus.emit('ui:pause');
        }
      } else if (GameState.phase === 'paused') {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          EventBus.emit('ui:resume');
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this._keys[e.code] = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        if (this.player) this.player.setCrouch(false);
      }
    });

    // Mouse Controls:
    // Left click = Sword Slash
    // Right click = Magic Skill
    this.canvas.addEventListener('mousedown', (e) => {
      if (GameState.phase === 'playing') {
        const now = performance.now();
        if (e.button === 0) {
          this.player.attack(now);
        } else if (e.button === 2) {
          e.preventDefault();
          this.player.castSkill(now);
        }
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // ══════════════════════════════════════════════════════════════
  // Run Lifecycle
  // ══════════════════════════════════════════════════════════════

  startRun() {
    GameState.resetRun();
    this.enemies = [];
    this.projectiles = [];
    this.coins = [];
    this.hitEffects = [];

    this.gameSpeed = INITIAL_SPEED;
    this.spawnTimer = 0.5; // rapid first monster appearance
    this.coinSpawnTimer = 1.0;
    this.currentBoss = null;
    this.nextBossDistance = 1500;
    this.bossIndex = 0;

    // Apply upgrades
    const upgrades = GameState.persistent.upgrades || {};
    const extraHp = (upgrades.maxHealth || 0) * 20;
    const extraDmg = (upgrades.magicDamage || 0) * 12;

    this.player.maxHealth = 100 + extraHp;
    this.player.health = this.player.maxHealth;
    this.player.swordDamage = 40 + extraDmg;
    this.player.magicDamage = 50 + extraDmg;
    this.player.state = 'run';
    this.player._animTime = 0;
    this.player._actionTimer = 0;
    this.player.isInvincible = false;
    this.player.onResize();

    GameState.player.health = this.player.health;
    GameState.player.maxHealth = this.player.maxHealth;

    this.running = true;
    GameState.set('phase', 'playing');
    EventBus.emit('run:started');
  }

  pause() {
    this.running = false;
  }

  resume() {
    this.running = true;
    this.lastTime = performance.now();
  }

  endRun() {
    this.running = false;
    GameState.set('phase', 'gameover');

    const dist = Math.floor(GameState.run.distance);
    if (dist > (GameState.persistent.bestDistance || 0)) {
      GameState.persistent.bestDistance = dist;
    }
    GameState.savePersistent();

    EventBus.emit('run:ended', {
      score: Math.floor(GameState.run.score),
      distance: dist,
      coinsCollected: GameState.run.coinsCollected,
      enemiesDefeated: GameState.run.enemiesDefeated
    });
  }

  shake(duration, intensity) {
    this.shakeDuration = duration;
    this.shakeIntensity = intensity;
  }

  // ══════════════════════════════════════════════════════════════
  // Game Loop
  // ══════════════════════════════════════════════════════════════

  startLoop() {
    if (this.animFrame) cancelAnimationFrame(this.animFrame);
    this.lastTime = performance.now();
    this.animFrame = requestAnimationFrame(this._boundLoop);
  }

  loop(timestamp) {
    const dt = Math.min((timestamp - this.lastTime) / 1000, 0.1);
    this.lastTime = timestamp;

    if (GameState.phase === 'playing' && this.running) {
      this.update(dt);
    }

    this.render();
    this.animFrame = requestAnimationFrame(this._boundLoop);
  }

  // ══════════════════════════════════════════════════════════════
  // Update
  // ══════════════════════════════════════════════════════════════

  update(dt) {
    // 1. Accelerate game speed slightly
    if (!this.currentBoss) {
      this.gameSpeed = Math.min(MAX_SPEED, this.gameSpeed + SPEED_ACCEL * dt);
    }

    // 2. Accumulate distance & score
    const distDelta = (this.gameSpeed / 10) * dt;
    GameState.run.distance += distDelta;
    GameState.run.score += distDelta * 6;

    GameState.emit('stateChange', { path: 'run.distance', value: GameState.run.distance });
    GameState.emit('stateChange', { path: 'run.score', value: GameState.run.score });

    // 3. Update background & player
    this.background.update(dt, this.gameSpeed);
    this.player.update(dt);

    if (this.player.health <= 0) {
      if (this.player._animTime >= 1.35) {
        this.endRun();
      }
      return;
    }

    // 4. Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.update(dt, this.canvas.width);
      if (!proj.alive) {
        this.projectiles.splice(i, 1);
      }
    }

    // 5. Update coins
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const coin = this.coins[i];
      coin.update(
        dt,
        this.gameSpeed,
        this.player.x,
        this.player.y,
        this.player.width,
        this.player.height
      );
      if (!coin.alive) {
        this.coins.splice(i, 1);
      }
    }

    // 6. Check boss spawn
    if (!this.currentBoss && GameState.run.distance >= this.nextBossDistance) {
      this._spawnBoss();
    }

    // 7. Continuous monster spawning (NEVER STOP)
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this._spawnEnemy();
      // Interval between monster spawns: 1.4s to 2.4s
      const baseInterval = Math.max(1.2, 2.2 - (GameState.run.distance / 5000));
      this.spawnTimer = baseInterval + Math.random() * 0.8;
    }

    // 8. Spawn floating coins
    this.coinSpawnTimer -= dt;
    if (this.coinSpawnTimer <= 0) {
      this._spawnFloatingCoin();
      this.coinSpawnTimer = 3.0 + Math.random() * 2.5;
    }

    // 9. Update enemies
    const canvasW = this.canvas.width;
    let bossAliveInList = false;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      enemy.update(dt, this.gameSpeed, canvasW);

      if (enemy.isBoss && enemy.alive) {
        bossAliveInList = true;
        GameState.boss.health = enemy.health;
        GameState.boss.maxHealth = enemy.maxHealth;
        GameState.emit('stateChange', { path: 'boss.health', value: enemy.health });
      }

      if (!enemy.alive) {
        this.enemies.splice(i, 1);
      }
    }

    // Deadlock safety: If boss died or disappeared, clear boss lock
    if (this.currentBoss && !bossAliveInList) {
      this.currentBoss = null;
      GameState.boss.active = false;
      GameState.emit('boss:end');
      GameState.emit('stateChange', { path: 'boss.active', value: false });
      this.nextBossDistance = GameState.run.distance + 2000;
    }

    // 10. Check melee sword attack collisions continuously while swinging
    if (this.player.state === 'attack') {
      this._checkMeleeSlash();
    }

    // 11. Projectile & Player Collisions
    this._checkCollisions();

    // 12. Update hit particles
    for (let i = this.hitEffects.length - 1; i >= 0; i--) {
      const eff = this.hitEffects[i];
      eff.life -= dt;
      eff.x += eff.vx * dt;
      eff.y += eff.vy * dt;
      if (eff.life <= 0) {
        this.hitEffects.splice(i, 1);
      }
    }

    // 13. Screen shake decay
    if (this.shakeDuration > 0) {
      this.shakeDuration -= dt;
    }
  }

  // ══════════════════════════════════════════════════════════════
  // Spawning
  // ══════════════════════════════════════════════════════════════

  _spawnEnemy() {
    const dist = GameState.run.distance;
    const groundY = this.canvas.height * 0.75;
    const spawnX = this.canvas.width + 60;

    let pool = [ENEMY_TYPES.SLIME, ENEMY_TYPES.BAT];

    if (dist >= 250) {
      pool.push(ENEMY_TYPES.SKELETON, ENEMY_TYPES.GOBLIN);
    }
    if (dist >= 600) {
      pool.push(ENEMY_TYPES.GHOST, ENEMY_TYPES.FIRE_DEMON);
    }

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    this.enemies.push(new Enemy(chosen, spawnX, groundY));
  }

  _spawnBoss() {
    const bossKey = this.bossCycle[this.bossIndex];
    const bossDef = ENEMY_TYPES[bossKey] || ENEMY_TYPES.DARK_KNIGHT;
    const groundY = this.canvas.height * 0.75;
    const spawnX = this.canvas.width + 80;

    this.currentBoss = new Enemy(bossDef, spawnX, groundY);
    this.enemies.push(this.currentBoss);

    GameState.boss.active = true;
    GameState.boss.name = bossDef.name;
    GameState.boss.health = bossDef.health;
    GameState.boss.maxHealth = bossDef.health;

    GameState.emit('boss:start', bossDef);
    GameState.emit('stateChange', { path: 'boss.active', value: true });
    GameState.emit('stateChange', { path: 'boss.name', value: bossDef.name });
    GameState.emit('stateChange', { path: 'boss.health', value: bossDef.health });
  }

  _spawnFloatingCoin() {
    const groundY = this.canvas.height * 0.75;
    const x = this.canvas.width + 40;
    const y = groundY - 50 - Math.random() * 150;
    this.coins.push(new Coin(x, y, this.gameSpeed));
  }

  // ══════════════════════════════════════════════════════════════
  // Collisions & Melee Attack
  // ══════════════════════════════════════════════════════════════

  _checkMeleeSlash() {
    const slashBounds = this.player.attackBounds;

    for (const enemy of this.enemies) {
      if (!enemy.alive || this._slashedEnemies.has(enemy)) continue;

      if (this._aabb(slashBounds, enemy.bounds)) {
        this._slashedEnemies.add(enemy);
        enemy.takeDamage(this.player.swordDamage);

        // Brilliant sword slash hit sparks
        this._addHitEffect(
          enemy.x + enemy.width * 0.3,
          enemy.y + enemy.height * 0.5,
          '#FFFFFF',
          8
        );
        this._addHitEffect(
          enemy.x + enemy.width * 0.3,
          enemy.y + enemy.height * 0.5,
          '#A855F7',
          6
        );

        if (GameState.settings.screenShake) {
          this.shake(0.12, 4);
        }
      }
    }
  }

  _checkCollisions() {
    const pBounds = this.player.bounds;

    // 1. Magic Projectiles vs Enemies
    for (const proj of this.projectiles) {
      if (!proj.alive) continue;
      const prBounds = proj.bounds;

      for (const enemy of this.enemies) {
        if (!enemy.alive) continue;
        const eBounds = enemy.bounds;

        if (this._aabb(prBounds, eBounds)) {
          proj.alive = false;
          enemy.takeDamage(proj.damage);
          this._addHitEffect(proj.x, proj.y, '#C084FC', 10);
          break;
        }
      }
    }

    // 2. Player vs Enemies (Damage Player)
    if (!this.player.isInvincible && this.player.state !== 'dead') {
      const upgrades = GameState.persistent.upgrades || {};
      const dmgReduction = (upgrades.damageResistance || 0) * 0.12;

      for (const enemy of this.enemies) {
        if (!enemy.alive) continue;

        if (this._aabb(pBounds, enemy.bounds)) {
          const rawDmg = enemy.damage;
          const actualDmg = Math.max(5, Math.round(rawDmg * (1 - dmgReduction)));
          this.player.takeDamage(actualDmg);
          this._addHitEffect(
            this.player.x + this.player.width / 2,
            this.player.y + this.player.height / 2,
            '#EF4444',
            10
          );
          break;
        }
      }
    }
  }

  _aabb(r1, r2) {
    const w1 = r1.width || (r1.radius ? r1.radius * 2 : 0);
    const h1 = r1.height || (r1.radius ? r1.radius * 2 : 0);
    const w2 = r2.width;
    const h2 = r2.height;

    return (
      r1.x < r2.x + w2 &&
      r1.x + w1 > r2.x &&
      r1.y < r2.y + h2 &&
      r1.y + h1 > r2.y
    );
  }

  _addHitEffect(x, y, color, count = 8) {
    if (!GameState.settings.particles) return;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 180 + 50;
      this.hitEffects.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.25 + Math.random() * 0.2,
        maxLife: 0.45,
        color,
        size: Math.random() * 3.5 + 1.5
      });
    }
  }

  // ══════════════════════════════════════════════════════════════
  // Render
  // ══════════════════════════════════════════════════════════════

  render() {
    const { ctx, canvas } = this;
    if (!ctx || !canvas) return;

    ctx.save();

    if (this.shakeDuration > 0) {
      const offsetX = (Math.random() - 0.5) * this.shakeIntensity * 2;
      const offsetY = (Math.random() - 0.5) * this.shakeIntensity * 2;
      ctx.translate(offsetX, offsetY);
    }

    // 1. Draw Background
    this.background.render(ctx);

    // 2. Draw Coins
    for (const coin of this.coins) {
      coin.render(ctx);
    }

    // 3. Draw Enemies
    for (const enemy of this.enemies) {
      enemy.render(ctx);
    }

    // 4. Draw Projectiles
    for (const proj of this.projectiles) {
      proj.render(ctx);
    }

    // 5. Draw Player
    if (this.player) {
      this.player.render(ctx);
    }

    // 6. Draw Sparks
    for (const eff of this.hitEffects) {
      ctx.fillStyle = eff.color;
      ctx.shadowColor = eff.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(eff.x, eff.y, eff.size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
