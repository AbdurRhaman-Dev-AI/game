import { CHARACTER_SKINS, GUN_SKINS } from '../game/SkinFactory';
import type {
  CharacterSkinId,
  Difficulty,
  GameSettings,
  GunSkinId,
  HudSnapshot,
  MatchConfig,
  QualityPreset,
} from '../types';

export interface HudActions {
  onStartMatch: (config: MatchConfig) => void;
  onLockPointer: () => void;
  onPauseToggle: (paused: boolean) => void;
  onLeaveToLobby: () => void;
  onSettingsChange: (settings: GameSettings) => void;
}

export class HudController {
  private readonly root: HTMLElement;
  private readonly actions: HudActions;

  private config: MatchConfig;
  private settings: GameSettings;

  private inMatch = false;
  private paused = false;
  private scoreboardOpen = false;

  private hitMarkerTimer = 0;
  private damageTimer = 0;

  // Cached DOM nodes during match
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private dom: Record<string, HTMLElement> = {};

  constructor(
    root: HTMLElement,
    initialConfig: MatchConfig,
    initialSettings: GameSettings,
    actions: HudActions
  ) {
    this.root = root;
    this.config = { ...initialConfig };
    this.settings = { ...initialSettings };
    this.actions = actions;

    this.renderLobby();
  }

  public showLobby(): void {
    this.inMatch = false;
    this.paused = false;
    this.scoreboardOpen = false;
    this.renderLobby();
  }

  public showMatchHud(): void {
    this.inMatch = true;
    this.paused = false;
    this.scoreboardOpen = false;
    this.renderMatchHud();
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public setPaused(paused: boolean): void {
    if (!this.inMatch) return;
    this.paused = paused;
    this.actions.onPauseToggle(paused);
    const modal = this.dom.pauseModal;
    if (modal) {
      modal.classList.toggle('hidden', !paused);
    }
  }

  public setScoreboardOpen(open: boolean): void {
    if (!this.inMatch || this.paused) return;
    this.scoreboardOpen = open;
    const board = this.dom.scoreboardModal;
    if (board) {
      board.classList.toggle('hidden', !open);
    }
  }

  public triggerHitMarker(isHeadshot: boolean): void {
    const hm = this.dom.hitmarker;
    if (!hm) return;
    hm.style.stroke = isHeadshot ? '#ef4444' : '#f8fafc';
    hm.classList.add('show');
    window.clearTimeout(this.hitMarkerTimer);
    this.hitMarkerTimer = window.setTimeout(() => {
      hm.classList.remove('show');
    }, 110);
  }

  public triggerDamageFlash(): void {
    const vig = this.dom.damageVignette;
    if (!vig) return;
    vig.style.opacity = '1';
    window.clearTimeout(this.damageTimer);
    this.damageTimer = window.setTimeout(() => {
      vig.style.opacity = '0';
    }, 180);
  }

  public update(snap: HudSnapshot): void {
    if (!this.inMatch) return;

    this.setText('allyScore', String(snap.allyScore));
    this.setText('enemyScore', String(snap.enemyScore));
    this.setText('killLimit', `TDM · FIRST TO ${snap.killLimit}`);
    this.setText('fpsVal', `${snap.fps} FPS`);

    const mins = Math.floor(snap.timeRemainingSec / 60);
    const secs = snap.timeRemainingSec % 60;
    this.setText('timerVal', `${mins}:${secs.toString().padStart(2, '0')}`);

    this.setText('stancePill', snap.stance);
    this.setText('hpVal', String(snap.hp));
    this.setText('arVal', String(snap.armor));
    if (this.dom.hpFill) this.dom.hpFill.style.width = `${snap.hp}%`;
    if (this.dom.arFill) this.dom.arFill.style.width = `${(snap.armor / 50) * 100}%`;

    this.setText('weaponName', snap.activeWeapon.name);
    const opticLabelMap: Record<HudSnapshot['opticMode'], string> = {
      IRON: 'No-Scope [V]',
      RED_DOT: 'Red Dot [V]',
      SCOPE_2X: '2x Scope [V]',
      SCOPE_3X: '3x Scope [V]',
      SCOPE_4X: '4x Scope [V]',
      SCOPE_6X: '6x Scope [V]',
    };
    const opticLabel =
      snap.activeWeapon.id === 'm416' ? ` · ${opticLabelMap[snap.opticMode]}` : '';
    this.setText(
      'weaponMeta',
      `[${snap.activeState.fireMode}]${snap.activeWeapon.fireModes.length > 1 ? ' · [B] Mode' : ''}${opticLabel}`
    );
    this.setText('magVal', String(snap.activeState.mag));
    this.setText('resVal', `/ ${snap.activeState.reserve}`);

    this.dom.slot1?.classList.toggle('active', snap.activeWeapon.id === 'm416');
    this.dom.slot2?.classList.toggle('active', snap.activeWeapon.id === 'pistol');

    // Tactical Scope Overlay (opens when ADS > 0.72 in 2x/3x/4x/6x Scope mode)
    const showScope =
      snap.activeWeapon.id === 'm416' &&
      snap.opticMode !== 'IRON' &&
      snap.opticMode !== 'RED_DOT' &&
      snap.adsAlpha > 0.72 &&
      snap.respawnSec === 0 &&
      !snap.matchEnded;
    if (this.dom.scopeOverlay) {
      this.dom.scopeOverlay.classList.toggle('hidden', !showScope);
      if (showScope) {
        const badgeMap: Record<string, string> = {
          SCOPE_2X: '2.0x PRISM',
          SCOPE_3X: '3.0x TACTICAL',
          SCOPE_4X: '4.0x ACOG',
          SCOPE_6X: '6.0x SNIPER',
        };
        this.setText('scopeBadge', badgeMap[snap.opticMode] ?? '2.0x PRISM');
      }
    }

    // Spawn Shield indicator
    if (this.dom.shieldPill) {
      const showShield = snap.spawnShieldSec > 0 && snap.respawnSec === 0 && !snap.matchEnded;
      this.dom.shieldPill.classList.toggle('hidden', !showShield);
      if (showShield) {
        this.setText('shieldPill', `SPAWN SHIELD ${snap.spawnShieldSec}s`);
      }
    }

    // Crosshair spread & ADS hide (keep red dot visible in RED_DOT ADS!)
    const cross = this.dom.crosshairWrap;
    if (cross) {
      cross.classList.toggle('hidden', showScope || snap.respawnSec > 0 || snap.matchEnded);
      const armsHidden = snap.isAds;
      [this.dom.chTop, this.dom.chBot, this.dom.chLeft, this.dom.chRight].forEach((arm) => {
        arm?.classList.toggle('hidden', armsHidden);
      });
      const g = snap.spreadPx;
      if (this.dom.chTop) this.dom.chTop.style.transform = `translate(-50%, ${-g - 7}px)`;
      if (this.dom.chBot) this.dom.chBot.style.transform = `translate(-50%, ${g}px)`;
      if (this.dom.chLeft) this.dom.chLeft.style.transform = `translate(${-g - 7}px, -50%)`;
      if (this.dom.chRight) this.dom.chRight.style.transform = `translate(${g}px, -50%)`;
    }

    // Reload progress ring + label
    const ring = this.dom.reloadRing;
    const circle = this.dom.reloadArc as unknown as SVGCircleElement | undefined;
    if (ring && circle) {
      ring.classList.toggle('hidden', !snap.isReloading);
      this.dom.reloadLabel?.classList.toggle('hidden', !snap.isReloading);
      if (snap.isReloading) {
        const circumference = 100.5;
        circle.style.strokeDashoffset = String(circumference * (1 - snap.reloadProgress));
      }
    }

    // Lock mouse prompt
    if (this.dom.lockBanner) {
      const showLock = !snap.pointerLocked && !this.paused && !snap.matchEnded && snap.respawnSec === 0;
      this.dom.lockBanner.classList.toggle('hidden', !showLock);
    }

    // Respawn banner
    if (this.dom.respawnBanner) {
      this.dom.respawnBanner.classList.toggle('hidden', snap.respawnSec === 0 || snap.matchEnded);
      this.setText('respawnSec', String(snap.respawnSec));
    }

    // Killfeed
    if (this.dom.killfeed) {
      this.dom.killfeed.innerHTML = snap.killFeed
        .map(
          (k) => `
        <div class="killfeed-item" style="border-right-color:${k.killerTeam === 'ALLY' ? '#38bdf8' : '#ef4444'}">
          <span style="color:${k.killerTeam === 'ALLY' ? '#38bdf8' : '#f87171'}">${this.esc(k.killerName)}</span>
          <span style="color:#94a3b8;font-weight:500">[${this.esc(k.weaponName)}]</span>
          ${k.isHeadshot ? '<span class="hs-badge">HS</span>' : ''}
          <span style="color:${k.victimTeam === 'ALLY' ? '#38bdf8' : '#f87171'}">${this.esc(k.victimName)}</span>
        </div>`
        )
        .join('');
    }

    // Minimap
    this.drawMinimap(snap);

    // Scoreboard rows (when open or match ended)
    if (this.scoreboardOpen && this.dom.scoreboardBody) {
      this.dom.scoreboardBody.innerHTML = this.buildScoreboardRows(snap);
    }

    if (snap.matchEnded && this.dom.endModal) {
      const wasHidden = this.dom.endModal.classList.contains('hidden');
      this.dom.endModal.classList.remove('hidden');
      if (wasHidden) {
        const title =
          snap.winner === 'ALLY'
            ? 'VICTORY'
            : snap.winner === 'ENEMY'
              ? 'DEFEAT'
              : 'DRAW';
        this.setText('endTitle', title);
        this.setText('endSummary', `Final Score: ${snap.allyScore} - ${snap.enemyScore}`);
        if (this.dom.endBoardBody) {
          this.dom.endBoardBody.innerHTML = this.buildScoreboardRows(snap);
        }
      }
    }
  }

  private renderLobby(): void {
    this.root.innerHTML = `
      <div class="lobby-screen interactive">
        <div class="lobby-card">
          <div class="lobby-header">
            <div class="brand-title">
              <div class="brand-badge">SF</div>
              <div>
                <h1>STRIKEFORCE // TDM</h1>
                <div class="brand-sub">WEBGL2 • RAPIER3D WASM • SOLO VS TACTICAL BOTS</div>
              </div>
            </div>
            <div class="telemetry-pill">FPP PROTOTYPE</div>
          </div>

          <div class="lobby-grid">
            <div class="panel-box">
              <div class="section-label">Callsign</div>
              <div class="input-row">
                <input id="callsign-input" class="text-input" maxlength="16" value="${this.esc(this.config.callsign)}" />
              </div>

              <div class="section-label">Match Size (Solo + Bots)</div>
              <div class="pill-group" data-group="teamSize">
                ${([1, 2, 4] as const)
                  .map(
                    (n) =>
                      `<button class="pill-btn ${this.config.teamSize === n ? 'active' : ''}" data-val="${n}">${n}v${n}</button>`
                  )
                  .join('')}
              </div>

              <div class="section-label">Kill Limit</div>
              <div class="pill-group" data-group="killLimit">
                ${([15, 20, 30, 50] as const)
                  .map(
                    (n) =>
                      `<button class="pill-btn ${this.config.killLimit === n ? 'active' : ''}" data-val="${n}">${n} Kills</button>`
                  )
                  .join('')}
              </div>

              <div class="section-label">AI Bot Difficulty</div>
              <div class="pill-group" data-group="difficulty">
                ${(['EASY', 'NORMAL', 'PRO'] as Difficulty[])
                  .map(
                    (d) =>
                      `<button class="pill-btn ${this.config.difficulty === d ? 'active' : ''}" data-val="${d}">${d}</button>`
                  )
                  .join('')}
              </div>

              <div class="section-label">Graphics Preset (5600G Friendly)</div>
              <div class="pill-group" data-group="quality">
                ${(['LOW', 'MEDIUM', 'HIGH'] as QualityPreset[])
                  .map(
                    (q) =>
                      `<button class="pill-btn ${this.config.quality === q ? 'active' : ''}" data-val="${q}">${q}</button>`
                  )
                  .join('')}
              </div>

              <button id="deploy-btn" class="deploy-btn">DEPLOY TO WAREHOUSE ARENA</button>
            </div>

            <div class="panel-box">
              <div class="section-label">Tactical Controls</div>
              <div class="controls-list">
                <div><b>WASD</b> Move</div>
                <div><b>Shift</b> Sprint</div>
                <div><b>C</b> Crouch</div>
                <div><b>Shift + C</b> Tactical Slide</div>
                <div><b>Space</b> Jump</div>
                <div><b>Q / E</b> Lean Peek</div>
                <div><b>LMB</b> Shoot</div>
                <div><b>RMB</b> Scope / ADS</div>
                <div><b>V</b> Optic (No-Scope/Dot/2x/3x/4x/6x)</div>
                <div><b>R</b> Reload</div>
                <div><b>1 / 2 / X</b> Gun Switch</div>
                <div><b>B</b> Auto / Single Fire</div>
                <div><b>Tab / M</b> Board / Menu</div>
              </div>

              <div class="section-label">Character FPP Hand Skin</div>
              <div class="pill-group" data-group="characterSkin">
                ${(Object.keys(CHARACTER_SKINS) as CharacterSkinId[])
                  .map(
                    (s) =>
                      `<button class="pill-btn ${this.config.characterSkin === s ? 'active' : ''}" data-val="${s}">${CHARACTER_SKINS[s].label}</button>`
                  )
                  .join('')}
              </div>

              <div class="section-label">FPP Gun Skin (M416 & Pistol)</div>
              <div class="pill-group" data-group="gunSkin">
                ${(Object.keys(GUN_SKINS) as GunSkinId[])
                  .map(
                    (g) =>
                      `<button class="pill-btn ${this.config.gunSkin === g ? 'active' : ''}" data-val="${g}">${GUN_SKINS[g].label}</button>`
                  )
                  .join('')}
              </div>

              <div class="asset-note">
                <b>Custom 3D Models Ready:</b> Drop your <code>map.glb</code>, <code>character.glb</code>, <code>m416_fpp.glb</code>, or <code>pistol_fpp.glb</code> into <code>public/assets/models/</code> anytime and the game loads them automatically. Otherwise built-in low-poly models run immediately.
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const callsignInput = this.root.querySelector('#callsign-input') as HTMLInputElement;
    callsignInput.addEventListener('input', () => {
      this.config.callsign = callsignInput.value.trim() || 'GhostOps-01';
    });

    this.root.querySelectorAll('.pill-group').forEach((grp) => {
      const key = grp.getAttribute('data-group');
      grp.querySelectorAll('.pill-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          grp.querySelectorAll('.pill-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          const val = btn.getAttribute('data-val')!;
          if (key === 'teamSize') this.config.teamSize = Number(val) as 1 | 2 | 4;
          if (key === 'killLimit') this.config.killLimit = Number(val) as 15 | 20 | 30 | 50;
          if (key === 'difficulty') this.config.difficulty = val as Difficulty;
          if (key === 'quality') {
            this.config.quality = val as QualityPreset;
            this.settings.quality = val as QualityPreset;
            this.actions.onSettingsChange({ ...this.settings });
          }
          if (key === 'characterSkin') {
            this.config.characterSkin = val as CharacterSkinId;
            this.settings.characterSkin = val as CharacterSkinId;
            this.actions.onSettingsChange({ ...this.settings });
          }
          if (key === 'gunSkin') {
            this.config.gunSkin = val as GunSkinId;
            this.settings.gunSkin = val as GunSkinId;
            this.actions.onSettingsChange({ ...this.settings });
          }
        });
      });
    });

    this.root.querySelector('#deploy-btn')?.addEventListener('click', () => {
      this.actions.onStartMatch({ ...this.config });
    });
  }

  private renderMatchHud(): void {
    this.root.innerHTML = `
      <div id="damage-vignette" class="damage-vignette"></div>

      <div id="scope-overlay" class="scope-overlay hidden">
        <div class="scope-lens">
          <svg class="scope-reticle" viewBox="0 0 200 200" fill="none">
            <line x1="0" y1="100" x2="86" y2="100" stroke="#e2e8f0" stroke-width="1.2" />
            <line x1="114" y1="100" x2="200" y2="100" stroke="#e2e8f0" stroke-width="1.2" />
            <line x1="100" y1="0" x2="100" y2="86" stroke="#e2e8f0" stroke-width="1.2" />
            <line x1="100" y1="114" x2="100" y2="200" stroke="#e2e8f0" stroke-width="1.5" />
            <line x1="92" y1="118" x2="108" y2="118" stroke="#e2e8f0" stroke-width="1" />
            <line x1="94" y1="132" x2="106" y2="132" stroke="#e2e8f0" stroke-width="1" />
            <circle cx="100" cy="100" r="14" stroke="#f59e0b" stroke-width="1.2" stroke-opacity="0.7" />
            <circle cx="100" cy="100" r="2.2" fill="#ef4444" />
          </svg>
          <div id="scope-badge" class="scope-badge">2.0x PRISM</div>
        </div>
      </div>

      <div id="shield-pill" class="shield-pill hidden">SPAWN SHIELD 2s</div>

      <div class="hud-top-left">
        <div class="minimap-wrap">
          <canvas id="minimap-canvas" width="152" height="152"></canvas>
          <div class="minimap-label">RADAR</div>
        </div>
        <div class="hud-actions interactive">
          <button id="menu-btn" class="hud-chip-btn">[M] MENU</button>
          <button id="lock-btn-top" class="hud-chip-btn">[F2] LOCK AIM</button>
        </div>
      </div>

      <div class="hud-top-center">
        <div class="team-score-box">
          <span class="team-tag ally">ALLY</span>
          <span id="ally-score" class="score-num">0</span>
        </div>
        <div class="timer-box">
          <div id="timer-val" class="timer-val">8:00</div>
          <div id="kill-limit" class="timer-sub">TDM · FIRST TO 20</div>
        </div>
        <div class="team-score-box">
          <span id="enemy-score" class="score-num">0</span>
          <span class="team-tag enemy">ENEMY</span>
        </div>
      </div>

      <div class="hud-top-right">
        <div id="fps-val" class="telemetry-pill">60 FPS</div>
        <div id="killfeed" class="killfeed"></div>
      </div>

      <div id="crosshair-wrap" class="crosshair-wrap">
        <div class="crosshair-dot"></div>
        <div id="ch-top" class="crosshair-arm" style="left:50%;top:50%;width:2px;height:7px;"></div>
        <div id="ch-bot" class="crosshair-arm" style="left:50%;top:50%;width:2px;height:7px;"></div>
        <div id="ch-left" class="crosshair-arm" style="left:50%;top:50%;width:7px;height:2px;"></div>
        <div id="ch-right" class="crosshair-arm" style="left:50%;top:50%;width:7px;height:2px;"></div>
      </div>

      <svg id="reload-ring" class="reload-ring hidden" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="16" fill="none" stroke="rgba(148,163,184,0.25)" stroke-width="3"/>
        <circle id="reload-arc" cx="20" cy="20" r="16" fill="none" stroke="#38bdf8" stroke-width="3"
          stroke-dasharray="100.5" stroke-dashoffset="100.5" transform="rotate(-90 20 20)"/>
      </svg>
      <div id="reload-label" class="shield-pill hidden" style="top:54%;background:rgba(7,11,20,0.82);border-color:#38bdf8;">RELOADING...</div>

      <svg id="hitmarker" class="hitmarker" viewBox="0 0 28 28" stroke="#f8fafc" stroke-width="2.5" stroke-linecap="round">
        <line x1="4" y1="4" x2="10" y2="10" />
        <line x1="24" y1="4" x2="18" y2="10" />
        <line x1="4" y1="24" x2="10" y2="18" />
        <line x1="24" y1="24" x2="18" y2="18" />
      </svg>

      <button id="lock-banner" class="lock-banner interactive">CLICK OR PRESS F2 TO LOCK MOUSE AIM</button>

      <div id="respawn-banner" class="respawn-banner hidden">
        <div style="font-size:12px;color:#f87171;font-weight:800;letter-spacing:1px;">ELIMINATED</div>
        <div style="font-size:22px;font-weight:900;margin-top:4px;">RESPAWNING IN <span id="respawn-sec">3</span>s</div>
      </div>

      <div class="hud-bottom-left">
        <div id="stance-pill" class="stance-pill">STAND</div>
        <div class="stat-bar-row">
          <div class="stat-bar-lbl">HP</div>
          <div class="stat-bar-track"><div id="hp-fill" class="stat-bar-fill hp" style="width:100%"></div></div>
          <div id="hp-val" class="stat-bar-val">100</div>
        </div>
        <div class="stat-bar-row">
          <div class="stat-bar-lbl">AR</div>
          <div class="stat-bar-track"><div id="ar-fill" class="stat-bar-fill ar" style="width:100%"></div></div>
          <div id="ar-val" class="stat-bar-val">50</div>
        </div>
      </div>

      <div class="hud-bottom-right">
        <div id="weapon-name" class="weapon-name">M416 Tactical</div>
        <div id="weapon-meta" class="weapon-meta">[AUTO] · [B] Mode</div>
        <div class="ammo-row">
          <span id="mag-val" class="ammo-mag">30</span>
          <span id="res-val" class="ammo-res">/ 150</span>
        </div>
        <div class="weapon-slots">
          <div id="slot-1" class="slot-chip active">[1] M416</div>
          <div id="slot-2" class="slot-chip">[2] P92</div>
          <div class="slot-chip">[R] Reload</div>
        </div>
      </div>

      <!-- Scoreboard Modal -->
      <div id="scoreboard-modal" class="modal-backdrop hidden">
        <div class="modal-box">
          <h3 style="margin:0;">MATCH SCOREBOARD</h3>
          <table class="scoreboard-table">
            <thead><tr><th>Player</th><th>Team</th><th>K / D</th><th>HS</th></tr></thead>
            <tbody id="scoreboard-body"></tbody>
          </table>
        </div>
      </div>

      <!-- Pause / Settings Modal -->
      <div id="pause-modal" class="modal-backdrop interactive hidden">
        <div class="modal-box">
          <h3 style="margin:0 0 12px 0;">MATCH MENU & SETTINGS</h3>
          <div class="slider-row">
            <span>FOV (<b id="fov-lbl">${this.settings.fov}°</b>)</span>
            <input id="fov-slider" type="range" min="75" max="110" value="${this.settings.fov}" />
          </div>
          <div class="slider-row">
            <span>Sensitivity (<b id="sens-lbl">${this.settings.sensitivity.toFixed(2)}</b>)</span>
            <input id="sens-slider" type="range" min="0.2" max="3.0" step="0.05" value="${this.settings.sensitivity}" />
          </div>
          <div class="slider-row">
            <span>ADS Multiplier (<b id="ads-lbl">${this.settings.adsSensitivityMultiplier.toFixed(2)}x</b>)</span>
            <input id="ads-slider" type="range" min="0.3" max="1.4" step="0.05" value="${this.settings.adsSensitivityMultiplier}" />
          </div>
          <div class="slider-row">
            <span>Volume (<b id="vol-lbl">${Math.round(this.settings.masterVolume * 100)}%</b>)</span>
            <input id="vol-slider" type="range" min="0" max="1" step="0.05" value="${this.settings.masterVolume}" />
          </div>
          <label class="slider-row" style="cursor:pointer;">
            <span>Toggle Crouch (instead of Hold C)</span>
            <input id="crouch-toggle" type="checkbox" ${this.settings.toggleCrouch ? 'checked' : ''} />
          </label>
          <div class="slider-row">
            <span>FPP Hand Skin</span>
            <select id="char-skin-select" class="text-input" style="width:auto;padding:5px 8px;font-size:12px;">
              ${(Object.keys(CHARACTER_SKINS) as CharacterSkinId[])
                .map(
                  (s) =>
                    `<option value="${s}" ${this.settings.characterSkin === s ? 'selected' : ''}>${CHARACTER_SKINS[s].label}</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="slider-row">
            <span>FPP Gun Skin</span>
            <select id="gun-skin-select" class="text-input" style="width:auto;padding:5px 8px;font-size:12px;">
              ${(Object.keys(GUN_SKINS) as GunSkinId[])
                .map(
                  (g) =>
                    `<option value="${g}" ${this.settings.gunSkin === g ? 'selected' : ''}>${GUN_SKINS[g].label}</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="modal-btn-row">
            <button id="resume-btn" class="deploy-btn" style="margin:0;">RESUME & LOCK MOUSE</button>
            <button id="leave-btn" class="secondary-btn">LEAVE TO LOBBY</button>
          </div>
        </div>
      </div>

      <!-- End Match Modal -->
      <div id="end-modal" class="modal-backdrop interactive hidden">
        <div class="modal-box">
          <h2 id="end-title" style="margin:0;color:#38bdf8;">VICTORY</h2>
          <div id="end-summary" style="color:#94a3b8;font-size:13px;margin-top:4px;"></div>
          <table class="scoreboard-table">
            <thead><tr><th>Player</th><th>Team</th><th>K / D</th><th>HS</th></tr></thead>
            <tbody id="end-board-body"></tbody>
          </table>
          <div class="modal-btn-row">
            <button id="rematch-btn" class="deploy-btn" style="margin:0;">PLAY AGAIN</button>
            <button id="end-lobby-btn" class="secondary-btn">BACK TO LOBBY</button>
          </div>
        </div>
      </div>
    `;

    this.cacheDom();
    this.bindMatchHudEvents();
  }

  private cacheDom(): void {
    this.minimapCanvas = this.root.querySelector('#minimap-canvas');
    this.minimapCtx = this.minimapCanvas?.getContext('2d') ?? null;

    const mapIds: Record<string, string> = {
      damageVignette: '#damage-vignette',
      scopeOverlay: '#scope-overlay',
      scopeBadge: '#scope-badge',
      shieldPill: '#shield-pill',
      allyScore: '#ally-score',
      enemyScore: '#enemy-score',
      timerVal: '#timer-val',
      killLimit: '#kill-limit',
      fpsVal: '#fps-val',
      killfeed: '#killfeed',
      crosshairWrap: '#crosshair-wrap',
      chTop: '#ch-top',
      chBot: '#ch-bot',
      chLeft: '#ch-left',
      chRight: '#ch-right',
      reloadRing: '#reload-ring',
      reloadArc: '#reload-arc',
      reloadLabel: '#reload-label',
      hitmarker: '#hitmarker',
      lockBanner: '#lock-banner',
      respawnBanner: '#respawn-banner',
      respawnSec: '#respawn-sec',
      stancePill: '#stance-pill',
      hpFill: '#hp-fill',
      hpVal: '#hp-val',
      arFill: '#ar-fill',
      arVal: '#ar-val',
      weaponName: '#weapon-name',
      weaponMeta: '#weapon-meta',
      magVal: '#mag-val',
      resVal: '#res-val',
      slot1: '#slot-1',
      slot2: '#slot-2',
      scoreboardModal: '#scoreboard-modal',
      scoreboardBody: '#scoreboard-body',
      pauseModal: '#pause-modal',
      endModal: '#end-modal',
      endTitle: '#end-title',
      endSummary: '#end-summary',
      endBoardBody: '#end-board-body',
    };

    this.dom = {};
    for (const [key, sel] of Object.entries(mapIds)) {
      const el = this.root.querySelector(sel) as HTMLElement | null;
      if (el) this.dom[key] = el;
    }
  }

  private bindMatchHudEvents(): void {
    this.root.querySelector('#menu-btn')?.addEventListener('click', () => {
      this.setPaused(!this.paused);
    });
    this.root.querySelector('#lock-btn-top')?.addEventListener('click', () => {
      this.actions.onLockPointer();
    });
    this.dom.lockBanner?.addEventListener('click', () => {
      this.actions.onLockPointer();
    });
    this.root.querySelector('#resume-btn')?.addEventListener('click', () => {
      this.setPaused(false);
      this.actions.onLockPointer();
    });
    this.root.querySelector('#leave-btn')?.addEventListener('click', () => {
      this.actions.onLeaveToLobby();
    });
    this.root.querySelector('#rematch-btn')?.addEventListener('click', () => {
      this.actions.onStartMatch({ ...this.config });
    });
    this.root.querySelector('#end-lobby-btn')?.addEventListener('click', () => {
      this.actions.onLeaveToLobby();
    });

    const fovSlider = this.root.querySelector('#fov-slider') as HTMLInputElement;
    fovSlider?.addEventListener('input', () => {
      this.settings.fov = Number(fovSlider.value);
      const lbl = this.root.querySelector('#fov-lbl');
      if (lbl) lbl.textContent = `${this.settings.fov}°`;
      this.actions.onSettingsChange({ ...this.settings });
    });

    const sensSlider = this.root.querySelector('#sens-slider') as HTMLInputElement;
    sensSlider?.addEventListener('input', () => {
      this.settings.sensitivity = Number(sensSlider.value);
      const lbl = this.root.querySelector('#sens-lbl');
      if (lbl) lbl.textContent = this.settings.sensitivity.toFixed(2);
      this.actions.onSettingsChange({ ...this.settings });
    });

    const adsSlider = this.root.querySelector('#ads-slider') as HTMLInputElement;
    adsSlider?.addEventListener('input', () => {
      this.settings.adsSensitivityMultiplier = Number(adsSlider.value);
      const lbl = this.root.querySelector('#ads-lbl');
      if (lbl) lbl.textContent = `${this.settings.adsSensitivityMultiplier.toFixed(2)}x`;
      this.actions.onSettingsChange({ ...this.settings });
    });

    const volSlider = this.root.querySelector('#vol-slider') as HTMLInputElement;
    volSlider?.addEventListener('input', () => {
      this.settings.masterVolume = Number(volSlider.value);
      const lbl = this.root.querySelector('#vol-lbl');
      if (lbl) lbl.textContent = `${Math.round(this.settings.masterVolume * 100)}%`;
      this.actions.onSettingsChange({ ...this.settings });
    });

    const crouchCheck = this.root.querySelector('#crouch-toggle') as HTMLInputElement;
    crouchCheck?.addEventListener('change', () => {
      this.settings.toggleCrouch = crouchCheck.checked;
      this.actions.onSettingsChange({ ...this.settings });
    });

    const charSkinSel = this.root.querySelector('#char-skin-select') as HTMLSelectElement;
    charSkinSel?.addEventListener('change', () => {
      const val = charSkinSel.value as CharacterSkinId;
      this.settings.characterSkin = val;
      this.config.characterSkin = val;
      this.actions.onSettingsChange({ ...this.settings });
    });

    const gunSkinSel = this.root.querySelector('#gun-skin-select') as HTMLSelectElement;
    gunSkinSel?.addEventListener('change', () => {
      const val = gunSkinSel.value as GunSkinId;
      this.settings.gunSkin = val;
      this.config.gunSkin = val;
      this.actions.onSettingsChange({ ...this.settings });
    });
  }

  private drawMinimap(snap: HudSnapshot): void {
    const ctx = this.minimapCtx;
    const canvas = this.minimapCanvas;
    if (!ctx || !canvas) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle radar grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.beginPath();
    ctx.moveTo(w / 2, 8);
    ctx.lineTo(w / 2, h - 8);
    ctx.moveTo(8, h / 2);
    ctx.lineTo(w - 8, h / 2);
    ctx.stroke();

    const ext = snap.arenaHalfExtent;
    const toPx = (x: number, z: number): [number, number] => {
      const nx = (x + ext) / (ext * 2);
      const nz = 1 - (z + ext) / (ext * 2);
      return [8 + nx * (w - 16), 8 + nz * (h - 16)];
    };

    for (const u of snap.minimapUnits) {
      if (!u.alive) continue;
      const [px, py] = toPx(u.x, u.z);
      if (u.isPlayer) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(u.yaw);
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(4.5, 5);
        ctx.lineTo(-4.5, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = u.team === 'ALLY' ? '#22c55e' : '#ef4444';
        ctx.beginPath();
        ctx.arc(px, py, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private buildScoreboardRows(snap: HudSnapshot): string {
    const sorted = [...snap.participants].sort((a, b) => b.kills - a.kills);
    return sorted
      .map(
        (p) => `
      <tr>
        <td style="font-weight:${p.isPlayer ? '800' : '600'};color:${p.isPlayer ? '#38bdf8' : '#f8fafc'}">${this.esc(p.name)}</td>
        <td style="color:${p.team === 'ALLY' ? '#38bdf8' : '#f87171'};font-weight:700">${p.team}</td>
        <td style="font-family:var(--font-mono)">${p.kills} / ${p.deaths}</td>
        <td style="font-family:var(--font-mono)">${p.headshots}</td>
      </tr>`
      )
      .join('');
  }

  private setText(key: string, val: string): void {
    const el = this.dom[key];
    if (el && el.textContent !== val) {
      el.textContent = val;
    }
  }

  private esc(s: string): string {
    return s
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }
}
