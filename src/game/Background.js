/**
 * Background.js — Seamless parallax gothic dungeon environment
 * Renders the seamless gothic dungeon artwork without any cracks, seams,
 * or line artifacts, with smooth horizontal looping and ambient purple embers.
 */

import assets from './AssetLoader.js';

export default class Background {
  constructor(canvas) {
    this.canvas = canvas;
    this.scrollX = 0;
    this._time = 0;

    // Ambient floating embers
    this.particles = [];
    for (let i = 0; i < 40; i++) {
      this.particles.push({
        x: Math.random() * (canvas.width || 1200),
        y: Math.random() * (canvas.height || 800),
        size: Math.random() * 2.5 + 1,
        speedX: Math.random() * 25 + 15,
        speedY: (Math.random() - 0.5) * 15,
        alpha: Math.random() * 0.6 + 0.2,
        color: Math.random() > 0.35 ? '#A855F7' : '#EF4444'
      });
    }
  }

  update(dt, gameSpeed) {
    this._time += dt;
    this.scrollX += gameSpeed * dt;

    const W = this.canvas.width;
    const H = this.canvas.height;

    for (const p of this.particles) {
      p.x -= (gameSpeed * 0.3 + p.speedX) * dt;
      p.y += p.speedY * dt;
      if (p.x < -10) p.x = W + 10;
      if (p.y < 0) p.y = H * 0.75;
      if (p.y > H * 0.75) p.y = 0;
    }
  }

  render(ctx) {
    const W = this.canvas.width;
    const H = this.canvas.height;
    const groundY = H * 0.75;

    const bgImg = assets.get('bg');

    if (bgImg) {
      // The floor line in background_seamless.png is at y = 586
      // We scale so y=586 aligns directly with groundY
      const scale = groundY / 586;
      const drawW = bgImg.width * scale;
      const drawH = bgImg.height * scale;

      // Parallax speed (0.5x)
      const offset = (this.scrollX * 0.5) % drawW;

      // Draw seamless looping tiles with 1px overlap to eliminate subpixel gap
      for (let x = -offset - drawW; x < W + drawW * 2; x += drawW) {
        ctx.drawImage(
          bgImg,
          Math.floor(x),
          0,
          Math.ceil(drawW) + 1,
          Math.ceil(drawH)
        );
      }
    } else {
      // Fallback
      const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
      skyGrad.addColorStop(0, '#09090D');
      skyGrad.addColorStop(0.6, '#170B28');
      skyGrad.addColorStop(1, '#2E1065');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, groundY);
    }

    // Platform below groundY
    const gGrad = ctx.createLinearGradient(0, groundY, 0, H);
    gGrad.addColorStop(0, '#1E1430');
    gGrad.addColorStop(0.12, '#130C22');
    gGrad.addColorStop(1, '#09090D');
    ctx.fillStyle = gGrad;
    ctx.fillRect(0, groundY, W, H - groundY);

    // Glowing purple rim line on ground edge
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(W, groundY);
    ctx.stroke();

    // Ambient floating embers
    ctx.save();
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.alpha * (0.8 + 0.2 * Math.sin(this._time * 4 + p.x));
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Top soft vignette for HUD readability
    const topVignette = ctx.createLinearGradient(0, 0, 0, 110);
    topVignette.addColorStop(0, 'rgba(9, 9, 13, 0.7)');
    topVignette.addColorStop(1, 'rgba(9, 9, 13, 0)');
    ctx.fillStyle = topVignette;
    ctx.fillRect(0, 0, W, 110);
  }
}
