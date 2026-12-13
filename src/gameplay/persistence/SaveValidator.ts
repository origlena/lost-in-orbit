import { CameraMode } from '../../engine/types';
import { CHUNK_HEIGHT, VoxelBlockType } from '../../world/VoxelTypes';
import { BaseRegistry } from '../base/BaseRegistry';
import { BaseStructureId } from '../base/BaseTypes';
import { DEFAULT_INVENTORY_CONFIG } from '../inventory/InventorySystem';
import { getItemDefinition, isValidItemId } from '../inventory/ItemRegistry';
import { EquipmentSlot, ItemId } from '../inventory/ItemTypes';
import { FUEL_CELLS_REQUIRED } from '../launch/LaunchPrepTypes';
import { OUTPOST_RESEARCH_LOG_IDS, OutpostLogId } from '../outpost/OutpostTypes';
import { ShipRegistry } from '../ship/ShipRegistry';
import { ShipSystemId } from '../ship/ShipTypes';
import { DEFAULT_CAMPAIGN_REGISTRY } from '../../story/campaign/CampaignRegistry';
import { validateSerializedMysteryBoardState } from '../../story/investigation/EvidenceValidation';
import {
  CAMPAIGN_ID,
  CHAPTER_BY_ID,
  JOURNAL_BY_ID,
  MISSION_BY_ID,
  TUTORIAL_BY_ID,
} from '../story/CampaignData';
import { ChapterId, TutorialStepId } from '../story/StoryTypes';
import {
  SUBGLACIAL_FLOOR_Y,
  SUBGLACIAL_SURFACE_Y,
  UNDERGROUND_LOG_IDS,
  UndergroundLogId,
} from '../underground/UndergroundTypes';
import {
  MAX_BASE_STRUCTURES,
  MAX_PORTABLE_LIGHTS,
  MAX_VOXEL_MODIFICATIONS,
  SAVE_SCHEMA_VERSION,
  SaveGame,
  SaveValidationResult,
} from './PersistenceTypes';

const VALID_BLOCK_TYPES = new Set<number>([
  VoxelBlockType.AIR,
  VoxelBlockType.REGOLITH,
  VoxelBlockType.BASALT,
  VoxelBlockType.CRATER_DUST,
  VoxelBlockType.CRYSTAL_ORE,
  VoxelBlockType.OBSIDIAN,
  VoxelBlockType.ALLOY_PLATE,
]);

const VALID_CAMERA_MODES = new Set<string>([
  CameraMode.FIRST_PERSON,
  CameraMode.THIRD_PERSON,
]);

const BASE_REGISTRY = new BaseRegistry();
const SHIP_REGISTRY = new ShipRegistry();

function isFiniteNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function isFiniteInteger(val: unknown): val is number {
  return typeof val === 'number' && Number.isInteger(val) && Number.isFinite(val);
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function validateInventoryPayload(
  rawInv: unknown,
  label: string,
  expectedHotbarSize: number,
  expectedBackpackSize: number,
  errors: string[]
): void {
  if (!isPlainObject(rawInv)) {
    errors.push(`${label} must be an object`);
    return;
  }

  if (
    !isFiniteInteger(rawInv.hotbarSize) ||
    rawInv.hotbarSize !== expectedHotbarSize
  ) {
    errors.push(`${label}.hotbarSize must equal ${expectedHotbarSize}`);
  }
  if (
    !isFiniteInteger(rawInv.backpackSize) ||
    rawInv.backpackSize !== expectedBackpackSize
  ) {
    errors.push(`${label}.backpackSize must equal ${expectedBackpackSize}`);
  }
  if (
    !isFiniteInteger(rawInv.selectedHotbarSlot) ||
    rawInv.selectedHotbarSlot < 0 ||
    rawInv.selectedHotbarSlot >= expectedHotbarSize
  ) {
    errors.push(`${label}.selectedHotbarSlot is out of bounds`);
  }

  const expectedTotal = expectedHotbarSize + expectedBackpackSize;
  if (!Array.isArray(rawInv.slots) || rawInv.slots.length !== expectedTotal) {
    errors.push(`${label}.slots must contain exactly ${expectedTotal} slots`);
    return;
  }

  for (let i = 0; i < rawInv.slots.length; i++) {
    const slot = rawInv.slots[i];
    if (!isPlainObject(slot)) {
      errors.push(`${label}.slots[${i}] must be an object`);
      continue;
    }
    if (slot.itemId === null) {
      if (slot.quantity !== 0) {
        errors.push(`${label}.slots[${i}] is empty but has non-zero quantity`);
      }
      continue;
    }
    if (typeof slot.itemId !== 'string' || !isValidItemId(slot.itemId)) {
      errors.push(`${label}.slots[${i}] has unknown itemId "${String(slot.itemId)}"`);
      continue;
    }
    const def = getItemDefinition(slot.itemId as ItemId);
    if (
      !isFiniteInteger(slot.quantity) ||
      slot.quantity < 1 ||
      slot.quantity > def.maxStack
    ) {
      errors.push(
        `${label}.slots[${i}] quantity ${String(slot.quantity)} outside [1, ${def.maxStack}]`
      );
    }
  }
}

function validateStoryState(rawStory: unknown, errors: string[]): void {
  if (!isPlainObject(rawStory)) {
    errors.push('story must be an object');
    return;
  }

  if (rawStory.campaignId !== CAMPAIGN_ID) {
    errors.push(`story.campaignId "${String(rawStory.campaignId)}" is invalid`);
  }

  if (
    typeof rawStory.currentChapterId !== 'string' ||
    !CHAPTER_BY_ID[rawStory.currentChapterId as ChapterId]
  ) {
    errors.push(`story.currentChapterId "${String(rawStory.currentChapterId)}" is invalid`);
  }

  if (
    rawStory.currentMissionId !== null &&
    (typeof rawStory.currentMissionId !== 'string' ||
      !MISSION_BY_ID[rawStory.currentMissionId])
  ) {
    errors.push(`story.currentMissionId "${String(rawStory.currentMissionId)}" is invalid`);
  }

  if (!Array.isArray(rawStory.completedMissionIds)) {
    errors.push('story.completedMissionIds must be an array');
  } else {
    const seen = new Set<string>();
    for (const mid of rawStory.completedMissionIds) {
      if (typeof mid !== 'string' || !MISSION_BY_ID[mid]) {
        errors.push(`story.completedMissionIds contains unknown mission "${String(mid)}"`);
      } else if (seen.has(mid)) {
        errors.push(`story.completedMissionIds duplicates "${mid}"`);
      } else {
        seen.add(mid);
      }
    }
  }

  if (!Array.isArray(rawStory.chapterCompletedIds)) {
    errors.push('story.chapterCompletedIds must be an array');
  } else {
    const seen = new Set<string>();
    for (const cid of rawStory.chapterCompletedIds) {
      if (typeof cid !== 'string' || !CHAPTER_BY_ID[cid as ChapterId]) {
        errors.push(`story.chapterCompletedIds contains unknown chapter "${String(cid)}"`);
      } else if (seen.has(cid)) {
        errors.push(`story.chapterCompletedIds duplicates "${cid}"`);
      } else {
        seen.add(cid);
      }
    }
  }

  if (!isPlainObject(rawStory.objectiveProgress)) {
    errors.push('story.objectiveProgress must be an object');
  } else {
    for (const [k, v] of Object.entries(rawStory.objectiveProgress)) {
      if (!isFiniteNumber(v) || v < 0) {
        errors.push(`story.objectiveProgress["${k}"] must be a non-negative finite number`);
      }
    }
  }

  for (const field of ['tutorialCompletedIds', 'tutorialDismissedIds'] as const) {
    const list = rawStory[field];
    if (!Array.isArray(list)) {
      errors.push(`story.${field} must be an array`);
    } else {
      for (const tid of list) {
        if (typeof tid !== 'string' || !TUTORIAL_BY_ID[tid as TutorialStepId]) {
          errors.push(`story.${field} contains unknown tutorial "${String(tid)}"`);
        }
      }
    }
  }

  if (!Array.isArray(rawStory.unlockedJournalIds)) {
    errors.push('story.unlockedJournalIds must be an array');
  } else {
    for (const jid of rawStory.unlockedJournalIds) {
      if (typeof jid !== 'string' || !JOURNAL_BY_ID[jid]) {
        errors.push(`story.unlockedJournalIds contains unknown entry "${String(jid)}"`);
      }
    }
  }

  if (!Array.isArray(rawStory.discoveredLocations)) {
    errors.push('story.discoveredLocations must be an array');
  } else if (rawStory.discoveredLocations.some((l) => typeof l !== 'string')) {
    errors.push('story.discoveredLocations must contain strings only');
  }

  if (typeof rawStory.cinematicCompleted !== 'boolean') {
    errors.push('story.cinematicCompleted must be boolean');
  }

  if (!Array.isArray(rawStory.chapterIntroSeenIds)) {
    errors.push('story.chapterIntroSeenIds must be an array');
  } else {
    for (const cid of rawStory.chapterIntroSeenIds) {
      if (typeof cid !== 'string' || !CHAPTER_BY_ID[cid as ChapterId]) {
        errors.push(`story.chapterIntroSeenIds contains unknown chapter "${String(cid)}"`);
      }
    }
  }

  if (!Array.isArray(rawStory.oriTriggeredIds)) {
    errors.push('story.oriTriggeredIds must be an array');
  } else if (rawStory.oriTriggeredIds.some((id) => typeof id !== 'string')) {
    errors.push('story.oriTriggeredIds must contain strings only');
  }

  if (!isPlainObject(rawStory.metrics)) {
    errors.push('story.metrics must be an object');
  } else {
    const m = rawStory.metrics;
    const numericFields = [
      'distanceMoved',
      'blocksMined',
      'basaltCollected',
      'crystalsCollected',
      'itemsCrafted',
      'blocksPlaced',
      'baseStructuresBuilt',
      'shipSystemsRepaired',
      'researchLogsRecovered',
      'undergroundLogsArchived',
      'fuelCellsLoaded',
    ] as const;
    for (const nf of numericFields) {
      if (!isFiniteNumber(m[nf]) || (m[nf] as number) < 0) {
        errors.push(`story.metrics.${nf} must be a non-negative finite number`);
      }
    }
    const boolFields = [
      'cameraRotated',
      'suitDiagnosticCompleted',
      'leftSafeZone',
      'returnedToSafeZone',
      'spacecraftInspected',
      'ch2SignalReceived',
      'planetaryMapOpened',
      'outpostDiscovered',
      'outpostEntered',
      'powerPanelInspected',
      'auxiliaryPowerRestored',
      'commsArrayInspected',
      'commsArrayRepaired',
      'commsArrayActivated',
      'sectorBUnlocked',
      'drillGalleryEntered',
      'complexAccessActivated',
      'labPowerRestored',
      'navComponentRecovered',
      'deepChamberEntered',
      'signalReceiverRepaired',
      'deepFrequencyAnalyzed',
      'archivePowerRestored',
      'lostNavCoreRecovered',
      'surfaceDebriefCompleted',
      'flightDiagnosticsRun',
      'navArchiveDecoded',
      'propulsionRepaired',
      'propulsionTested',
      'baseFuelPowerVerified',
      'orbitalCommsSynced',
      'launchControlInstalled',
      'preLaunchChecklistVerified',
      'finaleSequenceCompleted',
      'ch5DepartureConfirmed',
      'ch5LaunchSequenceCompleted',
      'ch5ShipStatusInspected',
      'ch5LifeSupportMonitored',
      'ch5NavSystemsChecked',
      'ch5EngineeringMaintenanceDone',
      'ch5ObservationWindowVisited',
      'ch5AnomalousSignalDetected',
      'ch5CommsConsoleInspected',
      'ch5ArchivedLogsCompared',
      'ch5SignalSourceIsolated',
      'ch5NavigationConflictActive',
      'ch5NavigationConflictDiagnosed',
      'ch5CourseCorrectionCompleted',
      'ch5EarthApproachConfirmed',
      'ch5FinalDiagnosticsCompleted',
      'ch5EarthCommsEstablished',
      'ch5EarthArrivalCompleted',
      'ch5CampaignCompleted',
    ] as const;
    for (const bf of boolFields) {
      if (typeof m[bf] !== 'boolean') {
        errors.push(`story.metrics.${bf} must be boolean`);
      }
    }
    const optionalBoolFields = [
      'objectInspected',
      'inventoryOpened',
      'oxygenUnderstood',
      'onboardingSkipped',
    ] as const;
    for (const obf of optionalBoolFields) {
      if (m[obf] !== undefined && typeof m[obf] !== 'boolean') {
        errors.push(`story.metrics.${obf} must be boolean when provided`);
      }
    }
  }

  if (rawStory.campaign20 !== undefined) {
    validateCampaign20State(rawStory.campaign20, errors);
  }

  if (rawStory.mysteryBoard !== undefined) {
    validateSerializedMysteryBoardState(rawStory.mysteryBoard, errors);
  }
}

const VALID_CAMPAIGN20_CHAPTER_STATES = new Set<string>([
  'LOCKED',
  'UNLOCKED',
  'ACTIVE',
  'COMPLETED',
]);

const VALID_CAMPAIGN20_OBJ_STATES = new Set<string>([
  'LOCKED',
  'AVAILABLE',
  'ACTIVE',
  'COMPLETED',
  'FAILED',
]);

const VALID_CAMPAIGN20_EVIDENCE_STATES = new Set<string>([
  'UNDISCOVERED',
  'RECOVERED',
  'ANALYZED',
  'CONNECTED',
]);

function validateCampaign20State(rawC20: unknown, errors: string[]): void {
  if (!isPlainObject(rawC20)) {
    errors.push('story.campaign20 must be an object when provided');
    return;
  }

  if (rawC20.version !== 1) {
    errors.push(`story.campaign20.version "${String(rawC20.version)}" is invalid`);
  }

  if (
    typeof rawC20.currentChapterId !== 'string' ||
    !DEFAULT_CAMPAIGN_REGISTRY.hasChapter(rawC20.currentChapterId)
  ) {
    errors.push(
      `story.campaign20.currentChapterId "${String(rawC20.currentChapterId)}" is invalid`
    );
  }

  if (!isPlainObject(rawC20.chapterStates)) {
    errors.push('story.campaign20.chapterStates must be an object');
  } else {
    for (const [cid, st] of Object.entries(rawC20.chapterStates)) {
      if (!DEFAULT_CAMPAIGN_REGISTRY.hasChapter(cid)) {
        errors.push(`story.campaign20.chapterStates contains unknown chapter "${cid}"`);
      } else if (typeof st !== 'string' || !VALID_CAMPAIGN20_CHAPTER_STATES.has(st)) {
        errors.push(`story.campaign20.chapterStates["${cid}"] has invalid state "${String(st)}"`);
      }
    }
  }

  if (!Array.isArray(rawC20.completedChapterIds)) {
    errors.push('story.campaign20.completedChapterIds must be an array');
  } else {
    for (const cid of rawC20.completedChapterIds) {
      if (typeof cid !== 'string' || !DEFAULT_CAMPAIGN_REGISTRY.hasChapter(cid)) {
        errors.push(`story.campaign20.completedChapterIds contains unknown chapter "${String(cid)}"`);
      }
    }
  }

  if (!Array.isArray(rawC20.introSeenChapterIds)) {
    errors.push('story.campaign20.introSeenChapterIds must be an array');
  } else {
    for (const cid of rawC20.introSeenChapterIds) {
      if (typeof cid !== 'string' || !DEFAULT_CAMPAIGN_REGISTRY.hasChapter(cid)) {
        errors.push(`story.campaign20.introSeenChapterIds contains unknown chapter "${String(cid)}"`);
      }
    }
  }

  if (!isPlainObject(rawC20.objectiveStates)) {
    errors.push('story.campaign20.objectiveStates must be an object');
  } else {
    for (const [oid, entry] of Object.entries(rawC20.objectiveStates)) {
      if (!DEFAULT_CAMPAIGN_REGISTRY.getObjective(oid)) {
        errors.push(`story.campaign20.objectiveStates contains unknown objective "${oid}"`);
        continue;
      }
      if (!isPlainObject(entry)) {
        errors.push(`story.campaign20.objectiveStates["${oid}"] must be an object`);
        continue;
      }
      if (typeof entry.state !== 'string' || !VALID_CAMPAIGN20_OBJ_STATES.has(entry.state)) {
        errors.push(`story.campaign20.objectiveStates["${oid}"].state is invalid`);
      }
      if (!isFiniteNumber(entry.currentCount) || entry.currentCount < 0) {
        errors.push(`story.campaign20.objectiveStates["${oid}"].currentCount must be non-negative`);
      }
    }
  }

  if (!isPlainObject(rawC20.evidenceStates)) {
    errors.push('story.campaign20.evidenceStates must be an object');
  } else {
    for (const [eid, entry] of Object.entries(rawC20.evidenceStates)) {
      if (!DEFAULT_CAMPAIGN_REGISTRY.getEvidence(eid)) {
        errors.push(`story.campaign20.evidenceStates contains unknown evidence "${eid}"`);
        continue;
      }
      if (!isPlainObject(entry)) {
        errors.push(`story.campaign20.evidenceStates["${eid}"] must be an object`);
        continue;
      }
      if (typeof entry.state !== 'string' || !VALID_CAMPAIGN20_EVIDENCE_STATES.has(entry.state)) {
        errors.push(`story.campaign20.evidenceStates["${eid}"].state is invalid`);
      }
    }
  }

  if (!Array.isArray(rawC20.storyFlags) || rawC20.storyFlags.some((f) => typeof f !== 'string')) {
    errors.push('story.campaign20.storyFlags must be an array of strings');
  }

  if (
    !Array.isArray(rawC20.recentDiscoveries) ||
    rawC20.recentDiscoveries.some((d) => typeof d !== 'string')
  ) {
    errors.push('story.campaign20.recentDiscoveries must be an array of strings');
  }

  if (typeof rawC20.legacyMapped !== 'boolean') {
    errors.push('story.campaign20.legacyMapped must be boolean');
  }
}

function validateOutpostState(rawOutpost: unknown, errors: string[]): void {
  if (!isPlainObject(rawOutpost)) {
    errors.push('outpost must be an object');
    return;
  }

  const boolFields = [
    'discovered',
    'enteredStation',
    'entranceDoorOpen',
    'labDoorOpen',
    'commsDoorOpen',
    'powerPanelInspected',
    'auxiliaryPowerRestored',
    'sealedPanelInspected',
    'commsConsoleInspected',
    'commsArrayInspected',
    'commsArrayRepaired',
    'commsArrayActivated',
    'sectorBDataCoreInserted',
    'sectorBDecrypted',
    'sectorBUnlocked',
    'sectorBDoorOpen',
  ] as const;

  for (const bf of boolFields) {
    if (typeof rawOutpost[bf] !== 'boolean') {
      errors.push(`outpost.${bf} must be boolean`);
    }
  }

  if (!Array.isArray(rawOutpost.recoveredLogIds)) {
    errors.push('outpost.recoveredLogIds must be an array');
  } else {
    const seen = new Set<string>();
    for (const lid of rawOutpost.recoveredLogIds) {
      if (
        typeof lid !== 'string' ||
        !OUTPOST_RESEARCH_LOG_IDS.includes(lid as OutpostLogId)
      ) {
        errors.push(`outpost.recoveredLogIds contains unknown log "${String(lid)}"`);
      } else if (seen.has(lid)) {
        errors.push(`outpost.recoveredLogIds duplicates "${lid}"`);
      } else {
        seen.add(lid);
      }
    }
  }
}

function validateUndergroundState(rawUg: unknown, errors: string[]): void {
  if (!isPlainObject(rawUg)) {
    errors.push('underground must be an object');
    return;
  }

  if (rawUg.elevatorPosition !== 'top' && rawUg.elevatorPosition !== 'bottom') {
    errors.push('underground.elevatorPosition must be "top" or "bottom"');
  }
  if (rawUg.elevatorTarget !== 'top' && rawUg.elevatorTarget !== 'bottom') {
    errors.push('underground.elevatorTarget must be "top" or "bottom"');
  }
  if (
    !isFiniteNumber(rawUg.elevatorY) ||
    rawUg.elevatorY < SUBGLACIAL_FLOOR_Y - 1 ||
    rawUg.elevatorY > SUBGLACIAL_SURFACE_Y + 1
  ) {
    errors.push('underground.elevatorY is out of valid vertical shaft bounds');
  }

  const boolFields = [
    'elevatorMoving',
    'drillGalleryEntered',
    'complexAccessActivated',
    'labPowerRestored',
    'navComponentRecovered',
    'deepChamberEntered',
    'signalReceiverInspected',
    'signalReceiverRepaired',
    'frequencyAnalyzed',
    'deepSignalDataRecovered',
    'archivePowerRestored',
    'navComponentInserted',
    'lostNavCoreRecovered',
    'returnedToSurfaceWithCore',
    'surfaceDebriefCompleted',
  ] as const;

  for (const bf of boolFields) {
    if (typeof rawUg[bf] !== 'boolean') {
      errors.push(`underground.${bf} must be boolean`);
    }
  }

  if (!Array.isArray(rawUg.archivedLogIds)) {
    errors.push('underground.archivedLogIds must be an array');
  } else {
    const seen = new Set<string>();
    for (const lid of rawUg.archivedLogIds) {
      if (
        typeof lid !== 'string' ||
        !UNDERGROUND_LOG_IDS.includes(lid as UndergroundLogId)
      ) {
        errors.push(`underground.archivedLogIds contains unknown log "${String(lid)}"`);
      } else if (seen.has(lid)) {
        errors.push(`underground.archivedLogIds duplicates "${lid}"`);
      } else {
        seen.add(lid);
      }
    }
  }

  if (!Array.isArray(rawUg.harvestedCrystalNodeIds)) {
    errors.push('underground.harvestedCrystalNodeIds must be an array');
  } else {
    const seen = new Set<string>();
    for (const nid of rawUg.harvestedCrystalNodeIds) {
      if (
        nid !== 'underground_crystal_node_1' &&
        nid !== 'underground_crystal_node_2'
      ) {
        errors.push(
          `underground.harvestedCrystalNodeIds contains unknown node "${String(nid)}"`
        );
      } else if (seen.has(nid)) {
        errors.push(`underground.harvestedCrystalNodeIds duplicates "${nid}"`);
      } else {
        seen.add(nid);
      }
    }
  }
}

function validateLaunchPrepState(rawLp: unknown, errors: string[]): void {
  if (!isPlainObject(rawLp)) {
    errors.push('launchPrep must be an object');
    return;
  }

  const boolFields = [
    'flightDiagnosticsRun',
    'navCoreVerified',
    'navArchiveDecoded',
    'earthReturnTrajectoryCalculated',
    'propulsionInspected',
    'propulsionRepaired',
    'propulsionTested',
    'auxPowerLinked',
    'fuelReservesReady',
    'commsArrayUpgradedForOrbit',
    'orbitalTrajectoryTransmitted',
    'finalSignalReceived',
    'launchWindowConfirmed',
    'launchControlInstalled',
    'preLaunchChecklistVerified',
    'finaleSequenceCompleted',
  ] as const;

  for (const bf of boolFields) {
    if (typeof rawLp[bf] !== 'boolean') {
      errors.push(`launchPrep.${bf} must be boolean`);
    }
  }

  if (
    !isFiniteInteger(rawLp.fuelCellsLoaded) ||
    rawLp.fuelCellsLoaded < 0 ||
    rawLp.fuelCellsLoaded > FUEL_CELLS_REQUIRED
  ) {
    errors.push(
      `launchPrep.fuelCellsLoaded must be an integer between 0 and ${FUEL_CELLS_REQUIRED}`
    );
  }

  if (
    typeof rawLp.trajectoryCorridorLabel !== 'string' ||
    rawLp.trajectoryCorridorLabel.trim().length === 0
  ) {
    errors.push('launchPrep.trajectoryCorridorLabel must be a non-empty string');
  }
}

const VALID_SPACEFLIGHT_PHASES = new Set<string>([
  'surface_docked',
  'launch_cinematic',
  'deep_space_transit',
  'signal_analysis',
  'course_correction',
  'earth_approach',
  'earth_return_cinematic',
  'campaign_completed',
]);

function validateSpaceflightState(rawSf: unknown, errors: string[]): void {
  if (!isPlainObject(rawSf)) {
    errors.push('spaceflight must be an object');
    return;
  }

  if (typeof rawSf.phase !== 'string' || !VALID_SPACEFLIGHT_PHASES.has(rawSf.phase)) {
    errors.push(`spaceflight.phase "${String(rawSf.phase)}" is invalid`);
  }

  const boolFields = [
    'inSpaceflight',
    'departureConfirmed',
    'launchSequenceCompleted',
    'shipStatusInspected',
    'lifeSupportMonitored',
    'navSystemsChecked',
    'coolantRoutingBalanced',
    'thrusterTrimCalibrated',
    'engineeringMaintenanceDone',
    'observationWindowVisited',
    'anomalousSignalDetected',
    'commsConsoleInspected',
    'archivedLogsCompared',
    'signalSourceIsolated',
    'navigationConflictActive',
    'navigationConflictDiagnosed',
    'courseCorrectionCompleted',
    'earthApproachConfirmed',
    'finalDiagnosticsCompleted',
    'earthCommsEstablished',
    'earthArrivalCompleted',
    'campaignCompleted',
  ] as const;

  for (const bf of boolFields) {
    if (typeof rawSf[bf] !== 'boolean') {
      errors.push(`spaceflight.${bf} must be boolean`);
    }
  }

  if (!isFiniteNumber(rawSf.flightElapsedSec) || rawSf.flightElapsedSec < 0) {
    errors.push('spaceflight.flightElapsedSec must be a non-negative finite number');
  }
  if (
    !isFiniteNumber(rawSf.earthDistanceProgress) ||
    rawSf.earthDistanceProgress < 0 ||
    rawSf.earthDistanceProgress > 1.001
  ) {
    errors.push('spaceflight.earthDistanceProgress must be a finite number in [0, 1]');
  }
}

function validateCreatureState(raw: unknown, errors: string[]): void {
  if (!isPlainObject(raw)) {
    errors.push('creatures must be an object');
    return;
  }
  if (!Array.isArray(raw.discoveredSpecies)) {
    errors.push('creatures.discoveredSpecies must be an array');
  }
  if (!isPlainObject(raw.researchProgress)) {
    errors.push('creatures.researchProgress must be an object');
  }
  if (typeof raw.ancientEncounterTriggered !== 'boolean') {
    errors.push('creatures.ancientEncounterTriggered must be a boolean');
  }
}

/**
 * Strictly validates an unknown candidate payload against SaveGameV8.
 */
export function validateSaveGameV8(raw: unknown): SaveValidationResult {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ['Save payload must be an object'] };
  }

  if (raw.schemaVersion !== SAVE_SCHEMA_VERSION) {
    errors.push(
      `Unsupported schemaVersion: expected ${SAVE_SCHEMA_VERSION}, got ${String(raw.schemaVersion)}`
    );
  }

  // 1. Metadata validation
  if (!isPlainObject(raw.metadata)) {
    errors.push('metadata must be an object');
  } else {
    const m = raw.metadata;
    if (typeof m.saveId !== 'string' || m.saveId.trim().length === 0) {
      errors.push('metadata.saveId must be a non-empty string');
    }
    if (typeof m.slotId !== 'string' || m.slotId.trim().length === 0) {
      errors.push('metadata.slotId must be a non-empty string');
    }
    if (m.schemaVersion !== SAVE_SCHEMA_VERSION) {
      errors.push('metadata.schemaVersion must match top-level schemaVersion');
    }
    if (typeof m.gameVersion !== 'string' || m.gameVersion.trim().length === 0) {
      errors.push('metadata.gameVersion must be a non-empty string');
    }
    if (!isFiniteInteger(m.seed)) {
      errors.push('metadata.seed must be a finite integer');
    }
    if (!isFiniteNumber(m.createdAt) || m.createdAt <= 0) {
      errors.push('metadata.createdAt must be a positive finite timestamp');
    }
    if (!isFiniteNumber(m.updatedAt) || m.updatedAt <= 0) {
      errors.push('metadata.updatedAt must be a positive finite timestamp');
    }
    if (!isFiniteInteger(m.revision) || m.revision < 1) {
      errors.push('metadata.revision must be a positive integer');
    }
  }

  // 2. Player validation
  if (!isPlainObject(raw.player)) {
    errors.push('player must be an object');
  } else {
    const p = raw.player;
    if (
      !isPlainObject(p.position) ||
      !isFiniteNumber(p.position.x) ||
      !isFiniteNumber(p.position.y) ||
      !isFiniteNumber(p.position.z)
    ) {
      errors.push('player.position must contain finite x, y, z numbers');
    }
    if (!isFiniteNumber(p.yaw) || !isFiniteNumber(p.pitch) || !isFiniteNumber(p.bodyYaw)) {
      errors.push('player orientation (yaw, pitch, bodyYaw) must be finite numbers');
    }
    if (typeof p.cameraMode !== 'string' || !VALID_CAMERA_MODES.has(p.cameraMode)) {
      errors.push(`player.cameraMode "${String(p.cameraMode)}" is invalid`);
    }
    if (!isFiniteNumber(p.maxHealth) || p.maxHealth <= 0 || p.maxHealth > 1000) {
      errors.push('player.maxHealth is out of valid range');
    }
    if (
      !isFiniteNumber(p.health) ||
      p.health < 0 ||
      (isFiniteNumber(p.maxHealth) && p.health > p.maxHealth + 0.01)
    ) {
      errors.push('player.health is out of valid range');
    }
    if (!isFiniteNumber(p.maxOxygen) || p.maxOxygen <= 0 || p.maxOxygen > 2000) {
      errors.push('player.maxOxygen is out of valid range');
    }
    if (
      !isFiniteNumber(p.oxygen) ||
      p.oxygen < 0 ||
      (isFiniteNumber(p.maxOxygen) && p.oxygen > p.maxOxygen + 0.01)
    ) {
      errors.push('player.oxygen is out of valid range');
    }
    if (typeof p.hasMinedOrCraftedComponents !== 'boolean') {
      errors.push('player.hasMinedOrCraftedComponents must be boolean');
    }

    if (!isPlainObject(p.equipment)) {
      errors.push('player.equipment must be an object');
    } else {
      for (const slot of [EquipmentSlot.OXYGEN_TANK, EquipmentSlot.SUIT_MOD]) {
        const eqItem = p.equipment[slot];
        if (eqItem !== null) {
          if (typeof eqItem !== 'string' || !isValidItemId(eqItem)) {
            errors.push(`player.equipment.${slot} has unknown item "${String(eqItem)}"`);
          } else {
            const def = getItemDefinition(eqItem as ItemId);
            if (!def.equipment || def.equipment.slot !== slot) {
              errors.push(`player.equipment.${slot} item "${eqItem}" does not fit slot`);
            }
          }
        }
      }
    }
  }

  // 3. Player Inventory validation
  validateInventoryPayload(
    raw.inventory,
    'inventory',
    DEFAULT_INVENTORY_CONFIG.hotbarSize,
    DEFAULT_INVENTORY_CONFIG.backpackSize,
    errors
  );

  // 4. Sparse voxel modifications validation
  if (!Array.isArray(raw.voxelModifications)) {
    errors.push('voxelModifications must be an array');
  } else if (raw.voxelModifications.length > MAX_VOXEL_MODIFICATIONS) {
    errors.push(
      `voxelModifications exceeds max limit (${MAX_VOXEL_MODIFICATIONS})`
    );
  } else {
    const seenCoords = new Set<string>();
    for (let i = 0; i < raw.voxelModifications.length; i++) {
      const rec = raw.voxelModifications[i];
      if (!isPlainObject(rec)) {
        errors.push(`voxelModifications[${i}] must be an object`);
        continue;
      }
      if (
        !isFiniteInteger(rec.wx) ||
        !isFiniteInteger(rec.wy) ||
        !isFiniteInteger(rec.wz)
      ) {
        errors.push(`voxelModifications[${i}] coordinates must be finite integers`);
        continue;
      }
      if (rec.wy < 0 || rec.wy >= CHUNK_HEIGHT) {
        errors.push(`voxelModifications[${i}].wy out of vertical bounds [0, ${CHUNK_HEIGHT - 1}]`);
      }
      if (!isFiniteInteger(rec.blockType) || !VALID_BLOCK_TYPES.has(rec.blockType)) {
        errors.push(`voxelModifications[${i}].blockType "${String(rec.blockType)}" is invalid`);
      }
      const key = `${rec.wx},${rec.wy},${rec.wz}`;
      if (seenCoords.has(key)) {
        errors.push(`voxelModifications[${i}] duplicates coordinate (${key})`);
      } else {
        seenCoords.add(key);
      }
    }
  }

  // 5. Deployed portable lights validation
  if (!Array.isArray(raw.portableLights)) {
    errors.push('portableLights must be an array');
  } else if (raw.portableLights.length > MAX_PORTABLE_LIGHTS) {
    errors.push(`portableLights exceeds max limit (${MAX_PORTABLE_LIGHTS})`);
  } else {
    for (let i = 0; i < raw.portableLights.length; i++) {
      const pt = raw.portableLights[i];
      if (
        !isPlainObject(pt) ||
        !isFiniteNumber(pt.x) ||
        !isFiniteNumber(pt.y) ||
        !isFiniteNumber(pt.z)
      ) {
        errors.push(`portableLights[${i}] must have finite x, y, z`);
      }
    }
  }

  // 6. Spaceship repair state validation
  if (!isPlainObject(raw.spaceship) || !Array.isArray(raw.spaceship.repairedSystems)) {
    errors.push('spaceship.repairedSystems must be an array');
  } else {
    const seenSys = new Set<ShipSystemId>();
    for (let i = 0; i < raw.spaceship.repairedSystems.length; i++) {
      const sysId = raw.spaceship.repairedSystems[i];
      if (typeof sysId !== 'string' || !SHIP_REGISTRY.getById(sysId as ShipSystemId)) {
        errors.push(`spaceship.repairedSystems[${i}] unknown system "${String(sysId)}"`);
        continue;
      }
      if (seenSys.has(sysId as ShipSystemId)) {
        errors.push(`spaceship.repairedSystems duplicates "${sysId}"`);
      }
      seenSys.add(sysId as ShipSystemId);
    }
    // Validate prerequisite chain integrity
    for (const sysId of seenSys) {
      const def = SHIP_REGISTRY.getById(sysId);
      if (def?.prerequisite && !seenSys.has(def.prerequisite)) {
        errors.push(
          `spaceship system "${sysId}" cannot be repaired without prerequisite "${def.prerequisite}"`
        );
      }
    }
  }

  // 7. Base structures validation
  const structureTypeById = new Map<string, BaseStructureId>();
  if (!Array.isArray(raw.baseStructures)) {
    errors.push('baseStructures must be an array');
  } else if (raw.baseStructures.length > MAX_BASE_STRUCTURES) {
    errors.push(`baseStructures exceeds max limit (${MAX_BASE_STRUCTURES})`);
  } else {
    for (let i = 0; i < raw.baseStructures.length; i++) {
      const st = raw.baseStructures[i];
      if (!isPlainObject(st)) {
        errors.push(`baseStructures[${i}] must be an object`);
        continue;
      }
      if (typeof st.id !== 'string' || st.id.trim().length === 0) {
        errors.push(`baseStructures[${i}].id must be a non-empty string`);
        continue;
      }
      if (structureTypeById.has(st.id)) {
        errors.push(`baseStructures[${i}].id "${st.id}" is duplicated`);
        continue;
      }
      if (
        typeof st.type !== 'string' ||
        !BASE_REGISTRY.getById(st.type as BaseStructureId)
      ) {
        errors.push(`baseStructures[${i}].type "${String(st.type)}" is invalid`);
        continue;
      }
      if (
        !isPlainObject(st.origin) ||
        !isFiniteNumber(st.origin.x) ||
        !isFiniteNumber(st.origin.y) ||
        !isFiniteNumber(st.origin.z) ||
        Math.abs(st.origin.x) > 4096 ||
        Math.abs(st.origin.z) > 4096 ||
        st.origin.y < -16 ||
        st.origin.y >= CHUNK_HEIGHT
      ) {
        errors.push(`baseStructures[${i}].origin must be valid finite world coordinates`);
      }
      if (
        !isFiniteInteger(st.rotationQuarterTurns) ||
        st.rotationQuarterTurns < 0 ||
        st.rotationQuarterTurns > 3
      ) {
        errors.push(`baseStructures[${i}].rotationQuarterTurns must be integer 0..3`);
      }
      if (typeof st.isPowered !== 'boolean') {
        errors.push(`baseStructures[${i}].isPowered must be boolean`);
      }
      structureTypeById.set(st.id, st.type as BaseStructureId);
    }
  }

  // 8. Storage container inventories validation
  if (!Array.isArray(raw.storageContainers)) {
    errors.push('storageContainers must be an array');
  } else {
    const seenStorageIds = new Set<string>();
    for (let i = 0; i < raw.storageContainers.length; i++) {
      const sc = raw.storageContainers[i];
      if (!isPlainObject(sc)) {
        errors.push(`storageContainers[${i}] must be an object`);
        continue;
      }
      if (typeof sc.structureId !== 'string' || sc.structureId.trim().length === 0) {
        errors.push(`storageContainers[${i}].structureId must be a non-empty string`);
        continue;
      }
      if (seenStorageIds.has(sc.structureId)) {
        errors.push(`storageContainers[${i}].structureId "${sc.structureId}" is duplicated`);
        continue;
      }
      seenStorageIds.add(sc.structureId);

      const linkedType = structureTypeById.get(sc.structureId);
      if (linkedType !== BaseStructureId.STORAGE_CONTAINER) {
        errors.push(
          `storageContainers[${i}].structureId "${sc.structureId}" does not reference a placed STORAGE_CONTAINER`
        );
      }

      if (!isFiniteInteger(sc.capacity) || sc.capacity < 1 || sc.capacity > 64) {
        errors.push(`storageContainers[${i}].capacity is invalid`);
      } else {
        validateInventoryPayload(
          sc.inventory,
          `storageContainers[${i}].inventory`,
          sc.capacity,
          0,
          errors
        );
      }
    }
  }

  // 9. Story campaign, tutorial & journal state validation
  validateStoryState(raw.story, errors);

  // 10. Chapter 2 Silent Outpost state validation
  validateOutpostState(raw.outpost, errors);

  // 11. Chapter 3 Sub-Glacial Underground Complex state validation
  validateUndergroundState(raw.underground, errors);

  // 12. Chapter 4 Pre-Launch Preparation state validation
  validateLaunchPrepState(raw.launchPrep, errors);

  // 13. Chapter 5 Spaceflight & Earth Return state validation
  validateSpaceflightState(raw.spaceflight, errors);

  // 14. Stage 8 Alien Ecosystem & Creatures state validation
  validateCreatureState(raw.creatures, errors);

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function isValidSaveGameV8(raw: unknown): raw is SaveGame {
  return validateSaveGameV8(raw).valid;
}

export const validateSaveGame = validateSaveGameV8;
export const validateSaveGameV7 = validateSaveGameV8;
export const isValidSaveGameV7 = isValidSaveGameV8;
export const validateSaveGameV6 = validateSaveGameV8;
export const isValidSaveGameV6 = isValidSaveGameV8;

/** Backward-compatible aliases validating against current SaveGame schema */
export const validateSaveGameV5 = validateSaveGameV8;
export const isValidSaveGameV5 = isValidSaveGameV8;
export const validateSaveGameV4 = validateSaveGameV8;
export const isValidSaveGameV4 = isValidSaveGameV8;
export const validateSaveGameV3 = validateSaveGameV8;
export const isValidSaveGameV3 = isValidSaveGameV8;
export const validateSaveGameV2 = validateSaveGameV8;
export const isValidSaveGameV2 = isValidSaveGameV8;
export const validateSaveGameV1 = validateSaveGameV8;
export const isValidSaveGameV1 = isValidSaveGameV8;

