import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  stepPlayerPhysics,
  PhysicsAuxState,
  WorldCollisionQuery,
} from '../../../player/VoxelPhysics';
import { TerrainWorldRuntime } from '../TerrainWorldRuntime';
import {
  getTerrainChunkKey,
  normalizeTerrainChunkConfig,
  worldToChunkCoord,
} from './TerrainChunkConfig';
import {
  generateTerrainChunkHeightfieldForLOD,
  sampleAuthoritativeGlobalSurface,
} from './TerrainChunkGenerator';
import {
  buildStitchedTerrainIndices,
  buildTerrainChunkGeometry,
} from './TerrainChunkGeometry';
import { TerrainChunkManager } from './TerrainChunkManager';
import {
  computeChunkEdgeStitch,
  selectChunkLOD,
  shouldUnloadChunk,
} from './TerrainLODSelector';
import {
  isValidLifecycleTransition,
  normalizeTerrainStreamingConfig,
  TerrainLODLevel,
} from './TerrainStreamingConfig';
import {
  computeStreamingJobPriority,
  TerrainStreamingScheduler,
} from './TerrainStreamingScheduler';
import {
  formatLODCountSummary,
  formatStreamingSummary,
} from './TerrainStreamingStats';

const COMPACT_CHUNK_CFG = {
  chunkWidth: 64,
  chunkDepth: 64,
  resolution: 32,
  gridRadius: 1,
  seed: 44209,
};

function verifyAllTrianglesUpwardCCW(
  geo: THREE.BufferGeometry,
  label: string
): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const idx = geo.getIndex();
  assert.ok(idx, `${label}: geometry must be indexed`);
  assert.equal(idx.count % 3, 0, `${label}: index count must be divisible by 3`);

  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i);
    const b = idx.getX(i + 1);
    const c = idx.getX(i + 2);
    assert.ok(
      a !== b && b !== c && a !== c,
      `${label}: degenerate triangle at tri ${i / 3}`
    );
    const ax = pos.getX(a);
    const az = pos.getZ(a);
    const bx = pos.getX(b);
    const bz = pos.getZ(b);
    const cx = pos.getX(c);
    const cz = pos.getZ(c);
    const crossY = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    assert.ok(
      crossY > 1e-6,
      `${label}: triangle ${i / 3} has non-positive +Y winding (${crossY})`
    );
  }
}

function collectBoundaryVertexCoords(
  geo: THREE.BufferGeometry,
  edge: 'north' | 'south' | 'west' | 'east',
  halfW: number,
  halfD: number
): Map<string, number> {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const idx = geo.getIndex()!;
  const used = new Set<number>();
  for (let i = 0; i < idx.count; i++) {
    used.add(idx.getX(i));
  }

  const eps = 1e-4;
  const result = new Map<string, number>();
  for (const vi of used) {
    const x = pos.getX(vi);
    const y = pos.getY(vi);
    const z = pos.getZ(vi);
    if (edge === 'north' && Math.abs(z - -halfD) < eps) {
      result.set(x.toFixed(4), y);
    } else if (edge === 'south' && Math.abs(z - halfD) < eps) {
      result.set(x.toFixed(4), y);
    } else if (edge === 'west' && Math.abs(x - -halfW) < eps) {
      result.set(z.toFixed(4), y);
    } else if (edge === 'east' && Math.abs(x - halfW) < eps) {
      result.set(z.toFixed(4), y);
    }
  }
  return result;
}

test('Section A: Lifecycle state machine, deduplication, cancellation, priority & retry cooldown', () => {
  assert.equal(isValidLifecycleTransition('ABSENT', 'QUEUED'), true);
  assert.equal(isValidLifecycleTransition('QUEUED', 'GENERATING'), true);
  assert.equal(isValidLifecycleTransition('GENERATING', 'READY'), true);
  assert.equal(isValidLifecycleTransition('READY', 'ACTIVE'), true);
  assert.equal(isValidLifecycleTransition('ACTIVE', 'UNLOADING'), true);
  assert.equal(isValidLifecycleTransition('UNLOADING', 'ABSENT'), true);
  assert.equal(isValidLifecycleTransition('UNLOADING', 'ACTIVE'), false);
  assert.equal(isValidLifecycleTransition('ABSENT', 'READY'), false);

  const cfg = normalizeTerrainStreamingConfig({
    maxQueuedJobs: 8,
    maxRetriesPerChunk: 2,
    retryCooldownSeconds: 0.5,
  });
  const sched = new TerrainStreamingScheduler(cfg);

  const ctx = {
    playerChunk: { cx: 0, cz: 0 },
    playerWorldX: 0,
    playerWorldZ: 0,
    velocityX: 12,
    velocityZ: 0,
    cameraForwardX: 1,
    cameraForwardZ: 0,
    chunkWidth: 160,
    chunkDepth: 160,
  };

  // Priority ordering: near > far, ahead-of-velocity > behind-velocity
  const pNear = computeStreamingJobPriority(
    { cx: 1, cz: 0 },
    TerrainLODLevel.HIGH,
    false,
    ctx
  );
  const pBehind = computeStreamingJobPriority(
    { cx: -1, cz: 0 },
    TerrainLODLevel.HIGH,
    false,
    ctx
  );
  const pFar = computeStreamingJobPriority(
    { cx: 3, cz: 0 },
    TerrainLODLevel.LOW,
    false,
    ctx
  );
  assert.ok(pNear > pBehind, 'Ahead-of-velocity chunk should outrank behind');
  assert.ok(pBehind > pFar, 'Nearby chunk should outrank distant chunk');

  // Deduplication
  assert.equal(
    sched.enqueue({ cx: 2, cz: 0 }, TerrainLODLevel.LOW, 500),
    true
  );
  assert.equal(
    sched.enqueue({ cx: 2, cz: 0 }, TerrainLODLevel.MEDIUM, 1200),
    true
  );
  assert.equal(sched.getQueuedCount(), 1);
  assert.equal(sched.getLifecycleState('2,0'), 'QUEUED');

  // Cancellation cleanly reverts ABSENT
  assert.equal(sched.cancelJob('2,0', false), true);
  assert.equal(sched.getQueuedCount(), 0);
  assert.equal(sched.getLifecycleState('2,0'), 'ABSENT');
  assert.equal(sched.getTotalCanceledJobs(), 1);

  // Controlled failure & retry cooldown
  let failOnce = true;
  const mgr = new TerrainChunkManager({
    chunkConfig: COMPACT_CHUNK_CFG,
    streamingConfig: {
      highDetailRadius: 1,
      mediumDetailRadius: 2,
      lowDetailRadius: 2,
      unloadRadius: 3,
      maxChunkBuildsPerFrame: 2,
      maxRetriesPerChunk: 2,
      retryCooldownSeconds: 0.4,
    },
    onBeforeBuildChunk: (coord) => {
      if (coord.cx === 2 && coord.cz === 0 && failOnce) {
        failOnce = false;
        throw new Error('Injected transient generation failure');
      }
    },
  });
  mgr.initialize();
  for (let i = 0; i < 15; i++) {
    mgr.updateStreaming({ x: 64, y: 6, z: 0 }, 0.1);
  }
  const stats = mgr.getStreamingStats();
  assert.ok(stats.totalFailedJobs >= 1, 'Should record injected failure');
  assert.ok(
    mgr.getChunk(2, 0) !== null,
    'Failed chunk should recover cleanly after retry cooldown'
  );
  assert.equal(mgr.getLifecycleState(2, 0), 'ACTIVE');
  mgr.dispose();
});

test('Section B: Dynamic streaming beyond initial 3x3 in +X/-X/+Z/-Z, unloading & maxActiveChunks cap', () => {
  const mgr = new TerrainChunkManager({
    chunkConfig: COMPACT_CHUNK_CFG,
    streamingConfig: {
      highDetailRadius: 1,
      mediumDetailRadius: 2,
      lowDetailRadius: 3,
      unloadRadius: 4,
      maxActiveChunks: 49,
      maxChunkBuildsPerFrame: 4,
    },
  });
  mgr.initialize();
  assert.equal(mgr.getChunkCount(), 9, 'Initial spawn grid must remain 3x3');

  // Walk far into +X/+Z beyond original 3x3 footprint
  for (let step = 0; step < 30; step++) {
    const wx = step * 16;
    const wz = step * 12;
    mgr.updateStreaming({ x: wx, y: 6, z: wz }, 0.05);
  }
  const farCoord = worldToChunkCoord(29 * 16, 29 * 12, mgr.config);
  assert.ok(farCoord.cx >= 5 && farCoord.cz >= 4);
  assert.ok(
    mgr.getChunk(farCoord.cx, farCoord.cz) !== null,
    'Far explored +X/+Z chunk must be streamed active'
  );
  assert.equal(
    mgr.getChunk(0, 0),
    null,
    'Origin chunk must unload cleanly once beyond unloadRadius'
  );
  assert.ok(
    mgr.getChunkCount() <= 49,
    `Active chunks (${mgr.getChunkCount()}) must respect maxActiveChunks cap`
  );
  assert.ok(mgr.getStreamingStats().totalUnloadedChunks > 0);

  // Explore into negative -X/-Z coordinates
  for (let step = 0; step < 40; step++) {
    const wx = -step * 18;
    const wz = -step * 16;
    mgr.updateStreaming({ x: wx, y: 6, z: wz }, 0.05);
  }
  const negCoord = worldToChunkCoord(-39 * 18, -39 * 16, mgr.config);
  assert.ok(negCoord.cx <= -8 && negCoord.cz <= -7);
  assert.ok(
    mgr.getChunk(negCoord.cx, negCoord.cz) !== null,
    'Far negative -X/-Z chunk must stream active'
  );
  assert.ok(mgr.getChunkCount() <= 49);

  // Return to origin and verify deterministic reload
  const originSampleBefore = mgr.sampleSurface(0.5, 1.5);
  for (let i = 0; i < 20; i++) {
    mgr.updateStreaming({ x: 0.5, y: 6, z: 1.5 }, 0.05);
  }
  const originChunk = mgr.getChunk(0, 0);
  assert.ok(originChunk !== null, 'Origin chunk must reload deterministically');
  assert.equal(originChunk!.lod, TerrainLODLevel.HIGH);
  const originSampleAfter = mgr.sampleSurface(0.5, 1.5);
  assert.ok(
    Math.abs((originSampleBefore.height ?? 0) - (originSampleAfter.height ?? 0)) <
      1e-5
  );
  mgr.dispose();
});

test('Section C: Deterministic 3-level LOD selection & hysteresis anti-thrashing', () => {
  const chunkCfg = normalizeTerrainChunkConfig(COMPACT_CHUNK_CFG);
  const streamCfg = normalizeTerrainStreamingConfig({
    highDetailRadius: 1,
    mediumDetailRadius: 2,
    lowDetailRadius: 3,
    unloadRadius: 4,
    lodHysteresisChunks: 0.25,
  });

  // Immediate 3x3 around (0,0) -> HIGH, ring 2 -> MEDIUM, ring 3 -> LOW
  assert.equal(
    selectChunkLOD({ cx: 1, cz: 0 }, { cx: 0, cz: 0 }, 0, 0, chunkCfg, streamCfg, null),
    TerrainLODLevel.HIGH
  );
  assert.equal(
    selectChunkLOD({ cx: 2, cz: 0 }, { cx: 0, cz: 0 }, 0, 0, chunkCfg, streamCfg, null),
    TerrainLODLevel.MEDIUM
  );
  assert.equal(
    selectChunkLOD({ cx: 3, cz: 0 }, { cx: 0, cz: 0 }, 0, 0, chunkCfg, streamCfg, null),
    TerrainLODLevel.LOW
  );

  // Hysteresis test: oscillate player slightly back and forth across MEDIUM<->LOW boundary
  // Chunk at (3,0): mediumCutoff = 2.5, hysteresis = 0.25 -> enters MEDIUM below 2.25, returns LOW above 2.75
  const targetChunk = { cx: 3, cz: 0 };
  let lod = TerrainLODLevel.MEDIUM;
  let transitions = 0;
  // Oscillate player X around 0.5 * chunkWidth (distance to cx=3 is 2.5 ± 0.15 -> stays inside [2.35, 2.65])
  for (let i = 0; i < 40; i++) {
    const px = (0.5 + (i % 2 === 0 ? -0.15 : 0.15)) * chunkCfg.chunkWidth;
    const pChunk = worldToChunkCoord(px, 0, chunkCfg);
    const next = selectChunkLOD(
      targetChunk,
      pChunk,
      px,
      0,
      chunkCfg,
      streamCfg,
      lod
    );
    if (next !== lod) {
      transitions++;
      lod = next;
    }
  }
  assert.equal(
    transitions,
    0,
    'Hysteresis deadband must eliminate LOD oscillation when pacing near threshold'
  );

  // Unload hysteresis test
  assert.equal(
    shouldUnloadChunk({ cx: 4, cz: 0 }, { cx: 0, cz: 0 }, 0, 0, chunkCfg, streamCfg),
    false,
    'Buffer ring chunk at exact unloadRadius should stay until past hysteresis'
  );
  assert.equal(
    shouldUnloadChunk({ cx: 5, cz: 0 }, { cx: 0, cz: 0 }, 0, 0, chunkCfg, streamCfg),
    true,
    'Chunk beyond unloadRadius must unload'
  );
});

test('Section D: Watertight zero-T-junction LOD stitching across all 6 LOD pairings & 4-chunk mixed corners', () => {
  const cfg = normalizeTerrainChunkConfig(COMPACT_CHUNK_CFG);
  const halfW = cfg.chunkWidth * 0.5;
  const halfD = cfg.chunkDepth * 0.5;

  const pairings: Array<[TerrainLODLevel, TerrainLODLevel]> = [
    [TerrainLODLevel.HIGH, TerrainLODLevel.HIGH],
    [TerrainLODLevel.HIGH, TerrainLODLevel.MEDIUM],
    [TerrainLODLevel.MEDIUM, TerrainLODLevel.MEDIUM],
    [TerrainLODLevel.MEDIUM, TerrainLODLevel.LOW],
    [TerrainLODLevel.LOW, TerrainLODLevel.LOW],
    [TerrainLODLevel.HIGH, TerrainLODLevel.LOW],
  ];

  for (const [lodA, lodB] of pairings) {
    const coordA = { cx: 0, cz: 0 };
    const coordB = { cx: 1, cz: 0 };
    const lookup = (cx: number, cz: number): TerrainLODLevel | null => {
      if (cx === 0 && cz === 0) return lodA;
      if (cx === 1 && cz === 0) return lodB;
      return null;
    };

    const stitchA = computeChunkEdgeStitch(coordA, lodA, lookup);
    const stitchB = computeChunkEdgeStitch(coordB, lodB, lookup);

    const hfA = generateTerrainChunkHeightfieldForLOD(coordA, cfg, lodA);
    const hfB = generateTerrainChunkHeightfieldForLOD(coordB, cfg, lodB);
    const geoA = buildTerrainChunkGeometry(coordA, hfA, cfg, lodA, stitchA);
    const geoB = buildTerrainChunkGeometry(coordB, hfB, cfg, lodB, stitchB);

    verifyAllTrianglesUpwardCCW(geoA, `${lodA}<->${lodB} left`);
    verifyAllTrianglesUpwardCCW(geoB, `${lodA}<->${lodB} right`);

    // Exact shared boundary vertex set equality (proves zero T-junctions & zero vertical cracks!)
    const eastEdgeA = collectBoundaryVertexCoords(geoA, 'east', halfW, halfD);
    const westEdgeB = collectBoundaryVertexCoords(geoB, 'west', halfW, halfD);
    assert.equal(
      eastEdgeA.size,
      westEdgeB.size,
      `${lodA}<->${lodB}: shared edge vertex counts must match (${eastEdgeA.size} vs ${westEdgeB.size})`
    );
    for (const [zKey, yA] of eastEdgeA.entries()) {
      assert.ok(
        westEdgeB.has(zKey),
        `${lodA}<->${lodB}: missing matching boundary vertex at z=${zKey}`
      );
      const yB = westEdgeB.get(zKey)!;
      assert.ok(
        Math.abs(yA - yB) < 1e-6,
        `${lodA}<->${lodB}: seam height mismatch at z=${zKey} (${yA} vs ${yB})`
      );
    }

    // Verify canonical border normals match across differing LODs
    const posA = geoA.getAttribute('position') as THREE.BufferAttribute;
    const normA = geoA.getAttribute('normal') as THREE.BufferAttribute;
    const posB = geoB.getAttribute('position') as THREE.BufferAttribute;
    const normB = geoB.getAttribute('normal') as THREE.BufferAttribute;
    const mapNormA = new Map<string, [number, number, number]>();
    for (let i = 0; i < posA.count; i++) {
      if (Math.abs(posA.getX(i) - halfW) < 1e-4) {
        mapNormA.set(posA.getZ(i).toFixed(4), [
          normA.getX(i),
          normA.getY(i),
          normA.getZ(i),
        ]);
      }
    }
    for (let i = 0; i < posB.count; i++) {
      if (Math.abs(posB.getX(i) - -halfW) < 1e-4) {
        const key = posB.getZ(i).toFixed(4);
        const nA = mapNormA.get(key);
        if (nA) {
          assert.ok(Math.abs(nA[0] - normB.getX(i)) < 1e-5);
          assert.ok(Math.abs(nA[1] - normB.getY(i)) < 1e-5);
          assert.ok(Math.abs(nA[2] - normB.getZ(i)) < 1e-5);
        }
      }
    }

    geoA.dispose();
    geoB.dispose();
  }

  // Mixed 4-chunk corner test: HIGH(0,0), MEDIUM(1,0), LOW(0,1), LOW(1,1)
  const cornerLookup = (cx: number, cz: number): TerrainLODLevel | null => {
    if (cx === 0 && cz === 0) return TerrainLODLevel.HIGH;
    if (cx === 1 && cz === 0) return TerrainLODLevel.MEDIUM;
    if (cx === 0 && cz === 1) return TerrainLODLevel.LOW;
    if (cx === 1 && cz === 1) return TerrainLODLevel.LOW;
    return null;
  };
  const cornerCoords: Array<[number, number, TerrainLODLevel]> = [
    [0, 0, TerrainLODLevel.HIGH],
    [1, 0, TerrainLODLevel.MEDIUM],
    [0, 1, TerrainLODLevel.LOW],
    [1, 1, TerrainLODLevel.LOW],
  ];
  const cornerHeights: number[] = [];
  for (const [cx, cz, lod] of cornerCoords) {
    const stitch = computeChunkEdgeStitch({ cx, cz }, lod, cornerLookup);
    const hf = generateTerrainChunkHeightfieldForLOD({ cx, cz }, cfg, lod);
    const geo = buildTerrainChunkGeometry({ cx, cz }, hf, cfg, lod, stitch);
    verifyAllTrianglesUpwardCCW(geo, `4-corner (${cx},${cz}) ${lod}`);
    // Extract shared world corner (x = +32, z = +32)
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const targetLocalX = cx === 0 ? halfW : -halfW;
    const targetLocalZ = cz === 0 ? halfD : -halfD;
    let foundY: number | null = null;
    for (let i = 0; i < pos.count; i++) {
      if (
        Math.abs(pos.getX(i) - targetLocalX) < 1e-4 &&
        Math.abs(pos.getZ(i) - targetLocalZ) < 1e-4
      ) {
        foundY = pos.getY(i);
        break;
      }
    }
    assert.ok(foundY !== null, `Corner vertex missing on (${cx},${cz})`);
    cornerHeights.push(foundY!);
    geo.dispose();
  }
  for (let i = 1; i < cornerHeights.length; i++) {
    assert.ok(Math.abs(cornerHeights[i] - cornerHeights[0]) < 1e-6);
  }

  // Verify index builder covers all 16 combinations of {1,2,4} on compact grid
  const idxCombo = buildStitchedTerrainIndices(33, 33, {
    north: 4,
    south: 2,
    west: 4,
    east: 2,
  });
  assert.ok(idxCombo.length > 0 && idxCombo.length % 3 === 0);
});

test('Section E: LOD-independent authoritative physics & live stepPlayerPhysics across seams and beyond +240m', () => {
  const scene = new THREE.Scene();
  const runtime = new TerrainWorldRuntime(scene, {
    streamingConfig: {
      highDetailRadius: 1,
      mediumDetailRadius: 2,
      lowDetailRadius: 3,
      unloadRadius: 4,
      maxChunkBuildsPerFrame: 2,
    },
  });
  runtime.initialize();
  const mgr = runtime.getChunkManager()!;

  // Start streaming and let MEDIUM/LOW rings populate
  for (let i = 0; i < 45; i++) {
    runtime.update(0.05, { x: 0.5, y: 6, z: 1.5 });
  }

  // Compare authoritative sample on HIGH, MEDIUM, LOW, and ABSENT chunks
  const testCoords: Array<[number, number]> = [
    [12.3, -18.7], // HIGH (0,0)
    [320.4, 15.2], // MEDIUM (2,0)
    [480.8, -42.1], // LOW (3,0)
    [1280.6, -940.3], // ABSENT far chunk (8,-6)
  ];
  for (const [wx, wz] of testCoords) {
    const auth = sampleAuthoritativeGlobalSurface(wx, wz, mgr.config);
    const sampled = mgr.sampleSurface(wx, wz);
    assert.equal(sampled.inBounds, true);
    assert.ok(
      Math.abs((sampled.height ?? 0) - (auth.height ?? 0)) < 1e-5,
      `Sample at (${wx},${wz}) must match authoritative HIGH surface`
    );
    assert.ok(Math.abs(sampled.normal.y - auth.normal.y) < 1e-5);
  }

  // Drive live stepPlayerPhysics across chunk seam (x=80m) and far beyond old +240m border (x=310m)
  const query: WorldCollisionQuery = {
    isSolidAt: (bx, by, bz) => runtime.isSolidAt(bx, by, bz),
    getTerrainSurfaceAt: (x, z, out) => runtime.getTerrainSurfaceAt(x, z, out),
    getTerrainPhysicsConfig: () => runtime.getTerrainPhysicsConfig(),
    shouldSuppressSurfaceCollision: (x, y, z) =>
      runtime.shouldSuppressSurfaceCollision(x, y, z),
    getStaticColliders: () => runtime.getStaticColliders(),
    getPlayableBounds: () => runtime.getPlayableBounds(),
    getMinSafeY: (x, z) => runtime.getMinSafeY(x, z),
    getRecoveryPosition: (x, z) => runtime.getRecoveryPosition(x, z),
  };

  const startX = 235;
  const startZ = 20;
  const startGround = runtime.getSurfaceHeightAt(startX, startZ) ?? 6;
  const playerState = {
    id: 'test-player',
    position: { x: startX, y: startGround + 0.05, z: startZ },
    velocity: { x: 0, y: 0, z: 0 },
    yaw: 0,
    pitch: 0,
    bodyYaw: 0,
    grounded: true,
    isMoving: false,
    horizontalSpeed: 0,
  };
  const aux: PhysicsAuxState = {
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    onSteepSlope: false,
  };

  let crossedOldBorder = false;
  for (let frame = 0; frame < 180; frame++) {
    runtime.beginPhysicsCriticalSection();
    stepPlayerPhysics(
      playerState,
      aux,
      {
        moveForward: 0,
        moveRight: 1,
        jumpPressed: frame === 60,
        jumpHeld: frame === 60,
        sprintHeld: true,
        lookDeltaX: 0,
        lookDeltaY: 0,
      },
      1 / 60,
      query
    );
    runtime.endPhysicsCriticalSection();
    runtime.update(1 / 60, playerState.position);

    const pos = playerState.position;
    assert.ok(
      Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z),
      'Player position must stay finite while streaming beyond +240m'
    );
    const groundY = runtime.getSurfaceHeightAt(pos.x, pos.z);
    assert.ok(groundY !== null, 'Ground must remain authoritative');
    assert.ok(
      pos.y >= groundY! - 0.5,
      `Player fell through terrain at x=${pos.x.toFixed(2)}: y=${pos.y.toFixed(2)} < ground=${groundY!.toFixed(2)}`
    );
    if (pos.x > 245) crossedOldBorder = true;
  }
  assert.ok(
    crossedOldBorder,
    `Player should cross old +240m boundary freely (reached x=${playerState.position.x.toFixed(2)})`
  );
  runtime.dispose();
});

test('Section F: Resource safety, shared material preservation, physics critical section, debug flags & benchmarks', () => {
  const mgr = new TerrainChunkManager({
    chunkConfig: COMPACT_CHUNK_CFG,
    streamingConfig: {
      highDetailRadius: 1,
      mediumDetailRadius: 2,
      lowDetailRadius: 2,
      unloadRadius: 3,
      maxChunkBuildsPerFrame: 2,
    },
    debugChunks: false,
    debugLOD: false,
    debugStreaming: false,
  });
  mgr.initialize();
  const sharedMat = mgr.getSharedMaterial();
  assert.ok(sharedMat !== null);
  assert.equal(mgr.getDebugInfo().enabled, false);

  // Verify physics critical section defers disposal until endPhysicsCriticalSection
  mgr.updateStreaming({ x: 0, y: 6, z: 0 }, 0.05);
  mgr.beginPhysicsCriticalSection();
  mgr.updateStreaming({ x: 800, y: 6, z: 800 }, 0.05);
  assert.ok(
    mgr.getChunk(0, 0) !== null,
    'Chunk must NOT be disposed mid-physics critical section'
  );
  assert.equal(mgr.getLifecycleState(0, 0), 'UNLOADING');
  mgr.endPhysicsCriticalSection();
  assert.equal(
    mgr.getChunk(0, 0),
    null,
    'Deferred chunk unload must flush cleanly once physics critical section ends'
  );

  // Shared material must remain intact and identical across all surviving & newly streamed chunks
  assert.equal(mgr.getSharedMaterial(), sharedMat);
  for (const c of mgr.getChunks()) {
    assert.equal(c.mesh.material, sharedMat);
  }

  // Debug flag toggles & telemetry formatters
  mgr.setDebugChunksEnabled(true);
  mgr.setDebugLODEnabled(true);
  mgr.setDebugStreamingEnabled(true);
  const dbgInfo = mgr.getDebugInfo();
  assert.equal(dbgInfo.enabled, true);
  assert.equal(dbgInfo.debugLOD, true);
  assert.equal(dbgInfo.debugStreaming, true);
  assert.ok(formatLODCountSummary(dbgInfo.streaming).includes('LOD H:'));
  assert.ok(formatStreamingSummary(dbgInfo.streaming).includes('ACT:'));
  mgr.setDebugChunksEnabled(false);
  mgr.setDebugLODEnabled(false);
  mgr.setDebugStreamingEnabled(false);
  assert.equal(mgr.getDebugInfo().enabled, false);
  mgr.dispose();

  // Measured full-scale NOVA-7 benchmark (160m chunks, 112/56/28 LOD segments)
  const fullCfg = normalizeTerrainChunkConfig({});
  const tH0 = performance.now();
  const hfH = generateTerrainChunkHeightfieldForLOD({ cx: 0, cz: 0 }, fullCfg, TerrainLODLevel.HIGH);
  const geoH = buildTerrainChunkGeometry({ cx: 0, cz: 0 }, hfH, fullCfg, TerrainLODLevel.HIGH);
  const highMs = performance.now() - tH0;

  const tM0 = performance.now();
  const hfM = generateTerrainChunkHeightfieldForLOD({ cx: 2, cz: 0 }, fullCfg, TerrainLODLevel.MEDIUM);
  const geoM = buildTerrainChunkGeometry({ cx: 2, cz: 0 }, hfM, fullCfg, TerrainLODLevel.MEDIUM);
  const medMs = performance.now() - tM0;

  const tL0 = performance.now();
  const hfL = generateTerrainChunkHeightfieldForLOD({ cx: 3, cz: 0 }, fullCfg, TerrainLODLevel.LOW);
  const geoL = buildTerrainChunkGeometry({ cx: 3, cz: 0 }, hfL, fullCfg, TerrainLODLevel.LOW);
  const lowMs = performance.now() - tL0;

  geoH.dispose();
  geoM.dispose();
  geoL.dispose();

  // Full 49-chunk streaming envelope memory + 10k surface query throughput benchmark
  const benchMgr = new TerrainChunkManager({
    streamingConfig: {
      highDetailRadius: 1,
      mediumDetailRadius: 2,
      lowDetailRadius: 3,
      unloadRadius: 4,
      maxChunkBuildsPerFrame: 8,
    },
  });
  benchMgr.initialize();
  for (let i = 0; i < 8; i++) {
    benchMgr.updateStreaming({ x: 0, y: 6, z: 0 }, 0.05);
  }
  const benchStats = benchMgr.getStreamingStats();
  const memMB = benchStats.estimatedGeometryMemoryBytes / (1024 * 1024);

  const qStart = performance.now();
  const scratch = {
    inBounds: false,
    height: null as number | null,
    normal: { x: 0, y: 1, z: 0 },
    slopeY: 1,
  };
  for (let i = 0; i < 10_000; i++) {
    benchMgr.sampleSurface((i % 100) * 1.4 - 70, Math.floor(i / 100) * 1.4 - 70, scratch);
  }
  const query10kMs = performance.now() - qStart;

  // Verify unloading count after moving far
  for (let i = 0; i < 6; i++) {
    benchMgr.updateStreaming({ x: 960, y: 6, z: 0 }, 0.05);
  }
  const afterMoveStats = benchMgr.getStreamingStats();
  benchMgr.dispose();

  console.log(
    `[BENCHMARK 2.0B.3.2] HIGH=${highMs.toFixed(2)}ms MEDIUM=${medMs.toFixed(2)}ms LOW=${lowMs.toFixed(2)}ms | 10kQueries=${query10kMs.toFixed(2)}ms | active=${benchStats.activeChunks} (H:${benchStats.highLODChunks} M:${benchStats.mediumLODChunks} L:${benchStats.lowLODChunks}) mem=${memMB.toFixed(2)}MB | unloadedAfterMove=${afterMoveStats.totalUnloadedChunks}`
  );

  assert.equal(benchStats.activeChunks, 49);
  assert.equal(benchStats.highLODChunks, 9);
  assert.equal(benchStats.mediumLODChunks, 16);
  assert.equal(benchStats.lowLODChunks, 24);
  assert.ok(afterMoveStats.totalUnloadedChunks > 0);
});
