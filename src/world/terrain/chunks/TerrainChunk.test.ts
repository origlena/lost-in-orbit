/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import * as THREE from 'three';
import { InputSnapshot, PlayerState } from '../../../engine/types';
import { PhysicsAuxState, stepPlayerPhysics } from '../../../player/VoxelPhysics';
import {
  DEFAULT_TERRAIN_CHUNK_CONFIG,
  chunkLocalToWorld,
  getChunkBounds,
  getChunkCenterWorld,
  getChunkVertexWorldCoords,
  normalizeTerrainChunkConfig,
  worldToChunkCoord,
  worldToChunkLocal,
} from './TerrainChunkConfig';
import { generateTerrainChunkHeightfield } from './TerrainChunkGenerator';
import { buildTerrainChunkGeometry } from './TerrainChunkGeometry';
import { TerrainChunkManager } from './TerrainChunkManager';
import { TerrainWorldRuntime } from '../TerrainWorldRuntime';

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
    id: 'test-chunk-player',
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

test('Chunk coordinate mapping handles origin, positive/negative chunks, boundaries, and local round-trips', () => {
  const cfg = DEFAULT_TERRAIN_CHUNK_CONFIG; // 160x160, origin center (0,0)

  // Origin & interior of (0, 0)
  assert.deepEqual(worldToChunkCoord(0, 0, cfg), { cx: 0, cz: 0 });
  assert.deepEqual(worldToChunkCoord(-79.99, 79.99, cfg), { cx: 0, cz: 0 });

  // Half-open boundary rules: [-80, +80) belongs to cx=0; +80 belongs to cx=1; -80.001 belongs to cx=-1
  assert.deepEqual(worldToChunkCoord(-80, 0, cfg), { cx: 0, cz: 0 });
  assert.deepEqual(worldToChunkCoord(80, 0, cfg), { cx: 1, cz: 0 });
  assert.deepEqual(worldToChunkCoord(-80.001, 0, cfg), { cx: -1, cz: 0 });
  assert.deepEqual(worldToChunkCoord(0, -80.001, cfg), { cx: 0, cz: -1 });
  assert.deepEqual(worldToChunkCoord(0, 80, cfg), { cx: 0, cz: 1 });

  // Positive & negative chunk centers
  assert.deepEqual(worldToChunkCoord(160, 160, cfg), { cx: 1, cz: 1 });
  assert.deepEqual(worldToChunkCoord(-160, -160, cfg), { cx: -1, cz: -1 });

  // Bounds & centers
  assert.deepEqual(getChunkCenterWorld({ cx: -1, cz: 1 }, cfg), {
    x: -160,
    z: 160,
  });
  assert.deepEqual(getChunkBounds({ cx: 1, cz: -1 }, cfg), {
    minX: 80,
    maxX: 240,
    minZ: -240,
    maxZ: -80,
    centerX: 160,
    centerZ: -160,
  });

  // World <-> chunk local round-trip across positive & negative chunks
  const probes = [
    { cx: 0, cz: 0, wx: 12.5, wz: -41.25 },
    { cx: 1, cz: -1, wx: 215.75, wz: -95.5 },
    { cx: -1, cz: 1, wx: -188.125, wz: 229.875 },
  ];
  for (const p of probes) {
    const local = worldToChunkLocal(p.wx, p.wz, { cx: p.cx, cz: p.cz }, cfg);
    const back = chunkLocalToWorld(
      local.localX,
      local.localZ,
      { cx: p.cx, cz: p.cz },
      cfg
    );
    assert.ok(Math.abs(back.worldX - p.wx) < 1e-9);
    assert.ok(Math.abs(back.worldZ - p.wz) < 1e-9);
  }

  // Integer lattice vertex equivalence along shared E/W edge x = 80
  for (let iz = 0; iz <= cfg.resolution; iz++) {
    const vLeft = getChunkVertexWorldCoords({ cx: 0, cz: 0 }, cfg.resolution, iz, cfg);
    const vRight = getChunkVertexWorldCoords({ cx: 1, cz: 0 }, 0, iz, cfg);
    assert.equal(vLeft.worldX, vRight.worldX);
    assert.equal(vLeft.worldZ, vRight.worldZ);
  }
});

test('Chunk terrain generation is deterministic and bit-for-bit identical across shared edges', () => {
  const cfg = normalizeTerrainChunkConfig({ seed: 44209 });
  const a1 = generateTerrainChunkHeightfield({ cx: 1, cz: -1 }, cfg);
  const a2 = generateTerrainChunkHeightfield({ cx: 1, cz: -1 }, cfg);
  const altSeed = generateTerrainChunkHeightfield(
    { cx: 1, cz: -1 },
    normalizeTerrainChunkConfig({ seed: 77819 })
  );

  assert.equal(a1.heights.length, (cfg.resolution + 1) * (cfg.resolution + 1));
  assert.deepEqual(Array.from(a1.heights), Array.from(a2.heights));

  let diffCount = 0;
  for (let i = 0; i < a1.heights.length; i++) {
    if (Math.abs(a1.heights[i] - altSeed.heights[i]) > 1e-4) {
      diffCount++;
    }
  }
  assert.ok(diffCount > 500, 'Different seeds must produce distinct chunk heights');

  const center = generateTerrainChunkHeightfield({ cx: 0, cz: 0 }, cfg);
  const east = generateTerrainChunkHeightfield({ cx: 1, cz: 0 }, cfg);
  const cols = cfg.resolution + 1;
  for (let iz = 0; iz < cols; iz++) {
    const hCenterEastEdge = center.heights[iz * cols + cfg.resolution];
    const hEastWestEdge = east.heights[iz * cols + 0];
    assert.equal(
      hCenterEastEdge,
      hEastWestEdge,
      `Shared edge height mismatch at row ${iz}`
    );
  }
});

test('Neighboring chunk geometries match exactly in world position, height, normal, and vertex color across all edges and 4-chunk corners', () => {
  const cfg = DEFAULT_TERRAIN_CHUNK_CONFIG; // 160x160, res=112
  const res = cfg.resolution;
  const cols = res + 1;

  const chunks = new Map<
    string,
    {
      cx: number;
      cz: number;
      geo: THREE.BufferGeometry;
      centerX: number;
      centerZ: number;
    }
  >();

  for (let cz = -1; cz <= 1; cz++) {
    for (let cx = -1; cx <= 1; cx++) {
      const field = generateTerrainChunkHeightfield({ cx, cz }, cfg);
      const geo = buildTerrainChunkGeometry({ cx, cz }, field, cfg);
      const c = getChunkCenterWorld({ cx, cz }, cfg);
      chunks.set(`${cx},${cz}`, { cx, cz, geo, centerX: c.x, centerZ: c.z });
    }
  }

  let maxPosDiff = 0;
  let maxHeightDiff = 0;
  let maxNormalDiff = 0;
  let maxColorDiff = 0;

  const readVert = (
    c: { geo: THREE.BufferGeometry; centerX: number; centerZ: number },
    ix: number,
    iz: number
  ) => {
    const idx = iz * cols + ix;
    const pos = c.geo.getAttribute('position') as THREE.BufferAttribute;
    const norm = c.geo.getAttribute('normal') as THREE.BufferAttribute;
    const col = c.geo.getAttribute('color') as THREE.BufferAttribute;
    return {
      wx: pos.getX(idx) + c.centerX,
      wy: pos.getY(idx),
      wz: pos.getZ(idx) + c.centerZ,
      nx: norm.getX(idx),
      ny: norm.getY(idx),
      nz: norm.getZ(idx),
      r: col.getX(idx),
      g: col.getY(idx),
      b: col.getZ(idx),
    };
  };

  // Check all 4 cardinal borders around center chunk (0,0) plus outer borders (-1->0, 0->1 across all rows/cols)
  for (let cz = -1; cz <= 1; cz++) {
    for (let cx = -1; cx <= 1; cx++) {
      const cur = chunks.get(`${cx},${cz}`)!;
      if (cx < 1) {
        const right = chunks.get(`${cx + 1},${cz}`)!;
        for (let iz = 0; iz <= res; iz++) {
          const a = readVert(cur, res, iz);
          const b = readVert(right, 0, iz);
          maxPosDiff = Math.max(
            maxPosDiff,
            Math.abs(a.wx - b.wx),
            Math.abs(a.wz - b.wz)
          );
          maxHeightDiff = Math.max(maxHeightDiff, Math.abs(a.wy - b.wy));
          maxNormalDiff = Math.max(
            maxNormalDiff,
            Math.abs(a.nx - b.nx),
            Math.abs(a.ny - b.ny),
            Math.abs(a.nz - b.nz)
          );
          maxColorDiff = Math.max(
            maxColorDiff,
            Math.abs(a.r - b.r),
            Math.abs(a.g - b.g),
            Math.abs(a.b - b.b)
          );
        }
      }
      if (cz < 1) {
        const south = chunks.get(`${cx},${cz + 1}`)!;
        for (let ix = 0; ix <= res; ix++) {
          const a = readVert(cur, ix, res);
          const b = readVert(south, ix, 0);
          maxPosDiff = Math.max(
            maxPosDiff,
            Math.abs(a.wx - b.wx),
            Math.abs(a.wz - b.wz)
          );
          maxHeightDiff = Math.max(maxHeightDiff, Math.abs(a.wy - b.wy));
          maxNormalDiff = Math.max(
            maxNormalDiff,
            Math.abs(a.nx - b.nx),
            Math.abs(a.ny - b.ny),
            Math.abs(a.nz - b.nz)
          );
          maxColorDiff = Math.max(
            maxColorDiff,
            Math.abs(a.r - b.r),
            Math.abs(a.g - b.g),
            Math.abs(a.b - b.b)
          );
        }
      }
    }
  }

  // Check all four 4-chunk corner intersections: (-80,-80), (80,-80), (-80,80), (80,80)
  for (const [bx, bz] of [
    [-1, -1],
    [0, -1],
    [-1, 0],
    [0, 0],
  ] as const) {
    const nw = readVert(chunks.get(`${bx},${bz}`)!, res, res);
    const ne = readVert(chunks.get(`${bx + 1},${bz}`)!, 0, res);
    const sw = readVert(chunks.get(`${bx},${bz + 1}`)!, res, 0);
    const se = readVert(chunks.get(`${bx + 1},${bz + 1}`)!, 0, 0);
    for (const peer of [ne, sw, se]) {
      maxPosDiff = Math.max(
        maxPosDiff,
        Math.abs(nw.wx - peer.wx),
        Math.abs(nw.wz - peer.wz)
      );
      maxHeightDiff = Math.max(maxHeightDiff, Math.abs(nw.wy - peer.wy));
      maxNormalDiff = Math.max(
        maxNormalDiff,
        Math.abs(nw.nx - peer.nx),
        Math.abs(nw.ny - peer.ny),
        Math.abs(nw.nz - peer.nz)
      );
      maxColorDiff = Math.max(
        maxColorDiff,
        Math.abs(nw.r - peer.r),
        Math.abs(nw.g - peer.g),
        Math.abs(nw.b - peer.b)
      );
    }
  }

  assert.ok(maxPosDiff < 1e-6, `Expected 0 position seam diff, got ${maxPosDiff}`);
  assert.ok(maxHeightDiff < 1e-6, `Expected 0 height seam diff, got ${maxHeightDiff}`);
  assert.ok(maxNormalDiff < 1e-6, `Expected 0 normal seam diff, got ${maxNormalDiff}`);
  assert.ok(maxColorDiff < 1e-6, `Expected 0 color seam diff, got ${maxColorDiff}`);

  for (const c of chunks.values()) {
    c.geo.dispose();
  }
});

test('Chunk BufferGeometry has valid attributes, bounds, non-degenerate triangles, and CCW +Y winding', () => {
  const cfg = DEFAULT_TERRAIN_CHUNK_CONFIG;
  const field = generateTerrainChunkHeightfield({ cx: -1, cz: 1 }, cfg);
  const geo = buildTerrainChunkGeometry({ cx: -1, cz: 1 }, field, cfg);

  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const col = geo.getAttribute('color') as THREE.BufferAttribute;
  const idx = geo.getIndex();

  assert.ok(pos && norm && uv && col && idx);
  assert.equal(pos.count, 113 * 113); // 12,769 vertices per chunk
  assert.equal(idx.count, 112 * 112 * 6); // 25,088 triangles * 3 = 75,264 indices
  assert.ok(geo.boundingBox && geo.boundingSphere);

  for (let i = 0; i < pos.count; i++) {
    assert.ok(
      Number.isFinite(pos.getX(i)) &&
        Number.isFinite(pos.getY(i)) &&
        Number.isFinite(pos.getZ(i))
    );
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);
    const len = Math.hypot(nx, ny, nz);
    assert.ok(Math.abs(len - 1) < 1e-5, 'Vertex normal must be unit length');
    assert.ok(ny > 0, 'Terrain normal must face upward (+Y)');
    assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1);
    assert.ok(uv.getY(i) >= 0 && uv.getY(i) <= 1);
    assert.ok(col.getX(i) >= 0 && col.getX(i) <= 1);
  }

  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const cross = new THREE.Vector3();

  for (let t = 0; t < idx.count; t += 3) {
    va.fromBufferAttribute(pos, idx.getX(t));
    vb.fromBufferAttribute(pos, idx.getX(t + 1));
    vc.fromBufferAttribute(pos, idx.getX(t + 2));
    e1.subVectors(vb, va);
    e2.subVectors(vc, va);
    cross.crossVectors(e1, e2);
    assert.ok(cross.y > 1e-6, 'Every triangle must be non-degenerate and CCW +Y');
  }

  geo.dispose();
});

test('Cross-chunk surface sampling stays continuous across edges, corners, and matches mesh raycasts', () => {
  const scene = new THREE.Scene();
  const runtime = new TerrainWorldRuntime(scene);
  runtime.initialize();

  const probes: Array<[number, number]> = [
    [0, 0],
    [-160, -160],
    [160, 160],
    [80, -37.5],
    [-80, 44.25],
    [42.5, 80],
    [-21.5, -80],
    [80, 80],
    [-80, -80],
    [-239.5, 239.5],
  ];

  const raycaster = new THREE.Raycaster();
  const meshes = runtime.getChunkManager()!.getChunks().map((c) => c.mesh);
  for (const m of meshes) {
    m.updateMatrixWorld(true);
  }

  for (const [x, z] of probes) {
    const s = runtime.getSurfaceAt(x, z);
    assert.ok(s && s.height !== null, `Expected valid sample at (${x}, ${z})`);
    assert.ok(Number.isFinite(s.height));
    assert.ok(s.normal.y > 0.3);

    raycaster.set(new THREE.Vector3(x, 80, z), new THREE.Vector3(0, -1, 0));
    const hits = raycaster.intersectObjects(meshes, false);
    assert.ok(hits.length >= 1, `Raycast should hit chunk mesh at (${x}, ${z})`);
    assert.ok(
      Math.abs(hits[0].point.y - s.height) < 1e-3,
      `Raycast height ${hits[0].point.y} differs from sample ${s.height} at (${x},${z})`
    );
  }

  // Boundary height/normal continuity across x = 80 and z = -80
  const eps = 1e-3;
  const left = runtime.getSurfaceAt(80 - eps, 18.4)!;
  const right = runtime.getSurfaceAt(80 + eps, 18.4)!;
  assert.ok(Math.abs(left.height! - right.height!) < 0.01);
  const dotLR =
    left.normal.x * right.normal.x +
    left.normal.y * right.normal.y +
    left.normal.z * right.normal.z;
  assert.ok(dotLR > 0.995);

  // Out-of-bounds outside [-240, 240]
  assert.equal(runtime.getSurfaceAt(241, 0), null);
  assert.equal(runtime.getSurfaceAt(0, -241), null);

  runtime.dispose();
});

test('TerrainChunkManager creates bounded 3x3 world, shares single material, toggles debug cleanly, and disposes completely', () => {
  const scene = new THREE.Scene();
  const manager = new TerrainChunkManager({ debugChunks: false });
  manager.initialize(scene);

  assert.equal(manager.getChunkCount(), 9);
  assert.deepEqual(manager.getWorldBounds(), {
    minX: -240,
    maxX: 240,
    minZ: -240,
    maxZ: 240,
  });
  assert.deepEqual(manager.getPlayableBounds(), {
    minX: -238,
    maxX: 238,
    minZ: -238,
    maxZ: 238,
  });

  // Idempotent initialize does not duplicate chunks or meshes
  manager.initialize(scene);
  assert.equal(manager.getChunkCount(), 9);
  assert.equal(manager.group.children.length, 9);

  // Single shared material instance + exact positions + expected mesh names
  const chunks = manager.getChunks();
  const sharedMat = chunks[0].mesh.material;
  for (const chunk of chunks) {
    assert.strictEqual(chunk.mesh.material, sharedMat);
    assert.equal(chunk.mesh.position.x, chunk.coord.cx * 160);
    assert.equal(chunk.mesh.position.z, chunk.coord.cz * 160);
    if (chunk.coord.cx === 0 && chunk.coord.cz === 0) {
      assert.equal(chunk.mesh.name, 'nova7_terrain_mesh');
    } else {
      assert.equal(
        chunk.mesh.name,
        `nova7_terrain_chunk_${chunk.coord.cx}_${chunk.coord.cz}`
      );
    }
  }

  // Debug mode off -> zero debug nodes
  assert.equal(scene.getObjectByName('nova7_terrain_debug_chunks'), undefined);

  // Debug mode toggle ON -> adds boundary helper group; toggle OFF -> removes cleanly
  manager.setDebugChunksEnabled(true);
  const dbg = scene.getObjectByName('nova7_terrain_debug_chunks');
  assert.ok(dbg);
  assert.equal(dbg.children.length, 9);

  manager.setDebugChunksEnabled(false);
  assert.equal(scene.getObjectByName('nova7_terrain_debug_chunks'), undefined);
  assert.equal(manager.group.children.length, 9);

  // Dispose tracking
  let matDisposed = false;
  const origMatDispose = (sharedMat as THREE.Material).dispose.bind(sharedMat);
  (sharedMat as THREE.Material).dispose = () => {
    matDisposed = true;
    origMatDispose();
  };
  let geosDisposed = 0;
  for (const chunk of chunks) {
    const orig = chunk.geometry.dispose.bind(chunk.geometry);
    chunk.geometry.dispose = () => {
      geosDisposed++;
      orig();
    };
  }

  manager.dispose(scene);
  manager.dispose(scene); // double-dispose safety
  assert.equal(manager.isDisposed, true);
  assert.equal(matDisposed, true);
  assert.equal(geosDisposed, 9);
  assert.equal(scene.getObjectByName('nova7_terrain_chunks'), undefined);
  assert.throws(() => manager.initialize(scene));
});

test('Player physics walks and jumps seamlessly across E/W, N/S, and 4-chunk corner boundaries without seams or sinks', () => {
  const scene = new THREE.Scene();
  const runtime = new TerrainWorldRuntime(scene);
  runtime.initialize();

  // 1. Walk East across x = 80 boundary from (0,0) -> (1,0)
  const startEW = runtime.getSurfaceHeightAt(75, 10)!;
  const playerEW = createTestPlayer(75, startEW, 10);
  playerEW.yaw = -Math.PI * 0.5; // forward moves toward +X
  const auxEW: PhysicsAuxState = { coyoteTimer: 0, jumpBufferTimer: 0 };

  let ewGrounded = 0;
  for (let i = 0; i < 150; i++) {
    stepPlayerPhysics(
      playerEW,
      auxEW,
      createEmptyInput({ moveForward: 1, sprintHeld: true }),
      1 / 60,
      runtime
    );
    const expectedH = runtime.getSurfaceHeightAt(
      playerEW.position.x,
      playerEW.position.z
    )!;
    assert.ok(
      playerEW.position.y >= expectedH - 1e-4,
      'Player must not sink when crossing E/W chunk boundary'
    );
    if (playerEW.grounded) ewGrounded++;
  }
  assert.ok(playerEW.position.x > 84, `Expected player to cross x=80 into chunk (1,0), got x=${playerEW.position.x}`);
  assert.ok(ewGrounded > 135, 'Crossing E/W seam must remain stably grounded');

  // 2. Walk North across z = -80 boundary from (0,0) -> (0,-1)
  const startNS = runtime.getSurfaceHeightAt(12, -75)!;
  const playerNS = createTestPlayer(12, startNS, -75);
  playerNS.yaw = 0; // forward moves toward -Z
  const auxNS: PhysicsAuxState = { coyoteTimer: 0, jumpBufferTimer: 0 };

  for (let i = 0; i < 150; i++) {
    stepPlayerPhysics(
      playerNS,
      auxNS,
      createEmptyInput({ moveForward: 1, sprintHeld: true }),
      1 / 60,
      runtime
    );
    const expectedH = runtime.getSurfaceHeightAt(
      playerNS.position.x,
      playerNS.position.z
    )!;
    assert.ok(playerNS.position.y >= expectedH - 1e-4);
  }
  assert.ok(playerNS.position.z < -84, `Expected player to cross z=-80 into chunk (0,-1), got z=${playerNS.position.z}`);

  // 3. Diagonal crossing across 4-chunk corner (-80, -80) from (0,0) -> (-1,-1)
  const startDiag = runtime.getSurfaceHeightAt(-75.5, -75.5)!;
  const playerDiag = createTestPlayer(-75.5, startDiag, -75.5);
  playerDiag.yaw = Math.PI * 0.25; // forward moves toward (-X, -Z)
  const auxDiag: PhysicsAuxState = { coyoteTimer: 0, jumpBufferTimer: 0 };

  for (let i = 0; i < 160; i++) {
    stepPlayerPhysics(
      playerDiag,
      auxDiag,
      createEmptyInput({ moveForward: 1, sprintHeld: true }),
      1 / 60,
      runtime
    );
    const expectedH = runtime.getSurfaceHeightAt(
      playerDiag.position.x,
      playerDiag.position.z
    )!;
    assert.ok(playerDiag.position.y >= expectedH - 1e-4);
  }
  assert.ok(
    playerDiag.position.x < -82 && playerDiag.position.z < -82,
    `Expected diagonal crossing of (-80,-80) into (-1,-1), got (${playerDiag.position.x}, ${playerDiag.position.z})`
  );

  // 4. Jump across chunk boundary x = 80 and land cleanly on neighbor chunk (1,0)
  const jumpStartH = runtime.getSurfaceHeightAt(78.5, 0)!;
  const playerJump = createTestPlayer(78.5, jumpStartH, 0);
  playerJump.yaw = -Math.PI * 0.5;
  const auxJump: PhysicsAuxState = { coyoteTimer: 0, jumpBufferTimer: 0 };

  stepPlayerPhysics(
    playerJump,
    auxJump,
    createEmptyInput({ moveForward: 1, sprintHeld: true, jumpPressed: true, jumpHeld: true }),
    1 / 60,
    runtime
  );
  let landed = false;
  for (let i = 0; i < 120; i++) {
    const res = stepPlayerPhysics(
      playerJump,
      auxJump,
      createEmptyInput({ moveForward: 1, sprintHeld: true, jumpHeld: i < 18 }),
      1 / 60,
      runtime
    );
    if (res.landed) {
      landed = true;
      break;
    }
  }
  assert.equal(landed, true, 'Jump across chunk seam must land cleanly');
  assert.ok(playerJump.position.x > 80, 'Player must land in neighbor chunk (1,0)');

  runtime.dispose();
});
