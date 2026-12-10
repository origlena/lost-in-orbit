import assert from 'node:assert/strict';
import test from 'node:test';
import { CameraMode, Vec3 } from '../../engine/types';
import { ChunkStreamer } from '../../world/ChunkStreamer';
import { VoxelModificationStore } from '../../world/VoxelModificationStore';
import { VoxelBlockType } from '../../world/VoxelTypes';
import { WorldEventBus } from '../../world/WorldEvents';
import { WorldGenerator } from '../../world/WorldGenerator';
import { BaseStructureManager } from '../base/BaseStructureManager';
import { BaseStructureId } from '../base/BaseTypes';
import { ItemId } from '../inventory/ItemTypes';
import { evaluateObjectives } from '../progression/ObjectiveTracker';
import { SPACECRAFT_SAFE_ZONE_ID } from '../ship/ShipRegistry';
import { ShipRepairSystem } from '../ship/ShipRepairSystem';
import { ShipSystemId } from '../ship/ShipTypes';
import { StoryManager } from '../story/StoryManager';
import { SurvivalCoordinator } from '../survival/SurvivalCoordinator';
import { AutosaveManager } from './AutosaveManager';
import { PersistenceCoordinator } from './PersistenceCoordinator';
import {
  computeSaveChecksum,
  InMemoryPersistenceDatabase,
} from './PersistenceDatabase';
import {
  PRIMARY_SAVE_SLOT_ID,
  SAVE_SCHEMA_VERSION,
  SaveGameV1,
  SaveGameV2,
  SaveRecordEnvelope,
} from './PersistenceTypes';
import { migrateSavePayload } from './SaveMigration';
import { SaveRepository } from './SaveRepository';
import {
  resolveSafePlayerPosition,
  restoreWorldFromSave,
  SaveRestoreTargets,
} from './SaveRestorer';
import { captureWorldSnapshot, SaveSnapshotSource } from './SaveSerializer';
import { validateSaveGameV1, validateSaveGameV2 } from './SaveValidator';

/**
 * Headless simulation harness combining real Phase 1–3 simulation modules (zero Three.js DOM needed)
 * with Phase 4 PersistenceCoordinator for full round-trip integration testing.
 */
function createSimulationHarness(initialSeed = 44209) {
  const generator = new WorldGenerator({ seed: initialSeed });
  const modifications = new VoxelModificationStore();
  const events = new WorldEventBus();
  const streamer = new ChunkStreamer(generator, modifications, events);
  streamer.preloadAround(0.5, 1.5);

  const survival = new SurvivalCoordinator();
  const podPos: Vec3 = { x: 0.5, y: 6, z: -7.5 };
  const shipPos: Vec3 = { x: 10.5, y: 6, z: -17.5 };
  survival.registerLandingPodSupport(podPos);

  const shipRepair = new ShipRepairSystem(survival.safeZones);
  shipRepair.registerSpacecraftLocation(shipPos);

  const base = new BaseStructureManager(survival.safeZones);
  const story = new StoryManager();

  const playerState = {
    position: { x: 0.5, y: 7, z: 1.5 } as Vec3,
    yaw: 0,
    pitch: 0.1,
    bodyYaw: 0,
    cameraMode: CameraMode.THIRD_PERSON,
    hasMinedOrCraftedComponents: false,
  };
  let portableLights: Vec3[] = [];
  let transientClearedCount = 0;

  const baseWorldQuery = {
    isChunkLoaded: (cx: number, cz: number) => streamer.isChunkLoaded(cx, cz),
    isSolidVoxel: (wx: number, wy: number, wz: number) =>
      streamer.isSolidAt(wx, wy, wz),
    getProtectedLandmarkColliders: () => [],
  };

  const snapshotSource: SaveSnapshotSource = {
    getWorldSeed: () => generator.getSeed(),
    getPlayerPosition: () => ({ ...playerState.position }),
    getPlayerOrientation: () => ({
      yaw: playerState.yaw,
      pitch: playerState.pitch,
      bodyYaw: playerState.bodyYaw,
    }),
    getCameraMode: () => playerState.cameraMode,
    getHealthState: () => ({
      current: survival.health.getCurrentHealth(),
      max: survival.health.getMaxHealth(),
    }),
    getOxygenState: () => ({
      current: survival.oxygen.getCurrentOxygen(),
      max: survival.oxygen.getMaxOxygen(),
    }),
    getEquipmentSnapshot: () => survival.equipment.getSnapshot(),
    getHasMinedOrCraftedComponents: () =>
      playerState.hasMinedOrCraftedComponents,
    getSerializedInventory: () => survival.inventory.serialize(),
    getVoxelModifications: () => modifications.exportRecords(),
    getPortableLights: () => portableLights.map((p) => ({ ...p })),
    getRepairedShipSystems: () => shipRepair.state.getRepairedSystems(),
    getSerializedBaseStructures: () => base.exportSerializedStructures(),
    getSerializedStorageContainers: () => base.exportSerializedStorages(),
    getStoryState: () => story.exportState(),
  };

  const restoreTargets: SaveRestoreTargets = {
    clearTransientState: () => {
      transientClearedCount++;
    },
    reconstructWorld: (seed, mods, preloadPoints, lights) => {
      generator.setSeed(seed);
      streamer.clear();
      modifications.importRecords(mods);
      streamer.preloadAround(0.5, 1.5);
      for (const pt of preloadPoints) {
        streamer.preloadAround(pt.x, pt.z);
      }
      portableLights = lights.map((p) => ({ ...p }));
    },
    isChunkLoaded: (cx, cz) => streamer.isChunkLoaded(cx, cz),
    isSolidAt: (bx, by, bz) => streamer.isSolidAt(bx, by, bz),
    getSurfaceY: (wx, wz) => streamer.getSurfaceY(wx, wz),
    getStaticColliders: () => base.getActiveColliders(),
    restoreBaseStructures: (structures, storages, isChunkLoaded) => {
      base.restoreFromSnapshot(structures, storages, isChunkLoaded);
    },
    restoreShipRepairs: (repairedSystems) => {
      shipRepair.restoreRepairedSystems(repairedSystems);
    },
    restorePlayerInventory: (inv) => survival.inventory.deserialize(inv),
    restoreEquipmentAndVitals: ({ equipment, health, oxygen, playerPosition }) => {
      survival.equipment.restoreSnapshot(equipment);
      const stats = survival.equipment.computeStats();
      const safeEval = survival.safeZones.evaluatePosition(playerPosition);
      survival.health.restoreState(health, stats.maxHealth);
      survival.oxygen.restoreState(oxygen, stats.maxOxygen, safeEval.inSafeZone);
    },
    syncBaseVisualsAndPower: () => {
      base.recomputePowerAndSafeZones();
    },
    restorePlayerAndCamera: ({ position, yaw, pitch, bodyYaw, cameraMode }) => {
      playerState.position = { ...position };
      playerState.yaw = yaw;
      playerState.pitch = pitch;
      playerState.bodyYaw = bodyYaw;
      playerState.cameraMode = cameraMode;
    },
    restoreStoryState: (savedStory) => {
      story.restoreState(savedStory);
    },
    syncProgressionAndHud: (hasMinedOrCrafted) => {
      playerState.hasMinedOrCraftedComponents = hasMinedOrCrafted;
      survival.update(0, playerState.position);
    },
  };

  const resetForSeed = (newSeed: number) => {
    generator.setSeed(newSeed);
    streamer.clear();
    modifications.clear();
    streamer.preloadAround(0.5, 1.5);
    portableLights = [];
    shipRepair.reset();
    base.clear();
    story.resetForNewCampaign(false);
    survival.applyStarterLoadout();
    playerState.position = {
      x: 0.5,
      y: streamer.getSurfaceY(0, 1),
      z: 1.5,
    };
    playerState.yaw = 0;
    playerState.pitch = 0.11;
    playerState.bodyYaw = 0;
    playerState.cameraMode = CameraMode.THIRD_PERSON;
    playerState.hasMinedOrCraftedComponents = false;
  };

  return {
    generator,
    modifications,
    streamer,
    survival,
    shipRepair,
    base,
    story,
    playerState,
    baseWorldQuery,
    snapshotSource,
    restoreTargets,
    resetForSeed,
    addPortableLight: (pt: Vec3) => portableLights.push({ ...pt }),
    getPortableLights: () => portableLights,
    getTransientClearedCount: () => transientClearedCount,
  };
}

// ============================================================================
// 1. DATABASE & ATOMIC TRANSACTION TESTS
// ============================================================================

test('Database: atomic commit creates primary, rotates backup on update, and rolls back on failure', async () => {
  const db = new InMemoryPersistenceDatabase();
  const repo = new SaveRepository(db);
  const harness = createSimulationHarness(44209);

  const snap1 = captureWorldSnapshot(harness.snapshotSource, {
    saveId: 'world-1',
    slotId: PRIMARY_SAVE_SLOT_ID,
    createdAt: 1_700_000_000_000,
    revision: 1,
    now: 1_700_000_000_000,
  });
  const res1 = await repo.commitSave(PRIMARY_SAVE_SLOT_ID, snap1);
  assert.equal(res1.ok, true);
  assert.equal(res1.revision, 1);

  // Mutate world and commit revision 2 -> revision 1 should rotate into saveBackups
  harness.playerState.position = { x: 4.2, y: 7, z: -2.3 };
  const snap2 = captureWorldSnapshot(harness.snapshotSource, {
    saveId: 'world-1',
    slotId: PRIMARY_SAVE_SLOT_ID,
    createdAt: 1_700_000_000_000,
    revision: 2,
    now: 1_700_000_060_000,
  });
  const res2 = await repo.commitSave(PRIMARY_SAVE_SLOT_ID, snap2);
  assert.equal(res2.ok, true);
  assert.equal(res2.revision, 2);

  const backupRaw = (await db.readBackupRaw(PRIMARY_SAVE_SLOT_ID)) as {
    payload: SaveGameV1;
  };
  assert.ok(backupRaw);
  assert.equal(backupRaw.payload.metadata.revision, 1);

  // Simulate atomic transaction failure (e.g. QuotaExceededError) on revision 3
  db.failNextCommitWith = 'QUOTA_EXCEEDED';
  const snap3 = captureWorldSnapshot(harness.snapshotSource, {
    saveId: 'world-1',
    slotId: PRIMARY_SAVE_SLOT_ID,
    createdAt: 1_700_000_000_000,
    revision: 3,
    now: 1_700_000_120_000,
  });
  const res3 = await repo.commitSave(PRIMARY_SAVE_SLOT_ID, snap3);
  assert.equal(res3.ok, false);
  assert.equal(res3.errorCode, 'QUOTA_EXCEEDED');

  // Primary must still be untouched revision 2 and backup untouched revision 1
  const loaded = await repo.loadSaveWithRecovery(PRIMARY_SAVE_SLOT_ID);
  assert.equal(loaded.status, 'ok');
  assert.equal(loaded.save?.metadata.revision, 2);
  assert.equal(loaded.save?.player.position.x, 4.2);
});

test('Database: gracefully reports unavailability when IndexedDB cannot open', async () => {
  const db = new InMemoryPersistenceDatabase();
  db.available = false;
  const repo = new SaveRepository(db);
  const harness = createSimulationHarness();

  const loadRes = await repo.loadSaveWithRecovery(PRIMARY_SAVE_SLOT_ID);
  assert.equal(loadRes.status, 'unavailable');

  const snap = captureWorldSnapshot(harness.snapshotSource, {
    saveId: 'w-unavail',
    slotId: PRIMARY_SAVE_SLOT_ID,
    createdAt: Date.now(),
    revision: 1,
  });
  const commitRes = await repo.commitSave(PRIMARY_SAVE_SLOT_ID, snap);
  assert.equal(commitRes.ok, false);
  assert.equal(commitRes.errorCode, 'UNAVAILABLE');
});

// ============================================================================
// 2. SERIALIZATION & IMMUTABILITY TESTS
// ============================================================================

test('Serialization: captures sparse edits only and produces an immutable snapshot', () => {
  const harness = createSimulationHarness(91023);
  harness.modifications.setModification(2, 6, 2, VoxelBlockType.AIR);
  harness.modifications.setModification(3, 7, 2, VoxelBlockType.ALLOY_PLATE);
  harness.survival.inventory.addItem(ItemId.AETHER_CRYSTAL, 7);
  harness.addPortableLight({ x: 1.5, y: 7, z: -3.5 });

  const snap = captureWorldSnapshot(harness.snapshotSource, {
    saveId: 'world-immut',
    slotId: PRIMARY_SAVE_SLOT_ID,
    createdAt: 1_700_000_000_000,
    revision: 1,
    now: 1_700_000_001_000,
  });

  // Only the 2 sparse voxel modifications are stored — NOT generated terrain
  assert.equal(snap.voxelModifications.length, 2);
  assert.equal(snap.portableLights.length, 1);
  assert.equal(validateSaveGameV1(snap).valid, true);

  // Mutate live state after capture -> snapshot must remain unaffected
  harness.modifications.setModification(4, 7, 4, VoxelBlockType.BASALT);
  harness.survival.inventory.clear();
  harness.playerState.position.x = 999;

  assert.equal(snap.voxelModifications.length, 2);
  assert.equal(snap.player.position.x, 0.5);
  assert.ok(
    snap.inventory.slots.some(
      (s) => s.itemId === ItemId.AETHER_CRYSTAL && s.quantity === 7
    )
  );
});

// ============================================================================
// 3. FULL WORLD RESTORATION & ROUND-TRIP INTEGRATION TESTS
// ============================================================================

test('Restoration: full save/load round-trip restores seed, voxels, player, vitals, equipment, ship, base, storage, power, and safe zones', async () => {
  const db = new InMemoryPersistenceDatabase();
  const h1 = createSimulationHarness(77315);

  // 1. Voxel mining (AIR override) and placement
  const groundY = h1.streamer.getSurfaceY(2, 2);
  h1.modifications.setModification(2, groundY - 1, 2, VoxelBlockType.AIR);
  h1.modifications.setModification(3, groundY, 2, VoxelBlockType.ALLOY_PLATE);
  h1.addPortableLight({ x: 1.5, y: groundY, z: 0.5 });

  // 2. Survival equipment, inventory, vitals, and camera
  h1.survival.inventory.clear();
  h1.survival.inventory.addItem(ItemId.BASALT_BLOCK, 12);
  h1.survival.inventory.addItem(ItemId.AETHER_CRYSTAL, 12);
  h1.survival.inventory.addItem(ItemId.REGOLITH_BLOCK, 10);
  h1.survival.inventory.addItem(ItemId.CRATER_DUST_BLOCK, 5);
  h1.survival.inventory.addItem(ItemId.IMPROVED_O2_TANK, 1);
  h1.survival.inventory.addItem(ItemId.REINFORCED_SUIT_SEAL, 1);
  h1.survival.inventory.selectHotbarSlot(2);

  // Equip upgrades from inventory slots
  const o2SlotIdx = h1.survival.inventory
    .getAllSlots()
    .findIndex((s) => s.itemId === ItemId.IMPROVED_O2_TANK);
  assert.equal(h1.survival.equipFromInventorySlot(o2SlotIdx).ok, true);
  const linerSlotIdx = h1.survival.inventory
    .getAllSlots()
    .findIndex((s) => s.itemId === ItemId.REINFORCED_SUIT_SEAL);
  assert.equal(h1.survival.equipFromInventorySlot(linerSlotIdx).ok, true);

  // Adjust vitals below upgraded maxes
  const upgradedMaxHealth = h1.survival.health.getMaxHealth();
  const upgradedMaxOxygen = h1.survival.oxygen.getMaxOxygen();
  assert.ok(upgradedMaxHealth > 100);
  assert.ok(upgradedMaxOxygen > 100);
  h1.survival.health.applyDamage(25, 'fall');
  h1.survival.oxygen.update(10, false, false);
  const savedHealth = h1.survival.health.getCurrentHealth();
  const savedOxygen = h1.survival.oxygen.getCurrentOxygen();

  // 3. Repair all 3 spacecraft systems (Hull -> Power -> Life Support)
  h1.survival.inventory.addItem(ItemId.ALLOY_PLATE_BLOCK, 20);
  h1.survival.inventory.addItem(ItemId.POWER_CELL, 5);
  h1.survival.inventory.addItem(ItemId.LIFE_SUPPORT_FILTER, 2);
  assert.equal(
    h1.shipRepair.attemptRepair(
      ShipSystemId.HULL_INTEGRITY,
      h1.survival.inventory,
      true
    ).ok,
    true
  );
  assert.equal(
    h1.shipRepair.attemptRepair(
      ShipSystemId.POWER_CORE,
      h1.survival.inventory,
      true
    ).ok,
    true
  );
  assert.equal(
    h1.shipRepair.attemptRepair(
      ShipSystemId.LIFE_SUPPORT,
      h1.survival.inventory,
      true
    ).ok,
    true
  );

  // 4. Construct Base Floor, Solar Generator, Habitat Module, and Storage Container
  h1.survival.inventory.addItem(ItemId.BASALT_BLOCK, 20);
  h1.survival.inventory.addItem(ItemId.ALLOY_PLATE_BLOCK, 20);
  h1.survival.inventory.addItem(ItemId.AETHER_CRYSTAL, 10);

  // Stand clear of placement coordinates
  h1.playerState.position = { x: -2.5, y: groundY, z: 2.5 };
  h1.playerState.yaw = 1.23;
  h1.playerState.pitch = -0.15;
  h1.playerState.bodyYaw = 1.1;
  h1.playerState.cameraMode = CameraMode.FIRST_PERSON;
  h1.playerState.hasMinedOrCraftedComponents = true;

  const floorRes = h1.base.placeStructure(
    BaseStructureId.BASE_FLOOR,
    { x: 0, y: groundY, z: 0 },
    0,
    h1.playerState.position,
    h1.survival.inventory,
    h1.baseWorldQuery
  );
  assert.equal(floorRes.ok, true);

  const solarRes = h1.base.placeStructure(
    BaseStructureId.SOLAR_GENERATOR,
    { x: 1, y: groundY, z: 0 },
    1,
    h1.playerState.position,
    h1.survival.inventory,
    h1.baseWorldQuery
  );
  assert.equal(solarRes.ok, true);

  const storageRes = h1.base.placeStructure(
    BaseStructureId.STORAGE_CONTAINER,
    { x: 2, y: groundY, z: 0 },
    2,
    h1.playerState.position,
    h1.survival.inventory,
    h1.baseWorldQuery
  );
  assert.equal(storageRes.ok, true);
  const storageId = storageRes.structure!.id;

  const habRes = h1.base.placeStructure(
    BaseStructureId.HABITAT_MODULE,
    { x: -1, y: groundY, z: -4 },
    0,
    h1.playerState.position,
    h1.survival.inventory,
    h1.baseWorldQuery
  );
  assert.equal(habRes.ok, true);

  // Put specific items into the Storage Container
  const basaltSlot = h1.survival.inventory
    .getAllSlots()
    .findIndex((s) => s.itemId === ItemId.BASALT_BLOCK);
  assert.ok(basaltSlot >= 0);
  const transferRes = h1.base.transferPlayerToContainer(
    h1.survival.inventory,
    basaltSlot,
    storageId,
    5
  );
  assert.equal(transferRes.ok, true);

  const expectedPlayerBasalt = h1.survival.inventory.getItemCount(
    ItemId.BASALT_BLOCK
  );

  // Save via PersistenceCoordinator
  const coord1 = new PersistenceCoordinator(
    h1.snapshotSource,
    h1.restoreTargets,
    () => true,
    { backend: db }
  );
  try {
    await coord1.initialize();
    const saveRes = await coord1.saveNow('manual', true);
    assert.equal(saveRes.ok, true);
  } finally {
    coord1.dispose();
  }

  // Simulate full browser reload into a brand-new harness with DIFFERENT default seed
  const h2 = createSimulationHarness(11111);
  const coord2 = new PersistenceCoordinator(
    h2.snapshotSource,
    h2.restoreTargets,
    () => true,
    { backend: db }
  );
  try {
    const initState = await coord2.initialize();
    assert.equal(initState.hasSave, true);
    assert.equal(initState.saveSummary?.seed, 77315);
    assert.equal(initState.saveSummary?.repairedSystemsCount, 3);
    assert.equal(initState.saveSummary?.structureCount, 4);

    const cont = await coord2.continueSavedWorld();
    assert.equal(cont.ok, true);
    assert.equal(cont.restoreResult?.safeSpawnFallbackUsed, false);

    // Verify exact restoration across every subsystem
    assert.equal(h2.generator.getSeed(), 77315);
    assert.equal(h2.streamer.getBlock(2, groundY - 1, 2), VoxelBlockType.AIR);
    assert.equal(
      h2.streamer.getBlock(3, groundY, 2),
      VoxelBlockType.ALLOY_PLATE
    );
    assert.equal(h2.modifications.getModificationCount(), 2);
    assert.equal(h2.getPortableLights().length, 1);

    assert.equal(h2.playerState.position.x, -2.5);
    assert.equal(h2.playerState.position.z, 2.5);
    assert.equal(h2.playerState.yaw, 1.23);
    assert.equal(h2.playerState.cameraMode, CameraMode.FIRST_PERSON);
    assert.equal(h2.playerState.hasMinedOrCraftedComponents, true);

    assert.equal(h2.survival.health.getMaxHealth(), upgradedMaxHealth);
    assert.equal(h2.survival.health.getCurrentHealth(), savedHealth);
    assert.equal(h2.survival.oxygen.getMaxOxygen(), upgradedMaxOxygen);
    assert.ok(
      Math.abs(h2.survival.oxygen.getCurrentOxygen() - savedOxygen) < 0.01
    );
    assert.equal(h2.survival.inventory.getSelectedHotbarSlot(), 2);
    assert.equal(
      h2.survival.inventory.getItemCount(ItemId.BASALT_BLOCK),
      expectedPlayerBasalt
    );

    // Verify Ship repairs + Spacecraft SafeZone active
    assert.equal(h2.shipRepair.state.isFullyRepaired(), true);
    const shipSafeEval = h2.survival.safeZones.evaluatePosition({
      x: 10.5,
      y: 6,
      z: -17.5,
    });
    assert.equal(shipSafeEval.inSafeZone, true);
    assert.equal(shipSafeEval.zone?.id, SPACECRAFT_SAFE_ZONE_ID);

    // Verify Base Structures restored with exact IDs, no duplicates, powered Habitat safe zone, and Storage contents
    assert.equal(h2.base.getStructureCount(), 4);
    const restoredStorageStruct = h2.base.getStructureById(storageId);
    assert.ok(restoredStorageStruct);
    assert.equal(restoredStorageStruct.rotationQuarterTurns, 2);
    const restoredStorageInv = h2.base.getContainerInventory(storageId);
    assert.ok(restoredStorageInv);
    assert.equal(restoredStorageInv.getItemCount(ItemId.BASALT_BLOCK), 5);

    const power = h2.base.getPowerState();
    assert.equal(power.totalGenerated, 10);
    assert.equal(power.totalConsumed, 6);
    assert.equal(power.activeHabitatCount, 1);

    const habSafeEval = h2.survival.safeZones.evaluatePosition({
      x: 0.5,
      y: groundY,
      z: -2.5,
    });
    assert.equal(habSafeEval.inSafeZone, true);

    // Verify Objectives recognize all completed milestones cleanly
    const objHud = evaluateObjectives({
      hasMinedOrCraftedComponents: h2.playerState.hasMinedOrCraftedComponents,
      shipState: h2.shipRepair.state,
      baseStructureCount: h2.base.getStructureCount(),
      powerState: h2.base.getPowerState(),
      itemCounts: {},
    });
    assert.equal(objHud.allCompleted, true);

    // Verify placing a new structure after restoration does not collide with restored IDs
    h2.survival.inventory.addItem(ItemId.REGOLITH_BLOCK, 4);
    h2.survival.inventory.addItem(ItemId.ALLOY_PLATE_BLOCK, 4);
    const postLoadFloor = h2.base.placeStructure(
      BaseStructureId.BASE_FLOOR,
      { x: 3, y: groundY, z: 0 },
      0,
      h2.playerState.position,
      h2.survival.inventory,
      h2.baseWorldQuery
    );
    assert.equal(postLoadFloor.ok, true);
    assert.notEqual(postLoadFloor.structure!.id, storageId);
    assert.equal(h2.base.getStructureCount(), 5);

    // Verify chunk unload + reload never duplicates structures or reapplies voxel mods twice
    h2.streamer.updateStreaming(200, 200);
    h2.base.syncLoadedChunks((cx, cz) => h2.streamer.isChunkLoaded(cx, cz));
    h2.streamer.preloadAround(0.5, 1.5);
    h2.base.syncLoadedChunks((cx, cz) => h2.streamer.isChunkLoaded(cx, cz));
    assert.equal(h2.base.getStructureCount(), 5);
    assert.equal(h2.streamer.getBlock(2, groundY - 1, 2), VoxelBlockType.AIR);
    assert.equal(
      h2.streamer.getBlock(3, groundY, 2),
      VoxelBlockType.ALLOY_PLATE
    );
  } finally {
    coord2.dispose();
  }
});

test('Restoration: unsafe saved player position falls back safely near Landing Pod without losing progress', () => {
  const h = createSimulationHarness(44209);
  h.survival.inventory.addItem(ItemId.AETHER_CRYSTAL, 9);
  const snap = captureWorldSnapshot(h.snapshotSource, {
    saveId: 'world-safe-spawn',
    slotId: PRIMARY_SAVE_SLOT_ID,
    createdAt: Date.now(),
    revision: 1,
  });

  // Put saved position deep inside solid bedrock terrain (y = 2)
  snap.player.position = { x: 0.5, y: 2, z: 1.5 };

  const res = restoreWorldFromSave(snap, h.restoreTargets);
  assert.equal(res.ok, true);
  assert.equal(res.safeSpawnFallbackUsed, true);
  assert.equal(res.restoredPosition.x, 0.5);
  assert.equal(res.restoredPosition.z, 1.5);
  assert.ok(res.restoredPosition.y >= 6);
  // Progress preserved intact!
  assert.equal(h.survival.inventory.getItemCount(ItemId.AETHER_CRYSTAL), 9);

  // Also test resolveSafePlayerPosition directly with collider obstruction
  const blocked = resolveSafePlayerPosition(
    { x: 5, y: 7, z: 5 },
    {
      isSolidAt: () => false,
      getSurfaceY: () => 7,
      getStaticColliders: () => [
        { minX: 4, maxX: 6, minY: 6, maxY: 12, minZ: 4, maxZ: 6 },
      ],
    }
  );
  assert.equal(blocked.fallbackUsed, true);
  assert.equal(blocked.position.x, 0.5);
});

// ============================================================================
// 4. VALIDATION & CORRUPT SAVE RECOVERY TESTS
// ============================================================================

test('Validation: rejects invalid items, block types, stack overflow, duplicate IDs, orphan storage, and broken ship prerequisites', () => {
  const h = createSimulationHarness(44209);
  const validSnap = captureWorldSnapshot(h.snapshotSource, {
    saveId: 'world-val',
    slotId: PRIMARY_SAVE_SLOT_ID,
    createdAt: Date.now(),
    revision: 1,
  });
  assert.equal(validateSaveGameV1(validSnap).valid, true);

  // Unknown item ID
  const badItem = structuredClone(validSnap);
  badItem.inventory.slots[0] = {
    itemId: 'nonexistent_item' as ItemId,
    quantity: 2,
  };
  assert.equal(validateSaveGameV1(badItem).valid, false);

  // Quantity exceeding maxStack
  const overStack = structuredClone(validSnap);
  overStack.inventory.slots[0] = {
    itemId: ItemId.IMPROVED_O2_TANK,
    quantity: 5,
  };
  assert.equal(validateSaveGameV1(overStack).valid, false);

  // Invalid voxel block type
  const badBlock = structuredClone(validSnap);
  badBlock.voxelModifications.push({
    wx: 1,
    wy: 5,
    wz: 1,
    blockType: 999 as VoxelBlockType,
  });
  assert.equal(validateSaveGameV1(badBlock).valid, false);

  // Broken spaceship prerequisite (LIFE_SUPPORT without HULL_INTEGRITY / POWER_CORE)
  const badShip = structuredClone(validSnap);
  badShip.spaceship.repairedSystems = [ShipSystemId.LIFE_SUPPORT];
  assert.equal(validateSaveGameV1(badShip).valid, false);

  // Orphan storage container referencing missing structure ID
  const orphanStorage = structuredClone(validSnap);
  orphanStorage.storageContainers.push({
    structureId: 'struct-999',
    capacity: 12,
    inventory: {
      version: 1,
      hotbarSize: 12,
      backpackSize: 0,
      selectedHotbarSlot: 0,
      slots: Array.from({ length: 12 }, () => ({ itemId: null, quantity: 0 })),
    },
  });
  assert.equal(validateSaveGameV1(orphanStorage).valid, false);

  // Duplicate structure ID
  const dupStruct = structuredClone(validSnap);
  dupStruct.baseStructures.push(
    {
      id: 'struct-1',
      type: BaseStructureId.BASE_FLOOR,
      origin: { x: 0, y: 7, z: 0 },
      rotationQuarterTurns: 0,
      isPowered: false,
    },
    {
      id: 'struct-1',
      type: BaseStructureId.BASE_WALL,
      origin: { x: 1, y: 7, z: 0 },
      rotationQuarterTurns: 0,
      isPowered: false,
    }
  );
  assert.equal(validateSaveGameV1(dupStruct).valid, false);
});

test('Recovery: corrupt primary save preserves primary untouched and recovers from valid backup', async () => {
  const db = new InMemoryPersistenceDatabase();
  const repo = new SaveRepository(db);
  const h = createSimulationHarness(55123);

  // Commit rev 1 and rev 2 so rev 1 is safely stored in saveBackups
  const snap1 = captureWorldSnapshot(h.snapshotSource, {
    saveId: 'world-rec',
    slotId: PRIMARY_SAVE_SLOT_ID,
    createdAt: 1_700_000_000_000,
    revision: 1,
    now: 1_700_000_000_000,
  });
  await repo.commitSave(PRIMARY_SAVE_SLOT_ID, snap1);

  h.playerState.position.x = 12;
  const snap2 = captureWorldSnapshot(h.snapshotSource, {
    saveId: 'world-rec',
    slotId: PRIMARY_SAVE_SLOT_ID,
    createdAt: 1_700_000_000_000,
    revision: 2,
    now: 1_700_000_060_000,
  });
  await repo.commitSave(PRIMARY_SAVE_SLOT_ID, snap2);

  // Corrupt primary save checksum / payload
  const corruptPrimary = {
    slotId: PRIMARY_SAVE_SLOT_ID,
    checksum: 'deadbeef-corrupt',
    savedAt: 1_700_000_060_000,
    payload: { broken: true },
  };
  db.injectRawPrimary(PRIMARY_SAVE_SLOT_ID, corruptPrimary);

  const loaded = await repo.loadSaveWithRecovery(PRIMARY_SAVE_SLOT_ID);
  assert.equal(loaded.status, 'recovered_from_backup');
  assert.equal(loaded.recoveredFromBackup, true);
  assert.equal(loaded.save?.metadata.revision, 1);
  assert.ok(loaded.notice && loaded.notice.length > 0);

  // Corrupt primary must NOT have been silently deleted or overwritten
  const primaryStillThere = (await db.readPrimaryRaw(PRIMARY_SAVE_SLOT_ID)) as {
    checksum: string;
  };
  assert.equal(primaryStillThere.checksum, 'deadbeef-corrupt');

  // Corrupt backup too -> returns clean corrupt error without throwing
  db.injectRawBackup(PRIMARY_SAVE_SLOT_ID, { garbage: 42 });
  const bothCorrupt = await repo.loadSaveWithRecovery(PRIMARY_SAVE_SLOT_ID);
  assert.equal(bothCorrupt.status, 'corrupt');
  assert.ok(bothCorrupt.errorMessage);
});

// ============================================================================
// 5. SCHEMA MIGRATION TESTS
// ============================================================================

test('Migration: upgrades legacy v0 save to v1 cleanly and rejects unknown future versions safely', () => {
  const h = createSimulationHarness(44209);
  const current = captureWorldSnapshot(h.snapshotSource, {
    saveId: 'world-mig',
    slotId: PRIMARY_SAVE_SLOT_ID,
    createdAt: 1_700_000_000_000,
    revision: 1,
    now: 1_700_000_000_000,
  });

  // Construct a legacy v0 payload missing v1 fields (portableLights, bodyYaw, hasMinedOrCraftedComponents)
  const legacyV0: Record<string, unknown> = {
    schemaVersion: 0,
    metadata: {
      seed: 44209,
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_010_000,
    },
    player: {
      position: { x: 1, y: 7, z: 2 },
      yaw: 0.4,
      pitch: 0.1,
      health: 90,
      maxHealth: 100,
      oxygen: 85,
      maxOxygen: 100,
      equipment: current.player.equipment,
    },
    inventory: current.inventory,
    voxelModifications: [],
  };

  const migRes = migrateSavePayload(legacyV0);
  assert.equal(migRes.ok, true);
  assert.equal(migRes.migrated, true);
  assert.equal(migRes.fromVersion, 0);
  assert.equal(migRes.toVersion, SAVE_SCHEMA_VERSION);
  assert.equal(migRes.save?.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(migRes.save?.player.bodyYaw, 0.4);
  assert.equal(migRes.save?.story.cinematicCompleted, true);
  // Original v0 input must remain untouched
  assert.equal(legacyV0.schemaVersion, 0);

  // Unknown future schema version must be rejected safely
  const futureSave = { ...current, schemaVersion: 99 };
  const futureRes = migrateSavePayload(futureSave);
  assert.equal(futureRes.ok, false);
  assert.equal(futureRes.errorCode, 'UNSUPPORTED_FUTURE_VERSION');
});

test('Migration: v1 -> v2 preserves world, player, inventory, voxel edits, lights, ship repairs, base structures, and storage containers while initializing safe default story state', async () => {
  const db = new InMemoryPersistenceDatabase();
  const h1 = createSimulationHarness(68123);
  const groundY = h1.streamer.getSurfaceY(1, 1);

  h1.modifications.setModification(2, groundY - 1, 2, VoxelBlockType.AIR);
  h1.addPortableLight({ x: 2.5, y: groundY, z: 0.5 });
  h1.survival.inventory.addItem(ItemId.ALLOY_PLATE_BLOCK, 20);
  h1.survival.inventory.addItem(ItemId.REGOLITH_BLOCK, 12);
  h1.survival.inventory.addItem(ItemId.BASALT_BLOCK, 12);
  h1.survival.inventory.addItem(ItemId.AETHER_CRYSTAL, 6);
  h1.playerState.position = { x: -2.5, y: groundY, z: 2.5 };

  assert.equal(
    h1.shipRepair.attemptRepair(
      ShipSystemId.HULL_INTEGRITY,
      h1.survival.inventory,
      true
    ).ok,
    true
  );

  const floorRes = h1.base.placeStructure(
    BaseStructureId.BASE_FLOOR,
    { x: 0, y: groundY, z: 0 },
    0,
    h1.playerState.position,
    h1.survival.inventory,
    h1.baseWorldQuery
  );
  assert.equal(floorRes.ok, true);

  const storageRes = h1.base.placeStructure(
    BaseStructureId.STORAGE_CONTAINER,
    { x: 1, y: groundY, z: 0 },
    1,
    h1.playerState.position,
    h1.survival.inventory,
    h1.baseWorldQuery
  );
  assert.equal(storageRes.ok, true);
  const storageId = storageRes.structure!.id;
  const basaltSlot = h1.survival.inventory
    .getAllSlots()
    .findIndex((s) => s.itemId === ItemId.BASALT_BLOCK);
  assert.ok(basaltSlot >= 0);
  assert.equal(
    h1.base.transferPlayerToContainer(
      h1.survival.inventory,
      basaltSlot,
      storageId,
      4
    ).ok,
    true
  );

  // Build an authentic legacy SaveGameV1 payload (schemaVersion: 1, NO story or outpost properties)
  const v3Snap = captureWorldSnapshot(h1.snapshotSource, {
    saveId: 'legacy-v1-world',
    slotId: PRIMARY_SAVE_SLOT_ID,
    createdAt: 1_700_000_000_000,
    revision: 3,
    now: 1_700_000_090_000,
  });
  const {
    story: _omitStory,
    outpost: _omitOutpost,
    underground: _omitUnderground,
    launchPrep: _omitLaunchPrep,
    ...rest
  } = v3Snap;
  const legacyV1: SaveGameV1 = {
    ...rest,
    schemaVersion: 1,
  };

  // Inject legacy v1 envelope directly into IndexedDB store with valid checksum
  const legacyEnvelope = {
    slotId: PRIMARY_SAVE_SLOT_ID,
    checksum: computeSaveChecksum(legacyV1 as unknown as typeof v3Snap),
    savedAt: legacyV1.metadata.updatedAt,
    payload: legacyV1 as unknown as typeof v3Snap,
  };
  db.injectRawPrimary(PRIMARY_SAVE_SLOT_ID, legacyEnvelope);

  // Boot fresh harness + PersistenceCoordinator to load & migrate legacy v1 save
  const h2 = createSimulationHarness(12345);
  const coord2 = new PersistenceCoordinator(
    h2.snapshotSource,
    h2.restoreTargets,
    () => true,
    { backend: db }
  );
  try {
    const init = await coord2.initialize();
    assert.equal(init.hasSave, true);
    assert.equal(init.saveSummary?.seed, 68123);
    assert.equal(init.saveSummary?.chapterNumber, 1);

    const cont = await coord2.continueSavedWorld();
    assert.equal(cont.ok, true);

    // Verify 100% preservation of legacy v1 world + safe default story state
    assert.equal(h2.generator.getSeed(), 68123);
    assert.equal(h2.streamer.getBlock(2, groundY - 1, 2), VoxelBlockType.AIR);
    assert.equal(h2.getPortableLights().length, 1);
    assert.equal(h2.playerState.position.x, -2.5);
    assert.equal(
      h2.shipRepair.state.isRepaired(ShipSystemId.HULL_INTEGRITY),
      true
    );
    assert.equal(h2.base.getStructureCount(), 2);
    assert.equal(
      h2.base.getContainerInventory(storageId)?.getItemCount(ItemId.BASALT_BLOCK),
      4
    );

    // Story state initialized safely: cinematicCompleted = true so legacy saves don't replay prologue
    const restoredStory = h2.story.exportState();
    assert.equal(restoredStory.cinematicCompleted, true);
    assert.equal(restoredStory.currentChapterId, 'ch1_alone_on_nova7');
    assert.equal(restoredStory.metrics.baseStructuresBuilt, 2);
    assert.equal(restoredStory.metrics.shipSystemsRepaired, 1);
  } finally {
    coord2.dispose();
  }
});

test('Story Persistence: SaveGameV2 round-trip preserves cinematicCompleted, missions, tutorials, journal logs, and rejects invalid story payloads', async () => {
  const db = new InMemoryPersistenceDatabase();
  const h1 = createSimulationHarness(54321);

  h1.story.markCinematicCompletedAndBeginChapter1(true);
  h1.story.dismissChapterIntro();
  h1.story.completeSuitDiagnostics();
  h1.story.recordMovement(3.5, true);
  h1.story.recordBlockMined(VoxelBlockType.BASALT);
  h1.story.recordBlockMined(VoxelBlockType.CRYSTAL_ORE);

  const coord1 = new PersistenceCoordinator(
    h1.snapshotSource,
    h1.restoreTargets,
    () => true,
    { backend: db }
  );
  try {
    await coord1.initialize();
    const saveRes = await coord1.saveNow('story-save', true);
    assert.equal(saveRes.ok, true);
  } finally {
    coord1.dispose();
  }

  // Reload into fresh harness
  const h2 = createSimulationHarness(99999);
  const coord2 = new PersistenceCoordinator(
    h2.snapshotSource,
    h2.restoreTargets,
    () => true,
    { backend: db }
  );
  try {
    const init = await coord2.initialize();
    assert.equal(init.hasSave, true);
    assert.equal(init.saveSummary?.chapterNumber, 1);
    assert.equal(init.saveSummary?.chapterTitle, 'Alone on NOVA-7');
    assert.equal(init.saveSummary?.missionTitle, 'Surface Salvage');

    const cont = await coord2.continueSavedWorld();
    assert.equal(cont.ok, true);

    const hud = h2.story.getHudState();
    assert.equal(hud.cinematicCompleted, true);
    assert.equal(hud.activeMission?.id, 'ch1_m2_resources');
    assert.ok(hud.completedMissionIds.includes('ch1_m1_diagnostics'));
    assert.ok(hud.unlockedJournalIds.includes('log_malfunction_blackbox'));
    assert.ok(hud.unlockedJournalIds.includes('disc_aether_crystal'));
    assert.ok(hud.completedTutorialIds.includes('suit_diagnostics'));
    assert.ok(hud.completedTutorialIds.includes('movement_camera'));
  } finally {
    coord2.dispose();
  }

  // Validator rejects corrupt story payloads
  const validSnap = captureWorldSnapshot(h1.snapshotSource, {
    saveId: 'story-val',
    slotId: PRIMARY_SAVE_SLOT_ID,
    createdAt: Date.now(),
    revision: 1,
  });
  assert.equal(validateSaveGameV2(validSnap).valid, true);

  const badChapter = structuredClone(validSnap);
  badChapter.story.currentChapterId = 'invalid_chapter' as never;
  assert.equal(validateSaveGameV2(badChapter).valid, false);

  const badMetric = structuredClone(validSnap);
  badMetric.story.metrics.blocksMined = -5;
  assert.equal(validateSaveGameV2(badMetric).valid, false);
});

// ============================================================================
// 6. AUTOSAVE MANAGER TESTS
// ============================================================================

test('Autosave: debounces mutations, skips when clean/paused/restoring, and prevents overlapping writes', async () => {
  let canSave = true;
  let restoring = false;
  let activeWrites = 0;
  let maxConcurrentWrites = 0;
  let totalSaves = 0;

  const autosave = new AutosaveManager(
    {
      canAutosave: () => canSave,
      isRestoring: () => restoring,
      executeSave: async () => {
        activeWrites++;
        maxConcurrentWrites = Math.max(maxConcurrentWrites, activeWrites);
        await new Promise((r) => setTimeout(r, 25));
        totalSaves++;
        activeWrites--;
        return { ok: true, savedAt: Date.now(), revision: totalSaves };
      },
    },
    { periodicIntervalMs: 80, eventDebounceMs: 30 }
  );

  // Clean flush should not write when forceEvenIfClean is false
  await autosave.flushNow('noop', false);
  assert.equal(totalSaves, 0);

  // Rapid mutations debounce into a single write
  autosave.markDirty('mine-1');
  autosave.markDirty('mine-2');
  autosave.markDirty('mine-3');
  await new Promise((r) => setTimeout(r, 160));
  assert.equal(totalSaves, 1);

  // Restoring suppresses markDirty and flushNow
  restoring = true;
  autosave.markDirty('during-restore');
  const blocked = await autosave.flushNow('during-restore', true);
  assert.equal(blocked.ok, false);
  assert.equal(totalSaves, 1);
  restoring = false;

  // Paused suppresses periodic/debounced autosave
  canSave = false;
  autosave.start();
  autosave.markDirty('while-paused');
  await new Promise((r) => setTimeout(r, 110));
  assert.equal(totalSaves, 1);
  autosave.stop();

  // Single-flight lock prevents overlapping writes under concurrent flushes
  canSave = true;
  autosave.markDirty('concurrent-1', false);
  const p1 = autosave.flushNow('flush-1', true);
  autosave.markDirty('concurrent-2', false);
  const p2 = autosave.flushNow('flush-2', true);
  await Promise.all([p1, p2]);
  assert.equal(maxConcurrentWrites, 1);
  assert.ok(totalSaves >= 2);

  autosave.dispose();
});

// ============================================================================
// 7. NEW WORLD RESET TESTS
// ============================================================================

test('New World Reset: generates distinct seed, clears prior world/structures/repairs, and archives old save safely', async () => {
  const db = new InMemoryPersistenceDatabase();
  const h = createSimulationHarness(44209);
  const coord = new PersistenceCoordinator(
    h.snapshotSource,
    h.restoreTargets,
    () => true,
    { backend: db }
  );
  try {
    await coord.initialize();

    // Make edits in world 1
    const groundY = h.streamer.getSurfaceY(0, 0);
    h.modifications.setModification(2, groundY - 1, 2, VoxelBlockType.AIR);
    h.survival.inventory.addItem(ItemId.ALLOY_PLATE_BLOCK, 20);
    h.survival.inventory.addItem(ItemId.REGOLITH_BLOCK, 20);
    const placeRes = h.base.placeStructure(
      BaseStructureId.BASE_FLOOR,
      { x: 2, y: groundY, z: 0 },
      0,
      h.playerState.position,
      h.survival.inventory,
      h.baseWorldQuery
    );
    assert.equal(placeRes.ok, true);
    await coord.saveNow('before-new-world', true);
    assert.equal(h.base.getStructureCount(), 1);
    assert.equal(h.modifications.getModificationCount(), 1);

    // Start New World
    const { seed: newSeed, commitResult } = await coord.startNewWorld((s) =>
      h.resetForSeed(s)
    );
    assert.equal(commitResult.ok, true);
    assert.notEqual(newSeed, 44209);
    assert.equal(h.generator.getSeed(), newSeed);
    assert.equal(h.base.getStructureCount(), 0);
    assert.equal(h.modifications.getModificationCount(), 0);
    assert.equal(h.shipRepair.state.getRepairedCount(), 0);

    // Previous world should still be archived safely in saveBackups
    const archived = (await db.readBackupRaw(
      PRIMARY_SAVE_SLOT_ID
    )) as SaveRecordEnvelope;
    assert.ok(archived);
    assert.equal(archived.payload.metadata.seed, 44209);
    assert.equal(archived.payload.baseStructures.length, 1);
    assert.equal(computeSaveChecksum(archived.payload), archived.checksum);
  } finally {
    coord.dispose();
  }
});
