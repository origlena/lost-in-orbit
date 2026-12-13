/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GameStateStore } from '../../engine/GameStateStore';
import { InputSnapshot, PlayerState, StaticBoxCollider, Vec3 } from '../../engine/types';
import {
  PhysicsAuxState,
  PLAYER_HALF_WIDTH,
  stepPlayerPhysics,
  TerrainSurfaceQuery,
  WorldCollisionQuery,
} from '../../player/VoxelPhysics';
import {
  calculateSlopeAngleDegrees,
  classifyTerrainSlope,
  DEFAULT_TERRAIN_PHYSICS_CONFIG,
  depenetrateStaticCollidersXZ,
  normalizeTerrainPhysicsConfig,
  resolveCollisionShapeXZ,
  TerrainPhysicsConfig,
  validateSurfaceNormal,
} from './TerrainPhysics';
import { TerrainWorldRuntime } from './TerrainWorldRuntime';

function createInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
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

function createPlayer(x = 0, y = 6, z = 0, yaw = 0): PlayerState {
  return {
    id: 'test-player',
    position: { x, y, z },
    velocity: { x: 0, y: 0, z: 0 },
    yaw,
    pitch: 0,
    bodyYaw: yaw,
    grounded: true,
    isMoving: false,
    horizontalSpeed: 0,
  };
}

/**
 * Helper synthetic continuous terrain world where surface height h(x, z) and analytical
 * normal n(x, z) are computed exactly from any user-supplied profile function.
 */
function createAnalyticalTerrainWorld(options: {
  heightAt: (x: number, z: number) => number;
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
  colliders?: StaticBoxCollider[];
  physicsConfig?: Partial<TerrainPhysicsConfig>;
}): WorldCollisionQuery {
  const bounds = options.bounds ?? { minX: -50, maxX: 50, minZ: -50, maxZ: 50 };
  const colliders = options.colliders ?? [];
  const cfg = normalizeTerrainPhysicsConfig(options.physicsConfig);
  const eps = 0.01;

  const sampleSurface = (x: number, z: number, out?: TerrainSurfaceQuery): TerrainSurfaceQuery => {
    const target: TerrainSurfaceQuery = out ?? {
      inBounds: false,
      height: null,
      normal: { x: 0, y: 1, z: 0 },
    };
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(z) ||
      x < bounds.minX - 2 ||
      x > bounds.maxX + 2 ||
      z < bounds.minZ - 2 ||
      z > bounds.maxZ + 2
    ) {
      target.inBounds = false;
      target.height = null;
      target.normal.x = 0;
      target.normal.y = 1;
      target.normal.z = 0;
      return target;
    }

    const h = options.heightAt(x, z);
    const hx0 = options.heightAt(x - eps, z);
    const hx1 = options.heightAt(x + eps, z);
    const hz0 = options.heightAt(x, z - eps);
    const hz1 = options.heightAt(x, z + eps);
    const dhdx = (hx1 - hx0) / (2 * eps);
    const dhdz = (hz1 - hz0) / (2 * eps);
    const len = Math.hypot(-dhdx, 1, -dhdz);

    target.inBounds = true;
    target.height = h;
    target.normal.x = -dhdx / len;
    target.normal.y = 1 / len;
    target.normal.z = -dhdz / len;
    return target;
  };

  return {
    isSolidAt: () => false,
    getStaticColliders: () => colliders,
    getPlayableBounds: () => bounds,
    getMinSafeY: (x, z) => options.heightAt(x, z) - 4,
    getRecoveryPosition: (x, z): Vec3 => {
      const rx = Number.isFinite(x) ? Math.max(bounds.minX, Math.min(bounds.maxX, x)) : 0;
      const rz = Number.isFinite(z) ? Math.max(bounds.minZ, Math.min(bounds.maxZ, z)) : 0;
      return { x: rx, y: options.heightAt(rx, rz) + 0.25, z: rz };
    },
    getSurfaceHeightAt: (x, z) => sampleSurface(x, z).height,
    getTerrainSurfaceAt: sampleSurface,
    getTerrainPhysicsConfig: () => cfg,
  };
}

function normalFromSlopeDegrees(deg: number, dirX = 0, dirZ = 1): Vec3 {
  const rad = (deg * Math.PI) / 180;
  const horiz = Math.sin(rad);
  const len = Math.hypot(dirX, dirZ) || 1;
  return {
    x: (dirX / len) * horiz,
    y: Math.cos(rad),
    z: (dirZ / len) * horiz,
  };
}

// -----------------------------------------------------------------------------
// A. Slope Detection, Validation & Physics Configuration
// -----------------------------------------------------------------------------

test('Slope detection classifies flat, gentle, moderate, steep, verySteep, invalid normals, and missing surfaces accurately', () => {
  const cfg = DEFAULT_TERRAIN_PHYSICS_CONFIG;

  const flat = classifyTerrainSlope({ inBounds: true, height: 6, normal: { x: 0, y: 1, z: 0 } }, cfg);
  assert.equal(flat.hasSurface, true);
  assert.equal(flat.kind, 'flat');
  assert.equal(flat.walkable, true);
  assert.equal(flat.steep, false);
  assert.ok(Math.abs(flat.slopeDegrees) < 0.01);

  const gentle = classifyTerrainSlope({ inBounds: true, height: 6, normal: normalFromSlopeDegrees(12, 1, 0) }, cfg);
  assert.equal(gentle.kind, 'gentle');
  assert.equal(gentle.walkable, true);
  assert.ok(Math.abs(gentle.slopeDegrees - 12) < 0.05);

  const moderate = classifyTerrainSlope({ inBounds: true, height: 6, normal: normalFromSlopeDegrees(30, 0, -1) }, cfg);
  assert.equal(moderate.kind, 'moderate');
  assert.equal(moderate.walkable, true);
  assert.ok(Math.abs(moderate.slopeDegrees - 30) < 0.05);

  const steep = classifyTerrainSlope({ inBounds: true, height: 6, normal: normalFromSlopeDegrees(48, 0.6, 0.8) }, cfg);
  assert.equal(steep.kind, 'steep');
  assert.equal(steep.walkable, false);
  assert.equal(steep.steep, true);
  assert.equal(steep.verySteep, false);
  assert.ok(Math.abs(steep.downhillDirX - 0.6) < 0.02);
  assert.ok(Math.abs(steep.downhillDirZ - 0.8) < 0.02);

  const verySteep = classifyTerrainSlope({ inBounds: true, height: 6, normal: normalFromSlopeDegrees(82, 1, 0) }, cfg);
  assert.equal(verySteep.kind, 'steep');
  assert.equal(verySteep.verySteep, true);

  // Hysteresis using slopeDetectionTolerance prevents boundary flickering
  const edgeNormal = normalFromSlopeDegrees(37.6, 1, 0);
  const enteringFromWalkable = classifyTerrainSlope({ inBounds: true, height: 6, normal: edgeNormal }, cfg, false);
  const exitingFromSteep = classifyTerrainSlope({ inBounds: true, height: 6, normal: edgeNormal }, cfg, true);
  assert.equal(enteringFromWalkable.walkable, true);
  assert.equal(exitingFromSteep.steep, true);

  // Missing / invalid surface data
  const missing = classifyTerrainSlope({ inBounds: false, height: null, normal: { x: 0, y: 1, z: 0 } }, cfg);
  assert.equal(missing.hasSurface, false);
  assert.equal(missing.kind, 'missing');
  assert.equal(missing.walkable, false);

  const nanHeight = classifyTerrainSlope({ inBounds: true, height: Number.NaN, normal: { x: 0, y: 1, z: 0 } }, cfg);
  assert.equal(nanHeight.hasSurface, false);
  assert.equal(nanHeight.kind, 'missing');

  // Invalid / zero / inverted normal safe fallbacks
  assert.deepEqual(validateSurfaceNormal({ x: NaN, y: 1, z: 0 }), { x: 0, y: 1, z: 0 });
  assert.deepEqual(validateSurfaceNormal({ x: 0, y: 0, z: 0 }), { x: 0, y: 1, z: 0 });
  assert.deepEqual(validateSurfaceNormal({ x: 0, y: -1, z: 0 }), { x: 0, y: 1, z: 0 });
  assert.equal(calculateSlopeAngleDegrees({ x: NaN, y: NaN, z: NaN }), 0);

  // Config normalization clamps out-of-range settings safely
  const clamped = normalizeTerrainPhysicsConfig({
    maxWalkableSlopeDegrees: 200,
    maxSlideSlopeDegrees: 10,
    groundSnapDistance: -5,
    maximumSlideSpeed: 99,
  });
  assert.equal(clamped.maxWalkableSlopeDegrees, 80);
  assert.equal(clamped.maxSlideSlopeDegrees, 80);
  assert.equal(clamped.groundSnapDistance, 0);
  assert.equal(clamped.maximumSlideSpeed, 20);
});

// -----------------------------------------------------------------------------
// B. Walkable Slope Movement (Flat, Uphill, Downhill, Transition)
// -----------------------------------------------------------------------------

test('Walkable slope movement tracks uphill, downhill sprint, and slope transitions smoothly with zero bounce', () => {
  // Smooth ramp from flat (z >= 0) up a 26 deg incline (z in [-16, 0]) then flat plateau (z < -16)
  const tan26 = Math.tan((26 * Math.PI) / 180);
  const heightAt = (_x: number, z: number): number => {
    if (z >= 0) return 6;
    if (z <= -16) return 6 + 16 * tan26;
    return 6 + -z * tan26;
  };
  const world = createAnalyticalTerrainWorld({ heightAt });

  // 1. Uphill climb from flat -> 26° slope -> plateau (yaw=0 -> forward is -Z)
  const climber = createPlayer(0, 6, 4, 0);
  const climbAux: PhysicsAuxState = { coyoteTimer: 0.1, jumpBufferTimer: 0 };
  let landedCount = 0;

  for (let i = 0; i < 240; i++) {
    const res = stepPlayerPhysics(climber, climbAux, createInput({ moveForward: 1 }), 1 / 60, world);
    if (res.landed) landedCount++;
    const surfY = world.getSurfaceHeightAt!(climber.position.x, climber.position.z)!;
    assert.ok(Math.abs(climber.position.y - surfY) < 0.02, 'Player must hug uphill slope without floating/sinking');
    assert.equal(climber.grounded, true);
    assert.equal(climbAux.onSteepSlope, false);
  }
  assert.ok(climber.position.z < -16.5, 'Player should smoothly crest the 26° ramp onto plateau');
  assert.equal(landedCount, 0, 'Walking across walkable slope transitions must not emit false landing events');

  // 2. Downhill sprint down 26° slope -> flat ground must stay grounded (no bouncing!)
  const runner = createPlayer(0, heightAt(0, -18), -18, Math.PI); // yaw=PI faces +Z (downhill)
  const runAux: PhysicsAuxState = { coyoteTimer: 0.1, jumpBufferTimer: 0 };
  let runnerLanded = 0;

  for (let i = 0; i < 200; i++) {
    const res = stepPlayerPhysics(
      runner,
      runAux,
      createInput({ moveForward: 1, sprintHeld: true }),
      1 / 60,
      world
    );
    if (res.landed) runnerLanded++;
    const surfY = world.getSurfaceHeightAt!(runner.position.x, runner.position.z)!;
    assert.ok(Math.abs(runner.position.y - surfY) < 0.02, 'Sprinting downhill must remain flush with terrain');
    assert.equal(runner.grounded, true, 'Sprinting down walkable 26° slope must stay grounded');
  }
  assert.ok(runner.position.z > 2, 'Player should sprint smoothly onto lower flat basin');
  assert.equal(runnerLanded, 0);
});

// -----------------------------------------------------------------------------
// C. Steep Slope Blocking & Controlled Downhill Sliding
// -----------------------------------------------------------------------------

test('Steep slopes block uphill climbing, enforce bounded downhill sliding, prevent jump exploitation, and recover cleanly on flat ground', () => {
  // Flat basin at z >= 0, steep 50 deg wall at z < 0 rising toward -Z
  const tan50 = Math.tan((50 * Math.PI) / 180);
  const heightAt = (_x: number, z: number): number => (z >= 0 ? 6 : 6 + -z * tan50);
  const world = createAnalyticalTerrainWorld({ heightAt });

  // 1. Walking directly + diagonally into a 50° slope blocks uphill climbing and slides laterally along contour
  const walker = createPlayer(0, 6, 2, 0);
  const walkerAux: PhysicsAuxState = { coyoteTimer: 0.1, jumpBufferTimer: 0 };
  for (let i = 0; i < 120; i++) {
    stepPlayerPhysics(
      walker,
      walkerAux,
      createInput({ moveForward: 1, moveRight: 0.5 }),
      1 / 60,
      world
    );
  }
  assert.ok(walker.position.z >= -0.35, `Must not climb 50° slope (got z=${walker.position.z})`);
  assert.ok(walker.position.x > 2.0, 'Diagonal input against steep ridge should slide smoothly along X contour');

  // 2. Starting/landing on the 50° slope initiates bounded slide toward +Z, prevents jumping, and stops cleanly on flat ground
  const slider = createPlayer(0, heightAt(0, -6), -6, 0);
  slider.grounded = false;
  const slideAux: PhysicsAuxState = { coyoteTimer: 0, jumpBufferTimer: 0 };

  let sawSteepSlide = false;
  let maxObservedSpeed = 0;
  let steepLandEvents = 0;
  let jumpedWhileSliding = false;
  let settledOnFlat = false;

  for (let i = 0; i < 240; i++) {
    // Attempt to push uphill AND jump while sliding — once on flat ground release input to verify clean stop
    const tryingUphill = !settledOnFlat;
    const res = stepPlayerPhysics(
      slider,
      slideAux,
      createInput({
        moveForward: tryingUphill ? 1 : 0,
        jumpPressed: slideAux.onSteepSlope ?? false,
        jumpHeld: tryingUphill,
      }),
      1 / 60,
      world
    );
    if (res.landed && slideAux.onSteepSlope) {
      steepLandEvents++;
    }
    if (slideAux.onSteepSlope) {
      sawSteepSlide = true;
      assert.equal(slider.grounded, false, 'Sliding on steep slope must not report walkable grounded');
      if (res.jumped) jumpedWhileSliding = true;
    }
    maxObservedSpeed = Math.max(maxObservedSpeed, slider.horizontalSpeed);
    if (slider.position.z > 0 && slider.grounded && !slideAux.onSteepSlope) {
      settledOnFlat = true;
    }
  }

  assert.equal(sawSteepSlide, true, 'Must enter steep-slope sliding state on 50° slope');
  assert.equal(jumpedWhileSliding, false, 'Must not allow jumping while sliding on steep slope');
  assert.equal(steepLandEvents, 1, 'Landing on steep slope should emit landed event exactly once, not spam during slide');
  assert.ok(
    maxObservedSpeed <= DEFAULT_TERRAIN_PHYSICS_CONFIG.maximumSlideSpeed + 0.05,
    `Slide speed must stay bounded <= ${DEFAULT_TERRAIN_PHYSICS_CONFIG.maximumSlideSpeed} (got ${maxObservedSpeed})`
  );
  assert.ok(slider.position.z > 0, 'Slider must slide downhill onto walkable flat basin (+Z)');
  assert.equal(settledOnFlat, true, 'Slider must cleanly settle into grounded state upon reaching walkable ground');
  assert.ok(slider.horizontalSpeed < 0.05, 'Slider must decelerate cleanly to a stop on flat ground without oscillation');
});

// -----------------------------------------------------------------------------
// D. Jumping & Landing Across Flat, Moderate, and Steep Slopes
// -----------------------------------------------------------------------------

test('Jumping lifts off cleanly without snap-cancellation even while running downhill, and lands cleanly on flat/moderate/steep surfaces', () => {
  // 1. Downhill jump test on a 24° slope (ensures groundSnapDistance does NOT cancel upward jump!)
  const tan24 = Math.tan((24 * Math.PI) / 180);
  const slopeWorld = createAnalyticalTerrainWorld({
    heightAt: (_x, z) => 6 - z * tan24,
  });

  const downhillJumper = createPlayer(0, 6, 0, Math.PI); // faces +Z (downhill)
  const djAux: PhysicsAuxState = { coyoteTimer: 0.1, jumpBufferTimer: 0 };

  // Sprint downhill for 20 frames first
  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(downhillJumper, djAux, createInput({ moveForward: 1, sprintHeld: true }), 1 / 60, slopeWorld);
  }
  const jumpStartY = downhillJumper.position.y;
  const jumpStartSurfY = slopeWorld.getSurfaceHeightAt!(downhillJumper.position.x, downhillJumper.position.z)!;
  assert.ok(Math.abs(jumpStartY - jumpStartSurfY) < 0.02);

  const jRes = stepPlayerPhysics(
    downhillJumper,
    djAux,
    createInput({ moveForward: 1, sprintHeld: true, jumpPressed: true, jumpHeld: true }),
    1 / 60,
    slopeWorld
  );
  assert.equal(jRes.jumped, true);
  assert.equal(downhillJumper.grounded, false);

  let peakClearance = 0;
  let landingCount = 0;
  for (let i = 0; i < 120; i++) {
    const res = stepPlayerPhysics(
      downhillJumper,
      djAux,
      createInput({ moveForward: 1, jumpHeld: i < 24 }),
      1 / 60,
      slopeWorld
    );
    const surf = slopeWorld.getSurfaceHeightAt!(downhillJumper.position.x, downhillJumper.position.z)!;
    peakClearance = Math.max(peakClearance, downhillJumper.position.y - surf);
    if (res.landed) landingCount++;
  }
  assert.ok(peakClearance > 1.2, `Downhill jump must achieve clear airborne height (got ${peakClearance})`);
  assert.equal(landingCount, 1, 'Downhill jump must emit landed: true once upon touchdown');
  assert.equal(downhillJumper.grounded, true);

  // 2. Repeated jump holds do not auto-bunny-hop or accumulate infinite Y velocity
  const flatWorld = createAnalyticalTerrainWorld({ heightAt: () => 6 });
  const hopper = createPlayer(0, 6, 0, 0);
  const hopAux: PhysicsAuxState = { coyoteTimer: 0.1, jumpBufferTimer: 0 };
  const firstJump = stepPlayerPhysics(hopper, hopAux, createInput({ jumpPressed: true, jumpHeld: true }), 1 / 60, flatWorld);
  assert.equal(firstJump.jumped, true);
  for (let i = 0; i < 10; i++) {
    // Even if jumpPressed is re-asserted mid-air, coyoteTimer is 0 so no mid-air double jump occurs
    const midRes = stepPlayerPhysics(hopper, hopAux, createInput({ jumpPressed: true, jumpHeld: true }), 1 / 60, flatWorld);
    assert.equal(midRes.jumped, false);
  }
});

// -----------------------------------------------------------------------------
// E. Environmental Colliders (StaticBoxCollider, Sphere, Capsule) & Prototype Landmarks
// -----------------------------------------------------------------------------

test('Terrain environmental collision prevents obstacle penetration, slides smoothly around spires/beacon, and supports generic shapes', () => {
  const scene = new THREE.Scene();
  const runtime = new TerrainWorldRuntime(scene);
  runtime.initialize();

  // Verify NW glacial escarpment exists and has steep slopes > 38 deg while spawn is flat
  const spawnSlope = classifyTerrainSlope(runtime.getTerrainSurfaceAt(0.5, 1.5), runtime.getTerrainPhysicsConfig());
  assert.equal(spawnSlope.kind, 'flat');
  assert.equal(spawnSlope.walkable, true);

  let maxNwSlope = 0;
  for (let x = -30; x <= -14; x += 0.5) {
    for (let z = -26; z <= -10; z += 0.5) {
      const s = classifyTerrainSlope(runtime.getTerrainSurfaceAt(x, z), runtime.getTerrainPhysicsConfig());
      maxNwSlope = Math.max(maxNwSlope, s.slopeDegrees);
    }
  }
  assert.ok(maxNwSlope > 42, `NW glacial ridge must provide steep terrain > 42° (measured ${maxNwSlope.toFixed(1)}°)`);

  // Walk player directly into the survey beacon at (4.5, -7.5) from (4.5, -3.5)
  const beaconStartZ = -3.5;
  const startH = runtime.getSurfaceHeightAt(4.5, beaconStartZ)!;
  const beaconTester = createPlayer(4.5, startH, beaconStartZ, 0); // yaw=0 faces -Z
  const bAux: PhysicsAuxState = { coyoteTimer: 0.1, jumpBufferTimer: 0 };

  for (let i = 0; i < 120; i++) {
    stepPlayerPhysics(beaconTester, bAux, createInput({ moveForward: 1 }), 1 / 60, runtime);
  }
  // Beacon box is [3.88..5.12] x [-8.12..-6.88]; player halfWidth=0.32 -> stops at z >= -6.88 + 0.32 = -6.56
  assert.ok(
    beaconTester.position.z >= -6.57 && beaconTester.position.z <= -6.4,
    `Player must stop flush outside beacon collider (got z=${beaconTester.position.z})`
  );

  // Diagonal slide around the beacon obstacle
  for (let i = 0; i < 90; i++) {
    stepPlayerPhysics(
      beaconTester,
      bAux,
      createInput({ moveForward: 1, moveRight: 0.65 }),
      1 / 60,
      runtime
    );
  }
  assert.ok(beaconTester.position.x > 5.3 && beaconTester.position.z < -7.5, 'Player should smoothly slide past beacon corner');

  // Test sphere and capsule collision shapes + box depenetration helper
  const spherePush = resolveCollisionShapeXZ(0.4, 6, 0, PLAYER_HALF_WIDTH, 1.75, {
    kind: 'sphere',
    x: 0,
    y: 6.5,
    z: 0,
    radius: 0.8,
  });
  assert.ok(Math.hypot(spherePush.x, spherePush.z) >= PLAYER_HALF_WIDTH + 0.8 - 1e-4);

  const capsulePush = resolveCollisionShapeXZ(0.1, 6, 0.2, PLAYER_HALF_WIDTH, 1.75, {
    kind: 'capsule',
    x: 0,
    minY: 5.5,
    maxY: 8.5,
    z: 0,
    radius: 0.75,
  });
  assert.ok(Math.hypot(capsulePush.x, capsulePush.z) >= PLAYER_HALF_WIDTH + 0.75 - 1e-4);

  const boxPush = depenetrateStaticCollidersXZ(0.1, 6, 0.1, PLAYER_HALF_WIDTH, 1.75, [
    { minX: -1, maxX: 1, minY: 5.5, maxY: 8.5, minZ: -1, maxZ: 1 },
  ]);
  assert.ok(boxPush.hitX || boxPush.hitZ);

  runtime.dispose();
});

// -----------------------------------------------------------------------------
// F. Playable Boundaries, Corner Stability & NaN Recovery
// -----------------------------------------------------------------------------

test('Playable tile boundaries clamp cleanly at edges and corners and recover safely from corrupted NaN state', () => {
  const world = createAnalyticalTerrainWorld({
    heightAt: () => 6,
    bounds: { minX: -20, maxX: 20, minZ: -20, maxZ: 20 },
  });

  // Push diagonally into NE corner (+X, -Z)
  const cornerTester = createPlayer(18, 6, -18, 0);
  const cAux: PhysicsAuxState = { coyoteTimer: 0.1, jumpBufferTimer: 0 };

  for (let i = 0; i < 120; i++) {
    stepPlayerPhysics(
      cornerTester,
      cAux,
      createInput({ moveForward: 1, moveRight: 1, sprintHeld: true }),
      1 / 60,
      world
    );
  }
  assert.equal(cornerTester.position.x, 20);
  assert.equal(cornerTester.position.z, -20);
  assert.equal(cornerTester.velocity.x, 0, 'Outward +X velocity must zero cleanly at boundary');
  assert.equal(cornerTester.velocity.z, 0, 'Outward -Z velocity must zero cleanly at boundary');

  // NaN / Infinity recovery
  const corrupted = createPlayer(Number.NaN, Number.POSITIVE_INFINITY, -1000, 0);
  corrupted.velocity.x = Number.NaN;
  const nanAux: PhysicsAuxState = { coyoteTimer: 0, jumpBufferTimer: 0 };
  stepPlayerPhysics(corrupted, nanAux, createInput(), 1 / 60, world);

  assert.ok(Number.isFinite(corrupted.position.x));
  assert.ok(Number.isFinite(corrupted.position.y));
  assert.ok(Number.isFinite(corrupted.position.z));
  assert.ok(Number.isFinite(corrupted.velocity.x));
  assert.ok(Number.isFinite(corrupted.velocity.y));
});

// -----------------------------------------------------------------------------
// G. Terrain HUD & Runtime State Separation
// -----------------------------------------------------------------------------

test('GameStateStore tracks worldRuntimeType cleanly for terrain HUD filtering while defaulting to terrain', () => {
  const store = new GameStateStore();
  assert.equal(store.getSnapshot().worldRuntimeType, 'terrain');

  store.setWorldRuntimeType('voxel');
  assert.equal(store.getSnapshot().worldRuntimeType, 'voxel');

  store.setWorldRuntimeType('terrain');
  assert.equal(store.getSnapshot().worldRuntimeType, 'terrain');
});
