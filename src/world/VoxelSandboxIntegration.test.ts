import test from 'node:test';
import assert from 'node:assert/strict';
import { InputSnapshot, PlayerState } from '../engine/types';
import {
  PhysicsAuxState,
  PLAYER_EYE_HEIGHT,
  stepPlayerPhysics,
  WorldCollisionQuery,
} from '../player/VoxelPhysics';
import { ChunkStreamer } from './ChunkStreamer';
import { VoxelModificationStore } from './VoxelModificationStore';
import {
  MAX_INTERACTION_DISTANCE,
  raycastVoxelFromCamera,
} from './VoxelRaycast';
import { VoxelBlockType } from './VoxelTypes';
import { WorldEventBus } from './WorldEvents';
import { WorldGenerator } from './WorldGenerator';

function createSandbox() {
  const gen = new WorldGenerator();
  const mods = new VoxelModificationStore();
  const events = new WorldEventBus();
  const streamer = new ChunkStreamer(gen, mods, events, {
    loadRadius: 2,
    unloadRadius: 3,
    maxChunksGeneratedPerFrame: 4,
  });
  streamer.preloadAround(0, 0);

  const collisionWorld: WorldCollisionQuery = {
    isSolidAt: (bx, by, bz) => streamer.isSolidAt(bx, by, bz),
    getStaticColliders: () => streamer.getProtectedColliders(),
    getPlayableBounds: () => streamer.getLoadedWorldBounds(),
  };

  return { streamer, collisionWorld };
}

function idleInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
  return {
    moveForward: 0,
    moveRight: 0,
    jumpPressed: false,
    jumpHeld: false,
    sprintHeld: false,
    lookDeltaX: 0,
    lookDeltaY: 0,
    ...overrides,
  };
}

test('E1. DDA voxel raycast targets blocks accurately in both First-Person and Third-Person modes across chunk borders', () => {
  const { streamer } = createSandbox();
  // Place a target pillar at (-1, 7, 0) across the x=0 chunk boundary
  streamer.setVoxel(-1, 7, 0, VoxelBlockType.OBSIDIAN);

  const playerPos = { x: 1.5, y: 7, z: 0.5 };
  const playerEye = { x: playerPos.x, y: playerPos.y + PLAYER_EYE_HEIGHT, z: playerPos.z };
  const query = {
    isChunkLoaded: (cx: number, cz: number) => streamer.isChunkLoaded(cx, cz),
    getBlock: (wx: number, wy: number, wz: number) => streamer.getBlock(wx, wy, wz),
    isProtectedVoxel: (wx: number, wy: number, wz: number) =>
      streamer.isProtectedVoxel(wx, wy, wz),
  };

  // First-person camera at player eye looking toward (-0.5, 7.5, 0.5)
  const dir1P = {
    x: -0.5 - playerEye.x,
    y: 7.5 - playerEye.y,
    z: 0.5 - playerEye.z,
  };
  const hit1P = raycastVoxelFromCamera(
    playerEye,
    dir1P,
    playerEye,
    MAX_INTERACTION_DISTANCE,
    query
  );
  assert.ok(hit1P, 'First-person raycast should hit cross-chunk block');
  assert.deepEqual(hit1P.voxelPos, { x: -1, y: 7, z: 0 });
  assert.deepEqual(hit1P.chunkCoord, { x: -1, z: 0 });
  assert.deepEqual(hit1P.normal, { x: 1, y: 0, z: 0 });
  assert.deepEqual(hit1P.placePos, { x: 0, y: 7, z: 0 });
  assert.deepEqual(hit1P.placeChunkCoord, { x: 0, z: 0 });

  // Third-person camera positioned 4m behind the player along the same sightline
  const len = Math.hypot(dir1P.x, dir1P.y, dir1P.z);
  const cam3P = {
    x: playerEye.x - (dir1P.x / len) * 4.0,
    y: playerEye.y - (dir1P.y / len) * 4.0,
    z: playerEye.z - (dir1P.z / len) * 4.0,
  };
  const hit3P = raycastVoxelFromCamera(
    cam3P,
    dir1P,
    playerEye,
    MAX_INTERACTION_DISTANCE,
    query
  );
  assert.ok(hit3P, 'Third-person raycast should hit the same block in front of astronaut');
  assert.deepEqual(hit3P.voxelPos, { x: -1, y: 7, z: 0 });
  assert.ok(
    hit3P.distance <= MAX_INTERACTION_DISTANCE,
    'Third-person interaction distance should be measured from player eye, not distant chase camera'
  );
});

test('E2. Collision updates immediately after placing a wall and after mining the floor beneath the player', () => {
  const { streamer, collisionWorld } = createSandbox();

  const state: PlayerState = {
    id: 'local-player',
    position: { x: 1.5, y: 7, z: 2.5 },
    velocity: { x: 0, y: 0, z: 0 },
    yaw: 0, // facing -Z
    pitch: 0,
    bodyYaw: 0,
    grounded: true,
    isMoving: false,
    horizontalSpeed: 0,
  };
  const aux: PhysicsAuxState = { coyoteTimer: 0.1, jumpBufferTimer: 0 };

  // Build a 2-high wall directly ahead at z=0 (x=1)
  const wallBaseTarget = {
    voxelPos: { x: 1, y: 6, z: 0 },
    chunkCoord: { x: 0, z: 0 },
    normal: { x: 0, y: 1, z: 0 },
    placePos: { x: 1, y: 7, z: 0 },
    placeChunkCoord: { x: 0, z: 0 },
    blockType: streamer.getBlock(1, 6, 0),
    distance: 2.5,
    isProtected: false,
  };
  assert.equal(
    streamer.placeBlockAtTarget(wallBaseTarget, VoxelBlockType.BASALT, state.position).ok,
    true
  );
  assert.equal(
    streamer.placeBlockAtTarget(
      { ...wallBaseTarget, voxelPos: { x: 1, y: 7, z: 0 }, placePos: { x: 1, y: 8, z: 0 } },
      VoxelBlockType.BASALT,
      state.position
    ).ok,
    true
  );

  // Walk forward into the newly built wall -> player must stop cleanly in front of z=1
  for (let i = 0; i < 80; i++) {
    stepPlayerPhysics(state, aux, idleInput({ moveForward: 1 }), 0.016, collisionWorld);
  }
  assert.ok(
    state.position.z >= 1.25,
    `Newly placed wall must block forward motion (got z=${state.position.z})`
  );

  // Now mine the floor voxel directly underneath the player's current tile (1, 6, 1)
  const floorX = Math.floor(state.position.x);
  const floorZ = Math.floor(state.position.z);
  const mineFloor = streamer.mineTarget(
    {
      voxelPos: { x: floorX, y: 6, z: floorZ },
      chunkCoord: { x: 0, z: 0 },
      normal: { x: 0, y: 1, z: 0 },
      placePos: { x: floorX, y: 7, z: floorZ },
      placeChunkCoord: { x: 0, z: 0 },
      blockType: streamer.getBlock(floorX, 6, floorZ),
      distance: 1.5,
      isProtected: false,
    },
    state.position
  );
  assert.equal(mineFloor.ok, true);

  // Step physics -> gravity must pull player cleanly down to y=6 onto the sub-surface block
  for (let i = 0; i < 60; i++) {
    stepPlayerPhysics(state, aux, idleInput(), 0.016, collisionWorld);
  }
  assert.equal(state.grounded, true);
  assert.equal(
    state.position.y,
    6,
    'Mining the supporting voxel must update collision immediately so player drops 1 block'
  );
});
