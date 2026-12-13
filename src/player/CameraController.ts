import * as THREE from 'three';
import { CameraMode, GameState, PlayerState, Vec3 } from '../engine/types';
import { AstronautFirstPersonRig } from '../gameplay/character/AstronautFirstPersonRig';
import { OxygenWarningLevel } from '../gameplay/survival/OxygenSystem';
import { FirstPersonHandsRig } from './FirstPersonHandsRig';
import { PLAYER_EYE_HEIGHT } from './VoxelPhysics';

export interface CameraWorldQuery {
  raycastDistance?: (
    origin: Vec3,
    direction: Vec3,
    maxDistance: number
  ) => number;
  raycastTerrainDistance?: (
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxDistance: number
  ) => number;
}

// Pre-allocated scratch vectors to ensure zero GC inside the render loop
const _anchor = new THREE.Vector3();
const _desiredPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

/**
 * Manages PerspectiveCamera across Menu Orbit, First-Person (with subtle breathing,
 * comfortable walking head-bob, and 3D EVA suit hands rig), and Third-Person modes
 * with exponential damping and third-person terrain pull-in collision.
 */
export class CameraController {
  public readonly camera: THREE.PerspectiveCamera;
  private readonly handsRig: FirstPersonHandsRig;
  public readonly firstPersonRig: AstronautFirstPersonRig;
  private mode: CameraMode = CameraMode.FIRST_PERSON;
  private menuAngle = 0.42;
  private bobPhase = 0;
  private breathPhase = 0;
  private currentPos = new THREE.Vector3();
  private currentLook = new THREE.Vector3();
  private initialized = false;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(68, aspect, 0.08, 420);
    this.handsRig = new FirstPersonHandsRig();
    this.firstPersonRig = new AstronautFirstPersonRig(this.handsRig);
    this.camera.add(this.handsRig.group);
    this.handsRig.setVisible(false);
  }

  public getMode(): CameraMode {
    return this.mode;
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode;
  }

  public syncCharacterVisibility(
    gameState: GameState,
    setFullBodyVisible: (visible: boolean) => void
  ): { fullBodyVisible: boolean; firstPersonHandsVisible: boolean } {
    return this.firstPersonRig.syncCameraVisibility(
      gameState,
      this.mode,
      setFullBodyVisible
    );
  }

  public setOxygenWarningState(warning: OxygenWarningLevel): void {
    this.handsRig.setOxygenWarningState(warning);
  }

  public setFov(fov: number): void {
    const clamped = Math.max(60, Math.min(90, fov));
    if (this.camera.fov !== clamped) {
      this.camera.fov = clamped;
      this.camera.updateProjectionMatrix();
    }
  }

  public triggerInteractionReach(): void {
    this.firstPersonRig.triggerInteract();
  }

  public triggerScanPulse(): void {
    this.firstPersonRig.triggerScan();
  }

  public snapToGameplay(player: PlayerState, world: CameraWorldQuery): void {
    this.computeGameplayTarget(player, world, _desiredPos, _lookTarget, 0);
    this.currentPos.copy(_desiredPos);
    this.currentLook.copy(_lookTarget);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
    this.initialized = true;
  }

  public resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  public update(
    dt: number,
    gameState: GameState,
    player: PlayerState,
    world: CameraWorldQuery
  ): void {
    const showFpHands =
      gameState === GameState.PLAYING && this.mode === CameraMode.FIRST_PERSON;
    this.handsRig.setVisible(showFpHands);

    if (gameState === GameState.MENU || gameState === GameState.LOADING) {
      this.updateMenuOrbit(dt, player);
      return;
    }

    if (gameState === GameState.CINEMATIC) {
      return;
    }

    // Advance breathing & walking head-bob clocks smoothly
    this.breathPhase += dt * 1.55;
    if (player.grounded && player.horizontalSpeed > 0.35) {
      this.bobPhase += dt * Math.min(12.5, 6.2 + player.horizontalSpeed * 0.95);
    }

    this.computeGameplayTarget(player, world, _desiredPos, _lookTarget, dt);

    if (!this.initialized) {
      this.currentPos.copy(_desiredPos);
      this.currentLook.copy(_lookTarget);
      this.initialized = true;
    } else if (this.mode === CameraMode.FIRST_PERSON) {
      this.currentPos.copy(_desiredPos);
      this.currentLook.copy(_lookTarget);
    } else {
      const posFactor = 1 - Math.exp(-15 * dt);
      const lookFactor = 1 - Math.exp(-18 * dt);
      this.currentPos.lerp(_desiredPos, posFactor);
      this.currentLook.lerp(_lookTarget, lookFactor);
    }

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);

    if (showFpHands) {
      this.handsRig.update(dt, player.horizontalSpeed, player.grounded);
    }
  }

  public dispose(): void {
    this.camera.remove(this.handsRig.group);
    this.handsRig.dispose();
  }

  private updateMenuOrbit(dt: number, player: PlayerState): void {
    this.menuAngle += dt * 0.085;
    const centerX = 2.6;
    const centerY = player.position.y + 1.45;
    const centerZ = -4.8;

    const radius = 11.2;
    const angle = -0.32 + Math.sin(this.menuAngle) * 0.16;

    _desiredPos.set(
      centerX + Math.sin(angle) * radius,
      centerY + 1.75 + Math.cos(this.menuAngle * 0.7) * 0.24,
      centerZ + Math.cos(angle) * radius
    );
    // Frame the astronaut, landing pod, and the enlarged Aethelgard-IV spacecraft
    // cleanly in the right 60% of the viewport while ringed Saturn glows above the ridge
    _lookTarget.set(centerX + 3.8, centerY + 1.15, centerZ - 11.2);

    if (!this.initialized) {
      this.currentPos.copy(_desiredPos);
      this.currentLook.copy(_lookTarget);
      this.initialized = true;
    } else {
      const factor = 1 - Math.exp(-4.5 * dt);
      this.currentPos.lerp(_desiredPos, factor);
      this.currentLook.lerp(_lookTarget, factor);
    }

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  private computeGameplayTarget(
    player: PlayerState,
    world: CameraWorldQuery,
    outPos: THREE.Vector3,
    outLook: THREE.Vector3,
    _dt: number
  ): void {
    const cosPitch = Math.cos(player.pitch);
    const sinPitch = Math.sin(player.pitch);
    const sinYaw = Math.sin(player.yaw);
    const cosYaw = Math.cos(player.yaw);

    // Look forward unit vector (yaw=0 -> -Z)
    _forward.set(-sinYaw * cosPitch, sinPitch, -cosYaw * cosPitch).normalize();
    _right.set(cosYaw, 0, -sinYaw);

    _anchor.set(
      player.position.x,
      player.position.y + PLAYER_EYE_HEIGHT,
      player.position.z
    );

    if (this.mode === CameraMode.FIRST_PERSON) {
      // Gentle, comfortable walking head-bob + subtle suit breathing cadence
      const speedNorm = player.grounded
        ? Math.min(1, player.horizontalSpeed / 5.5)
        : 0;
      const walkBobY = Math.sin(this.bobPhase * 2) * 0.032 * speedNorm;
      const walkBobX = Math.cos(this.bobPhase) * 0.018 * speedNorm;
      const breathY = Math.sin(this.breathPhase) * 0.008;

      outPos
        .copy(_anchor)
        .addScaledVector(_right, walkBobX);
      outPos.y += walkBobY + breathY;

      outLook.copy(outPos).addScaledVector(_forward, 12);
      return;
    }

    // Third-person over-the-shoulder chase camera with terrain/collider pull-in
    const desiredDistance = 4.6;
    const shoulderOffset = 0.42;
    const rightX = cosYaw * shoulderOffset;
    const rightZ = -sinYaw * shoulderOffset;

    _rayDir.set(
      -_forward.x * desiredDistance + rightX,
      -_forward.y * desiredDistance + 0.55,
      -_forward.z * desiredDistance + rightZ
    );
    const rawDist = _rayDir.length();
    _rayDir.divideScalar(rawDist);

    const safeDist = world.raycastDistance
      ? world.raycastDistance(_anchor, _rayDir, rawDist)
      : world.raycastTerrainDistance
        ? world.raycastTerrainDistance(_anchor, _rayDir, rawDist)
        : rawDist;
    outPos.copy(_anchor).addScaledVector(_rayDir, safeDist);
    outLook.copy(_anchor).addScaledVector(_forward, 14);
  }
}
