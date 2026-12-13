/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as THREE from 'three';
import { AssetManager } from '../../assets/AssetManager';
import {
  createNova7AssetRegistry,
  NOVA7_RUNTIME_ASSET_MANIFEST,
} from '../../assets/AssetRegistry';
import { buildCorruptGlbBuffer } from '../../assets/TestAssetFixtures';
import {
  SAVE_SCHEMA_VERSION,
} from '../../gameplay/persistence/PersistenceTypes';
import { TerrainChunkManager } from '../terrain/chunks/TerrainChunkManager';
import { DEFAULT_TERRAIN_CHUNK_CONFIG } from '../terrain/chunks/TerrainChunkConfig';
import { TerrainWorldRuntime } from '../terrain/TerrainWorldRuntime';
import {
  getEnvironmentAssetSpec,
  getEnvironmentQualityBudget,
  NOVA7_ENVIRONMENT_ASSET_SPECS,
} from './EnvironmentAssetConfig';
import { EnvironmentAssetManager } from './EnvironmentAssetManager';
import { EnvironmentAssetRegistry } from './EnvironmentAssetRegistry';
import { validateEnvironmentAsset } from './EnvironmentAssetValidator';
import {
  isPointInExclusionZone,
  isPointInNavigationCorridor,
} from './EnvironmentBiomeConfig';
import { generateEnvironmentChunkPlacements } from './EnvironmentPlacementSystem';

function installLocalPublicGlbFetch(
  options: { failIds?: ReadonlySet<string>; corruptIds?: ReadonlySet<string> } = {}
): {
  fetchCallsByUrl: Map<string, number>;
  restore: () => void;
} {
  const prevFetch = globalThis.fetch;
  const fetchCallsByUrl = new Map<string, number>();

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    fetchCallsByUrl.set(urlStr, (fetchCallsByUrl.get(urlStr) ?? 0) + 1);

    // Check failure/corrupt injection by filename stem
    for (const badId of options.failIds ?? []) {
      if (urlStr.includes(badId)) {
        return new Response(null, { status: 404, statusText: 'Not Found' });
      }
    }
    for (const corruptId of options.corruptIds ?? []) {
      if (urlStr.includes(corruptId)) {
        const badBuf = buildCorruptGlbBuffer();
        return new Response(badBuf, {
          status: 200,
          headers: { 'content-type': 'model/gltf-binary' },
        });
      }
    }

    const cleanRel = urlStr.replace(/^https?:\/\/[^/]+/, '').replace(/^\//, '');
    const filePath = path.resolve(process.cwd(), 'public', cleanRel);
    if (!fs.existsSync(filePath)) {
      return new Response(null, { status: 404, statusText: 'Not Found' });
    }
    const buf = fs.readFileSync(filePath);
    return new Response(buf, {
      status: 200,
      headers: { 'content-type': 'model/gltf-binary' },
    });
  }) as typeof fetch;

  return {
    fetchCallsByUrl,
    restore: () => {
      globalThis.fetch = prevFetch;
    },
  };
}

// =============================================================================
// 1. Asset registry integrity & honest provenance manifest
// =============================================================================
test('1. Environment asset registry integrity and honest manifest provenance', () => {
  assert.equal(NOVA7_ENVIRONMENT_ASSET_SPECS.length, 12);

  const registry = createNova7AssetRegistry();
  const envRegistry = new EnvironmentAssetRegistry();
  assert.equal(envRegistry.getCount(), 12);

  // Verify all 4 target categories are represented
  assert.equal(envRegistry.listByCategory('natural_formation').length, 5);
  assert.equal(envRegistry.listByCategory('crystal_formation').length, 3);
  assert.equal(envRegistry.listByCategory('environmental_prop').length, 2);
  assert.equal(envRegistry.listByCategory('scifi_structure').length, 2);

  for (const spec of NOVA7_ENVIRONMENT_ASSET_SPECS) {
    const model = registry.getModel(spec.id);
    assert.ok(model, `Expected '${spec.id}' registered in AssetRegistry`);
    assert.equal(model.url, spec.glbPath);
    assert.equal(model.metadata?.source, 'procedural_glb');
    assert.equal(model.metadata?.stage, '2.0C.4.1');

    // Every bundled GLB file must exist locally on disk
    const diskPath = path.resolve(
      process.cwd(),
      'public',
      spec.glbPath.replace(/^\//, '')
    );
    assert.equal(fs.existsSync(diskPath), true, `Missing GLB on disk: ${diskPath}`);
    assert.equal(fs.statSync(diskPath).size, spec.estimatedFileBytes);

    // Manifest entry exists with honest non-placeholder status
    const manifest = NOVA7_RUNTIME_ASSET_MANIFEST.find((e) => e.assetId === spec.id);
    assert.ok(manifest, `Expected manifest entry for '${spec.id}'`);
    assert.equal(manifest.isProceduralFallback, false);
    assert.ok(manifest.rendererSource.includes('procedural_glb'));
  }
});

// =============================================================================
// 2 & 3. GLB loading, validation, and AssetManager cache reuse
// =============================================================================
test('2 & 3. All 12 bundled GLBs load cleanly through AssetManager, pass validation, and reuse cache', async () => {
  const net = installLocalPublicGlbFetch();
  const assets = new AssetManager({ qualityProfile: 'QUALITY' });
  const envMgr = new EnvironmentAssetManager(assets, {
    qualityProfile: 'QUALITY',
    enableShadows: true,
  });

  try {
    const liveInstances = [];
    // Load all 12 assets through AssetManager and validate every bundled GLB
    for (const spec of NOVA7_ENVIRONMENT_ASSET_SPECS) {
      const inst = await assets.loadModel(spec.id);
      const report = validateEnvironmentAsset(inst.scene, spec);
      assert.equal(
        report.valid,
        true,
        `Validation failed for ${spec.id}: ${report.errors.join(', ')}`
      );
      assert.equal(report.errors.length, 0);
      assert.ok(report.triangleCount > 0 && report.triangleCount <= spec.triangleBudget);
      assert.ok(report.boundsSize && report.boundsSize.x > 0 && report.boundsSize.y > 0);
      liveInstances.push(inst);
    }

    // Requesting a second load while the asset is resident must hit ModelLoader's AssetCache (single fetch!)
    const beforeStats = assets.models.getStats();
    const secondA = await assets.loadModel('env_ice_boulder_large');
    const secondB = await assets.loadModel('env_crystal_structure_large');
    const afterStats = assets.models.getStats();

    assert.equal(
      net.fetchCallsByUrl.get('/assets/environment/env_ice_boulder_large.glb'),
      1,
      'Expected single network fetch for cached GLB'
    );
    assert.equal(
      net.fetchCallsByUrl.get('/assets/environment/env_crystal_structure_large.glb'),
      1
    );
    assert.ok(afterStats.cacheHits >= beforeStats.cacheHits + 2);

    secondA.dispose();
    secondB.dispose();
    for (const inst of liveInstances) {
      inst.dispose();
    }
    assert.equal(assets.models.getStats().cachedModels, 0);
  } finally {
    envMgr.dispose();
    assets.dispose();
    net.restore();
  }
});

// =============================================================================
// 4, 5, 6, 7 & 8. Deterministic placement, terrain alignment, slope restrictions,
// biome distribution, and landmark/navigation safety
// =============================================================================
test('5, 6, 7 & 8. Deterministic placement, terrain alignment, slope rules, and biome differentiation', () => {
  const chunkMgr = new TerrainChunkManager({
    chunkConfig: DEFAULT_TERRAIN_CHUNK_CONFIG,
  });
  chunkMgr.initialize();

  try {
    // Determinism: identical seed & chunk -> bit-for-bit identical placements
    const runA = generateEnvironmentChunkPlacements({
      worldSeed: 44209,
      chunkCoord: { cx: 0, cz: 0 },
      chunkConfig: chunkMgr.config,
      qualityProfile: 'QUALITY',
      sampleSurface: (x, z) => chunkMgr.sampleSurface(x, z),
    });
    const runB = generateEnvironmentChunkPlacements({
      worldSeed: 44209,
      chunkCoord: { cx: 0, cz: 0 },
      chunkConfig: chunkMgr.config,
      qualityProfile: 'QUALITY',
      sampleSurface: (x, z) => chunkMgr.sampleSurface(x, z),
    });
    const runOtherSeed = generateEnvironmentChunkPlacements({
      worldSeed: 99991,
      chunkCoord: { cx: 0, cz: 0 },
      chunkConfig: chunkMgr.config,
      qualityProfile: 'QUALITY',
      sampleSurface: (x, z) => chunkMgr.sampleSurface(x, z),
    });

    assert.ok(runA.length >= 20, `Expected rich placements in central chunk, got ${runA.length}`);
    assert.deepEqual(runA, runB, 'Chunk placements must be 100% deterministic across reloads');
    assert.notDeepEqual(
      runA.map((r) => [r.position.x, r.position.z]),
      runOtherSeed.map((r) => [r.position.x, r.position.z])
    );

    // Terrain alignment, exclusion zones, navigation corridors, and spacing
    for (let i = 0; i < runA.length; i++) {
      const rec = runA[i];
      const spec = getEnvironmentAssetSpec(rec.assetId)!;
      const surface = chunkMgr.sampleSurface(rec.position.x, rec.position.z);
      assert.ok(surface.inBounds && surface.height !== null);
      const expectedY = surface.height - spec.placement.groundSinkMeters * rec.scale;
      assert.ok(
        Math.abs(rec.position.y - expectedY) < 1e-4,
        `Asset ${rec.id} not aligned to terrain height`
      );
      assert.ok(
        rec.slopeY >= spec.placement.minSlopeY && rec.slopeY <= spec.placement.maxSlopeY,
        `Asset ${rec.id} violated slope bounds`
      );
      assert.equal(
        isPointInExclusionZone(rec.position.x, rec.position.z, 0),
        false,
        `Asset ${rec.id} violated landmark exclusion zone`
      );
      assert.equal(
        isPointInNavigationCorridor(rec.position.x, rec.position.z, 0),
        false,
        `Asset ${rec.id} blocked a primary navigation corridor`
      );
      // Decorative assets stay non-blocking; only box-configured structures emit colliders
      if (spec.collision.mode === 'none') {
        assert.equal(rec.collider, null);
      } else {
        assert.ok(rec.collider !== null);
      }
    }

    // Slope restriction test: very steep terrain (slopeY = 0.65) must reject structures/props requiring >= 0.84
    const steepPlacements = generateEnvironmentChunkPlacements({
      worldSeed: 44209,
      chunkCoord: { cx: 0, cz: 0 },
      chunkConfig: chunkMgr.config,
      qualityProfile: 'QUALITY',
      forceBiomeId: 'signal_ridge',
      exclusionZones: [],
      navigationCorridors: [],
      sampleSurface: () => ({
        inBounds: true,
        height: 10.0,
        normal: { x: 0.76, y: 0.65, z: 0 },
        slopeY: 0.65,
      }),
    });
    assert.ok(steepPlacements.length > 0, 'Cliff formations should still place on steep slopes');
    for (const rec of steepPlacements) {
      assert.notEqual(rec.assetId, 'env_outpost_module_segment');
      assert.notEqual(rec.assetId, 'env_research_container');
      assert.notEqual(rec.assetId, 'env_comm_antenna_wreckage');
    }

    // Biome distribution differentiation: Crystal Fields vs Frozen Valley vs Signal Ridge
    const flatSample = () => ({
      inBounds: true,
      height: 6.5,
      normal: { x: 0, y: 1, z: 0 },
      slopeY: 1.0,
    });
    const crystalBiome = generateEnvironmentChunkPlacements({
      worldSeed: 12345,
      chunkCoord: { cx: 2, cz: 0 },
      chunkConfig: chunkMgr.config,
      qualityProfile: 'QUALITY',
      forceBiomeId: 'crystal_fields',
      exclusionZones: [],
      navigationCorridors: [],
      sampleSurface: flatSample,
    });
    const signalBiome = generateEnvironmentChunkPlacements({
      worldSeed: 12345,
      chunkCoord: { cx: 2, cz: 0 },
      chunkConfig: chunkMgr.config,
      qualityProfile: 'QUALITY',
      forceBiomeId: 'signal_ridge',
      exclusionZones: [],
      navigationCorridors: [],
      sampleSurface: flatSample,
    });
    const crystalCountInCrystalBiome = crystalBiome.filter((r) =>
      r.assetId.startsWith('env_crystal_')
    ).length;
    const crystalCountInSignalBiome = signalBiome.filter((r) =>
      r.assetId.startsWith('env_crystal_')
    ).length;
    const industrialCountInSignalBiome = signalBiome.filter(
      (r) =>
        r.assetId === 'env_comm_antenna_wreckage' ||
        r.assetId === 'env_research_container' ||
        r.assetId === 'env_utility_module_small' ||
        r.assetId === 'env_outpost_module_segment'
    ).length;

    assert.ok(
      crystalCountInCrystalBiome > crystalCountInSignalBiome,
      'Crystal Fields must have significantly more crystal formations than Signal Ridge'
    );
    assert.ok(
      industrialCountInSignalBiome > 0,
      'Signal Ridge must include industrial/antenna equipment'
    );
  } finally {
    chunkMgr.dispose();
  }
});

// =============================================================================
// 4, 9 & 10. Quality profiles, InstancedMesh batching, culling, and disposal
// =============================================================================
test('4, 9 & 10. Quality profile scaling, InstancedMesh batching, distance culling, and clean disposal', async () => {
  const net = installLocalPublicGlbFetch();
  const scene = new THREE.Scene();
  const assets = new AssetManager({ qualityProfile: 'QUALITY' });
  const runtime = new TerrainWorldRuntime(scene, {
    enableShadows: true,
    assetManager: assets,
    qualityProfile: 'QUALITY',
  });

  try {
    runtime.initialize();
    const envMgr = runtime.getEnvironmentAssetManager();
    assert.ok(envMgr, 'TerrainWorldRuntime should mount EnvironmentAssetManager');

    envMgr.update(0.016, { x: 0, y: 6, z: 0 });
    await envMgr.waitForPendingLoads();
    envMgr.update(0.016, { x: 0, y: 6, z: 0 });

    const diagQuality = envMgr.getDiagnostics();
    assert.ok(diagQuality.activeChunkCount > 0);
    assert.ok(diagQuality.totalInstances > 0);
    assert.ok(diagQuality.instancedBatchCount > 0, 'Static assets must use InstancedMesh batches');
    assert.equal(diagQuality.failedAssetCount, 0);
    assert.equal(diagQuality.fallbackInstanceCount, 0);
    assert.ok(diagQuality.visibleInstances > 0);
    assert.ok(diagQuality.estimatedTextureMemoryBytes > 0, 'QUALITY profile enables procedural detail maps');

    // Switch to BALANCED -> fewer instances than QUALITY
    runtime.setEnvironmentQualityProfile('BALANCED');
    await envMgr.waitForPendingLoads();
    envMgr.update(0.016, { x: 0, y: 6, z: 0 });
    const diagBalanced = envMgr.getDiagnostics();
    assert.equal(diagBalanced.qualityProfile, 'BALANCED');
    assert.ok(
      diagBalanced.totalInstances <= diagQuality.totalInstances,
      `Expected BALANCED (${diagBalanced.totalInstances}) <= QUALITY (${diagQuality.totalInstances})`
    );

    // Switch to MOBILE -> reduced density, detail maps disabled, shadows disabled
    runtime.setEnvironmentQualityProfile('MOBILE');
    await envMgr.waitForPendingLoads();
    envMgr.update(0.016, { x: 0, y: 6, z: 0 });
    const diagMobile = envMgr.getDiagnostics();
    assert.equal(diagMobile.qualityProfile, 'MOBILE');
    assert.ok(
      diagMobile.totalInstances < diagBalanced.totalInstances,
      `Expected MOBILE (${diagMobile.totalInstances}) < BALANCED (${diagBalanced.totalInstances})`
    );
    assert.equal(diagMobile.estimatedTextureMemoryBytes, 0, 'MOBILE disables procedural detail maps');
    assert.equal(getEnvironmentQualityBudget('MOBILE').simplifyTransparency, true);

    // Distance culling check: moving far away from loaded chunk centers culls distant batches
    envMgr.update(0.016, { x: 1800, y: 6, z: 1800 });
    const diagCulled = envMgr.getDiagnostics();
    assert.ok(
      diagCulled.culledInstances > 0,
      'Expected distant environment batches/props to be distance-culled'
    );

    // Clean disposal
    runtime.dispose();
    assert.equal(envMgr.isDisposed(), true);
    assert.equal(envMgr.getDiagnostics().activeChunkCount, 0);
    assert.equal(envMgr.getDiagnostics().totalInstances, 0);
  } finally {
    if (!runtime.isDisposed) runtime.dispose();
    assets.dispose();
    net.restore();
  }
});

// =============================================================================
// 11. Graceful fallback for missing / corrupt environment GLB assets
// =============================================================================
test('11. Missing and corrupt environment GLB assets fall back gracefully without crashing', async () => {
  const net = installLocalPublicGlbFetch({
    failIds: new Set(['env_ice_boulder_large']),
    corruptIds: new Set(['env_crystal_cluster_small']),
  });
  const assets = new AssetManager({ qualityProfile: 'BALANCED' });
  const envMgr = new EnvironmentAssetManager(assets, {
    qualityProfile: 'BALANCED',
  });

  try {
    const missingTemplate = await envMgr.loadAssetTemplate('env_ice_boulder_large');
    const corruptTemplate = await envMgr.loadAssetTemplate('env_crystal_cluster_small');
    const validTemplate = await envMgr.loadAssetTemplate('env_weathered_rock_medium');

    assert.equal(missingTemplate.usingFallback, true);
    assert.ok(missingTemplate.primitives.length > 0);
    assert.ok(missingTemplate.lastError !== null);

    assert.equal(corruptTemplate.usingFallback, true);
    assert.ok(corruptTemplate.primitives.length > 0);

    assert.equal(validTemplate.usingFallback, false);
    assert.equal(validTemplate.lastError, null);

    const diag = envMgr.getDiagnostics();
    assert.equal(diag.failedAssetCount, 2);
    assert.equal(diag.loadedAssetCount, 1);
  } finally {
    envMgr.dispose();
    assets.dispose();
    net.restore();
  }
});

// =============================================================================
// 12. SaveGameV8 schema compatibility check
// =============================================================================
test('12. SaveGameV8 schema version remains unchanged at 8', () => {
  assert.equal(SAVE_SCHEMA_VERSION, 8);
});
