import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  AnimationController,
  AssetCache,
  AssetCategory,
  AssetManager,
  AssetRegistry,
  BUILTIN_MATERIAL_PROFILES,
  detectTextureFormat,
  MaterialLibrary,
  MaterialProfileName,
  ModelLoader,
  resolveTextureColorSpace,
  resolveUrlForQualityProfile,
  TextureManager,
  validateLoadedModel,
  visualQualityToAssetProfile,
} from './index';
import {
  buildCorruptGlbBuffer,
  buildDracoDeclaredGltfJson,
  buildPipelineProbeGlb,
  buildSkinnedRigGlb,
  buildStaticGltfJson,
} from './TestAssetFixtures';
import { SAVE_SCHEMA_VERSION } from '../gameplay/persistence/PersistenceTypes';
import { TerrainWorldRuntime } from '../world/terrain/TerrainWorldRuntime';

function makeMockFetch(
  handler: (url: string, init?: RequestInit) => Promise<Response> | Response
): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    return handler(url, init);
  }) as typeof fetch;
}

function makeBinaryResponse(buffer: ArrayBuffer, status = 200): Response {
  return new Response(buffer.slice(0), {
    status,
    headers: {
      'content-type': 'model/gltf-binary',
      'content-length': String(buffer.byteLength),
    },
  });
}

// =========================================================================
// SECTION A — ASSET REGISTRY TESTS
// =========================================================================

test('Section A: AssetRegistry enforces unique IDs, validates metadata, and supports all categories', () => {
  const registry = new AssetRegistry();

  const categories: AssetCategory[] = [
    'character',
    'creature',
    'environment',
    'structure',
    'vehicle',
    'prop',
    'effect',
    'interface',
  ];

  for (const cat of categories) {
    const def = registry.registerAsset({
      id: `test_${cat}`,
      url: `/assets/${cat}/sample.glb`,
      type: 'glb',
      category: cat,
      version: '1.0.0',
      optional: cat === 'effect',
      preload: cat === 'character',
      estimatedMemoryBytes: 128_000,
      supportedQualityLevels: ['MOBILE', 'BALANCED', 'QUALITY'],
      metadata: { author: 'qa', categoryTag: cat },
    });
    assert.equal(def.category, cat);
    assert.equal(registry.hasAsset(`test_${cat}`), true);
  }

  // Duplicate registration protection
  assert.throws(
    () =>
      registry.registerModel({
        id: 'test_prop',
        url: '/assets/prop/duplicate.glb',
        category: 'prop',
      }),
    /Duplicate model asset registration/
  );

  // Explicit overwrite succeeds
  registry.registerModel(
    {
      id: 'test_prop',
      url: '/assets/prop/v2.glb',
      category: 'prop',
      version: '2.0.0',
    },
    { allowOverwrite: true }
  );
  assert.equal(registry.getModel('test_prop')?.version, '2.0.0');

  // Validation rejects bad metadata / negative memory / bad transforms
  assert.throws(
    () =>
      registry.registerModel({
        id: 'bad_mem',
        url: '/a.glb',
        category: 'prop',
        estimatedMemoryBytes: -10,
      }),
    /non-negative/
  );
  assert.throws(
    () =>
      registry.registerModel({
        id: 'bad_scale',
        url: '/a.glb',
        category: 'prop',
        transform: { scale: 0 },
      }),
    /positive/
  );

  // Missing asset detection & optional flags
  assert.deepEqual(
    registry.findMissingIds(['test_character', 'missing_a', 'missing_b']),
    ['missing_a', 'missing_b']
  );
  assert.throws(() => registry.requireModel('does_not_exist'), /not registered/);
  assert.equal(registry.isOptional('test_effect'), true);
  assert.equal(registry.isOptional('test_character'), false);
  assert.deepEqual(
    registry.getPreloadDefinitions().map((d) => d.id),
    ['test_character']
  );
});

// =========================================================================
// SECTION B — MODEL LOADING TESTS (GLB, GLTF, DEDUP, RETRY, ERRORS, DECODERS)
// =========================================================================

test('Section B: ModelLoader loads real GLB & GLTF, deduplicates concurrent loads, reports progress, retries, and fails safely', async () => {
  const probeGlb = buildPipelineProbeGlb();
  const staticGltf = buildStaticGltfJson();
  const corruptGlb = buildCorruptGlbBuffer();
  const dracoGltf = buildDracoDeclaredGltfJson();

  const manager = new AssetManager();
  manager.registerModel({
    id: 'probe_beacon',
    url: '/assets/test/pipeline_probe.glb',
    category: 'prop',
    optional: false,
    metadata: { author: 'qa' },
  });
  manager.registerModel({
    id: 'optional_missing',
    url: '/assets/test/missing_404.glb',
    category: 'prop',
    optional: true,
  });

  // 1. Concurrent duplicate load deduplication + progress callback
  let fetchCount = 0;
  const progressEvents: number[] = [];
  const dedupFetch = makeMockFetch(async () => {
    fetchCount++;
    await new Promise((r) => setTimeout(r, 15));
    return makeBinaryResponse(probeGlb);
  });

  const [i1, i2, i3, i4, i5] = await Promise.all([
    manager.loadModel('probe_beacon', {
      fetchImpl: dedupFetch,
      onProgress: (e) => progressEvents.push(e.ratio),
    }),
    manager.loadModel('probe_beacon', { fetchImpl: dedupFetch }),
    manager.loadModel('probe_beacon', { fetchImpl: dedupFetch }),
    manager.loadModel('probe_beacon', { fetchImpl: dedupFetch }),
    manager.loadModel('probe_beacon', { fetchImpl: dedupFetch }),
  ]);

  assert.equal(fetchCount, 1, '5 simultaneous loads must trigger only 1 fetch');
  assert.ok(progressEvents.length >= 1, 'progress callback should fire');
  assert.equal(progressEvents[progressEvents.length - 1], 1);
  assert.equal(i1.validation.valid, true);
  assert.equal(i1.validation.stats.meshCount, 2);
  assert.equal(i1.animations.length, 2);
  assert.equal(manager.models.getActiveInstanceCount(), 5);

  i1.dispose();
  i2.dispose();
  i3.dispose();
  i4.dispose();
  i5.dispose();
  assert.equal(manager.models.getActiveInstanceCount(), 0);

  // 2. Direct GLTF JSON parsing (static prop with 0 animations is valid)
  const staticInst = await manager.models.parseGltfJson(
    staticGltf,
    'inline_static_shard'
  );
  assert.equal(staticInst.validation.valid, true);
  assert.equal(staticInst.validation.stats.meshCount, 1);
  assert.equal(staticInst.animations.length, 0);
  staticInst.dispose();

  // 3. Transient network error recovers on bounded retry
  let retryAttempts = 0;
  const flakyFetch = makeMockFetch(async () => {
    retryAttempts++;
    if (retryAttempts === 1) {
      throw new Error('Simulated transient network drop');
    }
    return makeBinaryResponse(probeGlb);
  });
  const recovered = await manager.loadModelFromUrl('/assets/flaky.glb', {
    id: 'flaky_probe',
    fetchImpl: flakyFetch,
    maxRetries: 2,
    retryDelayMs: 5,
  });
  assert.equal(retryAttempts, 2);
  assert.equal(recovered.validation.valid, true);
  recovered.dispose();

  // 4. AbortSignal cancellation
  const abortController = new AbortController();
  abortController.abort();
  await assert.rejects(
    () =>
      manager.loadModelFromUrl('/assets/aborted.glb', {
        signal: abortController.signal,
        fetchImpl: dedupFetch,
      }),
    /aborted/i
  );

  // 5. Optional missing asset returns null via tryLoadModel without crashing
  const missingFetch = makeMockFetch(
    () => new Response('Not Found', { status: 404, statusText: 'Not Found' })
  );
  const optionalResult = await manager.tryLoadModel('optional_missing', {
    fetchImpl: missingFetch,
    maxRetries: 0,
  });
  assert.equal(optionalResult, null);
  assert.equal(manager.diagnostics.getEntry('optional_missing')?.state, 'FAILED');

  // 6. Corrupt GLB payload fails cleanly with diagnostic error
  await assert.rejects(
    () => manager.models.parseBuffer(corruptGlb, 'corrupt_probe'),
    /Invalid GLB\/glTF/
  );

  // 7. Draco-declared asset without DRACOLoader returns clear diagnostic error
  await assert.rejects(
    () => manager.models.parseGltfJson(dracoGltf, 'draco_probe'),
    /KHR_draco_mesh_compression.*DRACOLoader decoder is not configured/
  );

  manager.dispose();
});

// =========================================================================
// SECTION C — CACHING & INSTANCING (STATIC SHARED GEO + SKINNED SKELETONUTILS)
// =========================================================================

test('Section C: AssetCache tracks hits/misses/LRU eviction, static instances share geometry, and SkinnedMesh clones isolate skeletons', async () => {
  // 1. LRU memory eviction on unreferenced warm entries
  let disposedKeys: string[] = [];
  const cache = new AssetCache<{ id: string }>(1000);
  cache.set('a', { id: 'a' }, () => disposedKeys.push('a'), 0, 600);
  cache.set('b', { id: 'b' }, () => disposedKeys.push('b'), 0, 600);
  assert.deepEqual(disposedKeys, ['a'], 'LRU oldest unused entry evicted on budget overflow');
  assert.equal(cache.has('a'), false);
  assert.equal(cache.has('b'), true);
  assert.equal(cache.invalidate('b'), true);
  assert.deepEqual(disposedKeys, ['a', 'b']);

  // 2. Static instancing reuses BufferGeometry & materials without duplicating GPU buffers
  const loader = new ModelLoader();
  const probeGlb = buildPipelineProbeGlb();
  const instA = await loader.parseBuffer(probeGlb, 'probe_static_key');
  const instB = await loader.parseBuffer(probeGlb, 'probe_static_key');

  const meshesA: THREE.Mesh[] = [];
  const meshesB: THREE.Mesh[] = [];
  instA.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshesA.push(o as THREE.Mesh);
  });
  instB.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshesB.push(o as THREE.Mesh);
  });
  assert.equal(meshesA.length, 2);
  assert.equal(meshesB.length, 2);
  assert.equal(
    meshesA[0].geometry,
    meshesB[0].geometry,
    'Static clones must reuse template BufferGeometry'
  );
  assert.equal(
    meshesA[0].material,
    meshesB[0].material,
    'Static clones must reuse compatible imported materials'
  );

  // Independent transforms
  instA.scene.position.set(10, 0, 0);
  instB.scene.position.set(-10, 0, 5);
  assert.notEqual(instA.scene.position.x, instB.scene.position.x);

  const statsAfterHit = loader.getStats();
  assert.equal(statsAfterHit.cacheHits, 1);
  assert.equal(statsAfterHit.activeInstances, 2);

  instA.dispose();
  assert.equal(loader.getCache().getRefCount('probe_static_key'), 1);
  instB.dispose();
  assert.equal(loader.getCache().has('probe_static_key'), false);

  // 3. Animated SkinnedMesh instancing via SkeletonUtils.clone
  const skinnedGlb = buildSkinnedRigGlb();
  const rigA = await loader.parseBuffer(skinnedGlb, 'skinned_rig_key');
  const rigB = await loader.parseBuffer(skinnedGlb, 'skinned_rig_key');
  assert.equal(rigA.isSkinned, true);
  assert.equal(rigB.isSkinned, true);

  let skinnedA: THREE.SkinnedMesh | null = null;
  let skinnedB: THREE.SkinnedMesh | null = null;
  rigA.scene.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinnedA = o as THREE.SkinnedMesh;
  });
  rigB.scene.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinnedB = o as THREE.SkinnedMesh;
  });
  assert.ok(skinnedA && skinnedB);
  assert.notEqual(
    (skinnedA as THREE.SkinnedMesh).skeleton,
    (skinnedB as THREE.SkinnedMesh).skeleton,
    'Skinned clones must have independent Skeleton instances'
  );
  assert.notEqual(
    (skinnedA as THREE.SkinnedMesh).skeleton.bones[1],
    (skinnedB as THREE.SkinnedMesh).skeleton.bones[1],
    'Skinned clones must have independent Bone hierarchies'
  );

  // Animating rigA with Wave must NOT mutate rigB's BoneTip
  const ctrlA = new AnimationController(rigA.scene, rigA.animations);
  const ctrlB = new AnimationController(rigB.scene, rigB.animations);
  assert.equal(ctrlA.play('Wave', { fadeDuration: 0 }), true);
  assert.equal(ctrlB.play('Idle', { fadeDuration: 0 }), true);
  for (let i = 0; i < 5; i++) {
    ctrlA.update(0.1);
    ctrlB.update(0.1);
  }
  const boneTipA = (skinnedA as THREE.SkinnedMesh).skeleton.bones[1];
  const boneTipB = (skinnedB as THREE.SkinnedMesh).skeleton.bones[1];
  assert.ok(
    Math.abs(boneTipA.quaternion.z - boneTipB.quaternion.z) > 0.15,
    `Expected independent bone animation (A=${boneTipA.quaternion.z}, B=${boneTipB.quaternion.z})`
  );

  ctrlA.dispose();
  ctrlB.dispose();
  rigA.dispose();
  rigB.dispose();
  loader.dispose();
});

// =========================================================================
// SECTION D — TEXTURE MANAGER TESTS
// =========================================================================

test('Section D: TextureManager enforces sRGB vs linear data color spaces, anisotropy, memory estimates, KTX2 diagnostics, and disposal', async () => {
  assert.equal(detectTextureFormat('/a/albedo.png'), 'png');
  assert.equal(detectTextureFormat('/a/photo.JPG?v=2'), 'jpeg');
  assert.equal(detectTextureFormat('/a/surface.webp'), 'webp');
  assert.equal(detectTextureFormat('/a/compressed.ktx2'), 'ktx2');

  assert.equal(resolveTextureColorSpace({ role: 'albedo' }), 'srgb');
  assert.equal(resolveTextureColorSpace({ role: 'emissive' }), 'srgb');
  assert.equal(resolveTextureColorSpace({ role: 'normal' }), 'linear');
  assert.equal(resolveTextureColorSpace({ role: 'roughness' }), 'linear');
  assert.equal(resolveTextureColorSpace({ role: 'metalness' }), 'linear');
  assert.equal(resolveTextureColorSpace({ role: 'ao' }), 'linear');
  assert.equal(resolveTextureColorSpace({ role: 'data' }), 'linear');

  const tm = new TextureManager(new AssetRegistry(), 4);

  // Register albedo (sRGB) and normal (linear) textures
  const albedoTex = new THREE.DataTexture(new Uint8Array(64 * 64 * 4), 64, 64);
  const normalTex = new THREE.DataTexture(new Uint8Array(64 * 64 * 4), 64, 64);

  tm.registerTextureInstance('hull_albedo', albedoTex, {
    id: 'hull_albedo',
    role: 'albedo',
    generateMipmaps: true,
  });
  tm.registerTextureInstance('hull_normal', normalTex, {
    id: 'hull_normal',
    role: 'normal',
    generateMipmaps: true,
  });

  assert.equal(albedoTex.colorSpace, THREE.SRGBColorSpace);
  assert.equal(normalTex.colorSpace, THREE.NoColorSpace);
  assert.equal(albedoTex.anisotropy, 4);

  // Live anisotropy update propagates across cached textures
  tm.setMaxAnisotropy(8);
  assert.equal(albedoTex.anisotropy, 8);
  assert.equal(normalTex.anisotropy, 8);

  const stats = tm.getStats();
  assert.equal(stats.cachedTextures, 2);
  assert.ok(stats.estimatedGpuBytes > 20_000, 'Expected non-zero GPU byte estimate');

  // KTX2 without configured transcoder gives clear diagnostic error
  await assert.rejects(
    () => tm.loadFromUrl('/assets/tex/ice.ktx2'),
    /KTX2Loader transcoder is not configured/
  );

  // Release & dispose
  assert.equal(tm.release('hull_albedo', 'srgb'), true);
  assert.equal(tm.getStats().cachedTextures, 1);
  tm.dispose();
  assert.equal(tm.getStats().cachedTextures, 0);
});

// =========================================================================
// SECTION E — MATERIAL LIBRARY TESTS
// =========================================================================

test('Section E: MaterialLibrary provides 10 reusable PBR profiles and preserves imported materials unless overridden', async () => {
  const manager = new AssetManager();
  const profileNames: MaterialProfileName[] = [
    'character',
    'creature',
    'ice',
    'rock',
    'metal',
    'painted_metal',
    'glass',
    'organic',
    'emissive',
    'holographic',
  ];

  assert.equal(Object.keys(BUILTIN_MATERIAL_PROFILES).length, 10);
  for (const name of profileNames) {
    const matA = manager.materials.getOrCreateProfile(name);
    const matB = manager.materials.getOrCreateProfile(name);
    assert.equal(matA, matB, `Profile '${name}' must be reused/cached`);
  }

  const glass = manager.materials.getOrCreateProfile('glass');
  assert.equal(glass.transparent, true);
  assert.equal(glass.depthWrite, false);
  assert.equal(glass.side, THREE.DoubleSide);

  const holo = manager.materials.getOrCreateProfile('holographic');
  assert.equal(holo.transparent, true);
  assert.ok(holo.emissiveIntensity > 1.0);

  // Imported GLB materials are preserved by default
  const probeGlb = buildPipelineProbeGlb();
  const preserved = await manager.models.parseBuffer(probeGlb, 'mat_preserve_key');
  const preservedNames: string[] = [];
  preserved.scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if ((o as THREE.Mesh).isMesh && m) preservedNames.push(m.name);
  });
  assert.deepEqual(preservedNames.sort(), ['AetherEmissiveMat', 'TitaniumHullMat']);
  preserved.dispose();

  // Explicit material override replaces mesh materials ONLY when requested
  const overridden = await manager.models.parseBuffer(probeGlb, 'mat_override_key', {
    materialOverridePresetId: 'holographic',
  });
  overridden.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      assert.equal((o as THREE.Mesh).material, holo);
    }
  });
  overridden.dispose();
  manager.dispose();
});

// =========================================================================
// SECTION F — MODEL VALIDATOR TESTS
// =========================================================================

test('Section F: ModelValidator catches empty scenes, invalid transforms, NaN vertices, and enforces budgets', () => {
  // 1. Empty group fails validation
  const emptyReport = validateLoadedModel(new THREE.Group(), [], {
    assetId: 'empty_test',
  });
  assert.equal(emptyReport.valid, false);
  assert.ok(emptyReport.errors.some((e) => e.includes('zero renderable meshes')));

  // 2. Valid static mesh without animations passes with 0 errors
  const goodGroup = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(1, 2, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff })
  );
  goodGroup.add(box);
  const goodReport = validateLoadedModel(goodGroup, [], {
    assetId: 'static_crate',
    thresholds: { maxTriangles: 100, requireMetadataKeys: ['author'] },
    metadata: {},
  });
  assert.equal(goodReport.valid, true);
  assert.equal(goodReport.stats.meshCount, 1);
  assert.equal(goodReport.stats.triangleCount, 12);
  assert.ok(
    goodReport.warnings.some((w) => w.includes("missing metadata field 'author'"))
  );

  // 3. NaN vertex fails validation
  const badGeo = new THREE.BufferGeometry();
  badGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, NaN, 0, 1, 0, 0, 0, 1, 0], 3)
  );
  const badMesh = new THREE.Mesh(badGeo, new THREE.MeshStandardMaterial());
  const badReport = validateLoadedModel(badMesh);
  assert.equal(badReport.valid, false);
  assert.ok(badReport.errors.some((e) => e.includes('NaN or infinite')));

  // 4. Degenerate zero scale fails validation
  const zeroScaleMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial()
  );
  zeroScaleMesh.scale.set(0, 1, 1);
  const zeroReport = validateLoadedModel(zeroScaleMesh);
  assert.equal(zeroReport.valid, false);
  assert.ok(zeroReport.errors.some((e) => e.includes('near-zero scale')));

  // 5. Triangle budget warning without failing validity
  const budgetReport = validateLoadedModel(goodGroup, [], {
    thresholds: { maxTriangles: 4 },
  });
  assert.equal(budgetReport.valid, true);
  assert.ok(budgetReport.warnings.some((w) => w.includes('exceeding budget')));

  // Cleanup
  box.geometry.dispose();
  (box.material as THREE.Material).dispose();
  badGeo.dispose();
  (badMesh.material as THREE.Material).dispose();
  zeroScaleMesh.geometry.dispose();
  (zeroScaleMesh.material as THREE.Material).dispose();
});

// =========================================================================
// SECTION G — ANIMATION CONTROLLER TESTS
// =========================================================================

test('Section G: AnimationController handles clip discovery, case-insensitive play, crossfade, pause/resume, timeScale, missing-clip diagnostics, and cleanup', async () => {
  const manager = new AssetManager();
  const inst = await manager.models.parseBuffer(
    buildPipelineProbeGlb(),
    'anim_probe_key'
  );
  const ctrl = manager.createAnimationController(inst);

  assert.deepEqual(ctrl.getClipNames(), ['BeaconHover', 'Pulse']);
  assert.equal(ctrl.hasClip('beaconhover'), true);
  assert.equal(ctrl.getClipDuration('BeaconHover'), 2);

  // Missing clip returns false and records diagnostic without fabricating clip
  assert.equal(ctrl.play('NonExistentDance'), false);
  assert.deepEqual(ctrl.getMissingClipRequests(), ['NonExistentDance']);
  assert.equal(ctrl.getActiveClipName(), null);

  // Play & advance via AssetManager.update(dt)
  const crystal = inst.scene.getObjectByName('AetherCrystal')!;
  assert.ok(crystal);
  assert.equal(ctrl.play('beaconhover', { fadeDuration: 0 }), true);
  assert.equal(ctrl.getActiveClipName(), 'BeaconHover');
  const yStart = crystal.position.y;
  for (let i = 0; i < 6; i++) {
    manager.update(0.1);
  }
  const yAfterPlay = crystal.position.y;
  assert.ok(yAfterPlay > yStart + 0.1, `Expected crystal hover Y to increase (${yStart} -> ${yAfterPlay})`);

  // Pause freezes animation
  ctrl.pause();
  assert.equal(ctrl.isPaused(), true);
  manager.update(0.1);
  assert.equal(crystal.position.y, yAfterPlay);
  ctrl.resume();
  assert.equal(ctrl.isPaused(), false);

  // TimeScale & crossfade to Pulse
  ctrl.setTimeScale(1.5);
  assert.equal(ctrl.getTimeScale(), 1.5);
  assert.equal(ctrl.play('Pulse', { fadeDuration: 0.1 }), true);
  assert.equal(ctrl.getActiveClipName(), 'Pulse');
  for (let i = 0; i < 5; i++) {
    manager.update(0.08);
  }
  assert.ok(crystal.scale.x > 1.01, `Expected Pulse clip scale > 1 (got ${crystal.scale.x})`);

  // Clean disposal
  manager.removeAnimationController(ctrl);
  assert.equal(ctrl.isDisposed(), true);
  inst.dispose();
  manager.dispose();
});

// =========================================================================
// SECTION H — QUALITY PROFILES, TERRAIN COEXISTENCE, SAVE V8, & BENCHMARKS
// =========================================================================

test('Section H: Quality profiles switch live safely, terrain & SaveGameV8 remain intact, and load/instancing performance stays fast', async () => {
  // 1. Quality profile mapping & safe variant fallback (never invents URLs)
  assert.equal(visualQualityToAssetProfile('performance'), 'MOBILE');
  assert.equal(visualQualityToAssetProfile('balanced'), 'BALANCED');
  assert.equal(visualQualityToAssetProfile('high'), 'QUALITY');

  const fallbackRes = resolveUrlForQualityProfile('/models/base.glb', 'MOBILE', {
    QUALITY: '/models/high.glb',
  });
  assert.equal(fallbackRes.url, '/models/high.glb');
  assert.equal(fallbackRes.resolvedProfile, 'QUALITY');

  const noVariantRes = resolveUrlForQualityProfile('/models/base.glb', 'MOBILE');
  assert.equal(noVariantRes.url, '/models/base.glb');

  // 2. Live quality profile switching on AssetManager + TerrainWorldRuntime coexistence
  const scene = new THREE.Scene();
  const terrain = new TerrainWorldRuntime(scene, { enableShadows: false });
  const manager = new AssetManager({
    qualityProfile: 'BALANCED',
    hardwareMaxAnisotropy: 8,
  });

  manager.setQualityProfile('MOBILE', 8);
  assert.equal(manager.textures.getMaxAnisotropy(), 2);
  manager.setQualityProfile('QUALITY', 8);
  assert.equal(manager.textures.getMaxAnisotropy(), 8);

  // 3. Measured parse + 20 cached instantiations benchmark
  const glb = buildPipelineProbeGlb();
  const tParseStart = performance.now();
  const first = await manager.models.parseBuffer(glb, 'bench_probe');
  const coldLoadMs = performance.now() - tParseStart;

  const tCloneStart = performance.now();
  const clones = [];
  for (let i = 0; i < 20; i++) {
    const inst = await manager.models.parseBuffer(glb, 'bench_probe');
    inst.scene.position.set(i * 2, terrain.getSurfaceHeightAt(i * 2, 0) ?? 0, 0);
    scene.add(inst.scene);
    clones.push(inst);
  }
  const clone20Ms = performance.now() - tCloneStart;

  const diag = manager.getDiagnosticsSnapshot();
  assert.equal(diag.activeModelInstances, 21);
  assert.ok(diag.approximateMemoryBytes > 0);
  assert.ok(coldLoadMs < 2000, `Cold GLB parse took unexpectedly long: ${coldLoadMs}ms`);
  assert.ok(clone20Ms < 500, `20 cached instantiations took unexpectedly long: ${clone20Ms}ms`);

  // Verify SaveGameV8 schema version untouched
  assert.equal(SAVE_SCHEMA_VERSION, 8);

  // Cleanup
  for (const c of clones) c.dispose();
  first.dispose();
  assert.equal(manager.models.getActiveInstanceCount(), 0);
  assert.equal(manager.models.getCache().getStats().entryCount, 0);

  manager.dispose();
  terrain.dispose();
});
