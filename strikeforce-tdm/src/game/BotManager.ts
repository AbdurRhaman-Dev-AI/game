import {
  AbstractMesh,
  Bone,
  Color3,
  Matrix,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Ray,
  Scene,
  ShadowGenerator,
  Skeleton,
  Space,
  StandardMaterial,
  TransformNode,
  Vector3,
  VertexBuffer,
} from '@babylonjs/core';
import type { AudioEngine } from '../audio/AudioEngine';
import type { CustomModelsConfig, Difficulty, Team } from '../types';
import { tryLoadCustomModel } from './ModelLoader';

export type HitZone = 'head' | 'chest' | 'limb';

interface CharacterRigBones {
  skeleton: Skeleton;
  hips: Bone;
  spine: Bone;
  head: Bone;
  leftArm: Bone;
  rightArm: Bone;
  leftLeg: Bone;
  rightLeg: Bone;
}

export interface BotEntity {
  id: string;
  name: string;
  team: Team;
  root: TransformNode;
  animPivot: TransformNode;
  bones: CharacterRigBones | null;
  hitMeshes: Array<{ mesh: AbstractMesh; zone: HitZone }>;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  spawnShieldTimer: number;
  deathAnimTimer: number;
  kills: number;
  deaths: number;
  headshots: number;
  yaw: number;
  targetYaw: number;
  walkPhase: number;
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
  }

  public async spawnTeams(
    teamSize: 1 | 2 | 4,
    difficulty: Difficulty,
    modelsConfig: CustomModelsConfig
  ): Promise<void> {
    this.difficulty = difficulty;
    this.clearBots();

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
      bot.deathAnimTimer = 0.38;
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
          const fallT = 1 - bot.deathAnimTimer / 0.38;
          bot.animPivot.rotation.x = -fallT * 1.45;
          bot.animPivot.position.y = -fallT * 0.12;
          if (bot.deathAnimTimer === 0) {
            bot.root.setEnabled(false);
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

      this.animateCharacter(bot, dt);
    }
  }

  public clearBots(): void {
    for (const bot of this.bots) {
      bot.bones?.skeleton.dispose();
      bot.root.dispose();
    }
    this.bots = [];
    this.hitLookup.clear();
  }

  private animateCharacter(bot: BotEntity, dt: number): void {
    if (bot.isMoving) {
      bot.walkPhase += dt * 11.5;
      const stride = Math.sin(bot.walkPhase);
      const bounce = Math.abs(stride) * 0.055;

      bot.animPivot.position.y = bounce;
      bot.animPivot.rotation.set(0.06 - bot.hitFlinch * 0.16, 0, stride * 0.03);

      if (bot.bones) {
        // Real skeletal leg swing & tactical rifle-holding arms
        bot.bones.leftLeg.setRotation(new Vector3(stride * 0.58, 0, 0), Space.LOCAL);
        bot.bones.rightLeg.setRotation(new Vector3(-stride * 0.58, 0, 0), Space.LOCAL);
        bot.bones.spine.setRotation(
          new Vector3(-0.08 + bot.hitFlinch * 0.18, stride * 0.08, 0),
          Space.LOCAL
        );
        bot.bones.leftArm.setRotation(
          new Vector3(-0.42 + stride * 0.06, 0, -1.08),
          Space.LOCAL
        );
        bot.bones.rightArm.setRotation(
          new Vector3(-0.48 - stride * 0.06, 0, 1.02),
          Space.LOCAL
        );
        bot.bones.head.setRotation(new Vector3(0.04, -stride * 0.04, 0), Space.LOCAL);
      }
    } else {
      bot.walkPhase += dt * 2.4;
      const breathe = Math.sin(bot.walkPhase) * 0.014;
      bot.animPivot.position.y = breathe;
      bot.animPivot.rotation.set(-bot.hitFlinch * 0.18, 0, 0);

      if (bot.bones) {
        bot.bones.leftLeg.setRotation(Vector3.Zero(), Space.LOCAL);
        bot.bones.rightLeg.setRotation(Vector3.Zero(), Space.LOCAL);
        bot.bones.spine.setRotation(
          new Vector3(bot.hitFlinch * 0.2, 0, 0),
          Space.LOCAL
        );
        bot.bones.leftArm.setRotation(
          new Vector3(-0.42 + breathe * 0.8, 0, -1.08),
          Space.LOCAL
        );
        bot.bones.rightArm.setRotation(
          new Vector3(-0.48 + breathe * 0.8, 0, 1.02),
          Space.LOCAL
        );
        bot.bones.head.setRotation(new Vector3(breathe * 1.2, 0, 0), Space.LOCAL);
      }
    }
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
    bot.root.setEnabled(true);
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

    // Team ring under feet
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
    let bones: CharacterRigBones | null = null;

    const customChar = await tryLoadCustomModel(this.scene, modelsConfig.character, `char_${id}`);
    if (customChar) {
      customChar.root.parent = animPivot;
      customChar.root.computeWorldMatrix(true);

      // Auto-detect character forward (+Y in 3d_model.glb local space) and rotate cleanly to +Z
      const sampleMesh = customChar.meshes.find((m) => m.getTotalVertices() > 0);
      if (sampleMesh) {
        sampleMesh.computeWorldMatrix(true);
        const fwd = Vector3.TransformNormal(new Vector3(0, 1, 0), sampleMesh.getWorldMatrix());
        fwd.y = 0;
        if (fwd.lengthSquared() > 0.0001) {
          fwd.normalize();
          const angle = Math.atan2(fwd.x, fwd.z);
          customChar.root.rotation.y -= angle;
        }
      }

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

      // Build runtime 7-bone procedural skeleton for real leg/arm/torso animation
      bones = this.attachProceduralSkeleton(id, customChar.meshes);

      for (const m of customChar.meshes) {
        if (m.getTotalVertices() === 0) continue;
        m.isPickable = true;
        m.alwaysSelectAsActiveMesh = true;
        if (m.material instanceof PBRMaterial) {
          m.material.environmentIntensity = 1.05;
          m.material.emissiveColor =
            team === 'ALLY' ? new Color3(0.02, 0.07, 0.14) : new Color3(0.14, 0.02, 0.02);
        }
        if (this.shadowGenerator) {
          this.shadowGenerator.addShadowCaster(m);
        }
        const zone: HitZone = /head|hair|ribbon_1/i.test(m.name)
          ? 'head'
          : /upper_body|ribbon_2/i.test(m.name)
            ? 'chest'
            : 'limb';
        hitMeshes.push({ mesh: m, zone });
      }

      // Mount 3rd-person M416 rifle aligned along +Z in front of bent arms
      const rifle3p = await tryLoadCustomModel(
        this.scene,
        { file: 'm416_3p.glb', scale: 1 },
        `${id}_rifle`
      );
      if (rifle3p) {
        rifle3p.root.parent = animPivot;
        rifle3p.root.computeWorldMatrix(true);
        const rbb0 = rifle3p.root.getHierarchyBoundingVectors(true);
        const rSize0 = rbb0.max.subtract(rbb0.min);
        // Align longest axis (barrel-stock) to +Z
        if (rSize0.x > rSize0.z) {
          rifle3p.root.rotation.y = Math.PI * 0.5;
          rifle3p.root.computeWorldMatrix(true);
        }
        const rbb1 = rifle3p.root.getHierarchyBoundingVectors(true);
        const rSize1 = rbb1.max.subtract(rbb1.min);
        const maxDim = Math.max(0.01, rSize1.x, rSize1.y, rSize1.z);
        rifle3p.root.scaling.scaleInPlace(0.76 / maxDim);
        rifle3p.root.computeWorldMatrix(true);

        const rScaled = rifle3p.root.getHierarchyBoundingVectors(true);
        const rCenter = rScaled.min.add(rScaled.max).scale(0.5);
        rifle3p.root.position.x += pivotPos.x + 0.08 - rCenter.x;
        rifle3p.root.position.y += pivotPos.y + 1.15 - rCenter.y;
        rifle3p.root.position.z += pivotPos.z + 0.36 - rCenter.z;
      }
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
      bones,
      hitMeshes,
      hp: 100,
      maxHp: 100,
      alive: true,
      respawnTimer: 0,
      spawnShieldTimer: 1.5,
      deathAnimTimer: 0,
      kills: 0,
      deaths: 0,
      headshots: 0,
      yaw: startYaw,
      targetYaw: startYaw,
      walkPhase: Math.random() * Math.PI * 2,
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

  private attachProceduralSkeleton(id: string, meshes: AbstractMesh[]): CharacterRigBones {
    const skeleton = new Skeleton(`skel_${id}`, `skel_${id}`, this.scene);

    // Bone pivots in 3d_model.glb mesh-local cm coordinates (x=L/R, y=front/back, z=up)
    const hips = new Bone('hips', skeleton, null, Matrix.Translation(0, 0, 95));
    const spine = new Bone('spine', skeleton, hips, Matrix.Translation(0, 0, 10));
    const head = new Bone('head', skeleton, spine, Matrix.Translation(0, 1, 47));
    const leftArm = new Bone('leftArm', skeleton, spine, Matrix.Translation(-16, 2, 35));
    const rightArm = new Bone('rightArm', skeleton, spine, Matrix.Translation(16, 2, 35));
    const leftLeg = new Bone('leftLeg', skeleton, hips, Matrix.Translation(-9, 0, -3));
    const rightLeg = new Bone('rightLeg', skeleton, hips, Matrix.Translation(9, 0, -3));

    skeleton.prepare();

    for (const m of meshes) {
      if (!(m instanceof Mesh) || m.getTotalVertices() === 0) continue;
      const positions = m.getVerticesData(VertexBuffer.PositionKind);
      if (!positions) continue;

      const vCount = positions.length / 3;
      const indices = new Float32Array(vCount * 4);
      const weights = new Float32Array(vCount * 4);

      const isHeadPart = /head|hair|ribbon_1/i.test(m.name);
      const isUpperPart = /upper_body|ribbon_2/i.test(m.name);

      for (let i = 0; i < vCount; i++) {
        const vx = positions[i * 3];
        const vz = positions[i * 3 + 2];
        const o = i * 4;

        if (isHeadPart) {
          indices[o] = 2; // head
          weights[o] = 1;
        } else if (isUpperPart) {
          // Smooth shoulder blend between torso (spine=1) and leftArm(3)/rightArm(4)
          if (vx < -13) {
            const t = Math.min(1, (-vx - 13) / 7);
            indices[o] = 3;
            weights[o] = t;
            indices[o + 1] = 1;
            weights[o + 1] = 1 - t;
          } else if (vx > 13) {
            const t = Math.min(1, (vx - 13) / 7);
            indices[o] = 4;
            weights[o] = t;
            indices[o + 1] = 1;
            weights[o + 1] = 1 - t;
          } else {
            indices[o] = 1; // spine
            weights[o] = 1;
          }
        } else {
          // Legs / shoes / lower ribbons: smooth hip blend around z=86..98
          const legBone = vx < 0 ? 5 : 6;
          if (vz > 98) {
            indices[o] = 0; // hips
            weights[o] = 1;
          } else if (vz > 86) {
            const legW = (98 - vz) / 12;
            indices[o] = legBone;
            weights[o] = legW;
            indices[o + 1] = 0;
            weights[o + 1] = 1 - legW;
          } else {
            indices[o] = legBone;
            weights[o] = 1;
          }
        }
      }

      m.numBoneInfluencers = 2;
      m.setVerticesData(VertexBuffer.MatricesIndicesKind, indices, false);
      m.setVerticesData(VertexBuffer.MatricesWeightsKind, weights, false);
      m.skeleton = skeleton;
    }

    // Put arms into tactical rifle-holding pose right away
    leftArm.setRotation(new Vector3(-0.42, 0, -1.08), Space.LOCAL);
    rightArm.setRotation(new Vector3(-0.48, 0, 1.02), Space.LOCAL);

    return { skeleton, hips, spine, head, leftArm, rightArm, leftLeg, rightLeg };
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
