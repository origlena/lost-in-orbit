import test from 'node:test';
import assert from 'node:assert/strict';
import { VoxelChunk } from './VoxelChunk';
import { buildChunkMeshBuffers } from './VoxelMesher';
import { CHUNK_SIZE, VoxelBlockType } from './VoxelTypes';
import { WorldGenerator } from './WorldGenerator';

test('VoxelChunk stores, retrieves, and bounds-checks voxel blocks', () => {
  const chunk = new VoxelChunk(0, 0);
  assert.equal(chunk.getBlock(3, 5, 7), VoxelBlockType.AIR);
  assert.equal(chunk.setBlock(3, 5, 7, VoxelBlockType.REGOLITH), true);
  assert.equal(chunk.getBlock(3, 5, 7), VoxelBlockType.REGOLITH);
  assert.equal(chunk.countSolidBlocks(), 1);

  // Out-of-bounds access returns AIR and refuses writes
  assert.equal(chunk.getBlock(-1, 0, 0), VoxelBlockType.AIR);
  assert.equal(chunk.setBlock(CHUNK_SIZE, 0, 0, VoxelBlockType.BASALT), false);
});

test('WorldGenerator is deterministic and creates a flat central landing plateau', () => {
  const genA = new WorldGenerator();
  const genB = new WorldGenerator();

  const cA = genA.generateChunk(0, 0);
  const cB = genB.generateChunk(0, 0);
  assert.deepEqual(cA.serialize(), cB.serialize());

  // Central spawn area around (0, 0) and pod (-7) should be flat at baseHeight (6)
  assert.equal(genA.getColumnHeight(0, 0), 6);
  assert.equal(genA.getColumnHeight(1, 1), 6);
  assert.equal(genA.getColumnHeight(0, -7), 6);
  // Outer crater rim should rise significantly above the landing plateau
  assert.ok(genA.getColumnHeight(24, 0) > genA.getColumnHeight(0, 0));
});

test('VoxelMesher culls hidden internal faces between adjacent solid blocks', () => {
  const chunk = new VoxelChunk(0, 0);
  chunk.setBlock(4, 4, 4, VoxelBlockType.BASALT);

  const singleLookup = (wx: number, wy: number, wz: number) =>
    chunk.getBlock(wx, wy, wz);
  const singleBuffers = buildChunkMeshBuffers(chunk, singleLookup);
  assert.equal(singleBuffers.faceCount, 6);

  // Placing an adjacent block should cull the 2 shared interior faces: 6 + 6 - 2 = 10
  chunk.setBlock(5, 4, 4, VoxelBlockType.BASALT);
  const pairBuffers = buildChunkMeshBuffers(chunk, singleLookup);
  assert.equal(pairBuffers.faceCount, 10);
});
