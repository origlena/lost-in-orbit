import test from 'node:test';
import assert from 'node:assert/strict';
import { InputSnapshot, PlayerState } from '../engine/types';
import {
  PHYSICS_CONFIG,
  PhysicsAuxState,
  stepPlayerPhysics,
  WorldCollisionQuery,
} from './VoxelPhysics';

function createFlatWorld(floorTopY = 7, wallAtZ?: number): WorldCollisionQuery {
  return {
    isSolidAt: (_bx: number, by: number, bz: number) => {
      if (by < floorTopY) return true;
      if (wallAtZ !== undefined && bz === wallAtZ && by < floorTopY + 3) {
        return true;
      }
      return false;
    },
    getStaticColliders: () => [],
    getPlayableBounds: () => ({ minX: -20, maxX: 20, minZ: -20, maxZ: 20 }),
  };
}

function createIdleInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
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

function createPlayer(y = 7): { state: PlayerState; aux: PhysicsAuxState } {
  return {
    state: {
      id: 'test-player',
      position: { x: 0.5, y, z: 0.5 },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: 0,
      pitch: 0,
      bodyYaw: 0,
      grounded: true,
      isMoving: false,
      horizontalSpeed: 0,
    },
    aux: { coyoteTimer: 0.1, jumpBufferTimer: 0 },
  };
}

test('Player moves in all four WASD directions relative to yaw', () => {
  const world = createFlatWorld(7);

  // Forward (yaw=0 -> -Z)
  const pFwd = createPlayer(7);
  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(pFwd.state, pFwd.aux, createIdleInput({ moveForward: 1 }), 0.016, world);
  }
  assert.ok(pFwd.state.position.z < 0, 'Forward should decrease Z when yaw=0');

  // Backward (+Z)
  const pBack = createPlayer(7);
  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(pBack.state, pBack.aux, createIdleInput({ moveForward: -1 }), 0.016, world);
  }
  assert.ok(pBack.state.position.z > 0.8, 'Backward should increase Z when yaw=0');

  // Strafe Right (+X)
  const pRight = createPlayer(7);
  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(pRight.state, pRight.aux, createIdleInput({ moveRight: 1 }), 0.016, world);
  }
  assert.ok(pRight.state.position.x > 0.8, 'Right strafe should increase X when yaw=0');

  // Strafe Left (-X)
  const pLeft = createPlayer(7);
  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(pLeft.state, pLeft.aux, createIdleInput({ moveRight: -1 }), 0.016, world);
  }
  assert.ok(pLeft.state.position.x < 0.2, 'Left strafe should decrease X when yaw=0');
});

test('Gravity pulls airborne player down to terrain and jumping lifts then lands cleanly', () => {
  const world = createFlatWorld(7);
  const { state, aux } = createPlayer(10);
  state.grounded = false;

  // Fall under gravity until grounded on floorTopY = 7
  for (let i = 0; i < 120; i++) {
    stepPlayerPhysics(state, aux, createIdleInput(), 0.016, world);
  }
  assert.equal(state.grounded, true);
  assert.equal(state.position.y, 7);

  // Trigger jump
  const jumpRes = stepPlayerPhysics(
    state,
    aux,
    createIdleInput({ jumpPressed: true, jumpHeld: true }),
    0.016,
    world
  );
  assert.equal(jumpRes.jumped, true);
  assert.equal(state.grounded, false);

  let peakY = state.position.y;
  let landedBack = false;
  for (let i = 0; i < 120; i++) {
    const res = stepPlayerPhysics(
      state,
      aux,
      createIdleInput({ jumpHeld: i < 20 }),
      0.016,
      world
    );
    peakY = Math.max(peakY, state.position.y);
    if (res.landed) landedBack = true;
  }

  assert.ok(peakY > 8.2, `Jump peak should exceed 1 block height (got ${peakY})`);
  assert.equal(landedBack, true, 'Player should land back on terrain');
  assert.equal(state.grounded, true);
  assert.equal(state.position.y, 7);
});

test('Horizontal voxel wall collision prevents player from tunneling through terrain', () => {
  // Solid wall occupying z in [-2, -1)
  const world = createFlatWorld(7, -2);
  const { state, aux } = createPlayer(7);

  for (let i = 0; i < 120; i++) {
    stepPlayerPhysics(state, aux, createIdleInput({ moveForward: 1 }), 0.016, world);
  }

  assert.ok(
    state.position.z >= -1 + 0.3,
    `Player should stop flush against wall at z=-1 (got z=${state.position.z})`
  );
});

test('Mouse camera look updates yaw and clamps pitch within safe bounds', () => {
  const world = createFlatWorld(7);
  const { state, aux } = createPlayer(7);

  stepPlayerPhysics(
    state,
    aux,
    createIdleInput({ lookDeltaX: 100, lookDeltaY: -10000 }),
    0.016,
    world
  );
  assert.ok(state.yaw < 0, 'Positive mouse X delta rotates yaw right');
  assert.ok(
    Math.abs(state.pitch - PHYSICS_CONFIG.maxPitch) < 0.001,
    'Pitch should clamp cleanly to maxPitch'
  );
});
