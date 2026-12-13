/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from 'node:assert/strict';
import test from 'node:test';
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
import { INITIAL_STORY_CODEX_ENTRIES } from '../../gameplay/story/StoryCodex';
import { createDefaultUndergroundState } from '../../gameplay/underground/UndergroundTypes';
import { ORIContextManager } from '../../navigation/ORIContextManager';
import {
  CAMPAIGN_EVIDENCE_DEFINITIONS,
  CampaignManager,
  type CampaignEventTrigger,
} from '../campaign';
import {
  CURATED_CONNECTION_RULES,
  CURATED_DEDUCTION_DEFINITIONS,
  EVIDENCE_DOSSIER_DEFINITIONS,
  MysteryBoardManager,
  validateEvidenceRegistryIntegrity,
} from './index';

function buildBaseSaveV8(story = createDefaultStoryState()) {
  const migration = migrateSavePayload({
    schemaVersion: 7,
    metadata: {
      saveId: 'test-n3-save',
      slotId: 'primary-world',
      schemaVersion: 7,
      gameVersion: '1.0.0',
      seed: 91827,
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

const TRIGGERS_TO_CH08: readonly CampaignEventTrigger[] = [
  'cinematic_completed',
  'movement_verified',
  'suit_diagnostic_completed',
  'safe_zone_cycle_completed',
  'resources_gathered',
  'item_crafted',
  'shelter_built',
  'spacecraft_inspected',
  'signal_142_detected',
  'outpost_discovered',
  'outpost_entered',
  'outpost_power_restored',
  'outpost_logs_recovered',
  'comms_array_repaired',
  'comms_array_activated',
  'crystal_fields_discovered',
  'crystal_formation_scanned',
  'research_lab_discovered',
];

const TRIGGERS_CH08_TO_CH10: readonly CampaignEventTrigger[] = [
  'helios_records_connected',
  'frozen_caves_discovered',
  'echo_stalker_observed',
];

const TRIGGERS_CH10_TO_CH20: readonly CampaignEventTrigger[] = [
  'frozen_valley_surveyed',
  'sector_b_unlocked',
  'drill_gallery_entered',
  'complex_access_activated',
  'lab_power_restored',
  'underground_logs_archived',
  'nav_component_recovered',
  'signal_receiver_repaired',
  'deep_frequency_analyzed',
  'lost_nav_core_recovered',
  'ancient_encountered',
  'nav_archive_decoded',
  'propulsion_tested',
  'fuel_cells_loaded',
  'orbital_comms_synced',
  'prelaunch_finale_armed',
  'launch_ascent_completed',
  'deep_space_systems_checked',
  'orbital_signal_isolated',
  'course_correction_completed',
  'earth_approach_confirmed',
  'earth_comms_established',
  'earth_return_completed',
];

test('EvidenceRegistry & EvidenceContracts: all 15 dossiers implemented, valid codex refs, zero broken rules', () => {
  assert.equal(CAMPAIGN_EVIDENCE_DEFINITIONS.length, 15);
  assert.equal(EVIDENCE_DOSSIER_DEFINITIONS.length, 15);
  assert.equal(CURATED_CONNECTION_RULES.length, 18);
  assert.equal(CURATED_DEDUCTION_DEFINITIONS.length, 6);

  for (const def of CAMPAIGN_EVIDENCE_DEFINITIONS) {
    assert.equal(
      def.contentStatus,
      'implemented',
      `Expected evidence ${def.id} to be implemented in Stage N3`
    );
  }

  const validCodexIds = new Set(INITIAL_STORY_CODEX_ENTRIES.map((e) => e.id));
  const check = validateEvidenceRegistryIntegrity({ validCodexIds });
  assert.equal(
    check.valid,
    true,
    `Registry integrity failed: ${check.issues.map((i) => i.message).join('; ')}`
  );
});

test('Redaction & Privacy: undiscovered nodes never expose telemetry, findings, or conclusions in HUD or ORI', () => {
  const manager = new MysteryBoardManager();
  const hud = manager.getHudState();

  assert.equal(hud.stats.recoveredCount, 0);
  assert.equal(hud.nodes.length, 15);

  for (const node of hud.nodes) {
    assert.equal(node.status, 'UNDISCOVERED');
    const canonical = CAMPAIGN_EVIDENCE_DEFINITIONS.find((e) => e.id === node.id)!;
    assert.notEqual(node.displayTitle, canonical.title);
    assert.deepEqual(node.rawTelemetry, []);
    assert.equal(node.scientificAnalysis, null);
    assert.deepEqual(node.keyFindings, []);
    assert.equal(node.narrativeImplications, null);
    assert.deepEqual(node.recommendedTargets, []);
  }

  const ori = new ORIContextManager();
  const reply = ori.answerPlayerQuery('What is inside the Mystery Board ancient bio link?', {
    mode: 'hybrid',
    playerPos: { x: 0, y: 16, z: 0 },
    isUnderground: false,
    chapterId: 'ch01_the_last_descent',
    chapterTitle: 'The Last Descent',
    activeObjectiveId: 'c01_obj_survive_descent',
    activeObjectiveTitle: 'Survive Descent',
    oxygenPercent: 100,
    healthPercent: 100,
    inSafeZone: true,
    suitDiagnosticCompleted: false,
    outpostPowerRestored: false,
    commsRepaired: false,
    signalReading: {
      detected: false,
      sourceId: null,
      sourceLabel: null,
      frequencyMhz: 142.8,
      intensity: 0,
      stability: 0,
      interference: 0,
      directionalCue: 'none',
      compassSector: null,
      rangeBand: 'none',
      alreadyRecorded: false,
      canRecordNow: false,
    },
    activeGuidance: null,
    visibleLandmarks: [],
    allLandmarks: [],
    recordedSignalCount: 0,
    surveyedSectorCount: 0,
    nowSec: 5,
    campaignContext: {
      ...new CampaignManager().buildOriCampaignContext(),
      investigation: manager.buildOriInvestigationSummary(),
    },
  });
  assert.equal(reply.includes('Aethelgardia'), false);
  assert.equal(reply.includes('Partition B'), false);
});

test('EvidenceAnalysisEngine: RECOVERED -> ANALYZED transition, wrong protocol rejection, duplicate prevention', () => {
  const manager = new MysteryBoardManager();
  const campaign = new CampaignManager({
    callbacks: {
      onEvidenceDiscovered: (evId, chId) => {
        manager.handleCampaignEvidenceDiscovered(evId, chId);
      },
    },
  });

  // Initially undiscovered -> reject analysis
  const badUndiscovered = manager.performAnalysis(
    'ev_crash_blackbox',
    'ASTROGATION_DECODE',
    campaign
  );
  assert.equal(badUndiscovered.ok, false);

  // Complete Ch 01 and run suit diagnostics in Ch 02 to recover ev_crash_blackbox
  campaign.recordEvent({ trigger: 'cinematic_completed' });
  campaign.recordEvent({ trigger: 'movement_verified' });
  campaign.recordEvent({ trigger: 'suit_diagnostic_completed' });
  assert.equal(manager.getNodeStatus('ev_crash_blackbox'), 'RECOVERED');

  // Inspect HUD: rawTelemetry visible in RECOVERED, scientificAnalysis still locked
  const recoveredNode = manager
    .getHudState()
    .nodes.find((n) => n.id === 'ev_crash_blackbox')!;
  assert.ok(recoveredNode.rawTelemetry.length > 0);
  assert.equal(recoveredNode.scientificAnalysis, null);
  assert.equal(recoveredNode.canAnalyze, true);

  // Reject wrong analysis protocol
  const wrongAction = manager.performAnalysis(
    'ev_crash_blackbox',
    'ACOUSTIC_SWEEP',
    campaign
  );
  assert.equal(wrongAction.ok, false);

  // Perform valid analysis
  const okAnalysis = manager.performAnalysis(
    'ev_crash_blackbox',
    'ASTROGATION_DECODE',
    campaign
  );
  assert.equal(okAnalysis.ok, true);
  assert.equal(manager.getNodeStatus('ev_crash_blackbox'), 'ANALYZED');
  assert.equal(campaign.getEvidenceState('ev_crash_blackbox'), 'ANALYZED');

  // Duplicate analysis rejected
  const dupAnalysis = manager.performAnalysis(
    'ev_crash_blackbox',
    'ASTROGATION_DECODE',
    campaign
  );
  assert.equal(dupAnalysis.ok, false);

  const analyzedNode = manager
    .getHudState()
    .nodes.find((n) => n.id === 'ev_crash_blackbox')!;
  assert.ok(analyzedNode.scientificAnalysis);
  assert.ok(analyzedNode.keyFindings.length >= 2);
});

test('EvidenceConnectionManager & DeductionEngine: explicit linking, rejection of invalid links, Ch 08 Helios objective & Codex', () => {
  const unlockedCodex: string[] = [];
  const manager = new MysteryBoardManager({
    onCodexUnlock: (id) => {
      unlockedCodex.push(id);
    },
  });
  const campaign = new CampaignManager({
    callbacks: {
      onEvidenceDiscovered: (evId, chId) => {
        manager.handleCampaignEvidenceDiscovered(evId, chId);
      },
    },
  });

  for (const trig of TRIGGERS_TO_CH08) {
    campaign.recordEvent({ trigger: trig });
  }
  assert.equal(campaign.getCurrentChapter().id, 'ch08_helios_four');

  // Cannot formulate ded_helios_programme_mandate before analyzing both required records
  const earlyDed = manager.formulateDeduction('ded_helios_programme_mandate', campaign);
  assert.equal(earlyDed.ok, false);

  // Analyze ev_outpost_helios_logs and ev_crystal_em_response
  assert.equal(
    manager.performAnalysis('ev_outpost_helios_logs', 'LOG_CROSS_REFERENCE', campaign).ok,
    true
  );
  assert.equal(
    manager.performAnalysis('ev_crystal_em_response', 'LAB_SCAN', campaign).ok,
    true
  );

  // Reject invalid / unrelated pair connection
  const invalidPair = manager.attemptConnection(
    'ev_crash_blackbox',
    'ev_ancient_bio_link',
    'SUPPORTS',
    campaign
  );
  assert.equal(invalidPair.ok, false);

  // Reject self-connection
  const selfConn = manager.attemptConnection(
    'ev_outpost_helios_logs',
    'ev_outpost_helios_logs',
    'SUPPORTS',
    campaign
  );
  assert.equal(selfConn.ok, false);

  // Reject wrong relation label on valid pair (`ev_outpost_helios_logs` <-> `ev_crystal_em_response`)
  const badRelation = manager.attemptConnection(
    'ev_outpost_helios_logs',
    'ev_crystal_em_response',
    'CONTRADICTS',
    campaign
  );
  assert.equal(badRelation.ok, false);

  // Check rule between `ev_outpost_helios_logs` and `ev_outpost_relay_burst` or `ev_crystal_em_response`
  // Analyze ev_outpost_relay_burst and link ev_outpost_relay_burst <-> ev_crystal_em_response
  assert.equal(
    manager.performAnalysis('ev_outpost_relay_burst', 'SIGNAL_ANALYSIS', campaign).ok,
    true
  );
  const goodConn = manager.attemptConnection(
    'ev_outpost_relay_burst',
    'ev_crystal_em_response',
    'LINKS_SIGNAL',
    campaign
  );
  assert.equal(goodConn.ok, true);
  assert.equal(manager.getNodeStatus('ev_outpost_relay_burst'), 'CONNECTED');
  assert.equal(manager.getNodeStatus('ev_crystal_em_response'), 'CONNECTED');
  assert.equal(manager.getEdgeCount(), 1);

  // Duplicate link rejected
  const dupConn = manager.attemptConnection(
    'ev_crystal_em_response',
    'ev_outpost_relay_burst',
    'LINKS_SIGNAL',
    campaign
  );
  assert.equal(dupConn.ok, false);

  // Deduction DED-03 is now ready and must be explicitly formulated by player
  const preDedHud = manager.getHudState();
  const heliosDedView = preDedHud.deductions.find(
    (d) => d.id === 'ded_helios_programme_mandate'
  )!;
  assert.equal(heliosDedView.status, 'READY');

  const okDed = manager.formulateDeduction('ded_helios_programme_mandate', campaign);
  assert.equal(okDed.ok, true);
  assert.ok(unlockedCodex.includes('codex_vance'));
  // Formulating DED-03 triggers `helios_records_connected`, completing Ch 08 & unlocking ev_helios_programme_dossier
  assert.equal(campaign.getChapterState('ch08_helios_four'), 'COMPLETED');
  assert.equal(manager.getNodeStatus('ev_helios_programme_dossier'), 'RECOVERED');

  // Codex cross-reference query returns verified deduction conclusion
  const codexInsights = manager.getConnectedCodexInsights('codex_vance');
  assert.ok(codexInsights.deductionConclusions.length >= 1);
});

test('Multi-step Frozen Valley triangulation prevents instant proximity skip and drives Ch 10 completion', () => {
  const manager = new MysteryBoardManager();
  const campaign = new CampaignManager({
    callbacks: {
      onEvidenceDiscovered: (evId, chId) => {
        manager.handleCampaignEvidenceDiscovered(evId, chId);
      },
    },
  });

  for (const t of [...TRIGGERS_TO_CH08, ...TRIGGERS_CH08_TO_CH10]) {
    campaign.recordEvent({ trigger: t });
  }
  assert.equal(campaign.getCurrentChapter().id, 'ch10_the_frozen_valley');

  // Trying Step 3 before Steps 1 & 2 must fail
  assert.equal(
    manager.completeFrozenValleyStep3Triangulation(campaign, 'field_scan').ok,
    false
  );

  // Step 1: Cavern or Relay scan
  assert.equal(manager.recordFrozenValleyStep1CavernOrRelay('Cavern Sweep'), true);
  // Trying Step 3 before reaching Northern Escarpment must fail
  assert.equal(
    manager.completeFrozenValleyStep3Triangulation(campaign, 'field_scan').ok,
    false
  );

  // Step 2: Reaching Northern Escarpment must NOT immediately finish Ch 10
  assert.equal(manager.recordFrozenValleyStep2Escarpment(), true);
  assert.notEqual(campaign.getChapterState('ch10_the_frozen_valley'), 'COMPLETED');
  assert.equal(manager.getNodeStatus('ev_frozen_valley_survey'), 'UNDISCOVERED');

  // Step 3: Field triangulation scan fires `frozen_valley_surveyed` and recovers ev_frozen_valley_survey
  const step3 = manager.completeFrozenValleyStep3Triangulation(
    campaign,
    'field_scan'
  );
  assert.equal(step3.ok, true);
  assert.equal(manager.getNodeStatus('ev_frozen_valley_survey'), 'RECOVERED');

  // Sector-B unlock finishes Ch 10
  campaign.recordEvent({ trigger: 'sector_b_unlocked' });
  assert.equal(campaign.getChapterState('ch10_the_frozen_valley'), 'COMPLETED');
});

test('Optional Ancient Bio Link analysis & Symbiotic Ecology deduction never block Ch 14-20 completion when omitted', () => {
  const manager = new MysteryBoardManager();
  const campaign = new CampaignManager({
    callbacks: {
      onEvidenceDiscovered: (evId, chId) => {
        manager.handleCampaignEvidenceDiscovered(evId, chId);
      },
    },
  });

  for (const t of [
    ...TRIGGERS_TO_CH08,
    ...TRIGGERS_CH08_TO_CH10,
    ...TRIGGERS_CH10_TO_CH20,
  ]) {
    campaign.recordEvent({ trigger: t });
  }

  assert.equal(campaign.getChapterState('ch20_the_long_way_home'), 'COMPLETED');
  // Player never analyzed ev_ancient_bio_link or formulated optional ded_symbiotic_ecology
  assert.notEqual(manager.getNodeStatus('ev_ancient_bio_link'), 'ANALYZED');
  assert.equal(
    manager.getFormulatedDeductionIds().includes('ded_symbiotic_ecology'),
    false
  );
});

test('SaveGameV8 serialization, SaveValidator integrity, negative corruption checks, and legacy pre-N3 hydration', () => {
  const manager = new MysteryBoardManager();
  const campaign = new CampaignManager({
    callbacks: {
      onEvidenceDiscovered: (evId, chId) => {
        manager.handleCampaignEvidenceDiscovered(evId, chId);
      },
    },
  });

  campaign.recordEvent({ trigger: 'cinematic_completed' });
  campaign.recordEvent({ trigger: 'movement_verified' });
  campaign.recordEvent({ trigger: 'suit_diagnostic_completed' });
  assert.equal(
    manager.performAnalysis('ev_crash_blackbox', 'ASTROGATION_DECODE', campaign).ok,
    true
  );
  manager.moveNode('ev_crash_blackbox', 33.5, 44.2);
  manager.togglePinEvidence('ev_crash_blackbox');

  const story = createDefaultStoryState();
  story.campaign20 = campaign.exportState();
  story.mysteryBoard = manager.exportState();

  const save = buildBaseSaveV8(story);
  const validRes = validateSaveGameV8(save);
  assert.equal(
    validRes.valid,
    true,
    `Expected SaveGameV8 with mysteryBoard to validate: ${validRes.errors.join(', ')}`
  );
  assert.equal(isValidSaveGameV8(save), true);

  // Restore into fresh MysteryBoardManager & verify exact parity
  const restoredCampaign = new CampaignManager();
  restoredCampaign.restoreState(save.story.campaign20);
  const restoredBoard = new MysteryBoardManager();
  restoredBoard.restoreState(save.story.mysteryBoard, restoredCampaign);

  assert.equal(restoredBoard.getNodeStatus('ev_crash_blackbox'), 'ANALYZED');
  const crashNode = restoredBoard
    .getHudState()
    .nodes.find((n) => n.id === 'ev_crash_blackbox')!;
  assert.equal(crashNode.pinned, true);
  assert.equal(crashNode.position.x, 33.5);
  assert.equal(crashNode.position.y, 44.2);

  // Negative validator test: unknown evidence id in edge
  const corrupted = structuredClone(save);
  corrupted.story.mysteryBoard!.edges.push({
    id: 'bad_edge',
    fromId: 'unknown_ev_x',
    toId: 'ev_crash_blackbox',
    relationType: 'SUPPORTS',
    explanation: 'bad',
    connectedAt: Date.now(),
    playerCreated: true,
  });
  const corruptedRes = validateSaveGameV8(corrupted);
  assert.ok(corruptedRes.errors.length > 0);
  assert.equal(corruptedRes.valid, false);
  assert.equal(isValidSaveGameV8(corrupted), false);

  // Legacy pre-N3 SaveGameV8 without `story.mysteryBoard` hydrates cleanly from campaign progress
  const legacyStory = createDefaultStoryState();
  legacyStory.campaign20 = campaign.exportState();
  const legacySave = buildBaseSaveV8(legacyStory);
  assert.equal(isValidSaveGameV8(legacySave), true);

  const legacyBoard = new MysteryBoardManager();
  legacyBoard.restoreState(legacySave.story.mysteryBoard, restoredCampaign);
  assert.equal(legacyBoard.getNodeStatus('ev_crash_blackbox'), 'ANALYZED');
});
