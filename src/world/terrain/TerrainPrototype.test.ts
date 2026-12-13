/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import * as THREE from 'three';
import { InputSnapshot, PlayerState } from '../../engine/types';
import { PhysicsAuxState, stepPlayerPhysics } from '../../player/VoxelPhysics';
import { VoxelWorldAdapter, VoxelWorldBacking } from '../legacy/VoxelWorldAdapter';
import { VoxelBlockType } from '../VoxelTypes';
import { WorldRuntimeManager } from '../runtime/WorldRuntimeManager';
import { DEFAULT_WORLD_RUNTIME_CONFIG } from '../runtime/WorldRuntimeTypes';
import {
  generateTerrainHeightfield,
  sampleTerrainSurface,
} from './TerrainGenerator';
import { buildTerrainGeometry } from './TerrainGeometryBuilder';
import { TerrainWorldRuntime } from './TerrainWorldRuntime';

function createEmptyInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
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

function createTestPlayer(x: number, y: number, z: number): PlayerState {
  return {
    id: 'test-player',
    position: { x, y, z },
    velocity: { x: 0, y: 0, z: 0 },
    yaw: 0,
    pitch: 0,
    bodyYaw: 0,
    grounded: true,
    isMoving: false,
    horizontalSpeed: 0,
  };
}

test('Deterministic terrain generation respects seed and configured height limits', () => {
  const a1 = generateTerrainHeightfield({ seed: 44209, resolution: 32 });
  const a2 = generateTerrainHeightfield({ seed: 44209, resolution: 32 });
  const b = generateTerrainHeightfield({ seed: 99103, resolution: 32 });

  assert.equal(a1.heights.length, 33 * 33);
  assert.deepEqual(Array.from(a1.heights), Array.from(a2.heights));

  let diffCount = 0;
  for (let i = 0; i < a1.heights.length; i++) {
    if (Math.abs(a1.heights[i] - b.heights[i]) > 1e-4) {
      diffCount++;
    }
    const minLimit = a1.config.baseHeight - a1.config.heightScale - 1e-5;
    const maxLimit = a1.config.baseHeight + a1.config.heightScale + 1e-5;
    assert.ok(a1.heights[i] >= minLimit && a1.heights[i] <= maxLimit);
  }
  assert.ok(diffCount > 50, 'Different seeds must produce different terrain heights');

  // Spawn basin near (0.5, 1.5) should remain close to baseHeight
  const spawnSample = sampleTerrainSurface(a1, a1.config.spawnX, a1.config.spawnZ);
  assert.equal(spawnSample.inBounds, true);
  assert.ok(spawnSample.height !== null);
  assert.ok(Math.abs(spawnSample.height - a1.config.baseHeight) < 0.25);
});

test('Indexed terrain BufferGeometry has valid positions, normals, UVs, bounds, and consistent CCW winding', () => {
  const field = generateTerrainHeightfield({ seed: 44209, resolution: 24 });
  const geo = buildTerrainGeometry(field);

  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const color = geo.getAttribute('color') as THREE.BufferAttribute;
  const index = geo.getIndex();

  assert.ok(pos && norm && uv && color && index);
  assert.equal(pos.count, 25 * 25);
  assert.equal(index.count, 24 * 24 * 6);

  for (let i = 0; i < pos.count; i++) {
    assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);
    assert.ok(Number.isFinite(nx) && Number.isFinite(ny) && Number.isFinite(nz));
    assert.ok(ny > 0, 'Vertex normals must point upward (+Y)');
    const nLen = Math.hypot(nx, ny, nz);
    assert.ok(Math.abs(nLen - 1) < 1e-3);
    assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1);
    assert.ok(uv.getY(i) >= 0 && uv.getY(i) <= 1);
  }

  // Check every indexed triangle for non-degeneracy and upward (+Y) CCW winding
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const pC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const triNorm = new THREE.Vector3();

  for (let t = 0; t < index.count; t += 3) {
    const ia = index.getX(t);
    const ib = index.getX(t + 1);
    const ic = index.getX(t + 2);
    pA.fromBufferAttribute(pos, ia);
    pB.fromBufferAttribute(pos, ib);
    pC.fromBufferAttribute(pos, ic);

    e1.subVectors(pB, pA);
    e2.subVectors(pC, pA);
    triNorm.crossVectors(e1, e2);
    assert.ok(triNorm.length() > 1e-4, 'Triangle must not be degenerate');
    assert.ok(triNorm.y > 0, 'Triangle winding must produce +Y upward normal');
  }

  assert.ok(geo.boundingBox);
  assert.ok(geo.boundingSphere);
  assert.ok(geo.boundingSphere.radius > 0);
  geo.dispose();
});

test('Surface sampling handles center, edges, out-of-bounds, and matches exact triangle geometry', () => {
  const field = generateTerrainHeightfield({
    seed: 44209,
    width: 64,
    depth: 64,
    resolution: 32,
  });

  const center = sampleTerrainSurface(field, 0, 0);
  assert.equal(center.inBounds, true);
  assert.ok(center.height !== null && Number.isFinite(center.height));
  assert.ok(Math.abs(Math.hypot(center.normal.x, center.normal.y, center.normal.z) - 1) < 1e-5);
  assert.ok(center.normal.y > 0);

  // Edge samples (inclusive bounds)
  const edges = [
    sampleTerrainSurface(field, field.minX, field.minZ),
    sampleTerrainSurface(field, field.maxX, field.minZ),
    sampleTerrainSurface(field, field.minX, field.maxZ),
    sampleTerrainSurface(field, field.maxX, field.maxZ),
  ];
  for (const edge of edges) {
    assert.equal(edge.inBounds, true);
    assert.ok(edge.height !== null && Number.isFinite(edge.height));
  }

  // Out-of-bounds samples return safe null result
  const oob1 = sampleTerrainSurface(field, field.minX - 0.5, 0);
  const oob2 = sampleTerrainSurface(field, 0, field.maxZ + 1);
  const oob3 = sampleTerrainSurface(field, NaN, 0);
  assert.equal(oob1.inBounds, false);
  assert.equal(oob1.height, null);
  assert.equal(oob2.inBounds, false);
  assert.equal(oob2.height, null);
  assert.equal(oob3.inBounds, false);
  assert.equal(oob3.height, null);

  // Verify sampled height matches BufferGeometry triangle planes at interior points
  const geo = buildTerrainGeometry(field);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
  const raycaster = new THREE.Raycaster();
  const testCoords: Array<[number, number]> = [
    [0.5, 1.5],
    [-11.37, 7.81],
    [18.24, -14.62],
    [5.12, -21.05],
  ];
  for (const [tx, tz] of testCoords) {
    const sample = sampleTerrainSurface(field, tx, tz);
    raycaster.set(new THREE.Vector3(tx, 50, tz), new THREE.Vector3(0, -1, 0));
    const hits = raycaster.intersectObject(mesh, false);
    assert.ok(hits.length >= 1);
    assert.ok(sample.height !== null);
    assert.ok(
      Math.abs(hits[0].point.y - sample.height) < 1e-4,
      `Sample height ${sample.height} must agree with mesh height ${hits[0].point.y}`
    );
  }
  geo.dispose();
  (mesh.material as THREE.Material).dispose();
});

test('TerrainWorldRuntime exposes IWorldRuntime contract, preserves geometry on update, disposes resources, and respects feature flags', () => {
  const scene = new THREE.Scene();
  const runtime = new TerrainWorldRuntime(scene, {
    terrainConfig: { resolution: 24, width: 64, depth: 64 },
  });
  runtime.initialize();

  const bounds = runtime.getPlayableBounds();
  // 3x3 grid of 64x64 chunks spans [-96, 96] with 2m border safety margin
  assert.equal(bounds.minX, -94);
  assert.equal(bounds.maxX, 94);

  const s = runtime.getSurfaceAt(0.5, 1.5);
  assert.ok(s);
  assert.equal(s.surfaceType, 'ice');
  assert.equal(s.isWalkable, true);
  assert.equal(runtime.getSurfaceAt(100, 0), null);

  const mesh = scene.getObjectByName('nova7_terrain_mesh') as THREE.Mesh | undefined;
  assert.ok(mesh);
  const initialGeo = mesh.geometry;
  let geoDisposed = false;
  const origGeoDispose = initialGeo.dispose.bind(initialGeo);
  initialGeo.dispose = () => {
    geoDisposed = true;
    origGeoDispose();
  };

  // Update must NOT regenerate unchanged geometry
  runtime.update(0.016);
  assert.strictEqual(mesh.geometry, initialGeo);

  // Dispose must clean up scene node and GPU geometry
  runtime.dispose();
  runtime.dispose();
  assert.equal(runtime.isDisposed, true);
  assert.equal(geoDisposed, true);
  assert.equal(scene.getObjectByName('nova7_terrain_mesh'), undefined);

  // Feature flag check: default remains voxel, opt-in flag selects terrain
  const mockVoxelWorld = {
    worldGroup: new THREE.Group(),
    generator: {
      sampleColumn: () => ({
        regionId: 'landing_basin' as const,
        surfaceY: 6,
        dustFactor: 0,
        crystalAffinity: 0,
      }),
    },
    streamer: { preloadAround: () => [], isChunkLoaded: () => true },
    getSurfaceY: () => 6,
    getBlock: () => VoxelBlockType.REGOLITH,
    isSolidAt: () => false,
    getStaticColliders: () => [],
    getPlayableBounds: () => ({ minX: -64, maxX: 64, minZ: -64, maxZ: 64 }),
    getMinSafeY: () => 0,
    getRecoveryPosition: (x: number, z: number) => ({ x, y: 8, z }),
    raycastTarget: () => null,
    raycastTerrainDistance: (_o: THREE.Vector3, _d: THREE.Vector3, max: number) => max,
    update: () => {},
    dispose: () => {},
  } satisfies VoxelWorldBacking;

  const defaultMgr = new WorldRuntimeManager({
    config: DEFAULT_WORLD_RUNTIME_CONFIG,
  });
  defaultMgr.registerRuntimeFactory('voxel', () => new VoxelWorldAdapter(mockVoxelWorld, scene));
  defaultMgr.registerRuntimeFactory('terrain', () => new TerrainWorldRuntime(scene));
  assert.equal(defaultMgr.activateConfiguredRuntime().runtimeType, 'terrain');
  defaultMgr.dispose();

  const legacyMgr = new WorldRuntimeManager({
    config: { activeRuntime: 'voxel', enableTerrainPrototype: false },
  });
  legacyMgr.registerRuntimeFactory('voxel', () => new VoxelWorldAdapter(mockVoxelWorld, scene));
  legacyMgr.registerRuntimeFactory('terrain', () => new TerrainWorldRuntime(scene));
  assert.equal(legacyMgr.activateConfiguredRuntime().runtimeType, 'voxel');
  legacyMgr.dispose();
});

test('Player physics stands, climbs, descends slopes smoothly, and jumps cleanly on TerrainWorldRuntime', () => {
  const scene = new THREE.Scene();
  const runtime = new TerrainWorldRuntime(scene, {
    terrainConfig: {
      seed: 44209,
      width: 96,
      depth: 96,
      resolution: 48,
      heightScale: 6,
    },
  });
  runtime.initialize();

  const spawnH = runtime.getSurfaceHeightAt(0.5, 1.5)!;
  const player = createTestPlayer(0.5, spawnH, 1.5);
  const aux: PhysicsAuxState = { coyoteTimer: 0, jumpBufferTimer: 0 };

  // 1. Standing still stays grounded at terrain height (no sinking or falling through)
  for (let i = 0; i < 30; i++) {
    stepPlayerPhysics(player, aux, createEmptyInput(), 1 / 60, runtime);
  }
  assert.equal(player.grounded, true);
  assert.ok(Math.abs(player.position.y - spawnH) < 1e-4);

  // 2. Walk across terrain slopes (towards -Z / +X across rolling terrain)
  let prevGroundedFrames = 0;
  for (let i = 0; i < 180; i++) {
    stepPlayerPhysics(
      player,
      aux,
      createEmptyInput({ moveForward: 1, moveRight: 0.35 }),
      1 / 60,
      runtime
    );
    const expectedH = runtime.getSurfaceHeightAt(player.position.x, player.position.z)!;
    assert.ok(
      player.position.y >= expectedH - 1e-4,
      'Player must never sink below terrain'
    );
    if (player.grounded) prevGroundedFrames++;
  }
  assert.ok(prevGroundedFrames > 165, 'Walking across smooth slopes must stay stably grounded');

  // 3. Jump lifts off terrain cleanly and lands back onto exact surface height
  const preJumpY = player.position.y;
  const jumpRes = stepPlayerPhysics(
    player,
    aux,
    createEmptyInput({ jumpPressed: true, jumpHeld: true }),
    1 / 60,
    runtime
  );
  assert.equal(jumpRes.jumped, true);
  assert.equal(player.grounded, false);

  let maxJumpY = player.position.y;
  let landed = false;
  for (let i = 0; i < 120; i++) {
    const res = stepPlayerPhysics(
      player,
      aux,
      createEmptyInput({ jumpHeld: i < 20 }),
      1 / 60,
      runtime
    );
    maxJumpY = Math.max(maxJumpY, player.position.y);
    if (res.landed) {
      landed = true;
      break;
    }
  }
  assert.ok(maxJumpY > preJumpY + 1.0, 'Jump must achieve clear vertical height');
  assert.equal(landed, true, 'Player must land back on terrain');

  runtime.dispose();
});
