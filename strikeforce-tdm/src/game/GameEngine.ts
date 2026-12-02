import {
  Color3,
  Engine,
  MeshBuilder,
  Ray,
  Scene,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import RAPIER from '@dimforge/rapier3d-compat';
import type { AudioEngine } from '../audio/AudioEngine';
import type {
  GameSettings,
  HudSnapshot,
  KillFeedEntry,
  MatchConfig,
  MinimapUnit,
  ParticipantStats,
  Team,
  WeaponDefinition,
} from '../types';
import { ArenaBuilder, type ArenaData } from './ArenaBuilder';
import { BotManager, type BotEntity } from './BotManager';
import { clearModelCache, fetchCustomModelsConfig } from './ModelLoader';
import { PlayerController } from './PlayerController';
import { WeaponSystem } from './WeaponSystem';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onHitMarker: (isHeadshot: boolean) => void;
  onPlayerDamaged: () => void;
  onTogglePause: () => void;
  onScoreboardChange: (open: boolean) => void;
}

export class GameEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly audio: AudioEngine;
  private readonly callbacks: EngineCallbacks;

  private engine: Engine;
  private scene: Scene | null = null;
  private world: RAPIER.World | null = null;
  private arena: ArenaData | null = null;
  private player: PlayerController | null = null;
  private weapons: WeaponSystem | null = null;
  private bots: BotManager | null = null;

  private rapierInitialized = false;
  private running = false;
  private paused = false;

  private config: MatchConfig;
  private settings: GameSettings;

  private playerHp = 100;
  private playerArmor = 50;
  private playerAlive = true;
  private playerRespawnTimer = 0;
  private playerSpawnShieldTimer = 2.5;
  private playerKills = 0;
  private playerDeaths = 0;
  private playerHeadshots = 0;
  private timeSinceDamaged = 10;

  private allyScore = 0;
  private enemyScore = 0;
  private timeRemainingSec = 480;
  private matchEnded = false;
  private winner: Team | 'DRAW' | null = null;

  private killFeed: KillFeedEntry[] = [];
  private nextKillId = 1;
  private hudTimer = 0;

  private sparkMat: StandardMaterial | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    audio: AudioEngine,
    config: MatchConfig,
    settings: GameSettings,
    callbacks: EngineCallbacks
  ) {
    this.canvas = canvas;
    this.audio = audio;
    this.config = config;
    this.settings = settings;
    this.callbacks = callbacks;

    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.applyQualityScaling(settings.quality);

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onGlobalKeyDown);
    window.addEventListener('keyup', this.onGlobalKeyUp);
  }

  public async startMatch(config: MatchConfig, settings: GameSettings): Promise<void> {
    this.config = config;
    this.settings = settings;
    this.stopMatch();

    if (!this.rapierInitialized) {
      await RAPIER.init();
      this.rapierInitialized = true;
    }

    this.applyQualityScaling(settings.quality);
    const modelsConfig = await fetchCustomModelsConfig();

    const scene = new Scene(this.engine);
    this.scene = scene;

    const world = new RAPIER.World({ x: 0, y: -18.5, z: 0 });
    this.world = world;

    const sparkMat = new StandardMaterial('impact_spark_mat', scene);
    sparkMat.emissiveColor = new Color3(1, 0.85, 0.35);
    sparkMat.disableLighting = true;
    this.sparkMat = sparkMat;

    const arenaBuilder = new ArenaBuilder(scene, world, RAPIER);
    this.arena = await arenaBuilder.build(config.quality, modelsConfig);

    const playerSpawn = this.arena.allySpawns[0].clone();
    this.player = new PlayerController(
      scene,
      this.canvas,
      world,
      RAPIER,
      this.audio,
      settings,
      playerSpawn
    );

    this.weapons = new WeaponSystem(
      scene,
      this.player.camera,
      this.audio,
      (ray, def) => this.handlePlayerShot(ray, def),
      (pitch, yaw) => this.player?.addRecoil(pitch, yaw)
    );
    await this.weapons.initModels(modelsConfig, config.characterSkin, config.gunSkin);

    this.bots = new BotManager(
      scene,
      this.audio,
      this.arena.allySpawns,
      this.arena.enemySpawns,
      this.arena.waypoints,
      this.arena.shadowGenerator
    );
    await this.bots.spawnTeams(config.teamSize, config.difficulty, modelsConfig);

    // Reset match state
    this.playerHp = 100;
    this.playerArmor = 50;
    this.playerAlive = true;
    this.playerRespawnTimer = 0;
    this.playerSpawnShieldTimer = 2.5;
    this.playerKills = 0;
    this.playerDeaths = 0;
    this.playerHeadshots = 0;
    this.allyScore = 0;
    this.enemyScore = 0;
    this.timeRemainingSec = 480;
    this.matchEnded = false;
    this.winner = null;
    this.killFeed = [];
    this.paused = false;

    this.setGameplayActive(true);
    this.running = true;

    this.engine.runRenderLoop(() => {
      if (!this.running || !this.scene) return;
      const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
      this.tick(dt);
      this.scene.render();
    });
  }

  public stopMatch(): void {
    this.running = false;
    this.engine.stopRenderLoop();
    this.player?.releaseLock();
    this.player?.dispose();
    this.weapons?.dispose();
    this.bots?.clearBots();
    clearModelCache();
    this.scene?.dispose();
    this.world?.free();

    this.player = null;
    this.weapons = null;
    this.bots = null;
    this.scene = null;
    this.world = null;
    this.arena = null;
    this.sparkMat = null;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.setGameplayActive(!paused && !this.matchEnded && this.playerAlive);
    if (paused) {
      this.player?.releaseLock();
    }
  }

  public lockPointer(): void {
    if (!this.paused && !this.matchEnded) {
      this.player?.requestLock();
    }
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
    this.config.characterSkin = settings.characterSkin;
    this.config.gunSkin = settings.gunSkin;
    this.audio.setVolume(settings.masterVolume);
    this.player?.updateSettings(settings);
    this.weapons?.applySkins(settings.characterSkin, settings.gunSkin);
    this.applyQualityScaling(settings.quality);
  }

  public dispose(): void {
    this.stopMatch();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onGlobalKeyDown);
    window.removeEventListener('keyup', this.onGlobalKeyUp);
    this.engine.dispose();
  }

  private tick(dt: number): void {
    if (!this.world || !this.player || !this.weapons || !this.bots || !this.arena) return;

    if (!this.matchEnded) {
      this.timeRemainingSec = Math.max(0, this.timeRemainingSec - dt);
      if (this.timeRemainingSec <= 0) {
        this.endMatch(
          this.allyScore > this.enemyScore
            ? 'ALLY'
            : this.enemyScore > this.allyScore
              ? 'ENEMY'
              : 'DRAW'
        );
      }
    }

    const active = !this.paused && !this.matchEnded;
    this.setGameplayActive(active && this.playerAlive);

    if (active) {
      if (!this.playerAlive) {
        this.playerRespawnTimer -= dt;
        if (this.playerRespawnTimer <= 0) {
          this.respawnPlayer();
        }
      } else {
        this.timeSinceDamaged += dt;
        if (this.playerSpawnShieldTimer > 0) {
          this.playerSpawnShieldTimer = Math.max(0, this.playerSpawnShieldTimer - dt);
        }
        if (this.timeSinceDamaged > 4.5 && this.playerHp < 100) {
          this.playerHp = Math.min(100, this.playerHp + 12 * dt);
        }

        const def = this.weapons.getActiveDef();
        const targetFov = this.weapons.getTargetFov(this.settings.fov);

        this.player.update(
          dt,
          def.moveSpeedMultiplier,
          this.weapons.isAds,
          targetFov,
          def.recoil.recoverySpeed
        );

        this.world.step();

        this.weapons.update(
          dt,
          this.player.isPointerLocked(),
          this.player.stance,
          this.player.moveSpeedRatio,
          this.player.isSprinting
        );
      }

      this.bots.update(
        dt,
        this.player.getPosition(),
        this.playerAlive,
        this.playerSpawnShieldTimer > 0,
        (dmg, shooter, isHs) => this.handlePlayerHit(dmg, shooter, isHs),
        (killer, victim, isHs) => this.handleBotKillBot(killer, victim, isHs)
      );
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.04) {
      this.hudTimer = 0;
      this.emitHudSnapshot();
    }
  }

  private handlePlayerShot(ray: Ray, def: WeaponDefinition): void {
    if (!this.scene || !this.bots) return;
    this.playerSpawnShieldTimer = 0; // Firing ends spawn protection early

    const pick = this.scene.pickWithRay(ray, (m) => m.isPickable);
    if (!pick || !pick.hit || !pick.pickedMesh || !pick.pickedPoint) return;

    this.spawnImpactEffect(pick.pickedPoint, ray.origin);

    const hitTarget = this.bots.resolveHit(pick.pickedMesh);
    if (!hitTarget) return;
    if (hitTarget.bot.team === 'ALLY') return; // friendly fire off

    const baseDmg =
      hitTarget.zone === 'head'
        ? def.damage.head
        : hitTarget.zone === 'chest'
          ? def.damage.chest
          : def.damage.limb;

    const res = this.bots.applyDamage(hitTarget.bot, baseDmg, hitTarget.zone);
    if (res.damageDealt > 0) {
      const isHeadshot = hitTarget.zone === 'head';
      this.audio.playHitmarker(isHeadshot);
      this.callbacks.onHitMarker(isHeadshot);

      if (res.killed) {
        this.playerKills += 1;
        if (isHeadshot) this.playerHeadshots += 1;
        this.allyScore += 1;
        this.pushKillFeed(
          this.config.callsign,
          'ALLY',
          hitTarget.bot.name,
          'ENEMY',
          def.name,
          isHeadshot
        );
        this.checkWinCondition();
      }
    }
  }

  private handlePlayerHit(damage: number, shooter: BotEntity, isHeadshot: boolean): void {
    if (!this.playerAlive || this.matchEnded || this.playerSpawnShieldTimer > 0) return;

    this.timeSinceDamaged = 0;
    this.audio.playHurt();
    this.callbacks.onPlayerDamaged();

    let remaining = damage;
    if (this.playerArmor > 0) {
      const absorbed = Math.min(this.playerArmor, Math.ceil(damage * 0.45));
      this.playerArmor -= absorbed;
      remaining -= absorbed;
    }

    this.playerHp = Math.max(0, this.playerHp - remaining);
    if (this.playerHp === 0) {
      this.playerAlive = false;
      this.playerDeaths += 1;
      this.playerRespawnTimer = 3.0;
      shooter.kills += 1;
      if (isHeadshot) shooter.headshots += 1;
      this.enemyScore += 1;

      this.pushKillFeed(
        shooter.name,
        'ENEMY',
        this.config.callsign,
        'ALLY',
        'M416 Tactical',
        isHeadshot
      );
      this.checkWinCondition();
    }
  }

  private handleBotKillBot(killer: BotEntity, victim: BotEntity, isHeadshot: boolean): void {
    if (this.matchEnded) return;
    if (killer.team === 'ALLY') this.allyScore += 1;
    else this.enemyScore += 1;

    this.pushKillFeed(
      killer.name,
      killer.team,
      victim.name,
      victim.team,
      'M416 Tactical',
      isHeadshot
    );
    this.checkWinCondition();
  }

  private respawnPlayer(): void {
    if (!this.arena || !this.player || !this.weapons) return;
    const pool = this.arena.allySpawns;
    const spawn = pool[Math.floor(Math.random() * pool.length)];
    this.player.respawn(spawn, 0);
    this.weapons.resetAmmo();
    this.playerHp = 100;
    this.playerArmor = 50;
    this.playerAlive = true;
    this.playerSpawnShieldTimer = 2.5;
    this.timeSinceDamaged = 10;
  }

  private checkWinCondition(): void {
    if (this.allyScore >= this.config.killLimit) {
      this.endMatch('ALLY');
    } else if (this.enemyScore >= this.config.killLimit) {
      this.endMatch('ENEMY');
    }
  }

  private endMatch(winner: Team | 'DRAW'): void {
    this.matchEnded = true;
    this.winner = winner;
    this.setGameplayActive(false);
    this.player?.releaseLock();
    this.emitHudSnapshot();
  }

  private pushKillFeed(
    killerName: string,
    killerTeam: Team,
    victimName: string,
    victimTeam: Team,
    weaponName: string,
    isHeadshot: boolean
  ): void {
    this.killFeed.unshift({
      id: this.nextKillId++,
      killerName,
      killerTeam,
      victimName,
      victimTeam,
      weaponName,
      isHeadshot,
      timestamp: performance.now(),
    });
    if (this.killFeed.length > 5) {
      this.killFeed.length = 5;
    }
  }

  private spawnImpactEffect(point: Vector3, origin: Vector3): void {
    if (!this.scene || !this.sparkMat) return;
    const spark = MeshBuilder.CreateBox('spark', { size: 0.08 }, this.scene);
    spark.position.copyFrom(point);
    spark.material = this.sparkMat;
    spark.isPickable = false;

    const tracer = MeshBuilder.CreateLines(
      'tracer',
      { points: [origin.add(new Vector3(0, -0.05, 0)), point] },
      this.scene
    );
    tracer.color = new Color3(1, 0.88, 0.5);
    tracer.isPickable = false;

    window.setTimeout(() => {
      spark.dispose();
      tracer.dispose();
    }, 65);
  }

  private emitHudSnapshot(): void {
    if (!this.player || !this.weapons || !this.bots || !this.arena) return;

    const participants: ParticipantStats[] = [
      {
        id: 'player',
        name: this.config.callsign,
        team: 'ALLY',
        isPlayer: true,
        kills: this.playerKills,
        deaths: this.playerDeaths,
        headshots: this.playerHeadshots,
        alive: this.playerAlive,
      },
      ...this.bots.bots.map((b) => ({
        id: b.id,
        name: b.name,
        team: b.team,
        isPlayer: false,
        kills: b.kills,
        deaths: b.deaths,
        headshots: b.headshots,
        alive: b.alive,
      })),
    ];

    const pPos = this.player.getPosition();
    const minimapUnits: MinimapUnit[] = [
      {
        x: pPos.x,
        z: pPos.z,
        yaw: this.player.yaw,
        team: 'ALLY',
        isPlayer: true,
        alive: this.playerAlive,
      },
      ...this.bots.bots.map((b) => ({
        x: b.root.position.x,
        z: b.root.position.z,
        yaw: b.yaw,
        team: b.team,
        isPlayer: false,
        alive: b.alive,
      })),
    ];

    const spreadDeg = this.weapons.getSpreadDegrees(
      this.player.stance,
      this.player.moveSpeedRatio
    );

    this.callbacks.onHudUpdate({
      hp: Math.ceil(this.playerHp),
      armor: Math.ceil(this.playerArmor),
      stance: this.player.stance,
      allyScore: this.allyScore,
      enemyScore: this.enemyScore,
      killLimit: this.config.killLimit,
      timeRemainingSec: Math.ceil(this.timeRemainingSec),
      fps: Math.round(this.engine.getFps()),
      activeWeapon: this.weapons.getActiveDef(),
      activeState: this.weapons.getActiveState(),
      allStates: this.weapons.states,
      isAds: this.weapons.isAds,
      adsAlpha: this.weapons.adsAlpha,
      opticMode: this.weapons.opticMode,
      isReloading: this.weapons.isReloading,
      reloadProgress: this.weapons.reloadProgress,
      isSwapping: this.weapons.isSwapping,
      spreadPx: Math.max(4, Math.min(28, spreadDeg * 5.2)),
      pointerLocked: this.player.isPointerLocked(),
      respawnSec: this.playerAlive ? 0 : Math.ceil(this.playerRespawnTimer),
      spawnShieldSec: this.playerAlive ? Math.ceil(this.playerSpawnShieldTimer) : 0,
      matchEnded: this.matchEnded,
      winner: this.winner,
      participants,
      killFeed: this.killFeed,
      minimapUnits,
      arenaHalfExtent: this.arena.halfExtent,
    });
  }

  private setGameplayActive(active: boolean): void {
    this.player?.setInputEnabled(active);
    this.weapons?.setInputEnabled(active);
  }

  private applyQualityScaling(quality: MatchConfig['quality']): void {
    // Helps integrated GPUs like Ryzen 5 5600G maintain locked 60+ FPS
    const scale = quality === 'LOW' ? 1.35 : quality === 'MEDIUM' ? 1.1 : 1.0;
    this.engine.setHardwareScalingLevel(scale);
  }

  private onResize = (): void => {
    this.engine.resize();
  };

  private onGlobalKeyDown = (e: KeyboardEvent): void => {
    if (!this.running) return;
    if (e.code === 'F2' && !this.paused && !this.matchEnded) {
      e.preventDefault();
      this.lockPointer();
    } else if (e.code === 'KeyM' && !e.repeat && !this.matchEnded) {
      e.preventDefault();
      this.callbacks.onTogglePause();
    } else if (e.code === 'Tab') {
      e.preventDefault();
      this.callbacks.onScoreboardChange(true);
    }
  };

  private onGlobalKeyUp = (e: KeyboardEvent): void => {
    if (!this.running) return;
    if (e.code === 'Tab') {
      e.preventDefault();
      this.callbacks.onScoreboardChange(false);
    }
  };
}
