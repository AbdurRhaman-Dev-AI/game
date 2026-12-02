import {
  AbstractMesh,
  AnimationGroup,
  Color3,
  MeshBuilder,
  Observer,
  PBRMaterial,
  Ray,
  Scene,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { AudioEngine } from '../audio/AudioEngine';
import type { CustomModelsConfig, Difficulty, Team } from '../types';
import { tryLoadCustomModel } from './ModelLoader';

export type HitZone = 'head' | 'chest' | 'limb';

interface MixamoRigController {
  allAnims: AnimationGroup[];
  idle: AnimationGroup | null;
  run: AnimationGroup | null;
  death: AnimationGroup | null;
  fire: AnimationGroup | null;
  currentState: 'idle' | 'run' | 'death' | 'fire';
  rightHand: TransformNode | null;
  leftHand: TransformNode | null;
  gunPivot: TransformNode | null;
}

export interface BotEntity {
  id: string;
  name: string;
  team: Team;
  root: TransformNode;
  animPivot: TransformNode;
  mixamo: MixamoRigController | null;
  hitMeshes: Array<{ mesh: AbstractMesh; zone: HitZone }>;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  spawnShieldTimer: number;
  deathAnimTimer: number;
  fireAnimTimer: number;
  kills: number;
  deaths: number;
  headshots: number;
  yaw: number;
  targetYaw: number;
  isMoving: boolean;
  hitFlinch: number;
  targetWaypoint: Vector3;
  fireCooldown: number;
  strafeDir: number;
  strafeTimer: number;
}

const ALLY_NAMES = ['Reaper-AI', 'Nomad-AI', 'Titan-AI'];
const ENEMY_NAMES = ['Ghost-AI', 'Kestrel-AI', 'Spectre-AI', 'Falcon-AI'];

export class BotManager {
  public bots: BotEntity[] = [];

  private readonly scene: Scene;
  private readonly audio: AudioEngine;
  private readonly allySpawns: Vector3[];
  private readonly enemySpawns: Vector3[];
  private readonly waypoints: Vector3[];
  private readonly shadowGenerator: ShadowGenerator | null;

  private allyMat: StandardMaterial;
  private enemyMat: StandardMaterial;
  private allyRingMat: StandardMaterial;
  private enemyRingMat: StandardMaterial;
  private skinMat: StandardMaterial;
  private helmetMat: StandardMaterial;
  private gunMat: StandardMaterial;

  private difficulty: Difficulty = 'NORMAL';
  private hitLookup = new Map<AbstractMesh, { bot: BotEntity; zone: HitZone }>();
  private afterAnimObserver: Observer<Scene> | null = null;

  constructor(
    scene: Scene,
    audio: AudioEngine,
    allySpawns: Vector3[],
    enemySpawns: Vector3[],
    waypoints: Vector3[],
    shadowGenerator: ShadowGenerator | null
  ) {
    this.scene = scene;
    this.audio = audio;
    this.allySpawns = allySpawns;
    this.enemySpawns = enemySpawns;
    this.waypoints = waypoints;
    this.shadowGenerator = shadowGenerator;

    this.allyMat = this.makeMat('bot_ally_mat', new Color3(0.14, 0.48, 0.78));
    this.enemyMat = this.makeMat('bot_enemy_mat', new Color3(0.76, 0.18, 0.18));

    this.allyRingMat = new StandardMaterial('ally_ring_mat', this.scene);
    this.allyRingMat.emissiveColor = new Color3(0.18, 0.75, 1.0);
    this.allyRingMat.disableLighting = true;

    this.enemyRingMat = new StandardMaterial('enemy_ring_mat', this.scene);
    this.enemyRingMat.emissiveColor = new Color3(1.0, 0.22, 0.22);
    this.enemyRingMat.disableLighting = true;

    this.skinMat = this.makeMat('bot_skin_mat', new Color3(0.84, 0.68, 0.56));
    this.helmetMat = this.makeMat('bot_helmet_mat', new Color3(0.16, 0.18, 0.22));
    this.gunMat = this.makeMat('bot_gun_mat', new Color3(0.12, 0.13, 0.16));

    this.afterAnimObserver = this.scene.onAfterAnimationsObservable.add(() => {
      for (const bot of this.bots) {
        if (bot.alive || bot.deathAnimTimer > 0) {
          this.syncBoneMountedGun(bot);
        }
      }
    });
  }

  public async spawnTeams(
    teamSize: 1 | 2 | 4,
    difficulty: Difficulty,
    modelsConfig: CustomModelsConfig
  ): Promise<void> {
    this.difficulty = difficulty;
    this.clearBots();
    if (!this.afterAnimObserver) {
      this.afterAnimObserver = this.scene.onAfterAnimationsObservable.add(() => {
        for (const bot of this.bots) {
          if (bot.alive || bot.deathAnimTimer > 0) {
            this.syncBoneMountedGun(bot);
          }
        }
      });
    }

    const allyBotCount = Math.max(0, teamSize - 1);
    const enemyBotCount = teamSize;

    for (let i = 0; i < allyBotCount; i++) {
      const bot = await this.createBot(
        `ally_${i}`,
        ALLY_NAMES[i % ALLY_NAMES.length],
        'ALLY',
        this.allySpawns[(i + 1) % this.allySpawns.length],
        modelsConfig
      );
      this.bots.push(bot);
    }

    for (let i = 0; i < enemyBotCount; i++) {
      const bot = await this.createBot(
        `enemy_${i}`,
        ENEMY_NAMES[i % ENEMY_NAMES.length],
        'ENEMY',
        this.enemySpawns[i % this.enemySpawns.length],
        modelsConfig
      );
      this.bots.push(bot);
    }
  }

  public resolveHit(mesh: AbstractMesh): { bot: BotEntity; zone: HitZone } | null {
    return this.hitLookup.get(mesh) ?? null;
  }

  public applyDamage(
    bot: BotEntity,
    rawDamage: number,
    _zone: HitZone
  ): { killed: boolean; damageDealt: number } {
    if (!bot.alive || bot.spawnShieldTimer > 0) {
      return { killed: false, damageDealt: 0 };
    }
    const dmg = Math.round(rawDamage);
    bot.hp = Math.max(0, bot.hp - dmg);
    bot.hitFlinch = 1.0;

    if (bot.hp === 0) {
      bot.alive = false;
      bot.deaths += 1;
      bot.respawnTimer = 3.0;
      bot.deathAnimTimer = bot.mixamo?.death ? 1.8 : 0.38;
      if (bot.mixamo?.death) {
        this.playMixamoState(bot.mixamo, 'death', false, 1.7);
      }
      return { killed: true, damageDealt: dmg };
    }
    return { killed: false, damageDealt: dmg };
  }

  public update(
    dt: number,
    playerPos: Vector3,
    playerAlive: boolean,
    playerProtected: boolean,
    onHitPlayer: (damage: number, shooter: BotEntity, isHeadshot: boolean) => void,
    onBotKillBot: (killer: BotEntity, victim: BotEntity, isHeadshot: boolean) => void
  ): void {
    const accuracy =
      this.difficulty === 'PRO' ? 0.52 : this.difficulty === 'NORMAL' ? 0.34 : 0.2;
    const fireInterval =
      this.difficulty === 'PRO' ? 0.22 : this.difficulty === 'NORMAL' ? 0.34 : 0.5;

    for (const bot of this.bots) {
      if (!bot.alive) {
        if (bot.deathAnimTimer > 0) {
          bot.deathAnimTimer = Math.max(0, bot.deathAnimTimer - dt);
          if (!bot.mixamo?.death) {
            const fallT = 1 - bot.deathAnimTimer / 0.38;
            bot.animPivot.rotation.x = -fallT * 1.45;
            bot.animPivot.position.y = -fallT * 0.12;
          } else {
            this.syncBoneMountedGun(bot);
          }
          if (bot.deathAnimTimer === 0) {
            bot.root.setEnabled(false);
            bot.mixamo?.gunPivot?.setEnabled(false);
          }
        }
        bot.respawnTimer -= dt;
        if (bot.respawnTimer <= 0) {
          this.respawnBot(bot);
        }
        continue;
      }

      if (bot.spawnShieldTimer > 0) {
        bot.spawnShieldTimer = Math.max(0, bot.spawnShieldTimer - dt);
      }
      if (bot.fireCooldown > 0) {
        bot.fireCooldown = Math.max(0, bot.fireCooldown - dt);
      }
      if (bot.fireAnimTimer > 0) {
        bot.fireAnimTimer = Math.max(0, bot.fireAnimTimer - dt);
      }
      if (bot.hitFlinch > 0) {
        bot.hitFlinch = Math.max(0, bot.hitFlinch - dt * 6);
      }

      bot.strafeTimer -= dt;
      if (bot.strafeTimer <= 0) {
        bot.strafeTimer = 1.1 + Math.random() * 1.4;
        bot.strafeDir = Math.random() < 0.5 ? -1 : 1;
      }

      const target = this.findNearestVisibleTarget(
        bot,
        playerPos,
        playerAlive && !playerProtected
      );
      bot.isMoving = false;

      if (target) {
        const toTarget = target.pos.subtract(bot.root.position);
        const flatDist = Math.hypot(toTarget.x, toTarget.z);
        bot.targetYaw = Math.atan2(toTarget.x, toTarget.z);

        const right = new Vector3(Math.cos(bot.yaw), 0, -Math.sin(bot.yaw));
        const forward = new Vector3(Math.sin(bot.yaw), 0, Math.cos(bot.yaw));
        const moveVec = right.scale(bot.strafeDir * 2.5);
        if (flatDist > 12) {
          moveVec.addInPlace(forward.scale(2.9));
        } else if (flatDist < 4.5) {
          moveVec.addInPlace(forward.scale(-1.8));
        }
        bot.isMoving = this.moveBotWithWallCheck(bot, moveVec, dt);

        if (bot.fireCooldown <= 0) {
          bot.fireCooldown = fireInterval + Math.random() * 0.16;
          bot.fireAnimTimer = 0.25;
          const distToPlayer = Vector3.Distance(bot.root.position, playerPos);
          const audioScale = Math.max(0.1, 1 - distToPlayer / 45);
          this.audio.playGunshot('m416', audioScale * 0.55);

          if (Math.random() < accuracy) {
            const isHs = Math.random() < (this.difficulty === 'PRO' ? 0.25 : 0.12);
            const dmg = isHs ? 32 : 16;
            if (target.isPlayer) {
              onHitPlayer(dmg, bot, isHs);
            } else if (target.bot) {
              const res = this.applyDamage(target.bot, dmg, isHs ? 'head' : 'chest');
              if (res.killed) {
                bot.kills += 1;
                if (isHs) bot.headshots += 1;
                onBotKillBot(bot, target.bot, isHs);
              }
            }
          }
        }
      } else {
        const toWp = bot.targetWaypoint.subtract(bot.root.position);
        toWp.y = 0;
        if (toWp.length() < 1.5) {
          bot.targetWaypoint =
            this.waypoints[Math.floor(Math.random() * this.waypoints.length)].clone();
        } else {
          toWp.normalize();
          bot.targetYaw = Math.atan2(toWp.x, toWp.z);
          bot.isMoving = this.moveBotWithWallCheck(bot, toWp.scale(4.2), dt);
        }
      }

      bot.yaw = this.lerpAngle(bot.yaw, bot.targetYaw, Math.min(1, dt * 10));
      bot.root.rotation.y = bot.yaw;

      this.animateBot(bot);
    }
  }

  public clearBots(): void {
    if (this.afterAnimObserver) {
      this.scene.onAfterAnimationsObservable.remove(this.afterAnimObserver);
      this.afterAnimObserver = null;
    }
    for (const bot of this.bots) {
      bot.mixamo?.gunPivot?.dispose();
      bot.root.dispose();
    }
    this.bots = [];
    this.hitLookup.clear();
  }

  private animateBot(bot: BotEntity): void {
    if (bot.mixamo) {
      if (bot.isMoving) {
        this.playMixamoState(bot.mixamo, 'run', true, 1.0);
      } else if (bot.fireAnimTimer > 0 && bot.mixamo.fire) {
        this.playMixamoState(bot.mixamo, 'fire', true, 1.0);
      } else {
        this.playMixamoState(bot.mixamo, 'idle', true, 1.0);
      }

      bot.animPivot.rotation.set(-bot.hitFlinch * 0.14, 0, 0);
      this.syncBoneMountedGun(bot);
    }
  }

  private syncBoneMountedGun(bot: BotEntity): void {
    const m = bot.mixamo;
    if (!m || !m.gunPivot || !m.rightHand || !m.leftHand) return;

    m.rightHand.computeWorldMatrix(true);
    m.leftHand.computeWorldMatrix(true);

    const rightPos = m.rightHand.getAbsolutePosition();
    const leftPos = m.leftHand.getAbsolutePosition();

    // Anchor rifle grip at RightHand and aim barrel straight through LeftHand
    m.gunPivot.position.copyFrom(rightPos);
    const span = leftPos.subtract(rightPos);
    if (span.lengthSquared() > 0.002) {
      m.gunPivot.lookAt(leftPos);
    }
  }

  private playMixamoState(
    rig: MixamoRigController,
    next: 'idle' | 'run' | 'death' | 'fire',
    loop: boolean,
    speed: number
  ): void {
    if (rig.currentState === next) return;
    const group =
      next === 'run'
        ? rig.run
        : next === 'death'
          ? rig.death
          : next === 'fire'
            ? rig.fire
            : rig.idle;
    if (!group) return;

    for (const ag of rig.allAnims) {
      if (ag !== group) ag.stop();
    }
    group.start(loop, speed, group.from, group.to, false);
    rig.currentState = next;
  }

  private findNearestVisibleTarget(
    bot: BotEntity,
    playerPos: Vector3,
    playerTargetable: boolean
  ): { isPlayer: boolean; bot?: BotEntity; pos: Vector3 } | null {
    const eyePos = bot.root.position.add(new Vector3(0, 1.45, 0));
    let best: { isPlayer: boolean; bot?: BotEntity; pos: Vector3; dist: number } | null = null;

    const consider = (pos: Vector3, isPlayer: boolean, targetBot?: BotEntity) => {
      const targetEye = pos.add(new Vector3(0, isPlayer ? 0.55 : 1.4, 0));
      const delta = targetEye.subtract(eyePos);
      const dist = delta.length();
      if (dist > 34 || dist < 0.4) return;
      if (best && dist >= best.dist) return;

      const ray = new Ray(eyePos, delta.scale(1 / dist), dist - 0.45);
      const pick = this.scene.pickWithRay(ray, (m) => m.isPickable && !this.isMeshOwnedByAnyBot(m));
      if (pick && pick.hit) return;

      best = { isPlayer, bot: targetBot, pos, dist };
    };

    if (bot.team === 'ENEMY' && playerTargetable) {
      consider(playerPos, true);
    }

    for (const other of this.bots) {
      if (!other.alive || other.team === bot.team) continue;
      consider(other.root.position, false, other);
    }

    return best;
  }

  private isMeshOwnedByAnyBot(mesh: AbstractMesh): boolean {
    return this.hitLookup.has(mesh);
  }

  private moveBotWithWallCheck(bot: BotEntity, velocity: Vector3, dt: number): boolean {
    const step = velocity.scale(dt);
    const len = step.length();
    if (len < 0.0001) return false;

    const origin = bot.root.position.add(new Vector3(0, 0.9, 0));
    const dir = step.scale(1 / len);
    const wallRay = new Ray(origin, dir, len + 0.55);
    const wallHit = this.scene.pickWithRay(
      wallRay,
      (m) => m.isPickable && !this.hitLookup.has(m)
    );

    if (wallHit && wallHit.hit) {
      bot.strafeDir *= -1;
      bot.targetWaypoint =
        this.waypoints[Math.floor(Math.random() * this.waypoints.length)].clone();
      return false;
    }

    const nextX = bot.root.position.x + step.x;
    const nextZ = bot.root.position.z + step.z;

    const downRay = new Ray(
      new Vector3(nextX, bot.root.position.y + 1.2, nextZ),
      new Vector3(0, -1, 0),
      3.0
    );
    const groundHit = this.scene.pickWithRay(
      downRay,
      (m) => m.isPickable && !this.hitLookup.has(m)
    );

    bot.root.position.x = nextX;
    bot.root.position.z = nextZ;
    if (groundHit && groundHit.hit && groundHit.pickedPoint) {
      bot.root.position.y = groundHit.pickedPoint.y;
    }
    return true;
  }

  private respawnBot(bot: BotEntity): void {
    const pool = bot.team === 'ALLY' ? this.allySpawns : this.enemySpawns;
    const sp = pool[Math.floor(Math.random() * pool.length)];
    bot.root.position.set(sp.x, Math.max(0, sp.y - 1.15), sp.z);
    bot.animPivot.rotation.set(0, 0, 0);
    bot.animPivot.position.set(0, 0, 0);
    bot.hp = bot.maxHp;
    bot.alive = true;
    bot.spawnShieldTimer = 1.5;
    bot.deathAnimTimer = 0;
    bot.fireAnimTimer = 0;
    bot.root.setEnabled(true);
    bot.mixamo?.gunPivot?.setEnabled(true);
    if (bot.mixamo) {
      bot.mixamo.currentState = 'death'; // force restart of idle
      this.playMixamoState(bot.mixamo, 'idle', true, 1.0);
    }
    bot.targetWaypoint =
      this.waypoints[Math.floor(Math.random() * this.waypoints.length)].clone();
  }

  private async createBot(
    id: string,
    name: string,
    team: Team,
    spawnPos: Vector3,
    modelsConfig: CustomModelsConfig
  ): Promise<BotEntity> {
    const root = new TransformNode(`bot_${id}`, this.scene);
    root.position.set(spawnPos.x, Math.max(0, spawnPos.y - 1.15), spawnPos.z);
    root.computeWorldMatrix(true);

    const animPivot = new TransformNode(`bot_anim_${id}`, this.scene);
    animPivot.parent = root;
    animPivot.computeWorldMatrix(true);

    // Team ring under feet for instant Ally vs Enemy identification
    const ring = MeshBuilder.CreateTorus(
      `${id}_ring`,
      { diameter: 0.92, thickness: 0.045, tessellation: 20 },
      this.scene
    );
    ring.parent = root;
    ring.position.y = 0.03;
    ring.material = team === 'ALLY' ? this.allyRingMat : this.enemyRingMat;
    ring.isPickable = false;

    const hitMeshes: Array<{ mesh: AbstractMesh; zone: HitZone }> = [];
    let mixamo: MixamoRigController | null = null;

    const customChar = await tryLoadCustomModel(this.scene, modelsConfig.character, `char_${id}`);
    if (customChar && customChar.animationGroups.length > 0) {
      customChar.root.parent = animPivot;
      customChar.root.computeWorldMatrix(true);

      const bb = customChar.root.getHierarchyBoundingVectors(true);
      const curH = Math.max(0.1, bb.max.y - bb.min.y);
      const scaleFactor = 1.78 / curH;
      customChar.root.scaling.scaleInPlace(scaleFactor);
      customChar.root.computeWorldMatrix(true);

      const scaledBb = customChar.root.getHierarchyBoundingVectors(true);
      const cx = (scaledBb.min.x + scaledBb.max.x) * 0.5;
      const cz = (scaledBb.min.z + scaledBb.max.z) * 0.5;
      const pivotPos = animPivot.getAbsolutePosition();
      customChar.root.position.x -= cx - pivotPos.x;
      customChar.root.position.z -= cz - pivotPos.z;
      customChar.root.position.y -= scaledBb.min.y - pivotPos.y;

      for (const m of customChar.meshes) {
        if (m.getTotalVertices() === 0) continue;
        m.isPickable = false; // Hitboxes handle Head / Chest / Limb zones accurately
        m.alwaysSelectAsActiveMesh = true;
        if (m.material instanceof PBRMaterial) {
          m.material.environmentIntensity = 1.1;
          m.material.emissiveColor =
            team === 'ALLY' ? new Color3(0.02, 0.08, 0.16) : new Color3(0.16, 0.02, 0.02);
        }
        if (this.shadowGenerator) {
          this.shadowGenerator.addShadowCaster(m);
        }
      }

      const findAnim = (re: RegExp) =>
        customChar.animationGroups.find((ag) => re.test(ag.name)) ?? null;

      const idleAnim = findAnim(/^idle$/i);
      const runAnim = findAnim(/^run$/i);
      const deathAnim = findAnim(/^death$/i);
      const fireAnim = findAnim(/^fire$/i);

      const rightHand =
        customChar.transformNodes.find((n) => /mixamorig:RightHand$/i.test(n.name)) ?? null;
      const leftHand =
        customChar.transformNodes.find((n) => /mixamorig:LeftHand$/i.test(n.name)) ?? null;

      // Load 3rd-person M416 detached from Sketchfab skeleton offset and tracked to RightHand -> LeftHand
      let gunPivot: TransformNode | null = null;
      const rifle3p = await tryLoadCustomModel(
        this.scene,
        { file: 'm416_3p.glb', scale: 1 },
        `${id}_rifle`
      );
      if (rifle3p) {
        gunPivot = new TransformNode(`${id}_gun_pivot`, this.scene);
        for (const m of rifle3p.meshes) {
          if (m.getTotalVertices() === 0) continue;
          m.skeleton = null;
          m.parent = gunPivot;
          m.position.set(0, -0.05, 0.14);
          m.rotationQuaternion = null;
          m.rotation.set(0, 0, 0);
          m.scaling.set(0.022, 0.022, 0.022);
          m.isPickable = false;
          m.alwaysSelectAsActiveMesh = true;
          if (m.material) {
            m.material.backFaceCulling = false;
            if (m.material instanceof PBRMaterial) {
              m.material.environmentIntensity = 1.1;
            }
          }
        }
        rifle3p.root.dispose();
      }

      mixamo = {
        allAnims: customChar.animationGroups,
        idle: idleAnim,
        run: runAnim,
        death: deathAnim,
        fire: fireAnim,
        currentState: 'run', // force initial start of idle
        rightHand,
        leftHand,
        gunPivot,
      };
      this.playMixamoState(mixamo, 'idle', true, 1.0);

      // Invisible accurate Head / Chest / Limb hitboxes
      const headHb = MeshBuilder.CreateSphere(`${id}_hb_head`, { diameter: 0.34 }, this.scene);
      headHb.parent = animPivot;
      headHb.position.y = 1.58;
      headHb.isVisible = false;
      headHb.isPickable = true;

      const chestHb = MeshBuilder.CreateBox(
        `${id}_hb_chest`,
        { width: 0.54, height: 0.62, depth: 0.34 },
        this.scene
      );
      chestHb.parent = animPivot;
      chestHb.position.y = 1.12;
      chestHb.isVisible = false;
      chestHb.isPickable = true;

      const legsHb = MeshBuilder.CreateBox(
        `${id}_hb_legs`,
        { width: 0.48, height: 0.74, depth: 0.32 },
        this.scene
      );
      legsHb.parent = animPivot;
      legsHb.position.y = 0.4;
      legsHb.isVisible = false;
      legsHb.isPickable = true;

      hitMeshes.push(
        { mesh: headHb, zone: 'head' },
        { mesh: chestHb, zone: 'chest' },
        { mesh: legsHb, zone: 'limb' }
      );
    } else {
      const bodyMat = team === 'ALLY' ? this.allyMat : this.enemyMat;
      const torso = MeshBuilder.CreateBox(`${id}_torso`, { width: 0.5, height: 0.65, depth: 0.3 }, this.scene);
      torso.parent = animPivot;
      torso.position.y = 1.08;
      torso.material = bodyMat;
      torso.isPickable = true;

      const head = MeshBuilder.CreateSphere(`${id}_head`, { diameter: 0.32 }, this.scene);
      head.parent = animPivot;
      head.position.y = 1.6;
      head.material = this.skinMat;
      head.isPickable = true;

      const legs = MeshBuilder.CreateBox(`${id}_legs`, { width: 0.44, height: 0.72, depth: 0.28 }, this.scene);
      legs.parent = animPivot;
      legs.position.y = 0.38;
      legs.material = this.helmetMat;
      legs.isPickable = true;

      const gun = MeshBuilder.CreateBox(`${id}_gun`, { width: 0.08, height: 0.1, depth: 0.65 }, this.scene);
      gun.parent = animPivot;
      gun.position.set(0.24, 1.15, 0.32);
      gun.material = this.gunMat;
      gun.isPickable = false;

      if (this.shadowGenerator) {
        this.shadowGenerator.addShadowCaster(torso);
        this.shadowGenerator.addShadowCaster(head);
        this.shadowGenerator.addShadowCaster(legs);
      }

      hitMeshes.push(
        { mesh: head, zone: 'head' },
        { mesh: torso, zone: 'chest' },
        { mesh: legs, zone: 'limb' }
      );
    }

    const startYaw = team === 'ALLY' ? 0 : Math.PI;
    const bot: BotEntity = {
      id,
      name,
      team,
      root,
      animPivot,
      mixamo,
      hitMeshes,
      hp: 100,
      maxHp: 100,
      alive: true,
      respawnTimer: 0,
      spawnShieldTimer: 1.5,
      deathAnimTimer: 0,
      fireAnimTimer: 0,
      kills: 0,
      deaths: 0,
      headshots: 0,
      yaw: startYaw,
      targetYaw: startYaw,
      isMoving: false,
      hitFlinch: 0,
      targetWaypoint:
        this.waypoints[Math.floor(Math.random() * this.waypoints.length)].clone(),
      fireCooldown: 0.5 + Math.random(),
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      strafeTimer: 1.0,
    };

    for (const hm of hitMeshes) {
      this.hitLookup.set(hm.mesh, { bot, zone: hm.zone });
    }

    return bot;
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }

  private makeMat(name: string, color: Color3): StandardMaterial {
    const mat = new StandardMaterial(name, this.scene);
    mat.diffuseColor = color;
    mat.specularColor = new Color3(0.2, 0.2, 0.2);
    return mat;
  }
}
