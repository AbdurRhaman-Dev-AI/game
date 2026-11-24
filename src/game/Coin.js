/**
 * Coin.js — Collectible gold coin
 * Floats with a sine wave, collected by player proximity.
 */

import EventBus from '../core/EventBus.js';

const COIN_RADIUS     = 14;
const COLLECT_DIST    = 38;
const FLOAT_AMPLITUDE = 6;   // px
const FLOAT_SPEED     = 3;   // rad/s

export default class Coin {
  /**
   * @param {number} x
   * @param {number} y         — base Y (actual Y oscillates around this)
   * @param {number} gameSpeed — initial scroll speed (px/s)
   */
  constructor(x, y, gameSpeed) {
    this.x          = x;
    this.baseY      = y;
    this.y          = y;
    this.radius     = COIN_RADIUS;
    this.alive      = true;
    this.collected  = false;
    this._age       = 0;
    this._collectAnim = 0;  // rise animation after collection
    this._gameSpeed = gameSpeed;
  }

  // ══════════════════════════════════════════════════════════════
  // Update
  // ══════════════════════════════════════════════════════════════

  /**
   * @param {number} dt        — delta seconds
   * @param {number} gameSpeed — current scroll speed
   * @param {number} playerX
   * @param {number} playerY
   * @param {number} playerW
   * @param {number} playerH
   */
  update(dt, gameSpeed, playerX, playerY, playerW, playerH) {
    if (!this.alive) return;

    this._age += dt;

    // Scroll left with the world
    this.x -= gameSpeed * dt;

    // Float bob
    this.y = this.baseY + Math.sin(this._age * FLOAT_SPEED) * FLOAT_AMPLITUDE;

    // Off-screen cull
    if (this.x + this.radius < -20) {
      this.alive = false;
      return;
    }

    // Proximity collection (centre-to-centre)
    if (!this.collected) {
      const pcx = playerX + playerW / 2;
      const pcy = playerY + playerH / 2;
      const dx  = this.x - pcx;
      const dy  = this.y - pcy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < COLLECT_DIST + playerW * 0.5) {
        this.collected = true;
        EventBus.emit('coin:collected', { x: this.x, y: this.y });
      }
    }

    // Collect animation (brief upward float then disappear)
    if (this.collected) {
      this._collectAnim += dt;
      this.y            -= 80 * dt;
      if (this._collectAnim > 0.3) {
        this.alive = false;
      }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // Render
  // ══════════════════════════════════════════════════════════════

  /** @param {CanvasRenderingContext2D} ctx */
  render(ctx) {
    if (!this.alive) return;

    const alpha = this.collected
      ? Math.max(0, 1 - this._collectAnim / 0.3)
      : 1;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Outer glow
    ctx.shadowColor = '#FDE68A';
    ctx.shadowBlur  = 12;

    // Gold gradient
    const grad = ctx.createRadialGradient(
      this.x - 2, this.y - 2, 1,
      this.x,     this.y,     this.radius
    );
    grad.addColorStop(0,   '#FEF9C3');  // bright highlight
    grad.addColorStop(0.5, '#FBBF24');  // gold
    grad.addColorStop(1,   '#B45309');  // dark edge

    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Shine highlight (small white arc upper-left)
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(this.x - 3, this.y - 3, 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fill();

    // "C" edge outline
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth   = 1;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }
}
