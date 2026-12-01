import { FreeCamera, Scene, Vector3 } from '@babylonjs/core';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { AudioEngine } from '../audio/AudioEngine';
import type { GameSettings, Stance } from '../types';

const STAND_HALF_H = 0.55;
const CROUCH_HALF_H = 0.3;
const CAPSULE_RADIUS = 0.34;

const STAND_EYE_OFFSET = 0.72;
const CROUCH_EYE_OFFSET = 0.38;
const SLIDE_EYE_OFFSET = 0.16;

export class PlayerController {
  public readonly camera: FreeCamera;
  public yaw = 0;
  public pitch = 0;
  public stance: Stance = 'STAND';
  public isGrounded = false;
  public isSprinting = false;
  public moveSpeedRatio = 0;

  private readonly canvas: HTMLCanvasElement;
  private readonly world: RAPIER.World;
  private readonly rapier: typeof RAPIER;
  private readonly audio: AudioEngine;

  private body: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private charController: RAPIER.KinematicCharacterController;

  private keys = new Set<string>();
  private inputEnabled = false;
  private pointerLocked = false;
  private isCrouching = false;

  private velocityY = 0;
  private slideTimer = 0;
  private slideCooldown = 0;
  private slideDir = new Vector3(0, 0, 1);

  private currentEyeOffset = STAND_EYE_OFFSET;
  private leanAngle = 0;
  private leanOffset = 0;
  private recoilPitch = 0;
  private recoilYaw = 0;
  private footstepTimer = 0;

  private settings: GameSettings;

  constructor(
    scene: Scene,
    canvas: HTMLCanvasElement,
    world: RAPIER.World,
    rapier: typeof RAPIER,
    audio: AudioEngine,
    settings: GameSettings,
    spawnPos: Vector3
  ) {
    this.canvas = canvas;
    this.world = world;
    this.rapier = rapier;
    this.audio = audio;
    this.settings = settings;

    this.camera = new FreeCamera('fpp_camera', spawnPos.clone(), scene);
    this.camera.minZ = 0.05;
    this.camera.maxZ = 240;
    this.camera.fov = (settings.fov * Math.PI) / 180;

    this.body = this.world.createRigidBody(
      this.rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(
        spawnPos.x,
        spawnPos.y,
        spawnPos.z
      )
    );
    this.collider = this.world.createCollider(
      this.rapier.ColliderDesc.capsule(STAND_HALF_H, CAPSULE_RADIUS),
      this.body
    );

    this.charController = this.world.createCharacterController(0.02);
    this.charController.enableAutostep(0.45, 0.25, true);
    this.charController.enableSnapToGround(0.35);
    this.charController.setMaxSlopeClimbAngle((48 * Math.PI) / 180);

    this.bindEvents();
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
  }

  public setInputEnabled(enabled: boolean): void {
    this.inputEnabled = enabled;
    if (!enabled) {
      this.keys.clear();
    }
  }

  public isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  public requestLock(): void {
    this.audio.unlock();
    if (document.pointerLockElement !== this.canvas) {
      Promise.resolve(this.canvas.requestPointerLock()).catch(() => {
        // Ignore WrongDocumentError / user-gesture rejection when window is unfocused
      });
    }
  }

  public releaseLock(): void {
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
  }

  public respawn(pos: Vector3, faceYaw: number): void {
    this.body.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
    this.yaw = faceYaw;
    this.pitch = 0;
    this.velocityY = 0;
    this.slideTimer = 0;
    this.isCrouching = false;
    this.stance = 'STAND';
    this.recoilPitch = 0;
    this.recoilYaw = 0;
  }

  public getPosition(): Vector3 {
    const t = this.body.translation();
    return new Vector3(t.x, t.y, t.z);
  }

  public addRecoil(pitchDelta: number, yawDelta: number): void {
    this.recoilPitch += pitchDelta;
    this.recoilYaw += yawDelta;
  }

  public update(dt: number, weaponMoveMult: number, isAds: boolean, targetFovDeg: number, recoverySpeed: number): void {
    // Smooth FOV transition
    const targetFovRad = (targetFovDeg * Math.PI) / 180;
    this.camera.fov += (targetFovRad - this.camera.fov) * Math.min(1, dt * 16);

    // Recover recoil smoothly
    const recLerp = Math.min(1, dt * recoverySpeed);
    this.recoilPitch *= 1 - recLerp;
    this.recoilYaw *= 1 - recLerp;

    if (this.slideCooldown > 0) this.slideCooldown = Math.max(0, this.slideCooldown - dt);

    // Movement input
    let fwd = 0;
    let strafe = 0;
    const shiftDown = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    if (this.inputEnabled) {
      if (this.keys.has('KeyW')) fwd += 1;
      if (this.keys.has('KeyS')) fwd -= 1;
      if (this.keys.has('KeyD')) strafe += 1;
      if (this.keys.has('KeyA')) strafe -= 1;

      if (!this.settings.toggleCrouch) {
        this.isCrouching = this.keys.has('KeyC');
      }
    }

    const forwardVec = new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const rightVec = new Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const moveDir = new Vector3(
      forwardVec.x * fwd + rightVec.x * strafe,
      0,
      forwardVec.z * fwd + rightVec.z * strafe
    );
    const hasMoveInput = moveDir.lengthSquared() > 0.001;
    if (hasMoveInput) moveDir.normalize();

    this.isSprinting = shiftDown && fwd > 0 && !isAds && !this.isCrouching && this.slideTimer <= 0;

    // Slide active
    let speed = 5.4 * weaponMoveMult;
    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
      this.stance = 'SLIDE';
      const slideT = this.slideTimer / 0.55;
      speed = (5.8 + 5.6 * slideT) * weaponMoveMult;
      moveDir.copyFrom(this.slideDir);
    } else if (this.isCrouching) {
      this.stance = 'CROUCH';
      speed = 3.15 * weaponMoveMult;
    } else if (this.isSprinting) {
      this.stance = 'STAND';
      speed = 7.75 * weaponMoveMult;
    } else {
      this.stance = 'STAND';
      if (isAds) speed *= 0.65;
    }

    // Update capsule half-height for crouch / slide
    const wantLowCapsule = this.stance === 'CROUCH' || this.stance === 'SLIDE';
    this.collider.setHalfHeight(wantLowCapsule ? CROUCH_HALF_H : STAND_HALF_H);

    // Jump & gravity
    if (this.inputEnabled && this.keys.has('Space') && this.isGrounded && this.slideTimer <= 0) {
      this.velocityY = 6.2;
      this.isGrounded = false;
    }
    this.velocityY -= 18.5 * dt;

    const desiredX = (hasMoveInput || this.slideTimer > 0 ? moveDir.x * speed : 0) * dt;
    const desiredZ = (hasMoveInput || this.slideTimer > 0 ? moveDir.z * speed : 0) * dt;
    const desiredY = this.velocityY * dt;

    this.charController.computeColliderMovement(
      this.collider,
      { x: desiredX, y: desiredY, z: desiredZ }
    );
    const corrected = this.charController.computedMovement();
    const currentPos = this.body.translation();
    this.body.setNextKinematicTranslation({
      x: currentPos.x + corrected.x,
      y: currentPos.y + corrected.y,
      z: currentPos.z + corrected.z,
    });

    this.isGrounded = this.charController.computedGrounded();
    if (this.isGrounded && this.velocityY < 0) {
      this.velocityY = -1.2;
    }

    // Footstep audio
    const horizSpeed = Math.hypot(corrected.x, corrected.z) / Math.max(dt, 0.001);
    this.moveSpeedRatio = Math.min(1, horizSpeed / 7.8);
    if (this.isGrounded && horizSpeed > 1.8 && this.stance !== 'SLIDE') {
      this.footstepTimer -= dt * (this.isSprinting ? 1.4 : 1);
      if (this.footstepTimer <= 0) {
        this.audio.playFootstep();
        this.footstepTimer = 0.42;
      }
    } else {
      this.footstepTimer = 0.1;
    }

    // Smooth camera eye height
    const targetEye =
      this.stance === 'SLIDE'
        ? SLIDE_EYE_OFFSET
        : this.stance === 'CROUCH'
          ? CROUCH_EYE_OFFSET
          : STAND_EYE_OFFSET;
    this.currentEyeOffset += (targetEye - this.currentEyeOffset) * Math.min(1, dt * 14);

    // Q/E Lean Peek
    let targetLean = 0;
    if (this.inputEnabled) {
      if (this.keys.has('KeyQ')) targetLean -= 1;
      if (this.keys.has('KeyE')) targetLean += 1;
    }
    this.leanAngle += (targetLean * 0.16 - this.leanAngle) * Math.min(1, dt * 12);
    this.leanOffset += (targetLean * 0.34 - this.leanOffset) * Math.min(1, dt * 12);

    const newPos = this.body.translation();
    this.camera.position.set(
      newPos.x + rightVec.x * this.leanOffset,
      newPos.y + this.currentEyeOffset,
      newPos.z + rightVec.z * this.leanOffset
    );

    const effectivePitch = Math.max(-1.45, Math.min(1.45, this.pitch - this.recoilPitch));
    const effectiveYaw = this.yaw + this.recoilYaw;
    this.camera.rotation.set(effectivePitch, effectiveYaw, -this.leanAngle);
  }

  public triggerSlide(): void {
    if (!this.isGrounded || this.slideTimer > 0 || this.slideCooldown > 0) return;
    if (!this.keys.has('KeyW') && !this.keys.has('KeyA') && !this.keys.has('KeyD')) return;

    const fwd = new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const right = new Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const f = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const s = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);

    const dir = new Vector3(fwd.x * f + right.x * s, 0, fwd.z * f + right.z * s);
    if (dir.lengthSquared() < 0.01) dir.copyFrom(fwd);
    dir.normalize();

    this.slideDir.copyFrom(dir);
    this.slideTimer = 0.55;
    this.slideCooldown = 0.85;
    this.audio.playSlide();
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    if (!this.pointerLocked) {
      this.keys.clear();
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.inputEnabled) return;
    this.keys.add(e.code);

    if (e.code === 'KeyC' && !e.repeat) {
      const shiftDown = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      if (shiftDown) {
        this.triggerSlide();
      } else if (this.settings.toggleCrouch) {
        this.isCrouching = !this.isCrouching;
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked || !this.inputEnabled) return;
    const isAds = (e.buttons & 2) !== 0;
    const mult = isAds ? this.settings.adsSensitivityMultiplier : 1;
    const sens = 0.0021 * this.settings.sensitivity * mult;
    this.yaw += e.movementX * sens;
    this.pitch = Math.max(-1.42, Math.min(1.42, this.pitch + e.movementY * sens));
  };
}
