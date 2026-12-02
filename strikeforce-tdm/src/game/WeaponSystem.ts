import {
  AbstractMesh,
  AnimationGroup,
  Camera,
  Color3,
  Material,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Ray,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { AudioEngine } from '../audio/AudioEngine';
import type {
  CharacterSkinId,
  CustomModelsConfig,
  GunSkinId,
  OpticMode,
  Stance,
  WeaponDefinition,
  WeaponId,
  WeaponRuntimeState,
} from '../types';
import { tryLoadCustomModel } from './ModelLoader';
import { createGunSkinMaterial, createHandSuitMaterial } from './SkinFactory';
import { WEAPONS } from './WeaponsData';

interface MeshWithOrigMat {
  mesh: AbstractMesh;
  origMat: Material | null;
}

interface ScopeMountRig {
  root: TransformNode;
  groups: Record<OpticMode, TransformNode>;
  bodyMeshes: AbstractMesh[];
}

interface ViewModelRig {
  root: TransformNode;
  isCustomAnimated: boolean;
  allAnims: AnimationGroup[];
  anims: {
    draw: AnimationGroup | null;
    fire: AnimationGroup | null;
    reload: AnimationGroup | null;
    reloadEmpty: AnimationGroup | null;
    holster: AnimationGroup | null;
  };
  handMeshes: MeshWithOrigMat[];
  gloveMeshes: MeshWithOrigMat[];
  gunMeshes: MeshWithOrigMat[];
  customHk416Pivot: TransformNode | null;
  scopeRig: ScopeMountRig | null;
  magNode: AbstractMesh | null;
  magRestPos: Vector3;
  hipPos: Vector3;
  adsPos: Vector3;
  muzzleOffset: Vector3;
}

export class WeaponSystem {
  public activeId: WeaponId = 'm416';
  public states: Record<WeaponId, WeaponRuntimeState>;
  public opticMode: OpticMode = 'RED_DOT';
  public isAds = false;
  public adsAlpha = 0;
  public isReloading = false;
  public isSwapping = false;
  public reloadProgress = 0;

  private readonly scene: Scene;
  private readonly camera: Camera;
  private readonly audio: AudioEngine;

  private rigs: Partial<Record<WeaponId, ViewModelRig>> = {};
  private muzzleFlash: Mesh;
  private muzzleFlashTimer = 0;

  private fireCooldown = 0;
  private triggerReleased = true;
  private lmbDown = false;
  private rmbDown = false;
  private inputEnabled = false;

  private reloadTimer = 0;
  private reloadStagePlayed = { out: false, in: false, rack: false };

  private swapTimer = 0;
  private pendingWeaponId: WeaponId | null = null;
  private swapPhase: 'none' | 'down' | 'up' = 'none';

  private kickBack = 0;
  private kickPitch = 0;
  private bobPhase = 0;

  private onFireCallback: (ray: Ray, def: WeaponDefinition) => void;
  private onAddRecoil: (pitch: number, yaw: number) => void;

  constructor(
    scene: Scene,
    camera: Camera,
    audio: AudioEngine,
    onFireCallback: (ray: Ray, def: WeaponDefinition) => void,
    onAddRecoil: (pitch: number, yaw: number) => void
  ) {
    this.scene = scene;
    this.camera = camera;
    this.audio = audio;
    this.onFireCallback = onFireCallback;
    this.onAddRecoil = onAddRecoil;

    this.states = this.createInitialStates();

    const flashMat = new StandardMaterial('muzzle_flash_mat', this.scene);
    flashMat.emissiveColor = new Color3(1, 0.72, 0.22);
    flashMat.disableLighting = true;
    flashMat.alpha = 0.72;
    this.muzzleFlash = MeshBuilder.CreatePolyhedron(
      'muzzle_flash',
      { type: 1, size: 0.032 },
      this.scene
    );
    this.muzzleFlash.scaling.set(1.2, 1.2, 2.2);
    this.muzzleFlash.parent = this.camera;
    this.muzzleFlash.material = flashMat;
    this.muzzleFlash.isPickable = false;
    this.muzzleFlash.isVisible = false;
    this.muzzleFlash.alwaysSelectAsActiveMesh = true;

    this.bindEvents();
  }

  public async initModels(
    modelsConfig: CustomModelsConfig,
    characterSkin: CharacterSkinId,
    gunSkin: GunSkinId
  ): Promise<void> {
    this.rigs.m416 = await this.buildOrLoadRig('m416', modelsConfig.m416Fpp);
    this.rigs.pistol = await this.buildOrLoadRig('pistol', modelsConfig.pistolFpp);
    this.applySkins(characterSkin, gunSkin);
    this.poseRigIdle(this.rigs.m416);
    this.poseRigIdle(this.rigs.pistol);
    this.syncRigVisibility();
  }

  public applySkins(characterSkin: CharacterSkinId, gunSkin: GunSkinId): void {
    const sleeveMat =
      characterSkin === 'OPERATOR'
        ? null
        : createHandSuitMaterial(this.scene, characterSkin, false);
    const gloveMat =
      characterSkin === 'OPERATOR'
        ? null
        : createHandSuitMaterial(this.scene, characterSkin, true);
    const gunMat = createGunSkinMaterial(this.scene, gunSkin);

    for (const id of ['m416', 'pistol'] as WeaponId[]) {
      const rig = this.rigs[id];
      if (!rig) continue;

      for (const h of rig.handMeshes) {
        h.mesh.material = sleeveMat ?? h.origMat;
      }
      for (const g of rig.gloveMeshes) {
        g.mesh.material = gloveMat ?? g.origMat;
      }

      const useCustomHk416 = id === 'm416' && gunSkin === 'HK416_CUSTOM' && rig.customHk416Pivot;
      if (rig.customHk416Pivot) {
        rig.customHk416Pivot.setEnabled(Boolean(useCustomHk416));
      }
      for (const gm of rig.gunMeshes) {
        gm.mesh.isVisible = !useCustomHk416;
        if (!useCustomHk416) {
          gm.mesh.material = gunMat;
        }
      }

      // Match all 3D mounted scope housings to the active gun skin & color
      if (rig.scopeRig) {
        for (const sm of rig.scopeRig.bodyMeshes) {
          sm.material = gunMat;
        }
      }
    }
    this.syncOpticMeshes();
  }

  public syncOpticMeshes(): void {
    const m4Rig = this.rigs.m416;
    if (!m4Rig?.scopeRig) return;
    const isCustomHk416 = Boolean(m4Rig.customHk416Pivot?.isEnabled());
    // Adjust height slightly so scope sits flush on either HK416 White/Red rail or M4_D rail
    m4Rig.scopeRig.root.position.set(0, isCustomHk416 ? 7.6 : 6.4, 2.5);
    for (const mode of Object.keys(m4Rig.scopeRig.groups) as OpticMode[]) {
      m4Rig.scopeRig.groups[mode].setEnabled(mode === this.opticMode);
    }
  }

  public resetAmmo(): void {
    this.states = this.createInitialStates();
    this.isReloading = false;
    this.isSwapping = false;
    this.isAds = false;
    this.adsAlpha = 0;
    this.reloadProgress = 0;
    this.pendingWeaponId = null;
    this.swapPhase = 'none';
    this.activeId = 'm416';
    this.kickBack = 0;
    this.kickPitch = 0;
    this.poseRigIdle(this.rigs.m416);
    this.poseRigIdle(this.rigs.pistol);
    this.syncRigVisibility();
  }

  public setInputEnabled(enabled: boolean): void {
    this.inputEnabled = enabled;
    if (!enabled) {
      this.lmbDown = false;
      this.rmbDown = false;
      this.isAds = false;
    }
  }

  public getActiveDef(): WeaponDefinition {
    return WEAPONS[this.activeId];
  }

  public getActiveState(): WeaponRuntimeState {
    return this.states[this.activeId];
  }

  public getTargetFov(baseFov: number): number {
    if (!this.isAds) return baseFov;
    if (this.activeId === 'pistol') return 66;
    switch (this.opticMode) {
      case 'IRON':
        return 60;
      case 'RED_DOT':
        return 52;
      case 'SCOPE_2X':
        return 40;
      case 'SCOPE_3X':
        return 30;
      case 'SCOPE_4X':
        return 22;
      case 'SCOPE_6X':
        return 15;
    }
  }

  public getSpreadDegrees(stance: Stance, moveRatio: number): number {
    const def = this.getActiveDef();
    const base = this.isAds ? def.adsSpreadDeg : def.hipSpreadDeg;
    const stanceMult = stance === 'CROUCH' ? 0.68 : stance === 'SLIDE' ? 1.25 : 1;
    const moveAdd = moveRatio * (this.isAds ? 0.35 : 1.75);
    return (base + moveAdd) * stanceMult;
  }

  public update(
    dt: number,
    isPointerLocked: boolean,
    stance: Stance,
    moveRatio: number,
    isSprinting: boolean
  ): void {
    const def = this.getActiveDef();
    const state = this.getActiveState();

    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      if (this.muzzleFlashTimer === 0) {
        this.muzzleFlash.isVisible = false;
      }
    }

    const canAds =
      this.inputEnabled &&
      isPointerLocked &&
      this.rmbDown &&
      !this.isReloading &&
      !this.isSwapping &&
      !isSprinting;
    this.isAds = canAds;
    const adsStep = (dt * 1000) / Math.max(40, def.adsTimeMs);
    this.adsAlpha = canAds
      ? Math.min(1, this.adsAlpha + adsStep)
      : Math.max(0, this.adsAlpha - adsStep * 1.35);

    if (this.isReloading) {
      this.reloadTimer += dt;
      const pct = Math.min(1, this.reloadTimer / def.reloadSec);
      this.reloadProgress = pct;

      if (pct >= 0.08 && !this.reloadStagePlayed.out) {
        this.reloadStagePlayed.out = true;
        this.audio.playReloadStage('out');
      }
      if (pct >= 0.56 && !this.reloadStagePlayed.in) {
        this.reloadStagePlayed.in = true;
        this.audio.playReloadStage('in');
      }
      if (pct >= 0.8 && !this.reloadStagePlayed.rack) {
        this.reloadStagePlayed.rack = true;
        this.audio.playReloadStage('rack');
      }

      if (pct >= 1) {
        this.finishReload();
      }
    }

    if (this.isSwapping) {
      this.swapTimer += dt;
      const halfSwap = def.swapSec * 0.5;
      if (this.swapPhase === 'down' && this.swapTimer >= halfSwap) {
        if (this.pendingWeaponId) {
          this.activeId = this.pendingWeaponId;
          this.pendingWeaponId = null;
          const nextRig = this.rigs[this.activeId];
          this.syncRigVisibility();
          if (nextRig?.anims.draw) {
            const draw = nextRig.anims.draw;
            const startFrame = draw.from + (draw.to - draw.from) * 0.78;
            this.playGroup(nextRig, draw, false, 1.8, startFrame);
          } else {
            this.poseRigIdle(nextRig);
          }
        }
        this.swapPhase = 'up';
        this.swapTimer = 0;
      } else if (this.swapPhase === 'up' && this.swapTimer >= halfSwap) {
        this.isSwapping = false;
        this.swapPhase = 'none';
      }
    }

    if (
      this.inputEnabled &&
      isPointerLocked &&
      this.lmbDown &&
      !this.isReloading &&
      !this.isSwapping &&
      this.fireCooldown <= 0
    ) {
      const autoAllowed = state.fireMode === 'AUTO';
      if (autoAllowed || this.triggerReleased) {
        this.triggerReleased = false;
        if (state.mag > 0) {
          this.fireWeapon(stance, moveRatio);
        } else {
          this.audio.playEmptyClick();
          this.fireCooldown = 0.25;
          if (state.reserve > 0) {
            this.startReload();
          }
        }
      }
    }

    this.kickBack *= Math.max(0, 1 - dt * 15);
    this.kickPitch *= Math.max(0, 1 - dt * 14);

    this.syncRigVisibility();
    this.updateActiveRigTransform(dt, stance, moveRatio, isSprinting);
  }

  public switchWeapon(targetId: WeaponId): void {
    if (targetId === this.activeId && !this.isSwapping) return;
    if (this.pendingWeaponId === targetId) return;

    this.isReloading = false;
    this.reloadProgress = 0;
    this.isSwapping = true;
    this.pendingWeaponId = targetId;
    this.swapPhase = 'down';
    this.swapTimer = 0;

    const currentRig = this.rigs[this.activeId];
    if (currentRig?.anims.holster) {
      this.playGroup(currentRig, currentRig.anims.holster, false, 1.8);
    }
    this.audio.playWeaponSwitch();
  }

  public startReload(): void {
    const def = this.getActiveDef();
    const state = this.getActiveState();
    if (this.isReloading || this.isSwapping) return;
    if (state.mag >= def.magSize || state.reserve <= 0) return;

    const wasEmpty = state.mag === 0;
    this.isReloading = true;
    this.reloadTimer = 0;
    this.reloadProgress = 0;
    this.reloadStagePlayed = { out: false, in: false, rack: false };

    const rig = this.rigs[this.activeId];
    if (rig?.isCustomAnimated) {
      const anim = wasEmpty && rig.anims.reloadEmpty ? rig.anims.reloadEmpty : rig.anims.reload;
      if (anim) {
        const fps = anim.targetedAnimations[0]?.animation.framePerSecond ?? 1;
        const durSec = Math.max(0.2, (anim.to - anim.from) / fps);
        const speedRatio = Math.max(0.5, Math.min(3.5, durSec / def.reloadSec));
        this.playGroup(rig, anim, false, speedRatio);
      }
    }
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
  }

  private createInitialStates(): Record<WeaponId, WeaponRuntimeState> {
    return {
      m416: {
        id: 'm416',
        mag: WEAPONS.m416.magSize,
        reserve: WEAPONS.m416.reserveAmmo,
        fireMode: 'AUTO',
      },
      pistol: {
        id: 'pistol',
        mag: WEAPONS.pistol.magSize,
        reserve: WEAPONS.pistol.reserveAmmo,
        fireMode: 'SINGLE',
      },
    };
  }

  private fireWeapon(stance: Stance, moveRatio: number): void {
    const def = this.getActiveDef();
    const state = this.getActiveState();

    state.mag -= 1;
    this.fireCooldown = 60 / def.rpm;
    this.kickBack = Math.min(0.048, this.kickBack + (def.id === 'm416' ? 0.018 : 0.026));
    this.kickPitch = Math.min(0.1, this.kickPitch + (def.id === 'm416' ? 0.024 : 0.045));

    this.audio.playGunshot(def.id, 1);

    const rig = this.rigs[this.activeId];
    const scopeActive =
      this.activeId === 'm416' &&
      this.opticMode !== 'IRON' &&
      this.opticMode !== 'RED_DOT' &&
      this.adsAlpha > 0.72;

    if (rig) {
      if (rig.anims.fire && !scopeActive) {
        this.playGroup(rig, rig.anims.fire, false, 1.45);
      }
      if (!scopeActive) {
        this.muzzleFlash.position = rig.muzzleOffset.clone();
        this.muzzleFlash.rotation.z = Math.random() * Math.PI;
        this.muzzleFlash.isVisible = true;
        this.muzzleFlashTimer = 0.032;
      }
    }

    const adsRecoilMult = this.isAds ? 0.65 : 1.0;
    const stanceRecoilMult = stance === 'CROUCH' ? 0.78 : 1.0;
    const pitchKick = def.recoil.pitchUp * adsRecoilMult * stanceRecoilMult;
    const yawKick =
      (Math.random() * 2 - 1) * def.recoil.yawJitter * adsRecoilMult * stanceRecoilMult;
    this.onAddRecoil(pitchKick, yawKick);

    const spreadDeg = this.getSpreadDegrees(stance, moveRatio);
    const spreadRad = (spreadDeg * Math.PI) / 180;
    const forward = this.camera.getForwardRay(1).direction.normalize();
    const right = Vector3.Cross(Vector3.Up(), forward).normalize();
    const up = Vector3.Cross(forward, right).normalize();

    const angle = Math.random() * Math.PI * 2;
    const radius = Math.random() * Math.tan(spreadRad);
    const dir = forward
      .add(right.scale(Math.cos(angle) * radius))
      .add(up.scale(Math.sin(angle) * radius))
      .normalize();

    const ray = new Ray(this.camera.globalPosition.clone(), dir, 140);
    this.onFireCallback(ray, def);
  }

  private finishReload(): void {
    const def = this.getActiveDef();
    const state = this.getActiveState();
    const needed = def.magSize - state.mag;
    const transfer = Math.min(needed, state.reserve);
    state.mag += transfer;
    state.reserve -= transfer;
    this.isReloading = false;
    this.reloadProgress = 0;
    this.poseRigIdle(this.rigs[this.activeId]);
  }

  private updateActiveRigTransform(
    dt: number,
    stance: Stance,
    moveRatio: number,
    isSprinting: boolean
  ): void {
    const rig = this.rigs[this.activeId];
    if (!rig) return;

    let adsTarget = rig.adsPos;
    if (this.activeId === 'm416') {
      const isCustom = Boolean(rig.customHk416Pivot?.isEnabled());
      const yLift =
        this.opticMode === 'IRON'
          ? isCustom ? 0.05 : 0.027
          : isCustom ? 0.026 : 0.038;
      adsTarget = new Vector3(rig.adsPos.x, rig.hipPos.y + yLift, rig.adsPos.z);
    }
    const basePos = Vector3.Lerp(rig.hipPos, adsTarget, this.adsAlpha);

    const bobSpeed = isSprinting ? 12.5 : 8.5;
    if (moveRatio > 0.05 && stance !== 'SLIDE') {
      this.bobPhase += dt * bobSpeed;
    }
    const bobAmp = moveRatio * (this.isAds ? 0.0018 : 0.0085);
    const bobX = Math.cos(this.bobPhase * 0.5) * bobAmp;
    const bobY = Math.abs(Math.sin(this.bobPhase)) * -bobAmp;

    let targetRotX = this.kickPitch;
    let targetRotY = 0;
    let targetRotZ = stance === 'SLIDE' ? 0.22 : 0;
    let offsetY = 0;

    if (isSprinting && !this.isReloading && !this.isSwapping) {
      targetRotX -= 0.12;
      targetRotY += 0.22;
      offsetY -= 0.025;
    }

    if (this.isSwapping && !rig.anims.holster && !rig.anims.draw) {
      const def = this.getActiveDef();
      const half = def.swapSec * 0.5;
      const t = Math.min(1, this.swapTimer / half);
      const drop = this.swapPhase === 'down' ? t : 1 - t;
      offsetY -= drop * 0.34;
      targetRotX -= drop * 0.55;
    }

    if (this.isReloading && !rig.isCustomAnimated) {
      const p = this.reloadProgress;
      const tiltEnv = Math.sin(Math.min(1, p / 0.85) * Math.PI);
      targetRotZ += tiltEnv * 0.55;
      targetRotX += tiltEnv * 0.25;
      offsetY -= tiltEnv * 0.09;

      if (p > 0.78) {
        const rackPulse = Math.sin(((p - 0.78) / 0.22) * Math.PI);
        offsetY -= rackPulse * 0.02;
        targetRotX -= rackPulse * 0.14;
      }

      if (rig.magNode) {
        let magDrop = 0;
        if (p < 0.3) magDrop = p / 0.3;
        else if (p < 0.65) magDrop = 1 - (p - 0.3) / 0.35;
        rig.magNode.position.y = rig.magRestPos.y - magDrop * 0.22;
      }
    } else if (!rig.isCustomAnimated && rig.magNode) {
      rig.magNode.position.copyFrom(rig.magRestPos);
    }

    rig.root.position.set(
      basePos.x + bobX,
      basePos.y + bobY + offsetY,
      basePos.z - this.kickBack
    );
    rig.root.rotation.set(targetRotX, targetRotY, targetRotZ);
  }

  private syncRigVisibility(): void {
    const scopeHidingWeapon =
      this.activeId === 'm416' &&
      this.opticMode !== 'IRON' &&
      this.opticMode !== 'RED_DOT' &&
      this.adsAlpha > 0.72;

    for (const id of ['m416', 'pistol'] as WeaponId[]) {
      const rig = this.rigs[id];
      if (!rig) continue;
      const visible = id === this.activeId && !scopeHidingWeapon;
      rig.root.setEnabled(visible);
    }
  }

  private poseRigIdle(rig: ViewModelRig | undefined): void {
    if (!rig) return;
    for (const ag of rig.allAnims) ag.stop();
    if (rig.anims.draw) {
      rig.anims.draw.start(false, 1, rig.anims.draw.from, rig.anims.draw.to, false);
      rig.anims.draw.goToFrame(rig.anims.draw.to);
      rig.anims.draw.pause();
    }
    rig.root.position.copyFrom(rig.hipPos);
    rig.root.rotation.set(0, 0, 0);
  }

  private playGroup(
    rig: ViewModelRig,
    group: AnimationGroup | null,
    loop = false,
    speedRatio = 1,
    fromOverride?: number
  ): void {
    if (!group) return;
    for (const ag of rig.allAnims) {
      if (ag !== group) ag.stop();
    }
    group.stop();
    group.start(loop, speedRatio, fromOverride ?? group.from, group.to, false);
  }

  private async buildOrLoadRig(
    weaponId: WeaponId,
    cfg: CustomModelsConfig['m416Fpp']
  ): Promise<ViewModelRig> {
    const loaded = await tryLoadCustomModel(this.scene, cfg, `fpp_${weaponId}`);
    if (loaded) {
      const wrapper = new TransformNode(`vm_wrap_${weaponId}`, this.scene);
      wrapper.parent = this.camera;
      loaded.root.parent = wrapper;

      for (const m of loaded.meshes) {
        m.isPickable = false;
        m.alwaysSelectAsActiveMesh = true;
        if (m.material instanceof PBRMaterial) {
          m.material.environmentIntensity = 1.05;
        }
      }

      const findAnim = (re: RegExp) =>
        loaded.animationGroups.find((ag) => re.test(ag.name)) ?? null;

      const drawAnim = findAnim(/draw/i);
      const fireAnim = findAnim(/fire|shoot/i);
      const reloadAnim = findAnim(/^reload$/i) ?? findAnim(/reload(?!.*empty)/i);
      const reloadEmptyAnim = findAnim(/reload_empty/i);
      const holsterAnim = findAnim(/holster|hide/i);

      // Pose at end of Draw so bone transforms reflect actual ready-to-aim position
      if (drawAnim) {
        drawAnim.start(false, 1, drawAnim.from, drawAnim.to, false);
        drawAnim.goToFrame(drawAnim.to);
        drawAnim.pause();
      }
      wrapper.position.set(0, 0, 0);
      wrapper.computeWorldMatrix(true);
      loaded.root.computeWorldMatrix(true);

      // Auto-align weapon bone relative to camera eye (lowered slightly for wider view like STRIKECORE)
      let hipPos = new Vector3(...(cfg.position ?? [-0.011, -1.56, 0.14]));
      const gunJoint = loaded.transformNodes.find((n) => /main_j/i.test(n.name));
      if (gunJoint) {
        gunJoint.computeWorldMatrix(true);
        const rel = gunJoint.getAbsolutePosition().subtract(wrapper.getAbsolutePosition());
        const targetPos =
          weaponId === 'm416'
            ? new Vector3(0.095, -0.125, 0.29)
            : new Vector3(0.1, -0.115, 0.31);
        hipPos = targetPos.subtract(rel);
      }

      const adsPos =
        weaponId === 'm416'
          ? new Vector3(hipPos.x - 0.095, hipPos.y + 0.068, hipPos.z + 0.04)
          : new Vector3(hipPos.x - 0.1, hipPos.y + 0.062, hipPos.z + 0.04);

      wrapper.position.copyFrom(hipPos);

      const handMeshes: MeshWithOrigMat[] = [];
      const gloveMeshes: MeshWithOrigMat[] = [];
      const gunMeshes: MeshWithOrigMat[] = [];

      for (const m of loaded.meshes) {
        if (m.getTotalVertices() === 0) continue;
        const tag = `${m.name} ${m.material?.name ?? ''}`;
        if (/hand_d|hand_mesh_hand/i.test(tag)) {
          handMeshes.push({ mesh: m, origMat: m.material });
        } else if (/glove_d|hand_mesh_glove/i.test(tag)) {
          gloveMeshes.push({ mesh: m, origMat: m.material });
        } else if (/m4_d|mark23_d|main_m4|mag1|mag2|bolt|trigger|safety|side_mark23|main_mark23|mag_mark23/i.test(tag)) {
          gunMeshes.push({ mesh: m, origMat: m.material });
        }
      }

      // Mount custom White/Red M416 model skin onto Main_j_049 bone when weaponId === 'm416'
      let customHk416Pivot: TransformNode | null = null;
      if (weaponId === 'm416') {
        const mainBone = loaded.transformNodes.find((n) => /Main_j_049/i.test(n.name));
        const customM4 = await tryLoadCustomModel(
          this.scene,
          { file: 'm416_3p.glb', scale: 1 },
          'fpp_custom_hk416'
        );
        if (mainBone && customM4) {
          customHk416Pivot = new TransformNode('fpp_hk416_pivot', this.scene);
          customHk416Pivot.parent = mainBone;
          customHk416Pivot.position.set(-0.02, -13.2, 6.2);
          for (const m of customM4.meshes) {
            if (m.getTotalVertices() === 0) continue;
            m.skeleton = null;
            m.parent = customHk416Pivot;
            m.position.set(0, 0, 0);
            m.rotationQuaternion = null;
            m.rotation.set(0, 0, 0);
            m.scaling.set(1.85, 1.85, 1.85);
            m.isPickable = false;
            m.alwaysSelectAsActiveMesh = true;
            if (m.material) {
              m.material.backFaceCulling = false;
              if (m.material instanceof PBRMaterial) {
                m.material.environmentIntensity = 1.15;
              }
            }
          }
          customM4.root.dispose();
        }
      }

      // Build 3D mountable optics (No-Scope, Red Dot, 2x, 3x, 4x, 6x) on Main_j_049 top rail
      let scopeRig: ScopeMountRig | null = null;
      if (weaponId === 'm416') {
        const mainBone = loaded.transformNodes.find((n) => /Main_j_049/i.test(n.name));
        if (mainBone) {
          scopeRig = this.buildScopeMountRig(mainBone);
        }
      }

      return {
        root: wrapper,
        isCustomAnimated: loaded.animationGroups.length > 0,
        allAnims: loaded.animationGroups,
        anims: {
          draw: drawAnim,
          fire: fireAnim,
          reload: reloadAnim,
          reloadEmpty: reloadEmptyAnim,
          holster: holsterAnim,
        },
        handMeshes,
        gloveMeshes,
        gunMeshes,
        customHk416Pivot,
        scopeRig,
        magNode: loaded.magNode,
        magRestPos: loaded.magNode ? loaded.magNode.position.clone() : Vector3.Zero(),
        hipPos,
        adsPos,
        muzzleOffset:
          weaponId === 'm416' ? new Vector3(0.09, -0.06, 0.56) : new Vector3(0.09, -0.05, 0.42),
      };
    }

    const fallbackHip = new Vector3(0.22, -0.22, 0.45);
    return weaponId === 'm416'
      ? this.buildProceduralM416Rig(fallbackHip)
      : this.buildProceduralPistolRig(fallbackHip);
  }

  private buildProceduralM416Rig(hipPos: Vector3): ViewModelRig {
    const root = new TransformNode('vm_m416_root', this.scene);
    root.parent = this.camera;
    root.position.copyFrom(hipPos);

    const gunDark = this.makeMat('m4_dark', new Color3(0.14, 0.16, 0.2));
    const gunBody = this.makeMat('m4_body', new Color3(0.27, 0.3, 0.35));

    const receiver = MeshBuilder.CreateBox('m4_receiver', { width: 0.055, height: 0.075, depth: 0.28 }, this.scene);
    receiver.parent = root;
    receiver.material = gunBody;
    receiver.isPickable = false;

    const mag = MeshBuilder.CreateBox('m4_mag', { width: 0.032, height: 0.14, depth: 0.055 }, this.scene);
    mag.parent = root;
    mag.position.set(0, -0.09, 0.06);
    mag.material = gunDark;
    mag.isPickable = false;

    return {
      root,
      isCustomAnimated: false,
      allAnims: [],
      anims: { draw: null, fire: null, reload: null, reloadEmpty: null, holster: null },
      handMeshes: [],
      gloveMeshes: [],
      gunMeshes: [],
      customHk416Pivot: null,
      scopeRig: null,
      magNode: mag,
      magRestPos: mag.position.clone(),
      hipPos,
      adsPos: new Vector3(0, -0.06, 0.34),
      muzzleOffset: new Vector3(0, 0.015, 0.52),
    };
  }

  private buildScopeMountRig(mainBone: TransformNode): ScopeMountRig {
    const root = new TransformNode('fpp_scope_rail', this.scene);
    root.parent = mainBone;
    root.position.set(0, 7.6, 2.5); // sits flush on top rail in cm space

    const bodyMeshes: AbstractMesh[] = [];

    const blackGlassMat = new StandardMaterial('scope_black_glass', this.scene);
    blackGlassMat.diffuseColor = new Color3(0.015, 0.018, 0.024);
    blackGlassMat.specularColor = new Color3(0.85, 0.92, 1.0);
    blackGlassMat.specularPower = 128;
    blackGlassMat.emissiveColor = new Color3(0.02, 0.03, 0.045);

    const redDotGlassMat = new StandardMaterial('scope_reddot_black_glass', this.scene);
    redDotGlassMat.diffuseColor = new Color3(0.02, 0.025, 0.035);
    redDotGlassMat.specularColor = new Color3(0.9, 0.95, 1.0);
    redDotGlassMat.specularPower = 128;
    redDotGlassMat.emissiveColor = new Color3(0.015, 0.025, 0.04);
    redDotGlassMat.alpha = 0.65;

    const redDotMat = new StandardMaterial('scope_red_dot_glow', this.scene);
    redDotMat.emissiveColor = new Color3(1, 0.12, 0.18);
    redDotMat.disableLighting = true;

    const makePart = (
      parent: TransformNode,
      name: string,
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      isBody = true
    ) => {
      const box = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, this.scene);
      box.parent = parent;
      box.position.set(x, y, z);
      box.isPickable = false;
      box.alwaysSelectAsActiveMesh = true;
      if (isBody) bodyMeshes.push(box);
      return box;
    };

    const makeCyl = (
      parent: TransformNode,
      name: string,
      diam: number,
      len: number,
      y: number,
      z: number,
      isBody = true
    ) => {
      const cyl = MeshBuilder.CreateCylinder(
        name,
        { diameter: diam, height: len, tessellation: 16 },
        this.scene
      );
      cyl.parent = parent;
      cyl.rotation.x = Math.PI / 2;
      cyl.position.set(0, y, z);
      cyl.isPickable = false;
      cyl.alwaysSelectAsActiveMesh = true;
      if (isBody) bodyMeshes.push(cyl);
      return cyl;
    };

    const addScopeLenses = (
      parent: TransformNode,
      prefix: string,
      rearDiam: number,
      y: number,
      rearZ: number,
      frontDiam: number,
      frontZ: number
    ) => {
      const rear = makeCyl(parent, `${prefix}_lens_r`, rearDiam, 0.25, y, rearZ - 0.12, false);
      rear.material = blackGlassMat;
      const front = makeCyl(parent, `${prefix}_lens_f`, frontDiam, 0.25, y, frontZ + 0.12, false);
      front.material = blackGlassMat;
    };

    // 1. IRON (No-Scope: empty group)
    const gIron = new TransformNode('scope_iron', this.scene);
    gIron.parent = root;

    // 2. RED_DOT (Open Reflex Holographic Sight + Red Dot inside lens)
    const gRed = new TransformNode('scope_red_dot', this.scene);
    gRed.parent = root;
    makePart(gRed, 'rd_base', 3.4, 1.1, 6.2, 0, 0.55, 0);
    makePart(gRed, 'rd_post_l', 0.55, 3.0, 2.2, -1.45, 2.3, 0);
    makePart(gRed, 'rd_post_r', 0.55, 3.0, 2.2, 1.45, 2.3, 0);
    makePart(gRed, 'rd_top', 3.45, 0.55, 2.2, 0, 3.65, 0);
    const rdGlass = makePart(gRed, 'rd_glass', 2.4, 2.4, 0.15, 0, 2.3, 0, false);
    rdGlass.material = redDotGlassMat;
    const rdDot = MeshBuilder.CreateSphere('rd_reticle', { diameter: 0.22 }, this.scene);
    rdDot.parent = gRed;
    rdDot.position.set(0, 2.3, 0.15);
    rdDot.material = redDotMat;
    rdDot.isPickable = false;
    rdDot.alwaysSelectAsActiveMesh = true;

    // 3. SCOPE_2X (Compact 2x Prism)
    const g2x = new TransformNode('scope_2x', this.scene);
    g2x.parent = root;
    makePart(g2x, 's2_mount', 2.8, 1.6, 5.5, 0, 0.8, 0);
    makeCyl(g2x, 's2_tube', 3.4, 9.0, 2.8, 0);
    makeCyl(g2x, 's2_bell', 4.1, 2.8, 2.8, 4.8);
    addScopeLenses(g2x, 's2', 2.95, 2.8, -4.5, 3.6, 6.2);

    // 4. SCOPE_3X (3x Tactical Mid-Range Scope)
    const g3x = new TransformNode('scope_3x', this.scene);
    g3x.parent = root;
    makePart(g3x, 's3_mount', 2.8, 1.6, 7.5, 0, 0.8, 0);
    makeCyl(g3x, 's3_tube', 3.1, 13.0, 2.8, 0.5);
    makeCyl(g3x, 's3_bell', 4.3, 3.8, 2.8, 7.5);
    makePart(g3x, 's3_turret', 1.4, 1.1, 1.4, 0, 4.6, 0.5);
    addScopeLenses(g3x, 's3', 2.7, 2.8, -6.0, 3.8, 9.4);

    // 5. SCOPE_4X (4x ACOG Scope with top fiber bar)
    const g4x = new TransformNode('scope_4x', this.scene);
    g4x.parent = root;
    makePart(g4x, 's4_mount', 2.9, 1.6, 8.2, 0, 0.8, 0);
    makeCyl(g4x, 's4_tube', 3.6, 13.5, 2.9, 0.5);
    makeCyl(g4x, 's4_bell', 4.7, 4.0, 2.9, 7.8);
    const s4Fiber = makePart(g4x, 's4_fiber', 0.65, 0.65, 6.5, 0, 5.0, 2.0, false);
    s4Fiber.material = redDotMat;
    addScopeLenses(g4x, 's4', 3.15, 2.9, -6.25, 4.15, 9.8);

    // 6. SCOPE_6X (Long 6x Sniper Scope)
    const g6x = new TransformNode('scope_6x', this.scene);
    g6x.parent = root;
    makePart(g6x, 's6_mount_f', 2.8, 1.8, 2.4, 0, 0.9, 4.2);
    makePart(g6x, 's6_mount_r', 2.8, 1.8, 2.4, 0, 0.9, -3.2);
    makeCyl(g6x, 's6_tube', 3.0, 19.5, 3.0, 1.5);
    makeCyl(g6x, 's6_bell', 5.0, 5.2, 3.0, 11.8);
    makeCyl(g6x, 's6_eye', 3.9, 3.2, 3.0, -7.8);
    makePart(g6x, 's6_turret', 1.6, 1.3, 1.6, 0, 4.8, 1.5);
    addScopeLenses(g6x, 's6', 3.45, 3.0, -9.4, 4.4, 14.4);

    return {
      root,
      groups: {
        IRON: gIron,
        RED_DOT: gRed,
        SCOPE_2X: g2x,
        SCOPE_3X: g3x,
        SCOPE_4X: g4x,
        SCOPE_6X: g6x,
      },
      bodyMeshes,
    };
  }

  private buildProceduralPistolRig(hipPos: Vector3): ViewModelRig {
    const root = new TransformNode('vm_pistol_root', this.scene);
    root.parent = this.camera;
    root.position.copyFrom(hipPos);

    const slideMat = this.makeMat('pistol_slide', new Color3(0.24, 0.27, 0.32));
    const frameMat = this.makeMat('pistol_frame', new Color3(0.12, 0.14, 0.18));

    const slide = MeshBuilder.CreateBox('pistol_slide_mesh', { width: 0.036, height: 0.036, depth: 0.21 }, this.scene);
    slide.parent = root;
    slide.position.set(0, 0.022, 0.02);
    slide.material = slideMat;
    slide.isPickable = false;

    const mag = MeshBuilder.CreateBox('pistol_mag', { width: 0.026, height: 0.09, depth: 0.038 }, this.scene);
    mag.parent = root;
    mag.position.set(0, -0.065, -0.055);
    mag.material = frameMat;
    mag.isPickable = false;

    return {
      root,
      isCustomAnimated: false,
      allAnims: [],
      anims: { draw: null, fire: null, reload: null, reloadEmpty: null, holster: null },
      handMeshes: [],
      gloveMeshes: [],
      gunMeshes: [],
      customHk416Pivot: null,
      scopeRig: null,
      magNode: mag,
      magRestPos: mag.position.clone(),
      hipPos,
      adsPos: new Vector3(0, -0.044, 0.34),
      muzzleOffset: new Vector3(0, 0.022, 0.15),
    };
  }

  private makeMat(name: string, color: Color3): StandardMaterial {
    const mat = new StandardMaterial(name, this.scene);
    mat.diffuseColor = color;
    mat.specularColor = new Color3(0.25, 0.25, 0.25);
    return mat;
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.inputEnabled || e.repeat) return;
    if (e.code === 'Digit1') this.switchWeapon('m416');
    else if (e.code === 'Digit2') this.switchWeapon('pistol');
    else if (e.code === 'KeyX') {
      this.switchWeapon(this.activeId === 'm416' ? 'pistol' : 'm416');
    } else if (e.code === 'KeyR') {
      this.startReload();
    } else if (e.code === 'KeyV') {
      const order: OpticMode[] = [
        'IRON',
        'RED_DOT',
        'SCOPE_2X',
        'SCOPE_3X',
        'SCOPE_4X',
        'SCOPE_6X',
      ];
      this.opticMode = order[(order.indexOf(this.opticMode) + 1) % order.length];
      this.syncOpticMeshes();
    } else if (e.code === 'KeyB') {
      const def = this.getActiveDef();
      if (def.fireModes.length > 1) {
        const state = this.getActiveState();
        const idx = def.fireModes.indexOf(state.fireMode);
        state.fireMode = def.fireModes[(idx + 1) % def.fireModes.length];
      }
    }
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (!this.inputEnabled) return;
    if (e.button === 0) this.lmbDown = true;
    if (e.button === 2) this.rmbDown = true;
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.lmbDown = false;
      this.triggerReleased = true;
    }
    if (e.button === 2) this.rmbDown = false;
  };

  private onWheel = (): void => {
    if (!this.inputEnabled) return;
    this.switchWeapon(this.activeId === 'm416' ? 'pistol' : 'm416');
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.inputEnabled) e.preventDefault();
  };
}
