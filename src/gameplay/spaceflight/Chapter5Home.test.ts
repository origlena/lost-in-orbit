import assert from 'node:assert/strict';
import test from 'node:test';
import { CameraMode } from '../../engine/types';
import { VoxelBlockType } from '../../world/VoxelTypes';
import { BaseStructureManager } from '../base/BaseStructureManager';
import { BaseStructureId } from '../base/BaseTypes';
import { InventorySystem } from '../inventory/InventorySystem';
import { EquipmentSlot, ItemId } from '../inventory/ItemTypes';
import { LaunchPrepSystem } from '../launch/LaunchPrepSystem';
import { FUEL_CELLS_REQUIRED } from '../launch/LaunchPrepTypes';
import { OutpostSystem } from '../outpost/OutpostSystem';
import {
  PRIMARY_SAVE_SLOT_ID,
  SAVE_SCHEMA_VERSION,
  SaveGameV5,
} from '../persistence/PersistenceTypes';
import { migrateSavePayload } from '../persistence/SaveMigration';
import { restoreWorldFromSave } from '../persistence/SaveRestorer';
import { captureWorldSnapshot } from '../persistence/SaveSerializer';
import { validateSaveGameV6 } from '../persistence/SaveValidator';
import { ShipRepairSystem } from '../ship/ShipRepairSystem';
import { ShipSystemId } from '../ship/ShipTypes';
import {
  CAMPAIGN_CHAPTERS,
  CHAPTER_5_MISSIONS,
} from '../story/CampaignData';
import { StoryManager } from '../story/StoryManager';
import { SafeZoneManager } from '../survival/SafeZoneManager';
import { UndergroundSystem } from '../underground/UndergroundSystem';
import {
  SPACEFLIGHT_STATIONS,
  SpaceflightSystem,
} from './SpaceflightSystem';

function createChapter5Harness() {
  const safeZones = new SafeZoneManager();
  const inv = new InventorySystem();
  const base = new BaseStructureManager(safeZones);
  const shipRepair = new ShipRepairSystem(safeZones);
  shipRepair.registerSpacecraftLocation({ x: 10.5, y: 6, z: -17.5 });

  let signalTruthDecoded = 0;
  let earthCourseRestored = 0;
  let earthCommsEstablished = 0;
  let campaignCompletedCalls = 0;

  const story = new StoryManager({
    onGrantItems: (items) => {
      for (const g of items) inv.addItem(g.itemId, g.quantity);
    },
    onChapter5SignalResolved: () => signalTruthDecoded++,
    onChapter5CourseRestored: () => earthCourseRestored++,
    onChapter5EarthCommsEstablished: () => earthCommsEstablished++,
    onCampaignCompleted: () => campaignCompletedCalls++,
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

  const spaceflight = new SpaceflightSystem();

  return {
    safeZones,
    inv,
    base,
    shipRepair,
    story,
    outpost,
    ug,
    launchPrep,
    spaceflight,
    getEventCounts: () => ({
      signalTruthDecoded,
      earthCourseRestored,
      earthCommsEstablished,
      campaignCompletedCalls,
    }),
  };
}

function advanceThroughChapters1To4(
  harness: ReturnType<typeof createChapter5Harness>
): void {
  const { story, outpost, ug, inv, shipRepair, base, launchPrep } = harness;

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

  // Chapter 4
  inv.addItem(ItemId.ALLOY_PLATE_BLOCK, 20);
  inv.addItem(ItemId.BASALT_BLOCK, 8);
  inv.addItem(ItemId.POWER_CELL, 6);
  inv.addItem(ItemId.AETHER_CRYSTAL, 8);
  inv.addItem(ItemId.LIFE_SUPPORT_FILTER, 1);
  shipRepair.attemptRepair(ShipSystemId.HULL_INTEGRITY, inv, true);
  shipRepair.attemptRepair(ShipSystemId.POWER_CORE, inv, true);
  shipRepair.attemptRepair(ShipSystemId.LIFE_SUPPORT, inv, true);

  launchPrep.runFlightDiagnostics(true, inv);
  launchPrep.decodeNavigationArchive(true, inv);

  inv.addItem(ItemId.PROPULSION_COMPONENT, 1);
  launchPrep.repairPropulsion(true, inv);
  launchPrep.testPropulsion(true);

  const worldQuery = {
    isChunkLoaded: () => true,
    isSolidVoxel: (_wx: number, wy: number) => wy <= 6,
    getProtectedLandmarkColliders: () => [],
  };
  inv.addItem(ItemId.BASALT_BLOCK, 10);
  inv.addItem(ItemId.AETHER_CRYSTAL, 10);
  inv.addItem(ItemId.CRATER_DUST_BLOCK, 4);
  inv.addItem(ItemId.POWER_CELL, 2);
  base.placeStructure(
    BaseStructureId.SOLAR_GENERATOR,
    { x: 0, y: 7, z: 0 },
    0,
    { x: 6, y: 7, z: 6 },
    inv,
    worldQuery
  );
  base.placeStructure(
    BaseStructureId.FUEL_CELL_STATION,
    { x: 2, y: 7, z: 0 },
    0,
    { x: 6, y: 7, z: 6 },
    inv,
    worldQuery
  );
  launchPrep.syncBasePowerStatus();
  inv.addItem(ItemId.FUEL_CELL, FUEL_CELLS_REQUIRED);
  launchPrep.loadFuelCell(true, inv);
  launchPrep.loadFuelCell(true, inv);

  launchPrep.syncOutpostOrbitalComms();
  inv.addItem(ItemId.LAUNCH_CONTROL_MODULE, 1);
  launchPrep.installLaunchControlModule(true, inv);
  launchPrep.verifyPreLaunchChecklist(true, inv);
  launchPrep.executePreLaunchFinale(true, inv);
  story.dismissChapterIntro();
}

test('Chapter 5 Entry Eligibility Gate: strictly validates persistent Chapter 4 completion, 8/8 checklist, and Navigation Core before allowing launch', () => {
  const harness = createChapter5Harness();
  const { inv, story, launchPrep, spaceflight } = harness;

  // 1. Fails when Chapter 4 is not completed
  const beforeCh4 = spaceflight.evaluateEntryEligibility({
    completedChapterIds: story.exportState().chapterCompletedIds,
    launchPrep,
    hasNavCoreInInventory: inv.getItemCount(ItemId.LOST_NAVIGATION_CORE) >= 1,
  });
  assert.equal(beforeCh4.eligible, false);
  assert.equal(beforeCh4.ch4Completed, false);
  assert.ok(beforeCh4.blockers.length >= 1);

  // Advance through Chapters 1-4 completely
  advanceThroughChapters1To4(harness);
  const fullEligible = spaceflight.evaluateEntryEligibility({
    completedChapterIds: story.exportState().chapterCompletedIds,
    launchPrep,
    hasNavCoreInInventory: inv.getItemCount(ItemId.LOST_NAVIGATION_CORE) >= 1,
  });
  assert.equal(fullEligible.eligible, true);
  assert.equal(fullEligible.ch4Completed, true);
  assert.equal(fullEligible.launchChecklistReady, true);
  assert.equal(fullEligible.finaleArmed, true);
  assert.equal(fullEligible.navigationCoreVerified, true);

  // 2. If fuel cells are short on checklist, launch is rejected even if Chapter 4 is marked completed in StoryState
  const savedLp = launchPrep.exportState();
  launchPrep.restoreState({ ...savedLp, fuelCellsLoaded: 1 });
  const missingChecklist = spaceflight.evaluateEntryEligibility({
    completedChapterIds: story.exportState().chapterCompletedIds,
    launchPrep,
    hasNavCoreInInventory: inv.getItemCount(ItemId.LOST_NAVIGATION_CORE) >= 1,
  });
  assert.equal(missingChecklist.eligible, false);
  assert.equal(missingChecklist.launchChecklistReady, false);

  // 3. If preLaunchChecklistVerified or finaleSequenceCompleted is false, launch is rejected
  launchPrep.restoreState({ ...savedLp, finaleSequenceCompleted: false });
  const unArmedFinale = spaceflight.evaluateEntryEligibility({
    completedChapterIds: story.exportState().chapterCompletedIds,
    launchPrep,
    hasNavCoreInInventory: inv.getItemCount(ItemId.LOST_NAVIGATION_CORE) >= 1,
  });
  assert.equal(unArmedFinale.eligible, false);
  assert.equal(unArmedFinale.finaleArmed, false);

  // 4. If Navigation Core is neither decoded nor in inventory, launch is rejected
  launchPrep.restoreState({
    ...savedLp,
    navCoreVerified: false,
    navArchiveDecoded: false,
    earthReturnTrajectoryCalculated: false,
  });
  const missingNav = spaceflight.evaluateEntryEligibility({
    completedChapterIds: story.exportState().chapterCompletedIds,
    launchPrep,
    hasNavCoreInInventory: false,
  });
  assert.equal(missingNav.eligible, false);
  assert.equal(missingNav.navigationCoreVerified, false);

  // 5. Restore full readiness -> eligible again
  launchPrep.restoreState(savedLp);
  assert.equal(
    spaceflight.evaluateEntryEligibility({
      completedChapterIds: story.exportState().chapterCompletedIds,
      launchPrep,
      hasNavCoreInInventory: inv.getItemCount(ItemId.LOST_NAVIGATION_CORE) >= 1,
    }).eligible,
    true
  );
});

test('Chapter 5 Full Playthrough (Missions 5.1 -> 5.5): departure, deep-space cabin maintenance, 142.8 MHz signal resolution, navigation course restoration, Earth arrival, and post-ending exploration', () => {
  const harness = createChapter5Harness();
  const { story, spaceflight, getEventCounts } = harness;

  assert.equal(CHAPTER_5_MISSIONS.length, 5);
  assert.equal(SPACEFLIGHT_STATIONS.length, 6);
  advanceThroughChapters1To4(harness);

  // Verify Chapter 5 is active on Mission 5.1 (Departure) before liftoff
  assert.equal(story.getHudState().currentChapterId, 'ch5_long_way_home');
  assert.equal(story.getHudState().activeMission?.id, 'ch5_m1_departure');
  assert.equal(spaceflight.isInSpaceflight(), false);

  // 5.1 — Departure: Initiate launch & complete orbital ascent cinematic
  assert.equal(spaceflight.initiateDeparture(), true);
  story.recordCh5DepartureConfirmed();
  assert.equal(spaceflight.isInSpaceflight(), true);
  assert.equal(spaceflight.getState().phase, 'launch_cinematic');

  // Finish launch cinematic -> completes Mission 5.1 and starts Mission 5.2 (Deep Space)
  spaceflight.completeLaunchSequence();
  story.recordCh5LaunchSequenceCompleted();
  assert.equal(spaceflight.getState().phase, 'deep_space_transit');
  assert.ok(story.getHudState().completedMissionIds.includes('ch5_m1_departure'));
  assert.ok(
    story.getHudState().unlockedJournalIds.includes('disc_ch5_orbital_ascent')
  );
  assert.equal(story.getHudState().activeMission?.id, 'ch5_m2_deep_space');

  // 5.2 — Deep Space: Inspect ship status, life support, nav systems, perform 2-step engineering maintenance, and visit observation window
  spaceflight.inspectShipStatus();
  story.recordCh5ShipStatusInspected();
  spaceflight.monitorLifeSupport();
  story.recordCh5LifeSupportMonitored();
  spaceflight.checkNavigationSystems();
  story.recordCh5NavSystemsChecked();

  // Engineering requires BOTH coolant routing balance and thruster trim calibration
  spaceflight.balanceCoolantRouting();
  assert.equal(spaceflight.getState().engineeringMaintenanceDone, false);
  spaceflight.calibrateThrusterTrim();
  assert.equal(spaceflight.getState().engineeringMaintenanceDone, true);
  story.recordCh5EngineeringMaintenanceDone();

  spaceflight.visitObservationWindow();
  story.recordCh5ObservationWindowVisited();

  // Completing all 5 deep-space checks completes Mission 5.2, unlocks log_ch5_deep_space_cruise, and triggers Mission 5.3 (The Signal)
  assert.ok(story.getHudState().completedMissionIds.includes('ch5_m2_deep_space'));
  assert.ok(
    story.getHudState().unlockedJournalIds.includes('log_ch5_deep_space_cruise')
  );
  assert.equal(story.getHudState().activeMission?.id, 'ch5_m3_the_signal');
  assert.equal(spaceflight.getState().phase, 'signal_analysis');
  assert.equal(spaceflight.getState().anomalousSignalDetected, true);

  // 5.3 — The Signal: Enforces diagnostic sequence (inspect comms -> compare archived logs -> isolate 142.8 MHz carrier source)
  assert.equal(spaceflight.isolateSignalSource(), false);

  spaceflight.inspectCommsConsole();
  story.recordCh5CommsConsoleInspected();
  assert.equal(spaceflight.isolateSignalSource(), false);

  assert.equal(spaceflight.compareArchivedLogs(), true);
  story.recordCh5ArchivedLogsCompared();
  assert.equal(spaceflight.isolateSignalSource(), true);
  story.recordCh5SignalSourceIsolated();

  assert.equal(spaceflight.getState().signalSourceIsolated, true);
  assert.equal(getEventCounts().signalTruthDecoded, 1);
  assert.ok(story.getHudState().completedMissionIds.includes('ch5_m3_the_signal'));
  assert.ok(
    story.getHudState().unlockedJournalIds.includes('log_ch5_signal_truth_resolved')
  );
  assert.equal(story.getHudState().activeMission?.id, 'ch5_m4_last_obstacle');
  assert.equal(spaceflight.getState().phase, 'course_correction');
  assert.equal(spaceflight.getState().navigationConflictActive, true);

  // 5.4 — The Last Obstacle: Diagnose trajectory conflict before purging harmonic loop and restoring Earth course
  assert.equal(spaceflight.completeCourseCorrection(), false);
  assert.equal(spaceflight.diagnoseNavigationConflict(), true);
  story.recordCh5NavigationConflictDiagnosed();
  assert.equal(spaceflight.completeCourseCorrection(), true);
  story.recordCh5CourseCorrectionCompleted();

  assert.equal(spaceflight.getState().navigationConflictActive, false);
  assert.equal(spaceflight.getState().courseCorrectionCompleted, true);
  assert.equal(getEventCounts().earthCourseRestored, 1);
  assert.ok(
    story.getHudState().completedMissionIds.includes('ch5_m4_last_obstacle')
  );
  assert.ok(
    story.getHudState().unlockedJournalIds.includes('log_ch5_course_correction')
  );
  assert.equal(story.getHudState().activeMission?.id, 'ch5_m5_home');
  assert.equal(spaceflight.getState().phase, 'earth_approach');

  // 5.5 — Home: Confirm Earth approach, run final diagnostics, establish Earth comms, and trigger Earth return sequence
  assert.equal(spaceflight.startEarthReturnCinematic(), false);
  assert.equal(spaceflight.confirmEarthApproach(), true);
  story.recordCh5EarthApproachConfirmed();
  assert.equal(spaceflight.runFinalDiagnostics(), true);
  story.recordCh5FinalDiagnosticsCompleted();
  assert.equal(spaceflight.establishEarthComms(), true);
  story.recordCh5EarthCommsEstablished();
  assert.equal(getEventCounts().earthCommsEstablished, 1);

  assert.equal(spaceflight.startEarthReturnCinematic(), true);
  assert.equal(spaceflight.getState().phase, 'earth_return_cinematic');

  // Complete Earth arrival cinematic -> completes Mission 5.5, Chapter 5, and the entire campaign
  spaceflight.completeEarthArrival();
  story.recordCh5EarthArrivalCompleted();
  assert.equal(getEventCounts().campaignCompletedCalls, 1);
  assert.equal(spaceflight.getState().phase, 'campaign_completed');
  assert.equal(spaceflight.getState().campaignCompleted, true);

  const completedHud = story.getHudState();
  assert.ok(completedHud.completedMissionIds.includes('ch5_m5_home'));
  assert.ok(completedHud.chapterCompletedIds.includes('ch5_long_way_home'));
  assert.equal(completedHud.chapterCompleted, true);
  assert.equal(completedHud.campaignCompleted, true);
  assert.equal(completedHud.activeMission, null);
  assert.ok(completedHud.unlockedJournalIds.includes('disc_ch5_welcome_home'));
});

test('SaveGameV6 Migration (v5 -> v6), Validation, and Spaceflight Cabin Restoration', () => {
  const harness = createChapter5Harness();
  const { inv, base, shipRepair, story, outpost, ug, launchPrep, spaceflight } =
    harness;

  advanceThroughChapters1To4(harness);
  spaceflight.initiateDeparture();
  spaceflight.completeLaunchSequence();
  spaceflight.inspectShipStatus();
  spaceflight.monitorLifeSupport();

  const v6Snap = captureWorldSnapshot(
    {
      getWorldSeed: () => 991122,
      getPlayerPosition: () => ({ x: 0, y: 1.0, z: -2.2 }),
      getPlayerOrientation: () => ({ yaw: 0.0, pitch: 0.0, bodyYaw: 0.0 }),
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
      getSpaceflightState: () => spaceflight.exportState(),
    },
    {
      saveId: 'ch5-save-v6',
      slotId: PRIMARY_SAVE_SLOT_ID,
      createdAt: 1_700_000_000_000,
      revision: 18,
      now: 1_700_000_300_000,
    }
  );

  assert.equal(v6Snap.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(SAVE_SCHEMA_VERSION, 8);
  assert.equal(validateSaveGameV6(v6Snap).valid, true);
  assert.equal(v6Snap.spaceflight.inSpaceflight, true);
  assert.equal(v6Snap.spaceflight.phase, 'deep_space_transit');
  assert.equal(v6Snap.spaceflight.shipStatusInspected, true);

  // Corrupt spaceflight fields fail validation
  const badPhase = structuredClone(v6Snap);
  badPhase.spaceflight.phase = 'warp_drive' as never;
  assert.equal(validateSaveGameV6(badPhase).valid, false);

  const badProgress = structuredClone(v6Snap);
  badProgress.spaceflight.earthDistanceProgress = 1.5;
  assert.equal(validateSaveGameV6(badProgress).valid, false);

  // Restoring a mid-spaceflight SaveGameV6 places the player directly inside the command deck cabin, never falling back to NOVA-7 surface
  let restoredPlayerPos = { x: 99, y: 99, z: 99 };
  let restoredSfState = spaceflight.exportState();
  const restoreRes = restoreWorldFromSave(v6Snap, {
    clearTransientState: () => {},
    reconstructWorld: () => {},
    isChunkLoaded: () => true,
    isSolidAt: () => true, // Even if surface terrain were solid at (0, 1, -2.2), spaceflight cabin restoration bypasses surface terrain!
    getSurfaceY: () => 7,
    getStaticColliders: () => [],
    restoreBaseStructures: () => {},
    restoreShipRepairs: () => {},
    restorePlayerInventory: () => true,
    restoreEquipmentAndVitals: () => {},
    syncBaseVisualsAndPower: () => {},
    restorePlayerAndCamera: ({ position }) => {
      restoredPlayerPos = { ...position };
    },
    restoreStoryState: () => {},
    restoreOutpostState: () => {},
    restoreUndergroundState: () => {},
    restoreLaunchPrepState: () => {},
    restoreSpaceflightState: (sf) => {
      restoredSfState = sf;
    },
    syncProgressionAndHud: () => {},
  });

  assert.equal(restoreRes.ok, true);
  assert.equal(restoreRes.safeSpawnFallbackUsed, false);
  assert.equal(restoredPlayerPos.x, 0);
  assert.equal(restoredPlayerPos.y, 1.0);
  assert.equal(restoredPlayerPos.z, -2.2);
  assert.equal(restoredSfState.inSpaceflight, true);

  // Legacy SaveGameV5 (completed Chapter 4) migrates non-destructively to SaveGameV6 with safe surface_docked spaceflight state
  const { spaceflight: _omitSf, ...v5Base } = v6Snap;
  const legacyV5: SaveGameV5 = {
    ...v5Base,
    schemaVersion: 5,
    metadata: { ...v5Base.metadata, schemaVersion: 5 },
  };
  const migrated = migrateSavePayload(legacyV5);
  assert.equal(migrated.ok, true);
  assert.equal(migrated.migrated, true);
  assert.equal(migrated.fromVersion, 5);
  assert.equal(migrated.toVersion, 8);
  assert.equal(migrated.save?.spaceflight.inSpaceflight, false);
  assert.equal(migrated.save?.spaceflight.phase, 'surface_docked');
  assert.equal(validateSaveGameV6(migrated.save).valid, true);
  assert.equal(
    CAMPAIGN_CHAPTERS.find((c) => c.id === 'ch5_long_way_home')?.status,
    'playable'
  );
});
