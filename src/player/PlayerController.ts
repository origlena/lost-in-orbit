import * as THREE from 'three';
import { AssetManager } from '../assets/AssetManager';
import { AudioSystem, FootstepSurface } from '../engine/AudioSystem';
import { InputSnapshot, PlayerState } from '../engine/types';
import {
  AstronautCharacter,
  AstronautCharacterLoadOptions,
  AstronautCharacterLoadResult,
} from '../gameplay/character/AstronautCharacter';
import { VoxelBlockType } from '../world/VoxelTypes';
import { SurfaceSample, WorldSurfaceType } from '../world/runtime/WorldRuntimeTypes';
import {
  PhysicsAuxState,
  stepPlayerPhysics,
  WorldCollisionQuery,
} from './VoxelPhysics';

export interface PlayerWorldQuery extends WorldCollisionQuery {
  getSurfaceAt?: (x: number, z: number) => SurfaceSample | null;
  getSurfaceY?: (wx: number, wz: number) => number;
  getBlock?: (wx: number, wy: number, wz: number) => VoxelBlockType;
}

function mapSurfaceTypeToFootstep(surface: WorldSurfaceType): FootstepSurface {
  if (surface === 'alloy') return 'alloy';
  if (surface === 'crystal') return 'crystal';
  if (surface === 'basalt' || surface === 'obsidian') return 'basalt';
  return 'regolith';
}

function mapBlockToSurface(block: VoxelBlockType): FootstepSurface {
  if (block === VoxelBlockType.ALLOY_PLATE) return 'alloy';
  if (block === VoxelBlockType.CRYSTAL_ORE) return 'crystal';
  if (block === VoxelBlockType.BASALT || block === VoxelBlockType.OBSIDIAN) {
    return 'basalt';
  }
  return 'regolith';
}

function querySurfaceHeight(world: PlayerWorldQuery, x: number, z: number): number {
  const sample = world.getSurfaceAt?.(x, z);
  if (sample) return sample.height;
  if (world.getSurfaceY) {
    return world.getSurfaceY(Math.floor(x), Math.floor(z));
  }
  return 6;
}

function queryFootstepSurface(
  world: PlayerWorldQuery,
  x: number,
  y: number,
  z: number
): FootstepSurface {
  if (world.getBlock) {
    const underBlock = world.getBlock(
      Math.floor(x),
      Math.floor(y - 0.15),
      Math.floor(z)
    );
    return mapBlockToSurface(underBlock);
  }
  const sample = world.getSurfaceAt?.(x, z);
  return sample ? mapSurfaceTypeToFootstep(sample.surfaceType) : 'regolith';
}

/**
 * Coordinates player simulation state, physics stepping, astronaut mesh synchronization,
 * and procedural movement audio. Designed to separate local input from state so remote
 * multiplayer astronauts can reuse AstronautCharacter with replicated PlayerState.
 */
export class PlayerController {
  public readonly state: PlayerState;
  public readonly character: AstronautCharacter;

  private readonly aux: PhysicsAuxState = {
    coyoteTimer: 0,
    jumpBufferTimer: 0,
  };
  private footstepDistance = 0;
  private wasMoving = false;

  constructor(
    scene: THREE.Scene,
    world: PlayerWorldQuery,
    enableShadows: boolean,
    playerId = 'local-player'
  ) {
    const spawnX = 0.5;
    const spawnZ = 1.5;
    const spawnY = querySurfaceHeight(world, spawnX, spawnZ);

    this.state = {
      id: playerId,
      position: { x: spawnX, y: spawnY, z: spawnZ },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: 0, // Facing -Z directly toward the crashed landing pod and ringed gas giant
      pitch: 0.11,
      bodyYaw: 0,
      grounded: true,
      isMoving: false,
      horizontalSpeed: 0,
    };

    this.character = new AstronautCharacter(enableShadows);
    scene.add(this.character.root);
    this.character.sync(this.state, 0.016, 0, spawnY);
  }

  public initializeCharacterVisuals(
    assetManager: AssetManager,
    options?: AstronautCharacterLoadOptions
  ): Promise<AstronautCharacterLoadResult> {
    return this.character.loadFromAssetManager(assetManager, options);
  }

  public resetToSpawn(world: PlayerWorldQuery): void {
    const spawnX = 0.5;
    const spawnZ = 1.5;
    const spawnY = querySurfaceHeight(world, spawnX, spawnZ);

    this.state.position.x = spawnX;
    this.state.position.y = spawnY;
    this.state.position.z = spawnZ;
    this.state.velocity.x = 0;
    this.state.velocity.y = 0;
    this.state.velocity.z = 0;
    this.state.yaw = 0;
    this.state.pitch = 0.11;
    this.state.bodyYaw = 0;
    this.state.grounded = true;
    this.state.isMoving = false;
    this.state.horizontalSpeed = 0;
    this.aux.coyoteTimer = 0;
    this.aux.jumpBufferTimer = 0;
    this.footstepDistance = 0;
    this.wasMoving = false;
    this.character.sync(this.state, 0.016, 0, spawnY);
  }

  public restoreState(
    position: { x: number; y: number; z: number },
    yaw: number,
    pitch: number,
    bodyYaw: number,
    world: PlayerWorldQuery
  ): void {
    this.state.position.x = position.x;
    this.state.position.y = position.y;
    this.state.position.z = position.z;
    this.state.velocity.x = 0;
    this.state.velocity.y = 0;
    this.state.velocity.z = 0;
    this.state.yaw = yaw;
    this.state.pitch = pitch;
    this.state.bodyYaw = bodyYaw;
    this.state.grounded = false;
    this.state.isMoving = false;
    this.state.horizontalSpeed = 0;
    this.aux.coyoteTimer = 0;
    this.aux.jumpBufferTimer = 0;
    this.footstepDistance = 0;
    this.wasMoving = false;

    const groundBelowY = querySurfaceHeight(
      world,
      this.state.position.x,
      this.state.position.z
    );
    this.state.grounded = Math.abs(this.state.position.y - groundBelowY) <= 0.15;
    this.character.sync(this.state, 0.016, 0, groundBelowY);
  }

  public update(
    dt: number,
    input: InputSnapshot,
    world: PlayerWorldQuery,
    audio: AudioSystem
  ): void {
    const step = stepPlayerPhysics(this.state, this.aux, input, dt, world);

    if (step.jumped) {
      this.character.triggerJumpSquash();
      audio.playJump();
    }

    if (step.landed && step.impactSpeed > 1.8) {
      this.character.triggerLandSquash(step.impactSpeed);
      audio.playLand(step.impactSpeed);
    }

    if (this.state.isMoving && !this.wasMoving) {
      audio.playSuitRustle();
    }
    this.wasMoving = this.state.isMoving;

    if (this.state.grounded && step.distanceMovedXZ > 0.001) {
      this.footstepDistance += step.distanceMovedXZ;
      if (this.footstepDistance >= 1.55) {
        this.footstepDistance = 0;
        audio.playFootstep(
          queryFootstepSurface(
            world,
            this.state.position.x,
            this.state.position.y,
            this.state.position.z
          )
        );
      }
    }

    const groundBelowY = querySurfaceHeight(
      world,
      this.state.position.x,
      this.state.position.z
    );
    this.character.sync(this.state, dt, step.distanceMovedXZ, groundBelowY);
  }

  public updateIdleOnly(dt: number, world: PlayerWorldQuery): void {
    const groundBelowY = querySurfaceHeight(
      world,
      this.state.position.x,
      this.state.position.z
    );
    this.character.sync(this.state, dt, 0, groundBelowY);
  }

  public dispose(scene: THREE.Scene): void {
    this.character.dispose(scene);
  }
}
