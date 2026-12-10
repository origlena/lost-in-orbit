import * as THREE from 'three';
import { AudioSystem, FootstepSurface } from '../engine/AudioSystem';
import { InputSnapshot, PlayerState } from '../engine/types';
import { VoxelBlockType } from '../world/VoxelTypes';
import { WorldManager } from '../world/WorldManager';
import { AstronautCharacter } from './AstronautCharacter';
import { PhysicsAuxState, stepPlayerPhysics } from './VoxelPhysics';

function mapBlockToSurface(block: VoxelBlockType): FootstepSurface {
  if (block === VoxelBlockType.ALLOY_PLATE) return 'alloy';
  if (block === VoxelBlockType.CRYSTAL_ORE) return 'crystal';
  if (block === VoxelBlockType.BASALT || block === VoxelBlockType.OBSIDIAN) {
    return 'basalt';
  }
  return 'regolith';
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
    world: WorldManager,
    enableShadows: boolean,
    playerId = 'local-player'
  ) {
    const spawnX = 0.5;
    const spawnZ = 1.5;
    const spawnY = world.getSurfaceY(Math.floor(spawnX), Math.floor(spawnZ));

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

  public resetToSpawn(world: WorldManager): void {
    const spawnX = 0.5;
    const spawnZ = 1.5;
    const spawnY = world.getSurfaceY(Math.floor(spawnX), Math.floor(spawnZ));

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
    world: WorldManager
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

    const groundBelowY = world.getSurfaceY(
      Math.floor(this.state.position.x),
      Math.floor(this.state.position.z)
    );
    this.state.grounded = Math.abs(this.state.position.y - groundBelowY) <= 0.15;
    this.character.sync(this.state, 0.016, 0, groundBelowY);
  }

  public update(
    dt: number,
    input: InputSnapshot,
    world: WorldManager,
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
        const bx = Math.floor(this.state.position.x);
        const by = Math.floor(this.state.position.y - 0.15);
        const bz = Math.floor(this.state.position.z);
        const underBlock = world.getBlock(bx, by, bz);
        audio.playFootstep(mapBlockToSurface(underBlock));
      }
    }

    const groundBelowY = world.getSurfaceY(
      Math.floor(this.state.position.x),
      Math.floor(this.state.position.z)
    );
    this.character.sync(this.state, dt, step.distanceMovedXZ, groundBelowY);
  }

  public updateIdleOnly(dt: number, world: WorldManager): void {
    const groundBelowY = world.getSurfaceY(
      Math.floor(this.state.position.x),
      Math.floor(this.state.position.z)
    );
    this.character.sync(this.state, dt, 0, groundBelowY);
  }

  public dispose(scene: THREE.Scene): void {
    this.character.dispose(scene);
  }
}
