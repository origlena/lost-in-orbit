/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';

import { AssetManager } from '../../assets/AssetManager';
import {
  createNova7AssetRegistry,
  NOVA7_RUNTIME_ASSET_MANIFEST,
} from '../../assets/AssetRegistry';
import {
  buildCorruptGlbBuffer,
  buildPipelineProbeGlb,
} from '../../assets/TestAssetFixtures';
import {
  ALL_SPECIES_IDS,
  CREATURE_REGISTRY,
  getCreatureDefinition,
} from './CreatureRegistry';
import {
  CreatureInstance,
  CreatureState,
  LocomotionType,
  SpeciesId,
} from './CreatureTypes';
import {
  CREATURE_ASSET_IDS,
  CREATURE_VISUAL_SPECS,
  getCreatureVisualSpec,
} from './CreatureVisualConfig';
import { validateCreatureRig } from './CreatureRigValidator';
import { CreatureAnimationStateMachine } from './CreatureAnimationState';
import { CreatureManager } from './CreatureManager';
import { CreatureSpawnSystem } from './CreatureSpawnSystem';
import { CreatureRenderer } from '../../world/creatures/CreatureRenderer';
import { ResearchDatabase } from '../research/ResearchDatabase';
import { ResearchScanner } from '../research/ResearchScanner';
import { createDefaultResearchState } from '../research/ResearchTypes';
import { SAVE_SCHEMA_VERSION } from '../persistence/PersistenceTypes';

/**
 * Deterministic Node-side fetch adapter that serves bundled `/assets/...` files
 * directly from `public/` so GLB loading runs through the real AssetManager +
 * ModelLoader + GLTFLoader pipeline in unit tests.
 */
function createPublicAssetFetch(
  overrides: Record<string, () => Promise<Response>> = {}
): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (overrides[url]) {
      return overrides[url]();
    }
    const cleanRel = url.replace(/^\/+/, '');
    const filePath = path.resolve(process.cwd(), 'public', cleanRel);
    if (!fs.existsSync(filePath)) {
      return new Response('Not Found', { status: 404, statusText: 'Not Found' });
    }
    const data = fs.readFileSync(filePath);
    const arrayBuffer = data.buffer.slice(
      data.byteOffset,
      data.byteOffset + data.byteLength
    );
    return new Response(arrayBuffer, {
      status: 200,
      headers: { 'Content-Type': 'model/gltf-binary' },
    });
  }) as typeof fetch;
}

// ============================================================================
// A, B, C, D: Asset Registration, Loading, Hierarchy, Skeleton, Clips & Mapping
// ============================================================================

test('A & D: All 8 creature GLB assets are registered in AssetRegistry and manifest with exact mappings', () => {
  const registry = createNova7AssetRegistry();
  assert.equal(ALL_SPECIES_IDS.length, 8);

  for (const speciesId of ALL_SPECIES_IDS) {
    const spec = getCreatureVisualSpec(speciesId);
    const assetId = CREATURE_ASSET_IDS[speciesId];
    assert.equal(spec.assetId, assetId);
    assert.equal(assetId, `creature_${speciesId}`);

    const modelEntry = registry.getModel(assetId);
    assert.ok(modelEntry, `Model '${assetId}' must be registered in createNova7AssetRegistry()`);
    assert.equal(modelEntry.category, 'creature');
    assert.equal(modelEntry.url, `/assets/creatures/${assetId}.glb`);

    const manifestEntry = NOVA7_RUNTIME_ASSET_MANIFEST.find((m) => m.assetId === assetId);
    assert.ok(manifestEntry, `Manifest entry for '${assetId}' must exist`);
    assert.equal(manifestEntry.isProceduralFallback, false);

    // Physical GLB exists on disk under public/assets/creatures/
    const absPath = path.resolve(process.cwd(), 'public', spec.url.replace(/^\/+/, ''));
    assert.ok(fs.existsSync(absPath), `Bundled GLB must exist at ${absPath}`);
    assert.ok(fs.statSync(absPath).size > 20_000, `GLB ${assetId} should contain real geometry`);
  }
});

test('A, B & C: All 8 bundled creature GLBs load cleanly via AssetManager and pass skeleton, bounds, and clip validation', async () => {
  const assets = new AssetManager();
  const fetchImpl = createPublicAssetFetch();

  try {
    for (const speciesId of ALL_SPECIES_IDS) {
      const spec = getCreatureVisualSpec(speciesId);
      const instance = await assets.loadModel(spec.assetId, {
        fetchImpl,
        strictValidation: true,
        validationThresholds: { maxTriangles: 35_000, maxMaterials: 12 },
      });

      assert.equal(instance.isSkinned, true, `${speciesId} must be skinned`);
      assert.equal(instance.validation.valid, true, `${speciesId} ModelValidator must pass`);

      const rigVal = validateCreatureRig(speciesId, instance.scene, instance.animations);
      assert.equal(
        rigVal.valid,
        true,
        `${speciesId} rig validation failed: ${rigVal.errors.join('; ')}`
      );
      assert.ok(rigVal.skinnedMeshCount >= 4, `${speciesId} should have multi-material skinned meshes`);
      assert.ok(rigVal.boneCount >= spec.requiredBones.length);
      assert.equal(rigVal.missingBones.length, 0);
      assert.equal(rigVal.missingClips.length, 0, `${speciesId} missing clips: ${rigVal.missingClips.join(', ')}`);
      assert.equal(rigVal.hasHorizontalRootMotion, false, `${speciesId} must not have horizontal root motion`);

      // Grounded & subterranean species must have bottom-center pivot flush with y = 0
      if (
        spec.locomotion === LocomotionType.GROUND ||
        spec.locomotion === LocomotionType.SUBTERRANEAN
      ) {
        assert.ok(
          Math.abs(rigVal.boundsMinY) <= 0.05,
          `${speciesId} grounded minY=${rigVal.boundsMinY} should be flush near 0`
        );
      }

      instance.dispose();
    }
  } finally {
    assets.dispose();
  }
});

// ============================================================================
// E: Animation State Transitions, Hysteresis & Missing-Clip Fallbacks
// ============================================================================

test('E1: CreatureAnimationStateMachine maps AI states to species-specific clips across all 8 species without flicker', () => {
  const spawn = new CreatureSpawnSystem();

  const makeLookup = (speciesId: SpeciesId) => {
    const clips = CREATURE_VISUAL_SPECS[speciesId].expectedClips;
    return (name: string) =>
      clips.find((c) => c.toLowerCase() === name.toLowerCase()) ?? null;
  };

  // 1. Glimmer: Idle -> Discovery on sight -> Drift on FLEE
  const glimmer = spawn.createInstance(SpeciesId.GLIMMER, { x: 0, y: 4, z: 0 });
  const glimmerSm = new CreatureAnimationStateMachine(SpeciesId.GLIMMER);
  const gLookup = makeLookup(SpeciesId.GLIMMER);
  assert.equal(glimmerSm.evaluate(glimmer, 0.05, gLookup).resolvedClip, 'Idle');
  glimmer.sightingDiscovered = true;
  assert.equal(glimmerSm.evaluate(glimmer, 0.05, gLookup).resolvedClip, 'Discovery');
  // After one-shot expires, FLEE -> Drift
  glimmer.state = CreatureState.FLEE;
  glimmer.velocity = { x: 2.5, y: 0, z: 0 };
  assert.equal(glimmerSm.evaluate(glimmer, 1.5, gLookup).resolvedClip, 'Drift');

  // 2. Frost Crawler: Idle -> Crawl -> Alert -> Territorial -> Recovery
  const crawler = spawn.createInstance(SpeciesId.FROST_CRAWLER, { x: 0, y: 0, z: 0 });
  const crawlerSm = new CreatureAnimationStateMachine(SpeciesId.FROST_CRAWLER);
  const cLookup = makeLookup(SpeciesId.FROST_CRAWLER);
  assert.equal(crawlerSm.evaluate(crawler, 0.05, cLookup).resolvedClip, 'Idle');
  crawler.state = CreatureState.PATROL;
  crawler.velocity = { x: 0, y: 0, z: 2.1 };
  assert.equal(crawlerSm.evaluate(crawler, 0.05, cLookup).resolvedClip, 'Crawl');
  // Hysteresis: speed drops slightly to 0.20 (above exit threshold 0.14) stays Crawl
  crawler.velocity = { x: 0, y: 0, z: 0.20 };
  assert.equal(crawlerSm.evaluate(crawler, 0.05, cLookup).resolvedClip, 'Crawl');
  crawler.state = CreatureState.DEFEND;
  crawler.stateTimer = 0.2;
  crawler.velocity = { x: 0, y: 0, z: 0 };
  assert.equal(crawlerSm.evaluate(crawler, 0.05, cLookup).resolvedClip, 'Alert');
  crawler.stateTimer = 1.1;
  assert.equal(crawlerSm.evaluate(crawler, 0.05, cLookup).resolvedClip, 'Territorial');
  crawler.state = CreatureState.PATROL;
  assert.equal(crawlerSm.evaluate(crawler, 0.05, cLookup).resolvedClip, 'Recovery');

  // 3. Echo Stalker: Idle -> SoundReaction -> Alert -> Retreat
  const stalker = spawn.createInstance(SpeciesId.ECHO_STALKER, { x: 0, y: -5, z: 0 });
  const stalkerSm = new CreatureAnimationStateMachine(SpeciesId.ECHO_STALKER);
  const sLookup = makeLookup(SpeciesId.ECHO_STALKER);
  assert.equal(stalkerSm.evaluate(stalker, 0.05, sLookup).resolvedClip, 'Idle');
  stalker.state = CreatureState.INVESTIGATE;
  assert.equal(stalkerSm.evaluate(stalker, 0.05, sLookup).resolvedClip, 'SoundReaction');
  stalker.state = CreatureState.DEFEND;
  assert.equal(stalkerSm.evaluate(stalker, 0.05, sLookup).resolvedClip, 'Alert');
  stalker.state = CreatureState.FLEE;
  stalker.velocity = { x: 4.5, y: 0, z: 0 };
  assert.equal(stalkerSm.evaluate(stalker, 0.05, sLookup).resolvedClip, 'Retreat');

  // 4. Crystal Guardian: Dormant -> Awakening -> DefensiveReaction -> ReturnDormant
  const guardian = spawn.createInstance(SpeciesId.CRYSTAL_GUARDIAN, { x: 0, y: 0, z: 0 });
  const guardianSm = new CreatureAnimationStateMachine(SpeciesId.CRYSTAL_GUARDIAN);
  const cgLookup = makeLookup(SpeciesId.CRYSTAL_GUARDIAN);
  assert.equal(guardian.state, CreatureState.REST);
  assert.equal(guardianSm.evaluate(guardian, 0.05, cgLookup).resolvedClip, 'Dormant');
  guardian.state = CreatureState.DEFEND;
  assert.equal(guardianSm.evaluate(guardian, 0.05, cgLookup).resolvedClip, 'Awakening');
  // Advance realistic frames past 1.45s Awakening one-shot
  for (let i = 0; i < 10; i++) {
    guardianSm.evaluate(guardian, 0.2, cgLookup);
  }
  assert.equal(guardianSm.evaluate(guardian, 0.05, cgLookup).resolvedClip, 'DefensiveReaction');
  guardian.state = CreatureState.REST;
  assert.equal(guardianSm.evaluate(guardian, 0.05, cgLookup).resolvedClip, 'ReturnDormant');

  // 5. Aether Drifter: FloatingIdle -> Glide -> GentleTurn -> LightPulse
  const drifter = spawn.createInstance(SpeciesId.AETHER_DRIFTER, { x: 0, y: 6, z: 0 });
  const drifterSm = new CreatureAnimationStateMachine(SpeciesId.AETHER_DRIFTER);
  const dLookup = makeLookup(SpeciesId.AETHER_DRIFTER);
  assert.equal(drifterSm.evaluate(drifter, 0.05, dLookup).resolvedClip, 'FloatingIdle');
  drifter.state = CreatureState.PATROL;
  drifter.velocity = { x: 1.5, y: 0, z: 0 };
  assert.equal(drifterSm.evaluate(drifter, 0.05, dLookup).resolvedClip, 'Glide');
  drifter.yaw += 0.12;
  assert.equal(drifterSm.evaluate(drifter, 0.1, dLookup).resolvedClip, 'GentleTurn');

  // 6. Burrower: Idle -> BurrowMove -> SurfaceEmergence
  const burrower = spawn.createInstance(SpeciesId.BURROWER, { x: 0, y: 0, z: 0 });
  const burrowerSm = new CreatureAnimationStateMachine(SpeciesId.BURROWER);
  const bLookup = makeLookup(SpeciesId.BURROWER);
  assert.equal(burrowerSm.evaluate(burrower, 0.05, bLookup).resolvedClip, 'Idle');
  burrower.state = CreatureState.BURROW;
  burrower.burrowDepth = 0.8;
  assert.equal(burrowerSm.evaluate(burrower, 0.05, bLookup).resolvedClip, 'BurrowMove');
  burrower.state = CreatureState.PATROL;
  burrower.burrowDepth = 0.4;
  assert.equal(burrowerSm.evaluate(burrower, 0.05, bLookup).resolvedClip, 'SurfaceEmergence');

  // 7. Sky Ray: WingMovement / Glide / GentleDescent / Turn
  const ray = spawn.createInstance(SpeciesId.SKY_RAY, { x: 0, y: 24, z: 0 });
  const raySm = new CreatureAnimationStateMachine(SpeciesId.SKY_RAY);
  const rLookup = makeLookup(SpeciesId.SKY_RAY);
  ray.velocity = { x: 0, y: 0, z: 4.5 };
  ray.animTime = 3.5;
  assert.equal(raySm.evaluate(ray, 0.05, rLookup).resolvedClip, 'Glide');
  ray.position.y -= 0.25;
  assert.equal(raySm.evaluate(ray, 0.1, rLookup).resolvedClip, 'GentleDescent');

  // 8. The Ancient: SlowMovement -> Awakening on sight -> StoryReaction on investigate
  const ancient = spawn.createInstance(SpeciesId.THE_ANCIENT, { x: 155, y: -26, z: -250 });
  const ancientSm = new CreatureAnimationStateMachine(SpeciesId.THE_ANCIENT);
  const aLookup = makeLookup(SpeciesId.THE_ANCIENT);
  assert.equal(ancientSm.evaluate(ancient, 0.05, aLookup).resolvedClip, 'SlowMovement');
  ancient.sightingDiscovered = true;
  assert.equal(ancientSm.evaluate(ancient, 0.05, aLookup).resolvedClip, 'Awakening');
  ancient.state = CreatureState.INVESTIGATE;
  assert.equal(ancientSm.evaluate(ancient, 0.05, aLookup).resolvedClip, 'StoryReaction');
});

test('E2: Missing animation clips fall back gracefully with diagnostic warning and never fabricate nonexistent clips', () => {
  const spawn = new CreatureSpawnSystem();
  const guardian = spawn.createInstance(SpeciesId.CRYSTAL_GUARDIAN, { x: 0, y: 0, z: 0 });
  guardian.state = CreatureState.DEFEND;

  const sm = new CreatureAnimationStateMachine(SpeciesId.CRYSTAL_GUARDIAN);
  // Only Idle exists on a partial clip set
  const partialLookup = (name: string) => (name === 'Idle' ? 'Idle' : null);
  const decision = sm.evaluate(guardian, 0.05, partialLookup);

  assert.equal(decision.desiredClip, 'DefensiveReaction');
  assert.equal(decision.resolvedClip, 'Idle');
  assert.equal(decision.usedFallbackClip, true);
  assert.ok(decision.missingClipWarning?.includes('DefensiveReaction'));
  assert.equal(sm.getMissingClipWarnings().length, 1);
});

// ============================================================================
// F, G, H: AI/Physics Independence, Spawn/Despawn Disposal & AssetCache Reuse
// ============================================================================

test('F, G & H: Renderer never mutates AI CreatureInstance, reuses cached GLB across clones, and disposes cleanly', async () => {
  const scene = new THREE.Scene();
  const assets = new AssetManager();
  let fetchCalls = 0;
  const baseFetch = createPublicAssetFetch();
  const countingFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    fetchCalls++;
    return baseFetch(input, init);
  }) as typeof fetch;

  const renderer = new CreatureRenderer(scene, assets, { fetchImpl: countingFetch });
  const spawn = new CreatureSpawnSystem();

  try {
    // Spawn 3 Frost Crawlers concurrently to verify inflight dedup & independent animations
    const c1 = spawn.createInstance(SpeciesId.FROST_CRAWLER, { x: 10, y: 2, z: 10 }, 0.3);
    const c2 = spawn.createInstance(SpeciesId.FROST_CRAWLER, { x: 14, y: 2, z: 12 }, 1.1);
    const c3 = spawn.createInstance(SpeciesId.FROST_CRAWLER, { x: 18, y: 2, z: 15 }, -0.5);
    c2.state = CreatureState.DEFEND;
    c2.stateTimer = 1.2;

    const snapshotBefore = structuredClone([c1, c2, c3]);

    renderer.update([c1, c2, c3], 0.016);
    await renderer.waitForAllActiveLoads();
    renderer.update([c1, c2, c3], 0.05);
    assets.update(0.05);

    // F: Zero mutation of authoritative CreatureInstance simulation data
    assert.deepEqual([c1, c2, c3], snapshotBefore);

    // H: GLB fetched & parsed strictly once; spawn a 4th after cache warm to confirm cache hit
    const c4 = spawn.createInstance(SpeciesId.FROST_CRAWLER, { x: 22, y: 2, z: 18 }, 0.0);
    renderer.update([c1, c2, c3, c4], 0.016);
    await renderer.waitForAllActiveLoads();
    renderer.update([c1, c2, c3, c4], 0.05);

    assert.equal(fetchCalls, 1, 'GLB should only be fetched & parsed once across 4 clones');

    const diag = renderer.getDiagnostics();
    assert.equal(diag.activeCount, 4);
    assert.equal(diag.loadedGlbCount, 4);
    assert.equal(diag.fallbackCount, 0);

    const pipelineSnap = assets.getDiagnosticsSnapshot();
    assert.equal(pipelineSnap.totalCacheMisses, 1, 'Pipeline diagnostics must record exactly 1 miss');
    assert.ok(pipelineSnap.totalCacheHits >= 3, 'Additional instances must hit cache/inflight dedup');
    assert.equal(assets.models.getStats().activeInstances, 4);
    assert.equal(pipelineSnap.activeAnimationControllers, 4);

    // Independent animation states across clones of the same species
    const d1 = renderer.getVisualInstance(c1.id)?.getDiagnostics();
    const d2 = renderer.getVisualInstance(c2.id)?.getDiagnostics();
    assert.equal(d1?.activeClip, 'Idle');
    assert.equal(d2?.activeClip, 'Territorial');

    // G: Despawn 3 creatures -> their mixers & instances dispose cleanly
    renderer.update([c1], 0.016);
    assert.equal(renderer.getActiveRigCount(), 1);
    assert.equal(assets.models.getStats().activeInstances, 1);
    assert.equal(assets.getDiagnosticsSnapshot().activeAnimationControllers, 1);

    // Despawn final creature -> zero active instances or mixers remain
    renderer.update([], 0.016);
    assert.equal(renderer.getActiveRigCount(), 0);
    assert.equal(assets.models.getStats().activeInstances, 0);
    assert.equal(assets.getDiagnosticsSnapshot().activeAnimationControllers, 0);
  } finally {
    renderer.dispose();
    assets.dispose();
  }
});

// ============================================================================
// I, J, K: ResearchScanner, Field Guide & SaveGameV8 Compatibility
// ============================================================================

test('I, J & K: All 8 species work with ResearchScanner, Field Guide progression, and SaveGameV8 persistence', () => {
  const manager = new CreatureManager();
  const researchState = createDefaultResearchState();
  const db = new ResearchDatabase(researchState);
  const scanner = new ResearchScanner(db);

  for (const speciesId of ALL_SPECIES_IDS) {
    const def = getCreatureDefinition(speciesId);
    const pos = { x: 0, y: 2, z: 5.0 };
    const created = manager.spawnSpeciesAt(speciesId, pos, 0);

    // Crosshair ray from player at (0, 2, 0) looking +Z toward creature bounding sphere
    const hit = manager.findCreatureUnderCrosshair(
      { x: 0, y: 2, z: 0 },
      { x: 0, y: 2 + def.boundingRadius * created.scale * 0.5, z: 0 },
      { x: 0, y: 0, z: 1 },
      8.5
    );
    assert.ok(hit, `Crosshair targeting must hit ${speciesId}`);
    assert.equal(hit.id, created.id);

    const scanRes = scanner.scan(
      { x: 0, y: 2, z: 0 },
      {
        kind: 'creature',
        coords: hit.position,
        entityId: hit.id,
        speciesId: hit.speciesId,
      }
    );
    assert.equal(scanRes.ok, true, `ResearchScanner must catalog ${speciesId}: ${scanRes.message}`);
    assert.equal(scanRes.entry?.id, `res_${speciesId}`);

    manager.recordScan(speciesId);
    manager.recordObservation(speciesId);
    manager.despawnCreatureById(created.id);
  }

  // J: Field Guide state reflects all 8 discovered, scanned, and observed species
  const creatureState = manager.getState();
  assert.equal(creatureState.discoveredSpecies.length, 8);
  for (const speciesId of ALL_SPECIES_IDS) {
    assert.equal(creatureState.researchProgress[speciesId].sighted, true);
    assert.equal(creatureState.researchProgress[speciesId].scanned, true);
    assert.equal(creatureState.researchProgress[speciesId].observed, true);
    assert.ok(CREATURE_REGISTRY[speciesId].commonName.length > 0);
  }

  // K: SaveGameV8 schema remains intact at version 8 and round-trips creatureState
  assert.equal(SAVE_SCHEMA_VERSION, 8);
  const serialized = JSON.parse(JSON.stringify({ schemaVersion: SAVE_SCHEMA_VERSION, creatures: creatureState }));
  const restoredManager = new CreatureManager();
  restoredManager.restoreState(serialized.creatures);
  assert.deepEqual(restoredManager.getState(), creatureState);
});

// ============================================================================
// L: Graceful Fallback on Missing (404) or Invalid/Non-Skinned GLB
// ============================================================================

test('L: Missing (404), corrupt, and non-skinned/invalid GLB assets fall back gracefully without crashing gameplay', async () => {
  const scene = new THREE.Scene();
  const assets = new AssetManager();
  const spawn = new CreatureSpawnSystem();

  const nonSkinnedGlb = buildPipelineProbeGlb();
  const corruptGlb = buildCorruptGlbBuffer();
  const brokenFetch = createPublicAssetFetch({
    '/assets/creatures/creature_glimmer.glb': async () =>
      new Response('Missing', { status: 404, statusText: 'Not Found' }),
    '/assets/creatures/creature_frost_crawler.glb': async () =>
      new Response(nonSkinnedGlb, {
        status: 200,
        headers: { 'Content-Type': 'model/gltf-binary' },
      }),
    '/assets/creatures/creature_burrower.glb': async () =>
      new Response(corruptGlb, {
        status: 200,
        headers: { 'Content-Type': 'model/gltf-binary' },
      }),
  });

  const renderer = new CreatureRenderer(scene, assets, {
    fetchImpl: brokenFetch,
    maxRetries: 0,
  });

  try {
    const glimmer = spawn.createInstance(SpeciesId.GLIMMER, { x: 0, y: 3, z: 0 });
    const crawler = spawn.createInstance(SpeciesId.FROST_CRAWLER, { x: 4, y: 0, z: 0 });
    const burrower = spawn.createInstance(SpeciesId.BURROWER, { x: 8, y: 0, z: 0 });

    renderer.update([glimmer, crawler, burrower], 0.016);
    await renderer.waitForAllActiveLoads();
    renderer.update([glimmer, crawler, burrower], 0.05);

    const gDiag = renderer.getVisualInstance(glimmer.id)?.getDiagnostics();
    const cDiag = renderer.getVisualInstance(crawler.id)?.getDiagnostics();
    const bDiag = renderer.getVisualInstance(burrower.id)?.getDiagnostics();

    assert.equal(gDiag?.loadStatus, 'fallback_on_error');
    assert.equal(gDiag?.usingFallback, true);
    assert.ok(gDiag?.lastError);

    assert.equal(cDiag?.loadStatus, 'fallback_on_error');
    assert.equal(cDiag?.usingFallback, true);
    assert.ok(cDiag?.lastError?.includes('zero SkinnedMesh'));

    assert.equal(bDiag?.loadStatus, 'fallback_on_error');
    assert.equal(bDiag?.usingFallback, true);
    assert.ok(bDiag?.lastError);

    // Gameplay continues animating procedural fallback cleanly without throwing
    glimmer.animTime += 1.0;
    crawler.animTime += 1.0;
    burrower.animTime += 1.0;
    assert.doesNotThrow(() => renderer.update([glimmer, crawler, burrower], 0.05));
  } finally {
    renderer.dispose();
    assets.dispose();
  }
});
