/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SerializedCreatureState } from '../../gameplay/creatures/CreatureTypes';
import type { SerializedLaunchPrepState } from '../../gameplay/launch/LaunchPrepTypes';
import type { SerializedOutpostState } from '../../gameplay/outpost/OutpostTypes';
import type { SerializedSpaceflightState } from '../../gameplay/spaceflight/SpaceflightTypes';
import type { SerializedStoryState } from '../../gameplay/story/StoryTypes';
import type { SerializedUndergroundState } from '../../gameplay/underground/UndergroundTypes';
import type {
  CampaignChapterId,
  CampaignChapterState,
  CampaignObjectiveState,
  EvidenceInvestigationState,
  SerializedCampaign20State,
} from './CampaignTypes';
import type { CampaignRegistry } from './CampaignRegistry';

export interface LegacyCampaignMappingInput {
  story: SerializedStoryState;
  outpost?: SerializedOutpostState;
  underground?: SerializedUndergroundState;
  launchPrep?: SerializedLaunchPrepState;
  spaceflight?: SerializedSpaceflightState;
  creatures?: SerializedCreatureState;
}

/**
 * Conservatively maps pre-Stage-N2 SaveGameV8 data (legacy 5-chapter missions + subsystem state)
 * into the 20-chapter campaign architecture without resetting existing player progress or falsely
 * completing unvisited Stage N2/N3 bridge chapters (e.g., Chapters 07-09 or Chapter 14).
 */
export function mapLegacySaveToCampaign20(
  input: LegacyCampaignMappingInput,
  registry: CampaignRegistry
): SerializedCampaign20State {
  const { story, outpost, underground, launchPrep, spaceflight, creatures } = input;
  const m = story.metrics;
  const doneMissions = new Set(story.completedMissionIds ?? []);
  const doneLegacyChapters = new Set(story.chapterCompletedIds ?? []);

  const objectiveStates: SerializedCampaign20State['objectiveStates'] = {};
  const evidenceStates: SerializedCampaign20State['evidenceStates'] = {};
  const storyFlags = new Set<string>();
  const recentDiscoveries: string[] = [];

  const markObjectiveDone = (id: string): void => {
    const def = registry.getObjective(id);
    if (!def) return;
    objectiveStates[id] = {
      state: 'COMPLETED',
      currentCount: Math.max(1, def.targetCount),
      completedAt: 1,
    };
  };

  const markEvidenceRecovered = (id: string, chapterId: CampaignChapterId): void => {
    if (!registry.getEvidence(id)) return;
    evidenceStates[id] = {
      state: 'RECOVERED',
      discoveredAt: 1,
      discoveredChapterId: chapterId,
    };
  };

  // --- Act I: Ch 01 - Ch 05 ---
  if (story.cinematicCompleted) {
    markObjectiveDone('c01_obj_survive_descent');
  }
  if (
    story.cinematicCompleted &&
    ((m.distanceMoved >= 2.5 && m.cameraRotated) || doneMissions.has('ch1_m1_diagnostics'))
  ) {
    markObjectiveDone('c01_obj_survey_crash_site');
  }

  if (m.suitDiagnosticCompleted) {
    markObjectiveDone('c02_obj_suit_diagnostics');
    markEvidenceRecovered('ev_crash_blackbox', 'ch02_awakening');
  }
  if (
    (m.leftSafeZone && m.returnedToSafeZone) ||
    doneMissions.has('ch1_m3_fabrication') ||
    doneLegacyChapters.has('ch1_alone_on_nova7')
  ) {
    markObjectiveDone('c02_obj_eva_safe_zone');
  }

  if (
    doneMissions.has('ch1_m2_resources') ||
    m.basaltCollected >= 1 ||
    m.blocksMined >= 1
  ) {
    markObjectiveDone('c03_obj_gather_minerals');
  }
  if (doneMissions.has('ch1_m3_fabrication') || m.itemsCrafted >= 1) {
    markObjectiveDone('c03_obj_craft_component');
  }
  if (doneMissions.has('ch1_m4_shelter') || m.baseStructuresBuilt >= 1) {
    markObjectiveDone('c03_obj_build_shelter');
  }
  if (doneMissions.has('ch1_m4_shelter') || m.spacecraftInspected) {
    markObjectiveDone('c03_obj_inspect_spacecraft');
    markEvidenceRecovered('ev_spacecraft_damage_report', 'ch03_no_way_home');
  }

  if (
    m.ch2SignalReceived ||
    m.planetaryMapOpened ||
    m.outpostDiscovered ||
    doneMissions.has('ch2_m1_follow_signal')
  ) {
    markObjectiveDone('c04_obj_isolate_signal');
    markEvidenceRecovered('ev_signal_142_initial', 'ch04_the_silent_signal');
  }
  if (m.outpostDiscovered || outpost?.discovered || doneMissions.has('ch2_m1_follow_signal')) {
    markObjectiveDone('c04_obj_locate_installation');
  }

  if (m.outpostEntered || outpost?.enteredStation || doneMissions.has('ch2_m2_dark_station')) {
    markObjectiveDone('c05_obj_enter_outpost');
  }
  if (
    m.auxiliaryPowerRestored ||
    outpost?.auxiliaryPowerRestored ||
    doneMissions.has('ch2_m3_restore_power')
  ) {
    markObjectiveDone('c05_obj_restore_aux_power');
  }
  if (
    m.researchLogsRecovered >= 3 ||
    (outpost?.recoveredLogIds.length ?? 0) >= 3 ||
    doneMissions.has('ch2_m4_research_log')
  ) {
    markObjectiveDone('c05_obj_recover_helios_logs');
    markEvidenceRecovered('ev_outpost_helios_logs', 'ch05_outpost_04');
  }
  if (outpost?.sealedPanelInspected) {
    storyFlags.add('outpost_sealed_panel_inspected');
    markObjectiveDone('c05_opt_inspect_sealed_sector_b');
  }

  // --- Act II: Ch 06 - Ch 10 ---
  if (
    m.commsArrayRepaired ||
    outpost?.commsArrayRepaired ||
    doneMissions.has('ch2_m5_comms_array')
  ) {
    markObjectiveDone('c06_obj_repair_comms_array');
  }
  if (
    m.commsArrayActivated ||
    outpost?.commsArrayActivated ||
    doneMissions.has('ch2_m5_comms_array') ||
    doneLegacyChapters.has('ch2_silent_outpost')
  ) {
    markObjectiveDone('c06_obj_activate_transmission');
    markEvidenceRecovered('ev_outpost_relay_burst', 'ch06_dead_frequency');
  }

  // Ch 07-09 and Ch 10 first objective: ONLY mark if explicit discoveries/scans exist in legacy save
  const discoveredLocs = new Set(story.discoveredLocations ?? []);
  if (discoveredLocs.has('crystal_fields')) {
    markObjectiveDone('c07_obj_reach_crystal_fields');
  }
  if (discoveredLocs.has('research_laboratory')) {
    markObjectiveDone('c08_obj_locate_research_lab');
  }
  if (discoveredLocs.has('frozen_cave_entrance')) {
    markObjectiveDone('c09_obj_enter_frozen_caves');
  }
  if (discoveredLocs.has('glacial_ridge_north')) {
    markObjectiveDone('c10_obj_survey_frozen_valley');
  }
  if (
    m.sectorBUnlocked ||
    outpost?.sectorBUnlocked ||
    doneMissions.has('ch3_m1_sealed_door')
  ) {
    markObjectiveDone('c10_obj_confirm_subglacial_entry');
  }

  // --- Act III: Ch 11 - Ch 15 ---
  if (m.drillGalleryEntered || underground?.drillGalleryEntered) {
    markObjectiveDone('c11_obj_descend_shaft');
  }
  if (
    m.complexAccessActivated ||
    underground?.complexAccessActivated ||
    doneMissions.has('ch3_m2_descent_into_darkness')
  ) {
    markObjectiveDone('c11_obj_unseal_complex');
  }

  if (m.labPowerRestored || underground?.labPowerRestored) {
    markObjectiveDone('c12_obj_restore_lab_power');
  }
  if (
    m.undergroundLogsArchived >= 3 ||
    (underground?.archivedLogIds.length ?? 0) >= 3
  ) {
    markObjectiveDone('c12_obj_decrypt_subglacial_logs');
    markEvidenceRecovered('ev_subglacial_lab_logs', 'ch12_the_subglacial_facility');
  }
  if (
    m.navComponentRecovered ||
    underground?.navComponentRecovered ||
    doneMissions.has('ch3_m3_frozen_laboratory')
  ) {
    markObjectiveDone('c12_obj_recover_nav_component');
  }

  if (m.signalReceiverRepaired || underground?.signalReceiverRepaired) {
    markObjectiveDone('c13_obj_repair_signal_receiver');
  }
  if (m.deepFrequencyAnalyzed || underground?.frequencyAnalyzed) {
    markObjectiveDone('c13_obj_analyze_deep_frequency');
    markEvidenceRecovered('ev_deep_signal_harmonic', 'ch13_the_navigation_core');
  }
  if (
    m.lostNavCoreRecovered ||
    underground?.lostNavCoreRecovered ||
    doneMissions.has('ch3_m5_lost_navigation_core') ||
    doneLegacyChapters.has('ch3_beneath_the_ice')
  ) {
    markObjectiveDone('c13_obj_recover_nav_core');
    markEvidenceRecovered('ev_nav_core_archive', 'ch13_the_navigation_core');
  }
  if (m.surfaceDebriefCompleted || underground?.surfaceDebriefCompleted) {
    markObjectiveDone('c13_opt_surface_debrief');
  }

  if (creatures?.ancientEncounterTriggered) {
    markObjectiveDone('c14_obj_encounter_ancient');
    markEvidenceRecovered('ev_ancient_bio_link', 'ch14_the_ancient');
  }

  if (
    m.navArchiveDecoded ||
    launchPrep?.navArchiveDecoded ||
    doneMissions.has('ch4_m1_route_back_home')
  ) {
    markObjectiveDone('c15_obj_reconstruct_transmission');
    markEvidenceRecovered('ev_return_corridor_calc', 'ch15_the_last_transmission');
  }

  // --- Act IV: Ch 16 - Ch 20 ---
  if (
    m.propulsionTested ||
    launchPrep?.propulsionTested ||
    doneMissions.has('ch4_m2_engines_of_escape')
  ) {
    markObjectiveDone('c16_obj_overhaul_propulsion');
  }
  if (
    m.fuelCellsLoaded >= 2 ||
    (launchPrep?.fuelCellsLoaded ?? 0) >= 2 ||
    doneMissions.has('ch4_m3_fuel_and_power')
  ) {
    markObjectiveDone('c16_obj_load_cryogenic_fuel');
  }
  if (
    m.orbitalCommsSynced ||
    launchPrep?.orbitalTrajectoryTransmitted ||
    doneMissions.has('ch4_m4_last_signal')
  ) {
    markObjectiveDone('c16_obj_sync_orbital_comms');
  }
  if (
    m.finaleSequenceCompleted ||
    launchPrep?.finaleSequenceCompleted ||
    doneMissions.has('ch4_m5_ready_for_departure') ||
    doneLegacyChapters.has('ch4_last_hope')
  ) {
    markObjectiveDone('c16_obj_arm_prelaunch');
  }

  if (
    m.ch5LaunchSequenceCompleted ||
    spaceflight?.launchSequenceCompleted ||
    doneMissions.has('ch5_m1_departure')
  ) {
    markObjectiveDone('c17_obj_launch_ascent');
  }
  if (
    m.ch5ObservationWindowVisited ||
    spaceflight?.observationWindowVisited ||
    doneMissions.has('ch5_m2_deep_space')
  ) {
    markObjectiveDone('c17_obj_stabilize_cruise');
  }

  if (
    m.ch5SignalSourceIsolated ||
    spaceflight?.signalSourceIsolated ||
    doneMissions.has('ch5_m3_the_signal')
  ) {
    markObjectiveDone('c18_obj_isolate_orbital_signal');
    markEvidenceRecovered('ev_orbital_phase_resolution', 'ch18_the_signals_origin');
  }

  if (
    m.ch5CourseCorrectionCompleted ||
    spaceflight?.courseCorrectionCompleted ||
    doneMissions.has('ch5_m4_last_obstacle')
  ) {
    markObjectiveDone('c19_obj_restore_earth_course');
  }

  if (
    m.ch5EarthApproachConfirmed ||
    spaceflight?.earthApproachConfirmed ||
    doneMissions.has('ch5_m5_home')
  ) {
    markObjectiveDone('c20_obj_confirm_approach');
  }
  if (
    m.ch5EarthCommsEstablished ||
    spaceflight?.earthCommsEstablished ||
    doneMissions.has('ch5_m5_home')
  ) {
    markObjectiveDone('c20_obj_earth_comms');
  }
  if (
    m.ch5EarthArrivalCompleted ||
    m.ch5CampaignCompleted ||
    spaceflight?.earthArrivalCompleted ||
    spaceflight?.campaignCompleted ||
    doneMissions.has('ch5_m5_home') ||
    doneLegacyChapters.has('ch5_long_way_home')
  ) {
    markObjectiveDone('c20_obj_complete_return');
  }

  // Creature optional scan progress if creatures present
  const scannedCount = creatures
    ? Object.values(creatures.researchProgress ?? {}).filter((p) => p?.scanned).length
    : 0;
  if (scannedCount >= 1) {
    markObjectiveDone('c01_opt_scan_basin_fauna');
  }
  if (scannedCount >= 2) {
    markObjectiveDone('c03_opt_observe_creatures');
  }

  // Evaluate strictly which chapters actually meet ALL required objectives & evidence
  const completedSet = new Set<CampaignChapterId>();
  for (const ch of registry.getAllChapters()) {
    const allMainDone = ch.mainObjectives.every(
      (obj) => objectiveStates[obj.id]?.state === 'COMPLETED'
    );
    const allEvDone = ch.requiredEvidenceIds.every(
      (evId) => evidenceStates[evId] && evidenceStates[evId].state !== 'UNDISCOVERED'
    );
    if (allMainDone && allEvDone) {
      completedSet.add(ch.id);
    }
  }

  // Determine accurate currentChapterId without dropping legacy Act II/III/IV progress
  let currentChapterId: CampaignChapterId = 'ch01_the_last_descent';

  if (
    story.currentChapterId === 'ch5_long_way_home' ||
    doneLegacyChapters.has('ch4_last_hope')
  ) {
    storyFlags.add('legacy_bridge_ch5');
    if (completedSet.has('ch20_the_long_way_home')) {
      currentChapterId = 'ch20_the_long_way_home';
    } else if (!completedSet.has('ch17_beyond_the_ice')) {
      currentChapterId = 'ch17_beyond_the_ice';
    } else if (!completedSet.has('ch18_the_signals_origin')) {
      currentChapterId = 'ch18_the_signals_origin';
    } else if (!completedSet.has('ch19_the_final_coordinates')) {
      currentChapterId = 'ch19_the_final_coordinates';
    } else {
      currentChapterId = 'ch20_the_long_way_home';
    }
  } else if (
    story.currentChapterId === 'ch4_last_hope' ||
    doneLegacyChapters.has('ch3_beneath_the_ice')
  ) {
    storyFlags.add('legacy_bridge_ch4');
    if (!completedSet.has('ch15_the_last_transmission')) {
      currentChapterId = 'ch15_the_last_transmission';
    } else {
      currentChapterId = 'ch16_a_ship_rebuilt';
    }
  } else if (
    story.currentChapterId === 'ch3_beneath_the_ice' ||
    doneLegacyChapters.has('ch2_silent_outpost')
  ) {
    if (
      story.currentChapterId === 'ch3_beneath_the_ice' ||
      m.sectorBUnlocked ||
      outpost?.sectorBUnlocked
    ) {
      storyFlags.add('legacy_bridge_ch3');
      if (!m.sectorBUnlocked && !outpost?.sectorBUnlocked && !doneMissions.has('ch3_m1_sealed_door')) {
        currentChapterId = 'ch10_the_frozen_valley';
      } else if (!completedSet.has('ch11_the_frozen_gate')) {
        currentChapterId = 'ch11_the_frozen_gate';
      } else if (!completedSet.has('ch12_the_subglacial_facility')) {
        currentChapterId = 'ch12_the_subglacial_facility';
      } else if (!completedSet.has('ch13_the_navigation_core')) {
        currentChapterId = 'ch13_the_navigation_core';
      } else if (!completedSet.has('ch14_the_ancient')) {
        currentChapterId = 'ch14_the_ancient';
      } else {
        currentChapterId = 'ch15_the_last_transmission';
      }
    } else if (!completedSet.has('ch07_the_crystal_fields')) {
      currentChapterId = 'ch07_the_crystal_fields';
    } else if (!completedSet.has('ch08_helios_four')) {
      currentChapterId = 'ch08_helios_four';
    } else if (!completedSet.has('ch09_echoes_beneath_the_ice')) {
      currentChapterId = 'ch09_echoes_beneath_the_ice';
    } else {
      currentChapterId = 'ch10_the_frozen_valley';
    }
  } else if (
    story.currentChapterId === 'ch2_silent_outpost' ||
    doneLegacyChapters.has('ch1_alone_on_nova7')
  ) {
    if (!completedSet.has('ch04_the_silent_signal')) {
      currentChapterId = 'ch04_the_silent_signal';
    } else if (!completedSet.has('ch05_outpost_04')) {
      currentChapterId = 'ch05_outpost_04';
    } else if (!completedSet.has('ch06_dead_frequency')) {
      currentChapterId = 'ch06_dead_frequency';
    } else {
      currentChapterId = 'ch07_the_crystal_fields';
    }
  } else {
    if (!completedSet.has('ch01_the_last_descent')) {
      currentChapterId = 'ch01_the_last_descent';
    } else if (!completedSet.has('ch02_awakening')) {
      currentChapterId = 'ch02_awakening';
    } else if (!completedSet.has('ch03_no_way_home')) {
      currentChapterId = 'ch03_no_way_home';
    } else {
      currentChapterId = 'ch04_the_silent_signal';
    }
  }

  const chapterStates: Partial<Record<CampaignChapterId, CampaignChapterState>> = {};
  const introSeenChapterIds: CampaignChapterId[] = [];
  const completedChapterIds: CampaignChapterId[] = [];

  const currentChapterNumber = registry.getChapter(currentChapterId)?.number ?? 1;

  for (const ch of registry.getAllChapters()) {
    if (completedSet.has(ch.id)) {
      chapterStates[ch.id] = 'COMPLETED';
      completedChapterIds.push(ch.id);
      introSeenChapterIds.push(ch.id);
    } else if (ch.id === currentChapterId) {
      chapterStates[ch.id] = 'ACTIVE';
      // If the player was mid-chapter or resuming an existing save, do not replay the chapter intro
      if (story.cinematicCompleted || ch.number > 1) {
        introSeenChapterIds.push(ch.id);
      }
    } else {
      const prereqsCompleted = ch.unlockCondition.requiredChapterIds.every((req) =>
        completedSet.has(req)
      );
      if (prereqsCompleted) {
        chapterStates[ch.id] = 'UNLOCKED';
      } else if (ch.number < currentChapterNumber) {
        // Legacy Ch 3/4/5 saves jumped over Stage N2 Ch 07-09 / Ch 14; keep them UNLOCKED so players can revisit without marking them falsely COMPLETED.
        chapterStates[ch.id] = 'UNLOCKED';
      } else {
        chapterStates[ch.id] = 'LOCKED';
      }
    }
  }

  // Activate non-completed objectives for the current active chapter (and unlocked ones as AVAILABLE)
  for (const ch of registry.getAllChapters()) {
    const chState = chapterStates[ch.id] ?? 'LOCKED';
    for (const obj of [...ch.mainObjectives, ...ch.optionalDiscoveries]) {
      const existing = objectiveStates[obj.id];
      if (existing?.state === 'COMPLETED') continue;
      const objState: CampaignObjectiveState =
        chState === 'ACTIVE'
          ? 'ACTIVE'
          : chState === 'UNLOCKED'
            ? 'AVAILABLE'
            : 'LOCKED';
      if (objState !== 'LOCKED') {
        objectiveStates[obj.id] = {
          state: objState,
          currentCount: existing?.currentCount ?? 0,
          completedAt: null,
        };
      }
    }
  }

  for (const evId of Object.keys(evidenceStates)) {
    const ev = registry.getEvidence(evId);
    if (ev) {
      recentDiscoveries.push(ev.title);
    }
  }

  return {
    version: 1,
    currentChapterId,
    chapterStates,
    completedChapterIds,
    introSeenChapterIds,
    objectiveStates,
    evidenceStates: evidenceStates as Record<
      string,
      {
        state: EvidenceInvestigationState;
        discoveredAt: number | null;
        discoveredChapterId: CampaignChapterId | null;
      }
    >,
    storyFlags: Array.from(storyFlags),
    recentDiscoveries: recentDiscoveries.slice(-8),
    legacyMapped: true,
  };
}
