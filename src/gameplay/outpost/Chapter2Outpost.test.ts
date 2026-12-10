import assert from 'node:assert/strict';
import test from 'node:test';
import { CameraMode } from '../../engine/types';
import { VoxelBlockType } from '../../world/VoxelTypes';
import { BaseStructureId } from '../base/BaseTypes';
import { CraftingSystem } from '../crafting/CraftingSystem';
import { InventorySystem } from '../inventory/InventorySystem';
import { EquipmentSlot, ItemId } from '../inventory/ItemTypes';
import {
  PRIMARY_SAVE_SLOT_ID,
  SAVE_SCHEMA_VERSION,
  SaveGameV2,
} from '../persistence/PersistenceTypes';
import { migrateSavePayload } from '../persistence/SaveMigration';
import { captureWorldSnapshot } from '../persistence/SaveSerializer';
import { validateSaveGameV3 } from '../persistence/SaveValidator';
import {
  CAMPAIGN_CHAPTERS,
  CHAPTER_2_MISSIONS,
  createDefaultStoryState,
} from '../story/CampaignData';
import { StoryManager } from '../story/StoryManager';
import { SafeZoneManager } from '../survival/SafeZoneManager';
import { OutpostSystem } from './OutpostSystem';
import {
  OUTPOST_ANCHOR_XZ,
  OUTPOST_PLATEAU_HEIGHT,
  OUTPOST_SAFE_ZONE_ID,
} from './OutpostTypes';

function completeChapter1(story: StoryManager): void {
  story.markCinematicCompletedAndBeginChapter1(true);
  story.dismissChapterIntro();
  story.completeSuitDiagnostics();
  story.recordMovement(4.0, true);
  for (let i = 0; i < 5; i++) {
    story.recordBlockMined(VoxelBlockType.BASALT);
  }
  story.recordItemCrafted();
  story.recordSafeZoneStatus(false, 'none');
  story.recordSafeZoneStatus(true, 'none');
  story.recordBaseStructureBuilt(BaseStructureId.BASE_FLOOR, 1);
  story.recordSpacecraftInspected();
}

test('Chapter 1 -> Chapter 2 Transition: seamless live transition & legacy completed-Ch1 save transition', () => {
  let ch2Transitions = 0;
  const story = new StoryManager({
    onChapter2Transition: () => {
      ch2Transitions++;
    },
  });

  completeChapter1(story);

  const hud = story.getHudState();
  assert.equal(ch2Transitions, 1);
  assert.ok(hud.chapterCompletedIds.includes('ch1_alone_on_nova7'));
  assert.equal(hud.currentChapterId, 'ch2_silent_outpost');
  assert.equal(hud.currentChapterNumber, 2);
  assert.equal(hud.activeChapterIntro?.id, 'ch2_silent_outpost');
  assert.equal(hud.activeMission?.id, 'ch2_m1_follow_signal');
  assert.equal(hud.cinematicCompleted, true);

  // Legacy completed-Ch1 save restored into Stage 2 automatically enters Chapter 2 without replaying prologue
  let legacyTransitions = 0;
  const legacyStoryState = createDefaultStoryState({ cinematicCompleted: true });
  legacyStoryState.currentChapterId = 'ch1_alone_on_nova7';
  legacyStoryState.currentMissionId = null;
  legacyStoryState.chapterCompletedIds = ['ch1_alone_on_nova7'];
  legacyStoryState.completedMissionIds = [
    'ch1_m1_diagnostics',
    'ch1_m2_resources',
    'ch1_m3_fabrication',
    'ch1_m4_shelter',
  ];

  const restored = new StoryManager({
    onChapter2Transition: () => {
      legacyTransitions++;
    },
  });
  restored.restoreState(legacyStoryState);
  assert.equal(legacyTransitions, 1);
  assert.equal(restored.getHudState().currentChapterId, 'ch2_silent_outpost');
  assert.equal(restored.getHudState().activeMission?.id, 'ch2_m1_follow_signal');
  assert.equal(restored.getHudState().cinematicCompleted, true);
});

test('OutpostSystem: dynamic door colliders, room zones, conditional safe zone, and atomic material validation', () => {
  const safeZones = new SafeZoneManager();
  const inv = new InventorySystem();
  let auxCallbackCount = 0;
  let arrayRepairedCount = 0;
  let arrayActivatedCount = 0;

  const outpost = new OutpostSystem(safeZones, {
    onAuxiliaryPowerRestored: () => auxCallbackCount++,
    onCommsArrayRepaired: () => arrayRepairedCount++,
    onCommsArrayActivated: () => arrayActivatedCount++,
  });

  const anchor = outpost.getAnchor();
  assert.equal(anchor.x, OUTPOST_ANCHOR_XZ.x);
  assert.equal(anchor.y, OUTPOST_PLATEAU_HEIGHT);
  assert.equal(anchor.z, OUTPOST_ANCHOR_XZ.z);

  // Initially all 3 doors are closed -> 3 extra door colliders active
  const initialColliderCount = outpost.getActiveColliders().length;
  // Safe zone is registered but INACTIVE before auxiliary power is restored
  const interiorCenter = { x: anchor.x, y: anchor.y + 0.5, z: anchor.z + 2.0 };
  assert.equal(outpost.classifyRoom(interiorCenter), 'corridor');
  assert.equal(safeZones.evaluatePosition(interiorCenter).inSafeZone, false);

  // Opening airlock door removes its collider so player can walk in
  const airlockRes = outpost.toggleEntranceDoor();
  assert.equal(airlockRes.open, true);
  assert.equal(outpost.getActiveColliders().length, initialColliderCount - 1);

  // Interior doors cannot be opened before Auxiliary Power is restored
  assert.equal(outpost.toggleInteriorDoor('lab').ok, false);
  assert.equal(outpost.toggleInteriorDoor('comms').ok, false);

  // Auxiliary power restoration fails atomically when materials are missing
  inv.addItem(ItemId.POWER_CELL, 1);
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 1); // Needs 2 + Electronic Parts x1
  const failPower = outpost.restoreAuxiliaryPower(inv);
  assert.equal(failPower.ok, false);
  assert.equal(inv.getItemCount(ItemId.POWER_CELL), 1); // Zero items consumed on failure!
  assert.equal(inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK), 1);
  assert.equal(outpost.getState().auxiliaryPowerRestored, false);

  // Craft Electronic Parts using real CraftingSystem recipe (2 Aether Crystal + 2 Alloy Plate)
  const crafting = new CraftingSystem();
  inv.addItem(ItemId.AETHER_CRYSTAL, 4);
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 6);
  const craftElec = crafting.craft('craft_electronic_components', inv, true);
  assert.equal(craftElec.ok, true);
  assert.equal(inv.getItemCount(ItemId.ELECTRONIC_COMPONENTS), 1);

  // Restore Auxiliary Power with exact materials -> consumes atomically, unlocks Lab & Comms doors, activates safe zone
  const beforeAlloy = inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK);
  const okPower = outpost.restoreAuxiliaryPower(inv);
  assert.equal(okPower.ok, true);
  assert.equal(auxCallbackCount, 1);
  assert.equal(inv.getItemCount(ItemId.POWER_CELL), 0);
  assert.equal(inv.getItemCount(ItemId.ELECTRONIC_COMPONENTS), 0);
  assert.equal(inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK), beforeAlloy - 2);
  assert.equal(outpost.getState().auxiliaryPowerRestored, true);
  assert.equal(outpost.getState().labDoorOpen, true);
  assert.equal(outpost.getState().commsDoorOpen, true);
  // Both Lab & Comms door colliders removed -> total decreased by 2 more
  assert.equal(outpost.getActiveColliders().length, initialColliderCount - 3);

  // Safe zone is now ACTIVE inside Outpost-04!
  const safeEval = safeZones.evaluatePosition(interiorCenter);
  assert.equal(safeEval.inSafeZone, true);
  assert.equal(safeEval.zone?.id, OUTPOST_SAFE_ZONE_ID);

  // Calling restoreAuxiliaryPower again is idempotent (no double consumption)
  const repeatPower = outpost.restoreAuxiliaryPower(inv);
  assert.equal(repeatPower.ok, true);
  assert.equal(repeatPower.alreadyCompleted, true);
  assert.equal(auxCallbackCount, 1);

  // Comms Array cannot activate before repair
  assert.equal(outpost.activateCommsArray().ok, false);

  // Craft Comms Relay Module (1 Electronic Parts + 1 Power Cell + 2 Alloy Plate)
  inv.addItem(ItemId.ELECTRONIC_COMPONENTS, 1);
  inv.addItem(ItemId.POWER_CELL, 1);
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 4);
  const craftRelay = crafting.craft('craft_comms_relay_module', inv, true);
  assert.equal(craftRelay.ok, true);
  assert.equal(inv.getItemCount(ItemId.COMMS_RELAY_MODULE), 1);

  // Repair Comms Array atomically
  const repairRes = outpost.repairCommsArray(inv);
  assert.equal(repairRes.ok, true);
  assert.equal(arrayRepairedCount, 1);
  assert.equal(inv.getItemCount(ItemId.COMMS_RELAY_MODULE), 0);

  // Activate Comms Array
  const activateRes = outpost.activateCommsArray();
  assert.equal(activateRes.ok, true);
  assert.equal(arrayActivatedCount, 1);
  assert.equal(outpost.getState().commsArrayActivated, true);
});

test('Chapter 2 Full Playthrough (Missions 2.1 -> 2.5): unlocks logs, completes Chapter 2, unlocks Chapter 3 (non-playable)', () => {
  const grantedItems: Array<{ itemId: ItemId; quantity: number }> = [];
  let finalTransmissionCount = 0;

  const safeZones = new SafeZoneManager();
  const inv = new InventorySystem();
  const story = new StoryManager({
    onGrantItems: (items) => {
      for (const g of items) {
        grantedItems.push(g);
        inv.addItem(g.itemId, g.quantity);
      }
    },
    onChapter2FinalTransmission: () => {
      finalTransmissionCount++;
    },
  });

  const outpost = new OutpostSystem(safeZones, {
    onAuxiliaryPowerRestored: () => story.recordAuxiliaryPowerRestored(),
    onCommsArrayRepaired: () => story.recordCommsArrayRepaired(),
    onCommsArrayActivated: () => story.recordCommsArrayActivated(),
  });

  assert.equal(CHAPTER_2_MISSIONS.length, 5);
  completeChapter1(story);
  story.dismissChapterIntro();

  // Mission 2.1: Follow the Signal (Open Planetary Map + Reach Outpost)
  assert.equal(story.getHudState().activeMission?.id, 'ch2_m1_follow_signal');
  story.recordPlanetaryMapOpened();
  assert.equal(story.getHudState().activeMission?.completedRequiredCount, 1);

  const anchor = outpost.getAnchor();
  const prox = outpost.evaluateProximity({
    x: anchor.x,
    y: anchor.y,
    z: anchor.z + 12,
  });
  assert.equal(prox.justDiscovered, true);
  story.recordOutpostDiscovered();
  assert.ok(story.getHudState().completedMissionIds.includes('ch2_m1_follow_signal'));
  assert.equal(story.getHudState().activeMission?.id, 'ch2_m2_dark_station');

  // Mission 2.2: A Dark Station (Enter Outpost + Inspect Power Panel)
  outpost.toggleEntranceDoor();
  const enterProx = outpost.evaluateProximity({
    x: anchor.x,
    y: anchor.y + 0.5,
    z: anchor.z + 2.0,
  });
  assert.equal(enterProx.justEntered, true);
  story.recordOutpostEntered();
  outpost.inspectPowerPanel();
  story.recordPowerPanelInspected();
  assert.ok(story.getHudState().completedMissionIds.includes('ch2_m2_dark_station'));
  assert.equal(story.getHudState().activeMission?.id, 'ch2_m3_restore_power');
  // Mission 2.2 grants Electronic Parts x1 + Alloy Plate x1
  assert.ok(
    grantedItems.some(
      (g) => g.itemId === ItemId.ELECTRONIC_COMPONENTS && g.quantity === 1
    )
  );

  // Mission 2.3: Restore Auxiliary Power
  inv.addItem(ItemId.POWER_CELL, 1);
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 2);
  assert.equal(outpost.restoreAuxiliaryPower(inv).ok, true);
  assert.ok(story.getHudState().completedMissionIds.includes('ch2_m3_restore_power'));
  assert.equal(story.getHudState().activeMission?.id, 'ch2_m4_research_log');

  // Mission 2.4: The Last Research Log (Recover all 3 Helios-Four logs)
  const logIds = [
    'log_ch2_expedition_record',
    'log_ch2_signal_anomaly',
    'log_ch2_final_entry',
  ] as const;
  for (const id of logIds) {
    const res = outpost.collectResearchLog(id);
    assert.equal(res.ok, true);
    assert.equal(res.newlyCollected, true);
    story.recordResearchLogRecovered(id, outpost.getState().recoveredLogIds.length);
  }
  assert.ok(story.getHudState().completedMissionIds.includes('ch2_m4_research_log'));
  assert.equal(story.getHudState().activeMission?.id, 'ch2_m5_comms_array');
  for (const id of logIds) {
    assert.ok(story.getHudState().unlockedJournalIds.includes(id));
  }
  assert.ok(inv.getItemCount(ItemId.RESEARCH_DATA_CORE) >= 1);

  // Mission 2.5: The Communication Array (Inspect -> Craft Relay -> Repair -> Activate)
  outpost.inspectCommsArray();
  story.recordCommsArrayInspected();
  inv.addItem(ItemId.COMMS_RELAY_MODULE, 1);
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 2);
  assert.equal(outpost.repairCommsArray(inv).ok, true);
  assert.equal(outpost.activateCommsArray().ok, true);

  const finalHud = story.getHudState();
  assert.equal(finalTransmissionCount, 1);
  assert.ok(finalHud.completedMissionIds.includes('ch2_m5_comms_array'));
  assert.ok(finalHud.chapterCompletedIds.includes('ch2_silent_outpost'));
  assert.equal(finalHud.currentChapterId, 'ch3_beneath_the_ice');
  assert.equal(finalHud.activeMission?.id, 'ch3_m1_sealed_door');
  assert.equal(finalHud.chapter3Unlocked, true);
  assert.equal(finalHud.chapter4Unlocked, false);
  assert.ok(finalHud.unlockedJournalIds.includes('log_ch2_unknown_transmission'));

  // Chapters 3–5 exist in the full 5-chapter campaign while player is currently entering Chapter 3
  const ch3 = CAMPAIGN_CHAPTERS.find((c) => c.id === 'ch3_beneath_the_ice');
  assert.equal(ch3?.status, 'playable');
  assert.equal(ch3?.missionIds.length, 5);
  const ch4 = CAMPAIGN_CHAPTERS.find((c) => c.id === 'ch4_last_hope');
  assert.equal(ch4?.status, 'playable');
  assert.equal(ch4?.missionIds.length, 5);
  const ch5 = CAMPAIGN_CHAPTERS.find((c) => c.id === 'ch5_long_way_home');
  assert.equal(ch5?.status, 'playable');
  assert.equal(ch5?.missionIds.length, 5);
});

test('SaveGameV3 Migration & Round-Trip: migrates v2 -> v3 cleanly and persists Outpost & Chapter 2 state', () => {
  const safeZones = new SafeZoneManager();
  const inv = new InventorySystem();
  const story = new StoryManager();
  const outpost = new OutpostSystem(safeZones);

  completeChapter1(story);
  story.dismissChapterIntro();
  story.recordPlanetaryMapOpened();
  outpost.toggleEntranceDoor();
  outpost.inspectPowerPanel();
  inv.addItem(ItemId.POWER_CELL, 1);
  inv.addItem(ItemId.ELECTRONIC_COMPONENTS, 1);
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 4);
  assert.equal(outpost.restoreAuxiliaryPower(inv).ok, true);
  outpost.collectResearchLog('log_ch2_expedition_record');
  story.recordResearchLogRecovered('log_ch2_expedition_record', 1);

  const snapshot = captureWorldSnapshot(
    {
      getWorldSeed: () => 424242,
      getPlayerPosition: () => ({ x: 16, y: 7, z: -80 }),
      getPlayerOrientation: () => ({ yaw: 0.4, pitch: -0.1, bodyYaw: 0.4 }),
      getCameraMode: () => CameraMode.FIRST_PERSON,
      getHealthState: () => ({ current: 95, max: 100 }),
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
      getStoryState: () => story.exportState(),
      getOutpostState: () => outpost.exportState(),
    },
    {
      saveId: 'ch2-test-save',
      slotId: PRIMARY_SAVE_SLOT_ID,
      createdAt: 1_700_000_000_000,
      revision: 5,
      now: 1_700_000_050_000,
    }
  );

  assert.equal(snapshot.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(validateSaveGameV3(snapshot).valid, true);
  assert.equal(snapshot.outpost.auxiliaryPowerRestored, true);
  assert.deepEqual(snapshot.outpost.recoveredLogIds, ['log_ch2_expedition_record']);

  // Restore into fresh OutpostSystem & StoryManager
  const freshSafeZones = new SafeZoneManager();
  const restoredOutpost = new OutpostSystem(freshSafeZones);
  restoredOutpost.restoreState(snapshot.outpost);
  assert.equal(restoredOutpost.getState().auxiliaryPowerRestored, true);
  assert.equal(restoredOutpost.getState().labDoorOpen, true);
  assert.equal(restoredOutpost.getState().commsDoorOpen, true);
  assert.deepEqual(restoredOutpost.getState().recoveredLogIds, [
    'log_ch2_expedition_record',
  ]);
  assert.equal(
    freshSafeZones.evaluatePosition({ x: 16, y: 7.5, z: -80 }).inSafeZone,
    true
  );

  // Test v2 -> v4 migration compatibility
  const { outpost: _omitOutpost, underground: _omitUnderground, ...v2Base } = snapshot;
  const legacyV2: SaveGameV2 = {
    ...v2Base,
    schemaVersion: 2,
    metadata: { ...v2Base.metadata, schemaVersion: 2 },
  };
  const migrated = migrateSavePayload(legacyV2);
  assert.equal(migrated.ok, true);
  assert.equal(migrated.migrated, true);
  assert.equal(migrated.fromVersion, 2);
  assert.equal(migrated.toVersion, SAVE_SCHEMA_VERSION);
  assert.equal(migrated.save?.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(migrated.save?.outpost.auxiliaryPowerRestored, false);
  assert.equal(migrated.save?.underground.elevatorPosition, 'top');
  assert.equal(validateSaveGameV3(migrated.save).valid, true);
});
