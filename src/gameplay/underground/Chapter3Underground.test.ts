import assert from 'node:assert/strict';
import test from 'node:test';
import { CameraMode } from '../../engine/types';
import { VoxelBlockType } from '../../world/VoxelTypes';
import { BaseStructureId } from '../base/BaseTypes';
import { CraftingSystem } from '../crafting/CraftingSystem';
import { InventorySystem } from '../inventory/InventorySystem';
import { EquipmentSlot, ItemId } from '../inventory/ItemTypes';
import { OutpostSystem } from '../outpost/OutpostSystem';
import {
  PRIMARY_SAVE_SLOT_ID,
  SAVE_SCHEMA_VERSION,
  SaveGameV3,
} from '../persistence/PersistenceTypes';
import { migrateSavePayload } from '../persistence/SaveMigration';
import { resolveSafePlayerPosition } from '../persistence/SaveRestorer';
import { captureWorldSnapshot } from '../persistence/SaveSerializer';
import { validateSaveGameV4 } from '../persistence/SaveValidator';
import {
  CAMPAIGN_CHAPTERS,
  CHAPTER_3_MISSIONS,
  createDefaultStoryState,
} from '../story/CampaignData';
import { StoryManager } from '../story/StoryManager';
import { SafeZoneManager } from '../survival/SafeZoneManager';
import {
  SAFE_CATWALK_BOUNDS,
  UndergroundSystem,
  UNSTABLE_ICE_HAZARD_ZONES,
} from './UndergroundSystem';
import {
  SHAFT_BOUNDS,
  SUBGLACIAL_COMPLEX_SAFE_ZONE_ID,
  SUBGLACIAL_FLOOR_Y,
  SUBGLACIAL_SURFACE_Y,
} from './UndergroundTypes';

function completeChapters1And2(
  story: StoryManager,
  outpost: OutpostSystem,
  inv: InventorySystem
): void {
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
  story.dismissChapterIntro();

  // Chapter 2 flow
  story.recordPlanetaryMapOpened();
  const anchor = outpost.getAnchor();
  outpost.evaluateProximity({ x: anchor.x, y: anchor.y, z: anchor.z + 12 });
  story.recordOutpostDiscovered();
  outpost.toggleEntranceDoor();
  outpost.evaluateProximity({ x: anchor.x, y: anchor.y + 0.5, z: anchor.z + 2.0 });
  story.recordOutpostEntered();
  outpost.inspectPowerPanel();
  story.recordPowerPanelInspected();

  inv.addItem(ItemId.POWER_CELL, 1);
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 4);
  outpost.restoreAuxiliaryPower(inv);

  outpost.collectResearchLog('log_ch2_expedition_record');
  story.recordResearchLogRecovered('log_ch2_expedition_record', 1);
  outpost.collectResearchLog('log_ch2_signal_anomaly');
  story.recordResearchLogRecovered('log_ch2_signal_anomaly', 2);
  outpost.collectResearchLog('log_ch2_final_entry');
  story.recordResearchLogRecovered('log_ch2_final_entry', 3);

  outpost.inspectCommsArray();
  story.recordCommsArrayInspected();
  inv.addItem(ItemId.COMMS_RELAY_MODULE, 1);
  outpost.repairCommsArray(inv);
  outpost.activateCommsArray();
}

test('Sector-B Bulkhead Unlock: requires Chapter 2 completion & consumes RESEARCH_DATA_CORE atomically while removing door collider', () => {
  const safeZones = new SafeZoneManager();
  const inv = new InventorySystem();
  const story = new StoryManager();
  const outpost = new OutpostSystem(safeZones);

  const initialColliderCount = outpost.getActiveColliders().length;
  inv.addItem(ItemId.RESEARCH_DATA_CORE, 1);

  // Blocked before Chapter 2 is completed
  const blockedEarly = outpost.insertSectorBDataCore(inv, false);
  assert.equal(blockedEarly.ok, false);
  assert.equal(inv.getItemCount(ItemId.RESEARCH_DATA_CORE), 1);

  // Fails atomically when Data Core is missing even if Chapter 2 completed
  inv.clear();
  const missingCore = outpost.insertSectorBDataCore(inv, true);
  assert.equal(missingCore.ok, false);
  assert.equal(outpost.getState().sectorBDataCoreInserted, false);

  // Succeeds atomically with Chapter 2 complete + Data Core in inventory
  inv.addItem(ItemId.RESEARCH_DATA_CORE, 1);
  const insertRes = outpost.insertSectorBDataCore(inv, true);
  assert.equal(insertRes.ok, true);
  assert.equal(inv.getItemCount(ItemId.RESEARCH_DATA_CORE), 0);
  assert.equal(outpost.getState().sectorBDataCoreInserted, true);
  assert.equal(outpost.getState().sectorBUnlocked, false);

  // Decrypting opens Sector-B door and removes its collider
  const decryptRes = outpost.decryptSectorBProtocol();
  assert.equal(decryptRes.ok, true);
  assert.equal(outpost.getState().sectorBUnlocked, true);
  assert.equal(outpost.getState().sectorBDoorOpen, true);
  assert.equal(outpost.getActiveColliders().length, initialColliderCount - 1);

  // Re-opening Sector-B cannot double-consume Data Core
  const repeatInsert = outpost.insertSectorBDataCore(inv, true);
  assert.equal(repeatInsert.ok, true);
  assert.equal(repeatInsert.alreadyCompleted, true);
});

test('Industrial Elevator & Unstable Ice Hazards: 25m transit, rider deltaY sync, hazard grace/tick vs safe east catwalk', () => {
  const safeZones = new SafeZoneManager();
  const outpost = new OutpostSystem(safeZones);
  let damageEvents = 0;
  let totalDamage = 0;
  let crackCount = 0;
  let galleryEnteredCount = 0;

  const ug = new UndergroundSystem(safeZones, outpost, {
    onDrillGalleryEntered: () => galleryEnteredCount++,
    onHazardCrackTriggered: () => crackCount++,
    onHazardDamage: (amt) => {
      damageEvents++;
      totalDamage += amt;
    },
  });

  // 1. Elevator locked before Sector-B bulkhead unlocks; once unlocked, starts at top (Y = 7.0) and descends 25m to Y = -18.0
  assert.equal(ug.triggerElevatorRide('bottom').ok, false);
  const unlockInv = new InventorySystem();
  unlockInv.addItem(ItemId.RESEARCH_DATA_CORE, 1);
  outpost.insertSectorBDataCore(unlockInv, true);
  outpost.decryptSectorBProtocol();

  assert.equal(ug.getState().elevatorPosition, 'top');
  assert.equal(ug.getState().elevatorY, SUBGLACIAL_SURFACE_Y);

  const riderPos = { x: SHAFT_BOUNDS.centerX, y: SUBGLACIAL_SURFACE_Y, z: SHAFT_BOUNDS.centerZ };
  const startDown = ug.triggerElevatorRide('bottom');
  assert.equal(startDown.ok, true);
  assert.equal(ug.getState().elevatorMoving, true);

  let cumulativeDelta = 0;
  for (let i = 0; i < 120; i++) {
    const step = ug.update(0.05, {
      ...riderPos,
      y: SUBGLACIAL_SURFACE_Y + cumulativeDelta,
    });
    cumulativeDelta += step.elevatorDeltaY;
  }
  assert.equal(ug.getState().elevatorMoving, false);
  assert.equal(ug.getState().elevatorPosition, 'bottom');
  assert.equal(ug.getState().elevatorY, SUBGLACIAL_FLOOR_Y);
  assert.ok(Math.abs(cumulativeDelta - (SUBGLACIAL_FLOOR_Y - SUBGLACIAL_SURFACE_Y)) < 0.01);

  // Entering Drill Gallery fires once
  ug.update(0.05, { x: 9.5, y: SUBGLACIAL_FLOOR_Y, z: -90.0 });
  ug.update(0.05, { x: 9.5, y: SUBGLACIAL_FLOOR_Y, z: -91.0 });
  assert.equal(galleryEnteredCount, 1);

  // 2. Unstable Ice Hazard Zones: 3 zones exist with 0.75s grace before first tick
  assert.equal(UNSTABLE_ICE_HAZARD_ZONES.length, 3);
  const fissureCenter = {
    x: (UNSTABLE_ICE_HAZARD_ZONES[0].bounds.minX + UNSTABLE_ICE_HAZARD_ZONES[0].bounds.maxX) * 0.5,
    y: SUBGLACIAL_FLOOR_Y,
    z: (UNSTABLE_ICE_HAZARD_ZONES[0].bounds.minZ + UNSTABLE_ICE_HAZARD_ZONES[0].bounds.maxZ) * 0.5,
  };

  // Entering triggers crack warning immediately, with ZERO damage during 0.75s grace window
  ug.update(0.1, fissureCenter);
  for (let i = 0; i < 6; i++) {
    ug.update(0.1, fissureCenter);
  }
  assert.equal(ug.getHudSnapshot(fissureCenter).inUnstableIceHazard, true);
  assert.equal(crackCount, 1);
  assert.equal(damageEvents, 0);

  // Exceeding 0.75s grace + 0.85s damage interval -> applies 12 damage tick
  for (let i = 0; i < 12; i++) {
    ug.update(0.1, fissureCenter);
  }
  assert.equal(damageEvents, 1);
  assert.equal(totalDamage, 12);

  // 3. Stepping onto East Safe Catwalk avoids ALL fissure damage indefinitely
  const safeCatwalkPos = {
    x: (SAFE_CATWALK_BOUNDS.minX + SAFE_CATWALK_BOUNDS.maxX) * 0.5,
    y: SUBGLACIAL_FLOOR_Y,
    z: (SAFE_CATWALK_BOUNDS.minZ + SAFE_CATWALK_BOUNDS.maxZ) * 0.5,
  };
  for (let i = 0; i < 40; i++) {
    ug.update(0.25, safeCatwalkPos);
  }
  assert.equal(ug.isPointOnSafeCatwalk(safeCatwalkPos), true);
  assert.equal(ug.getHudSnapshot(safeCatwalkPos).inUnstableIceHazard, false);
  assert.equal(damageEvents, 1);
});

test('Chapter 3 Full Playthrough (Missions 3.1 -> 3.5): dual receiver repair path, 3 separate log decryptions, atomic core pedestal, and Ch4 non-playable unlock', () => {
  const safeZones = new SafeZoneManager();
  const inv = new InventorySystem();
  const crafting = new CraftingSystem();

  let deepSignalSequences = 0;
  let debriefSequences = 0;

  const story = new StoryManager({
    onGrantItems: (items) => {
      for (const g of items) {
        inv.addItem(g.itemId, g.quantity);
      }
    },
    onChapter3DeepSignal: () => deepSignalSequences++,
  });

  const outpost = new OutpostSystem(safeZones, {
    onAuxiliaryPowerRestored: () => story.recordAuxiliaryPowerRestored(),
    onCommsArrayRepaired: () => story.recordCommsArrayRepaired(),
    onCommsArrayActivated: () => story.recordCommsArrayActivated(),
    onSectorBUnlocked: () => story.recordSectorBUnlocked(),
  });

  const ug = new UndergroundSystem(safeZones, outpost, {
    onDrillGalleryEntered: () => story.recordDrillGalleryEntered(),
    onComplexAccessActivated: () => story.recordComplexAccessActivated(),
    onLabPowerRestored: () => story.recordLabPowerRestored(),
    onLogArchived: (id, total) => story.recordUndergroundLogArchived(id, total),
    onNavComponentRecovered: () => story.recordNavComponentRecovered(),
    onDeepChamberEntered: () => story.recordDeepChamberEntered(),
    onSignalReceiverRepaired: () => story.recordSignalReceiverRepaired(),
    onDeepFrequencyAnalyzed: () => story.recordDeepFrequencyAnalyzed(),
    onArchivePowerRestored: () => story.recordArchivePowerRestored(),
    onLostNavCoreRecovered: () => story.recordLostNavCoreRecovered(),
    onSurfaceDebriefCompleted: () => {
      debriefSequences++;
      story.recordSurfaceDebriefCompleted();
    },
  });

  assert.equal(CHAPTER_3_MISSIONS.length, 5);
  completeChapters1And2(story, outpost, inv);
  story.dismissChapterIntro();

  // Mission 3.1 — The Sealed Door
  assert.equal(story.getHudState().currentChapterId, 'ch3_beneath_the_ice');
  assert.equal(story.getHudState().activeMission?.id, 'ch3_m1_sealed_door');
  assert.ok(inv.getItemCount(ItemId.RESEARCH_DATA_CORE) >= 1);
  assert.equal(outpost.insertSectorBDataCore(inv, true).ok, true);
  assert.equal(outpost.decryptSectorBProtocol().ok, true);
  assert.ok(story.getHudState().completedMissionIds.includes('ch3_m1_sealed_door'));
  assert.equal(story.getHudState().activeMission?.id, 'ch3_m2_descent_into_darkness');

  // Mission 3.2 — Descent into Darkness
  assert.equal(ug.triggerElevatorRide('bottom').ok, true);
  for (let i = 0; i < 60; i++) {
    ug.update(0.1, { x: 9.5, y: ug.getState().elevatorY, z: -86.5 });
  }
  ug.update(0.1, { x: 11.7, y: SUBGLACIAL_FLOOR_Y, z: -96.0 }); // Drill gallery + safe catwalk
  assert.equal(ug.activateComplexAccessTerminal().ok, true);
  assert.ok(story.getHudState().completedMissionIds.includes('ch3_m2_descent_into_darkness'));
  assert.equal(story.getHudState().activeMission?.id, 'ch3_m3_frozen_laboratory');

  // Mission 3.3 — The Frozen Laboratory
  // Safe zone inactive before Lab Power restoration
  const labSpot = { x: 9.5, y: SUBGLACIAL_FLOOR_Y, z: -125.0 };
  assert.equal(safeZones.evaluatePosition(labSpot).inSafeZone, false);
  assert.equal(ug.isObservationUnlocked(), false);

  assert.equal(ug.restoreLabPower().ok, true);
  assert.equal(ug.isObservationUnlocked(), true);
  const labSafe = safeZones.evaluatePosition(labSpot);
  assert.equal(labSafe.inSafeZone, true);
  assert.equal(labSafe.zone?.id, SUBGLACIAL_COMPLEX_SAFE_ZONE_ID);

  // Decrypt all 3 separate room terminals (no auto-completion)
  assert.equal(ug.collectLabLog('log_ch3_discovery').ok, true);
  assert.equal(story.getHudState().activeMission?.id, 'ch3_m3_frozen_laboratory');
  assert.equal(ug.collectLabLog('log_ch3_experiment').ok, true);
  assert.equal(story.getHudState().activeMission?.id, 'ch3_m3_frozen_laboratory');
  assert.equal(ug.collectLabLog('log_ch3_evacuation').ok, true);

  // Recover Navigation Component (idempotent)
  assert.equal(ug.recoverNavComponent(inv).ok, true);
  assert.equal(inv.getItemCount(ItemId.NAVIGATION_COMPONENT), 1);
  assert.equal(ug.recoverNavComponent(inv).alreadyCompleted, true);
  assert.equal(inv.getItemCount(ItemId.NAVIGATION_COMPONENT), 1);
  assert.ok(story.getHudState().completedMissionIds.includes('ch3_m3_frozen_laboratory'));
  assert.equal(story.getHudState().activeMission?.id, 'ch3_m4_signal_below');

  // Mission 3.4 — The Signal Below
  ug.update(0.1, { x: 9.5, y: SUBGLACIAL_FLOOR_Y, z: -154.0 });
  // Harvest both subterranean crystal veins & test crystal crafting + crystal repair path
  assert.equal(ug.harvestCrystalNode('underground_crystal_node_1', inv).ok, true);
  assert.equal(ug.harvestCrystalNode('underground_crystal_node_2', inv).ok, true);
  assert.equal(inv.getItemCount(ItemId.SUBGLACIAL_CRYSTAL), 4);
  assert.equal(ug.repairSignalReceiver(inv, 'crystals').ok, true);
  assert.equal(inv.getItemCount(ItemId.SUBGLACIAL_CRYSTAL), 2);

  // Analyze 142.8 MHz -> awards DEEP_SIGNAL_DATA, plays deep signal sequence, unlocks archive vault
  assert.equal(ug.analyzeDeepFrequency(inv).ok, true);
  assert.equal(deepSignalSequences, 1);
  assert.equal(inv.getItemCount(ItemId.DEEP_SIGNAL_DATA), 1);
  assert.equal(ug.isNavigationArchiveUnlocked(), true);
  assert.ok(story.getHudState().completedMissionIds.includes('ch3_m4_signal_below'));
  assert.equal(story.getHudState().activeMission?.id, 'ch3_m5_lost_navigation_core');

  // Test craft_subglacial_electronics recipe directly with remaining 2 Sub-Glacial Crystals
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 1);
  const subCraft = crafting.craft('craft_subglacial_electronics', inv, true);
  assert.equal(subCraft.ok, true);
  assert.equal(inv.getItemCount(ItemId.SUBGLACIAL_CRYSTAL), 0);

  // Mission 3.5 — The Lost Navigation Core
  assert.equal(ug.restoreArchivePower().ok, true);
  assert.equal(ug.insertNavigationComponent(inv).ok, true);
  assert.equal(inv.getItemCount(ItemId.NAVIGATION_COMPONENT), 0);
  assert.equal(ug.recoverLostNavigationCore(inv).ok, true);
  assert.equal(inv.getItemCount(ItemId.LOST_NAVIGATION_CORE), 1);
  assert.equal(ug.recoverLostNavigationCore(inv).alreadyCompleted, true);
  assert.equal(inv.getItemCount(ItemId.LOST_NAVIGATION_CORE), 1);

  // Ride elevator back to surface (+7.0)
  assert.equal(ug.triggerElevatorRide('top').ok, true);
  for (let i = 0; i < 60; i++) {
    ug.update(0.1, {
      x: SHAFT_BOUNDS.centerX,
      y: ug.getState().elevatorY,
      z: SHAFT_BOUNDS.centerZ,
    });
  }
  assert.equal(ug.getState().returnedToSurfaceWithCore, true);

  // Complete ORI surface debrief -> completes Chapter 3 & advances to playable Chapter 4 while Chapter 5 remains locked
  assert.equal(ug.completeSurfaceDebrief().ok, true);
  assert.equal(debriefSequences, 1);

  const finalHud = story.getHudState();
  assert.ok(finalHud.completedMissionIds.includes('ch3_m5_lost_navigation_core'));
  assert.ok(finalHud.chapterCompletedIds.includes('ch3_beneath_the_ice'));
  assert.equal(finalHud.currentChapterId, 'ch4_last_hope');
  assert.equal(finalHud.activeMission?.id, 'ch4_m1_route_back_home');
  assert.equal(finalHud.chapter4Unlocked, true);
  assert.equal(finalHud.chapter5Unlocked, false);
  assert.ok(finalHud.unlockedJournalIds.includes('log_ch3_deep_signal_echo'));

  const ch4 = CAMPAIGN_CHAPTERS.find((c) => c.id === 'ch4_last_hope');
  assert.equal(ch4?.status, 'playable');
  assert.equal(ch4?.missionIds.length, 5);
  const ch5 = CAMPAIGN_CHAPTERS.find((c) => c.id === 'ch5_long_way_home');
  assert.equal(ch5?.status, 'playable');
  assert.equal(ch5?.missionIds.length, 5);
});

test('SaveGameV4 Migration & Subterranean Persistence: migrates v3 -> v4 cleanly and restores player underground at Y = -18', () => {
  const safeZones = new SafeZoneManager();
  const inv = new InventorySystem();
  const story = new StoryManager({
    onGrantItems: (items) => {
      for (const g of items) {
        inv.addItem(g.itemId, g.quantity);
      }
    },
  });
  const outpost = new OutpostSystem(safeZones, {
    onAuxiliaryPowerRestored: () => story.recordAuxiliaryPowerRestored(),
    onCommsArrayRepaired: () => story.recordCommsArrayRepaired(),
    onCommsArrayActivated: () => story.recordCommsArrayActivated(),
    onSectorBUnlocked: () => story.recordSectorBUnlocked(),
  });
  const ug = new UndergroundSystem(safeZones, outpost);

  completeChapters1And2(story, outpost, inv);
  story.dismissChapterIntro();
  assert.equal(outpost.insertSectorBDataCore(inv, true).ok, true);
  assert.equal(outpost.decryptSectorBProtocol().ok, true);
  assert.equal(ug.triggerElevatorRide('bottom').ok, true);
  for (let i = 0; i < 60; i++) {
    ug.update(0.1, { x: 9.5, y: ug.getState().elevatorY, z: -86.5 });
  }
  ug.activateComplexAccessTerminal();
  ug.restoreLabPower();

  const snapshot = captureWorldSnapshot(
    {
      getWorldSeed: () => 515151,
      getPlayerPosition: () => ({ x: 9.5, y: SUBGLACIAL_FLOOR_Y, z: -125.0 }),
      getPlayerOrientation: () => ({ yaw: 0.2, pitch: 0.0, bodyYaw: 0.2 }),
      getCameraMode: () => CameraMode.FIRST_PERSON,
      getHealthState: () => ({ current: 90, max: 100 }),
      getOxygenState: () => ({ current: 95, max: 100 }),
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
      getUndergroundState: () => ug.exportState(),
    },
    {
      saveId: 'ch3-sub-save',
      slotId: PRIMARY_SAVE_SLOT_ID,
      createdAt: 1_700_000_000_000,
      revision: 8,
      now: 1_700_000_090_000,
    }
  );

  assert.equal(snapshot.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(validateSaveGameV4(snapshot).valid, true);
  assert.equal(snapshot.underground.elevatorPosition, 'bottom');
  assert.equal(snapshot.underground.labPowerRestored, true);

  // Verify resolveSafePlayerPosition preserves valid subterranean position at Y = -18.0!
  const restoredUg = new UndergroundSystem(new SafeZoneManager(), outpost);
  restoredUg.restoreState(snapshot.underground);
  const safeSubPos = resolveSafePlayerPosition(snapshot.player.position, {
    isSolidAt: () => false,
    getSurfaceY: () => 7,
    getStaticColliders: () => restoredUg.getActiveColliders(),
  });
  assert.equal(safeSubPos.fallbackUsed, false);
  assert.equal(safeSubPos.position.y, SUBGLACIAL_FLOOR_Y);

  // Verify legacy v3 -> current migration preserves Chapter 2 save and adds default underground + launchPrep + Ch3 metrics
  const { underground: _omitUg, launchPrep: _omitLp, ...v3Base } = snapshot;
  const legacyStory = createDefaultStoryState({ cinematicCompleted: true });
  legacyStory.currentChapterId = 'ch2_silent_outpost';
  legacyStory.chapterCompletedIds = ['ch1_alone_on_nova7'];
  const legacyV3: SaveGameV3 = {
    ...v3Base,
    schemaVersion: 3,
    metadata: { ...v3Base.metadata, schemaVersion: 3 },
    story: legacyStory,
  };

  const migrated = migrateSavePayload(legacyV3);
  assert.equal(migrated.ok, true);
  assert.equal(migrated.migrated, true);
  assert.equal(migrated.fromVersion, 3);
  assert.equal(migrated.toVersion, SAVE_SCHEMA_VERSION);
  assert.equal(migrated.save?.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(migrated.save?.underground.elevatorPosition, 'top');
  assert.equal(migrated.save?.launchPrep.finaleSequenceCompleted, false);
  assert.equal(validateSaveGameV4(migrated.save).valid, true);
});
