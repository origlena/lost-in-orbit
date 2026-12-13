/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import * as THREE from 'three';
import { VoxelWorldAdapter, VoxelWorldBacking } from '../legacy/VoxelWorldAdapter';
import { VoxelBlockType } from '../VoxelTypes';
import { WorldRuntimeManager } from './WorldRuntimeManager';
import {
  DEFAULT_WORLD_RUNTIME_CONFIG,
  IWorldRuntime,
  WorldBounds,
  WorldObject,
} from './WorldRuntimeTypes';

function createMockVoxelBacking(): {
  backing: VoxelWorldBacking;
  calls: {
    preload: Array<{ x: number; z: number }>;
    updates: number[];
    disposedScenes: THREE.Scene[];
  };
} {
  const worldGroup = new THREE.Group();
  const calls = {
    preload: [] as Array<{ x: number; z: number }>,
    updates: [] as number[],
    disposedScenes: [] as THREE.Scene[],
  };

  const backing: VoxelWorldBacking = {
    worldGroup,
    generator: {
      sampleColumn: (wx, wz) => ({
        surfaceY: 8,
        surfaceBlock: VoxelBlockType.BASALT,
        subsurfaceBlock: VoxelBlockType.BASALT,
        biomeTint: 0.4,
        regionId: wx > 10 ? 'basalt_highlands' : 'landing_basin',
        detailNoise: 0,
        craterFactor: 0,
        crystalHeight: 0,
        dustFactor: 0,
        crystalAffinity: 0,
      }),
    },
    streamer: {
      preloadAround: (worldX, worldZ) => {
        calls.preload.push({ x: worldX, z: worldZ });
        return [`${Math.floor(worldX / 16)},${Math.floor(worldZ / 16)}`];
      },
      isChunkLoaded: () => true,
    },
    getSurfaceY: () => 8,
    getBlock: (_wx, wy) =>
      wy === 7 ? VoxelBlockType.CRYSTAL_ORE : VoxelBlockType.REGOLITH,
    isSolidAt: (_bx, by) => by < 8,
    getStaticColliders: () => [
      { minX: -2, minY: 8, minZ: -2, maxX: 0, maxY: 10, maxZ: 0 },
    ],
    getPlayableBounds: (): WorldBounds => ({
      minX: -128,
      maxX: 128,
      minZ: -128,
      maxZ: 128,
    }),
    getMinSafeY: () => 4,
    getRecoveryPosition: (x, z) => ({ x, y: 10, z }),
    raycastTarget: () => ({
      voxelPos: { x: 3, y: 7, z: 4 },
      chunkCoord: { x: 0, z: 0 },
      placePos: { x: 3, y: 8, z: 4 },
      placeChunkCoord: { x: 0, z: 0 },
      normal: { x: 0, y: 1, z: 0 },
      blockType: VoxelBlockType.CRYSTAL_ORE,
      distance: 2.5,
      isProtected: false,
    }),
    raycastTerrainDistance: (_origin, _dir, maxDistance) => Math.min(4.2, maxDistance),
    update: (dt) => {
      calls.updates.push(dt);
    },
    dispose: (scene) => {
      calls.disposedScenes.push(scene);
    },
  };

  return { backing, calls };
}

function createFakeTerrainRuntime(options: {
  throwOnInit?: boolean;
  onDispose?: () => void;
} = {}): IWorldRuntime {
  let disposed = false;
  return {
    runtimeType: 'terrain',
    get isDisposed() {
      return disposed;
    },
    initialize() {
      if (options.throwOnInit) {
        throw new Error('Terrain shader failed to compile');
      }
    },
    loadZone() {},
    unloadZone() {},
    getSurfaceAt: (x, z) => ({
      x,
      z,
      height: 12,
      normal: { x: 0, y: 1, z: 0 },
      surfaceType: 'regolith',
      isWalkable: true,
    }),
    raycast: () => null,
    raycastDistance: (_o, _d, max) => max,
    getStaticColliders: () => [],
    isSolidAt: () => false,
    getPlayableBounds: () => ({ minX: -200, maxX: 200, minZ: -200, maxZ: 200 }),
    getMinSafeY: () => 0,
    getRecoveryPosition: (x, z) => ({ x, y: 13, z }),
    addWorldObject() {},
    removeWorldObject: () => false,
    getWorldObjects: () => [],
    update() {},
    dispose() {
      disposed = true;
      options.onDispose?.();
    },
  };
}

test('DEFAULT_WORLD_RUNTIME_CONFIG defaults strictly to continuous non-voxel terrain runtime', () => {
  assert.equal(DEFAULT_WORLD_RUNTIME_CONFIG.activeRuntime, 'terrain');
  assert.equal(DEFAULT_WORLD_RUNTIME_CONFIG.enableTerrainPrototype, true);
  assert.equal(DEFAULT_WORLD_RUNTIME_CONFIG.enableLegacyVoxelFallback, true);
});

test('VoxelWorldAdapter delegates surface, raycast, colliders, world objects, update, and disposal cleanly', () => {
  const scene = new THREE.Scene();
  const { backing, calls } = createMockVoxelBacking();
  const adapter = new VoxelWorldAdapter(backing, scene);

  assert.equal(adapter.runtimeType, 'voxel');
  assert.equal(adapter.isDisposed, false);

  adapter.loadZone('landing_zone', { x: 12.2, y: 8, z: -4.6 });
  assert.deepEqual(adapter.getLoadedZones(), ['landing_zone']);
  assert.equal(calls.preload.length, 1);

  const sample = adapter.getSurfaceAt(15.4, 2.8);
  assert.ok(sample);
  assert.equal(sample.height, 8);
  assert.equal(sample.surfaceType, 'crystal');
  assert.equal(sample.regionId, 'basalt_highlands');
  assert.equal(sample.legacyBlockType, VoxelBlockType.CRYSTAL_ORE);

  const hit = adapter.raycast(
    { x: 0, y: 8, z: 0 },
    { x: 1, y: 0, z: 0 },
    { maxDistance: 6 }
  );
  assert.ok(hit);
  assert.equal(hit.kind, 'voxel');
  assert.equal(hit.surfaceType, 'crystal');
  assert.equal(hit.distance, 2.5);
  assert.equal(hit.voxelHit?.voxelPos.x, 3);

  assert.equal(
    adapter.raycastDistance({ x: 0, y: 8, z: 0 }, { x: 0, y: 0, z: 1 }, 10),
    4.2
  );

  const propMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial()
  );
  const prop: WorldObject = {
    id: 'test-beacon',
    kind: 'prop',
    object3D: propMesh,
    colliders: [{ minX: 4, minY: 8, minZ: 4, maxX: 5, maxY: 10, maxZ: 5 }],
  };
  adapter.addWorldObject(prop);
  assert.equal(adapter.getWorldObjects().length, 1);
  assert.equal(backing.worldGroup.children.includes(propMesh), true);
  assert.equal(adapter.getStaticColliders().length, 2);

  assert.equal(adapter.removeWorldObject('test-beacon'), true);
  assert.equal(adapter.removeWorldObject('test-beacon'), false);
  assert.equal(backing.worldGroup.children.includes(propMesh), false);
  assert.equal(adapter.getStaticColliders().length, 1);

  adapter.update(0.016);
  assert.deepEqual(calls.updates, [0.016]);

  adapter.unloadZone('landing_zone');
  assert.deepEqual(adapter.getLoadedZones(), []);

  adapter.dispose();
  adapter.dispose(); // idempotent
  assert.equal(adapter.isDisposed, true);
  assert.equal(calls.disposedScenes.length, 1);
  assert.equal(calls.disposedScenes[0], scene);
});

test('WorldRuntimeManager falls back to voxel when terrain prototype is disabled or throws on init', () => {
  const scene = new THREE.Scene();
  const originalWarn = console.warn;
  console.warn = () => {};

  try {
    // Case 1: terrain requested when enableTerrainPrototype=false -> fallback to voxel
    const fallbacks1: string[] = [];
    const { backing: b1 } = createMockVoxelBacking();
    const mgrDisabled = new WorldRuntimeManager({
      config: { activeRuntime: 'terrain', enableTerrainPrototype: false },
      onFallback: (r) => fallbacks1.push(r),
    });
    mgrDisabled.registerRuntimeFactory('voxel', () => new VoxelWorldAdapter(b1, scene));
    mgrDisabled.registerRuntimeFactory('terrain', () => createFakeTerrainRuntime());

    const active1 = mgrDisabled.activateConfiguredRuntime();
    assert.equal(active1.runtimeType, 'voxel');
    assert.equal(fallbacks1.length, 1);
    assert.ok(mgrDisabled.getLastFallbackReason()?.includes('enableTerrainPrototype=false'));
    mgrDisabled.dispose();

    // Case 2: terrain enabled but throws during initialize -> cleans up partial instance & falls back to voxel
    let failedDisposed = false;
    const fallbacks2: string[] = [];
    const { backing: b2 } = createMockVoxelBacking();
    const mgrThrow = new WorldRuntimeManager({
      config: { activeRuntime: 'terrain', enableTerrainPrototype: true },
      onFallback: (r) => fallbacks2.push(r),
    });
    mgrThrow.registerRuntimeFactory('voxel', () => new VoxelWorldAdapter(b2, scene));
    mgrThrow.registerRuntimeFactory('terrain', () =>
      createFakeTerrainRuntime({
        throwOnInit: true,
        onDispose: () => {
          failedDisposed = true;
        },
      })
    );

    const active2 = mgrThrow.activateConfiguredRuntime();
    assert.equal(active2.runtimeType, 'voxel');
    assert.equal(failedDisposed, true);
    assert.equal(fallbacks2.length, 1);
    assert.ok(mgrThrow.getLastFallbackReason()?.includes('Terrain shader failed'));
    mgrThrow.dispose();
  } finally {
    console.warn = originalWarn;
  }
});

test('WorldRuntimeManager ensures single active runtime and disposes old runtime when switching', () => {
  const scene = new THREE.Scene();
  const { backing, calls } = createMockVoxelBacking();
  let terrainDisposed = false;

  const manager = new WorldRuntimeManager({
    config: { activeRuntime: 'voxel', enableTerrainPrototype: true },
  });
  manager.registerRuntimeFactory('voxel', () => new VoxelWorldAdapter(backing, scene));
  manager.registerRuntimeFactory('terrain', () =>
    createFakeTerrainRuntime({
      onDispose: () => {
        terrainDisposed = true;
      },
    })
  );

  const first = manager.activateConfiguredRuntime();
  assert.equal(first.runtimeType, 'voxel');
  assert.equal(calls.disposedScenes.length, 0);

  const second = manager.switchRuntime('terrain');
  assert.equal(second.runtimeType, 'terrain');
  assert.equal(first.isDisposed, true);
  assert.equal(calls.disposedScenes.length, 1);
  assert.equal(terrainDisposed, false);

  manager.dispose();
  assert.equal(terrainDisposed, true);
  assert.equal(manager.getActiveRuntime(), null);
});
