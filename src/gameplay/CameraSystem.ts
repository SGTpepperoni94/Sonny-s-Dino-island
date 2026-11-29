import * as THREE from 'three';
import type { InputManager } from '../engine/InputManager';
import type { EngineContext, IGameSystem } from '../types/game';
import {
  type ArmDampState,
  CAMERA_MIN_ARM_DIST,
  CAMERA_RESTORE_HOLD_SEC,
  type CameraArmResult,
  CameraOccluderRegistry,
  stepCameraArmLength,
} from '../world/CameraCollision';
import type { TerrainQuery } from '../world/TerrainQuery';
import { shortestAngleDelta } from './PlayerPhysics';
import type { PlayerSystem } from './PlayerSystem';

const FOLLOW_DISTANCE = 10.8;
const FOLLOW_HEIGHT = 4.2;
const PIVOT_HEIGHT = 1.20;
const LOOK_AHEAD_HEIGHT = 2.15;
const CLOSE_LOOK_HEIGHT = 1.32;
const CLOSE_FRAMING_DIST = 5.2;
const DEFAULT_PITCH = 0.24;
const MIN_PITCH = 0.12;
const MAX_PITCH = 0.72;

export class CameraSystem implements IGameSystem {
  public readonly id = 'camera';

  private readonly player: PlayerSystem;
  private readonly input: InputManager;
  private readonly occluders: CameraOccluderRegistry;

  private camera: THREE.PerspectiveCamera | null = null;
  private getPhase: () => 'title' | 'playing' = () => 'title';

  // Camera orbit angles (yaw is angle behind player; yaw = 0 puts camera at +Z looking -Z)
  private orbitYaw = 0.18;
  private orbitPitch = DEFAULT_PITCH;
  private manualOrbitCooldown = 0;
  private initializedPlayCamera = false;
  private readonly armState: ArmDampState = { length: FOLLOW_DISTANCE, restoreHold: 0 };

  // Zero-GC scratch vectors
  private readonly _playerPos = new THREE.Vector3();
  private readonly _smoothedPlayer = new THREE.Vector3();
  private readonly _pivot = new THREE.Vector3();
  private readonly _desiredPos = new THREE.Vector3();
  private readonly _armDir = new THREE.Vector3();
  private readonly _lookTarget = new THREE.Vector3();
  private readonly _currentLook = new THREE.Vector3();
  private readonly _armHit: CameraArmResult = {
    safeDistance: FOLLOW_DISTANCE, rawHitDistance: FOLLOW_DISTANCE, blocked: false,
  };
  private captureOverrideActive = false;
  private readonly _overridePos = new THREE.Vector3();
  private readonly _overrideLook = new THREE.Vector3();

  constructor(
    player: PlayerSystem,
    _terrain: TerrainQuery,
    input: InputManager,
    cameraOccluders?: CameraOccluderRegistry,
  ) {
    this.player = player;
    this.input = input;
    this.occluders = cameraOccluders ?? new CameraOccluderRegistry();
  }

  public getArmLength(): number {
    return this.armState.length;
  }

  public init(ctx: EngineContext): void {
    this.camera = ctx.camera;
    this.getPhase = ctx.getPhase;
    this.initializedPlayCamera = false;
    this.updateTitleCamera(0, true);
  }

  public setCaptureOverride(
    pos: readonly [number, number, number],
    lookAt: readonly [number, number, number],
  ): void {
    this.captureOverrideActive = true;
    this._overridePos.set(pos[0], pos[1], pos[2]);
    this._overrideLook.set(lookAt[0], lookAt[1], lookAt[2]);
    if (this.camera) {
      this.camera.position.copy(this._overridePos);
      this._currentLook.copy(this._overrideLook);
      this.camera.lookAt(this._overrideLook);
    }
  }

  public clearCaptureOverride(): void {
    this.captureOverrideActive = false;
  }

  public snapBehindPlayer(): void {
    if (!this.camera) return;
    this.captureOverrideActive = false;
    this.player.getPosition(this._playerPos);
    this._smoothedPlayer.copy(this._playerPos);
    // Player facingYaw = PI means facing -Z -> camera sits at +Z -> orbitYaw = 0 (facingYaw - PI)
    this.orbitYaw = this.player.kinematics.yaw + Math.PI;
    this.orbitPitch = DEFAULT_PITCH;
    this.manualOrbitCooldown = 0;
    this.computeDesiredArm(this._smoothedPlayer);
    this.occluders.resolveArm(this._pivot, this._desiredPos, this._armHit);
    this.armState.length = this._armHit.safeDistance;
    this.armState.restoreHold = this._armHit.blocked ? CAMERA_RESTORE_HOLD_SEC : 0;
    this.applyCameraPlacement(this.armState.length, true);
    this.player.setCameraYaw(this.orbitYaw);
    this.initializedPlayCamera = true;
  }

  private updateTitleCamera(elapsedTime: number, snap: boolean): void {
    if (!this.camera) return;
    // Live sweeping showcase over expanded ~400m Pirate Harbor framing Bay, Ship_Small, Beach & distant NE Volcano
    const angle = -0.1 + Math.sin(elapsedTime * 0.14) * 0.32;
    const radius = 76;
    const targetX = -3;
    const targetY = 14.0;
    const targetZ = 122;

    this._desiredPos.set(
      targetX + Math.sin(angle) * radius,
      27.5 + Math.sin(elapsedTime * 0.22) * 2.0,
      targetZ + Math.cos(angle) * radius + 12,
    );
    this._lookTarget.set(10, targetY, 56);

    if (snap) {
      this.camera.position.copy(this._desiredPos);
      this._currentLook.copy(this._lookTarget);
    } else {
      this.camera.position.lerp(this._desiredPos, 0.08);
      this._currentLook.lerp(this._lookTarget, 0.08);
    }
    this.camera.lookAt(this._currentLook);
  }

  private computeDesiredArm(anchor: THREE.Vector3): void {
    const horizDist = Math.cos(this.orbitPitch) * FOLLOW_DISTANCE;
    const vertOff = Math.sin(this.orbitPitch) * FOLLOW_DISTANCE + FOLLOW_HEIGHT * 0.35;

    this._pivot.set(anchor.x, anchor.y + PIVOT_HEIGHT, anchor.z);
    this._desiredPos.set(
      anchor.x + Math.sin(this.orbitYaw) * horizDist,
      anchor.y + vertOff,
      anchor.z + Math.cos(this.orbitYaw) * horizDist,
    );
    this._armDir.subVectors(this._desiredPos, this._pivot);
    const len = this._armDir.length();
    if (len > 1e-4) this._armDir.divideScalar(len);
    else this._armDir.set(0, 0, 1);
  }

  private applyCameraPlacement(armLen: number, snapLook: boolean, dt = 0.016): void {
    if (!this.camera) return;
    this.camera.position.copy(this._pivot).addScaledVector(this._armDir, armLen);

    // Lower look target gently when the camera pulls close so Sonny stays centered in frame
    const closeT = THREE.MathUtils.clamp(
      (armLen - CAMERA_MIN_ARM_DIST) / (CLOSE_FRAMING_DIST - CAMERA_MIN_ARM_DIST),
      0,
      1,
    );
    const lookH = THREE.MathUtils.lerp(CLOSE_LOOK_HEIGHT, LOOK_AHEAD_HEIGHT, closeT);
    this._lookTarget.set(this._smoothedPlayer.x, this._smoothedPlayer.y + lookH, this._smoothedPlayer.z);
    if (snapLook) {
      this._currentLook.copy(this._lookTarget);
    } else {
      this._currentLook.lerp(this._lookTarget, 1 - Math.exp(-14.0 * dt));
    }
    this.camera.lookAt(this._currentLook);
  }

  public update(dt: number, elapsedTime: number): void {
    if (!this.camera) return;
    if (this.captureOverrideActive) {
      this.camera.position.copy(this._overridePos);
      this.camera.lookAt(this._overrideLook);
      return;
    }

    if (this.getPhase() === 'title') {
      this.initializedPlayCamera = false;
      this.updateTitleCamera(elapsedTime, false);
      return;
    }

    const inputState = this.input.getState();
    this.player.getPosition(this._playerPos);
    if (!this.initializedPlayCamera) {
      this.snapBehindPlayer();
      return;
    }

    // Optional manual orbit (Right-Drag, Right Stick, Q/R)
    if (Math.abs(inputState.cameraYawDelta) > 1e-5 || Math.abs(inputState.cameraPitchDelta) > 1e-5) {
      this.orbitYaw += inputState.cameraYawDelta;
      this.orbitPitch = THREE.MathUtils.clamp(
        this.orbitPitch + inputState.cameraPitchDelta,
        MIN_PITCH,
        MAX_PITCH,
      );
      this.manualOrbitCooldown = 1.6;
    } else if (inputState.manualOrbitActive) {
      this.manualOrbitCooldown = 1.6;
    } else {
      this.manualOrbitCooldown = Math.max(0, this.manualOrbitCooldown - dt);
    }

    // Effortless Auto-Follow behind Sonny while he runs (no right stick required!)
    if (this.manualOrbitCooldown <= 0 && this.player.kinematics.speed > 1.2) {
      const targetBehindYaw = this.player.kinematics.yaw + Math.PI;
      const diff = shortestAngleDelta(this.orbitYaw, targetBehindYaw);
      // Gentle auto-center only when running mostly sideways/forward (not fighting straight-back runs)
      if (Math.abs(diff) < Math.PI * 0.82) {
        this.orbitYaw += diff * (1 - Math.exp(-2.1 * dt));
      }
      this.orbitPitch += (DEFAULT_PITCH - this.orbitPitch) * (1 - Math.exp(-1.5 * dt));
    }

    this.player.setCameraYaw(this.orbitYaw);
    this._smoothedPlayer.lerp(this._playerPos, 1 - Math.exp(-12.5 * dt));
    this.computeDesiredArm(this._smoothedPlayer);
    this.occluders.resolveArm(this._pivot, this._desiredPos, this._armHit);
    const armLen = stepCameraArmLength(
      this.armState,
      this._armHit.safeDistance,
      this._armHit.rawHitDistance,
      this._armHit.blocked,
      dt,
    );
    this.applyCameraPlacement(armLen, false, dt);
  }

  public dispose(): void {
    this.camera = null;
  }
}
