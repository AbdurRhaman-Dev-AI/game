/**
 * Projectile.js — Magic orb fired by the player
 * Travels right at high speed with glowing purple rendering.
 */

const PROJECTILE_SPEED   = 620;  // px/s
const PROJECTILE_LIFETIME = 3;   // seconds
const RADIUS              = 13;

export default class Projectile {
  /**
   * @param {number} x       — spawn X (player right edge)
   * @param {number} y       — spawn Y (player mid)
   * @param {number} damage  — damage dealt on hit
   */
  constructor(x, y, damage = 25) {
    this.x       = x;
    this.y       = y;
    this.radius  = RADIUS;
    this.damage  = damage;
    this.speed   = PROJECTILE_SPEED;
    this.lifetime = PROJECTILE_LIFETIME;
    this.alive   = true;
    this._age    = 0;
    this._pulse  = 0; // animation timer
  }

  // ══════════════════════════════════════════════════════════════
  // Update
  // ══════════════════════════════════════════════════════════════

  /**
   * @param {number} dt        — delta seconds
   * @param {number} canvasW   — canvas width for off-screen culling
   */
  update(dt, canvasW) {
    this._age   += dt;
    this._pulse += dt;
    this.x      += this.speed * dt;

    if (this._age >= this.lifetime || this.x - this.radius > canvasW) {
      this.alive = false;
    }
  }

  // ══════════════════════════════════════════════════════════════
  // Render
  // ══════════════════════════════════════════════════════════════

  /**
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    if (!this.alive) return;

    const pulseMod = 1 + 0.2 * Math.sin(this._pulse * 15);
    const r        = this.radius * pulseMod;

    ctx.save();

    // Outer soft glow
    ctx.shadowColor = '#A855F7';
    ctx.shadowBlur  = 18;

    // Core orb — bright centre
    const grad = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, r);
    grad.addColorStop(0,   '#E9D5FF');  // near-white centre
    grad.addColorStop(0.4, '#C084FC');  // light purple
    grad.addColorStop(1,   '#7E22CE');  // dark edge

    ctx.beginPath();
    ctx.arc(this.x, this.y, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Extra outer ring for bloom effect
    ctx.beginPath();
    ctx.arc(this.x, this.y, r + 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(168,85,247,0.15)';
    ctx.fill();

    // Trail dots
    for (let i = 1; i <= 3; i++) {
      const trailX = this.x - i * 12;
      const alpha  = (1 - i / 4) * 0.5;
      const tr     = r * (1 - i * 0.2);
      ctx.beginPath();
      ctx.arc(trailX, this.y, Math.max(tr, 1), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(168,85,247,${alpha})`;
      ctx.fill();
    }

    ctx.restore();
  }

  /** AABB (using bounding box of circle) for collision. */
  get bounds() {
    return {
      x:      this.x - this.radius,
      y:      this.y - this.radius,
      width:  this.radius * 2,
      height: this.radius * 2,
    };
  }
}
