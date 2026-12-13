/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { GameStateStore } from '../../engine/GameStateStore';
import { createDefaultCreatureState } from '../../gameplay/creatures/CreatureTypes';
import { createDefaultLaunchPrepState } from '../../gameplay/launch/LaunchPrepTypes';
import { createDefaultOutpostState } from '../../gameplay/outpost/OutpostTypes';
import { migrateSavePayload } from '../../gameplay/persistence/SaveMigration';
import {
  isValidSaveGameV8,
  validateSaveGameV8,
} from '../../gameplay/persistence/SaveValidator';
import { createDefaultSpaceflightState } from '../../gameplay/spaceflight/SpaceflightSystem';
import { createDefaultStoryState } from '../../gameplay/story/CampaignData';
import {
  createDefaultStoryCodexState,
  INITIAL_STORY_CODEX_ENTRIES,
  registerCodexChapterSummary,
  unlockCodexEntry,
} from '../../gameplay/story/StoryCodex';
import { StoryManager } from '../../gameplay/story/StoryManager';
import { createDefaultUndergroundState } from '../../gameplay/underground/UndergroundTypes';
import { createCanonicalNova7Landmarks } from '../../navigation/LandmarkRegistry';
import { ORIContextManager } from '../../navigation/ORIContextManager';
import {
  CAMPAIGN_20_CHAPTERS,
  CAMPAIGN_ACTS,
  CAMPAIGN_EVIDENCE_DEFINITIONS,
  CampaignManager,
  CampaignProgressionGraph,
  CampaignRegistry,
  DEFAULT_CAMPAIGN_REGISTRY,
} from './index';
import type { CampaignChapterDefinition } from './CampaignTypes';

function buildValidSaveV8WithCampaign(
  story: ReturnType<typeof createDefaultStoryState>
) {
  const migration = migrateSavePayload({
    schemaVersion: 7,
    metadata: {
      saveId: 'test-campaign20-save',
      slotId: 'primary-world',
      schemaVersion: 7,
      gameVersion: '1.0.0',
      seed: 44209,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      revision: 1,
    },
    player: {
      position: { x: 0, y: 16, z: 0 },
      yaw: 0,
      pitch: 0,
      bodyYaw: 0,
      cameraMode: 'third-person',
      health: 100,
      maxHealth: 100,
      oxygen: 100,
      maxOxygen: 100,
      equipment: { oxygenTank: null, suitMod: null },
      hasMinedOrCraftedComponents: false,
    },
    inventory: {
      version: 1,
      hotbarSize: 6,
      backpackSize: 18,
      selectedHotbarSlot: 0,
      slots: new Array(24).fill(null).map(() => ({ itemId: null, quantity: 0 })),
    },
    voxelModifications: [],
    portableLights: [],
    spaceship: { repairedSystems: [] },
    baseStructures: [],
    storageContainers: [],
    story,
    outpost: createDefaultOutpostState(),
    underground: createDefaultUndergroundState(),
    launchPrep: createDefaultLaunchPrepState(),
    spaceflight: createDefaultSpaceflightState(),
    creatures: createDefaultCreatureState(),
  });
  assert.equal(migration.ok, true);
  assert.ok(migration.save);
  return migration.save;
}

// ============================================================================
// 1. REGISTRY & STRUCTURAL GRAPH VALIDATION (POSITIVE + NEGATIVE SYNTHETIC TESTS)
// ============================================================================

test('CampaignRegistry: defines exact 4 Acts, 20 contiguous Chapters, valid Codex & Landmark refs, and rejects duplicates', () => {
  assert.equal(CAMPAIGN_ACTS.length, 4);
  assert.equal(CAMPAIGN_20_CHAPTERS.length, 20);
  assert.equal(DEFAULT_CAMPAIGN_REGISTRY.getAllActs().length, 4);
  assert.equal(DEFAULT_CAMPAIGN_REGISTRY.getAllChapters().length, 20);

  for (let i = 1; i <= 20; i++) {
    const ch = DEFAULT_CAMPAIGN_REGISTRY.getChapterByNumber(i);
    assert.ok(ch, `Expected chapter ${i} to exist`);
    assert.equal(ch.number, i);
  }

  // Validate against real live StoryCodex entries & real canonical landmarks
  const validCodexIds = new Set(INITIAL_STORY_CODEX_ENTRIES.map((e) => e.id));
  const validLandmarkIds = new Set(createCanonicalNova7Landmarks().map((l) => l.id));

  const graph = new CampaignProgressionGraph(DEFAULT_CAMPAIGN_REGISTRY);
  const validation = graph.validate({
    expectedChapterCount: 20,
    validCodexIds,
    validLandmarkIds,
  });
  assert.equal(
    validation.valid,
    true,
    `Expected graph validation to pass cleanly, got issues: ${JSON.stringify(validation.issues)}`
  );
  assert.equal(validation.reachableChapterIds.length, 20);

  // Honest readiness check: Ch 10 is architecture_defined; bridge chapters are partial_bridge
  assert.equal(
    DEFAULT_CAMPAIGN_REGISTRY.getChapter('ch10_the_frozen_valley')?.implementationStatus,
    'architecture_defined'
  );
  assert.equal(
    DEFAULT_CAMPAIGN_REGISTRY.getChapter('ch07_the_crystal_fields')?.implementationStatus,
    'partial_bridge'
  );
  assert.equal(
    DEFAULT_CAMPAIGN_REGISTRY.getChapter('ch14_the_ancient')?.implementationStatus,
    'partial_bridge'
  );

  // Duplicate chapter ID rejection
  assert.throws(() => {
    new CampaignRegistry({
      acts: CAMPAIGN_ACTS,
      chapters: [CAMPAIGN_20_CHAPTERS[0], CAMPAIGN_20_CHAPTERS[0]],
      evidence: CAMPAIGN_EVIDENCE_DEFINITIONS,
    });
  }, /Duplicate campaign chapter ID/);

  // Duplicate objective ID rejection
  const dupObjectiveChapter: CampaignChapterDefinition = {
    ...CAMPAIGN_20_CHAPTERS[1],
    mainObjectives: [
      {
        ...CAMPAIGN_20_CHAPTERS[1].mainObjectives[0],
        id: CAMPAIGN_20_CHAPTERS[0].mainObjectives[0].id,
      },
    ],
  };
  assert.throws(() => {
    new CampaignRegistry({
      acts: CAMPAIGN_ACTS,
      chapters: [CAMPAIGN_20_CHAPTERS[0], dupObjectiveChapter],
      evidence: CAMPAIGN_EVIDENCE_DEFINITIONS,
    });
  }, /Duplicate campaign objective ID/);
});

test('CampaignProgressionGraph: rejects circular dependencies, unreachable chapters, missing refs, and optional blockers', () => {
  // Build 2-chapter synthetic graph with circular dependency + optional blocker + bad ref
  const ch1Broken: CampaignChapterDefinition = {
    ...CAMPAIGN_20_CHAPTERS[0],
    nextChapterIds: ['ch02_awakening'],
    unlockCondition: {
      requiredChapterIds: ['ch02_awakening'], // Cycle: ch01 -> ch02 -> ch01
      description: 'Cycle',
    },
    completionCondition: {
      ...CAMPAIGN_20_CHAPTERS[0].completionCondition,
      requiredEvidenceIds: ['nonexistent_evidence'],
    },
    codexEntryIds: ['missing_codex_id'],
  };
  const ch2Broken: CampaignChapterDefinition = {
    ...CAMPAIGN_20_CHAPTERS[1],
    nextChapterIds: [],
    optionalEvidenceIds: ['ev_crash_blackbox'],
    completionCondition: {
      ...CAMPAIGN_20_CHAPTERS[1].completionCondition,
      requiredEvidenceIds: ['ev_crash_blackbox'], // Optional evidence used as blocker
    },
  };
  const ch3Unreachable: CampaignChapterDefinition = {
    ...CAMPAIGN_20_CHAPTERS[2],
    unlockCondition: {
      requiredChapterIds: ['ch04_the_silent_signal'], // Missing predecessor in subset
      description: 'Unreachable',
    },
    mainObjectives: [], // Empty main objectives
  };

  const brokenRegistry = new CampaignRegistry({
    acts: CAMPAIGN_ACTS,
    chapters: [ch1Broken, ch2Broken, ch3Unreachable],
    evidence: CAMPAIGN_EVIDENCE_DEFINITIONS,
  });

  const graph = new CampaignProgressionGraph(brokenRegistry);
  const res = graph.validate({
    expectedChapterCount: 3,
    validCodexIds: new Set(INITIAL_STORY_CODEX_ENTRIES.map((e) => e.id)),
    validLandmarkIds: new Set(createCanonicalNova7Landmarks().map((l) => l.id)),
  });

  assert.equal(res.valid, false);
  const codes = new Set(res.issues.map((i) => i.code));
  assert.ok(codes.has('CIRCULAR_DEPENDENCY'));
  assert.ok(codes.has('MISSING_EVIDENCE_REFERENCE'));
  assert.ok(codes.has('MISSING_CODEX_REFERENCE'));
  assert.ok(codes.has('OPTIONAL_BLOCKS_PROGRESSION'));
  assert.ok(codes.has('EMPTY_MAIN_OBJECTIVES'));
  assert.ok(codes.has('MISSING_CHAPTER_REFERENCE'));
  assert.ok(codes.has('UNREACHABLE_CHAPTER'));
});

// ============================================================================
// 2. OBJECTIVE LIFECYCLE & CHAPTER PROGRESSION (EVENT-DRIVEN ONLY)
// ============================================================================

test('CampaignManager: event-driven objective lifecycle, duplicate prevention, optional non-blocking, and FAILED states', () => {
  const manager = new CampaignManager();
  assert.equal(manager.getCurrentChapter().id, 'ch01_the_last_descent');
  assert.equal(manager.getChapterState('ch01_the_last_descent'), 'ACTIVE');
  assert.equal(manager.getChapterState('ch02_awakening'), 'LOCKED');

  // Opening a modal or recording an unrelated locked-chapter event must NOT advance Ch 01 or unlock Ch 07
  const lockedEventRes = manager.recordEvent({
    trigger: 'crystal_fields_discovered',
    landmarkId: 'crystal_fields',
  });
  assert.equal(lockedEventRes.completedObjectiveIds.length, 0);
  assert.equal(manager.getChapterState('ch07_the_crystal_fields'), 'LOCKED');

  // Complete Ch 01 main objectives strictly via gameplay triggers
  const firstStep = manager.recordEvent({ trigger: 'cinematic_completed' });
  assert.ok(firstStep.completedObjectiveIds.includes('c01_obj_survive_descent'));
  assert.equal(manager.getCurrentChapter().id, 'ch01_the_last_descent');

  // Re-emitting duplicate trigger does NOT double-complete
  const dupStep = manager.recordEvent({ trigger: 'cinematic_completed' });
  assert.equal(dupStep.completedObjectiveIds.length, 0);

  // Completing second main objective transitions Ch 01 -> Ch 02 (without touching optional discovery!)
  const secondStep = manager.recordEvent({ trigger: 'movement_verified' });
  assert.ok(secondStep.completedObjectiveIds.includes('c01_obj_survey_crash_site'));
  assert.ok(secondStep.completedChapterIds.includes('ch01_the_last_descent'));
  assert.equal(manager.getChapterState('ch01_the_last_descent'), 'COMPLETED');
  assert.equal(manager.getCurrentChapter().id, 'ch02_awakening');
  assert.equal(manager.getChapterState('ch02_awakening'), 'ACTIVE');

  // Optional Ch 01 discovery remained non-blocking
  const optRuntime = manager.objectives.getRuntime('c01_opt_scan_basin_fauna');
  assert.ok(optRuntime && optRuntime.state !== 'COMPLETED');

  // Reject unknown objective IDs cleanly
  const unknownRes = manager.objectives.completeObjectiveFromSystem('does_not_exist');
  assert.equal(unknownRes.ok, false);
  assert.equal(unknownRes.alreadyCompleted, false);

  // Supports FAILED objective state cleanly without breaking controller
  const failed = manager.objectives.failObjective('c02_opt_inspect_hull_early');
  assert.equal(failed, true);
  assert.equal(manager.objectives.getRuntime('c02_opt_inspect_hull_early')?.state, 'FAILED');
});

// ============================================================================
// 3. EVIDENCE SYSTEM CONTRACTS & STAGE N3 HONESTY
// ============================================================================

test('EvidenceContracts & Manager: enforces 6 categories, explicit Stage N3 deferral, and valid state transitions', () => {
  const categories = new Set(CAMPAIGN_EVIDENCE_DEFINITIONS.map((e) => e.category));
  assert.deepEqual(
    categories,
    new Set(['signal', 'expedition', 'research', 'environmental', 'biological', 'navigation'])
  );

  // In Stage N3, all 15 evidence dossiers are fully implemented
  const implementedIds = CAMPAIGN_EVIDENCE_DEFINITIONS.filter(
    (e) => e.contentStatus === 'implemented'
  ).map((e) => e.id);
  assert.equal(implementedIds.length, 15);
  assert.ok(implementedIds.includes('ev_crystal_em_response'));
  assert.ok(implementedIds.includes('ev_ancient_bio_link'));

  const manager = new CampaignManager();
  assert.equal(manager.getEvidenceState('ev_crash_blackbox'), 'UNDISCOVERED');

  // Invalid jump UNDISCOVERED -> CONNECTED is rejected
  assert.equal(manager.advanceEvidenceState('ev_crash_blackbox', 'CONNECTED'), false);
  // Unknown evidence ID is rejected
  assert.equal(manager.advanceEvidenceState('ev_invalid', 'RECOVERED'), false);

  // Valid pipeline: UNDISCOVERED -> RECOVERED -> ANALYZED -> CONNECTED
  assert.equal(manager.advanceEvidenceState('ev_crash_blackbox', 'RECOVERED'), true);
  assert.equal(manager.getEvidenceState('ev_crash_blackbox'), 'RECOVERED');
  assert.equal(manager.advanceEvidenceState('ev_crash_blackbox', 'ANALYZED'), true);
  assert.equal(manager.advanceEvidenceState('ev_crash_blackbox', 'CONNECTED'), true);
  assert.equal(manager.getEvidenceState('ev_crash_blackbox'), 'CONNECTED');

  // Already connected cannot regress
  assert.equal(manager.advanceEvidenceState('ev_crash_blackbox', 'ANALYZED'), false);
});

// ============================================================================
// 4. BACKWARD-COMPATIBLE SAVEGAMEV8 MIGRATION & ROUND-TRIP PERSISTENCE
// ============================================================================

test('Legacy SaveGameV8 Mapping: preserves Chapters 1-5 progress conservatively without false Ch 07-09 or Ch 14 completion', () => {
  // Case A: Fresh default legacy save (no campaign20 field) -> Ch 01 ACTIVE, 0 completed
  const defaultManager = new CampaignManager();
  defaultManager.restoreState(undefined, {
    story: createDefaultStoryState(),
    outpost: createDefaultOutpostState(),
    underground: createDefaultUndergroundState(),
    launchPrep: createDefaultLaunchPrepState(),
    spaceflight: createDefaultSpaceflightState(),
    creatures: createDefaultCreatureState(),
  });
  assert.equal(defaultManager.getCurrentChapter().id, 'ch01_the_last_descent');
  assert.equal(defaultManager.getHudState().completedChapterCount, 0);

  // Case B: Mid-Ch 3 legacy save (Ch 1 + Ch 2 completed, in Sub-Glacial Complex without Ancient encounter)
  const midStory = createDefaultStoryState();
  midStory.cinematicCompleted = true;
  midStory.currentChapterId = 'ch3_beneath_the_ice';
  midStory.chapterCompletedIds = ['ch1_alone_on_nova7', 'ch2_silent_outpost'];
  midStory.completedMissionIds = [
    'ch1_m1_diagnostics',
    'ch1_m2_resources',
    'ch1_m3_fabrication',
    'ch1_m4_shelter',
    'ch2_m1_follow_signal',
    'ch2_m2_dark_station',
    'ch2_m3_restore_power',
    'ch2_m4_research_log',
    'ch2_m5_comms_array',
    'ch3_m1_sealed_door',
    'ch3_m2_descent_into_darkness',
  ];
  midStory.metrics.suitDiagnosticCompleted = true;
  midStory.metrics.outpostDiscovered = true;
  midStory.metrics.outpostEntered = true;
  midStory.metrics.commsArrayActivated = true;
  midStory.metrics.sectorBUnlocked = true;
  midStory.metrics.drillGalleryEntered = true;
  midStory.metrics.complexAccessActivated = true;

  const outpost = createDefaultOutpostState();
  outpost.discovered = true;
  outpost.enteredStation = true;
  outpost.auxiliaryPowerRestored = true;
  outpost.commsArrayRepaired = true;
  outpost.commsArrayActivated = true;
  outpost.sectorBUnlocked = true;

  const underground = createDefaultUndergroundState();
  underground.drillGalleryEntered = true;
  underground.complexAccessActivated = true;
  underground.labPowerRestored = true;

  const midManager = new CampaignManager();
  midManager.restoreState(undefined, {
    story: midStory,
    outpost,
    underground,
    launchPrep: createDefaultLaunchPrepState(),
    spaceflight: createDefaultSpaceflightState(),
    creatures: createDefaultCreatureState(),
  });

  // Act I (Ch 01-05) completed, Ch 06 completed via comms array activation; Ch 07-09 NOT falsely completed!
  assert.equal(midManager.getChapterState('ch01_the_last_descent'), 'COMPLETED');
  assert.equal(midManager.getChapterState('ch05_outpost_04'), 'COMPLETED');
  assert.equal(midManager.getChapterState('ch06_dead_frequency'), 'COMPLETED');
  assert.notEqual(
    midManager.getChapterState('ch07_the_crystal_fields'),
    'COMPLETED',
    'Ch 07 must not be marked COMPLETED when crystal fields were not discovered'
  );
  assert.notEqual(
    midManager.getChapterState('ch14_the_ancient'),
    'COMPLETED',
    'Ch 14 must not be marked COMPLETED without Ancient encounter'
  );
  // Ch 11/12 active progression preserved without sending player back to Ch 01
  assert.equal(midManager.getChapterState('ch11_the_frozen_gate'), 'COMPLETED');
  assert.equal(midManager.getChapterState('ch12_the_subglacial_facility'), 'ACTIVE');

  // Case C: Legacy Ch 4 & Ch 5 completed save maps through Act IV cleanly
  const ch5Story = createDefaultStoryState();
  ch5Story.cinematicCompleted = true;
  ch5Story.currentChapterId = 'ch5_long_way_home';
  ch5Story.chapterCompletedIds = [
    'ch1_alone_on_nova7',
    'ch2_silent_outpost',
    'ch3_beneath_the_ice',
    'ch4_last_hope',
    'ch5_long_way_home',
  ];
  const launchPrep = createDefaultLaunchPrepState();
  launchPrep.navArchiveDecoded = true;
  launchPrep.propulsionTested = true;
  launchPrep.fuelCellsLoaded = 2;
  launchPrep.orbitalTrajectoryTransmitted = true;
  launchPrep.finaleSequenceCompleted = true;
  const spaceflight = createDefaultSpaceflightState();
  spaceflight.launchSequenceCompleted = true;
  spaceflight.observationWindowVisited = true;
  spaceflight.commsConsoleInspected = true;
  spaceflight.signalSourceIsolated = true;
  spaceflight.navigationConflictDiagnosed = true;
  spaceflight.courseCorrectionCompleted = true;
  spaceflight.earthApproachConfirmed = true;
  spaceflight.earthCommsEstablished = true;
  spaceflight.earthArrivalCompleted = true;
  spaceflight.campaignCompleted = true;

  const ch5Manager = new CampaignManager();
  ch5Manager.restoreState(undefined, {
    story: ch5Story,
    outpost,
    underground,
    launchPrep,
    spaceflight,
    creatures: createDefaultCreatureState(),
  });
  assert.equal(ch5Manager.getChapterState('ch16_a_ship_rebuilt'), 'COMPLETED');
  assert.equal(ch5Manager.getChapterState('ch17_beyond_the_ice'), 'COMPLETED');
  assert.equal(ch5Manager.getChapterState('ch18_the_signals_origin'), 'COMPLETED');
  assert.equal(ch5Manager.getChapterState('ch19_the_final_coordinates'), 'COMPLETED');
  assert.equal(ch5Manager.getChapterState('ch20_the_long_way_home'), 'COMPLETED');
  assert.notEqual(ch5Manager.getChapterState('ch14_the_ancient'), 'COMPLETED');
});

test('SaveGameV8 Round-Trip: validates optional campaign20 payload, preserves introSeenChapterIds, and prevents replay spam', () => {
  const storyManager = new StoryManager();
  storyManager.markCinematicCompletedAndBeginChapter1(true);
  storyManager.dismissChapterIntro();
  storyManager.completeSuitDiagnostics();
  storyManager.recordMovement(4, true);

  const campaign = new CampaignManager();
  campaign.syncFromLegacySystems({
    story: storyManager.exportState(),
    outpost: createDefaultOutpostState(),
    underground: createDefaultUndergroundState(),
    launchPrep: createDefaultLaunchPrepState(),
    spaceflight: createDefaultSpaceflightState(),
    creatures: createDefaultCreatureState(),
  });
  assert.equal(campaign.getCurrentChapter().id, 'ch02_awakening');
  assert.equal(campaign.transitions.hasSeenIntro('ch02_awakening'), true);

  const exportedStory = storyManager.exportState();
  exportedStory.campaign20 = campaign.exportState();

  const savePayload = buildValidSaveV8WithCampaign(exportedStory);
  const validation = validateSaveGameV8(savePayload);
  assert.equal(
    validation.valid,
    true,
    `Expected SaveGameV8 with campaign20 to validate: ${validation.errors.join(', ')}`
  );
  assert.equal(isValidSaveGameV8(savePayload), true);

  // Restore into a fresh CampaignManager via JSON round-trip
  const clonedStory = JSON.parse(JSON.stringify(savePayload.story));
  let codexCallbacksOnRestore = 0;
  const restored = new CampaignManager({
    callbacks: {
      onCodexUnlock: () => codexCallbacksOnRestore++,
    },
  });
  restored.restoreState(clonedStory.campaign20, {
    story: clonedStory,
  });

  assert.equal(restored.getCurrentChapter().id, 'ch02_awakening');
  assert.equal(restored.getChapterState('ch01_the_last_descent'), 'COMPLETED');
  assert.equal(restored.transitions.hasSeenIntro('ch02_awakening'), true);
  assert.equal(codexCallbacksOnRestore, 0, 'Restore must not re-fire intro/codex notifications');
});

// ============================================================================
// 5. ORI CONTEXT, CODEX & GAMESTATESTORE INTEGRATION
// ============================================================================

test('ORIContextManager, StoryCodex & GameStateStore: grounded spoiler-safe answers, codex summaries, and HUD snapshot sync', () => {
  const manager = new CampaignManager();
  manager.recordEvent({ trigger: 'cinematic_completed' });
  const oriContext = manager.buildOriCampaignContext();

  assert.equal(oriContext.currentActRoman, 'I');
  assert.equal(oriContext.currentChapterNumber, 1);
  assert.ok(oriContext.activeObjectiveTitle);

  const oriManager = new ORIContextManager();
  const reply = oriManager.answerPlayerQuery('What chapter and evidence do we have?', {
    mode: 'hybrid',
    playerPos: { x: 0, y: 6, z: 0 },
    isUnderground: false,
    chapterId: oriContext.currentChapterId,
    chapterTitle: oriContext.currentChapterTitle,
    activeObjectiveId: oriContext.activeObjectiveId,
    activeObjectiveTitle: oriContext.activeObjectiveTitle,
    oxygenPercent: 100,
    healthPercent: 100,
    inSafeZone: true,
    suitDiagnosticCompleted: false,
    outpostPowerRestored: false,
    commsRepaired: false,
    signalReading: {
      detected: true,
      sourceId: 'outpost_beacon',
      sourceLabel: 'Weak Signal Pulse (142.8 MHz)',
      frequencyMhz: 142.8,
      intensity: 0.2,
      stability: 0.6,
      interference: 0.1,
      directionalCue: 'ahead',
      compassSector: 'N',
      rangeBand: 'distant',
      alreadyRecorded: false,
      canRecordNow: false,
    },
    activeGuidance: null,
    visibleLandmarks: [],
    allLandmarks: [],
    recordedSignalCount: 0,
    surveyedSectorCount: 2,
    nowSec: 10,
    campaignContext: oriContext,
  });
  assert.match(reply, /Act I/);
  assert.match(reply, /Chapter 1 of 20/);
  assert.doesNotMatch(reply, /The Ancient/); // Must NOT spoil locked late-game chapters

  // StoryCodex chapter unlock & summary helpers
  const codexState = createDefaultStoryCodexState();
  const unlocked = unlockCodexEntry(codexState, 'codex_crystal_network', {
    chapterId: 'ch07_the_crystal_fields',
    chapterTitle: 'The Crystal Fields',
    reason: 'Discovered eastern resonance basin',
  });
  assert.equal(unlocked, true);
  assert.ok(codexState.unlockedCodexIds.includes('codex_crystal_network'));
  assert.equal(
    codexState.entryContexts?.codex_crystal_network?.chapterTitle,
    'The Crystal Fields'
  );

  const summaryAdded = registerCodexChapterSummary(codexState, {
    chapterId: 'ch01_the_last_descent',
    chapterNumber: 1,
    title: 'The Last Descent',
    endingSummary: 'Survived crash and brought ORI online.',
  });
  assert.equal(summaryAdded, true);
  assert.equal(
    registerCodexChapterSummary(codexState, {
      chapterId: 'ch01_the_last_descent',
      chapterNumber: 1,
      title: 'The Last Descent',
      endingSummary: 'Survived crash and brought ORI online.',
    }),
    false
  );

  // GameStateStore publishes campaign snapshot and deduplicates identical snapshots
  const store = new GameStateStore();
  let notifications = 0;
  store.subscribe(() => notifications++);
  const hudState = manager.getHudState();
  store.setCampaignState(hudState);
  store.setCampaignState(manager.getHudState());
  assert.equal(notifications, 1);
  assert.equal(store.getSnapshot().campaign.totalChapterCount, 20);
});
