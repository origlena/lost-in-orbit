import assert from 'node:assert/strict';
import test from 'node:test';
import { CameraMode } from '../../engine/types';
import { VoxelBlockType } from '../../world/VoxelTypes';
import { BaseStructureManager } from '../base/BaseStructureManager';
import { BaseStructureId } from '../base/BaseTypes';
import { CraftingSystem } from '../crafting/CraftingSystem';
import { InventorySystem } from '../inventory/InventorySystem';
import { getItemDefinition } from '../inventory/ItemRegistry';
import { EquipmentSlot, ItemId } from '../inventory/ItemTypes';
import { OutpostSystem } from '../outpost/OutpostSystem';
import {
  PRIMARY_SAVE_SLOT_ID,
  SAVE_SCHEMA_VERSION,
  SaveGameV4,
} from '../persistence/PersistenceTypes';
import { migrateSavePayload } from '../persistence/SaveMigration';
import { captureWorldSnapshot } from '../persistence/SaveSerializer';
import { validateSaveGameV5 } from '../persistence/SaveValidator';
import { ShipRepairSystem } from '../ship/ShipRepairSystem';
import { ShipSystemId } from '../ship/ShipTypes';
import {
  CAMPAIGN_CHAPTERS,
  CHAPTER_4_MISSIONS,
  createDefaultStoryState,
} from '../story/CampaignData';
import { StoryManager } from '../story/StoryManager';
import { SafeZoneManager } from '../survival/SafeZoneManager';
import { UndergroundSystem } from '../underground/UndergroundSystem';
import { LaunchPrepSystem } from './LaunchPrepSystem';
import {
  EARTH_RETURN_CORRIDOR_LABEL,
  FUEL_CELLS_REQUIRED,
} from './LaunchPrepTypes';

function advanceThroughChapters1To3(
  story: StoryManager,
  outpost: OutpostSystem,
  ug: UndergroundSystem,
  inv: InventorySystem
): void {
  // Chapter 1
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

  // Chapter 2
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
  story.dismissChapterIntro();

  // Chapter 3
  outpost.insertSectorBDataCore(inv, true);
  outpost.decryptSectorBProtocol();
  ug.triggerElevatorRide('bottom');
  for (let i = 0; i < 60; i++) {
    ug.update(0.1, { x: 9.5, y: ug.getState().elevatorY, z: -86.5 });
  }
  ug.update(0.1, { x: 11.7, y: -18.0, z: -96.0 });
  ug.activateComplexAccessTerminal();
  ug.restoreLabPower();
  ug.collectLabLog('log_ch3_discovery');
  ug.collectLabLog('log_ch3_experiment');
  ug.collectLabLog('log_ch3_evacuation');
  ug.recoverNavComponent(inv);
  ug.update(0.1, { x: 9.5, y: -18.0, z: -154.0 });
  ug.harvestCrystalNode('underground_crystal_node_1', inv);
  ug.harvestCrystalNode('underground_crystal_node_2', inv);
  ug.repairSignalReceiver(inv, 'crystals');
  ug.analyzeDeepFrequency(inv);
  ug.restoreArchivePower();
  ug.insertNavigationComponent(inv);
  ug.recoverLostNavigationCore(inv);
  ug.triggerElevatorRide('top');
  for (let i = 0; i < 60; i++) {
    ug.update(0.1, { x: 9.5, y: ug.getState().elevatorY, z: -86.5 });
  }
  ug.completeSurfaceDebrief();
  story.dismissChapterIntro();
}

function wireChapter4Harness() {
  const safeZones = new SafeZoneManager();
  const inv = new InventorySystem();
  const crafting = new CraftingSystem();
  const base = new BaseStructureManager(safeZones);
  const shipRepair = new ShipRepairSystem(safeZones);
  shipRepair.registerSpacecraftLocation({ x: 10.5, y: 6, z: -17.5 });

  let ch4TransitionSeqs = 0;
  let ch4TrajectorySeqs = 0;
  let ch4OrbitalSeqs = 0;
  let ch4FinaleSeqs = 0;

  const story = new StoryManager({
    onGrantItems: (items) => {
      for (const g of items) inv.addItem(g.itemId, g.quantity);
    },
    onChapter4Transition: () => ch4TransitionSeqs++,
    onChapter4TrajectoryDecoded: () => ch4TrajectorySeqs++,
    onChapter4OrbitalSignal: () => ch4OrbitalSeqs++,
    onChapter4FinaleReady: () => ch4FinaleSeqs++,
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
    onSurfaceDebriefCompleted: () => story.recordSurfaceDebriefCompleted(),
  });

  const launchPrep = new LaunchPrepSystem(shipRepair, base, outpost, {
    onFlightDiagnosticsRun: () => story.recordFlightDiagnosticsRun(),
    onNavArchiveDecoded: () => story.recordNavArchiveDecoded(),
    onPropulsionRepaired: () => story.recordPropulsionRepaired(),
    onPropulsionTested: () => story.recordPropulsionTested(),
    onBaseFuelPowerVerified: () => story.recordBaseFuelPowerVerified(),
    onFuelLoaded: (loaded) => story.recordFuelCellsLoaded(loaded),
    onOrbitalCommsSynced: () => story.recordOrbitalCommsSynced(),
    onLaunchControlInstalled: () => story.recordLaunchControlInstalled(),
    onChecklistVerified: () => story.recordPreLaunchChecklistVerified(),
    onFinaleCompleted: () => story.recordCh4FinaleCompleted(),
  });

  return {
    inv,
    crafting,
    base,
    shipRepair,
    story,
    outpost,
    ug,
    launchPrep,
    getSeqCounts: () => ({
      ch4TransitionSeqs,
      ch4TrajectorySeqs,
      ch4OrbitalSeqs,
      ch4FinaleSeqs,
    }),
  };
}

test('Chapter 4 Items, Crafting Recipes, and Fuel Cell Station Power Balance', () => {
  const { inv, crafting, base } = wireChapter4Harness();

  // Verify ItemRegistry & stack metadata
  assert.equal(getItemDefinition(ItemId.PROPULSION_COMPONENT).name, 'Propulsion Thruster Assembly');
  assert.equal(getItemDefinition(ItemId.FUEL_CELL).maxStack, 8);
  assert.equal(getItemDefinition(ItemId.LAUNCH_CONTROL_MODULE).name, 'Launch Control Module');

  // Crafting Propulsion Component fails atomically without Alloy Plates, then succeeds with full materials
  inv.addItem(ItemId.POWER_CELL, 4);
  inv.addItem(ItemId.AETHER_CRYSTAL, 12);
  inv.addItem(ItemId.ELECTRONIC_COMPONENTS, 4);
  inv.addItem(ItemId.SUBGLACIAL_CRYSTAL, 2);
  inv.addItem(ItemId.CRATER_DUST_BLOCK, 4);
  inv.addItem(ItemId.BASALT_BLOCK, 10);

  assert.equal(crafting.craft('craft_propulsion_component', inv, true).ok, false);
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 12);
  assert.equal(crafting.craft('craft_propulsion_component', inv, true).ok, true);
  assert.equal(inv.getItemCount(ItemId.PROPULSION_COMPONENT), 1);

  assert.equal(crafting.craft('craft_fuel_cell', inv, true).ok, true);
  assert.equal(crafting.craft('craft_fuel_cell', inv, true).ok, true);
  assert.equal(inv.getItemCount(ItemId.FUEL_CELL), 2);

  inv.addItem(ItemId.COMMS_RELAY_MODULE, 1);
  assert.equal(crafting.craft('craft_launch_control_module', inv, true).ok, true);
  assert.equal(inv.getItemCount(ItemId.LAUNCH_CONTROL_MODULE), 1);

  // Place Fuel Cell Station (-4W) without Solar Generator -> unpowered
  const worldQuery = {
    isChunkLoaded: () => true,
    isSolidVoxel: (_wx: number, wy: number) => wy <= 6,
    getProtectedLandmarkColliders: () => [],
  };
  const fcsPlace = base.placeStructure(
    BaseStructureId.FUEL_CELL_STATION,
    { x: 0, y: 7, z: 0 },
    0,
    { x: 4, y: 7, z: 4 },
    inv,
    worldQuery
  );
  assert.equal(fcsPlace.ok, true);
  let pwr = base.getPowerState();
  assert.equal(pwr.totalFuelStationCount, 1);
  assert.equal(pwr.activeFuelStationCount, 0);
  assert.equal(pwr.totalDemand, 4);
  assert.equal(pwr.totalConsumed, 0);
  assert.equal(pwr.netPower, 0);

  // Add Solar Generator (+10W) -> Fuel Cell Station powers online (+10 - 4 = +6W net)
  const solarPlace = base.placeStructure(
    BaseStructureId.SOLAR_GENERATOR,
    { x: 3, y: 7, z: 0 },
    0,
    { x: 6, y: 7, z: 4 },
    inv,
    worldQuery
  );
  assert.equal(solarPlace.ok, true);
  pwr = base.getPowerState();
  assert.equal(pwr.totalFuelStationCount, 1);
  assert.equal(pwr.activeFuelStationCount, 1);
  assert.equal(pwr.totalGenerated, 10);
  assert.equal(pwr.totalConsumed, 4);
  assert.equal(pwr.netPower, 6);
});

test('Chapter 4 Atomic Guards: Nav Core never consumed, Propulsion Test needs Hull+Power, Fuel loading needs Powered Grid, UI never completes missions', () => {
  const { inv, base, shipRepair, story, launchPrep } = wireChapter4Harness();

  // Opening journal/inventory never advances missions
  story.setJournalOpen(true);
  story.setJournalOpen(false);
  story.recordInventoryOpened();
  assert.equal(story.getHudState().completedMissionIds.length, 0);

  // Decoding Navigation Core fails without LOST_NAVIGATION_CORE, then succeeds WITHOUT consuming it
  assert.equal(launchPrep.decodeNavigationArchive(true, inv).ok, false);
  inv.addItem(ItemId.LOST_NAVIGATION_CORE, 1);
  const dec = launchPrep.decodeNavigationArchive(true, inv);
  assert.equal(dec.ok, true);
  assert.equal(inv.getItemCount(ItemId.LOST_NAVIGATION_CORE), 1);
  assert.equal(launchPrep.getState().trajectoryCorridorLabel, EARTH_RETURN_CORRIDOR_LABEL);

  // Propulsion overhaul fails atomically if Alloy is short (zero items spent!)
  inv.addItem(ItemId.PROPULSION_COMPONENT, 1);
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 2); // needs 3
  inv.addItem(ItemId.POWER_CELL, 1);
  const badProp = launchPrep.repairPropulsion(true, inv);
  assert.equal(badProp.ok, false);
  assert.equal(inv.getItemCount(ItemId.PROPULSION_COMPONENT), 1);
  assert.equal(inv.getItemCount(ItemId.ALLOY_PLATE_BLOCK), 2);
  assert.equal(inv.getItemCount(ItemId.POWER_CELL), 1);

  // Add 3rd Alloy -> overhaul succeeds; firing test still blocked until Hull & Power Core repaired!
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 1);
  assert.equal(launchPrep.repairPropulsion(true, inv).ok, true);
  assert.equal(launchPrep.testPropulsion(true).ok, false);

  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 14);
  inv.addItem(ItemId.BASALT_BLOCK, 6);
  inv.addItem(ItemId.POWER_CELL, 2);
  inv.addItem(ItemId.AETHER_CRYSTAL, 6);
  assert.equal(shipRepair.attemptRepair(ShipSystemId.HULL_INTEGRITY, inv, true).ok, true);
  assert.equal(launchPrep.testPropulsion(true).ok, false); // Power Core still offline
  assert.equal(shipRepair.attemptRepair(ShipSystemId.POWER_CORE, inv, true).ok, true);
  assert.equal(launchPrep.testPropulsion(true).ok, true);

  // Fuel cell loading fails before powered Fuel Cell Station exists
  inv.addItem(ItemId.FUEL_CELL, 2);
  assert.equal(launchPrep.loadFuelCell(true, inv).ok, false);
  assert.equal(inv.getItemCount(ItemId.FUEL_CELL), 2);

  // Construct unpowered Fuel Cell Station -> still blocked
  const worldQuery = {
    isChunkLoaded: () => true,
    isSolidVoxel: (_wx: number, wy: number) => wy <= 6,
    getProtectedLandmarkColliders: () => [],
  };
  inv.addItem(ItemId.BASALT_BLOCK, 10);
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 12);
  inv.addItem(ItemId.AETHER_CRYSTAL, 6);
  inv.addItem(ItemId.CRATER_DUST_BLOCK, 4);
  inv.addItem(ItemId.POWER_CELL, 2);
  assert.equal(
    base.placeStructure(
      BaseStructureId.FUEL_CELL_STATION,
      { x: 0, y: 7, z: 0 },
      0,
      { x: 5, y: 7, z: 5 },
      inv,
      worldQuery
    ).ok,
    true
  );
  assert.equal(launchPrep.loadFuelCell(true, inv).ok, false);

  // Add Solar Generator -> Fuel loading succeeds cleanly
  assert.equal(
    base.placeStructure(
      BaseStructureId.SOLAR_GENERATOR,
      { x: 3, y: 7, z: 0 },
      0,
      { x: 6, y: 7, z: 5 },
      inv,
      worldQuery
    ).ok,
    true
  );
  assert.equal(launchPrep.loadFuelCell(true, inv).ok, true);
  assert.equal(inv.getItemCount(ItemId.FUEL_CELL), 1);
  assert.equal(launchPrep.getState().fuelCellsLoaded, 1);
});

test('Chapter 4 Full Playthrough (Missions 4.1 -> 4.5): unlocks Ch5 metadata only, checklist verifies 8/8, no spacecraft launch occurs', () => {
  const {
    inv,
    base,
    shipRepair,
    story,
    outpost,
    ug,
    launchPrep,
    getSeqCounts,
  } = wireChapter4Harness();

  assert.equal(CHAPTER_4_MISSIONS.length, 5);
  advanceThroughChapters1To3(story, outpost, ug, inv);

  // Chapter 4 active immediately after Chapter 3 debrief
  assert.equal(story.getHudState().currentChapterId, 'ch4_last_hope');
  assert.equal(story.getHudState().activeMission?.id, 'ch4_m1_route_back_home');
  assert.equal(getSeqCounts().ch4TransitionSeqs, 1);

  // Repair all 3 Phase 3 systems so checklist items 1-3 become true
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 20);
  inv.addItem(ItemId.BASALT_BLOCK, 8);
  inv.addItem(ItemId.POWER_CELL, 6);
  inv.addItem(ItemId.AETHER_CRYSTAL, 8);
  inv.addItem(ItemId.LIFE_SUPPORT_FILTER, 1);
  assert.equal(shipRepair.attemptRepair(ShipSystemId.HULL_INTEGRITY, inv, true).ok, true);
  assert.equal(shipRepair.attemptRepair(ShipSystemId.POWER_CORE, inv, true).ok, true);
  assert.equal(shipRepair.attemptRepair(ShipSystemId.LIFE_SUPPORT, inv, true).ok, true);

  // Outpost orbital sync must be blocked before Navigation Core is decoded!
  assert.equal(launchPrep.syncOutpostOrbitalComms().ok, false);

  // 4.1 — Route Back Home
  assert.equal(launchPrep.runFlightDiagnostics(true, inv).ok, true);
  assert.equal(launchPrep.decodeNavigationArchive(true, inv).ok, true);
  assert.equal(inv.getItemCount(ItemId.LOST_NAVIGATION_CORE), 1); // Never consumed!
  assert.equal(getSeqCounts().ch4TrajectorySeqs, 1);
  assert.ok(story.getHudState().completedMissionIds.includes('ch4_m1_route_back_home'));
  assert.ok(story.getHudState().unlockedJournalIds.includes('log_ch4_nav_trajectory'));
  assert.equal(story.getHudState().activeMission?.id, 'ch4_m2_engines_of_escape');

  // 4.2 — Engines of Escape
  inv.addItem(ItemId.PROPULSION_COMPONENT, 1);
  assert.equal(launchPrep.repairPropulsion(true, inv).ok, true);
  assert.equal(launchPrep.testPropulsion(true).ok, true);
  assert.ok(story.getHudState().completedMissionIds.includes('ch4_m2_engines_of_escape'));
  assert.ok(story.getHudState().unlockedJournalIds.includes('log_ch4_propulsion_report'));
  assert.equal(story.getHudState().activeMission?.id, 'ch4_m3_fuel_and_power');

  // 4.3 — Fuel & Power
  const worldQuery = {
    isChunkLoaded: () => true,
    isSolidVoxel: (_wx: number, wy: number) => wy <= 6,
    getProtectedLandmarkColliders: () => [],
  };
  inv.addItem(ItemId.BASALT_BLOCK, 10);
  inv.addItem(ItemId.AETHER_CRYSTAL, 10);
  inv.addItem(ItemId.CRATER_DUST_BLOCK, 4);
  inv.addItem(ItemId.POWER_CELL, 2);
  assert.equal(
    base.placeStructure(
      BaseStructureId.SOLAR_GENERATOR,
      { x: 0, y: 7, z: 0 },
      0,
      { x: 6, y: 7, z: 6 },
      inv,
      worldQuery
    ).ok,
    true
  );
  assert.equal(
    base.placeStructure(
      BaseStructureId.FUEL_CELL_STATION,
      { x: 2, y: 7, z: 0 },
      0,
      { x: 6, y: 7, z: 6 },
      inv,
      worldQuery
    ).ok,
    true
  );
  assert.equal(launchPrep.syncBasePowerStatus(), true);
  inv.addItem(ItemId.FUEL_CELL, FUEL_CELLS_REQUIRED);
  assert.equal(launchPrep.loadFuelCell(true, inv).ok, true);
  assert.equal(launchPrep.loadFuelCell(true, inv).ok, true);
  assert.ok(story.getHudState().completedMissionIds.includes('ch4_m3_fuel_and_power'));
  assert.equal(story.getHudState().activeMission?.id, 'ch4_m4_last_signal');

  // 4.4 — The Last Signal (Outpost-04 Orbital Comms)
  assert.equal(launchPrep.syncOutpostOrbitalComms().ok, true);
  assert.equal(getSeqCounts().ch4OrbitalSeqs, 1);
  assert.ok(story.getHudState().completedMissionIds.includes('ch4_m4_last_signal'));
  assert.ok(story.getHudState().unlockedJournalIds.includes('log_ch4_final_automated_signal'));
  assert.equal(story.getHudState().activeMission?.id, 'ch4_m5_ready_for_departure');

  // 4.5 — Ready for Departure (Launch Control + 8/8 Checklist + Pre-Launch Finale)
  // Cannot trigger finale before Launch Control Module is installed
  assert.equal(launchPrep.executePreLaunchFinale(true, inv).ok, false);

  inv.addItem(ItemId.LAUNCH_CONTROL_MODULE, 1);
  assert.equal(launchPrep.installLaunchControlModule(true, inv).ok, true);

  const hudBeforeFinale = launchPrep.getHudSnapshot(inv);
  assert.equal(hudBeforeFinale.completedChecklistCount, 8);
  assert.equal(hudBeforeFinale.totalChecklistCount, 8);
  assert.equal(hudBeforeFinale.readinessPercent, 100);
  assert.equal(hudBeforeFinale.allSystemsReadyForFinale, true);

  assert.equal(launchPrep.verifyPreLaunchChecklist(true, inv).ok, true);
  assert.equal(launchPrep.executePreLaunchFinale(true, inv).ok, true);
  assert.equal(getSeqCounts().ch4FinaleSeqs, 1);

  const finalHud = story.getHudState();
  assert.ok(finalHud.completedMissionIds.includes('ch4_m5_ready_for_departure'));
  assert.ok(finalHud.chapterCompletedIds.includes('ch4_last_hope'));
  assert.equal(finalHud.currentChapterId, 'ch5_long_way_home');
  assert.equal(finalHud.activeMission?.id, 'ch5_m1_departure');
  assert.equal(finalHud.chapter5Unlocked, true);
  assert.ok(finalHud.unlockedJournalIds.includes('disc_ch4_departure_readiness'));

  // Chapter 5 is now playable with 5 missions, and awaits explicit departure launch in Mission 5.1
  const ch5 = CAMPAIGN_CHAPTERS.find((c) => c.id === 'ch5_long_way_home');
  assert.equal(ch5?.status, 'playable');
  assert.equal(ch5?.missionIds.length, 5);
});

test('SaveGameV5 Schema Migration (v4 -> v5) & Validation: migrates Chapter 3 v4 saves cleanly and rejects invalid launchPrep payloads', () => {
  const { inv, base, shipRepair, story, outpost, ug, launchPrep } =
    wireChapter4Harness();

  advanceThroughChapters1To3(story, outpost, ug, inv);
  launchPrep.runFlightDiagnostics(true, inv);
  launchPrep.decodeNavigationArchive(true, inv);

  const v5Snap = captureWorldSnapshot(
    {
      getWorldSeed: () => 884422,
      getPlayerPosition: () => ({ x: 10.5, y: 7, z: -14.0 }),
      getPlayerOrientation: () => ({ yaw: 0.1, pitch: 0.0, bodyYaw: 0.1 }),
      getCameraMode: () => CameraMode.FIRST_PERSON,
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
      getRepairedShipSystems: () => shipRepair.state.getRepairedSystems(),
      getSerializedBaseStructures: () => base.exportSerializedStructures(),
      getSerializedStorageContainers: () => base.exportSerializedStorages(),
      getStoryState: () => story.exportState(),
      getOutpostState: () => outpost.exportState(),
      getUndergroundState: () => ug.exportState(),
      getLaunchPrepState: () => launchPrep.exportState(),
    },
    {
      saveId: 'ch4-save-v5',
      slotId: PRIMARY_SAVE_SLOT_ID,
      createdAt: 1_700_000_000_000,
      revision: 12,
      now: 1_700_000_120_000,
    }
  );

  assert.equal(v5Snap.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(SAVE_SCHEMA_VERSION, 8);
  assert.equal(validateSaveGameV5(v5Snap).valid, true);
  assert.equal(v5Snap.launchPrep.navArchiveDecoded, true);
  assert.equal(
    v5Snap.launchPrep.trajectoryCorridorLabel,
    EARTH_RETURN_CORRIDOR_LABEL
  );

  // Corrupt launchPrep fails validation (e.g. negative fuelCellsLoaded, out-of-range fuel, or empty trajectory label)
  const badFuel = structuredClone(v5Snap);
  badFuel.launchPrep.fuelCellsLoaded = -1;
  assert.equal(validateSaveGameV5(badFuel).valid, false);

  const emptyLabel = structuredClone(v5Snap);
  emptyLabel.launchPrep.trajectoryCorridorLabel = '   ';
  assert.equal(validateSaveGameV5(emptyLabel).valid, false);

  // Legacy v4 -> v5 migration preserves Ch1-3 data and attaches safe default launchPrep state
  const { launchPrep: _omitLaunchPrep, ...v4Base } = v5Snap;
  const legacyStory = createDefaultStoryState({ cinematicCompleted: true });
  legacyStory.currentChapterId = 'ch3_beneath_the_ice';
  legacyStory.chapterCompletedIds = ['ch1_alone_on_nova7', 'ch2_silent_outpost'];
  const legacyV4: SaveGameV4 = {
    ...v4Base,
    schemaVersion: 4,
    metadata: { ...v4Base.metadata, schemaVersion: 4 },
    story: legacyStory,
  };

  const migrated = migrateSavePayload(legacyV4);
  assert.equal(migrated.ok, true);
  assert.equal(migrated.migrated, true);
  assert.equal(migrated.fromVersion, 4);
  assert.equal(migrated.toVersion, SAVE_SCHEMA_VERSION);
  assert.equal(migrated.save?.launchPrep.finaleSequenceCompleted, false);
  assert.equal(migrated.save?.launchPrep.fuelCellsLoaded, 0);
  assert.equal(validateSaveGameV5(migrated.save).valid, true);
});
