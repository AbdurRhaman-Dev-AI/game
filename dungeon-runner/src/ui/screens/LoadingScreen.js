/**
 * LoadingScreen.js — Custom dark fantasy loading screen with purple magic particles
 */

export default class LoadingScreen {
  constructor(uiManager) {
    this.el = document.getElementById('screen-loading');
    this.uiManager = uiManager;
    this.onCompleteCallback = null;
    this._isReady = false;
  }

  init() {
    this.el.innerHTML = `
      <div style="position: absolute; inset: 0; overflow: hidden; pointer-events: none;" id="loading-particles"></div>

      <div style="text-align: center; z-index: 2; position: relative;">
        <!-- Title & Accent -->
        <div style="width: 48px; height: 2px; background: var(--color-accent-purple); margin: 0 auto 16px;"></div>

        <h1 style="
          font-family: var(--font-heading); font-size: 3.2rem;
          color: #F5F3F7; letter-spacing: 0.15em; margin-bottom: 8px;
          text-shadow: 0 0 40px rgba(168, 85, 247, 0.4);
        ">
          DUNGEON RUNNER
        </h1>

        <p style="
          font-family: var(--font-ui); font-size: 0.85rem;
          color: var(--color-accent-purple); letter-spacing: 0.35em;
          text-transform: uppercase; margin-bottom: 48px; font-weight: 600;
        ">
          RUN. FIGHT. SURVIVE.
        </p>

        <!-- Progress Bar -->
        <div class="progress-bar" style="
          width: 300px; height: 6px; margin: 0 auto 16px;
          background: rgba(255,255,255,0.08); border-radius: 3px;
        ">
          <div class="progress-bar__fill" id="loading-bar" style="
            width: 0%; height: 100%; border-radius: 3px;
            background: linear-gradient(90deg, #7C3AED, #C084FC);
            box-shadow: 0 0 16px rgba(168, 85, 247, 0.6);
            transition: width 200ms ease;
          "></div>
        </div>

        <!-- Status Text -->
        <p id="loading-status" style="
          color: var(--color-text-muted); font-size: 0.75rem;
          letter-spacing: 0.1em; text-transform: uppercase;
        ">
          Carving dungeon architecture…
        </p>

        <!-- Enter prompt -->
        <div id="loading-prompt" style="
          display: none; margin-top: 32px;
          color: #F5F3F7; font-size: var(--text-sm); letter-spacing: 0.15em;
          text-transform: uppercase; font-weight: 600;
          animation: pulseGlow 1.5s infinite; cursor: pointer;
        ">
          ✦ Click or Press Any Key to Enter ✦
        </div>
      </div>
    `;

    this._spawnParticles();
  }

  show() {
    this.el.classList.add('active');
  }

  hide() {
    this.el.classList.remove('active');
  }

  setProgress(pct, statusText) {
    const bar = this.el.querySelector('#loading-bar');
    const status = this.el.querySelector('#loading-status');
    const prompt = this.el.querySelector('#loading-prompt');

    if (bar) bar.style.width = `${Math.min(100, pct)}%`;
    if (status && statusText) status.textContent = statusText;

    if (pct >= 100 && !this._isReady) {
      this._isReady = true;
      if (prompt) prompt.style.display = 'block';
      this._listenForEnter();
    }
  }

  onComplete(cb) {
    this.onCompleteCallback = cb;
  }

  _listenForEnter() {
    const trigger = () => {
      window.removeEventListener('keydown', trigger);
      this.el.removeEventListener('click', trigger);
      if (this.onCompleteCallback) {
        this.onCompleteCallback();
      }
    };

    window.addEventListener('keydown', trigger);
    this.el.addEventListener('click', trigger);
  }

  _spawnParticles() {
    const container = this.el.querySelector('#loading-particles');
    if (!container) return;

    for (let i = 0; i < 24; i++) {
      const p = document.createElement('div');
      const size = Math.random() * 3 + 1.5;
      p.style.cssText = `
        position: absolute;
        bottom: -20px;
        left: ${Math.random() * 100}%;
        width: ${size}px;
        height: ${size}px;
        border-radius: 50%;
        background: ${Math.random() > 0.4 ? '#A855F7' : '#EF4444'};
        box-shadow: 0 0 10px ${Math.random() > 0.4 ? '#A855F7' : '#EF4444'};
        opacity: ${Math.random() * 0.6 + 0.2};
        animation: floatUp ${Math.random() * 4 + 4}s linear infinite;
        animation-delay: ${Math.random() * 3}s;
      `;
      container.appendChild(p);
    }
  }
}
