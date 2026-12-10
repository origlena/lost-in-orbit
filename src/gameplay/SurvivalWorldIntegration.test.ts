import assert from 'node:assert/strict';
import test from 'node:test';
import { ChunkStreamer } from '../world/ChunkStreamer';
import { VoxelModificationStore } from '../world/VoxelModificationStore';
import { VoxelTargetHit } from '../world/VoxelRaycast';
import { VoxelBlockType } from '../world/VoxelTypes';
import { WorldEventBus } from '../world/WorldEvents';
import { WorldGenerator } from '../world/WorldGenerator';
import { ItemId } from './inventory/ItemTypes';
import { SurvivalCoordinator } from './survival/SurvivalCoordinator';

test('Phase 2 Integration: Mining collects real resources, building consumes 1 item, empty slot blocks build, and crafting integrates seamlessly', () => {
  const gen = new WorldGenerator();
  const mods = new VoxelModificationStore();
  const events = new WorldEventBus();
  const streamer = new ChunkStreamer(gen, mods, events, { loadRadius: 1 });
  streamer.preloadAround(0.5, 1.5);

  // Protect spacecraft collider separately from safe zone
  streamer.setProtectedColliders([
    { minX: -1.15, maxX: 2.15, minY: 7, maxY: 10.4, minZ: -9.15, maxZ: -5.85 },
  ]);

  const survival = new SurvivalCoordinator();
  survival.registerLandingPodSupport({ x: 0.5, y: 7, z: -7.5 });
  const unbind = survival.bindWorldEvents(streamer);

  const playerPos = { x: 0.5, y: 7, z: 1.5 };
  const initialRegolith = survival.inventory.getItemCount(ItemId.REGOLITH_BLOCK);
  assert.equal(initialRegolith, 8);

  // 1. Place a known targetable block in front of player and mine it
  const wx = 4;
  const wz = 1;
  const wy = streamer.getSurfaceY(wx, wz) - 1;
  streamer.setVoxel(wx, wy, wz, VoxelBlockType.BASALT);

  const target: VoxelTargetHit = {
    voxelPos: { x: wx, y: wy, z: wz },
    placePos: { x: wx, y: wy + 1, z: wz },
    normal: { x: 0, y: 1, z: 0 },
    blockType: VoxelBlockType.BASALT,
    distance: 3.5,
    isProtected: false,
    chunkCoord: { x: 0, z: 0 },
    placeChunkCoord: { x: 0, z: 0 },
  };

  const mineOutcome = survival.mineTargetedBlock(target, playerPos, (t, p) =>
    streamer.mineTarget(t, p)
  );
  assert.equal(mineOutcome?.ok, true);
  assert.equal(streamer.getBlock(wx, wy, wz), VoxelBlockType.AIR);
  assert.equal(survival.inventory.getItemCount(ItemId.BASALT_BLOCK), 1);

  // 2. Protected spacecraft block yields ZERO resources and cannot be mined
  const protectedTarget: VoxelTargetHit = {
    voxelPos: { x: 0, y: 6, z: -7 },
    placePos: { x: 0, y: 7, z: -7 },
    normal: { x: 0, y: 1, z: 0 },
    blockType: VoxelBlockType.ALLOY_PLATE,
    distance: 4.0,
    isProtected: true,
    chunkCoord: { x: 0, z: -1 },
    placeChunkCoord: { x: 0, z: -1 },
  };
  const alloyBefore = survival.inventory.getItemCount(ItemId.ALLOY_PLATE_BLOCK);
  const protectedMine = survival.mineTargetedBlock(
    protectedTarget,
    playerPos,
    (t, p) => streamer.mineTarget(t, p)
  );
  assert.equal(protectedMine?.ok, false);
  assert.equal(
    survival.inventory.getItemCount(ItemId.ALLOY_PLATE_BLOCK),
    alloyBefore
  );

  // 3. Building consumes exactly 1 matching item from selected hotbar slot
  survival.inventory.selectHotbarSlot(0); // Slot 0 has 8 Alien Regolith
  const buildTarget: VoxelTargetHit = {
    voxelPos: { x: wx, y: wy - 1, z: wz },
    placePos: { x: wx, y: wy, z: wz },
    normal: { x: 0, y: 1, z: 0 },
    blockType: streamer.getBlock(wx, wy - 1, wz),
    distance: 3.6,
    isProtected: false,
    chunkCoord: { x: 0, z: 0 },
    placeChunkCoord: { x: 0, z: 0 },
  };

  const buildOutcome = survival.useOrPlaceSelectedHotbar(
    buildTarget,
    playerPos,
    (t, b, p) => streamer.placeBlockAtTarget(t, b, p)
  );
  assert.equal(buildOutcome.ok, true);
  assert.equal(streamer.getBlock(wx, wy, wz), VoxelBlockType.REGOLITH);
  assert.equal(
    survival.inventory.getItemCount(ItemId.REGOLITH_BLOCK),
    initialRegolith - 1
  );

  // 4. Failed placement (destination occupied) MUST NOT consume inventory item
  const failedBuild = survival.useOrPlaceSelectedHotbar(
    buildTarget,
    playerPos,
    (t, b, p) => streamer.placeBlockAtTarget(t, b, p)
  );
  assert.equal(failedBuild.ok, false);
  assert.equal(
    survival.inventory.getItemCount(ItemId.REGOLITH_BLOCK),
    initialRegolith - 1
  );

  // 5. Empty hotbar slot rejects placement cleanly without modifying world
  survival.inventory.selectHotbarSlot(4); // Empty slot
  const emptyBuildTarget: VoxelTargetHit = {
    voxelPos: { x: wx, y: wy, z: wz },
    placePos: { x: wx, y: wy + 1, z: wz },
    normal: { x: 0, y: 1, z: 0 },
    blockType: VoxelBlockType.REGOLITH,
    distance: 3.5,
    isProtected: false,
    chunkCoord: { x: 0, z: 0 },
    placeChunkCoord: { x: 0, z: 0 },
  };
  const emptyOutcome = survival.useOrPlaceSelectedHotbar(
    emptyBuildTarget,
    playerPos,
    (t, b, p) => streamer.placeBlockAtTarget(t, b, p)
  );
  assert.equal(emptyOutcome.ok, false);
  assert.equal(streamer.getBlock(wx, wy + 1, wz), VoxelBlockType.AIR);

  // 6. Mine extra Basalt + Crater Dust and craft Landing Pad Alloy
  survival.inventory.addItem(ItemId.BASALT_BLOCK, 1); // now 2 total
  survival.inventory.addItem(ItemId.CRATER_DUST_BLOCK, 1);
  const craftRes = survival.craftRecipe('craft_alloy_plate', playerPos);
  assert.equal(craftRes.ok, true);
  assert.equal(
    survival.inventory.getItemCount(ItemId.ALLOY_PLATE_BLOCK),
    alloyBefore + 2
  );

  unbind();
});
