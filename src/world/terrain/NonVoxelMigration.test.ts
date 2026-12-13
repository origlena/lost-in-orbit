/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { AnimationController } from '../../assets/AnimationController';
import {
  createNova7AssetRegistry,
  NOVA7_RUNTIME_ASSET_MANIFEST,
} from '../../assets/AssetRegistry';
import { CameraMode, InputSnapshot, PlayerState, Vec3 } from '../../engine/types';
import { createDefaultAssistanceState } from '../../gameplay/assistance/AssistanceTypes';
import { BasePlacementSystem } from '../../gameplay/base/BasePlacementSystem';
import { BaseStructureManager } from '../../gameplay/base/BaseStructureManager';
import { BaseStructureId } from '../../gameplay/base/BaseTypes';
import { createDefaultCreatureState } from '../../gameplay/creatures/CreatureTypes';
import { InventorySystem } from '../../gameplay/inventory/InventorySystem';
import { EquipmentSlot, ItemId } from '../../gameplay/inventory/ItemTypes';
import { createDefaultLaunchPrepState } from '../../gameplay/launch/LaunchPrepTypes';
import { createDefaultNavigationState } from '../../gameplay/navigation/NavigationTypes';
import { createDefaultOutpostState } from '../../gameplay/outpost/OutpostTypes';
import { PersistenceCoordinator } from '../../gameplay/persistence/PersistenceCoordinator';
import {
  computeSaveChecksum,
  InMemoryPersistenceDatabase,
} from '../../gameplay/persistence/PersistenceDatabase';
import {
  GAME_VERSION,
  PRIMARY_SAVE_SLOT_ID,
  SaveGame,
  SAVE_SCHEMA_VERSION,
} from '../../gameplay/persistence/PersistenceTypes';
import { SaveRepository } from '../../gameplay/persistence/SaveRepository';
import {
  resolveSafePlayerPosition,
  SaveRestoreTargets,
} from '../../gameplay/persistence/SaveRestorer';
import { ResearchDatabase } from '../../gameplay/research/ResearchDatabase';
import { ResearchScanner } from '../../gameplay/research/ResearchScanner';
import { createDefaultResearchState } from '../../gameplay/research/ResearchTypes';
import { createDefaultSpaceflightState } from '../../gameplay/spaceflight/SpaceflightSystem';
import { createDefaultStoryState } from '../../gameplay/story/CampaignData';
import { createDefaultStoryCodexState } from '../../gameplay/story/StoryCodex';
import { SafeZoneManager } from '../../gameplay/survival/SafeZoneManager';
import { createDefaultUndergroundState } from '../../gameplay/underground/UndergroundTypes';
import { AstronautCharacter } from '../../player/AstronautCharacter';
import { PhysicsAuxState, stepPlayerPhysics } from '../../player/VoxelPhysics';
import { ChunkStreamer } from '../ChunkStreamer';
import { VoxelModificationStore } from '../VoxelModificationStore';
import { VoxelBlockType } from '../VoxelTypes';
import { WorldEventBus } from '../WorldEvents';
import { WorldGenerator } from '../WorldGenerator';
import { DEFAULT_WORLD_RUNTIME_CONFIG } from '../runtime/WorldRuntimeTypes';
import { TerrainWorldRuntime } from './TerrainWorldRuntime';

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
    id: 'test-astronaut',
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

test('Default world runtime is continuous non-voxel terrain with legacy rollback available', () => {
  assert.equal(DEFAULT_WORLD_RUNTIME_CONFIG.activeRuntime, 'terrain');
  assert.equal(DEFAULT_WORLD_RUNTIME_CONFIG.enableTerrainPrototype, true);
  assert.equal(DEFAULT_WORLD_RUNTIME_CONFIG.enableLegacyVoxelFallback, true);
});

test('Full-scale NOVA-7 TerrainWorldRuntime mounts 3x3 biomes, landmarks, 3D caves, and resource nodes cleanly', () => {
  const scene = new THREE.Scene();
  const runtime = new TerrainWorldRuntime(scene);
  runtime.initialize();

  try {
    const bounds = runtime.getPlayableBounds();
    assert.equal(bounds.minX, -238);
    assert.equal(bounds.maxX, 238);
    assert.equal(bounds.minZ, -238);
    assert.equal(bounds.maxZ, 238);

    // Sample multiple distinct NOVA-7 sectors
    const basin = runtime.getSurfaceAt(0.5, 1.5);
    const highlands = runtime.getSurfaceAt(-56, -86);
    const crystalFields = runtime.getSurfaceAt(72, 18);
    const spire = runtime.getSurfaceAt(-102, 74);

    assert.ok(basin && basin.isWalkable);
    assert.ok(highlands);
    assert.ok(crystalFields);
    assert.ok(spire);

    const sectors = new Set([
      basin.biomeId,
      highlands.biomeId,
      crystalFields.biomeId,
      spire.biomeId,
    ]);
    assert.ok(sectors.size >= 3, 'NOVA-7 must span distinct multi-biome regions');

    // Handcrafted landmarks & cave interactables
    const interactables = runtime.getLandmarkInteractables();
    assert.ok(interactables.length >= 4);

    // Surface collision suppression inside Subglacial shaft + 3D Frozen Caves
    assert.equal(runtime.shouldSuppressSurfaceCollision(9.5, 2.0, -86.5), true);
    assert.equal(runtime.shouldSuppressSurfaceCollision(-80, -1.5, 22), true);
    assert.equal(runtime.isInsideCaveOrUnderground(-80, -1.5, 22), true);
    assert.equal(runtime.shouldSuppressSurfaceCollision(0.5, 6.5, 1.5), false);

    // Step player physics inside continuous terrain without sinking
    const spawnY = runtime.getSurfaceHeightAt(0.5, 1.5)!;
    const player = createTestPlayer(0.5, spawnY, 1.5);
    const aux: PhysicsAuxState = { coyoteTimer: 0, jumpBufferTimer: 0 };
    for (let i = 0; i < 60; i++) {
      stepPlayerPhysics(
        player,
        aux,
        createEmptyInput({ moveForward: 1 }),
        1 / 60,
        runtime
      );
      const h = runtime.getSurfaceHeightAt(player.position.x, player.position.z)!;
      assert.ok(player.position.y >= h - 0.05);
    }
  } finally {
    runtime.dispose();
  }
});

test('3D ResourceNodeManager raycasts, harvests with exact inventory drops, and respawns nodes', () => {
  const scene = new THREE.Scene();
  const runtime = new TerrainWorldRuntime(scene);
  runtime.initialize();

  try {
    const resMgr = runtime.getResourceNodeManager();
    assert.ok(resMgr);
    const targetNode = resMgr.getNodeById('lb_crystal_1');
    assert.ok(targetNode);

    const origin: Vec3 = {
      x: targetNode.position.x,
      y: targetNode.position.y + 0.65,
      z: targetNode.position.z + 3.2,
    };
    const hit = runtime.raycastInteractTarget(origin, { x: 0, y: 0, z: -1 }, 6.5);
    assert.ok(hit);
    assert.equal(hit.node.id, 'lb_crystal_1');
    assert.equal(hit.node.definition.itemId, ItemId.AETHER_CRYSTAL);

    const harvest = runtime.harvestResourceNode(hit.node.id);
    assert.ok(harvest && harvest.ok);
    assert.equal(harvest.itemId, ItemId.AETHER_CRYSTAL);
    assert.equal(harvest.blockType, VoxelBlockType.CRYSTAL_ORE);
    assert.equal(harvest.quantity, 2);

    // Depleted node is ignored by raycast immediately
    const secondHit = runtime.raycastInteractTarget(origin, { x: 0, y: 0, z: -1 }, 6.5);
    assert.equal(secondHit, null);

    // Advancing 50 seconds respawns the node
    runtime.update(50, { x: 0.5, y: 6, z: 1.5 });
    const respawnHit = runtime.raycastInteractTarget(origin, { x: 0, y: 0, z: -1 }, 6.5);
    assert.ok(respawnHit);
    assert.equal(respawnHit.node.id, 'lb_crystal_1');

    // ResearchScanner recognizes resource_node and landmark targets
    const db = new ResearchDatabase(createDefaultResearchState());
    const scanner = new ResearchScanner(db);
    const scanNode = scanner.scan(
      origin,
      {
        kind: 'resource_node',
        coords: targetNode.position,
        blockType: VoxelBlockType.CRYSTAL_ORE,
        entityId: targetNode.id,
      }
    );
    assert.equal(scanNode.ok, true);
    assert.equal(scanNode.entry?.id, 'res_crystal');

    const scanLandmark = scanner.scan(
      { x: 16, y: 7, z: -82 },
      {
        kind: 'landmark',
        coords: { x: 16, y: 7, z: -82 },
        entityId: 'outpost_comms_relay',
      }
    );
    assert.equal(scanLandmark.ok, true);
    assert.equal(scanLandmark.entry?.id, 'res_outpost_comms');
  } finally {
    runtime.dispose();
  }
});

test('BasePlacementSystem supports continuous terrain slope rules and deck stacking', () => {
  const safeZones = new SafeZoneManager();
  const base = new BaseStructureManager(safeZones);
  const placement = new BasePlacementSystem();
  const inv = new InventorySystem();
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 12);
  inv.addItem(ItemId.REGOLITH_BLOCK, 12);
  inv.addItem(ItemId.BASALT_BLOCK, 12);
  inv.addItem(ItemId.AETHER_CRYSTAL, 12);

  let steepMode = false;
  const worldQuery = {
    isChunkLoaded: () => true,
    isSolidVoxel: () => false,
    getProtectedLandmarkColliders: () => [],
    sampleTerrainSurface: (x: number, z: number) => ({
      inBounds: true,
      height: steepMode ? 6.0 + (x + z) * 0.85 : 6.14,
      slopeY: steepMode ? 0.62 : 0.99,
    }),
    isInsideCaveOrUnderground: () => false,
  };

  const playerPos = { x: -2, y: 6.14, z: -2 };

  // Steep ridge rejected without spending items
  steepMode = true;
  const rejected = base.placeStructure(
    BaseStructureId.BASE_FLOOR,
    { x: 3, y: 6.14, z: 3 },
    0,
    playerPos,
    inv,
    worldQuery
  );
  assert.equal(rejected.ok, false);
  assert.equal(inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK), 12);

  // Flat terrain snaps to exact fractional surface height 6.14
  steepMode = false;
  const floorRes = base.placeStructure(
    BaseStructureId.BASE_FLOOR,
    { x: 3, y: 6.14, z: 3 },
    0,
    playerPos,
    inv,
    worldQuery
  );
  assert.equal(floorRes.ok, true);
  assert.equal(floorRes.structure?.origin.y, 6.14);

  // Storage container placed on the deck snaps cleanly to deck top (6.14 + 0.22 = 6.36)
  const storageValidation = placement.validatePlacement(
    BaseStructureId.STORAGE_CONTAINER,
    { x: 3, y: 6.14, z: 3 },
    0,
    playerPos,
    inv,
    worldQuery,
    base.getStructures()
  );
  assert.equal(storageValidation.canPlace, true);
  assert.equal(storageValidation.origin.y, 6.36);

  const storageRes = base.placeStructure(
    BaseStructureId.STORAGE_CONTAINER,
    { x: 3, y: 6.14, z: 3 },
    0,
    playerPos,
    inv,
    worldQuery
  );
  assert.equal(storageRes.ok, true);
  assert.equal(storageRes.structure?.origin.y, 6.36);
});

test('AstronautCharacter actions, AnimationController crossfades, and AssetRegistry manifest work deterministically', () => {
  const registry = createNova7AssetRegistry();
  assert.ok(registry.getMaterialPreset('nova7_aether_crystal'));
  assert.ok(NOVA7_RUNTIME_ASSET_MANIFEST.length >= 10);

  const scene = new THREE.Scene();
  const astronaut = new AstronautCharacter(false);
  scene.add(astronaut.root);

  const player = createTestPlayer(0, 6.1, 0);
  astronaut.triggerInteractAction();
  astronaut.triggerDamageReaction();
  astronaut.sync(player, 1 / 60, 0.2, 6.1);

  astronaut.setDeadState(true);
  for (let i = 0; i < 10; i++) {
    astronaut.sync(player, 1 / 60, 0, 6.1);
  }
  astronaut.setDeadState(false);
  astronaut.dispose(scene);

  // AnimationController crossfade & dispose
  const rig = new THREE.Group();
  const trackIdle = new THREE.NumberKeyframeTrack('.position[y]', [0, 1], [0, 0.1]);
  const trackWalk = new THREE.NumberKeyframeTrack('.position[y]', [0, 0.5], [0, 0.25]);
  const idleClip = new THREE.AnimationClip('idle', 1, [trackIdle]);
  const walkClip = new THREE.AnimationClip('walk', 0.5, [trackWalk]);

  const anim = new AnimationController(rig, [idleClip, walkClip]);
  assert.equal(anim.play('idle'), true);
  assert.equal(anim.getActiveClipName(), 'idle');
  assert.equal(anim.play('walk', { fadeDuration: 0.1 }), true);
  assert.equal(anim.getActiveClipName(), 'walk');
  anim.update(0.016);
  anim.dispose();
  assert.equal(anim.play('idle'), false);
});

test('Legacy SaveGameV8 backup, migration notice, fractional base regrounding, and Frozen Cave position safety work end-to-end', async () => {
  const db = new InMemoryPersistenceDatabase();
  const repo = new SaveRepository(db);

  // Build valid SaveGameV8 payload carrying legacy voxel edits and base structures
  const generator = new WorldGenerator({ seed: 44209 });
  const mods = new VoxelModificationStore();
  mods.setModification(2, 5, 2, VoxelBlockType.AIR);
  const events = new WorldEventBus();
  const streamer = new ChunkStreamer(generator, mods, events);
  streamer.preloadAround(0, 0);
  const inv = new InventorySystem();
  inv.addItem(ItemId.AETHER_CRYSTAL, 5);

  const story = createDefaultStoryState();
  story.cinematicCompleted = true;
  story.currentChapterId = 'ch1_alone_on_nova7';
  story.currentMissionId = 'ch1_m2_resources';
  story.completedMissionIds = ['ch1_m1_diagnostics'];
  story.unlockedJournalIds = ['log_malfunction_blackbox'];
  story.metrics.blocksMined = 4;
  story.metrics.baseStructuresBuilt = 2;

  const legacySave: SaveGame = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    metadata: {
      saveId: 'legacy-voxel-slot',
      slotId: PRIMARY_SAVE_SLOT_ID,
      schemaVersion: SAVE_SCHEMA_VERSION,
      gameVersion: GAME_VERSION,
      seed: 44209,
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_005_000,
      revision: 3,
    },
    player: {
      position: { x: 2.5, y: 6.25, z: 2.5 },
      yaw: 0.2,
      pitch: 0.0,
      bodyYaw: 0.2,
      cameraMode: CameraMode.THIRD_PERSON,
      health: 95,
      maxHealth: 100,
      oxygen: 90,
      maxOxygen: 100,
      hasMinedOrCraftedComponents: true,
      equipment: {
        [EquipmentSlot.OXYGEN_TANK]: ItemId.STANDARD_O2_TANK,
        [EquipmentSlot.SUIT_MOD]: null,
      },
    },
    inventory: inv.serialize(),
    voxelModifications: mods.exportRecords(),
    portableLights: [{ x: 1.5, y: 6.1, z: 1.5 }],
    spaceship: {
      repairedSystems: [],
    },
    baseStructures: [
      {
        id: 'struct-legacy-floor',
        type: BaseStructureId.BASE_FLOOR,
        origin: { x: 4, y: 6, z: 4 },
        rotationQuarterTurns: 0,
        isPowered: false,
      },
      {
        id: 'struct-legacy-storage',
        type: BaseStructureId.STORAGE_CONTAINER,
        origin: { x: 4, y: 7, z: 4 },
        rotationQuarterTurns: 1,
        isPowered: false,
      },
    ],
    storageContainers: [
      {
        structureId: 'struct-legacy-storage',
        capacity: 12,
        inventory: new InventorySystem({ hotbarSize: 12, backpackSize: 0 }).serialize(),
      },
    ],
    story,
    outpost: createDefaultOutpostState(),
    underground: createDefaultUndergroundState(),
    launchPrep: createDefaultLaunchPrepState(),
    spaceflight: createDefaultSpaceflightState(),
    assistance: createDefaultAssistanceState(),
    navigation: createDefaultNavigationState(),
    research: createDefaultResearchState(),
    storyCodex: createDefaultStoryCodexState(),
    creatures: createDefaultCreatureState(),
  };

  db.injectRawPrimary(PRIMARY_SAVE_SLOT_ID, {
    slotId: PRIMARY_SAVE_SLOT_ID,
    checksum: computeSaveChecksum(legacySave),
    savedAt: legacySave.metadata.updatedAt,
    payload: legacySave,
  });

  // Frozen Cave position resolution succeeds without forcing fallback
  const safeCave = resolveSafePlayerPosition(
    { x: -80, y: -1.4, z: 22 },
    {
      isSolidAt: () => false,
      getSurfaceY: () => 6.25,
      getStaticColliders: () => [],
      isContinuousTerrain: true,
      shouldSuppressSurfaceCollision: (x, y, z) => x < -48 && z > 4 && y < 6,
    }
  );
  assert.equal(safeCave.fallbackUsed, false);
  assert.equal(safeCave.position.y, -1.4);

  let restoredStructures: SaveGame['baseStructures'] = [];
  const targets: SaveRestoreTargets = {
    clearTransientState: () => {},
    reconstructWorld: () => {},
    isChunkLoaded: () => true,
    isSolidAt: () => false,
    getSurfaceY: () => 6.25,
    getStaticColliders: () => [],
    isContinuousTerrain: true,
    shouldSuppressSurfaceCollision: () => false,
    restoreBaseStructures: (structs) => {
      restoredStructures = [...structs];
    },
    restoreShipRepairs: () => {},
    restorePlayerInventory: () => true,
    restoreEquipmentAndVitals: () => {},
    syncBaseVisualsAndPower: () => {},
    restorePlayerAndCamera: () => {},
    syncProgressionAndHud: () => {},
  };

  const coord = new PersistenceCoordinator(
    {
      getWorldSeed: () => 44209,
      getPlayerPosition: () => ({ x: 0.5, y: 6.25, z: 1.5 }),
      getPlayerOrientation: () => ({ yaw: 0, pitch: 0, bodyYaw: 0 }),
      getCameraMode: () => CameraMode.THIRD_PERSON,
      getHealthState: () => ({ current: 100, max: 100 }),
      getOxygenState: () => ({ current: 100, max: 100 }),
      getEquipmentSnapshot: () => ({
        [EquipmentSlot.OXYGEN_TANK]: ItemId.STANDARD_O2_TANK,
        [EquipmentSlot.SUIT_MOD]: null,
      }),
      getHasMinedOrCraftedComponents: () => true,
      getSerializedInventory: () => inv.serialize(),
      getVoxelModifications: () => [],
      getPortableLights: () => [],
      getRepairedShipSystems: () => [],
      getSerializedBaseStructures: () => [],
      getSerializedStorageContainers: () => [],
      getStoryState: () => legacySave.story,
    },
    targets,
    () => true,
    { backend: db, isNonVoxelRuntime: true }
  );

  try {
    await coord.initialize();
    const res = await coord.continueSavedWorld();
    assert.equal(
      res.ok,
      true,
      `Expected continueSavedWorld ok, got load=${JSON.stringify(res.loadResult)} restore=${JSON.stringify(res.restoreResult)}`
    );
    assert.equal(restoredStructures.length, 2);
    assert.equal(restoredStructures[0].origin.y, 6.25);
    assert.equal(restoredStructures[1].origin.y, 6.47);
    assert.ok(
      coord.getState().recoveryNotice?.includes('Legacy SaveGameV8 backed up')
    );

    const backupRaw = await db.readPrimaryRaw(
      `${PRIMARY_SAVE_SLOT_ID}-pre-nonvoxel-v8-backup`
    );
    assert.ok(backupRaw, 'Pre-migration read-only backup slot must exist');
  } finally {
    coord.dispose();
    repo.close();
  }
});
