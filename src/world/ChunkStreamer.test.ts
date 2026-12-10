import test from 'node:test';
import assert from 'node:assert/strict';
import { ChunkStreamer } from './ChunkStreamer';
import {
  chunkKey,
  getAffectedNeighborOffsets,
  worldToChunkCoord,
  worldToLocalCoord,
} from './VoxelCoordinates';
import { buildChunkMeshBuffers } from './VoxelMesher';
import { VoxelModificationStore } from './VoxelModificationStore';
import { MAX_INTERACTION_DISTANCE, VoxelTargetHit } from './VoxelRaycast';
import { VoxelBlockType } from './VoxelTypes';
import { BlockMinedEvent, WorldEventBus } from './WorldEvents';
import { WorldGenerator } from './WorldGenerator';

function makeStreamer(loadRadius = 2) {
  const gen = new WorldGenerator();
  const mods = new VoxelModificationStore();
  const events = new WorldEventBus();
  const streamer = new ChunkStreamer(gen, mods, events, {
    loadRadius,
    unloadRadius: loadRadius + 1,
    maxChunksGeneratedPerFrame: 4,
  });
  return { gen, mods, events, streamer };
}

test('A1. Stable integer chunk & local coordinate calculations handle positive and negative world coords', () => {
  assert.equal(worldToChunkCoord(0), 0);
  assert.equal(worldToChunkCoord(15), 0);
  assert.equal(worldToChunkCoord(16), 1);
  assert.equal(worldToChunkCoord(-1), -1);
  assert.equal(worldToChunkCoord(-16), -1);
  assert.equal(worldToChunkCoord(-17), -2);

  assert.equal(worldToLocalCoord(0), 0);
  assert.equal(worldToLocalCoord(15), 15);
  assert.equal(worldToLocalCoord(16), 0);
  assert.equal(worldToLocalCoord(-1), 15);
  assert.equal(worldToLocalCoord(-16), 0);
  assert.equal(worldToLocalCoord(-17), 15);

  assert.equal(chunkKey(-2, 3), '-2,3');
});

test('A2. Deterministic world generation is order-independent across positive and negative chunks', () => {
  const gen1 = new WorldGenerator();
  const gen2 = new WorldGenerator();

  const c1a = gen1.generateChunk(-3, 2);
  const c1b = gen1.generateChunk(0, 0);

  // Generate in reverse order
  const c2b = gen2.generateChunk(0, 0);
  const c2a = gen2.generateChunk(-3, 2);

  assert.deepEqual(c1a.serialize(), c2a.serialize());
  assert.deepEqual(c1b.serialize(), c2b.serialize());
});

test('A3. Chunk streaming loads radius around player, prevents duplicates, and unloads distant chunks', () => {
  const { streamer } = makeStreamer(2);
  streamer.preloadAround(0.5, 0.5);
  // Radius 2 => 5x5 = 25 chunks
  assert.equal(streamer.getLoadedChunkCount(), 25);
  const initialGenCount = streamer.getTotalGeneratedCount();

  // Calling updateStreaming at the same position should never duplicate generation
  const idleStep = streamer.updateStreaming(1.2, 2.3);
  assert.equal(idleStep.loadedKeys.length, 0);
  assert.equal(idleStep.unloadedKeys.length, 0);
  assert.equal(streamer.getTotalGeneratedCount(), initialGenCount);

  // Travel far east (+100, 0) => chunk (6, 0); pump streaming frames until settled
  let unloadedTotal = 0;
  for (let frame = 0; frame < 15; frame++) {
    const step = streamer.updateStreaming(100, 0);
    unloadedTotal += step.unloadedKeys.length;
  }

  assert.equal(streamer.isChunkLoaded(6, 0), true);
  assert.equal(streamer.isChunkLoaded(0, 0), false, 'Origin chunk should unload outside retention radius');
  assert.ok(unloadedTotal >= 25, 'Old chunks should unload cleanly');
  assert.equal(streamer.getLoadedChunkCount(), 25);
});

test('B. Mining removes underlying voxel, emits BlockMined, records AIR override, and rejects invalid/protected targets', () => {
  const { streamer, mods, events } = makeStreamer(2);
  streamer.preloadAround(0, 0);
  streamer.setProtectedColliders([
    { minX: -1.15, maxX: 2.15, minY: 7, maxY: 10.4, minZ: -9.15, maxZ: -5.85 },
  ]);

  const minedEvents: BlockMinedEvent[] = [];
  events.onBlockMined((e) => minedEvents.push(e));

  const targetX = 3;
  const targetZ = 2;
  const surfaceBlockY = streamer.getSurfaceY(targetX, targetZ) - 1;
  const originalType = streamer.getBlock(targetX, surfaceBlockY, targetZ);
  assert.notEqual(originalType, VoxelBlockType.AIR);

  const hit: VoxelTargetHit = {
    voxelPos: { x: targetX, y: surfaceBlockY, z: targetZ },
    chunkCoord: { x: 0, z: 0 },
    normal: { x: 0, y: 1, z: 0 },
    placePos: { x: targetX, y: surfaceBlockY + 1, z: targetZ },
    placeChunkCoord: { x: 0, z: 0 },
    blockType: originalType,
    distance: 2.5,
    isProtected: false,
  };

  // Out-of-range rejection
  const farRes = streamer.mineTarget(
    { ...hit, distance: MAX_INTERACTION_DISTANCE + 1.5 },
    { x: 0.5, y: 7, z: 0.5 }
  );
  assert.equal(farRes.ok, false);
  assert.equal(minedEvents.length, 0);

  // Bedrock protection rejection
  const bedrockRes = streamer.mineTarget(
    { ...hit, voxelPos: { x: targetX, y: 0, z: targetZ }, isProtected: true },
    { x: 0.5, y: 7, z: 0.5 }
  );
  assert.equal(bedrockRes.ok, false);

  // Protected landing pod pad rejection
  const podPadRes = streamer.mineTarget(
    {
      ...hit,
      voxelPos: { x: 0, y: 6, z: -7 },
      isProtected: true,
    },
    { x: 0.5, y: 7, z: -4.5 }
  );
  assert.equal(podPadRes.ok, false);

  // Valid mining operation
  const okRes = streamer.mineTarget(hit, { x: 0.5, y: 7, z: 0.5 });
  assert.equal(okRes.ok, true);
  assert.equal(streamer.getBlock(targetX, surfaceBlockY, targetZ), VoxelBlockType.AIR);
  assert.equal(mods.getModification(targetX, surfaceBlockY, targetZ), VoxelBlockType.AIR);
  assert.equal(minedEvents.length, 1);
  assert.equal(minedEvents[0].blockType, originalType);
  assert.deepEqual(minedEvents[0].worldPosition, {
    x: targetX,
    y: surfaceBlockY,
    z: targetZ,
  });
  assert.deepEqual(minedEvents[0].chunkCoordinate, { x: 0, z: 0 });
});

test('C. Building places adjacent block, rejects occupied voxels and player AABB collisions', () => {
  const { streamer, mods } = makeStreamer(2);
  streamer.preloadAround(0, 0);

  const playerPos = { x: 0.5, y: 7, z: 0.5 };
  const target: VoxelTargetHit = {
    voxelPos: { x: 2, y: 6, z: 0 },
    chunkCoord: { x: 0, z: 0 },
    normal: { x: 0, y: 1, z: 0 },
    placePos: { x: 2, y: 7, z: 0 },
    placeChunkCoord: { x: 0, z: 0 },
    blockType: VoxelBlockType.REGOLITH,
    distance: 2.2,
    isProtected: false,
  };

  // Valid placement
  const placed = streamer.placeBlockAtTarget(
    target,
    VoxelBlockType.ALLOY_PLATE,
    playerPos
  );
  assert.equal(placed.ok, true);
  assert.equal(streamer.getBlock(2, 7, 0), VoxelBlockType.ALLOY_PLATE);
  assert.equal(mods.getModification(2, 7, 0), VoxelBlockType.ALLOY_PLATE);

  // Reject placing into already-occupied voxel
  const occupied = streamer.placeBlockAtTarget(
    target,
    VoxelBlockType.BASALT,
    playerPos
  );
  assert.equal(occupied.ok, false);

  // Reject placing inside player's own AABB collision volume at (0, 7, 0)
  const selfBlocked = streamer.placeBlockAtTarget(
    {
      ...target,
      voxelPos: { x: 0, y: 6, z: 0 },
      placePos: { x: 0, y: 7, z: 0 },
    },
    VoxelBlockType.BASALT,
    playerPos
  );
  assert.equal(selfBlocked.ok, false);
});

test('D. Cross-chunk boundary modification updates neighbor mesh visibility and persists across chunk unload/reload', () => {
  const { streamer } = makeStreamer(2);
  streamer.preloadAround(0, 0);

  // Verify neighbor offsets for chunk boundary lx=0, lz=5 -> touches chunk (-1, 0)
  assert.deepEqual(getAffectedNeighborOffsets(0, 5), [[-1, 0]]);

  // Mine voxel at wx=0, wy=6, wz=2 (local lx=0 in chunk 0,0 — directly bordering chunk -1,0 at wx=-1)
  const chunkNeg = streamer.getChunk(-1, 0)!;
  const lookup = (wx: number, wy: number, wz: number) =>
    streamer.getBlock(wx, wy, wz);
  const facesBefore = buildChunkMeshBuffers(chunkNeg, lookup).faceCount;

  const boundaryHit: VoxelTargetHit = {
    voxelPos: { x: 0, y: 6, z: 2 },
    chunkCoord: { x: 0, z: 0 },
    normal: { x: 0, y: 1, z: 0 },
    placePos: { x: 0, y: 7, z: 2 },
    placeChunkCoord: { x: 0, z: 0 },
    blockType: streamer.getBlock(0, 6, 2),
    distance: 2.0,
    isProtected: false,
  };

  const res = streamer.mineTarget(boundaryHit, { x: 3.5, y: 7, z: 2.5 });
  assert.equal(res.ok, true);
  assert.ok(res.affectedChunks.includes('0,0'));
  assert.ok(
    res.affectedChunks.includes('-1,0'),
    'Neighboring chunk (-1,0) must be marked dirty when boundary block at x=0 is mined'
  );

  // Neighbor chunk (-1,0) should now emit 1 additional +X face at (-1, 6, 2)
  const facesAfter = buildChunkMeshBuffers(chunkNeg, lookup).faceCount;
  assert.equal(
    facesAfter,
    facesBefore + 1,
    'Neighbor chunk should expose exactly 1 newly visible face across the seam'
  );

  // Also place a block across the negative boundary at wx=-1, wy=7, wz=2
  const placeAcross = streamer.placeBlockAtTarget(
    {
      voxelPos: { x: -1, y: 6, z: 2 },
      chunkCoord: { x: -1, z: 0 },
      normal: { x: 0, y: 1, z: 0 },
      placePos: { x: -1, y: 7, z: 2 },
      placeChunkCoord: { x: -1, z: 0 },
      blockType: streamer.getBlock(-1, 6, 2),
      distance: 3.0,
      isProtected: false,
    },
    VoxelBlockType.CRYSTAL_ORE,
    { x: 3.5, y: 7, z: 2.5 }
  );
  assert.equal(placeAcross.ok, true);
  assert.equal(streamer.getBlock(-1, 7, 2), VoxelBlockType.CRYSTAL_ORE);

  // Unload chunks (0,0) and (-1,0) by streaming far away to (128, 0)
  for (let i = 0; i < 15; i++) {
    streamer.updateStreaming(128, 0);
  }
  assert.equal(streamer.isChunkLoaded(0, 0), false);
  assert.equal(streamer.isChunkLoaded(-1, 0), false);

  // Return to origin -> both chunks reload and preserve mined AIR and placed CRYSTAL_ORE
  for (let i = 0; i < 15; i++) {
    streamer.updateStreaming(0, 0);
  }
  assert.equal(streamer.isChunkLoaded(0, 0), true);
  assert.equal(streamer.isChunkLoaded(-1, 0), true);
  assert.equal(
    streamer.getBlock(0, 6, 2),
    VoxelBlockType.AIR,
    'Mined voxel must remain AIR after chunk unload and reload'
  );
  assert.equal(
    streamer.getBlock(-1, 7, 2),
    VoxelBlockType.CRYSTAL_ORE,
    'Placed voxel must persist after chunk unload and reload'
  );
});
